import {
  WSClientMessage,
  WSServerMessage,
  PlayerProfile,
  RoomState,
  PlayerNetworkState,
  LootItemNetwork,
  DestructibleObjectState,
  BunkerDoorState,
  MatchRankingRow,
  MapId,
  MatchSettings,
  PlayerInput,
  LootRarity,
  WeaponOfferPrompt,
  ActiveTacticalZone,
  ThrowableType,
} from '../../shared/types.ts';
import { getWebSocketUrl } from './backendConfig.ts';

export interface NetworkCallbacks {
  onJoinedRoom: (room: RoomState, yourId: string) => void;
  onLobbyUpdate: (room: RoomState) => void;
  onMatchCountdown?: (countdownEndsAt: number, room: RoomState) => void;
  onMatchStarting: (mapId: MapId, room: RoomState) => void;
  onGameSnapshot: (
    players: PlayerNetworkState[],
    loot: LootItemNetwork[],
    destructibles: DestructibleObjectState[],
    bunker?: BunkerDoorState,
    remainingTime?: number,
    activeZones?: ActiveTacticalZone[]
  ) => void;
  onKillEvent: (event: {
    killerId: string;
    killerName: string;
    victimId: string;
    victimName: string;
    weaponName: string;
    isHeadshot: boolean;
  }) => void;
  onHitFeedback: (damage: number, isHeadshot: boolean) => void;
  onGrenadeThrown?: (event: {
    throwerId: string;
    grenadeType?: ThrowableType;
    origin: [number, number, number];
    target: [number, number, number];
    detonateAt: number;
  }) => void;
  onFlashEffect?: (intensity: number, durationMs: number) => void;
  onPlayerRespawned?: (player: PlayerNetworkState) => void;
  onBunkerCodeResult?: (success: boolean, message: string) => void;
  onChestOpened?: (chestId: string, weaponName: string, rarity: LootRarity, openerName: string) => void;
  onLootFeedback?: (feedback: {
    message: string;
    rarity?: LootRarity;
    items: string[];
    chestId?: string;
    weaponOffer?: WeaponOfferPrompt;
  }) => void;
  onInviteReceived?: (invite: { fromCode: string; fromName: string; roomCode: string; mapId: MapId }) => void;
  onMatchOver: (rankings: MatchRankingRow[]) => void;
  onChatBroadcast: (msg: { senderId?: string; senderName: string; senderCode?: string; text: string; time: number }) => void;
  onPingUpdate: (pingMs: number) => void;
  onError: (msg: string) => void;
  onReconnectFailed?: (msg: string) => void;
  onConnectionChange: (connected: boolean) => void;
}

export class NetworkClient {
  private ws: WebSocket | null = null;
  private callbacks: NetworkCallbacks;
  private pingInterval: number | null = null;
  private reconnectTimer: number | null = null;
  private connectPromise: Promise<void> | null = null;
  private manualDisconnect: boolean = false;
  private reconnectAttempts: number = 0;
  private pendingProfile: PlayerProfile | null = null;
  private activeRoomSession: { roomId: string; roomCode: string; profile: PlayerProfile } | null = null;
  public ping: number = 24;
  public isConnected: boolean = false;

  constructor(callbacks: NetworkCallbacks) {
    this.callbacks = callbacks;
  }

  private get isWsOpen(): boolean {
    return !!this.ws && this.ws.readyState === WebSocket.OPEN;
  }

  public connect(): Promise<void> {
    if (this.isWsOpen) {
      return Promise.resolve();
    }
    if (this.ws && this.ws.readyState === WebSocket.CONNECTING && this.connectPromise) {
      return this.connectPromise;
    }

    this.manualDisconnect = false;
    this.clearReconnectTimer();

    this.connectPromise = new Promise((resolve) => {
      try {
        const wsUrl = getWebSocketUrl();
        const socket = new WebSocket(wsUrl);
        this.ws = socket;
        let settled = false;

        const finishResolve = () => {
          if (!settled) {
            settled = true;
            this.connectPromise = null;
            resolve();
          }
        };

        socket.onopen = () => {
          if (this.ws !== socket) {
            finishResolve();
            return;
          }
          this.isConnected = true;
          this.reconnectAttempts = 0;
          this.callbacks.onConnectionChange(true);
          this.startPingLoop();
          this.send({ type: 'ping', timestamp: Date.now() });

          if (this.pendingProfile?.publicCode) {
            this.send({
              type: 'register_presence',
              publicCode: this.pendingProfile.publicCode,
              nickname: this.pendingProfile.nickname,
            });
          }

          if (this.activeRoomSession) {
            this.send({
              type: 'reconnect_session',
              roomId: this.activeRoomSession.roomId,
              roomCode: this.activeRoomSession.roomCode,
              profile: this.activeRoomSession.profile,
            });
          }

          finishResolve();
        };

        socket.onmessage = (event) => {
          if (this.ws !== socket) return;
          try {
            const msg: WSServerMessage = JSON.parse(event.data);
            this.handleServerMessage(msg);
          } catch (e) {
            console.error('Failed to parse server message', e);
          }
        };

        socket.onerror = () => {
          if (this.ws !== socket) {
            finishResolve();
            return;
          }
          this.isConnected = false;
          this.callbacks.onConnectionChange(false);
          finishResolve();
        };

        socket.onclose = () => {
          if (this.ws === socket) {
            this.ws = null;
          }
          this.isConnected = false;
          this.callbacks.onConnectionChange(false);
          this.stopPingLoop();
          finishResolve();

          if (!this.manualDisconnect) {
            this.scheduleReconnect();
          }
        };
      } catch {
        this.isConnected = false;
        this.callbacks.onConnectionChange(false);
        this.connectPromise = null;
        if (!this.manualDisconnect) {
          this.scheduleReconnect();
        }
        resolve();
      }
    });

    return this.connectPromise;
  }

  private scheduleReconnect() {
    this.clearReconnectTimer();
    const delayMs = Math.min(8000, 500 * Math.pow(2, this.reconnectAttempts));
    this.reconnectAttempts = Math.min(this.reconnectAttempts + 1, 6);

    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.manualDisconnect && !this.isWsOpen) {
        this.connect();
      }
    }, delayMs);
  }

  private clearReconnectTimer() {
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private startPingLoop() {
    this.stopPingLoop();
    this.pingInterval = window.setInterval(() => {
      if (this.isWsOpen) {
        this.send({ type: 'ping', timestamp: Date.now() });
      }
    }, 2000);
  }

  private stopPingLoop() {
    if (this.pingInterval !== null) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }
  }

  public send(msg: WSClientMessage) {
    if (this.isWsOpen) {
      this.ws!.send(JSON.stringify(msg));
    }
  }

  public async joinLobby(
    profile: PlayerProfile,
    roomCode?: string,
    options?: {
      initialSettings?: Partial<MatchSettings>;
      initialMapVote?: MapId;
    }
  ) {
    this.pendingProfile = profile;
    if (!this.isWsOpen) {
      await this.connect();
    }
    if (!this.isWsOpen) {
      this.callbacks.onError('Unable to reach game server');
      return;
    }
    this.send({
      type: 'join_lobby',
      roomCode,
      profile,
      initialSettings: options?.initialSettings,
      initialMapVote: options?.initialMapVote,
    });
  }

  public async quickMatch(profile: PlayerProfile) {
    this.pendingProfile = profile;
    if (!this.isWsOpen) {
      await this.connect();
    }
    if (!this.isWsOpen) {
      this.callbacks.onError('Unable to reach game server');
      return;
    }
    this.send({
      type: 'quick_match',
      profile,
    });
  }

  public registerPresence(profile: PlayerProfile) {
    this.pendingProfile = profile;
    if (this.isWsOpen && profile.publicCode) {
      this.send({
        type: 'register_presence',
        publicCode: profile.publicCode,
        nickname: profile.nickname,
      });
    }
  }

  public leaveRoom() {
    this.activeRoomSession = null;
    if (this.isWsOpen) {
      this.send({ type: 'leave_room' });
    }
  }

  public returnToLobby() {
    if (this.isWsOpen) {
      this.send({ type: 'return_to_lobby' });
    }
  }

  public toggleReady() {
    this.send({ type: 'toggle_ready' });
  }

  public sendInvite(friendCode: string, roomCode?: string) {
    this.send({ type: 'send_invite', friendCode, roomCode });
  }

  public voteMap(mapId: MapId) {
    this.send({
      type: 'vote_map',
      mapId,
    });
  }

  public updateSettings(settings: any) {
    this.send({
      type: 'update_settings',
      settings,
    });
  }

  public startCountdown() {
    this.send({
      type: 'start_countdown',
    });
  }

  public startMatch() {
    this.send({
      type: 'start_match',
    });
  }

  public sendInput(input: PlayerInput & { x?: number; y?: number; z?: number; weaponId?: string; ammo?: number }) {
    this.send({
      type: 'player_input',
      input,
    });
  }

  public fireShot(origin: [number, number, number], direction: [number, number, number], weaponId: string) {
    this.send({
      type: 'fire_shot',
      origin,
      direction,
      weaponId,
    });
  }

  public interact(
    targetId: string,
    interactionType: 'pickup' | 'bunker_code' | 'door' | 'open_chest' | 'claim_chest_weapon' | 'toggle_attachment',
    codeInput?: string,
    targetSlot?: number
  ) {
    this.send({
      type: 'interact',
      targetId,
      interactionType,
      codeInput,
      targetSlot,
    });
  }

  public sendChat(text: string) {
    if (this.isWsOpen) {
      this.send({
        type: 'chat_message',
        text,
      });
    }
  }

  private handleServerMessage(msg: WSServerMessage) {
    switch (msg.type) {
      case 'pong': {
        this.ping = Math.max(1, Date.now() - msg.clientTimestamp);
        this.callbacks.onPingUpdate(this.ping);
        break;
      }
      case 'joined_room': {
        const myNet = msg.room.players?.[msg.yourId];
        const fallbackProfile: PlayerProfile = this.pendingProfile || {
          id: msg.yourId,
          publicCode: '',
          nickname: myNet?.nickname || 'Operator',
          outfit: myNet?.outfit || 'woodland',
          createdTime: Date.now(),
          stats: { totalKills: 0, totalDeaths: 0, matchesPlayed: 0, headshots: 0 },
        };
        this.activeRoomSession = {
          roomId: msg.room.roomId,
          roomCode: msg.room.roomCode,
          profile: fallbackProfile,
        };
        this.callbacks.onJoinedRoom(msg.room, msg.yourId);
        break;
      }
      case 'left_room': {
        this.activeRoomSession = null;
        break;
      }
      case 'reconnect_failed': {
        this.activeRoomSession = null;
        this.callbacks.onReconnectFailed?.(msg.message);
        this.callbacks.onError(msg.message);
        break;
      }
      case 'lobby_update':
        this.callbacks.onLobbyUpdate(msg.room);
        break;
      case 'match_countdown':
        this.callbacks.onMatchCountdown?.(msg.countdownEndsAt, msg.room);
        break;
      case 'match_starting':
        this.callbacks.onMatchStarting(msg.mapId, msg.room);
        break;
      case 'game_snapshot':
        this.callbacks.onGameSnapshot(
          msg.players,
          msg.loot,
          msg.destructibles,
          msg.bunkerState,
          msg.remainingTime,
          msg.activeZones
        );
        break;
      case 'kill_event':
        this.callbacks.onKillEvent(msg);
        break;
      case 'hit_feedback':
        this.callbacks.onHitFeedback(msg.damage, msg.isHeadshot);
        break;
      case 'grenade_thrown':
        this.callbacks.onGrenadeThrown?.({
          throwerId: msg.throwerId,
          grenadeType: msg.grenadeType,
          origin: msg.origin,
          target: msg.target,
          detonateAt: msg.detonateAt,
        });
        break;
      case 'flash_effect':
        this.callbacks.onFlashEffect?.(msg.intensity, msg.durationMs);
        break;
      case 'player_respawned':
        this.callbacks.onPlayerRespawned?.(msg.player);
        break;
      case 'bunker_code_result':
        this.callbacks.onBunkerCodeResult?.(msg.success, msg.message);
        break;
      case 'chest_opened':
        this.callbacks.onChestOpened?.(msg.chestId, msg.weaponName, msg.rarity, msg.openerName);
        break;
      case 'loot_feedback':
        this.callbacks.onLootFeedback?.({
          message: msg.message,
          rarity: msg.rarity,
          items: msg.items,
          chestId: msg.chestId,
          weaponOffer: msg.weaponOffer,
        });
        break;
      case 'invite_received':
        this.callbacks.onInviteReceived?.({
          fromCode: msg.fromCode,
          fromName: msg.fromName,
          roomCode: msg.roomCode,
          mapId: msg.mapId,
        });
        break;
      case 'match_over':
        this.callbacks.onMatchOver(msg.rankings);
        break;
      case 'chat_broadcast':
        this.callbacks.onChatBroadcast(msg);
        break;
      case 'error':
        this.callbacks.onError(msg.message);
        break;
    }
  }

  public disconnect() {
    this.manualDisconnect = true;
    this.clearReconnectTimer();
    this.stopPingLoop();
    if (this.isWsOpen && this.activeRoomSession) {
      this.send({ type: 'leave_room' });
    }
    this.activeRoomSession = null;
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.isConnected = false;
    this.callbacks.onConnectionChange(false);
  }
}
