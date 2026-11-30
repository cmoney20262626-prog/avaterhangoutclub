import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ActivityLogEntry,
  AnimState,
  AuthUser,
  AvatarConfig,
  BrMatchState,
  BrShotVfx,
  ChatMessage,
  ChestSpawn,
  ClientWsMessage,
  ConsumableItem,
  EmoteType,
  FriendRecord,
  GameMode,
  GiftCardRecord,
  HouseListing,
  InventoryEntry,
  PlayerBuff,
  PlayerState,
  ServerWsMessage,
  SkinItem,
  VehicleState,
  VideoItem,
  WatchTogetherState,
} from '../../shared/types';

export interface VoicePeerMeta {
  pc: RTCPeerConnection;
  gainNode: GainNode | null;
  audioEl: HTMLAudioElement | null;
}

const DEFAULT_AVATAR: AvatarConfig = {
  skinTone: '#e0ac69',
  hairStyle: 'fade',
  hairColor: '#1f2937',
  outfitColor: '#0ea5e9',
  accentColor: '#f59e0b',
  accessory: 'headphones',
};

export function useMultiplayer() {
  const [connected, setConnected] = useState(false);
  const [selfId, setSelfId] = useState<string | null>(null);
  const [players, setPlayers] = useState<Record<string, PlayerState>>({});
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [skins, setSkins] = useState<SkinItem[]>([]);
  const skinsRef = useRef<SkinItem[]>([]);
  const [watchTogether, setWatchTogether] = useState<WatchTogetherState>({
    videoId: 'vid-midnight-drift',
    isPlaying: true,
    startedAt: Date.now(),
    djName: 'City Broadcast',
  });
  const [likedIds, setLikedIds] = useState<Record<string, boolean>>({});
  const [micEnabled, setMicEnabled] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);

  // Auth & Owner state (token held strictly in memory, never localStorage)
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const authTokenRef = useRef<string | null>(null);
  const [activityFeed, setActivityFeed] = useState<ActivityLogEntry[]>([]);
  const [kickedNotice, setKickedNotice] = useState<{
    reason: string;
    banned: boolean;
  } | null>(null);

  // Open-World City Systems
  const [houses, setHouses] = useState<HouseListing[]>([]);
  const [chests, setChests] = useState<ChestSpawn[]>([]);
  const [vehicles, setVehicles] = useState<Record<string, VehicleState>>({});
  const vehiclesRef = useRef<Record<string, VehicleState>>({});
  const [consumables, setConsumables] = useState<ConsumableItem[]>([]);
  const [inventory, setInventory] = useState<InventoryEntry[]>([]);
  const [friends, setFriends] = useState<FriendRecord[]>([]);
  const [giftCards, setGiftCards] = useState<GiftCardRecord[]>([]);
  const [energy, setEnergy] = useState(100);
  const [hunger, setHunger] = useState(100);
  const [activeBuff, setActiveBuff] = useState<PlayerBuff | null>(null);
  const [toastNotice, setToastNotice] = useState<{
    id: string;
    text: string;
    kind: 'info' | 'success' | 'warn';
  } | null>(null);
  const [houseInvite, setHouseInvite] = useState<{
    houseId: string;
    houseName: string;
    fromName: string;
    x: number;
    y: number;
    z: number;
  } | null>(null);

  // Battle Royale State
  const [brState, setBrState] = useState<BrMatchState | null>(null);
  const brStateRef = useRef<BrMatchState | null>(null);
  const [brLastShot, setBrLastShot] = useState<BrShotVfx | null>(null);
  const [brRewardSummary, setBrRewardSummary] = useState<{
    cbucks: number;
    xp: number;
    placement: number;
    kills: number;
    isVictory: boolean;
  } | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const selfIdRef = useRef<string | null>(null);
  const playersRef = useRef<Record<string, PlayerState>>({});
  const profileRef = useRef<{ name: string; avatar: AvatarConfig }>({
    name: `Citizen_${Math.floor(100 + Math.random() * 899)}`,
    avatar: DEFAULT_AVATAR,
  });

  const localStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const peersRef = useRef<Map<string, VoicePeerMeta>>(new Map());
  const micMonitorRef = useRef<number | null>(null);
  const lastMoveSentRef = useRef<number>(0);
  const lastVehicleMoveSentRef = useRef<number>(0);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((text: string, kind: 'info' | 'success' | 'warn' = 'info') => {
    const id = String(Date.now()) + Math.random().toString(36).slice(2, 6);
    setToastNotice({ id, text, kind });
    if (toastTimerRef.current !== null) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastNotice((prev) => (prev?.id === id ? null : prev));
    }, 5200);
  }, []);

  const refreshInventory = useCallback(async () => {
    const token = authTokenRef.current;
    if (!token) {
      setInventory([]);
      return;
    }
    try {
      const res = await fetch('/api/inventory', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = (await res.json()) as { catalog?: ConsumableItem[]; inventory?: InventoryEntry[] };
        if (data.catalog) setConsumables(data.catalog);
        if (data.inventory) setInventory(data.inventory);
      }
    } catch {
      // ignore transient
    }
  }, []);

  const refreshFriends = useCallback(async () => {
    const token = authTokenRef.current;
    if (!token) {
      setFriends([]);
      return;
    }
    try {
      const res = await fetch('/api/friends', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = (await res.json()) as { friends?: FriendRecord[] };
        if (data.friends) setFriends(data.friends);
      }
    } catch {
      // ignore transient
    }
  }, []);

  const refreshGiftCards = useCallback(async () => {
    const token = authTokenRef.current;
    if (!token) {
      setGiftCards([]);
      return;
    }
    try {
      const res = await fetch('/api/giftcards', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = (await res.json()) as { cards?: GiftCardRecord[] };
        if (data.cards) setGiftCards(data.cards);
      }
    } catch {
      // ignore transient
    }
  }, []);

  const refreshSkins = useCallback(async () => {
    const token = authTokenRef.current;
    try {
      const res = await fetch('/api/skins', {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      if (res.ok) {
        const data = (await res.json()) as { skins?: SkinItem[] };
        if (data.skins) {
          skinsRef.current = data.skins;
          setSkins(data.skins);
        }
      }
    } catch {
      // ignore transient
    }
  }, []);

  useEffect(() => {
    const sid = selfIdRef.current;
    if (!sid || !authUser) return;
    const current = playersRef.current[sid];
    if (!current) return;
    const resolvedSkin = authUser.equippedSkinId
      ? skins.find((s) => s.id === authUser.equippedSkinId) ?? current.equippedSkin ?? null
      : null;
    if (
      current.equippedSkinId !== authUser.equippedSkinId ||
      current.equippedSkin?.id !== resolvedSkin?.id
    ) {
      const updated: PlayerState = {
        ...current,
        equippedSkinId: authUser.equippedSkinId,
        equippedSkin: resolvedSkin,
      };
      playersRef.current = { ...playersRef.current, [sid]: updated };
      setPlayers(playersRef.current);
    }
  }, [authUser, skins]);

  useEffect(() => {
    refreshSkins();
    if (authToken) {
      refreshInventory();
      refreshFriends();
      refreshGiftCards();
    } else {
      setInventory([]);
      setFriends([]);
      setGiftCards([]);
    }
  }, [authToken, refreshInventory, refreshFriends, refreshGiftCards, refreshSkins]);

  const sendWs = useCallback((msg: ClientWsMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }, []);

  const cleanupPeer = useCallback((peerId: string) => {
    const meta = peersRef.current.get(peerId);
    if (!meta) return;
    meta.pc.close();
    if (meta.audioEl) {
      meta.audioEl.srcObject = null;
      meta.audioEl.remove();
    }
    peersRef.current.delete(peerId);
  }, []);

  const ensurePeerConnection = useCallback(
    (peerId: string, initiator: boolean) => {
      const existing = peersRef.current.get(peerId);
      if (existing) return existing;

      const pc = new RTCPeerConnection({
        iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
      });

      if (localStreamRef.current) {
        for (const track of localStreamRef.current.getTracks()) {
          pc.addTrack(track, localStreamRef.current);
        }
      }

      const meta: VoicePeerMeta = { pc, gainNode: null, audioEl: null };
      peersRef.current.set(peerId, meta);

      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          sendWs({
            type: 'rtc:signal',
            targetId: peerId,
            payload: { candidate: ev.candidate },
          });
        }
      };

      pc.ontrack = (ev) => {
        const remoteStream = ev.streams[0];
        if (!remoteStream) return;

        try {
          if (!audioCtxRef.current) {
            const AudioCtx =
              window.AudioContext ||
              (window as unknown as { webkitAudioContext: typeof AudioContext })
                .webkitAudioContext;
            audioCtxRef.current = new AudioCtx();
          }
          const actx = audioCtxRef.current;
          if (actx.state === 'suspended') {
            actx.resume().catch(() => {});
          }
          const src = actx.createMediaStreamSource(remoteStream);
          const gain = actx.createGain();
          gain.gain.value = 0;
          src.connect(gain);
          gain.connect(actx.destination);
          meta.gainNode = gain;

          const el = document.createElement('audio');
          el.srcObject = remoteStream;
          el.muted = true;
          el.play().catch(() => {});
          meta.audioEl = el;
        } catch {
          const el = document.createElement('audio');
          el.srcObject = remoteStream;
          el.autoplay = true;
          el.play().catch(() => {});
          meta.audioEl = el;
        }
      };

      if (initiator) {
        pc.createOffer()
          .then((offer) => pc.setLocalDescription(offer))
          .then(() => {
            if (pc.localDescription) {
              sendWs({
                type: 'rtc:signal',
                targetId: peerId,
                payload: { sdp: pc.localDescription },
              });
            }
          })
          .catch(() => {});
      }

      return meta;
    },
    [sendWs],
  );

  const handleRtcSignal = useCallback(
    async (fromId: string, payload: unknown) => {
      if (!payload || typeof payload !== 'object') return;
      const data = payload as {
        sdp?: RTCSessionDescriptionInit;
        candidate?: RTCIceCandidateInit;
      };

      const meta = ensurePeerConnection(fromId, false);
      const { pc } = meta;

      try {
        if (data.sdp) {
          await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
          if (data.sdp.type === 'offer') {
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            if (pc.localDescription) {
              sendWs({
                type: 'rtc:signal',
                targetId: fromId,
                payload: { sdp: pc.localDescription },
              });
            }
          }
        } else if (data.candidate) {
          await pc.addIceCandidate(new RTCIceCandidate(data.candidate));
        }
      } catch {
        // Ignore stale ICE race
      }
    },
    [ensurePeerConnection, sendWs],
  );

  useEffect(() => {
    let disposed = false;
    let reconnectTimer: number | null = null;
    let kickedLock = false;

    const connect = () => {
      if (disposed || kickedLock) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        setConnected(true);
        ws.send(
          JSON.stringify({
            type: 'player:join',
            name: profileRef.current.name,
            avatar: profileRef.current.avatar,
          } satisfies ClientWsMessage),
        );
        if (authTokenRef.current) {
          ws.send(
            JSON.stringify({
              type: 'auth:bind',
              token: authTokenRef.current,
            } satisfies ClientWsMessage),
          );
        }
      };

      ws.onmessage = (ev) => {
        let msg: ServerWsMessage;
        try {
          msg = JSON.parse(ev.data) as ServerWsMessage;
        } catch {
          return;
        }

        switch (msg.type) {
          case 'init': {
            selfIdRef.current = msg.selfId;
            setSelfId(msg.selfId);
            const map: Record<string, PlayerState> = {};
            for (const p of msg.players) {
              map[p.id] = p;
            }
            playersRef.current = map;
            setPlayers(map);
            setChatMessages(msg.chatHistory);
            setVideos(msg.videos);
            setWatchTogether(msg.watchTogether);
            skinsRef.current = msg.skins;
            setSkins(msg.skins);
            setHouses(msg.houses);
            setChests(msg.chests);
            const vMap: Record<string, VehicleState> = {};
            for (const v of msg.vehicles) {
              vMap[v.id] = v;
            }
            vehiclesRef.current = vMap;
            setVehicles(vMap);
            setConsumables(msg.consumables);
            brStateRef.current = msg.brState;
            setBrState(msg.brState);
            break;
          }
          case 'player:joined': {
            const next = { ...playersRef.current, [msg.player.id]: msg.player };
            playersRef.current = next;
            setPlayers(next);
            if (localStreamRef.current && msg.player.id !== selfIdRef.current) {
              ensurePeerConnection(msg.player.id, true);
            }
            break;
          }
          case 'player:updated': {
            const next = { ...playersRef.current, [msg.player.id]: msg.player };
            playersRef.current = next;
            setPlayers(next);
            break;
          }
          case 'player:left': {
            const next = { ...playersRef.current };
            delete next[msg.id];
            playersRef.current = next;
            setPlayers(next);
            cleanupPeer(msg.id);
            break;
          }
          case 'chat:message': {
            setChatMessages((prev) => {
              if (prev.some((m) => m.id === msg.message.id)) return prev;
              return [...prev.slice(-49), msg.message];
            });
            break;
          }
          case 'video:updated': {
            setVideos((prev) =>
              prev.map((v) => (v.id === msg.video.id ? msg.video : v)),
            );
            break;
          }
          case 'watch:updated': {
            setWatchTogether(msg.watchTogether);
            break;
          }
          case 'skins:updated': {
            if (authTokenRef.current) {
              refreshSkins();
            } else {
              skinsRef.current = msg.skins;
              setSkins(msg.skins);
            }
            break;
          }
          case 'houses:updated': {
            setHouses(msg.houses);
            break;
          }
          case 'house:invite': {
            setHouseInvite({
              houseId: msg.houseId,
              houseName: msg.houseName,
              fromName: msg.fromName,
              x: msg.x,
              y: msg.y,
              z: msg.z,
            });
            break;
          }
          case 'chests:sync': {
            setChests(msg.chests);
            break;
          }
          case 'chest:reward': {
            const me = selfIdRef.current ? playersRef.current[selfIdRef.current] : null;
            if (me && msg.openerName === me.name) {
              const extras = [
                msg.skinName ? `Skin: ${msg.skinName}` : null,
                msg.itemName ? `Item: ${msg.itemName}` : null,
                msg.bonusNote ?? null,
              ]
                .filter(Boolean)
                .join(' · ');
              showToast(
                `Opened ${msg.tier.toUpperCase()} Chest: +${msg.cbucks} CBucks${extras ? ` · ${extras}` : ''}`,
                'success',
              );
              refreshInventory();
            }
            break;
          }
          case 'vehicles:sync': {
            const vMap: Record<string, VehicleState> = {};
            for (const v of msg.vehicles) vMap[v.id] = v;
            vehiclesRef.current = vMap;
            setVehicles(vMap);
            break;
          }
          case 'vehicle:updated': {
            const nextV = { ...vehiclesRef.current, [msg.vehicle.id]: msg.vehicle };
            vehiclesRef.current = nextV;
            setVehicles(nextV);
            break;
          }
          case 'wallet:updated': {
            setAuthUser((prev) =>
              prev && prev.id === msg.userId ? { ...prev, cbucks: msg.cbucks } : prev,
            );
            break;
          }
          case 'user:synced': {
            setAuthUser(msg.user);
            profileRef.current = {
              name: msg.user.username,
              avatar: msg.user.avatar,
            };
            break;
          }
          case 'friends:updated': {
            refreshFriends();
            break;
          }
          case 'giftcard:received': {
            showToast(
              `Gift card from ${msg.card.creatorName}! Code: ${msg.card.code}`,
              'success',
            );
            refreshGiftCards();
            break;
          }
          case 'br:state': {
            brStateRef.current = msg.state;
            setBrState(msg.state);
            break;
          }
          case 'br:shot_vfx': {
            setBrLastShot(msg.shot);
            break;
          }
          case 'br:reward_granted': {
            setBrRewardSummary({
              cbucks: msg.cbucks,
              xp: msg.xp,
              placement: msg.placement,
              kills: msg.kills,
              isVictory: msg.isVictory,
            });
            break;
          }
          case 'system:toast': {
            showToast(msg.text, msg.kind ?? 'info');
            break;
          }
          case 'session:kicked': {
            kickedLock = true;
            setKickedNotice({ reason: msg.reason, banned: Boolean(msg.banned) });
            if (msg.banned) {
              authTokenRef.current = null;
              setAuthToken(null);
              setAuthUser(null);
            }
            break;
          }
          case 'owner:activity_log': {
            setActivityFeed((prev) => [msg.entry, ...prev].slice(0, 150));
            break;
          }
          case 'rtc:signal': {
            handleRtcSignal(msg.fromId, msg.payload);
            break;
          }
        }
      };

      ws.onclose = () => {
        setConnected(false);
        if (!disposed && !kickedLock) {
          reconnectTimer = window.setTimeout(connect, 1500);
        }
      };
    };

    connect();

    return () => {
      disposed = true;
      if (reconnectTimer !== null) clearTimeout(reconnectTimer);
      if (micMonitorRef.current !== null) clearInterval(micMonitorRef.current);
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      for (const peerId of Array.from(peersRef.current.keys())) {
        cleanupPeer(peerId);
      }
      wsRef.current?.close();
    };
  }, [cleanupPeer, ensurePeerConnection, handleRtcSignal, refreshFriends, refreshGiftCards, refreshInventory, showToast]);

  const bindAuthSession = useCallback(
    (token: string, user: AuthUser) => {
      authTokenRef.current = token;
      setAuthToken(token);
      setAuthUser(user);
      profileRef.current = { name: user.username, avatar: user.avatar };
      sendWs({ type: 'auth:bind', token });
    },
    [sendWs],
  );

  const logoutSession = useCallback(() => {
    authTokenRef.current = null;
    setAuthToken(null);
    setAuthUser(null);
    setActivityFeed([]);
  }, []);

  const updateVoiceProximity = useCallback((selfPos: { x: number; y: number; z: number }) => {
    const actx = audioCtxRef.current;
    if (!actx) return;
    const now = actx.currentTime;

    for (const [peerId, meta] of peersRef.current.entries()) {
      if (!meta.gainNode) continue;
      const peer = playersRef.current[peerId];
      if (!peer) {
        meta.gainNode.gain.setTargetAtTime(0, now, 0.08);
        continue;
      }
      const dist = Math.hypot(peer.x - selfPos.x, peer.y - selfPos.y, peer.z - selfPos.z);
      const gain = dist <= 4 ? 1 : dist >= 18 ? 0 : 1 - (dist - 4) / 14;
      meta.gainNode.gain.setTargetAtTime(gain, now, 0.08);
    }
  }, []);

  const toggleMic = useCallback(async () => {
    if (micEnabled) {
      if (micMonitorRef.current !== null) {
        clearInterval(micMonitorRef.current);
        micMonitorRef.current = null;
      }
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
        localStreamRef.current = null;
      }
      setMicEnabled(false);
      setIsSpeaking(false);
      sendWs({ type: 'player:voice_status', micEnabled: false, isSpeaking: false });
      return;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setVoiceNotice('Microphone API unavailable in this browser context.');
      window.setTimeout(() => setVoiceNotice(null), 4000);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      localStreamRef.current = stream;
      setMicEnabled(true);
      setVoiceNotice(null);
      sendWs({ type: 'player:voice_status', micEnabled: true, isSpeaking: false });

      for (const peerId of Object.keys(playersRef.current)) {
        if (peerId !== selfIdRef.current) {
          ensurePeerConnection(peerId, true);
        }
      }

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!audioCtxRef.current) audioCtxRef.current = new AudioCtx();
      const actx = audioCtxRef.current;
      const src = actx.createMediaStreamSource(stream);
      const analyser = actx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      const bins = new Uint8Array(analyser.frequencyBinCount);
      let prevSpeaking = false;

      micMonitorRef.current = window.setInterval(() => {
        analyser.getByteFrequencyData(bins);
        let sum = 0;
        for (let i = 0; i < bins.length; i++) sum += bins[i];
        const avg = sum / bins.length;
        const speakingNow = avg > 14;
        if (speakingNow !== prevSpeaking) {
          prevSpeaking = speakingNow;
          setIsSpeaking(speakingNow);
          sendWs({
            type: 'player:voice_status',
            micEnabled: true,
            isSpeaking: speakingNow,
          });
        }
      }, 150);
    } catch {
      setVoiceNotice('Microphone permission was denied. Enable mic access for proximity voice.');
      window.setTimeout(() => setVoiceNotice(null), 4500);
    }
  }, [ensurePeerConnection, micEnabled, sendWs]);

  const sendMove = useCallback(
    (
      x: number,
      y: number,
      z: number,
      rotationY: number,
      animState: AnimState,
      zone: string,
    ) => {
      const now = performance.now();
      if (now - lastMoveSentRef.current < 50) return;
      lastMoveSentRef.current = now;
      sendWs({ type: 'player:move', x, y, z, rotationY, animState, zone });
    },
    [sendWs],
  );

  const updateAvatar = useCallback(
    (name: string, avatar: AvatarConfig) => {
      profileRef.current = { name, avatar };
      sendWs({ type: 'player:avatar', name, avatar });
    },
    [sendWs],
  );

  const triggerEmote = useCallback(
    (emote: EmoteType) => {
      if (selfIdRef.current && playersRef.current[selfIdRef.current]) {
        const updated: PlayerState = {
          ...playersRef.current[selfIdRef.current],
          emote,
          emoteTimestamp: Date.now(),
        };
        playersRef.current = { ...playersRef.current, [updated.id]: updated };
        setPlayers(playersRef.current);
      }
      sendWs({ type: 'player:emote', emote });
    },
    [sendWs],
  );

  const sendChat = useCallback(
    (text: string, sharedVideoId?: string, recipientPlayerId?: string) => {
      sendWs({ type: 'chat:send', text, sharedVideoId, recipientPlayerId });
    },
    [sendWs],
  );

  const likeVideo = useCallback(
    (videoId: string) => {
      if (likedIds[videoId]) return;
      setLikedIds((prev) => ({ ...prev, [videoId]: true }));
      setVideos((prev) =>
        prev.map((v) => (v.id === videoId ? { ...v, likes: v.likes + 1 } : v)),
      );
      sendWs({ type: 'video:like', videoId });
    },
    [likedIds, sendWs],
  );

  const commentVideo = useCallback(
    (videoId: string, text: string) => {
      sendWs({ type: 'video:comment', videoId, text });
    },
    [sendWs],
  );

  const shareVideo = useCallback(
    (videoId: string) => {
      sendWs({ type: 'video:share', videoId });
    },
    [sendWs],
  );

  const selectWatchVideo = useCallback(
    (videoId: string) => {
      sendWs({ type: 'watch:select', videoId });
    },
    [sendWs],
  );

  const toggleWatchPlay = useCallback(
    (isPlaying: boolean) => {
      sendWs({ type: 'watch:toggle', isPlaying });
    },
    [sendWs],
  );

  const openChest = useCallback(
    (chestId: string) => {
      sendWs({ type: 'chest:open', chestId });
    },
    [sendWs],
  );

  const enterVehicle = useCallback(
    (vehicleId: string) => {
      sendWs({ type: 'vehicle:enter', vehicleId });
    },
    [sendWs],
  );

  const exitVehicle = useCallback(() => {
    sendWs({ type: 'vehicle:exit' });
  }, [sendWs]);

  const sendVehicleMove = useCallback(
    (
      vehicleId: string,
      x: number,
      y: number,
      z: number,
      rotationY: number,
      speed: number,
      fuel: number,
    ) => {
      const now = performance.now();
      if (now - lastVehicleMoveSentRef.current < 50) return;
      lastVehicleMoveSentRef.current = now;
      sendWs({ type: 'vehicle:move', vehicleId, x, y, z, rotationY, speed, fuel });
    },
    [sendWs],
  );

  const refuelVehicle = useCallback(
    (vehicleId: string) => {
      sendWs({ type: 'vehicle:refuel', vehicleId });
    },
    [sendWs],
  );

  const consumeFoodItem = useCallback(
    async (itemId: string): Promise<{ ok: boolean; error?: string }> => {
      const token = authTokenRef.current;
      if (!token) return { ok: false, error: 'Sign in required' };
      try {
        const res = await fetch('/api/inventory/consume', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ itemId }),
        });
        const data = (await res.json()) as {
          item?: ConsumableItem;
          inventory?: InventoryEntry[];
          error?: string;
        };
        if (!res.ok || !data.item) {
          return { ok: false, error: data.error || 'Could not use item' };
        }
        if (data.inventory) setInventory(data.inventory);
        setEnergy((e) => Math.min(100, e + data.item!.energyRestore));
        setHunger((h) => Math.min(100, h + data.item!.hungerRestore));
        if (data.item.durationSec > 0 && (data.item.speedMultiplier > 1 || data.item.jumpMultiplier > 1)) {
          setActiveBuff({
            label: `${data.item.name} (+${Math.round((data.item.speedMultiplier - 1) * 100)}% Spd)`,
            speedMultiplier: data.item.speedMultiplier,
            jumpMultiplier: data.item.jumpMultiplier,
            expiresAt: Date.now() + data.item.durationSec * 1000,
          });
        }
        showToast(
          `Consumed ${data.item.name}! +${data.item.energyRestore} Energy, +${data.item.hungerRestore} Hunger`,
          'success',
        );
        return { ok: true };
      } catch {
        return { ok: false, error: 'Network error' };
      }
    },
    [showToast],
  );

  const applyMeterDrain = useCallback((dEnergy: number, dHunger: number) => {
    setEnergy((e) => Math.max(0, Number((e - dEnergy).toFixed(2))));
    setHunger((h) => Math.max(0, Number((h - dHunger).toFixed(2))));
    setActiveBuff((prev) => (prev && prev.expiresAt <= Date.now() ? null : prev));
  }, []);

  const switchGameMode = useCallback(
    (mode: GameMode) => {
      if (mode === 'city') setBrRewardSummary(null);
      sendWs({ type: 'mode:switch', mode });
    },
    [sendWs],
  );

  const joinBrQueue = useCallback(() => {
    setBrRewardSummary(null);
    sendWs({ type: 'br:queue_join' });
  }, [sendWs]);

  const leaveBrQueue = useCallback(() => {
    setBrRewardSummary(null);
    sendWs({ type: 'br:queue_leave' });
  }, [sendWs]);

  const startBrMatchNow = useCallback(() => {
    setBrRewardSummary(null);
    sendWs({ type: 'br:start_now' });
  }, [sendWs]);

  const openBrChest = useCallback(
    (chestId: string) => {
      sendWs({ type: 'br:chest_open', chestId });
    },
    [sendWs],
  );

  const pickupBrLoot = useCallback(
    (lootId: string) => {
      sendWs({ type: 'br:loot_pickup', lootId });
    },
    [sendWs],
  );

  const selectBrWeapon = useCallback(
    (slotIdx: number) => {
      sendWs({ type: 'br:select_weapon', slotIdx });
    },
    [sendWs],
  );

  const useBrMed = useCallback(
    (medId: string) => {
      sendWs({ type: 'br:use_med', medId });
    },
    [sendWs],
  );

  const shootBr = useCallback(
    (origin: { x: number; y: number; z: number }, dir: { x: number; y: number; z: number }) => {
      sendWs({
        type: 'br:shoot',
        originX: origin.x,
        originY: origin.y,
        originZ: origin.z,
        dirX: dir.x,
        dirY: dir.y,
        dirZ: dir.z,
      });
    },
    [sendWs],
  );

  const selfPlayer = selfId ? players[selfId] ?? null : null;
  const gameMode: GameMode = selfPlayer?.mode ?? 'city';

  return {
    connected,
    selfId,
    selfPlayer,
    gameMode,
    players,
    playersRef,
    chatMessages,
    videos,
    skins,
    watchTogether,
    likedIds,
    micEnabled,
    isSpeaking,
    voiceNotice,
    authUser,
    authToken,
    setAuthUser,
    activityFeed,
    setActivityFeed,
    kickedNotice,
    houses,
    setHouses,
    chests,
    vehicles,
    vehiclesRef,
    consumables,
    inventory,
    setInventory,
    friends,
    setFriends,
    giftCards,
    setGiftCards,
    energy,
    hunger,
    activeBuff,
    toastNotice,
    setToastNotice,
    houseInvite,
    dismissHouseInvite: () => setHouseInvite(null),
    brState,
    brStateRef,
    brLastShot,
    brRewardSummary,
    dismissBrReward: () => setBrRewardSummary(null),
    showToast,
    refreshSkins,
    refreshInventory,
    refreshFriends,
    refreshGiftCards,
    bindAuthSession,
    logoutSession,
    toggleMic,
    updateVoiceProximity,
    sendMove,
    updateAvatar,
    triggerEmote,
    sendChat,
    likeVideo,
    commentVideo,
    shareVideo,
    selectWatchVideo,
    toggleWatchPlay,
    openChest,
    enterVehicle,
    exitVehicle,
    sendVehicleMove,
    refuelVehicle,
    consumeFoodItem,
    applyMeterDrain,
    switchGameMode,
    joinBrQueue,
    leaveBrQueue,
    startBrMatchNow,
    openBrChest,
    pickupBrLoot,
    selectBrWeapon,
    useBrMed,
    shootBr,
  };
}

