import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { WebSocket } from 'ws';

import { PersistenceStore } from '../server/PersistenceStore.ts';
import { GameRoomManager } from '../server/GameRoomManager.ts';
import {
  WEAPON_CATALOG,
  generateChestLootContents,
  generateRandomPlayerLoadout,
  getValidSlotsForWeapon,
  getWeaponHotbarShortLabel,
  STARTER_WEAPON_ID,
} from '../shared/weapons.ts';
import { resolveWinningMap } from '../shared/maps.ts';
import {
  COSMETIC_CATALOG,
  COSMETIC_ITEMS_LIST,
  COSMETIC_ITEMS_BY_CATEGORY,
  DEFAULT_COSMETIC_LOADOUT,
  sanitizeCosmeticLoadout,
  countEquippedCosmetics,
} from '../shared/cosmetics.ts';
import type { CosmeticCategory, PlayerProfile, WSServerMessage } from '../shared/types.ts';
import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import {
  normalizeMixamoBoneName,
  extractSourceSkeletonBindPose,
  retargetMixamoClipToSoldier,
} from '../src/game/MixamoRetargeter.ts';
import { MIXAMO_ANIMATION_REGISTRY } from '../src/game/AnimationManifest.ts';
import { CharacterRenderer } from '../src/game/CharacterRenderer.ts';
import { measureMatchViewportBox } from '../src/components/LandscapeFitContainer.tsx';
import {
  DEFAULT_HUD_BUTTON_SIZES,
  loadHudButtonSizes,
  saveHudButtonSizes,
} from '../src/components/HudEditorModal.tsx';
import {
  computeHorizontalMoveVector,
  getForwardVectorFromYaw,
  getRightVectorFromYaw,
} from '../shared/movement.ts';
import {
  getMapLayout,
  getSpiralConfig,
  getWalkableSupportY,
  resolveHorizontalCollision,
  resolveSweptCollision,
} from '../shared/mapLayouts.ts';
import type { MapId } from '../shared/types.ts';

interface MockSocket {
  readyState: number;
  sent: WSServerMessage[];
  send: (data: string) => void;
  close: () => void;
}

function createMockSocket(): MockSocket {
  const sent: WSServerMessage[] = [];
  return {
    readyState: WebSocket.OPEN,
    sent,
    send(data: string) {
      sent.push(JSON.parse(data) as WSServerMessage);
    },
    close() {},
  };
}

function makeProfile(overrides: Partial<PlayerProfile> = {}): PlayerProfile {
  return {
    id: overrides.id || 'player_test_1',
    publicCode: overrides.publicCode || 'OP100001',
    nickname: overrides.nickname || 'VanguardAlpha',
    outfit: overrides.outfit || 'woodland',
    createdTime: overrides.createdTime || Date.now(),
    stats: overrides.stats || {
      totalKills: 0,
      totalDeaths: 0,
      matchesPlayed: 0,
      headshots: 0,
    },
    sessionToken: overrides.sessionToken,
  };
}

async function createTempEnv() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'tpm-core-test-'));
  const store = new PersistenceStore(path.join(dir, 'db.json'));
  await store.init();
  const manager = new GameRoomManager(store);

  return {
    dir,
    store,
    manager,
    async cleanup() {
      manager.dispose();
      await store.dispose();
      await fs.rm(dir, { recursive: true, force: true });
    },
  };
}

test('PersistenceStore enforces bearer auth, key recovery, symmetric blocking, and report throttling', async () => {
  const { store, cleanup } = await createTempEnv();
  try {
    const p1 = makeProfile({ id: 'id_alpha', publicCode: 'ALPHA001', nickname: 'AlphaOne' });
    const created = store.upsertPlayer(p1);
    assert.ok(created.recoveryKey, 'Expected recoveryKey on initial creation');
    assert.ok(created.sessionToken, 'Expected sessionToken on initial creation');
    assert.equal(store.hasSessionCredential('ALPHA001'), true);
    assert.equal(store.verifyBearerToken('ALPHA001', created.sessionToken), true);

    // Unauthorized overwrite attempt without or with wrong Bearer token must fail
    const missingTokenAttempt = store.upsertPlayer({ ...p1, nickname: 'Hijacker' });
    assert.equal(missingTokenAttempt.unauthorized, true);
    const wrongTokenAttempt = store.upsertPlayer(
      { ...p1, nickname: 'Hijacker' },
      { bearerToken: 'wrong-token' }
    );
    assert.equal(wrongTokenAttempt.unauthorized, true);

    // Valid Bearer token succeeds and updates nickname
    const validUpdate = store.upsertPlayer(
      { ...p1, nickname: 'AlphaUpdated' },
      { bearerToken: created.sessionToken }
    );
    assert.equal(validUpdate.unauthorized, undefined);
    assert.equal(validUpdate.record.nickname, 'AlphaUpdated');

    // Wrong recovery key fails; valid recovery key rotates session token
    assert.equal(store.restoreByRecoveryKey('ALPHA001', 'RCV-0000-0000-0000-00'), null);
    const restored = store.restoreByRecoveryKey('ALPHA001', created.recoveryKey!);
    assert.ok(restored);
    assert.notEqual(restored.sessionToken, created.sessionToken);
    assert.equal(store.verifyBearerToken('ALPHA001', restored.sessionToken), true);

    // Symmetric block check
    store.blockPlayer('ALPHA001', 'BRAVO002');
    assert.equal(store.isBlockedEither('ALPHA001', 'BRAVO002'), true);
    assert.equal(store.isBlockedEither('BRAVO002', 'ALPHA001'), true);
    store.unblockPlayer('ALPHA001', 'BRAVO002');
    assert.equal(store.isBlockedEither('ALPHA001', 'BRAVO002'), false);

    // Report throttle within 5 minutes
    const firstReport = store.addReport('ALPHA001', 'BRAVO002', 'Abusive comms', 'harassment');
    assert.equal(firstReport.duplicate, undefined);
    assert.ok(firstReport.record);
    const secondReport = store.addReport('ALPHA001', 'BRAVO002', 'Duplicate report', 'harassment');
    assert.equal(secondReport.duplicate, true);
  } finally {
    await cleanup();
  }
});

test('GameRoomManager validates room codes, private ready gates, and promotes new host on leave', async () => {
  const { manager, cleanup } = await createTempEnv();
  try {
    const wsBad = createMockSocket();
    manager.handleMessage(
      wsBad as unknown as WebSocket,
      JSON.stringify({ type: 'join_lobby', roomCode: '!!', profile: makeProfile() })
    );
    assert.equal(wsBad.sent[0]?.type, 'error');
    if (wsBad.sent[0]?.type === 'error') {
      assert.match(wsBad.sent[0].message, /Invalid room code format/i);
    }

    const wsMissing = createMockSocket();
    manager.handleMessage(
      wsMissing as unknown as WebSocket,
      JSON.stringify({ type: 'join_lobby', roomCode: 'ZZZZZ', profile: makeProfile() })
    );
    assert.equal(wsMissing.sent[0]?.type, 'error');
    if (wsMissing.sent[0]?.type === 'error') {
      assert.equal(wsMissing.sent[0].message, 'Room not found or match closed');
    }

    // Host creates private lobby
    const wsHost = createMockSocket();
    const hostProfile = makeProfile({ id: 'host_1', publicCode: 'HOST0001', nickname: 'HostLeader' });
    manager.handleMessage(
      wsHost as unknown as WebSocket,
      JSON.stringify({ type: 'join_lobby', profile: hostProfile })
    );
    const joinedHost = wsHost.sent.find((m) => m.type === 'joined_room');
    assert.ok(joinedHost && joinedHost.type === 'joined_room');
    const roomCode = joinedHost.room.roomCode;

    // Guest joins room (starts unready)
    const wsGuest = createMockSocket();
    const guestProfile = makeProfile({ id: 'guest_1', publicCode: 'GUEST001', nickname: 'GuestTwo' });
    manager.handleMessage(
      wsGuest as unknown as WebSocket,
      JSON.stringify({ type: 'join_lobby', roomCode, profile: guestProfile })
    );

    // Host cannot start match while guest is unready
    wsHost.sent.length = 0;
    manager.handleMessage(wsHost as unknown as WebSocket, JSON.stringify({ type: 'start_match' }));
    const blockedStart = wsHost.sent.find((m) => m.type === 'error');
    assert.ok(blockedStart && blockedStart.type === 'error');
    assert.match(blockedStart.message, /must mark Ready/i);

    // Guest toggles ready -> host can start match
    manager.handleMessage(wsGuest as unknown as WebSocket, JSON.stringify({ type: 'toggle_ready' }));
    wsHost.sent.length = 0;
    manager.handleMessage(wsHost as unknown as WebSocket, JSON.stringify({ type: 'start_match' }));
    assert.ok(wsHost.sent.some((m) => m.type === 'match_starting'));

    // Host leaves -> Guest is promoted to host with ready=true & COMMAND broadcast
    wsGuest.sent.length = 0;
    manager.handleMessage(wsHost as unknown as WebSocket, JSON.stringify({ type: 'leave_room' }));
    const lobbyUpdate = wsGuest.sent.find((m) => m.type === 'lobby_update');
    assert.ok(lobbyUpdate && lobbyUpdate.type === 'lobby_update');
    assert.equal(lobbyUpdate.room.hostId, 'guest_1');
    assert.equal(lobbyUpdate.room.players['guest_1']?.isHost, true);
    assert.equal(lobbyUpdate.room.players['guest_1']?.ready, true);

    const promoNotice = wsGuest.sent.find(
      (m) => m.type === 'chat_broadcast' && m.senderName === 'COMMAND'
    );
    assert.ok(promoNotice);
  } finally {
    await cleanup();
  }
});

test('GameRoomManager enforces chat cooldown, block filtering, invites, attachments, and shot origin validation', async () => {
  const { store, manager, cleanup } = await createTempEnv();
  try {
    const wsAlice = createMockSocket();
    const wsBob = createMockSocket();
    const wsCharlie = createMockSocket();

    const alice = makeProfile({ id: 'alice_id', publicCode: 'ALICE001', nickname: 'AliceOp' });
    const bob = makeProfile({ id: 'bob_id', publicCode: 'BOB00001', nickname: 'BobOp' });
    const charlie = makeProfile({ id: 'charlie_id', publicCode: 'CHARL001', nickname: 'CharlieOp' });

    // Alice joins Quick Match room
    manager.handleMessage(wsAlice as unknown as WebSocket, JSON.stringify({ type: 'quick_match', profile: alice }));
    const aliceJoined = wsAlice.sent.find((m) => m.type === 'joined_room');
    assert.ok(aliceJoined && aliceJoined.type === 'joined_room');
    const roomId = aliceJoined.room.roomId;

    // Bob joins the same Quick Match room; Charlie is online in a separate lobby
    manager.handleMessage(wsBob as unknown as WebSocket, JSON.stringify({ type: 'quick_match', profile: bob }));
    manager.handleMessage(wsCharlie as unknown as WebSocket, JSON.stringify({ type: 'join_lobby', profile: charlie }));

    // Bob blocks Alice; Alice sends chat -> Bob does not receive it
    store.blockPlayer('BOB00001', 'ALICE001');
    wsBob.sent.length = 0;
    wsAlice.sent.length = 0;
    manager.handleMessage(
      wsAlice as unknown as WebSocket,
      JSON.stringify({ type: 'chat_message', text: 'Sector clear' })
    );
    assert.ok(wsAlice.sent.some((m) => m.type === 'chat_broadcast' && m.text === 'Sector clear'));
    assert.equal(
      wsBob.sent.some((m) => m.type === 'chat_broadcast' && m.text === 'Sector clear'),
      false
    );

    // Immediate second chat within 800ms triggers cooldown error
    wsAlice.sent.length = 0;
    manager.handleMessage(
      wsAlice as unknown as WebSocket,
      JSON.stringify({ type: 'chat_message', text: 'Spam text' })
    );
    assert.ok(
      wsAlice.sent.some((m) => m.type === 'error' && /cooldown/i.test(m.message))
    );

    // Invites: self-invite rejected, blocked operator rejected, valid friend succeeds, immediate second invite throttled
    wsAlice.sent.length = 0;
    manager.handleMessage(
      wsAlice as unknown as WebSocket,
      JSON.stringify({ type: 'send_invite', friendCode: 'ALICE001' })
    );
    assert.ok(wsAlice.sent.some((m) => m.type === 'error' && /already in this room/i.test(m.message)));

    wsAlice.sent.length = 0;
    manager.handleMessage(
      wsAlice as unknown as WebSocket,
      JSON.stringify({ type: 'send_invite', friendCode: 'BOB00001' })
    );
    assert.ok(wsAlice.sent.some((m) => m.type === 'error' && /blocked/i.test(m.message)));

    wsCharlie.sent.length = 0;
    manager.handleMessage(
      wsAlice as unknown as WebSocket,
      JSON.stringify({ type: 'send_invite', friendCode: 'CHARL001' })
    );
    assert.ok(
      wsCharlie.sent.some((m) => m.type === 'invite_received' && m.fromCode === 'ALICE001')
    );

    wsAlice.sent.length = 0;
    manager.handleMessage(
      wsAlice as unknown as WebSocket,
      JSON.stringify({ type: 'send_invite', friendCode: 'CHARL001' })
    );
    assert.ok(wsAlice.sent.some((m) => m.type === 'error' && /wait 2 seconds/i.test(m.message)));

    // Inspect Alice's server player directly for toggle_attachment + fire_shot origin check
    const internalRooms = (manager as unknown as { rooms: Map<string, any> }).rooms;
    const room = internalRooms.get(roomId);
    assert.ok(room);
    const alicePlayer = room.players.get('alice_id');
    assert.ok(alicePlayer);

    // Grant extended_mag with overflow ammo & verify detach returns overflow to reserveAmmo
    alicePlayer.state.weaponId = 'm4a1';
    alicePlayer.state.weaponSlot = 0;
    alicePlayer.state.carriedAttachments = ['extended_mag'];
    alicePlayer.state.activeAttachments = ['extended_mag'];
    alicePlayer.state.ammo = 41; // 30 * 1.35 rounded = 41
    alicePlayer.state.reserveAmmo = 60;
    alicePlayer.slotAmmo[0] = { ammo: 41, reserve: 60 };
    alicePlayer.lastInteractAt = 0;

    wsAlice.sent.length = 0;
    manager.handleMessage(
      wsAlice as unknown as WebSocket,
      JSON.stringify({ type: 'interact', interactionType: 'toggle_attachment', targetId: 'extended_mag' })
    );
    assert.equal(alicePlayer.state.activeAttachments.includes('extended_mag'), false);
    assert.equal(alicePlayer.state.ammo, 30);
    assert.equal(alicePlayer.state.reserveAmmo, 71);
    assert.ok(
      wsAlice.sent.some((m) => m.type === 'loot_feedback' && /Detached Extended Magazine/i.test(m.message))
    );

    // Out-of-bounds shot origin (> 3.2m from player eye) must be ignored without consuming ammo
    manager.handleMessage(
      wsAlice as unknown as WebSocket,
      JSON.stringify({
        type: 'fire_shot',
        origin: [alicePlayer.state.x + 10, alicePlayer.state.y + 1.5, alicePlayer.state.z],
        direction: [0, 0, 1],
        weaponId: 'm4a1',
      })
    );
    assert.equal(alicePlayer.state.ammo, 30);
  } finally {
    await cleanup();
  }
});

test('shared loadout generator and map vote resolver obey category & deterministic tie-break rules', () => {
  for (let i = 0; i < 20; i++) {
    const loadout = generateRandomPlayerLoadout();
    assert.equal(loadout.length, 4);
    for (let slot = 0; slot < 4; slot++) {
      const weapon = WEAPON_CATALOG[loadout[slot]];
      assert.ok(weapon, `Missing weapon definition for ${loadout[slot]}`);
      assert.ok(
        getValidSlotsForWeapon(weapon.category).includes(slot),
        `Weapon ${weapon.id} (${weapon.category}) invalid for slot ${slot}`
      );
    }
  }

  // Clear winner beats fallback
  assert.equal(
    resolveWinningMap({ p1: 'snow_base', p2: 'snow_base', p3: 'desert_outpost' }, 'military_base'),
    'snow_base'
  );

  // Deterministic tie-break prefers preferredMap when tied
  assert.equal(
    resolveWinningMap({ p1: 'snow_base', p2: 'warehouse' }, 'military_base', 'warehouse'),
    'warehouse'
  );

  // Empty votes fall back to fallbackMap
  assert.equal(resolveWinningMap({}, 'dense_forest'), 'dense_forest');
});

test('PersistenceStore recovers cleanly from BOM, empty, and corrupt db.json files', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'tpm-db-recovery-'));
  const dbPath = path.join(dir, 'db.json');
  try {
    // 1. UTF-8 BOM prefixed valid JSON
    const bomPayload = '\uFEFF' + JSON.stringify({ version: 1, players: {}, friends: {}, blocked: {}, reports: [] });
    await fs.writeFile(dbPath, bomPayload, 'utf8');
    const s1 = new PersistenceStore(dbPath);
    await s1.init();
    assert.equal(s1.listPlayers().length, 0);
    await s1.dispose();

    // 2. Empty file reinitializes clean db.json
    await fs.writeFile(dbPath, '   \n', 'utf8');
    const s2 = new PersistenceStore(dbPath);
    await s2.init();
    const afterEmpty = JSON.parse(await fs.readFile(dbPath, 'utf8'));
    assert.equal(afterEmpty.version, 1);
    await s2.dispose();

    // 3. Corrupt JSON backs up to .bak and reinitializes clean db.json
    await fs.writeFile(dbPath, '{not valid json', 'utf8');
    const s3 = new PersistenceStore(dbPath);
    await s3.init();
    const afterCorrupt = JSON.parse(await fs.readFile(dbPath, 'utf8'));
    assert.equal(afterCorrupt.version, 1);
    const files = await fs.readdir(dir);
    assert.ok(files.some((f) => f.includes('.corrupt-') && f.endsWith('.bak')));
    await s3.dispose();
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('GameRoomManager automatically concludes match and broadcasts match_over when timer expires', async () => {
  const { manager, cleanup } = await createTempEnv();
  try {
    const wsHost = createMockSocket();
    const hostProfile = makeProfile({ id: 'timer_host_1', publicCode: 'TIMER001', nickname: 'TimerHost' });
    manager.handleMessage(
      wsHost as unknown as WebSocket,
      JSON.stringify({ type: 'join_lobby', profile: hostProfile })
    );
    const joined = wsHost.sent.find((m) => m.type === 'joined_room');
    assert.ok(joined && joined.type === 'joined_room');
    const roomId = joined.room.roomId;

    // Start the match and fast-forward its wall-clock deadline to now - 50ms
    manager.handleMessage(wsHost as unknown as WebSocket, JSON.stringify({ type: 'start_match' }));
    assert.ok(wsHost.sent.some((m) => m.type === 'match_starting'));

    const internalRooms = (manager as unknown as { rooms: Map<string, any> }).rooms;
    const room = internalRooms.get(roomId);
    assert.ok(room);
    assert.equal(room.state.status, 'playing');
    room.matchEndsAt = Date.now() - 50;

    wsHost.sent.length = 0;
    // Wait up to 200ms for the 50ms room tick to fire and conclude the match
    await new Promise((resolve) => setTimeout(resolve, 200));

    assert.equal(room.state.status, 'ended');
    assert.equal(room.state.remainingSeconds, 0);
    const matchOverMsg = wsHost.sent.find((m) => m.type === 'match_over');
    assert.ok(matchOverMsg && matchOverMsg.type === 'match_over');
    assert.ok(matchOverMsg.rankings.length >= 1);
  } finally {
    await cleanup();
  }
});

async function buildCcBaseRigFromGlbJson(glbPath: string): Promise<{
  root: THREE.Group;
  hipRestWorldY: number;
}> {
  // Parse uncompressed JSON + inverseBindMatrices from soldier_full_tactical_gear.glb
  // without needing WebGL/Draco mesh buffers in Node.
  const buf = await fs.readFile(glbPath);
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
  const binStart = 20 + jsonLen + 8;

  const nodes: THREE.Object3D[] = json.nodes.map((nd: any) => {
    const obj = new THREE.Object3D();
    obj.name = nd.name || '';
    if (nd.translation) obj.position.fromArray(nd.translation);
    if (nd.rotation) obj.quaternion.fromArray(nd.rotation);
    if (nd.scale) obj.scale.fromArray(nd.scale);
    return obj;
  });

  for (let i = 0; i < json.nodes.length; i++) {
    const children: number[] = json.nodes[i].children || [];
    for (const cIdx of children) {
      nodes[i].add(nodes[cIdx]);
    }
  }

  const root = new THREE.Group();
  const sceneNodeIdx: number[] = json.scenes?.[0]?.nodes || [0];
  for (const idx of sceneNodeIdx) {
    root.add(nodes[idx]);
  }
  root.updateMatrixWorld(true);

  const skin = json.skins?.[0];
  const ibmAcc = json.accessors?.[skin?.inverseBindMatrices];
  let hipRestWorldY = 0.94;
  if (skin && ibmAcc) {
    const ibmView = json.bufferViews[ibmAcc.bufferView];
    const ibmOffset = binStart + (ibmView.byteOffset || 0) + (ibmAcc.byteOffset || 0);
    const mat = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scl = new THREE.Vector3();
    for (let j = 0; j < skin.joints.length; j++) {
      const nodeIdx = skin.joints[j];
      const name = json.nodes[nodeIdx]?.name;
      if (name === 'CC_Base_Hip_01') {
        const arr: number[] = [];
        for (let k = 0; k < 16; k++) arr.push(buf.readFloatLE(ibmOffset + (j * 16 + k) * 4));
        mat.fromArray(arr).invert().decompose(pos, quat, scl);
        hipRestWorldY = pos.y * 0.01;
        break;
      }
    }
  }

  return { root, hipRestWorldY };
}

test('MixamoRetargeter accurately retargets animation-only jump_up.fbx onto CC_Base soldier rig', async () => {
  (globalThis as any).window ??= globalThis;
  (globalThis as any).self ??= globalThis;
  if (!(globalThis as any).ProgressEvent) {
    (globalThis as any).ProgressEvent = class ProgressEvent {
      constructor(public type: string) {}
    };
  }

  assert.equal(normalizeMixamoBoneName('mixamorigHips'), 'hips');
  assert.equal(normalizeMixamoBoneName('mixamorig:LeftFoot_00'), 'leftfoot');
  assert.equal(normalizeMixamoBoneName('mixamorigRightHandMiddle1_044'), 'righthandmiddle1');

  const jumpEntry = MIXAMO_ANIMATION_REGISTRY.find((e) => e.id === 'jump_up');
  assert.ok(jumpEntry);

  const fbxBuf = await fs.readFile(path.join(process.cwd(), 'public/models/animations/movement/jump_up.fbx'));
  const ab = fbxBuf.buffer.slice(fbxBuf.byteOffset, fbxBuf.byteOffset + fbxBuf.byteLength);
  const fbxScene = new FBXLoader().parse(ab, '');
  assert.ok(fbxScene.animations?.length >= 1, 'Expected animation clip inside jump_up.fbx');

  const bindPose = extractSourceSkeletonBindPose(fbxScene);
  assert.ok(bindPose.size >= 50, `Expected >= 50 bones in animation-only FBX, got ${bindPose.size}`);

  const { root: targetRig } = await buildCcBaseRigFromGlbJson(
    path.join(process.cwd(), 'public/models/characters/soldier_full_tactical_gear.glb')
  );

  const result = retargetMixamoClipToSoldier(
    {
      scene: targetRig,
      idleClip: null,
      normalizedScale: 1,
      offsetX: 0,
      offsetY: 0,
      offsetZ: 0,
    },
    fbxScene,
    fbxScene.animations[0],
    {
      clipName: jumpEntry.name,
      loopMode: jumpEntry.loopMode,
      preservePelvisY: jumpEntry.preservePelvisY,
      stripRootXZ: jumpEntry.stripRootXZ,
      entryMeta: jumpEntry,
    }
  );

  assert.equal(result.meta.compatible, true);
  assert.ok(result.clip, 'Expected valid retargeted clip');
  assert.ok(result.meta.mappedBones >= 48, `Expected >= 48 mapped bones, got ${result.meta.mappedBones}`);
  assert.ok(Math.abs(result.clip.duration - 0.5333) < 0.01);

  // Verify every quaternion track is unit-length, finite, and free of hemisphere sign flips
  for (const track of result.clip.tracks) {
    if (track instanceof THREE.QuaternionKeyframeTrack) {
      const vals = track.values;
      for (let i = 0; i < vals.length; i += 4) {
        const len = Math.hypot(vals[i], vals[i + 1], vals[i + 2], vals[i + 3]);
        assert.ok(Number.isFinite(len) && Math.abs(len - 1) < 1e-3, `Non-unit quat in ${track.name}`);
        if (i >= 4) {
          const dot =
            vals[i - 4] * vals[i] +
            vals[i - 3] * vals[i + 1] +
            vals[i - 2] * vals[i + 2] +
            vals[i - 1] * vals[i + 3];
          assert.ok(dot >= -1e-5, `Hemisphere flip detected in ${track.name} at sample ${i / 4}`);
        }
      }
    }
  }

  // Verify playback drives leg bones cleanly without NaN and preserves XZ root anchor
  const mixer = new THREE.AnimationMixer(targetRig);
  const action = mixer.clipAction(result.clip);
  action.setLoop(THREE.LoopOnce, 1);
  action.clampWhenFinished = true;
  action.play();

  const lThigh = targetRig.getObjectByName('CC_Base_L_Thigh_03')!;
  const hip = targetRig.getObjectByName('CC_Base_Hip_01')!;
  const qAt0 = new THREE.Quaternion();
  const qAtApex = new THREE.Quaternion();
  const hipAt0 = new THREE.Vector3();
  const hipAtMid = new THREE.Vector3();

  mixer.setTime(0);
  targetRig.updateMatrixWorld(true);
  qAt0.copy(lThigh.quaternion);
  hip.getWorldPosition(hipAt0);

  mixer.setTime(0.12);
  targetRig.updateMatrixWorld(true);
  hip.getWorldPosition(hipAtMid);
  assert.ok(Math.abs(hipAtMid.x - hipAt0.x) < 0.02, 'Hip X must not drift horizontally');
  assert.ok(Math.abs(hipAtMid.z - hipAt0.z) < 0.02, 'Hip Z must not drift horizontally');

  mixer.setTime(0.45);
  targetRig.updateMatrixWorld(true);
  qAtApex.copy(lThigh.quaternion);
  assert.ok(qAt0.angleTo(qAtApex) > 0.25, 'Expected substantial thigh articulation during jump tuck');

  // Incompatible empty clip must fail explicitly with diagnostic reason
  const badRes = retargetMixamoClipToSoldier(
    {
      scene: targetRig,
      idleClip: null,
      normalizedScale: 1,
      offsetX: 0,
      offsetY: 0,
      offsetZ: 0,
    },
    new THREE.Group(),
    new THREE.AnimationClip('empty', 1.0, []),
    { clipName: 'empty' }
  );
  assert.equal(badRes.meta.compatible, false);
  assert.ok(badRes.meta.reason && badRes.meta.reason.length > 0);
});

test('CharacterRenderer resolves animation state machine priorities cleanly', () => {
  assert.equal(CharacterRenderer.resolveAnimState(0, false, {}), 'idle');
  assert.equal(CharacterRenderer.resolveAnimState(4.2, false, {}), 'walk');
  assert.equal(CharacterRenderer.resolveAnimState(7.4, true, {}), 'sprint');
  assert.equal(CharacterRenderer.resolveAnimState(2.5, false, { isCrouching: true }), 'crouch');
  assert.equal(CharacterRenderer.resolveAnimState(5.0, true, { isJumping: true, isCrouching: true }), 'jump');
  assert.equal(CharacterRenderer.resolveAnimState(1.2, false, { isProne: true, isJumping: true }), 'prone');
});

test('crouch_alert model file and manifest references are removed cleanly', async () => {
  await assert.rejects(
    fs.access(path.join(process.cwd(), 'public/models/characters/soldier_crouched_alert_anim.glb'))
  );
  assert.equal(
    MIXAMO_ANIMATION_REGISTRY.some((entry) => entry.id === 'crouch_alert'),
    false
  );
});

test('GameRoomManager supports initialSettings, initialMapVote, named lobby bots, room preview, and 5s countdown', async () => {
  const { manager, cleanup } = await createTempEnv();
  try {
    const wsHost = createMockSocket();
    const hostProfile = makeProfile({ id: 'host_cfg_1', publicCode: 'HCFG0001', nickname: 'HostCmd' });

    manager.handleMessage(
      wsHost as unknown as WebSocket,
      JSON.stringify({
        type: 'join_lobby',
        profile: hostProfile,
        initialSettings: { durationSeconds: 420, botCount: 14 },
        initialMapVote: 'desert_outpost',
      })
    );

    const joinedHost = wsHost.sent.find((m) => m.type === 'joined_room');
    assert.ok(joinedHost && joinedHost.type === 'joined_room');
    assert.equal(joinedHost.room.settings.durationSeconds, 420);
    assert.equal(joinedHost.room.settings.botCount, 14);
    assert.equal(joinedHost.room.selectedMap, 'desert_outpost');

    const lobbyBots = Object.values(joinedHost.room.players).filter((p) => p.isBot);
    assert.equal(lobbyBots.length, 14);
    assert.ok(lobbyBots.every((b) => typeof b.nickname === 'string' && b.nickname.length > 0));

    const preview = manager.getRoomPreviewByCode(joinedHost.room.roomCode);
    assert.ok(preview);
    assert.equal(preview.humanCount, 1);
    assert.equal(preview.botCount, 14);
    assert.equal(preview.selectedMap, 'desert_outpost');

    // Guest joins a 14-bot room with custom initialMapVote -> displaces 1 bot cleanly
    const wsGuest = createMockSocket();
    const guestProfile = makeProfile({ id: 'guest_cfg_1', publicCode: 'GCFG0001', nickname: 'GuestTwo' });
    manager.handleMessage(
      wsGuest as unknown as WebSocket,
      JSON.stringify({
        type: 'join_lobby',
        roomCode: joinedHost.room.roomCode,
        profile: guestProfile,
        initialMapVote: 'warehouse',
      })
    );

    const joinedGuest = wsGuest.sent.find((m) => m.type === 'joined_room');
    assert.ok(joinedGuest && joinedGuest.type === 'joined_room');
    assert.equal(joinedGuest.room.mapVotes['guest_cfg_1'], 'warehouse');
    const postJoinPlayers = Object.values(joinedGuest.room.players);
    assert.equal(postJoinPlayers.filter((p) => !p.isBot).length, 2);
    assert.equal(postJoinPlayers.filter((p) => p.isBot).length, 13);

    // Guest marks ready -> Host initiates 5-second countdown
    manager.handleMessage(wsGuest as unknown as WebSocket, JSON.stringify({ type: 'toggle_ready' }));
    wsHost.sent.length = 0;
    wsGuest.sent.length = 0;
    manager.handleMessage(wsHost as unknown as WebSocket, JSON.stringify({ type: 'start_countdown' }));

    const hostCountdown = wsHost.sent.find((m) => m.type === 'match_countdown');
    const guestCountdown = wsGuest.sent.find((m) => m.type === 'match_countdown');
    assert.ok(hostCountdown && hostCountdown.type === 'match_countdown');
    assert.ok(guestCountdown && guestCountdown.type === 'match_countdown');
    assert.ok(hostCountdown.countdownEndsAt > Date.now());

    // Unreadying cancels active countdown cleanly
    wsHost.sent.length = 0;
    manager.handleMessage(wsGuest as unknown as WebSocket, JSON.stringify({ type: 'toggle_ready' }));
    const canceledUpdate = wsHost.sent.find((m) => m.type === 'lobby_update');
    assert.ok(canceledUpdate && canceledUpdate.type === 'lobby_update');
    assert.equal(canceledUpdate.room.countdownEndsAt, undefined);
  } finally {
    await cleanup();
  }
});

test('measureMatchViewportBox clamps tall mobile preview frames and detects compact landscape mode', () => {
  // Mobile preview iframe: 740x670 logical canvas on a coarse pointer device
  const preview = measureMatchViewportBox(740, 670, true);
  assert.equal(preview.width, 740);
  assert.equal(preview.clampedHeight, 355);
  assert.equal(preview.height, 355);
  assert.equal(preview.isCompactViewport, true);

  // Native mobile phone landscape: 740x360
  const nativePhone = measureMatchViewportBox(740, 360, true);
  assert.equal(nativePhone.width, 740);
  assert.equal(nativePhone.clampedHeight, undefined);
  assert.equal(nativePhone.height, 360);
  assert.equal(nativePhone.isCompactViewport, true);

  // Desktop viewport: 1440x900 with fine pointer
  const desktop = measureMatchViewportBox(1440, 900, false);
  assert.equal(desktop.width, 1440);
  assert.equal(desktop.clampedHeight, undefined);
  assert.equal(desktop.height, 900);
  assert.equal(desktop.isCompactViewport, false);
});

test('computeHorizontalMoveVector aligns W/A/S/D and mobile joystick directions with Three.js camera yaw', () => {
  // At yaw=0, camera faces -Z and camera-right is +X
  const fwd0 = getForwardVectorFromYaw(0);
  const right0 = getRightVectorFromYaw(0);
  assert.ok(Math.abs(fwd0.x) < 1e-6 && Math.abs(fwd0.z + 1) < 1e-6);
  assert.ok(Math.abs(right0.x - 1) < 1e-6 && Math.abs(right0.z) < 1e-6);

  // W / Joystick UP (forward = +1) -> moves along -Z
  const w0 = computeHorizontalMoveVector(0, 1, 0);
  assert.ok(Math.abs(w0.x) < 1e-6 && w0.z < -0.99);

  // S / Joystick DOWN (forward = -1) -> moves along +Z
  const s0 = computeHorizontalMoveVector(0, -1, 0);
  assert.ok(Math.abs(s0.x) < 1e-6 && s0.z > 0.99);

  // D / Joystick RIGHT (strafe = +1) -> moves along +X; A / LEFT -> -X
  const d0 = computeHorizontalMoveVector(0, 0, 1);
  const a0 = computeHorizontalMoveVector(0, 0, -1);
  assert.ok(d0.x > 0.99 && Math.abs(d0.z) < 1e-6);
  assert.ok(a0.x < -0.99 && Math.abs(a0.z) < 1e-6);

  // At yaw=+PI/2 (camera rotated left to face -X, right is -Z)
  const w90 = computeHorizontalMoveVector(Math.PI / 2, 1, 0);
  const d90 = computeHorizontalMoveVector(Math.PI / 2, 0, 1);
  assert.ok(w90.x < -0.99 && Math.abs(w90.z) < 1e-6);
  assert.ok(Math.abs(d90.x) < 1e-6 && d90.z < -0.99);

  // At yaw=PI (camera facing +Z, right is -X)
  const w180 = computeHorizontalMoveVector(Math.PI, 1, 0);
  const d180 = computeHorizontalMoveVector(Math.PI, 0, 1);
  assert.ok(Math.abs(w180.x) < 1e-6 && w180.z > 0.99);
  assert.ok(d180.x < -0.99 && Math.abs(d180.z) < 1e-6);

  // Diagonal W+D preserves unit speed magnitude (<= 1.0)
  const diag = computeHorizontalMoveVector(0, 1, 1);
  assert.ok(Math.abs(Math.hypot(diag.x, diag.z) - 1) < 1e-6);
  assert.ok(diag.x > 0 && diag.z < 0);
});

test('GameRoomManager authoritative player_input moves forward along -Z when forward=1 at yaw=0', async () => {
  const { manager, cleanup } = await createTempEnv();
  try {
    const wsHost = createMockSocket();
    const hostProfile = makeProfile({ id: 'move_host_1', publicCode: 'MOVE0001', nickname: 'MoveTester' });
    manager.handleMessage(
      wsHost as unknown as WebSocket,
      JSON.stringify({ type: 'join_lobby', profile: hostProfile })
    );
    const joined = wsHost.sent.find((m) => m.type === 'joined_room');
    assert.ok(joined && joined.type === 'joined_room');
    const roomId = joined.room.roomId;

    manager.handleMessage(wsHost as unknown as WebSocket, JSON.stringify({ type: 'start_match' }));
    const internalRooms = (manager as unknown as { rooms: Map<string, any> }).rooms;
    const room = internalRooms.get(roomId);
    const p = room.players.get('move_host_1');
    assert.ok(p);

    // Place player in open center plaza at (0, 0, 0) so no walls interfere
    p.state.x = 0;
    p.state.y = 0;
    p.state.z = 0;
    p.lastMoveAt = Date.now() - 100;

    manager.handleMessage(
      wsHost as unknown as WebSocket,
      JSON.stringify({
        type: 'player_input',
        input: {
          seq: 1,
          forward: 1,
          strafe: 0,
          yaw: 0,
          pitch: 0,
          isSprinting: false,
          isCrouching: false,
          isProne: false,
          isJumping: false,
          isShooting: false,
          isAiming: false,
          isReloading: false,
          isMelee: false,
          throwGrenade: false,
          useMedkit: false,
          useFood: false,
          weaponSlot: 0,
          interact: false,
        },
      })
    );

    assert.ok(p.state.z < -0.1, `Expected forward=1 at yaw=0 to move toward -Z, got z=${p.state.z}`);
    assert.ok(Math.abs(p.state.x) < 1e-4);

    // Now test strafe right (D) at yaw=0 -> moves +X
    const prevZ = p.state.z;
    p.lastMoveAt = Date.now() - 100;
    manager.handleMessage(
      wsHost as unknown as WebSocket,
      JSON.stringify({
        type: 'player_input',
        input: {
          seq: 2,
          forward: 0,
          strafe: 1,
          yaw: 0,
          pitch: 0,
          isSprinting: false,
          isCrouching: false,
          isProne: false,
          isJumping: false,
          isShooting: false,
          isAiming: false,
          isReloading: false,
          isMelee: false,
          throwGrenade: false,
          useMedkit: false,
          useFood: false,
          weaponSlot: 0,
          interact: false,
        },
      })
    );
    assert.ok(p.state.x > 0.1, `Expected strafe=1 at yaw=0 to move toward +X, got x=${p.state.x}`);
    assert.ok(Math.abs(p.state.z - prevZ) < 1e-4);
  } finally {
    await cleanup();
  }
});

test('Twin-bunker maps remove ladders from both bunkers and place an interior spiral staircase inside 1 bunker with smooth ground-to-roof traversal', () => {
  const twinBunkerMaps: MapId[] = [
    'military_base',
    'abandoned_city',
    'desert_outpost',
    'snow_base',
    'army_trench',
    'underground_bunker',
  ];

  for (const mapId of twinBunkerMaps) {
    const layout = getMapLayout(mapId, false);
    assert.equal(layout.ladders.length, 0, `${mapId} should have zero ladders across both bunkers`);
    assert.equal(layout.spiralStairs?.length ?? 0, 1, `${mapId} should have exactly 1 interior spiral staircase`);

    const st = layout.spiralStairs![0];
    assert.ok(st.cx < 0, `${mapId} spiral staircase should be inside the West bunker`);

    const cfg = getSpiralConfig(st);
    const midR = (st.innerR + st.outerR) / 2;

    // 1. Start at ground floor (y=0) just inside the open entry throat of the spiral stairs
    let x = st.cx + Math.cos(cfg.aStart) * midR;
    let z = st.cz + Math.sin(cfg.aStart) * midR;
    let y = getWalkableSupportY(layout, x, z, 0);
    assert.ok(y < 0.25, `${mapId} expected ground entry near y=0, got y=${y}`);

    // 2. Walk in curved increments along the 270-degree spiral flight up to the top landing
    const sweepSteps = 45;
    for (let s = 1; s <= sweepSteps; s++) {
      const u = s / sweepSteps;
      const theta = cfg.aStart + cfg.sweep * u;
      const tx = st.cx + Math.cos(theta) * midR;
      const tz = st.cz + Math.sin(theta) * midR;
      const next = resolveSweptCollision(layout, x, z, tx, tz, y, 1.75, 0.55);
      x = next.x;
      z = next.z;
      y = getWalkableSupportY(layout, x, z, y);
    }

    // Step onto Top Landing quadrant center
    const landCX = (cfg.landMinX + cfg.landMaxX) / 2;
    const landCZ = (cfg.landMinZ + cfg.landMaxZ) / 2;
    for (let s = 0; s < 15; s++) {
      const dx = landCX - x;
      const dz = landCZ - z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.06) break;
      const move = Math.min(0.2, dist);
      const next = resolveSweptCollision(
        layout,
        x,
        z,
        x + (dx / dist) * move,
        z + (dz / dist) * move,
        y,
        1.75,
        0.55
      );
      x = next.x;
      z = next.z;
      y = getWalkableSupportY(layout, x, z, y);
    }

    assert.ok(
      Math.hypot(x - landCX, z - landCZ) < 0.35,
      `${mapId} failed to reach spiral top landing center (x=${x}, z=${z}, target=${landCX},${landCZ})`
    );
    assert.ok(
      Math.abs(y - st.yTop) < 0.05,
      `${mapId} expected top landing elevation ${st.yTop}, got ${y}`
    );

    // 3. Step off the open rooftop exit edge of the Landing Quadrant onto the main bunker roof
    const exitDirX = st.landingQuadrant === 'nw' || st.landingQuadrant === 'sw' ? -1 : 1;
    const roofTargetX = landCX + exitDirX * (st.outerR * 0.8 + 1.2);
    const roofTargetZ = landCZ;
    for (let s = 0; s < 25; s++) {
      const dx = roofTargetX - x;
      const dz = roofTargetZ - z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.08) break;
      const move = Math.min(0.2, dist);
      const next = resolveSweptCollision(
        layout,
        x,
        z,
        x + (dx / dist) * move,
        z + (dz / dist) * move,
        y,
        1.75,
        0.55
      );
      x = next.x;
      z = next.z;
      y = getWalkableSupportY(layout, x, z, y);
    }

    assert.ok(
      Math.hypot(x - roofTargetX, z - roofTargetZ) < 0.4,
      `${mapId} blocked crossing roof cutout exit onto bunker roof (x=${x}, z=${z}, target=${roofTargetX},${roofTargetZ})`
    );
    assert.ok(
      Math.abs(y - st.yTop) < 0.05,
      `${mapId} lost elevation stepping onto bunker roof (y=${y}, expected=${st.yTop})`
    );

    // 4. Verify central spiral pole blocks ground-floor movement right at st.cx, st.cz
    const polePush = resolveHorizontalCollision(layout, st.cx + 0.1, 0, st.cz, 1.75, 0.55);
    assert.ok(
      Math.hypot(polePush.x - st.cx, polePush.z - st.cz) >= st.innerR + 0.54,
      `${mapId} failed to block central spiral column`
    );

    // 5. Ground player at y=0 walking under elevated 180-deg midpoint of spiral stairs is pushed outward
    const midTheta = cfg.aStart + cfg.sweep * 0.5;
    let gx = st.cx + Math.cos(midTheta) * (st.outerR + 0.8);
    let gz = st.cz + Math.sin(midTheta) * (st.outerR + 0.8);
    for (let s = 0; s < 15; s++) {
      const next = resolveSweptCollision(
        layout,
        gx,
        gz,
        gx - Math.cos(midTheta) * 0.2,
        gz - Math.sin(midTheta) * 0.2,
        0,
        1.75,
        0.55
      );
      gx = next.x;
      gz = next.z;
    }
    assert.ok(
      Math.hypot(gx - st.cx, gz - st.cz) >= st.outerR + 0.5,
      `${mapId} ground player walked into elevated spiral stairs underside!`
    );

    // 6. Verify walking back DOWN from the Top Landing to ground floor reaches y=0 smoothly
    let dxPos = landCX;
    let dzPos = landCZ;
    let dyPos = st.yTop;
    for (let s = sweepSteps; s >= 0; s--) {
      const u = s / sweepSteps;
      const theta = cfg.aStart + cfg.sweep * u;
      const tx = st.cx + Math.cos(theta) * midR;
      const tz = st.cz + Math.sin(theta) * midR;
      const next = resolveSweptCollision(layout, dxPos, dzPos, tx, tz, dyPos, 1.75, 0.55);
      dxPos = next.x;
      dzPos = next.z;
      dyPos = getWalkableSupportY(layout, dxPos, dzPos, dyPos);
    }
    assert.ok(dyPos < 0.35, `${mapId} expected descent to reach near ground y=0, got dy=${dyPos}`);
  }
});

test('hotbar loadout generator avoids starter stagnation and never repeats slots on respawn', () => {
  for (const weaponId of Object.keys(WEAPON_CATALOG)) {
    const label = getWeaponHotbarShortLabel(weaponId);
    assert.ok(label.length >= 2 && label.length <= 8, `Bad hotbar short label "${label}" for ${weaponId}`);
  }

  let prev = generateRandomPlayerLoadout();
  const distinctSlot0 = new Set<string>([prev[0]]);
  const distinctSlot1 = new Set<string>([prev[1]]);
  const distinctSlot2 = new Set<string>([prev[2]]);
  const distinctSlot3 = new Set<string>([prev[3]]);

  for (let i = 0; i < 24; i++) {
    const next = generateRandomPlayerLoadout(prev);
    assert.notEqual(next[0], prev[0], 'Respawn should not repeat Slot 1 primary weapon');
    assert.notEqual(next[1], prev[1], 'Respawn should not repeat Slot 2 secondary weapon');
    assert.notEqual(next[2], prev[2], 'Respawn should not repeat Slot 3 sidearm');
    assert.notEqual(next[3], prev[3], 'Respawn should not repeat Slot 4 melee');
    assert.notEqual(next[0], next[1], 'Slot 1 and Slot 2 should not share the same weapon');
    distinctSlot0.add(next[0]);
    distinctSlot1.add(next[1]);
    distinctSlot2.add(next[2]);
    distinctSlot3.add(next[3]);
    prev = next;
  }

  assert.ok(distinctSlot0.size >= 6, `Expected diverse Slot 1 primaries, got ${distinctSlot0.size}`);
  assert.ok(distinctSlot1.size >= 6, `Expected diverse Slot 2 secondaries, got ${distinctSlot1.size}`);
  assert.ok(distinctSlot2.size >= 4, `Expected diverse Slot 3 pistols, got ${distinctSlot2.size}`);
  assert.ok(distinctSlot3.size >= 5, `Expected diverse Slot 4 melees, got ${distinctSlot3.size}`);
  assert.ok(
    !(distinctSlot0.size === 1 && distinctSlot0.has(STARTER_WEAPON_ID)),
    'Slot 1 must not lock onto starter M4A1'
  );
});

test('every chest across map layouts receives a unique randomized gun without duplicates on initial spawn', () => {
  const layout = getMapLayout('military_base', false);
  const allDefs = [...layout.worldChests, ...layout.bunkerChests];
  assert.ok(allDefs.length >= 6, 'Expected multiple world and bunker chests');

  const usedWeaponIds = new Set<string>();
  const rolledIds: string[] = [];
  for (const def of allDefs) {
    const rolled = generateChestLootContents(def.containerType, def.bunkerArchetype, '4242', usedWeaponIds);
    assert.ok(rolled.rewardWeaponId, `Chest ${def.id} (${def.containerType}) must roll a reward weapon`);
    assert.ok(WEAPON_CATALOG[rolled.rewardWeaponId], `Unknown weapon ${rolled.rewardWeaponId} in chest ${def.id}`);
    rolledIds.push(rolled.rewardWeaponId);
  }

  assert.equal(
    new Set(rolledIds).size,
    rolledIds.length,
    `Expected all ${rolledIds.length} chests on map to roll unique weapon IDs, got duplicates: ${rolledIds.join(', ')}`
  );
});

test('GameRoomManager assigns unique chest weapons, varied human/bot hotbars, and SWAP FOR prompt on occupied slots', async () => {
  const { manager, cleanup } = await createTempEnv();
  try {
    const wsHost = createMockSocket();
    const hostProfile = makeProfile({ id: 'rand_host_1', publicCode: 'RAND0001', nickname: 'RandHost' });
    manager.handleMessage(
      wsHost as unknown as WebSocket,
      JSON.stringify({ type: 'join_lobby', profile: hostProfile })
    );
    const joined = wsHost.sent.find((m) => m.type === 'joined_room');
    assert.ok(joined && joined.type === 'joined_room');
    const roomId = joined.room.roomId;

    manager.handleMessage(wsHost as unknown as WebSocket, JSON.stringify({ type: 'start_match' }));
    const internalRooms = (manager as unknown as { rooms: Map<string, any> }).rooms;
    const room = internalRooms.get(roomId);
    assert.ok(room);

    // 1. Check every chest has a valid weapon and chests do not duplicate weapons across the map
    const chests = Object.values(room.bunker.chests) as Array<any>;
    assert.ok(chests.length >= 4);
    const chestWeaponIds = chests.map((c) => c.rewardWeaponId).filter(Boolean);
    assert.equal(chestWeaponIds.length, chests.length, 'Every chest in match should hold a randomized gun');
    assert.equal(
      new Set(chestWeaponIds).size,
      chestWeaponIds.length,
      'Active match chests must not share duplicate weapon IDs on spawn'
    );

    // 2. Check human + bot hotbar loadouts vary across participants
    const allPlayers = Array.from(room.players.values()) as Array<any>;
    assert.ok(allPlayers.length >= 4);
    const primaryWeapons = new Set(allPlayers.map((p) => p.state.loadoutSlots?.[0]));
    assert.ok(primaryWeapons.size >= 3, `Expected varied player/bot primary guns, got ${Array.from(primaryWeapons).join(', ')}`);

    // 3. Opening a chest with a pistol when Slot 3 is occupied offers SWAP FOR prompt instead of overwriting
    const hostPlayer = room.players.get('rand_host_1');
    assert.ok(hostPlayer);
    const chest0 = chests[0];
    const diffPistol = Object.values(WEAPON_CATALOG).find(
      (w) => w.category === 'pistol' && w.id !== hostPlayer.state.loadoutSlots[2]
    )!;
    chest0.isOpen = false;
    chest0.rewardWeaponId = diffPistol.id;
    chest0.rewardWeaponClaimed = false;
    hostPlayer.state.x = chest0.x;
    hostPlayer.state.y = chest0.y;
    hostPlayer.state.z = chest0.z;
    hostPlayer.lastInteractAt = 0;

    wsHost.sent.length = 0;
    manager.handleMessage(
      wsHost as unknown as WebSocket,
      JSON.stringify({ type: 'interact', interactionType: 'open_chest', targetId: chest0.id })
    );
    const feedback = wsHost.sent.find((m) => m.type === 'loot_feedback');
    assert.ok(feedback && feedback.type === 'loot_feedback');
    assert.ok(feedback.weaponOffer, 'Expected weaponOffer swap prompt when chest sidearm slot is already occupied');
    assert.equal(feedback.weaponOffer.weaponId, diffPistol.id);
    assert.equal(chest0.rewardWeaponClaimed, false);

    // Accepting the swap equips the chest weapon into slot 2
    hostPlayer.lastInteractAt = 0;
    manager.handleMessage(
      wsHost as unknown as WebSocket,
      JSON.stringify({
        type: 'interact',
        interactionType: 'claim_chest_weapon',
        targetId: chest0.id,
        targetSlot: 2,
      })
    );
    assert.equal(hostPlayer.state.loadoutSlots[2], diffPistol.id);
    assert.equal(chest0.rewardWeaponClaimed, true);
  } finally {
    await cleanup();
  }
});

test('HUD button sizes clamp cleanly in storage and server accepts tap-to-slide movement', async () => {
  const prevStorage = (globalThis as any).localStorage;
  const mem = new Map<string, string>();
  (globalThis as any).localStorage = {
    getItem: (k: string) => (mem.has(k) ? mem.get(k)! : null),
    setItem: (k: string, v: string) => mem.set(k, String(v)),
    removeItem: (k: string) => mem.delete(k),
  };

  try {
    assert.deepEqual(loadHudButtonSizes(), DEFAULT_HUD_BUTTON_SIZES);
    saveHudButtonSizes({ jump: 2.4, slide: 1.25, crouch: 0.3, prone: 1.1, fire: 1.35 });
    const loaded = loadHudButtonSizes();
    assert.equal(loaded.jump, 1.5);
    assert.equal(loaded.slide, 1.25);
    assert.equal(loaded.crouch, 0.7);
    assert.equal(loaded.prone, 1.1);
    assert.equal(loaded.fire, 1.35);
  } finally {
    if (prevStorage === undefined) {
      delete (globalThis as any).localStorage;
    } else {
      (globalThis as any).localStorage = prevStorage;
    }
  }

  // Verify GameRoomManager drives forward movement when isSliding=true even if forward=0 (on-screen Slide tap)
  const { manager, cleanup } = await createTempEnv();
  try {
    const ws = createMockSocket();
    const prof = makeProfile({ id: 'slide_op_1', publicCode: 'SLID0001', nickname: 'SlideOp' });
    manager.handleMessage(ws as unknown as WebSocket, JSON.stringify({ type: 'join_lobby', profile: prof }));
    const joined = ws.sent.find((m) => m.type === 'joined_room');
    assert.ok(joined && joined.type === 'joined_room');
    manager.handleMessage(ws as unknown as WebSocket, JSON.stringify({ type: 'start_match' }));

    const room = (manager as unknown as { rooms: Map<string, any> }).rooms.get(joined.room.roomId);
    const player = room.players.get('slide_op_1');
    player.state.x = 0;
    player.state.z = 0;
    player.state.y = 0;
    player.lastMoveAt = Date.now() - 50;

    manager.handleMessage(
      ws as unknown as WebSocket,
      JSON.stringify({
        type: 'player_input',
        input: {
          seq: 1,
          forward: 0,
          strafe: 0,
          yaw: 0,
          pitch: 0,
          isSprinting: false,
          isCrouching: true,
          isProne: false,
          isSliding: true,
          isJumping: false,
          isShooting: false,
          isAiming: false,
          isReloading: false,
          weaponSlot: 0,
          throwGrenade: false,
          useMedkit: false,
        },
      })
    );

    assert.equal(player.state.isSliding, true);
    assert.ok(player.state.z < -0.1, `Expected forward lunge along -Z when yaw=0, got z=${player.state.z}`);
  } finally {
    await cleanup();
  }
});

test('Cosmetic catalogue provides 381 unique visual-only items across 8 categories', () => {
  assert.equal(COSMETIC_ITEMS_LIST.length, 381);
  const expectedCounts: Record<CosmeticCategory, number> = {
    upper: 50,
    lower: 46,
    backpack: 45,
    gloves: 36,
    boots: 39,
    headwear: 102,
    goggles: 48,
    mask: 15,
  };

  const seenIds = new Set<string>();
  const hexRegex = /^#[0-9a-fA-F]{6}$/;
  const forbiddenStatKeys = ['damage', 'health', 'armor', 'speed', 'fireRate', 'recoil'] as const;

  for (const [cat, expectedCount] of Object.entries(expectedCounts) as Array<[CosmeticCategory, number]>) {
    const items = COSMETIC_ITEMS_BY_CATEGORY[cat];
    assert.equal(items.length, expectedCount, `Category ${cat} count mismatch`);
    for (const item of items) {
      assert.equal(seenIds.has(item.id), false, `Duplicate cosmetic ID: ${item.id}`);
      seenIds.add(item.id);
      assert.equal(item.category, cat);
      assert.equal(COSMETIC_CATALOG[item.id], item);
      assert.match(item.colors.primary, hexRegex, `Invalid primary hex on ${item.id}`);
      assert.match(item.colors.secondary, hexRegex, `Invalid secondary hex on ${item.id}`);
      assert.match(item.colors.accent, hexRegex, `Invalid accent hex on ${item.id}`);
      if (item.colors.lens) {
        assert.match(item.colors.lens, hexRegex, `Invalid lens hex on ${item.id}`);
      }
      if (item.colors.emissive) {
        assert.match(item.colors.emissive, hexRegex, `Invalid emissive hex on ${item.id}`);
      }
      for (const statKey of forbiddenStatKeys) {
        assert.equal(
          Object.prototype.hasOwnProperty.call(item, statKey),
          false,
          `Cosmetic ${item.id} must not grant gameplay stat ${statKey}`
        );
      }
    }
  }
  assert.equal(seenIds.size, 381);
});

test('sanitizeCosmeticLoadout validates 8 slots including masks, rejects cross-category & prototype keys, and preserves nulls', () => {
  const validUpper = COSMETIC_ITEMS_BY_CATEGORY.upper[0].id;
  const validHead = COSMETIC_ITEMS_BY_CATEGORY.headwear[0].id;
  const validGloves = COSMETIC_ITEMS_BY_CATEGORY.gloves[0].id;
  const validMask = COSMETIC_ITEMS_BY_CATEGORY.mask[0].id;

  const defaults = sanitizeCosmeticLoadout(undefined, true);
  assert.deepEqual(defaults, DEFAULT_COSMETIC_LOADOUT);
  assert.equal(countEquippedCosmetics(defaults), 0);

  const partial = sanitizeCosmeticLoadout({ upper: validUpper, mask: validMask, goggles: null }, true);
  assert.equal(partial.upper, validUpper);
  assert.equal(partial.mask, validMask);
  assert.equal(partial.goggles, null);
  assert.equal(partial.lower, DEFAULT_COSMETIC_LOADOUT.lower);

  const spoofPayload: Record<string, unknown> = {
    upper: validHead, // cross-category ID must be rejected
    lower: 'non_existent_item',
    backpack: null,
    gloves: validGloves,
    mask: validUpper, // cross-category ID must be rejected
  };
  Object.defineProperty(spoofPayload, '__proto__', { value: { polluted: true }, enumerable: true });
  Object.defineProperty(spoofPayload, 'constructor', { value: 'polluted', enumerable: true });
  Object.defineProperty(spoofPayload, 'prototype', { value: 'polluted', enumerable: true });

  const sanitized = sanitizeCosmeticLoadout(spoofPayload, false);
  assert.equal(sanitized.upper, null);
  assert.equal(sanitized.lower, null);
  assert.equal(sanitized.backpack, null);
  assert.equal(sanitized.gloves, validGloves);
  assert.equal(sanitized.mask, null);
  assert.equal(Object.prototype.hasOwnProperty.call(sanitized, 'constructor'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(sanitized, 'prototype'), false);
  assert.equal(countEquippedCosmetics(sanitized), 1);

  const fallbackOnBad = sanitizeCosmeticLoadout({ upper: validHead, mask: validHead }, true);
  assert.equal(fallbackOnBad.upper, DEFAULT_COSMETIC_LOADOUT.upper);
  assert.equal(fallbackOnBad.mask, DEFAULT_COSMETIC_LOADOUT.mask);
});

test('PersistenceStore and GameRoomManager persist and broadcast sanitized cosmeticLoadout', async () => {
  const { store, manager, cleanup } = await createTempEnv();
  try {
    const pickedUpper = COSMETIC_ITEMS_BY_CATEGORY.upper[3].id;
    const pickedBack = COSMETIC_ITEMS_BY_CATEGORY.backpack[4].id;
    const pickedGoggles = COSMETIC_ITEMS_BY_CATEGORY.goggles[2].id;
    const pickedMask = COSMETIC_ITEMS_BY_CATEGORY.mask[0].id;
    const wrongCategoryHead = COSMETIC_ITEMS_BY_CATEGORY.boots[0].id;

    const prof = makeProfile({
      id: 'cosmetic_op_1',
      publicCode: 'COSM0001',
      nickname: 'GearCheck',
    });
    prof.cosmeticLoadout = {
      upper: pickedUpper,
      lower: null,
      backpack: pickedBack,
      gloves: 'fake_glove_id',
      boots: DEFAULT_COSMETIC_LOADOUT.boots,
      headwear: wrongCategoryHead,
      goggles: pickedGoggles,
      mask: pickedMask,
    };

    const upserted = store.upsertPlayer(prof);
    assert.ok(upserted.recoveryKey);
    assert.equal(upserted.record.cosmeticLoadout?.upper, pickedUpper);
    assert.equal(upserted.record.cosmeticLoadout?.lower, null);
    assert.equal(upserted.record.cosmeticLoadout?.backpack, pickedBack);
    assert.equal(upserted.record.cosmeticLoadout?.gloves, null);
    assert.equal(upserted.record.cosmeticLoadout?.headwear, null);
    assert.equal(upserted.record.cosmeticLoadout?.goggles, pickedGoggles);
    assert.equal(upserted.record.cosmeticLoadout?.mask, pickedMask);

    const restored = store.restoreByRecoveryKey('COSM0001', upserted.recoveryKey!);
    assert.ok(restored);
    assert.equal(restored!.record.cosmeticLoadout?.upper, pickedUpper);
    assert.equal(restored!.record.cosmeticLoadout?.lower, null);
    assert.equal(restored!.record.cosmeticLoadout?.backpack, pickedBack);
    assert.equal(restored!.record.cosmeticLoadout?.goggles, pickedGoggles);
    assert.equal(restored!.record.cosmeticLoadout?.mask, pickedMask);

    const ws = createMockSocket();
    manager.handleMessage(ws as unknown as WebSocket, JSON.stringify({ type: 'join_lobby', profile: prof }));
    const joined = ws.sent.find((m) => m.type === 'joined_room');
    assert.ok(joined && joined.type === 'joined_room');

    const localPlayer = joined.room.players['cosmetic_op_1'];
    assert.ok(localPlayer);
    assert.equal(localPlayer.cosmeticLoadout?.upper, pickedUpper);
    assert.equal(localPlayer.cosmeticLoadout?.lower, null);
    assert.equal(localPlayer.cosmeticLoadout?.backpack, pickedBack);
    assert.equal(localPlayer.cosmeticLoadout?.gloves, null);
    assert.equal(localPlayer.cosmeticLoadout?.headwear, null);
    assert.equal(localPlayer.cosmeticLoadout?.goggles, pickedGoggles);
    assert.equal(localPlayer.cosmeticLoadout?.mask, pickedMask);
  } finally {
    await cleanup();
  }
});

test('WEAPON_CATALOG audit confirms 80 weapons across 11 categories with valid rarities and hotbar labels', () => {
  const weapons = Object.values(WEAPON_CATALOG);
  assert.equal(weapons.length, 80);

  const categories = new Set(weapons.map((w) => w.category));
  assert.equal(categories.size, 11);

  const rarityCounts: Record<string, number> = {
    common: 0,
    uncommon: 0,
    rare: 0,
    epic: 0,
    legendary: 0,
  };

  for (const weapon of weapons) {
    rarityCounts[weapon.rarity] = (rarityCounts[weapon.rarity] || 0) + 1;
    const label = getWeaponHotbarShortLabel(weapon.id);
    assert.ok(label.length >= 2 && label.length <= 10, `Invalid hotbar label "${label}" for ${weapon.id}`);
  }

  assert.deepEqual(rarityCounts, {
    common: 8,
    uncommon: 19,
    rare: 26,
    epic: 18,
    legendary: 9,
  });

  assert.equal(getWeaponHotbarShortLabel('tanto'), 'TANTO');
  assert.equal(getWeaponHotbarShortLabel('khunda'), 'KHUNDA');
  assert.equal(getWeaponHotbarShortLabel('dao'), 'DAO');
  assert.equal(getWeaponHotbarShortLabel('bolo'), 'BOLO');
});

