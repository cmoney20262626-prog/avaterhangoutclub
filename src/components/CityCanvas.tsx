import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type {
  AnimState,
  BrLootChest,
  BrLootDrop,
  BrMatchState,
  BrShotVfx,
  ChatMessage,
  ChestSpawn,
  EmoteType,
  GameMode,
  HouseListing,
  PlayerBuff,
  PlayerState,
  TimeOfDay,
  VehicleState,
  VideoItem,
  WatchTogetherState,
} from '../../shared/types';
import {
  animateAvatarRig,
  buildAvatarConfigKey,
  buildAvatarRig,
  buildBrChestMesh,
  buildBrLootMesh,
  buildChestMesh,
  buildStormCircleRig,
  buildVehicleMesh,
  disposeObject3D,
  syncBattleRoyaleRigVisuals,
  syncHeldItemVisual,
  type AvatarRig,
  type BrLootRig,
  type ChestRig,
  type VehicleRig,
} from '../engine/avatarBuilder';
import {
  applyTimeOfDay,
  buildCityWorld,
  getGroundHeightAt,
  getPlayerZone,
  resolvePlayerCollisions,
} from '../engine/cityWorld';
import { renderVideoFrame } from '../engine/videoEngine';

export interface TouchInputState {
  moveX: number;
  moveY: number;
  sprint: boolean;
  jumpRequested: boolean;
}

export interface TeleportTarget {
  x: number;
  y: number;
  z: number;
  yaw?: number;
  nonce: number;
}

interface CityCanvasProps {
  selfId: string | null;
  gameMode: GameMode;
  players: Record<string, PlayerState>;
  playersRef: React.MutableRefObject<Record<string, PlayerState>>;
  chatMessages: ChatMessage[];
  videos: VideoItem[];
  watchTogether: WatchTogetherState;
  timeOfDay: TimeOfDay;
  houses: HouseListing[];
  chests: ChestSpawn[];
  vehiclesRef: React.MutableRefObject<Record<string, VehicleState>>;
  activeBuff: PlayerBuff | null;
  brState: BrMatchState | null;
  brStateRef: React.MutableRefObject<BrMatchState | null>;
  brLastShot: BrShotVfx | null;
  touchInputRef: React.MutableRefObject<TouchInputState>;
  teleportTarget: TeleportTarget | null;
  onMove: (
    x: number,
    y: number,
    z: number,
    rotationY: number,
    animState: AnimState,
    zone: string,
  ) => void;
  onZoneChange: (zone: string) => void;
  onNearScreenChange: (screenLabel: string | null) => void;
  onScreenClick: () => void;
  onUpdateVoiceProximity: (pos: { x: number; y: number; z: number }) => void;
  onNearLiftPadChange: (direction: 'up' | 'down' | null) => void;
  onNearChestChange: (chest: ChestSpawn | null) => void;
  onNearVehicleChange: (vehicle: VehicleState | null) => void;
  onNearGasPumpChange: (near: boolean) => void;
  onNearHouseChange: (house: HouseListing | null) => void;
  onNearVendorChange: (vendor: string | null) => void;
  onNearPortalChange: (near: boolean) => void;
  onNearBrChestChange: (chest: BrLootChest | null) => void;
  onNearBrLootChange: (loot: BrLootDrop | null) => void;
  onOpenChest: (chestId: string) => void;
  onEnterVehicle: (vehicleId: string) => void;
  onExitVehicle: () => void;
  onVehicleMove: (
    vehicleId: string,
    x: number,
    y: number,
    z: number,
    rotationY: number,
    speed: number,
    fuel: number,
  ) => void;
  onRefuelVehicle: (vehicleId: string) => void;
  onOpenHouses: () => void;
  onOpenFood: () => void;
  onEnterBrPortal: () => void;
  onOpenBrChest: (chestId: string) => void;
  onPickupBrLoot: (lootId: string) => void;
  onSelectBrWeapon: (slotIdx: number) => void;
  onUseBrMed: (medId: string) => void;
  onShootBr: (
    origin: { x: number; y: number; z: number },
    dir: { x: number; y: number; z: number },
  ) => void;
  onSelectPlayer: (player: PlayerState) => void;
  onMeterDrain: (dEnergy: number, dHunger: number) => void;
}

// Pre-allocated math helpers outside render loop (zero per-frame GC)
const _camForward = new THREE.Vector3();
const _camRight = new THREE.Vector3();
const _moveVec = new THREE.Vector3();
const _targetCamPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
const _projVec = new THREE.Vector3();
const _pointerNdc = new THREE.Vector2();
const _vehPos = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function CityCanvas({
  selfId,
  gameMode,
  players,
  playersRef,
  chatMessages,
  videos,
  watchTogether,
  timeOfDay,
  houses,
  chests,
  vehiclesRef,
  activeBuff,
  brStateRef,
  brLastShot,
  touchInputRef,
  teleportTarget,
  onMove,
  onZoneChange,
  onNearScreenChange,
  onScreenClick,
  onUpdateVoiceProximity,
  onNearLiftPadChange,
  onNearChestChange,
  onNearVehicleChange,
  onNearGasPumpChange,
  onNearHouseChange,
  onNearVendorChange,
  onNearPortalChange,
  onNearBrChestChange,
  onNearBrLootChange,
  onOpenChest,
  onEnterVehicle,
  onExitVehicle,
  onVehicleMove,
  onRefuelVehicle,
  onOpenHouses,
  onOpenFood,
  onEnterBrPortal,
  onOpenBrChest,
  onPickupBrLoot,
  onSelectBrWeapon,
  onUseBrMed,
  onShootBr,
  onSelectPlayer,
  onMeterDrain,
}: CityCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const labelContainerRef = useRef<HTMLDivElement | null>(null);
  const labelElsRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const [webglError, setWebglError] = useState(false);

  // Synced refs so the stable WebGL loop never restarts on UI state updates
  const selfIdRef = useRef<string | null>(selfId);
  const gameModeRef = useRef<GameMode>(gameMode);
  const videosRef = useRef<VideoItem[]>(videos);
  const watchRef = useRef<WatchTogetherState>(watchTogether);
  const timeOfDayRef = useRef<TimeOfDay>(timeOfDay);
  const housesRef = useRef<HouseListing[]>(houses);
  const chestsRef = useRef<ChestSpawn[]>(chests);
  const activeBuffRef = useRef<PlayerBuff | null>(activeBuff);
  const pendingShotsRef = useRef<BrShotVfx[]>([]);
  const worldUpdateHouseSignsRef = useRef<((h: HouseListing[]) => void) | null>(null);
  const latestBubbleByPlayerRef = useRef<Record<string, ChatMessage>>({});
  const callbacksRef = useRef({
    onMove,
    onZoneChange,
    onNearScreenChange,
    onScreenClick,
    onUpdateVoiceProximity,
    onNearLiftPadChange,
    onNearChestChange,
    onNearVehicleChange,
    onNearGasPumpChange,
    onNearHouseChange,
    onNearVendorChange,
    onNearPortalChange,
    onNearBrChestChange,
    onNearBrLootChange,
    onOpenChest,
    onEnterVehicle,
    onExitVehicle,
    onVehicleMove,
    onRefuelVehicle,
    onOpenHouses,
    onOpenFood,
    onEnterBrPortal,
    onOpenBrChest,
    onPickupBrLoot,
    onSelectBrWeapon,
    onUseBrMed,
    onShootBr,
    onSelectPlayer,
    onMeterDrain,
  });

  selfIdRef.current = selfId;
  gameModeRef.current = gameMode;
  videosRef.current = videos;
  watchRef.current = watchTogether;
  timeOfDayRef.current = timeOfDay;
  housesRef.current = houses;
  chestsRef.current = chests;
  activeBuffRef.current = activeBuff;
  callbacksRef.current = {
    onMove,
    onZoneChange,
    onNearScreenChange,
    onScreenClick,
    onUpdateVoiceProximity,
    onNearLiftPadChange,
    onNearChestChange,
    onNearVehicleChange,
    onNearGasPumpChange,
    onNearHouseChange,
    onNearVendorChange,
    onNearPortalChange,
    onNearBrChestChange,
    onNearBrLootChange,
    onOpenChest,
    onEnterVehicle,
    onExitVehicle,
    onVehicleMove,
    onRefuelVehicle,
    onOpenHouses,
    onOpenFood,
    onEnterBrPortal,
    onOpenBrChest,
    onPickupBrLoot,
    onSelectBrWeapon,
    onUseBrMed,
    onShootBr,
    onSelectPlayer,
    onMeterDrain,
  };

  useEffect(() => {
    if (brLastShot) {
      pendingShotsRef.current.push(brLastShot);
    }
  }, [brLastShot]);

  useEffect(() => {
    if (worldUpdateHouseSignsRef.current) {
      worldUpdateHouseSignsRef.current(houses);
    }
  }, [houses]);

  // Track recent chat bubbles per player (visible for 7.5 seconds)
  useEffect(() => {
    const map: Record<string, ChatMessage> = {};
    const cutoff = Date.now() - 7500;
    for (const msg of chatMessages) {
      if (msg.playerId !== 'system' && msg.timestamp >= cutoff) {
        map[msg.playerId] = msg;
      }
    }
    latestBubbleByPlayerRef.current = map;
  }, [chatMessages]);

  // Apply teleport requests
  const pendingTeleportRef = useRef<TeleportTarget | null>(null);
  useEffect(() => {
    if (teleportTarget) {
      pendingTeleportRef.current = teleportTarget;
    }
  }, [teleportTarget]);

  // Update DOM bubble content whenever players or chat messages update
  useEffect(() => {
    const now = Date.now();
    for (const [id, el] of labelElsRef.current.entries()) {
      const p = players[id];
      if (!p) continue;
      const nameSpan = el.querySelector('[data-role="name"]') as HTMLElement | null;
      const roleSpan = el.querySelector('[data-role="role"]') as HTMLElement | null;
      const micSpan = el.querySelector('[data-role="mic"]') as HTMLElement | null;
      const bubbleBox = el.querySelector('[data-role="bubble"]') as HTMLElement | null;
      if (nameSpan) nameSpan.textContent = p.name;
      if (roleSpan) {
        roleSpan.style.display = p.role === 'owner' ? 'inline-flex' : 'none';
      }
      if (micSpan) {
        micSpan.style.display = p.micEnabled ? 'inline-flex' : 'none';
        micSpan.style.color = p.isSpeaking ? '#22d3ee' : '#94a3b8';
      }
      const msg = latestBubbleByPlayerRef.current[id];
      if (bubbleBox) {
        if (msg && now - msg.timestamp < 7500) {
          bubbleBox.textContent = msg.sharedVideoTitle
            ? `Shared: ${msg.sharedVideoTitle}`
            : msg.isDm
              ? `DM · ${msg.text}`
              : msg.text;
          bubbleBox.style.display = 'block';
        } else {
          bubbleBox.style.display = 'none';
        }
      }
    }
  }, [players, chatMessages]);

  useEffect(() => {
    const mountEl = mountRef.current;
    if (!mountEl) return;

    const isSoftwareGl = detectSoftwareGl();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(mountEl.clientWidth, mountEl.clientHeight);
    mountEl.innerHTML = '';
    mountEl.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError(true);
    };
    const handleContextRestored = () => setWebglError(false);
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const scene = new THREE.Scene();
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(
      58,
      Math.max(1, mountEl.clientWidth) / Math.max(1, mountEl.clientHeight),
      0.1,
      260,
    );

    const world = buildCityWorld(scene, renderer, isSoftwareGl);
    worldUpdateHouseSignsRef.current = world.updateHouseSigns;
    if (housesRef.current.length > 0) {
      world.updateHouseSigns(housesRef.current);
    }

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Local Player & Vehicle Physics State
    const localPos = new THREE.Vector3(0, 0, 7.5);
    let localVelY = 0;
    let localRotY = Math.PI;
    let isGrounded = true;
    let camYaw = 0;
    let camPitch = 0.34;
    let camDistance = 9.5;
    let lastZone = 'Central Plaza';
    let lastScreenLabel: string | null = null;
    let lastLiftDir: 'up' | 'down' | null = null;
    let nearChestId: string | null = null;
    let nearVehicleId: string | null = null;
    let nearGasPump = false;
    let nearHouseId: string | null = null;
    let nearVendorName: string | null = null;
    let nearPortal = false;
    let nearBrChestId: string | null = null;
    let nearBrLootId: string | null = null;

    let activeDriveId: string | null = null;
    let driveSpeed = 0;
    let driveFuel = 100;
    let meterAccTime = 0;
    let energyDrainAcc = 0;
    let hungerDrainAcc = 0;
    let lastBrDropMatchId = '';
    let brAimZoom = false;

    // Registries
    const rigs = new Map<string, AvatarRig>();
    const chestRigs = new Map<string, { rig: ChestRig; tier: string }>();
    const vehicleRigs = new Map<string, VehicleRig>();
    const brChestRigs = new Map<string, { rig: ChestRig; rarity: string }>();
    const brLootRigs = new Map<string, BrLootRig>();
    const stormRig = buildStormCircleRig();
    scene.add(stormRig.root);

    const activeTracers: Array<{ mesh: THREE.Mesh; expiresAt: number }> = [];
    const remoteTargets = new Map<
      string,
      { pos: THREE.Vector3; rotY: number; animState: AnimState; emote: EmoteType; speaking: boolean }
    >();

    // Input Tracking
    const keys: Record<string, boolean> = {};
    let isDragging = false;
    let dragMoved = false;
    let prevPtrX = 0;
    let prevPtrY = 0;
    const raycaster = new THREE.Raycaster();

    const fireBrWeapon = () => {
      if (gameModeRef.current !== 'br') return;
      const br = brStateRef.current;
      const myId = selfIdRef.current;
      if (!br || !myId) return;
      const me = br.combatants[myId];
      if (!me || !me.alive || me.gliding || (br.phase !== 'active' && br.phase !== 'dropping')) return;

      // Shoot forward along camera direction from chest height
      const aimDir = new THREE.Vector3();
      camera.getWorldDirection(aimDir);
      localRotY = Math.atan2(aimDir.x, aimDir.z);
      callbacksRef.current.onShootBr(
        { x: localPos.x, y: localPos.y + 1.32, z: localPos.z },
        { x: aimDir.x, y: aimDir.y * 0.85, z: aimDir.z },
      );
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      keys[e.code] = true;
      if (e.code === 'Space') {
        e.preventDefault();
      }
      if (gameModeRef.current === 'br') {
        if (e.code === 'Digit1') callbacksRef.current.onSelectBrWeapon(0);
        if (e.code === 'Digit2') callbacksRef.current.onSelectBrWeapon(1);
        if (e.code === 'Digit3') callbacksRef.current.onSelectBrWeapon(2);
        if (e.code === 'Digit4' || e.code === 'Digit5') {
          const br = brStateRef.current;
          const me = selfIdRef.current ? br?.combatants[selfIdRef.current] : null;
          const idx = e.code === 'Digit4' ? 0 : 1;
          if (me?.meds[idx]) {
            callbacksRef.current.onUseBrMed(me.meds[idx].spec.id);
          }
        }
        if (e.code === 'KeyG') {
          fireBrWeapon();
        }
      }
      if (e.code === 'KeyF' && gameModeRef.current === 'city') {
        if (activeDriveId) {
          const v = vehiclesRef.current[activeDriveId];
          if (v) {
            localPos.set(v.x + 2.2, 0, v.z);
          }
          activeDriveId = null;
          driveSpeed = 0;
          callbacksRef.current.onExitVehicle();
        } else if (nearVehicleId) {
          const v = vehiclesRef.current[nearVehicleId];
          if (v && !v.driverId) {
            activeDriveId = v.id;
            driveSpeed = 0;
            driveFuel = v.fuel;
            callbacksRef.current.onEnterVehicle(v.id);
          }
        }
      }
      if (e.code === 'KeyE') {
        if (gameModeRef.current === 'br') {
          if (nearBrChestId) {
            callbacksRef.current.onOpenBrChest(nearBrChestId);
          } else if (nearBrLootId) {
            callbacksRef.current.onPickupBrLoot(nearBrLootId);
          }
        } else if (nearPortal) {
          callbacksRef.current.onEnterBrPortal();
        } else if (lastLiftDir) {
          if (lastLiftDir === 'up') {
            localPos.set(18.5, 4.22, 5.5);
          } else {
            localPos.set(14.5, 0, 5.5);
          }
          localVelY = 0;
          isGrounded = true;
        } else if (nearChestId) {
          callbacksRef.current.onOpenChest(nearChestId);
        } else if (nearGasPump && activeDriveId) {
          callbacksRef.current.onRefuelVehicle(activeDriveId);
        } else if (nearVendorName) {
          callbacksRef.current.onOpenFood();
        } else if (nearHouseId) {
          callbacksRef.current.onOpenHouses();
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keys[e.code] = false;
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button === 2 && gameModeRef.current === 'br') {
        brAimZoom = true;
        return;
      }
      isDragging = true;
      dragMoved = false;
      prevPtrX = e.clientX;
      prevPtrY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!isDragging) return;
      const dx = e.clientX - prevPtrX;
      const dy = e.clientY - prevPtrY;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) dragMoved = true;
      camYaw -= dx * 0.0055;
      camPitch = THREE.MathUtils.clamp(camPitch + dy * 0.0045, 0.08, 1.05);
      prevPtrX = e.clientX;
      prevPtrY = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      if (e.button === 2) {
        brAimZoom = false;
        return;
      }
      if (isDragging && !dragMoved) {
        const rect = renderer.domElement.getBoundingClientRect();
        _pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        _pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(_pointerNdc, camera);

        if (gameModeRef.current === 'br') {
          const hits = raycaster.intersectObjects(scene.children, true);
          for (const hit of hits) {
            let obj: THREE.Object3D | null = hit.object;
            while (obj) {
              if (obj.userData?.brChestId) {
                callbacksRef.current.onOpenBrChest(obj.userData.brChestId as string);
                isDragging = false;
                return;
              }
              if (obj.userData?.brLootId) {
                callbacksRef.current.onPickupBrLoot(obj.userData.brLootId as string);
                isDragging = false;
                return;
              }
              obj = obj.parent;
            }
          }
          // Left-click anywhere in BR mode fires weapon toward crosshair
          fireBrWeapon();
          isDragging = false;
          return;
        }

        // Collect interactive meshes in City Mode
        const screenMeshes = world.screens.map((s) => s.mesh);
        const screenHits = raycaster.intersectObjects(screenMeshes, false);
        if (screenHits.length > 0) {
          callbacksRef.current.onScreenClick();
          isDragging = false;
          return;
        }

        const hits = raycaster.intersectObjects(scene.children, true);
        for (const hit of hits) {
          let obj: THREE.Object3D | null = hit.object;
          while (obj) {
            if (obj.userData?.brPortal) {
              callbacksRef.current.onEnterBrPortal();
              isDragging = false;
              return;
            }
            if (obj.userData?.chestId) {
              callbacksRef.current.onOpenChest(obj.userData.chestId as string);
              isDragging = false;
              return;
            }
            if (obj.userData?.vehicleId) {
              const vid = obj.userData.vehicleId as string;
              if (activeDriveId === vid) {
                callbacksRef.current.onExitVehicle();
                activeDriveId = null;
              } else {
                const v = vehiclesRef.current[vid];
                if (v && !v.driverId && localPos.distanceTo(hit.point) < 12) {
                  activeDriveId = vid;
                  driveSpeed = 0;
                  driveFuel = v.fuel;
                  callbacksRef.current.onEnterVehicle(vid);
                }
              }
              isDragging = false;
              return;
            }
            if (obj.userData?.houseId) {
              callbacksRef.current.onOpenHouses();
              isDragging = false;
              return;
            }
            if (obj.userData?.foodVendor) {
              callbacksRef.current.onOpenFood();
              isDragging = false;
              return;
            }
            if (obj.userData?.gasPump && activeDriveId) {
              callbacksRef.current.onRefuelVehicle(activeDriveId);
              isDragging = false;
              return;
            }
            if (obj.userData?.playerId && obj.userData.playerId !== selfIdRef.current) {
              const clicked = playersRef.current[obj.userData.playerId as string];
              if (clicked) {
                callbacksRef.current.onSelectPlayer(clicked);
                isDragging = false;
                return;
              }
            }
            obj = obj.parent;
          }
        }
      }
      isDragging = false;
    };
    const onContextMenu = (e: MouseEvent) => {
      if (gameModeRef.current === 'br') e.preventDefault();
    };

    const onWheel = (e: WheelEvent) => {
      camDistance = THREE.MathUtils.clamp(camDistance + e.deltaY * 0.008, 4.5, 22);
    };

    const onResize = () => {
      if (!mountEl) return;
      const w = Math.max(1, mountEl.clientWidth);
      const h = Math.max(1, mountEl.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('resize', onResize);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: true });

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;
    let lastScreenDraw = 0;
    let lastBubbleCleanup = 0;

    function getOrCreateLabelEl(id: string, player: PlayerState): HTMLDivElement | null {
      const container = labelContainerRef.current;
      if (!container) return null;
      let el = labelElsRef.current.get(id);
      if (el) return el;

      el = document.createElement('div');
      el.className = 'absolute top-0 left-0 pointer-events-none flex flex-col items-center';
      el.style.transform = 'translate(-9999px, -9999px)';

      const bubble = document.createElement('div');
      bubble.dataset.role = 'bubble';
      bubble.className =
        'mb-1.5 max-w-[200px] px-2.5 py-1.5 rounded-xl bg-slate-900/95 border border-white/15 text-white text-xs font-medium leading-snug text-center shadow-lg break-words';
      bubble.style.display = 'none';

      const tag = document.createElement('div');
      tag.className =
        'px-2 py-0.5 rounded-md bg-slate-950/80 border border-white/10 text-[11px] font-medium text-slate-100 flex items-center gap-1 whitespace-nowrap';

      const nameSpan = document.createElement('span');
      nameSpan.dataset.role = 'name';
      nameSpan.textContent = player.name;

      const roleSpan = document.createElement('span');
      roleSpan.dataset.role = 'role';
      roleSpan.textContent = 'Owner';
      roleSpan.className = 'text-[10px] font-semibold text-amber-400';
      roleSpan.style.display = player.role === 'owner' ? 'inline-flex' : 'none';

      const micSpan = document.createElement('span');
      micSpan.dataset.role = 'mic';
      micSpan.textContent = '●';
      micSpan.style.fontSize = '9px';
      micSpan.style.display = player.micEnabled ? 'inline-flex' : 'none';

      tag.appendChild(roleSpan);
      tag.appendChild(nameSpan);
      tag.appendChild(micSpan);
      el.appendChild(bubble);
      el.appendChild(tag);
      container.appendChild(el);
      labelElsRef.current.set(id, el);
      return el;
    }

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const rawDelta = clock.getDelta();
      const dt = Math.min(rawDelta, 0.08);
      const elapsed = clock.getElapsedTime();

      // 1. Handle Teleport Requests (exits vehicle if currently driving)
      if (pendingTeleportRef.current) {
        const tp = pendingTeleportRef.current;
        pendingTeleportRef.current = null;
        if (activeDriveId) {
          activeDriveId = null;
          driveSpeed = 0;
          callbacksRef.current.onExitVehicle();
        }
        localPos.set(tp.x, tp.y, tp.z);
        localVelY = 0;
        isGrounded = true;
        if (typeof tp.yaw === 'number') {
          camYaw = tp.yaw;
          localRotY = tp.yaw + Math.PI;
        }
      }

      // 2. Day/Sunset/Night Smooth Lighting Transition
      applyTimeOfDay(scene, world, timeOfDayRef.current, dt);

      const isBr = gameModeRef.current === 'br';
      const brState = brStateRef.current;

      // 3. Animate City World Kinetics (Fountain rings, lift pad rings, BR portal)
      world.fountainRings[0].rotation.y = elapsed * 0.7;
      world.fountainRings[0].rotation.x = Math.sin(elapsed * 0.8) * 0.35;
      world.fountainRings[1].rotation.y = -elapsed * 1.1;
      world.fountainRings[1].rotation.z = Math.cos(elapsed * 0.9) * 0.4;
      for (const ring of world.liftPadRings) {
        ring.position.y = (ring.position.y > 2 ? 4.55 : 0.35) + Math.sin(elapsed * 3) * 0.08;
      }
      world.brPortalGroup.visible = !isBr;
      world.brPortalRing.rotation.z = elapsed * 1.4;

      // 4. Sync & Animate Social Loot Chests (visible in City mode only)
      const currentChests = chestsRef.current;
      for (const c of currentChests) {
        let entry = chestRigs.get(c.id);
        if (!entry || entry.tier !== c.tier) {
          if (entry) scene.remove(entry.rig.root);
          const rig = buildChestMesh(c.tier, c.id);
          rig.root.position.set(c.x, c.y, c.z);
          scene.add(rig.root);
          entry = { rig, tier: c.tier };
          chestRigs.set(c.id, entry);
        }
        entry.rig.root.visible = !isBr && c.active;
        if (!isBr && c.active) {
          entry.rig.gem.rotation.y = elapsed * 2.2;
          entry.rig.gem.position.y = 1.25 + Math.sin(elapsed * 3.1) * 0.12;
        }
      }

      // 4B. Sync Battle Royale Chests, Floor Loot, Storm Circle & Tracers
      if (isBr && brState) {
        if (brState.phase === 'dropping' && brState.matchId !== lastBrDropMatchId) {
          lastBrDropMatchId = brState.matchId;
          const myIdInit = selfIdRef.current;
          const myCombatant = myIdInit ? brState.combatants[myIdInit] : null;
          if (myCombatant) {
            localPos.set(myCombatant.x, myCombatant.y, myCombatant.z);
            localVelY = 0;
            isGrounded = false;
          }
        } else if (brState.phase === 'lobby') {
          lastBrDropMatchId = '';
        }

        // BR Chests
        const seenBrChests = new Set<string>();
        for (const ch of brState.chests) {
          seenBrChests.add(ch.id);
          let entry = brChestRigs.get(ch.id);
          if (!entry || entry.rarity !== ch.rarity) {
            if (entry) scene.remove(entry.rig.root);
            const rig = buildBrChestMesh(ch.rarity, ch.id);
            rig.root.position.set(ch.x, ch.y, ch.z);
            scene.add(rig.root);
            entry = { rig, rarity: ch.rarity };
            brChestRigs.set(ch.id, entry);
          }
          entry.rig.root.visible = !ch.opened && (brState.phase === 'dropping' || brState.phase === 'active');
          if (entry.rig.root.visible) {
            entry.rig.gem.rotation.y = elapsed * 2.6;
            entry.rig.gem.position.y = 1.28 + Math.sin(elapsed * 3.6) * 0.14;
          }
        }
        for (const [id, entry] of brChestRigs.entries()) {
          if (!seenBrChests.has(id)) {
            scene.remove(entry.rig.root);
            brChestRigs.delete(id);
          }
        }

        // BR Floor Loot
        const seenDrops = new Set<string>();
        for (const drop of brState.floorLoot) {
          seenDrops.add(drop.id);
          let lRig = brLootRigs.get(drop.id);
          if (!lRig) {
            lRig = buildBrLootMesh(drop);
            scene.add(lRig.root);
            brLootRigs.set(drop.id, lRig);
          }
          lRig.root.visible = brState.phase === 'dropping' || brState.phase === 'active';
          if (lRig.root.visible) {
            lRig.itemMesh.rotation.y = elapsed * 2.0;
            lRig.itemMesh.position.y = 0.46 + Math.sin(elapsed * 3.0) * 0.1;
          }
        }
        for (const [id, lRig] of brLootRigs.entries()) {
          if (!seenDrops.has(id)) {
            scene.remove(lRig.root);
            brLootRigs.delete(id);
          }
        }

        // Shrinking 3D Storm Circle
        if (brState.phase === 'dropping' || brState.phase === 'active') {
          stormRig.root.visible = true;
          stormRig.root.position.set(brState.storm.centerX, 0, brState.storm.centerZ);
          const rad = Math.max(2, brState.storm.currentRadius);
          stormRig.root.scale.set(rad, 1, rad);
        } else {
          stormRig.root.visible = false;
        }
      } else {
        stormRig.root.visible = false;
        for (const entry of brChestRigs.values()) entry.rig.root.visible = false;
        for (const lRig of brLootRigs.values()) lRig.root.visible = false;
      }

      // Spawn new BR Shot Tracer VFX
      while (pendingShotsRef.current.length > 0) {
        const shot = pendingShotsRef.current.shift()!;
        const start = new THREE.Vector3(shot.fromX, shot.fromY, shot.fromZ);
        const end = new THREE.Vector3(shot.toX, shot.toY, shot.toZ);
        const dist = Math.max(0.2, start.distanceTo(end));
        const beamGeo = new THREE.CylinderGeometry(0.035, 0.035, dist, 6);
        beamGeo.rotateX(Math.PI / 2);
        const beamMat = new THREE.MeshBasicMaterial({
          color: shot.color || '#fde047',
          transparent: true,
          opacity: 0.92,
        });
        const beamMesh = new THREE.Mesh(beamGeo, beamMat);
        beamMesh.position.copy(start).lerp(end, 0.5);
        beamMesh.lookAt(end);
        scene.add(beamMesh);
        activeTracers.push({ mesh: beamMesh, expiresAt: performance.now() + 140 });
      }
      const nowPerf = performance.now();
      for (let i = activeTracers.length - 1; i >= 0; i--) {
        if (nowPerf >= activeTracers[i].expiresAt) {
          const t = activeTracers[i];
          scene.remove(t.mesh);
          t.mesh.geometry.dispose();
          (t.mesh.material as THREE.Material).dispose();
          activeTracers.splice(i, 1);
        }
      }

      // 5. Sync & Render Vehicles (City mode only)
      const currentVehicles = vehiclesRef.current;
      const myId = selfIdRef.current;
      const selfPlayerState = myId ? playersRef.current[myId] : null;
      if (isBr && activeDriveId) {
        activeDriveId = null;
        driveSpeed = 0;
      } else if (!isBr && selfPlayerState?.vehicleId && activeDriveId !== selfPlayerState.vehicleId) {
        activeDriveId = selfPlayerState.vehicleId;
        const v = currentVehicles[activeDriveId];
        if (v) driveFuel = v.fuel;
      }

      for (const v of Object.values(currentVehicles)) {
        let vRig = vehicleRigs.get(v.id);
        if (!vRig) {
          vRig = buildVehicleMesh(v);
          vRig.root.traverse((obj) => {
            obj.userData.vehicleId = v.id;
          });
          vRig.root.position.set(v.x, v.y, v.z);
          vRig.root.rotation.y = v.rotationY;
          scene.add(vRig.root);
          vehicleRigs.set(v.id, vRig);
        }
        vRig.root.visible = !isBr;

        const isDrivingThis = activeDriveId === v.id;
        if (isDrivingThis) {
          // Sync latest fuel from server when refueled
          if (v.fuel > driveFuel + 5) {
            driveFuel = v.fuel;
          }
        } else {
          vRig.root.position.x = THREE.MathUtils.damp(vRig.root.position.x, v.x, 12, dt);
          vRig.root.position.y = THREE.MathUtils.damp(vRig.root.position.y, v.y, 12, dt);
          vRig.root.position.z = THREE.MathUtils.damp(vRig.root.position.z, v.z, 12, dt);
          let rDiff = v.rotationY - vRig.root.rotation.y;
          while (rDiff > Math.PI) rDiff -= Math.PI * 2;
          while (rDiff < -Math.PI) rDiff += Math.PI * 2;
          vRig.root.rotation.y += rDiff * (1 - Math.exp(-12 * dt));
          for (const w of vRig.wheels) {
            w.rotation.x += v.speed * dt * 1.4;
          }
        }
      }

      // 6. Update Synced Watch-Together Digital Screens (~24fps canvas redraw)
      if (elapsed - lastScreenDraw >= 0.04) {
        lastScreenDraw = elapsed;
        const wt = watchRef.current;
        const activeVid =
          videosRef.current.find((v) => v.id === wt.videoId) || videosRef.current[0];
        if (activeVid) {
          const playTime = wt.isPlaying ? (Date.now() - wt.startedAt) / 1000 : 0;
          renderVideoFrame(
            world.screenCtx,
            world.screenCanvas.width,
            world.screenCanvas.height,
            activeVid,
            playTime,
            wt.isPlaying,
          );
          world.screenTexture.needsUpdate = true;
        }
      }

      // 7. Local Player Movement & Driving Physics
      if (keys['KeyQ']) camYaw += dt * 1.9;
      if (keys['KeyE'] && !lastLiftDir && !nearChestId && !nearGasPump && !nearVendorName && !nearHouseId) {
        camYaw -= dt * 1.9;
      }

      const touch = touchInputRef.current;
      let inputX = touch.moveX;
      let inputZ = touch.moveY;
      if (keys['KeyW'] || keys['ArrowUp']) inputZ -= 1;
      if (keys['KeyS'] || keys['ArrowDown']) inputZ += 1;
      if (keys['KeyA'] || keys['ArrowLeft']) inputX -= 1;
      if (keys['KeyD'] || keys['ArrowRight']) inputX += 1;

      let localAnim: AnimState = 'idle';

      if (activeDriveId && currentVehicles[activeDriveId]) {
        const v = currentVehicles[activeDriveId];
        const vRig = vehicleRigs.get(activeDriveId);
        const throttle = -inputZ; // W gives +1
        const steer = -inputX; // A gives +1 left
        const braking = Boolean(keys['Space']);

        if (braking) {
          driveSpeed = THREE.MathUtils.damp(driveSpeed, 0, 10, dt);
        } else if (Math.abs(throttle) > 0.08 && driveFuel > 0.1) {
          const maxFwd = 23;
          const maxRev = -9;
          const targetSpd = throttle > 0 ? throttle * maxFwd : throttle * Math.abs(maxRev);
          driveSpeed = THREE.MathUtils.damp(driveSpeed, targetSpd, 3.6, dt);
          driveFuel = Math.max(0, driveFuel - Math.abs(throttle) * dt * 0.45);
        } else {
          driveSpeed = THREE.MathUtils.damp(driveSpeed, 0, 2.8, dt);
        }

        if (Math.abs(driveSpeed) > 0.35 && Math.abs(steer) > 0.05) {
          const dirSign = driveSpeed >= 0 ? 1 : -1;
          v.rotationY += steer * dirSign * 2.1 * dt * Math.min(1, Math.abs(driveSpeed) / 6);
        }

        _vehPos.set(v.x, 0, v.z);
        _vehPos.x += Math.sin(v.rotationY) * driveSpeed * dt;
        _vehPos.z += Math.cos(v.rotationY) * driveSpeed * dt;
        resolvePlayerCollisions(_vehPos, 1.45, world.colliders);

        v.x = Number(_vehPos.x.toFixed(2));
        v.y = 0;
        v.z = Number(_vehPos.z.toFixed(2));
        v.speed = Number(driveSpeed.toFixed(2));
        v.fuel = Number(driveFuel.toFixed(2));

        if (vRig) {
          vRig.root.position.set(v.x, v.y, v.z);
          vRig.root.rotation.y = v.rotationY;
          for (const w of vRig.wheels) {
            w.rotation.x += driveSpeed * dt * 1.4;
          }
        }

        localPos.set(v.x, 0.35, v.z);
        localRotY = v.rotationY;
        localAnim = 'drive';

        callbacksRef.current.onVehicleMove(v.id, v.x, 0, v.z, v.rotationY, v.speed, v.fuel);
      } else {
        const inputMag = Math.hypot(inputX, inputZ);
        const isSprinting = Boolean(keys['ShiftLeft'] || keys['ShiftRight'] || touch.sprint);
        const nowMs = Date.now();
        const buff = activeBuffRef.current && activeBuffRef.current.expiresAt > nowMs ? activeBuffRef.current : null;
        const spdMult = buff ? buff.speedMultiplier : 1;
        const jmpMult = buff ? buff.jumpMultiplier : 1;
        const moveSpeed = (isSprinting ? 9.6 : 5.6) * spdMult;

        if (inputMag > 0.08) {
          const nx = inputX / Math.max(1, inputMag);
          const nz = inputZ / Math.max(1, inputMag);

          _camForward.set(-Math.sin(camYaw), 0, -Math.cos(camYaw));
          _camRight.set(Math.cos(camYaw), 0, -Math.sin(camYaw));

          _moveVec
            .set(0, 0, 0)
            .addScaledVector(_camForward, -nz)
            .addScaledVector(_camRight, nx)
            .normalize();

          localPos.x += _moveVec.x * moveSpeed * dt;
          localPos.z += _moveVec.z * moveSpeed * dt;

          const targetAngle = Math.atan2(_moveVec.x, _moveVec.z);
          let diff = targetAngle - localRotY;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          localRotY += diff * (1 - Math.exp(-14 * dt));

          localAnim = isSprinting ? 'run' : 'walk';

          energyDrainAcc += dt * (isSprinting ? 0.55 : 0.16);
          hungerDrainAcc += dt * 0.14;
        } else {
          hungerDrainAcc += dt * 0.04;
        }

        meterAccTime += dt;
        if (meterAccTime >= 2.0) {
          meterAccTime = 0;
          if (energyDrainAcc > 0.05 || hungerDrainAcc > 0.05) {
            callbacksRef.current.onMeterDrain(energyDrainAcc, hungerDrainAcc);
            energyDrainAcc = 0;
            hungerDrainAcc = 0;
          }
        }

        // Sky-Gliding vs Ground Movement
        const myBrCombatant = isBr && myId ? brState?.combatants[myId] : null;
        const isGliding = Boolean(isBr && brState?.phase === 'dropping' && localPos.y > 0.6);

        if (isGliding) {
          const glideSpd = 14.5;
          if (inputMag > 0.08) {
            const nx = inputX / Math.max(1, inputMag);
            const nz = inputZ / Math.max(1, inputMag);
            _camForward.set(-Math.sin(camYaw), 0, -Math.cos(camYaw));
            _camRight.set(Math.cos(camYaw), 0, -Math.sin(camYaw));
            _moveVec
              .set(0, 0, 0)
              .addScaledVector(_camForward, -nz)
              .addScaledVector(_camRight, nx)
              .normalize();
            localPos.x += _moveVec.x * glideSpd * dt;
            localPos.z += _moveVec.z * glideSpd * dt;
            localRotY = Math.atan2(_moveVec.x, _moveVec.z);
          }
          localPos.x = THREE.MathUtils.clamp(localPos.x, -92, 92);
          localPos.z = THREE.MathUtils.clamp(localPos.z, -90, 90);
          const diveRate = keys['Space'] ? 9.5 : 4.2;
          localPos.y -= diveRate * dt;
          const floorY = getGroundHeightAt(localPos.x, localPos.z, localPos.y);
          if (localPos.y <= floorY) {
            localPos.y = floorY;
            localVelY = 0;
            isGrounded = true;
          } else {
            isGrounded = false;
            localAnim = 'jump';
          }
        } else {
          // Jump & Gravity
          if ((keys['Space'] || touch.jumpRequested) && isGrounded) {
            localVelY = 7.4 * jmpMult;
            isGrounded = false;
            touch.jumpRequested = false;
          }
          localVelY -= 19.5 * dt;
          localPos.y += localVelY * dt;

          resolvePlayerCollisions(localPos, 0.42, world.colliders);

          const floorY = getGroundHeightAt(localPos.x, localPos.z, localPos.y);
          if (localPos.y <= floorY) {
            localPos.y = floorY;
            localVelY = 0;
            isGrounded = true;
          } else {
            isGrounded = false;
            localAnim = 'jump';
          }
          if (myBrCombatant && !myBrCombatant.alive) {
            localAnim = 'idle';
          }
        }
      }

      const zone = getPlayerZone(localPos.x, localPos.y, localPos.z);
      if (zone !== lastZone) {
        lastZone = zone;
        callbacksRef.current.onZoneChange(zone);
      }

      // Screen proximity check
      let nearScreen: string | null = null;
      for (const scr of world.screens) {
        if (localPos.distanceTo(scr.worldPos) < 9.5) {
          nearScreen = scr.label;
          break;
        }
      }
      if (nearScreen !== lastScreenLabel) {
        lastScreenLabel = nearScreen;
        callbacksRef.current.onNearScreenChange(nearScreen);
      }

      // Lift pad proximity check
      let liftDir: 'up' | 'down' | null = null;
      if (!activeDriveId) {
        if (Math.hypot(localPos.x - 14.5, localPos.z - 5.5) < 1.8 && localPos.y < 1.0) {
          liftDir = 'up';
        } else if (Math.hypot(localPos.x - 18.5, localPos.z - 5.5) < 1.8 && localPos.y > 3.5) {
          liftDir = 'down';
        }
      }
      if (liftDir !== lastLiftDir) {
        lastLiftDir = liftDir;
        callbacksRef.current.onNearLiftPadChange(liftDir);
      }

      // Nearest Active Chest
      let foundChest: ChestSpawn | null = null;
      let bestChestDist = 4.6;
      if (!activeDriveId) {
        for (const c of currentChests) {
          if (!c.active) continue;
          const d = Math.hypot(localPos.x - c.x, localPos.z - c.z);
          if (d < bestChestDist && Math.abs(localPos.y - c.y) < 2.2) {
            bestChestDist = d;
            foundChest = c;
          }
        }
      }
      if ((foundChest?.id ?? null) !== nearChestId) {
        nearChestId = foundChest?.id ?? null;
        callbacksRef.current.onNearChestChange(foundChest);
      }

      // Nearest Available Vehicle
      let foundVehicle: VehicleState | null = null;
      let bestVehDist = 4.8;
      if (!activeDriveId) {
        for (const v of Object.values(currentVehicles)) {
          if (v.driverId) continue;
          const d = Math.hypot(localPos.x - v.x, localPos.z - v.z);
          if (d < bestVehDist) {
            bestVehDist = d;
            foundVehicle = v;
          }
        }
      }
      if ((foundVehicle?.id ?? null) !== nearVehicleId) {
        nearVehicleId = foundVehicle?.id ?? null;
        callbacksRef.current.onNearVehicleChange(foundVehicle);
      }

      // Gas Pump Refuel Proximity
      const isNearPump =
        Boolean(activeDriveId) && Math.hypot(localPos.x - 65, localPos.z - -49) <= 13;
      if (isNearPump !== nearGasPump) {
        nearGasPump = isNearPump;
        callbacksRef.current.onNearGasPumpChange(isNearPump);
      }

      // Nearest House Sign / Porch
      let foundHouse: HouseListing | null = null;
      if (!activeDriveId) {
        for (const h of housesRef.current) {
          const d = Math.hypot(localPos.x - (h.x - 4.4), localPos.z - (h.doorZ - 2.6));
          if (d < 4.5) {
            foundHouse = h;
            break;
          }
        }
      }
      if ((foundHouse?.id ?? null) !== nearHouseId) {
        nearHouseId = foundHouse?.id ?? null;
        callbacksRef.current.onNearHouseChange(foundHouse);
      }

      // Nearest Food Vendor
      let foundVendor: string | null = null;
      if (!activeDriveId) {
        if (Math.hypot(localPos.x - -28.2, localPos.z - 1.0) < 4.2 && localPos.y < 1.5) {
          foundVendor = 'Roast & Reverb Café';
        } else if (Math.hypot(localPos.x - 28.5, localPos.z - -1.5) < 4.5 && localPos.y > 3.2) {
          foundVendor = 'Skyline Deck Bar';
        } else if (Math.hypot(localPos.x - 70.0, localPos.z - -70.5) < 4.8 && localPos.y < 1.5) {
          foundVendor = 'Pulse Fuel 24/7 Mart';
        }
      }
      if (foundVendor !== nearVendorName) {
        nearVendorName = foundVendor;
        callbacksRef.current.onNearVendorChange(foundVendor);
      }

      // Portal Proximity (City mode) & BR Chest / Floor Loot Proximity (BR mode)
      const isNearPortal =
        !isBr && !activeDriveId && Math.hypot(localPos.x - world.brPortalPos.x, localPos.z - world.brPortalPos.z) < 4.5;
      if (isNearPortal !== nearPortal) {
        nearPortal = isNearPortal;
        callbacksRef.current.onNearPortalChange(isNearPortal);
      }

      let foundBrChest: BrLootChest | null = null;
      let foundBrLoot: BrLootDrop | null = null;
      if (isBr && brState && (brState.phase === 'dropping' || brState.phase === 'active')) {
        let bestBrChest = 4.6;
        for (const ch of brState.chests) {
          if (ch.opened) continue;
          const d = Math.hypot(localPos.x - ch.x, localPos.z - ch.z);
          if (d < bestBrChest && Math.abs(localPos.y - ch.y) < 2.5) {
            bestBrChest = d;
            foundBrChest = ch;
          }
        }
        let bestBrLoot = 4.2;
        for (const drop of brState.floorLoot) {
          const d = Math.hypot(localPos.x - drop.x, localPos.z - drop.z);
          if (d < bestBrLoot && Math.abs(localPos.y - drop.y) < 2.5) {
            bestBrLoot = d;
            foundBrLoot = drop;
          }
        }
      }
      if ((foundBrChest?.id ?? null) !== nearBrChestId) {
        nearBrChestId = foundBrChest?.id ?? null;
        callbacksRef.current.onNearBrChestChange(foundBrChest);
      }
      if ((foundBrLoot?.id ?? null) !== nearBrLootId) {
        nearBrLootId = foundBrLoot?.id ?? null;
        callbacksRef.current.onNearBrLootChange(foundBrLoot);
      }

      callbacksRef.current.onMove(
        Number(localPos.x.toFixed(2)),
        Number(localPos.y.toFixed(2)),
        Number(localPos.z.toFixed(2)),
        Number(localRotY.toFixed(3)),
        localAnim,
        zone,
      );
      callbacksRef.current.onUpdateVoiceProximity(localPos);

      // 8. Sync Avatars & Animations (Mode-filtered + BR Bots)
      const currentPlayers = playersRef.current;
      const renderActors: Record<string, PlayerState & { _hidden?: boolean }> = {};

      for (const [id, p] of Object.entries(currentPlayers)) {
        const sameMode = (p.mode ?? 'city') === (isBr ? 'br' : 'city');
        const brAlive = !isBr || !brState || !brState.combatants[id] || brState.combatants[id].alive;
        if (sameMode && brAlive) {
          renderActors[id] = p;
        }
      }

      // Add server-simulated BR bots when in Battle Royale mode
      if (isBr && brState && (brState.phase === 'dropping' || brState.phase === 'active')) {
        for (const c of Object.values(brState.combatants)) {
          if (!c.isBot || !c.alive) continue;
          const activeWpn = c.weapons[c.activeWeaponIdx];
          renderActors[c.id] = {
            id: c.id,
            role: 'player',
            name: c.name,
            mode: 'br',
            x: c.x,
            y: c.y,
            z: c.z,
            rotationY: c.rotationY,
            animState: c.gliding ? 'jump' : 'run',
            emote: c.emote,
            emoteTimestamp: c.emoteTimestamp,
            avatar: c.avatar,
            equippedSkinId: c.equippedSkin?.id ?? null,
            equippedSkin: c.equippedSkin ?? null,
            brGliding: c.gliding,
            brWeaponColor: activeWpn?.color ?? null,
            micEnabled: false,
            isSpeaking: false,
            zone: 'Arena',
          };
        }
      }

      // Remove avatars no longer in active mode / disconnected / eliminated
      for (const [id, rig] of rigs.entries()) {
        if (!renderActors[id]) {
          rig.mixer?.stopAllAction();
          scene.remove(rig.root);
          disposeObject3D(rig.root);
          rigs.delete(id);
          remoteTargets.delete(id);
          const el = labelElsRef.current.get(id);
          if (el) {
            el.remove();
            labelElsRef.current.delete(id);
          }
        }
      }

      for (const [id, p] of Object.entries(renderActors)) {
        const effectiveSkin =
          p.equippedSkin ?? (isBr ? brState?.combatants[id]?.equippedSkin ?? null : null);
        const cfgKey = buildAvatarConfigKey(p.avatar, effectiveSkin);
        let rig = rigs.get(id);
        if (!rig || rig.configKey !== cfgKey) {
          if (rig) {
            rig.mixer?.stopAllAction();
            scene.remove(rig.root);
            disposeObject3D(rig.root);
          }
          rig = buildAvatarRig(p.avatar, effectiveSkin);
          rig.root.traverse((obj) => {
            obj.userData.playerId = id;
          });
          if (id === myId) {
            rig.root.position.copy(localPos);
            rig.root.rotation.y = localRotY;
          } else {
            rig.root.position.set(p.x, p.y, p.z);
            rig.root.rotation.y = p.rotationY;
          }
          scene.add(rig.root);
          rigs.set(id, rig);
          getOrCreateLabelEl(id, p);
        }

        syncHeldItemVisual(rig, p.heldItem);
        const myBr = isBr && brState ? brState.combatants[id] : null;
        const brGliding = Boolean(isBr && (myBr ? myBr.gliding : p.brGliding));
        const brWeaponColor = isBr
          ? myBr
            ? myBr.weapons[myBr.activeWeaponIdx]?.color ?? null
            : p.brWeaponColor ?? null
          : null;
        syncBattleRoyaleRigVisuals(rig, brGliding, brWeaponColor);

        const isSelf = id === myId;
        const activeEmote: EmoteType =
          p.emote !== 'none' && Date.now() - p.emoteTimestamp < 6000 ? p.emote : 'none';

        if (isSelf) {
          rig.root.position.copy(localPos);
          rig.root.rotation.y = localRotY;
          animateAvatarRig(rig, localAnim, activeEmote, elapsed, dt, p.isSpeaking);
        } else {
          let target = remoteTargets.get(id);
          if (!target) {
            target = {
              pos: new THREE.Vector3(p.x, p.y, p.z),
              rotY: p.rotationY,
              animState: p.animState,
              emote: activeEmote,
              speaking: p.isSpeaking,
            };
            remoteTargets.set(id, target);
          } else {
            target.pos.set(p.x, p.y, p.z);
            target.rotY = p.rotationY;
            target.animState = p.animState;
            target.emote = activeEmote;
            target.speaking = p.isSpeaking;
          }

          rig.root.position.x = THREE.MathUtils.damp(rig.root.position.x, target.pos.x, 12, dt);
          rig.root.position.y = THREE.MathUtils.damp(rig.root.position.y, target.pos.y, 12, dt);
          rig.root.position.z = THREE.MathUtils.damp(rig.root.position.z, target.pos.z, 12, dt);

          let rotDiff = target.rotY - rig.root.rotation.y;
          while (rotDiff > Math.PI) rotDiff -= Math.PI * 2;
          while (rotDiff < -Math.PI) rotDiff += Math.PI * 2;
          rig.root.rotation.y += rotDiff * (1 - Math.exp(-12 * dt));

          animateAvatarRig(rig, target.animState, target.emote, elapsed, dt, target.speaking);
        }
      }

      // 9. Smooth Damped Third-Person Camera (with over-shoulder Battle Royale ADS zoom)
      const targetFov = isBr && brAimZoom ? 44 : 58;
      if (Math.abs(camera.fov - targetFov) > 0.2) {
        camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 12, dt);
        camera.updateProjectionMatrix();
      }
      const activeDist = activeDriveId
        ? camDistance * 1.25
        : isBr
          ? brAimZoom
            ? 4.8
            : Math.min(camDistance, 7.2)
          : camDistance;
      const horizDist = Math.cos(camPitch) * activeDist;
      const vertDist = Math.sin(camPitch) * activeDist + 1.5;
      const shoulderSide = isBr ? 0.65 : 0;
      _targetCamPos.set(
        localPos.x + Math.sin(camYaw) * horizDist + Math.cos(camYaw) * shoulderSide,
        Math.max(localPos.y + 1.1, localPos.y + vertDist),
        localPos.z + Math.cos(camYaw) * horizDist - Math.sin(camYaw) * shoulderSide,
      );
      _targetLook.set(
        localPos.x + Math.cos(camYaw) * (shoulderSide * 0.45),
        localPos.y + 1.5,
        localPos.z - Math.sin(camYaw) * (shoulderSide * 0.45),
      );

      if (camera.position.lengthSq() < 0.01) {
        camera.position.copy(_targetCamPos);
      } else {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetCamPos.x, 12, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetCamPos.y, 12, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetCamPos.z, 12, dt);
      }
      camera.lookAt(_targetLook);

      // 10. Project 3D Head Anchors to 2D DOM Labels & Chat Bubbles
      const viewW = mountEl ? mountEl.clientWidth : window.innerWidth;
      const viewH = mountEl ? mountEl.clientHeight : window.innerHeight;
      for (const [id, rig] of rigs.entries()) {
        const el = labelElsRef.current.get(id);
        if (!el) continue;
        rig.headAnchor.getWorldPosition(_projVec);
        _projVec.project(camera);
        if (_projVec.z > 1 || _projVec.z < -1) {
          el.style.display = 'none';
          continue;
        }
        const sx = ((_projVec.x + 1) / 2) * viewW;
        const sy = ((-_projVec.y + 1) / 2) * viewH;
        el.style.display = 'flex';
        el.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -100%)`;
      }

      // Periodically expire old chat bubbles
      if (elapsed - lastBubbleCleanup > 0.5) {
        lastBubbleCleanup = elapsed;
        const now = Date.now();
        for (const [id, el] of labelElsRef.current.entries()) {
          const msg = latestBubbleByPlayerRef.current[id];
          const bubbleBox = el.querySelector('[data-role="bubble"]') as HTMLElement | null;
          if (bubbleBox && (!msg || now - msg.timestamp >= 7500)) {
            bubbleBox.style.display = 'none';
          }
        }
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('wheel', onWheel);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

      worldUpdateHouseSignsRef.current = null;
      world.dispose();
      envTex.dispose();
      renderer.dispose();
      for (const el of labelElsRef.current.values()) {
        el.remove();
      }
      labelElsRef.current.clear();
    };
  }, [brStateRef, playersRef, touchInputRef, vehiclesRef]);

  return (
    <div className="relative w-full h-full overflow-hidden bg-slate-950">
      {/* Dedicated WebGL Mount Container */}
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {/* 2D Semantic DOM Projection Layer for Nametags & Chat Bubbles */}
      <div
        ref={labelContainerRef}
        className="pointer-events-none absolute inset-0 overflow-hidden z-10"
      />

      {webglError && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-slate-950/95 p-6 text-center">
          <h2 className="text-xl font-semibold text-white mb-2">3D Viewport Unavailable</h2>
          <p className="text-sm text-slate-400 max-w-md">
            WebGL rendering could not be initialized in this browser context. You can still use the
            Virtual Smartphone video feed and City Chat.
          </p>
        </div>
      )}
    </div>
  );
}
