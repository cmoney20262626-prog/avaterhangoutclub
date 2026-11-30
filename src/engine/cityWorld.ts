import * as THREE from 'three';
import type { HouseListing, TimeOfDay } from '../../shared/types';

export interface BoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY: number;
  maxY: number;
  houseId?: string;
}

export interface ScreenTarget {
  id: 'billboard' | 'coffee_tv' | 'rooftop_tv';
  label: string;
  mesh: THREE.Mesh;
  worldPos: THREE.Vector3;
}

export interface CityWorld {
  root: THREE.Group;
  screenCanvas: HTMLCanvasElement;
  screenCtx: CanvasRenderingContext2D;
  screenTexture: THREE.CanvasTexture;
  screens: ScreenTarget[];
  colliders: BoxCollider[];
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  rimLight: THREE.DirectionalLight;
  lampLights: THREE.PointLight[];
  lampBulbs: THREE.MeshStandardMaterial[];
  windowMaterials: THREE.MeshStandardMaterial[];
  neonMaterials: THREE.MeshStandardMaterial[];
  fountainRings: THREE.Mesh[];
  liftPadRings: THREE.Mesh[];
  brPortalGroup: THREE.Group;
  brPortalRing: THREE.Mesh;
  brPortalPos: THREE.Vector3;
  houseSignMaterials: Map<string, THREE.MeshStandardMaterial>;
  skyColor: THREE.Color;
  fogColor: THREE.Color;
  updateHouseSigns: (houses: HouseListing[]) => void;
  dispose: () => void;
}

function createPaverTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#334155';
  ctx.fillRect(0, 0, 512, 512);

  const step = 64;
  for (let y = 0; y < 512; y += step) {
    for (let x = 0; x < 512; x += step) {
      const shade = 48 + ((x * 7 + y * 13) % 16);
      ctx.fillStyle = `rgb(${shade}, ${shade + 8}, ${shade + 20})`;
      ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 10);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createWoodDeckTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#5c3a21';
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 32) {
    ctx.fillStyle = y % 64 === 0 ? '#6b4426' : '#53341d';
    ctx.fillRect(0, y + 1, 256, 30);
    ctx.fillStyle = '#3b2312';
    ctx.fillRect(0, y, 256, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 5);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createRoadTexture(horizontal: boolean, maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = '#0f172a';
  if (horizontal) {
    ctx.fillRect(0, 0, 256, 12);
    ctx.fillRect(0, 244, 256, 12);
    ctx.fillStyle = '#facc15';
    for (let x = 8; x < 256; x += 48) {
      ctx.fillRect(x, 124, 28, 8);
    }
  } else {
    ctx.fillRect(0, 0, 12, 256);
    ctx.fillRect(244, 0, 12, 256);
    ctx.fillStyle = '#facc15';
    for (let y = 8; y < 256; y += 48) {
      ctx.fillRect(124, y, 8, 28);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(horizontal ? 18 : 1, horizontal ? 1 : 18);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createBuildingFacadeTexture(
  baseHex: string,
  litHex: string,
  maxAnisotropy: number,
): { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture } {
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = 256;
  colorCanvas.height = 512;
  const cCtx = colorCanvas.getContext('2d')!;

  const emCanvas = document.createElement('canvas');
  emCanvas.width = 256;
  emCanvas.height = 512;
  const eCtx = emCanvas.getContext('2d')!;

  cCtx.fillStyle = baseHex;
  cCtx.fillRect(0, 0, 256, 512);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, 256, 512);

  for (let y = 24; y < 490; y += 28) {
    for (let x = 18; x < 238; x += 26) {
      const lit = (x * 11 + y * 5) % 7 !== 0;
      cCtx.fillStyle = lit ? '#bae6fd' : '#1e293b';
      cCtx.fillRect(x, y, 16, 18);

      if (lit) {
        eCtx.fillStyle = (x + y) % 5 === 0 ? '#fde68a' : litHex;
        eCtx.fillRect(x, y, 16, 18);
      }
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;

  const emissiveMap = new THREE.CanvasTexture(emCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.anisotropy = maxAnisotropy;

  return { map, emissiveMap };
}

function createNeonSignTexture(
  title: string,
  subtitle: string,
  bgHex: string,
  accentHex: string,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 160);

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 492, 140);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 44px "Outfit", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 66);

  ctx.fillStyle = accentHex;
  ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(subtitle, 256, 118);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

const HOUSE_SPECS: Array<{
  id: string;
  name: string;
  x: number;
  z: number;
  accent: string;
  wallColor: string;
  roofColor: string;
  price: number;
}> = [
  {
    id: 'house-cottage',
    name: 'Oakridge Cottage',
    x: -66,
    z: 68,
    accent: '#f59e0b',
    wallColor: '#78350f',
    roofColor: '#451a03',
    price: 400,
  },
  {
    id: 'house-loft',
    name: 'Neon Loft',
    x: -24,
    z: 68,
    accent: '#06b6d4',
    wallColor: '#334155',
    roofColor: '#0f172a',
    price: 850,
  },
  {
    id: 'house-villa',
    name: 'Palm Villa',
    x: 24,
    z: 68,
    accent: '#ec4899',
    wallColor: '#e2e8f0',
    roofColor: '#1e293b',
    price: 1500,
  },
  {
    id: 'house-estate',
    name: 'Skyline Estate',
    x: 66,
    z: 68,
    accent: '#a855f7',
    wallColor: '#1e1b4b',
    roofColor: '#09090b',
    price: 2800,
  },
  {
    id: 'house-parkview',
    name: 'Parkview Studio',
    x: -68,
    z: 20,
    accent: '#10b981',
    wallColor: '#3f3f46',
    roofColor: '#064e3b',
    price: 600,
  },
  {
    id: 'house-station',
    name: 'Avenue Residence',
    x: 68,
    z: 20,
    accent: '#38bdf8',
    wallColor: '#1e293b',
    roofColor: '#0c4a6e',
    price: 750,
  },
];

export function buildCityWorld(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean,
): CityWorld {
  const root = new THREE.Group();
  scene.add(root);

  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const colliders: BoxCollider[] = [];
  const screens: ScreenTarget[] = [];
  const lampLights: THREE.PointLight[] = [];
  const lampBulbs: THREE.MeshStandardMaterial[] = [];
  const windowMaterials: THREE.MeshStandardMaterial[] = [];
  const neonMaterials: THREE.MeshStandardMaterial[] = [];
  const fountainRings: THREE.Mesh[] = [];
  const liftPadRings: THREE.Mesh[] = [];
  const houseSignMaterials = new Map<string, THREE.MeshStandardMaterial>();
  const disposableTextures: THREE.Texture[] = [];

  // Shared live screen canvas (16:9)
  const screenCanvas = document.createElement('canvas');
  screenCanvas.width = 640;
  screenCanvas.height = 360;
  const screenCtx = screenCanvas.getContext('2d')!;
  const screenTexture = new THREE.CanvasTexture(screenCanvas);
  screenTexture.colorSpace = THREE.SRGBColorSpace;
  screenTexture.minFilter = THREE.LinearFilter;
  screenTexture.magFilter = THREE.LinearFilter;
  disposableTextures.push(screenTexture);

  const screenMaterial = new THREE.MeshBasicMaterial({ map: screenTexture });

  // 1. Lighting Rig
  const skyColor = new THREE.Color('#7dd3fc');
  const fogColor = new THREE.Color('#bae6fd');
  scene.background = skyColor;
  scene.fog = new THREE.FogExp2(fogColor.getHex(), 0.0052);

  const hemiLight = new THREE.HemisphereLight('#bae6fd', '#334155', 0.85);
  hemiLight.position.set(0, 80, 0);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight('#fff7ed', 1.6);
  sunLight.position.set(45, 70, 35);
  sunLight.castShadow = !isSoftwareGl;
  if (!isSoftwareGl) {
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.near = 5;
    sunLight.shadow.camera.far = 220;
    const d = 80;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.02;
  }
  scene.add(sunLight);

  const rimLight = new THREE.DirectionalLight('#38bdf8', 0.45);
  rimLight.position.set(-40, 28, -45);
  scene.add(rimLight);

  // 2. Massive Open-World Ground & City Boulevard Grid
  const outerGround = new THREE.Mesh(
    new THREE.PlaneGeometry(380, 380),
    new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.92,
      metalness: 0.04,
    }),
  );
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.position.y = -0.04;
  outerGround.receiveShadow = true;
  root.add(outerGround);

  const roadTexH = createRoadTexture(true, maxAniso);
  const roadTexV = createRoadTexture(false, maxAniso);
  disposableTextures.push(roadTexH, roadTexV);
  const roadMatH = new THREE.MeshStandardMaterial({ map: roadTexH, roughness: 0.85 });
  const roadMatV = new THREE.MeshStandardMaterial({ map: roadTexV, roughness: 0.85 });

  for (const rz of [-26, 28, 45]) {
    const hRoad = new THREE.Mesh(new THREE.BoxGeometry(224, 0.02, 10), roadMatH);
    hRoad.position.set(0, -0.02, rz);
    hRoad.receiveShadow = true;
    root.add(hRoad);
  }
  for (const rx of [-41, 41]) {
    const vRoad = new THREE.Mesh(new THREE.BoxGeometry(10, 0.022, 224), roadMatV);
    vRoad.position.set(rx, -0.018, 0);
    vRoad.receiveShadow = true;
    root.add(vRoad);
  }

  const paverTex = createPaverTexture(maxAniso);
  disposableTextures.push(paverTex);
  const plazaFloor = new THREE.Mesh(
    new THREE.BoxGeometry(36, 0.04, 36),
    new THREE.MeshStandardMaterial({
      map: paverTex,
      roughness: 0.72,
      metalness: 0.08,
    }),
  );
  plazaFloor.position.set(0, -0.01, 0);
  plazaFloor.receiveShadow = true;
  root.add(plazaFloor);

  // Crosswalk stripes on South Plaza entrance
  const stripeMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.8 });
  for (let i = -3; i <= 3; i++) {
    const sNorth = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 2.8), stripeMat);
    sNorth.rotation.x = -Math.PI / 2;
    sNorth.position.set(i * 2.2, 0.015, 20.5);
    root.add(sNorth);
  }

  // 3. Central Kinetic Fountain
  const fountainGroup = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({
    color: '#475569',
    roughness: 0.65,
    metalness: 0.15,
  });
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: '#06b6d4',
    roughness: 0.12,
    metalness: 0.1,
    clearcoat: 1.0,
    emissive: '#0891b2',
    emissiveIntensity: 0.35,
  });

  const basinRim = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.3, 0.55, 28), stoneMat);
  basinRim.position.y = 0.275;
  basinRim.castShadow = true;
  basinRim.receiveShadow = true;

  const basinWater = new THREE.Mesh(new THREE.CylinderGeometry(2.75, 2.75, 0.45, 28), waterMat);
  basinWater.position.y = 0.32;

  const corePillar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.7, 2.2, 16),
    new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.25, metalness: 0.75 }),
  );
  corePillar.position.y = 1.1;
  corePillar.castShadow = true;
  fountainGroup.add(basinRim, basinWater, corePillar);

  const ringColors = ['#22d3ee', '#f59e0b'];
  for (let i = 0; i < 2; i++) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.05 - i * 0.28, 0.07, 12, 32),
      new THREE.MeshStandardMaterial({
        color: ringColors[i],
        emissive: ringColors[i],
        emissiveIntensity: 0.9,
        roughness: 0.2,
        metalness: 0.8,
      }),
    );
    ring.position.y = 2.4 + i * 0.2;
    fountainGroup.add(ring);
    fountainRings.push(ring);
  }
  root.add(fountainGroup);
  colliders.push({ minX: -2.9, maxX: 2.9, minZ: -2.9, maxZ: 2.9, minY: 0, maxY: 2.5 });

  // 4. Giant Plaza Digital Billboard
  const billboardGroup = new THREE.Group();
  billboardGroup.position.set(0, 0, -16.5);
  const steelMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    roughness: 0.35,
    metalness: 0.85,
  });
  const trussL = new THREE.Mesh(new THREE.BoxGeometry(0.55, 6.8, 0.55), steelMat);
  trussL.position.set(-3.2, 3.4, 0);
  trussL.castShadow = true;
  const trussR = trussL.clone();
  trussR.position.x = 3.2;

  const frameBox = new THREE.Mesh(new THREE.BoxGeometry(8.2, 4.7, 0.6), steelMat);
  frameBox.position.set(0, 4.8, 0.15);
  frameBox.castShadow = true;

  const neonTrimMat = new THREE.MeshStandardMaterial({
    color: '#06b6d4',
    emissive: '#06b6d4',
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });
  neonMaterials.push(neonTrimMat);

  const topTrim = new THREE.Mesh(new THREE.BoxGeometry(8.3, 0.12, 0.66), neonTrimMat);
  topTrim.position.set(0, 7.18, 0.15);

  const billboardScreen = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 4.275), screenMaterial);
  billboardScreen.position.set(0, 4.8, 0.48);
  billboardScreen.userData.screenId = 'billboard';

  const billboardHeaderTex = createNeonSignTexture(
    'PLAZA LIVE',
    'WATCH TOGETHER · TRENDING FEED',
    '#0f172a',
    '#22d3ee',
    maxAniso,
  );
  disposableTextures.push(billboardHeaderTex);
  const headerSignMat = new THREE.MeshStandardMaterial({
    map: billboardHeaderTex,
    emissiveMap: billboardHeaderTex,
    emissive: '#ffffff',
    emissiveIntensity: 0.95,
    roughness: 0.3,
  });
  neonMaterials.push(headerSignMat);
  const headerMesh = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.9), headerSignMat);
  headerMesh.position.set(0, 7.75, 0.46);

  billboardGroup.add(trussL, trussR, frameBox, topTrim, billboardScreen, headerMesh);
  root.add(billboardGroup);
  colliders.push({ minX: -3.6, maxX: 3.6, minZ: -17.0, maxZ: -15.9, minY: 0, maxY: 8 });
  screens.push({
    id: 'billboard',
    label: 'Plaza Giant Billboard',
    mesh: billboardScreen,
    worldPos: new THREE.Vector3(0, 2.0, -15.0),
  });

  // 5. Plaza Benches & Streetlamps & Helper for Composite Trees
  const woodMat = new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.72 });
  const benchPositions: Array<[number, number, number]> = [
    [-6.5, -5, 0.3],
    [6.5, -5, -0.3],
    [-7, 6.5, 0],
    [7, 6.5, 0],
    [-58, -40, 0.5],
    [-82, -55, -0.4],
  ];
  for (const [bx, bz, rot] of benchPositions) {
    const bench = new THREE.Group();
    bench.position.set(bx, 0, bz);
    bench.rotation.y = rot;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 0.75), woodMat);
    seat.position.y = 0.48;
    seat.castShadow = true;
    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.46, 0.65), steelMat);
    legL.position.set(-0.95, 0.23, 0);
    const legR = legL.clone();
    legR.position.x = 0.95;
    bench.add(seat, legL, legR);
    root.add(bench);
    colliders.push({
      minX: bx - 1.25,
      maxX: bx + 1.25,
      minZ: bz - 0.5,
      maxZ: bz + 0.5,
      minY: 0,
      maxY: 1,
    });
  }

  const lampCoords: Array<[number, number]> = [
    [-14, -14],
    [14, -14],
    [-14, 14],
    [14, 14],
    [-52, -34],
    [-90, -34],
    [52, -34],
    [-48, 36],
    [48, 36],
  ];
  for (const [lx, lz] of lampCoords) {
    const lamp = new THREE.Group();
    lamp.position.set(lx, 0, lz);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 5.2, 10), steelMat);
    pole.position.y = 2.6;
    pole.castShadow = true;
    const bulbMat = new THREE.MeshStandardMaterial({
      color: '#fef3c7',
      emissive: '#fbbf24',
      emissiveIntensity: 0.4,
      roughness: 0.2,
    });
    lampBulbs.push(bulbMat);
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 12), bulbMat);
    globe.position.y = 5.35;
    lamp.add(pole, globe);
    root.add(lamp);

    if (!isSoftwareGl && lampLights.length < 4) {
      const pt = new THREE.PointLight('#fbbf24', 0, 20, 1.8);
      pt.position.set(lx, 5.1, lz);
      scene.add(pt);
      lampLights.push(pt);
    }
    colliders.push({ minX: lx - 0.3, maxX: lx + 0.3, minZ: lz - 0.3, maxZ: lz + 0.3, minY: 0, maxY: 5.5 });
  }

  const trunkMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.88 });
  const leafMat1 = new THREE.MeshStandardMaterial({ color: '#10b981', roughness: 0.68 });
  const leafMat2 = new THREE.MeshStandardMaterial({ color: '#059669', roughness: 0.72 });
  const addTree = (tx: number, tz: number, scale = 1) => {
    const tree = new THREE.Group();
    tree.position.set(tx, 0, tz);
    tree.scale.setScalar(scale);
    const planter = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.2, 0.45, 12), stoneMat);
    planter.position.y = 0.225;
    planter.receiveShadow = true;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 2.4, 8), trunkMat);
    trunk.position.y = 1.4;
    trunk.castShadow = true;
    const canopyLow = new THREE.Mesh(new THREE.DodecahedronGeometry(1.35, 1), leafMat2);
    canopyLow.position.y = 3.1;
    canopyLow.castShadow = true;
    const canopyTop = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 1), leafMat1);
    canopyTop.position.set(0.25, 4.15, -0.1);
    canopyTop.castShadow = true;
    tree.add(planter, trunk, canopyLow, canopyTop);
    root.add(tree);
    colliders.push({
      minX: tx - 1.1 * scale,
      maxX: tx + 1.1 * scale,
      minZ: tz - 1.1 * scale,
      maxZ: tz + 1.1 * scale,
      minY: 0,
      maxY: 4 * scale,
    });
  };

  for (const [tx, tz] of [
    [-12, -8],
    [-12, 10],
    [11, -10],
    [-10, 15],
    [9, 15],
    // Emerald Park trees
    [-54, -68],
    [-86, -68],
    [-90, -48],
    [-54, -44],
    [-86, -38],
    [-70, -72],
    // Sunset Hills avenue trees
    [-46, 56],
    [0, 56],
    [46, 56],
  ] as Array<[number, number]>) {
    addTree(tx, tz, 1.0);
  }

  // 6. Coffee Shop: "ROAST & REVERB"
  const coffeeGroup = new THREE.Group();
  const cafeWallMat = new THREE.MeshStandardMaterial({ color: '#292524', roughness: 0.72 });
  const cafeWoodTex = createWoodDeckTexture(maxAniso);
  disposableTextures.push(cafeWoodTex);
  const cafeFloorMat = new THREE.MeshStandardMaterial({ map: cafeWoodTex, roughness: 0.55 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#bae6fd',
    roughness: 0.1,
    metalness: 0.05,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });

  const cafeFloor = new THREE.Mesh(new THREE.BoxGeometry(13, 0.06, 14), cafeFloorMat);
  cafeFloor.position.set(-24.5, 0.03, 1);
  cafeFloor.receiveShadow = true;
  coffeeGroup.add(cafeFloor);

  const backWall = new THREE.Mesh(new THREE.BoxGeometry(0.5, 4.6, 14), cafeWallMat);
  backWall.position.set(-30.75, 2.3, 1);
  backWall.castShadow = true;
  colliders.push({ minX: -31.1, maxX: -30.4, minZ: -6, maxZ: 8, minY: 0, maxY: 4.8 });

  const northWall = new THREE.Mesh(new THREE.BoxGeometry(13, 4.6, 0.5), cafeWallMat);
  northWall.position.set(-24.5, 2.3, -5.75);
  northWall.castShadow = true;
  colliders.push({ minX: -31, maxX: -18, minZ: -6.1, maxZ: -5.4, minY: 0, maxY: 4.8 });

  const southWall = new THREE.Mesh(new THREE.BoxGeometry(13, 4.6, 0.5), cafeWallMat);
  southWall.position.set(-24.5, 2.3, 7.75);
  southWall.castShadow = true;
  colliders.push({ minX: -31, maxX: -18, minZ: 7.4, maxZ: 8.1, minY: 0, maxY: 4.8 });

  const frontGlassN = new THREE.Mesh(new THREE.BoxGeometry(0.2, 4.2, 3.6), glassMat);
  frontGlassN.position.set(-18.1, 2.1, -4.0);
  colliders.push({ minX: -18.35, maxX: -17.85, minZ: -6, maxZ: -2.2, minY: 0, maxY: 4.6 });

  const frontGlassS = new THREE.Mesh(new THREE.BoxGeometry(0.2, 4.2, 3.6), glassMat);
  frontGlassS.position.set(-18.1, 2.1, 6.0);
  colliders.push({ minX: -18.35, maxX: -17.85, minZ: 4.2, maxZ: 8, minY: 0, maxY: 4.6 });

  const cafeRoof = new THREE.Mesh(new THREE.BoxGeometry(13.8, 0.45, 14.6), cafeWallMat);
  cafeRoof.position.set(-24.5, 4.75, 1);
  cafeRoof.castShadow = true;

  const awning = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 0.22, 13.6),
    new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.6 }),
  );
  awning.position.set(-17.1, 3.85, 1);
  awning.rotation.z = -0.18;

  const cafeSignTex = createNeonSignTexture(
    'ROAST & REVERB',
    'COFFEE · SNACKS · HANGOUT',
    '#1c1917',
    '#f59e0b',
    maxAniso,
  );
  disposableTextures.push(cafeSignTex);
  const cafeSignMat = new THREE.MeshStandardMaterial({
    map: cafeSignTex,
    emissiveMap: cafeSignTex,
    emissive: '#ffffff',
    emissiveIntensity: 1.0,
    roughness: 0.3,
  });
  neonMaterials.push(cafeSignMat);
  const cafeSign = new THREE.Mesh(new THREE.BoxGeometry(0.15, 1.4, 5.2), cafeSignMat);
  cafeSign.position.set(-17.85, 5.55, 1);

  const counter = new THREE.Mesh(
    new THREE.BoxGeometry(1.6, 1.05, 6.8),
    new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.45 }),
  );
  counter.position.set(-28.4, 0.525, 1.0);
  counter.userData.foodVendor = 'Roast & Reverb Café';
  colliders.push({ minX: -29.3, maxX: -27.5, minZ: -2.5, maxZ: 4.5, minY: 0, maxY: 1.5 });

  const espressoMachine = new THREE.Mesh(
    new THREE.BoxGeometry(0.65, 0.6, 1.1),
    new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.2, metalness: 0.9 }),
  );
  espressoMachine.position.set(-28.4, 1.35, 0.4);
  espressoMachine.userData.foodVendor = 'Roast & Reverb Café';

  for (const tz of [-2.4, 4.4]) {
    const tbl = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.08, 16), woodMat);
    tbl.position.set(-22.5, 0.78, tz);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.18, 0.76, 10), steelMat);
    leg.position.set(-22.5, 0.38, tz);
    coffeeGroup.add(tbl, leg);
    colliders.push({
      minX: -23.3,
      maxX: -21.7,
      minZ: tz - 0.8,
      maxZ: tz + 0.8,
      minY: 0,
      maxY: 1.2,
    });
  }

  const tvFrameMat = new THREE.MeshStandardMaterial({ color: '#09090b', roughness: 0.3, metalness: 0.6 });
  const cafeTvFrame = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.0, 0.16), tvFrameMat);
  cafeTvFrame.position.set(-24.2, 2.55, -5.42);
  const cafeTvScreen = new THREE.Mesh(new THREE.PlaneGeometry(3.15, 1.77), screenMaterial);
  cafeTvScreen.position.set(-24.2, 2.55, -5.32);
  cafeTvScreen.userData.screenId = 'coffee_tv';
  screens.push({
    id: 'coffee_tv',
    label: 'Coffee Shop TV',
    mesh: cafeTvScreen,
    worldPos: new THREE.Vector3(-24.2, 1.6, -4.0),
  });

  const cafeLight = new THREE.PointLight('#fbbf24', 1.8, 18, 1.5);
  cafeLight.position.set(-24.2, 4.1, 1);
  scene.add(cafeLight);

  coffeeGroup.add(
    backWall,
    northWall,
    southWall,
    frontGlassN,
    frontGlassS,
    cafeRoof,
    awning,
    cafeSign,
    counter,
    espressoMachine,
    cafeTvFrame,
    cafeTvScreen,
  );
  root.add(coffeeGroup);

  // 7. Rooftop Lounge: "SKYLINE DECK"
  const rooftopGroup = new THREE.Group();
  const baseBlockMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.68, metalness: 0.12 });
  const pavilionBase = new THREE.Mesh(new THREE.BoxGeometry(14, 4.2, 18.5), baseBlockMat);
  pavilionBase.position.set(24, 2.1, -0.75);
  pavilionBase.castShadow = true;
  pavilionBase.receiveShadow = true;
  colliders.push({ minX: 17.0, maxX: 31.0, minZ: -10.0, maxZ: 8.5, minY: 0, maxY: 4.1 });

  const deckFloor = new THREE.Mesh(
    new THREE.BoxGeometry(13.8, 0.08, 18.3),
    new THREE.MeshStandardMaterial({ map: cafeWoodTex, roughness: 0.55 }),
  );
  deckFloor.position.set(24, 4.2, -0.75);
  deckFloor.receiveShadow = true;

  const rampLen = Math.hypot(8.0, 4.2);
  const rampAngle = Math.atan2(4.2, 8.0);
  const rampMesh = new THREE.Mesh(
    new THREE.BoxGeometry(rampLen, 0.28, 3.8),
    new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.65, metalness: 0.2 }),
  );
  rampMesh.position.set(17.0, 2.02, 10.5);
  rampMesh.rotation.z = rampAngle;
  rampMesh.castShadow = true;

  const rampStrip = new THREE.Mesh(new THREE.BoxGeometry(rampLen, 0.08, 0.14), neonTrimMat);
  rampStrip.position.set(17.0, 2.18, 8.65);
  rampStrip.rotation.z = rampAngle;

  const padMat = new THREE.MeshStandardMaterial({
    color: '#06b6d4',
    emissive: '#06b6d4',
    emissiveIntensity: 1.2,
    roughness: 0.2,
  });
  neonMaterials.push(padMat);
  const liftPadBottom = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.2, 0.12, 24), padMat);
  liftPadBottom.position.set(14.5, 0.06, 5.5);
  const liftRingB = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.05, 8, 28), padMat);
  liftRingB.rotation.x = Math.PI / 2;
  liftRingB.position.set(14.5, 0.35, 5.5);
  liftPadRings.push(liftRingB);

  const liftPadTop = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.2, 0.12, 24), padMat);
  liftPadTop.position.set(18.5, 4.26, 5.5);
  const liftRingT = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.05, 8, 28), padMat);
  liftRingT.rotation.x = Math.PI / 2;
  liftRingT.position.set(18.5, 4.55, 5.5);
  liftPadRings.push(liftRingT);

  const roofSignTex = createNeonSignTexture(
    'SKYLINE DECK',
    'ROOFTOP LOUNGE · TAKE RAMP UP',
    '#0f172a',
    '#ec4899',
    maxAniso,
  );
  disposableTextures.push(roofSignTex);
  const roofSignMat = new THREE.MeshStandardMaterial({
    map: roofSignTex,
    emissiveMap: roofSignTex,
    emissive: '#ffffff',
    emissiveIntensity: 1.0,
    roughness: 0.3,
  });
  neonMaterials.push(roofSignMat);
  const roofSign = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.6, 5.8), roofSignMat);
  roofSign.position.set(16.92, 3.0, -1.5);

  const railWest = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.1, 18.2), glassMat);
  railWest.position.set(17.1, 4.75, -0.75);
  colliders.push({ minX: 16.9, maxX: 17.3, minZ: -10.0, maxZ: 8.5, minY: 4.1, maxY: 6.0 });

  const railEast = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.1, 18.2), glassMat);
  railEast.position.set(30.9, 4.75, -0.75);
  colliders.push({ minX: 30.7, maxX: 31.1, minZ: -10.0, maxZ: 8.5, minY: 4.1, maxY: 6.0 });

  const railNorth = new THREE.Mesh(new THREE.BoxGeometry(13.8, 1.1, 0.14), glassMat);
  railNorth.position.set(24.0, 4.75, -9.9);
  colliders.push({ minX: 17.0, maxX: 31.0, minZ: -10.1, maxZ: -9.7, minY: 4.1, maxY: 6.0 });

  const railSouthEast = new THREE.Mesh(new THREE.BoxGeometry(9.6, 1.1, 0.14), glassMat);
  railSouthEast.position.set(26.1, 4.75, 8.4);
  colliders.push({ minX: 21.3, maxX: 31.0, minZ: 8.2, maxZ: 8.6, minY: 4.1, maxY: 6.0 });

  const roofBar = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 1.05, 5.2),
    new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.35, metalness: 0.4 }),
  );
  roofBar.position.set(28.5, 4.75, -1.5);
  roofBar.userData.foodVendor = 'Skyline Deck Bar';
  colliders.push({ minX: 27.7, maxX: 29.3, minZ: -4.2, maxZ: 1.2, minY: 4.1, maxY: 6.0 });

  const sofaMat = new THREE.MeshStandardMaterial({ color: '#be185d', roughness: 0.78 });
  const sofa1 = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.75, 1.1), sofaMat);
  sofa1.position.set(22.5, 4.6, -2.5);
  colliders.push({ minX: 20.8, maxX: 24.2, minZ: -3.1, maxZ: -1.9, minY: 4.1, maxY: 5.5 });

  for (const [px, pz] of [
    [19.5, -6.5],
    [28.5, -6.5],
    [19.5, 3.5],
    [28.5, 3.5],
  ] as Array<[number, number]>) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.2, 0.24), steelMat);
    post.position.set(px, 5.8, pz);
    rooftopGroup.add(post);
  }
  for (let i = 0; i < 4; i++) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.16, 0.18), woodMat);
    beam.position.set(24.0, 7.4, -6.5 + i * 3.3);
    rooftopGroup.add(beam);
  }

  const roofTvFrame = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.55, 0.22), tvFrameMat);
  roofTvFrame.position.set(24.0, 6.2, -9.55);
  const roofTvScreen = new THREE.Mesh(new THREE.PlaneGeometry(4.1, 2.3), screenMaterial);
  roofTvScreen.position.set(24.0, 6.2, -9.42);
  roofTvScreen.userData.screenId = 'rooftop_tv';
  screens.push({
    id: 'rooftop_tv',
    label: 'Rooftop Lounge TV',
    mesh: roofTvScreen,
    worldPos: new THREE.Vector3(24.0, 4.8, -7.2),
  });

  const roofLight = new THREE.PointLight('#f472b6', 1.6, 22, 1.4);
  roofLight.position.set(24.0, 7.2, -1.5);
  scene.add(roofLight);

  rooftopGroup.add(
    pavilionBase,
    deckFloor,
    rampMesh,
    rampStrip,
    liftPadBottom,
    liftRingB,
    liftPadTop,
    liftRingT,
    roofSign,
    railWest,
    railEast,
    railNorth,
    railSouthEast,
    roofBar,
    sofa1,
    roofTvFrame,
    roofTvScreen,
  );
  root.add(rooftopGroup);

  // 8. EMERALD CENTRAL PARK (NW Quadrant: x = -96..-48, z = -78..-32)
  const parkGroup = new THREE.Group();
  const grassMat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.9 });
  const parkLawn = new THREE.Mesh(new THREE.BoxGeometry(48, 0.04, 46), grassMat);
  parkLawn.position.set(-72, -0.01, -55);
  parkLawn.receiveShadow = true;
  parkGroup.add(parkLawn);

  const gravelMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.88 });
  const pathNS = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.05, 44), gravelMat);
  pathNS.position.set(-72, 0.0, -55);
  const pathEW = new THREE.Mesh(new THREE.BoxGeometry(46, 0.05, 4.2), gravelMat);
  pathEW.position.set(-72, 0.0, -55);
  parkGroup.add(pathNS, pathEW);

  // Reflecting Pond
  const pondRim = new THREE.Mesh(new THREE.CylinderGeometry(6.4, 6.8, 0.3, 28), stoneMat);
  pondRim.position.set(-60, 0.15, -45);
  const pondWater = new THREE.Mesh(new THREE.CylinderGeometry(5.8, 5.8, 0.34, 28), waterMat);
  pondWater.position.set(-60, 0.16, -45);
  parkGroup.add(pondRim, pondWater);
  colliders.push({ minX: -66.2, maxX: -53.8, minZ: -51.2, maxZ: -38.8, minY: 0, maxY: 1.5 });

  // Park Wooden Gazebo (walk-in at x=-72, z=-64)
  const gazeboDeck = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.8, 0.18, 8), cafeFloorMat);
  gazeboDeck.position.set(-72, 0.09, -64);
  const gazeboRoof = new THREE.Mesh(
    new THREE.ConeGeometry(5.2, 2.2, 8),
    new THREE.MeshStandardMaterial({ color: '#065f46', roughness: 0.65 }),
  );
  gazeboRoof.position.set(-72, 4.4, -64);
  gazeboRoof.castShadow = true;
  parkGroup.add(gazeboDeck, gazeboRoof);
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const gx = -72 + Math.cos(ang) * 4.0;
    const gz = -64 + Math.sin(ang) * 4.0;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 3.4, 8), woodMat);
    col.position.set(gx, 1.7, gz);
    col.castShadow = true;
    parkGroup.add(col);
  }
  const parkSignTex = createNeonSignTexture(
    'EMERALD PARK',
    'NATURE WALK · POND · CHESTS',
    '#052e16',
    '#34d399',
    maxAniso,
  );
  disposableTextures.push(parkSignTex);
  const parkSignMat = new THREE.MeshStandardMaterial({
    map: parkSignTex,
    emissiveMap: parkSignTex,
    emissive: '#ffffff',
    emissiveIntensity: 0.9,
  });
  neonMaterials.push(parkSignMat);
  const parkSign = new THREE.Mesh(new THREE.BoxGeometry(5.8, 1.5, 0.25), parkSignMat);
  parkSign.position.set(-56, 3.2, -32.2);
  parkGroup.add(parkSign);
  root.add(parkGroup);

  // 9. PULSE FUEL GAS STATION & 24/7 MART (NE Quadrant: x = 48..92, z = -78..-34)
  const gasGroup = new THREE.Group();
  const concreteMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.8 });
  const gasApron = new THREE.Mesh(new THREE.BoxGeometry(44, 0.05, 44), concreteMat);
  gasApron.position.set(70, 0.0, -56);
  gasApron.receiveShadow = true;
  gasGroup.add(gasApron);

  // Fuel Canopy
  const canopyRoof = new THREE.Mesh(
    new THREE.BoxGeometry(19, 0.75, 11),
    new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.35, metalness: 0.5 }),
  );
  canopyRoof.position.set(65, 5.2, -49);
  canopyRoof.castShadow = true;
  const canopyTrim = new THREE.Mesh(
    new THREE.BoxGeometry(19.2, 0.22, 11.2),
    new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      emissive: '#f59e0b',
      emissiveIntensity: 1.2,
    }),
  );
  canopyTrim.position.set(65, 4.9, -49);
  neonMaterials.push(canopyTrim.material as THREE.MeshStandardMaterial);
  gasGroup.add(canopyRoof, canopyTrim);

  for (const [cx, cz] of [
    [57, -45],
    [73, -45],
    [57, -53],
    [73, -53],
  ] as Array<[number, number]>) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.45, 5.0, 0.45), steelMat);
    pillar.position.set(cx, 2.5, cz);
    pillar.castShadow = true;
    gasGroup.add(pillar);
    colliders.push({ minX: cx - 0.35, maxX: cx + 0.35, minZ: cz - 0.35, maxZ: cz + 0.35, minY: 0, maxY: 5 });
  }

  // Fuel Pumps
  const pumpBodyMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.35, metalness: 0.3 });
  const pumpScreenMat = new THREE.MeshStandardMaterial({
    color: '#22d3ee',
    emissive: '#06b6d4',
    emissiveIntensity: 0.9,
  });
  for (const px of [60, 70]) {
    const island = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.22, 1.3), stoneMat);
    island.position.set(px, 0.11, -49);
    const pump = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.9, 0.7), pumpBodyMat);
    pump.position.set(px, 1.05, -49);
    pump.userData.gasPump = true;
    const screen = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.42, 0.74), pumpScreenMat);
    screen.position.set(px, 1.4, -49);
    screen.userData.gasPump = true;
    gasGroup.add(island, pump, screen);
    colliders.push({ minX: px - 1.3, maxX: px + 1.3, minZ: -49.7, maxZ: -48.3, minY: 0, maxY: 2.2 });
  }

  // Gas Station Neon Sign
  const gasSignTex = createNeonSignTexture(
    'PULSE FUEL',
    'REFUEL CARS · 24/7 SNACK MART',
    '#0f172a',
    '#f59e0b',
    maxAniso,
  );
  disposableTextures.push(gasSignTex);
  const gasSignMat = new THREE.MeshStandardMaterial({
    map: gasSignTex,
    emissiveMap: gasSignTex,
    emissive: '#ffffff',
    emissiveIntensity: 1.0,
  });
  neonMaterials.push(gasSignMat);
  const gasSign = new THREE.Mesh(new THREE.BoxGeometry(8.5, 1.6, 0.25), gasSignMat);
  gasSign.position.set(65, 6.2, -43.3);
  gasGroup.add(gasSign);

  // Walk-in 24/7 Mart Building (x: 56..86, z: -74..-61, open doorway x: 67..74)
  const martBack = new THREE.Mesh(new THREE.BoxGeometry(30, 4.6, 0.5), cafeWallMat);
  martBack.position.set(71, 2.3, -73.75);
  colliders.push({ minX: 56, maxX: 86, minZ: -74.1, maxZ: -73.4, minY: 0, maxY: 4.8 });

  const martLeft = new THREE.Mesh(new THREE.BoxGeometry(0.5, 4.6, 13), cafeWallMat);
  martLeft.position.set(56.25, 2.3, -67.25);
  colliders.push({ minX: 55.9, maxX: 56.6, minZ: -74, maxZ: -61, minY: 0, maxY: 4.8 });

  const martRight = new THREE.Mesh(new THREE.BoxGeometry(0.5, 4.6, 13), cafeWallMat);
  martRight.position.set(85.75, 2.3, -67.25);
  colliders.push({ minX: 85.4, maxX: 86.1, minZ: -74, maxZ: -61, minY: 0, maxY: 4.8 });

  const martFrontL = new THREE.Mesh(new THREE.BoxGeometry(11, 4.4, 0.35), glassMat);
  martFrontL.position.set(61.5, 2.2, -61.2);
  colliders.push({ minX: 56, maxX: 67, minZ: -61.5, maxZ: -60.9, minY: 0, maxY: 4.6 });

  const martFrontR = new THREE.Mesh(new THREE.BoxGeometry(12, 4.4, 0.35), glassMat);
  martFrontR.position.set(80, 2.2, -61.2);
  colliders.push({ minX: 74, maxX: 86, minZ: -61.5, maxZ: -60.9, minY: 0, maxY: 4.6 });

  const martRoof = new THREE.Mesh(new THREE.BoxGeometry(31, 0.5, 14), baseBlockMat);
  martRoof.position.set(71, 4.75, -67.25);

  const martCounter = new THREE.Mesh(
    new THREE.BoxGeometry(6.5, 1.05, 1.4),
    new THREE.MeshStandardMaterial({ color: '#0ea5e9', roughness: 0.4 }),
  );
  martCounter.position.set(70, 0.525, -70.5);
  martCounter.userData.foodVendor = 'Pulse Fuel 24/7 Mart';
  colliders.push({ minX: 66.7, maxX: 73.3, minZ: -71.3, maxZ: -69.7, minY: 0, maxY: 1.5 });

  gasGroup.add(
    martBack,
    martLeft,
    martRight,
    martFrontL,
    martFrontR,
    martRoof,
    martCounter,
  );
  root.add(gasGroup);

  // 10. 6 BUYABLE & ENTERABLE HOUSES (Sunset Hills & Avenue Homes)
  const buildHouse = (spec: (typeof HOUSE_SPECS)[number]) => {
    const hGroup = new THREE.Group();
    const w = 15;
    const d = 14;
    const halfW = w / 2;
    const halfD = d / 2;

    // Front Yard Lawn
    const yard = new THREE.Mesh(new THREE.BoxGeometry(19, 0.04, 21), grassMat);
    yard.position.set(spec.x, -0.01, spec.z - 2);
    yard.receiveShadow = true;
    hGroup.add(yard);

    // Interior Wood Floor
    const hFloor = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, d), cafeFloorMat);
    hFloor.position.set(spec.x, 0.04, spec.z);
    hFloor.receiveShadow = true;
    hGroup.add(hFloor);

    const wallMat = new THREE.MeshStandardMaterial({ color: spec.wallColor, roughness: 0.7 });
    const roofMat = new THREE.MeshStandardMaterial({ color: spec.roofColor, roughness: 0.55 });
    const trimMat = new THREE.MeshStandardMaterial({
      color: spec.accent,
      emissive: spec.accent,
      emissiveIntensity: 0.75,
      roughness: 0.3,
    });
    neonMaterials.push(trimMat);

    // Back wall (+Z)
    const back = new THREE.Mesh(new THREE.BoxGeometry(w, 4.4, 0.45), wallMat);
    back.position.set(spec.x, 2.2, spec.z + halfD - 0.225);
    back.castShadow = true;
    colliders.push({
      minX: spec.x - halfW,
      maxX: spec.x + halfW,
      minZ: spec.z + halfD - 0.5,
      maxZ: spec.z + halfD + 0.1,
      minY: 0,
      maxY: 4.8,
    });

    // Side walls
    const leftW = new THREE.Mesh(new THREE.BoxGeometry(0.45, 4.4, d), wallMat);
    leftW.position.set(spec.x - halfW + 0.225, 2.2, spec.z);
    leftW.castShadow = true;
    colliders.push({
      minX: spec.x - halfW - 0.1,
      maxX: spec.x - halfW + 0.5,
      minZ: spec.z - halfD,
      maxZ: spec.z + halfD,
      minY: 0,
      maxY: 4.8,
    });

    const rightW = new THREE.Mesh(new THREE.BoxGeometry(0.45, 4.4, d), wallMat);
    rightW.position.set(spec.x + halfW - 0.225, 2.2, spec.z);
    rightW.castShadow = true;
    colliders.push({
      minX: spec.x + halfW - 0.5,
      maxX: spec.x + halfW + 0.1,
      minZ: spec.z - halfD,
      maxZ: spec.z + halfD,
      minY: 0,
      maxY: 4.8,
    });

    // Front wall wings (-Z side) leaving wide 4.4m doorway open!
    const wingW = (w - 4.4) / 2;
    const frontL = new THREE.Mesh(new THREE.BoxGeometry(wingW, 4.4, 0.45), wallMat);
    frontL.position.set(spec.x - halfW + wingW / 2, 2.2, spec.z - halfD + 0.225);
    colliders.push({
      minX: spec.x - halfW,
      maxX: spec.x - 2.2,
      minZ: spec.z - halfD - 0.1,
      maxZ: spec.z - halfD + 0.5,
      minY: 0,
      maxY: 4.8,
    });

    const frontR = new THREE.Mesh(new THREE.BoxGeometry(wingW, 4.4, 0.45), wallMat);
    frontR.position.set(spec.x + halfW - wingW / 2, 2.2, spec.z - halfD + 0.225);
    colliders.push({
      minX: spec.x + 2.2,
      maxX: spec.x + halfW,
      minZ: spec.z - halfD - 0.1,
      maxZ: spec.z - halfD + 0.5,
      minY: 0,
      maxY: 4.8,
    });

    // Roof + Accent Trim
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 1.2, 0.55, d + 1.6), roofMat);
    roof.position.set(spec.x, 4.65, spec.z);
    roof.castShadow = true;
    const roofTrim = new THREE.Mesh(new THREE.BoxGeometry(w + 1.3, 0.16, d + 1.7), trimMat);
    roofTrim.position.set(spec.x, 4.35, spec.z);

    // Interior Living Room Furniture (Rug + Sofa + Coffee Table)
    const rug = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 0.04, 4.2),
      new THREE.MeshStandardMaterial({ color: spec.accent, roughness: 0.9 }),
    );
    rug.position.set(spec.x, 0.1, spec.z + 1.2);
    const sofa = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 0.8, 1.2),
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.75 }),
    );
    sofa.position.set(spec.x, 0.44, spec.z + 4.4);
    colliders.push({
      minX: spec.x - 1.9,
      maxX: spec.x + 1.9,
      minZ: spec.z + 3.8,
      maxZ: spec.z + 5.0,
      minY: 0,
      maxY: 1.2,
    });

    // Front Lawn Real Estate Signpost (clickable!)
    const signPost = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.2, 8), steelMat);
    signPost.position.set(spec.x - 4.4, 1.1, spec.z - halfD - 2.6);
    signPost.userData.houseId = spec.id;

    const signTex = createNeonSignTexture(
      spec.name.toUpperCase(),
      `FOR SALE · ${spec.price} CBUCKS`,
      '#0f172a',
      spec.accent,
      maxAniso,
    );
    disposableTextures.push(signTex);
    const signMat = new THREE.MeshStandardMaterial({
      map: signTex,
      emissiveMap: signTex,
      emissive: '#ffffff',
      emissiveIntensity: 0.75,
      roughness: 0.35,
    });
    houseSignMaterials.set(spec.id, signMat);

    const signBoard = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.1, 0.16), signMat);
    signBoard.position.set(spec.x - 4.4, 2.2, spec.z - halfD - 2.6);
    signBoard.userData.houseId = spec.id;

    hGroup.add(
      back,
      leftW,
      rightW,
      frontL,
      frontR,
      roof,
      roofTrim,
      rug,
      sofa,
      signPost,
      signBoard,
    );
    root.add(hGroup);
  };

  for (const spec of HOUSE_SPECS) {
    buildHouse(spec);
  }

  // 11. Perimeter Urban Skyline Towers (Placed outside roads/districts)
  const towerSpecs: Array<{
    x: number;
    z: number;
    w: number;
    h: number;
    d: number;
    base: string;
    lit: string;
    sign?: { title: string; sub: string; accent: string };
  }> = [
    {
      x: -20,
      z: -52,
      w: 18,
      h: 34,
      d: 16,
      base: '#1e293b',
      lit: '#38bdf8',
      sign: { title: 'ARCADE 88', sub: 'SYNTH & RETRO GAMES', accent: '#22d3ee' },
    },
    {
      x: 20,
      z: -52,
      w: 18,
      h: 38,
      d: 16,
      base: '#172554',
      lit: '#f472b6',
      sign: { title: 'VINYL CLUB', sub: 'OPEN LATE', accent: '#f472b6' },
    },
    {
      x: 0,
      z: -86,
      w: 24,
      h: 46,
      d: 18,
      base: '#1e1b4b',
      lit: '#22d3ee',
    },
    { x: -108, z: -16, w: 14, h: 32, d: 24, base: '#0f172a', lit: '#f59e0b' },
    { x: 108, z: -16, w: 14, h: 36, d: 24, base: '#1e1b4b', lit: '#38bdf8' },
    { x: -108, z: 62, w: 14, h: 28, d: 26, base: '#1e293b', lit: '#a78bfa' },
    { x: 108, z: 62, w: 14, h: 34, d: 26, base: '#0f172a', lit: '#34d399' },
    { x: -45, z: -104, w: 22, h: 42, d: 14, base: '#0f172a', lit: '#38bdf8' },
    { x: 45, z: -104, w: 22, h: 44, d: 14, base: '#1e293b', lit: '#ec4899' },
    { x: 0, z: 104, w: 26, h: 32, d: 14, base: '#172554', lit: '#fbbf24' },
  ];

  for (const spec of towerSpecs) {
    const facade = createBuildingFacadeTexture(spec.base, spec.lit, maxAniso);
    disposableTextures.push(facade.map, facade.emissiveMap);

    const towerMat = new THREE.MeshStandardMaterial({
      map: facade.map,
      emissiveMap: facade.emissiveMap,
      emissive: '#ffffff',
      emissiveIntensity: 0.3,
      roughness: 0.45,
      metalness: 0.25,
    });
    windowMaterials.push(towerMat);

    const tower = new THREE.Mesh(new THREE.BoxGeometry(spec.w, spec.h, spec.d), towerMat);
    tower.position.set(spec.x, spec.h / 2, spec.z);
    tower.castShadow = true;
    tower.receiveShadow = true;
    root.add(tower);

    const crown = new THREE.Mesh(new THREE.BoxGeometry(spec.w * 0.72, 1.2, spec.d * 0.72), steelMat);
    crown.position.set(spec.x, spec.h + 0.6, spec.z);
    root.add(crown);

    if (spec.sign) {
      const sTex = createNeonSignTexture(
        spec.sign.title,
        spec.sign.sub,
        '#09090b',
        spec.sign.accent,
        maxAniso,
      );
      disposableTextures.push(sTex);
      const sMat = new THREE.MeshStandardMaterial({
        map: sTex,
        emissiveMap: sTex,
        emissive: '#ffffff',
        emissiveIntensity: 1.0,
        roughness: 0.3,
      });
      neonMaterials.push(sMat);
      const signMesh = new THREE.Mesh(new THREE.BoxGeometry(6.2, 1.9, 0.2), sMat);
      signMesh.position.set(spec.x, 5.2, spec.z + spec.d / 2 + 0.15);
      root.add(signMesh);
    }

    colliders.push({
      minX: spec.x - spec.w / 2,
      maxX: spec.x + spec.w / 2,
      minZ: spec.z - spec.d / 2,
      maxZ: spec.z + spec.d / 2,
      minY: 0,
      maxY: spec.h + 2,
    });
  }

  const updateHouseSigns = (houses: HouseListing[]) => {
    for (const h of houses) {
      const mat = houseSignMaterials.get(h.id);
      if (!mat) continue;
      const oldMap = mat.map;
      const subtitle = h.ownerName
        ? `OWNED BY ${h.ownerName.toUpperCase()} · ${h.accessMode.toUpperCase()}`
        : `FOR SALE · ${h.priceCbucks} CBUCKS`;
      const newTex = createNeonSignTexture(
        h.name.toUpperCase(),
        subtitle,
        '#0f172a',
        h.ownerName ? '#10b981' : h.accentColor,
        maxAniso,
      );
      disposableTextures.push(newTex);
      mat.map = newTex;
      mat.emissiveMap = newTex;
      mat.needsUpdate = true;
      if (oldMap) oldMap.dispose();
    }
  };

  // 14. Central Plaza Battle Royale Arena Portal
  const brPortalPos = new THREE.Vector3(0, 0, 14.5);
  const brPortalGroup = new THREE.Group();
  brPortalGroup.position.copy(brPortalPos);

  const portalBase = new THREE.Mesh(
    new THREE.CylinderGeometry(2.6, 2.9, 0.24, 24),
    new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.4, metalness: 0.7 }),
  );
  portalBase.position.y = 0.12;
  portalBase.receiveShadow = true;
  portalBase.userData.brPortal = true;

  const portalPylonMat = new THREE.MeshStandardMaterial({
    color: '#0f172a',
    roughness: 0.28,
    metalness: 0.85,
  });
  const pylonL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 4.4, 0.55), portalPylonMat);
  pylonL.position.set(-2.0, 2.2, 0);
  pylonL.castShadow = true;
  pylonL.userData.brPortal = true;

  const pylonR = pylonL.clone();
  pylonR.position.x = 2.0;

  const portalBeam = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.45, 0.6), portalPylonMat);
  portalBeam.position.set(0, 4.45, 0);
  portalBeam.castShadow = true;
  portalBeam.userData.brPortal = true;

  const portalTrimMat = new THREE.MeshStandardMaterial({
    color: '#f97316',
    emissive: '#f97316',
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });
  neonMaterials.push(portalTrimMat);

  const brPortalRing = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.12, 16, 40), portalTrimMat);
  brPortalRing.position.set(0, 2.35, 0);
  brPortalRing.userData.brPortal = true;

  const portalField = new THREE.Mesh(
    new THREE.CircleGeometry(1.42, 32),
    new THREE.MeshBasicMaterial({
      color: '#a855f7',
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  portalField.position.set(0, 2.35, 0);
  portalField.userData.brPortal = true;

  const portalSignTex = createNeonSignTexture(
    'BATTLE ROYALE',
    'ENTER ARENA · PRESS E OR CLICK',
    '#1e1b4b',
    '#f97316',
    maxAniso,
  );
  disposableTextures.push(portalSignTex);
  const portalSignMat = new THREE.MeshStandardMaterial({
    map: portalSignTex,
    emissiveMap: portalSignTex,
    emissive: '#ffffff',
    emissiveIntensity: 1.15,
    roughness: 0.28,
  });
  neonMaterials.push(portalSignMat);
  const portalSign = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.88, 0.14), portalSignMat);
  portalSign.position.set(0, 5.15, 0);
  portalSign.userData.brPortal = true;

  brPortalGroup.add(portalBase, pylonL, pylonR, portalBeam, brPortalRing, portalField, portalSign);
  root.add(brPortalGroup);

  return {
    root,
    screenCanvas,
    screenCtx,
    screenTexture,
    screens,
    colliders,
    sunLight,
    hemiLight,
    rimLight,
    lampLights,
    lampBulbs,
    windowMaterials,
    neonMaterials,
    fountainRings,
    liftPadRings,
    brPortalGroup,
    brPortalRing,
    brPortalPos,
    houseSignMaterials,
    skyColor,
    fogColor,
    updateHouseSigns,
    dispose: () => {
      disposableTextures.forEach((t) => t.dispose());
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
    },
  };
}

export function getGroundHeightAt(x: number, z: number, currentY: number): number {
  if (x >= 13.0 && x <= 21.0 && z >= 8.4 && z <= 12.6) {
    const t = THREE.MathUtils.clamp((x - 13.0) / 8.0, 0, 1);
    return t * 4.22;
  }
  if (x >= 17.0 && x <= 31.0 && z >= -10.0 && z <= 8.5 && currentY >= 3.2) {
    return 4.22;
  }
  return 0;
}

export function resolvePlayerCollisions(
  pos: THREE.Vector3,
  radius: number,
  colliders: BoxCollider[],
): void {
  pos.x = THREE.MathUtils.clamp(pos.x, -98, 98);
  pos.z = THREE.MathUtils.clamp(pos.z, -95, 92);

  for (const c of colliders) {
    if (pos.y + 1.6 < c.minY || pos.y > c.maxY - 0.15) continue;

    const closestX = THREE.MathUtils.clamp(pos.x, c.minX, c.maxX);
    const closestZ = THREE.MathUtils.clamp(pos.z, c.minZ, c.maxZ);
    const dx = pos.x - closestX;
    const dz = pos.z - closestZ;
    const distSq = dx * dx + dz * dz;

    if (distSq < radius * radius) {
      if (distSq > 0.00001) {
        const dist = Math.sqrt(distSq);
        const push = radius - dist;
        pos.x += (dx / dist) * push;
        pos.z += (dz / dist) * push;
      } else {
        const penLeft = Math.abs(pos.x - c.minX);
        const penRight = Math.abs(c.maxX - pos.x);
        const penBack = Math.abs(pos.z - c.minZ);
        const penFront = Math.abs(c.maxZ - pos.z);
        const minPen = Math.min(penLeft, penRight, penBack, penFront);
        if (minPen === penLeft) pos.x = c.minX - radius;
        else if (minPen === penRight) pos.x = c.maxX + radius;
        else if (minPen === penBack) pos.z = c.minZ - radius;
        else pos.z = c.maxZ + radius;
      }
    }
  }
}

export function getPlayerZone(x: number, y: number, z: number): string {
  if (y >= 3.5 && x >= 16.5 && x <= 31.5 && z >= -10.5 && z <= 9.0) {
    return 'Rooftop Lounge';
  }
  if (x <= -17.5 && x >= -31.5 && z >= -6.5 && z <= 8.5) {
    return 'Coffee Shop';
  }
  if (x <= -46 && z <= -30) {
    return 'Emerald Park';
  }
  if (x >= 46 && z <= -32) {
    return 'Pulse Fuel Station';
  }
  if (z >= 48) {
    return 'Sunset Hills';
  }
  if (x <= -56 && z >= 8 && z <= 32) {
    return 'Parkview Estates';
  }
  if (x >= 56 && z >= 8 && z <= 32) {
    return 'Fuel District';
  }
  if (Math.abs(x) <= 7.5 && z <= -9.0 && z >= -16.5) {
    return 'Billboard Stage';
  }
  if (Math.abs(x) <= 20 && Math.abs(z) <= 20) {
    return 'Central Plaza';
  }
  return 'City Avenue';
}

const TARGET_ENV: Record<
  TimeOfDay,
  {
    sky: string;
    fog: string;
    fogDensity: number;
    sunColor: string;
    sunIntensity: number;
    sunPos: [number, number, number];
    hemiSky: string;
    hemiGround: string;
    hemiIntensity: number;
    lampIntensity: number;
    bulbEmissive: number;
    windowEmissive: number;
    neonEmissive: number;
  }
> = {
  day: {
    sky: '#7dd3fc',
    fog: '#bae6fd',
    fogDensity: 0.0042,
    sunColor: '#fffbeb',
    sunIntensity: 1.65,
    sunPos: [45, 70, 35],
    hemiSky: '#bae6fd',
    hemiGround: '#475569',
    hemiIntensity: 0.9,
    lampIntensity: 0,
    bulbEmissive: 0.15,
    windowEmissive: 0.12,
    neonEmissive: 0.7,
  },
  sunset: {
    sky: '#fb923c',
    fog: '#fdba74',
    fogDensity: 0.0052,
    sunColor: '#ffedd5',
    sunIntensity: 1.35,
    sunPos: [-55, 22, -28],
    hemiSky: '#fda4af',
    hemiGround: '#312e81',
    hemiIntensity: 0.72,
    lampIntensity: 1.4,
    bulbEmissive: 0.85,
    windowEmissive: 0.75,
    neonEmissive: 1.25,
  },
  night: {
    sky: '#090d1a',
    fog: '#0f172a',
    fogDensity: 0.0068,
    sunColor: '#93c5fd',
    sunIntensity: 0.52,
    sunPos: [-30, 50, -35],
    hemiSky: '#312e81',
    hemiGround: '#0f172a',
    hemiIntensity: 0.48,
    lampIntensity: 2.8,
    bulbEmissive: 1.6,
    windowEmissive: 1.35,
    neonEmissive: 1.7,
  },
};

const _targetSky = new THREE.Color();
const _targetFog = new THREE.Color();
const _targetSun = new THREE.Color();
const _targetHemiSky = new THREE.Color();
const _targetHemiGround = new THREE.Color();
const _targetSunPos = new THREE.Vector3();

export function applyTimeOfDay(
  scene: THREE.Scene,
  world: CityWorld,
  mode: TimeOfDay,
  delta: number,
): void {
  const cfg = TARGET_ENV[mode];
  const alpha = 1 - Math.exp(-3.5 * Math.min(delta, 0.1));

  _targetSky.set(cfg.sky);
  _targetFog.set(cfg.fog);
  _targetSun.set(cfg.sunColor);
  _targetHemiSky.set(cfg.hemiSky);
  _targetHemiGround.set(cfg.hemiGround);
  _targetSunPos.set(...cfg.sunPos);

  world.skyColor.lerp(_targetSky, alpha);
  world.fogColor.lerp(_targetFog, alpha);
  if (scene.fog instanceof THREE.FogExp2) {
    scene.fog.color.copy(world.fogColor);
    scene.fog.density = THREE.MathUtils.lerp(scene.fog.density, cfg.fogDensity, alpha);
  }

  world.sunLight.color.lerp(_targetSun, alpha);
  world.sunLight.intensity = THREE.MathUtils.lerp(world.sunLight.intensity, cfg.sunIntensity, alpha);
  world.sunLight.position.lerp(_targetSunPos, alpha);

  world.hemiLight.color.lerp(_targetHemiSky, alpha);
  world.hemiLight.groundColor.lerp(_targetHemiGround, alpha);
  world.hemiLight.intensity = THREE.MathUtils.lerp(world.hemiLight.intensity, cfg.hemiIntensity, alpha);

  for (const pt of world.lampLights) {
    pt.intensity = THREE.MathUtils.lerp(pt.intensity, cfg.lampIntensity, alpha);
  }
  for (const mat of world.lampBulbs) {
    mat.emissiveIntensity = THREE.MathUtils.lerp(mat.emissiveIntensity, cfg.bulbEmissive, alpha);
  }
  for (const mat of world.windowMaterials) {
    mat.emissiveIntensity = THREE.MathUtils.lerp(mat.emissiveIntensity, cfg.windowEmissive, alpha);
  }
  for (const mat of world.neonMaterials) {
    mat.emissiveIntensity = THREE.MathUtils.lerp(mat.emissiveIntensity, cfg.neonEmissive, alpha);
  }
}
