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
  generateRandomPlayerLoadout,
  getValidSlotsForWeapon,
} from '../shared/weapons.ts';
import { resolveWinningMap } from '../shared/maps.ts';
import type { PlayerProfile, WSServerMessage } from '../shared/types.ts';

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


