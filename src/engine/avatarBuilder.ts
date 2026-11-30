import * as THREE from 'three';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { PLYLoader } from 'three/addons/loaders/PLYLoader.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import type {
  AnimState,
  AvatarConfig,
  BrLootDrop,
  BrRarity,
  ChestTier,
  EmoteType,
  SkinAssetType,
  SkinItem,
  VehicleState,
} from '../../shared/types';

export interface ExternalBoneSlot {
  bone: THREE.Object3D;
  restRot: THREE.Euler;
  restPos: THREE.Vector3;
}

export interface ExternalHumanoidRig {
  hips?: ExternalBoneSlot;
  spine?: ExternalBoneSlot;
  head?: ExternalBoneSlot;
  leftArm?: ExternalBoneSlot;
  rightArm?: ExternalBoneSlot;
  leftForeArm?: ExternalBoneSlot;
  rightForeArm?: ExternalBoneSlot;
  leftUpLeg?: ExternalBoneSlot;
  rightUpLeg?: ExternalBoneSlot;
  leftLeg?: ExternalBoneSlot;
  rightLeg?: ExternalBoneSlot;
  hasLimbs: boolean;
}

export interface AvatarRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  heldItemGroup: THREE.Group;
  heldItemKey: string;
  gliderGroup: THREE.Group;
  weaponGroup: THREE.Group;
  weaponColorKey: string;
  leftWingPivot: THREE.Group | null;
  rightWingPivot: THREE.Group | null;
  haloMesh: THREE.Mesh | null;
  voiceRing: THREE.Mesh;
  headAnchor: THREE.Object3D;
  configKey: string;
  isExternalModel: boolean;
  externalBones?: ExternalHumanoidRig;
  mixer: THREE.AnimationMixer | null;
  animActions?: {
    idle?: THREE.AnimationAction;
    walk?: THREE.AnimationAction;
    run?: THREE.AnimationAction;
    runReusesWalk?: boolean;
    jump?: THREE.AnimationAction;
    active?: THREE.AnimationAction;
  };
}

let cachedContactShadowTex: THREE.CanvasTexture | null = null;
const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath('/draco/');
const gltfLoader = new GLTFLoader();
gltfLoader.setDRACOLoader(dracoLoader);
gltfLoader.setMeshoptDecoder(MeshoptDecoder);
const objLoader = new OBJLoader();
const fbxLoader = new FBXLoader();
const stlLoader = new STLLoader();
const plyLoader = new PLYLoader();
const texLoader = new THREE.TextureLoader();

export const EXTERNAL_3D_TYPES: ReadonlySet<SkinAssetType> = new Set([
  'glb',
  'gltf',
  'obj',
  'fbx',
  'stl',
  'ply',
]);

export function buildAvatarConfigKey(
  config: AvatarConfig,
  equippedSkin: SkinItem | null = null,
): string {
  return `${JSON.stringify(config)}::${equippedSkin?.id ?? 'default'}::${equippedSkin?.fileUrl ?? ''}::${equippedSkin?.textureUrl ?? ''}::${equippedSkin?.rotationOffsetDeg ?? 0}`;
}

export function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry?.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m && typeof m.dispose === 'function') m.dispose();
      }
    }
  });
}

function detectExternalHumanoidBones(root: THREE.Object3D): ExternalHumanoidRig | undefined {
  const rig: ExternalHumanoidRig = { hasLimbs: false };
  const makeSlot = (bone: THREE.Object3D): ExternalBoneSlot => ({
    bone,
    restRot: bone.rotation.clone(),
    restPos: bone.position.clone(),
  });

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Bone) && obj.type !== 'Bone') return;
    const raw = (obj.name || '').toLowerCase();
    // Normalize common prefixes (mixamorig:, Armature|, dots, hyphens)
    const n = raw
      .replace(/^mixamorig:?/, '')
      .replace(/^armature\|/, '')
      .replace(/[\s.-]+/g, '_');

    const isLeft =
      /(^|_)l(_|$)|left|\.l$|_l$/.test(raw) || /(^|_)l(_|$)|left/.test(n);
    const isRight =
      /(^|_)r(_|$)|right|\.r$|_r$/.test(raw) || /(^|_)r(_|$)|right/.test(n);

    if (!rig.hips && /(^|_)(hips|pelvis|root_hips)(_|$)/.test(n)) {
      rig.hips = makeSlot(obj);
    } else if (!rig.spine && /(spine_?0?1|spine|chest|torso)/.test(n) && !isLeft && !isRight) {
      rig.spine = makeSlot(obj);
    } else if (!rig.head && /(^|_)head(_|$)/.test(n) && !/top|end/.test(n)) {
      rig.head = makeSlot(obj);
    } else if (isLeft && /(forearm|lower_?arm|elbow)/.test(n) && !rig.leftForeArm) {
      rig.leftForeArm = makeSlot(obj);
    } else if (isRight && /(forearm|lower_?arm|elbow)/.test(n) && !rig.rightForeArm) {
      rig.rightForeArm = makeSlot(obj);
    } else if (
      isLeft &&
      /(upper_?arm|arm|shoulder_?upper)/.test(n) &&
      !/forearm|lower|hand|finger|thumb|clavicle|collar/.test(n) &&
      !rig.leftArm
    ) {
      rig.leftArm = makeSlot(obj);
    } else if (
      isRight &&
      /(upper_?arm|arm|shoulder_?upper)/.test(n) &&
      !/forearm|lower|hand|finger|thumb|clavicle|collar/.test(n) &&
      !rig.rightArm
    ) {
      rig.rightArm = makeSlot(obj);
    } else if (isLeft && /(up_?leg|thigh|upper_?leg)/.test(n) && !rig.leftUpLeg) {
      rig.leftUpLeg = makeSlot(obj);
    } else if (isRight && /(up_?leg|thigh|upper_?leg)/.test(n) && !rig.rightUpLeg) {
      rig.rightUpLeg = makeSlot(obj);
    } else if (
      isLeft &&
      /(lower_?leg|shin|calf|knee|(^|_)leg($|_))/.test(n) &&
      !/up_?leg|upper|thigh|foot|toe/.test(n) &&
      !rig.leftLeg
    ) {
      rig.leftLeg = makeSlot(obj);
    } else if (
      isRight &&
      /(lower_?leg|shin|calf|knee|(^|_)leg($|_))/.test(n) &&
      !/up_?leg|upper|thigh|foot|toe/.test(n) &&
      !rig.rightLeg
    ) {
      rig.rightLeg = makeSlot(obj);
    }
  });

  rig.hasLimbs = Boolean(
    rig.leftUpLeg || rig.rightUpLeg || rig.leftArm || rig.rightArm,
  );
  return rig.hasLimbs || rig.hips || rig.spine ? rig : undefined;
}

export function attachExternalModelAnimations(
  rig: AvatarRig,
  model: THREE.Object3D,
  animations: THREE.AnimationClip[],
): void {
  rig.externalBones = detectExternalHumanoidBones(model);
  if (animations.length === 0) return;

  const mixer = new THREE.AnimationMixer(model);
  const findClip = (re: RegExp) => animations.find((c) => re.test(c.name));
  const walkClip = findClip(/walk|strut|march/i);
  const explicitRunClip = findClip(/run|sprint|jog/i);
  const runClip = explicitRunClip ?? walkClip;
  const jumpClip = findClip(/jump|air|fall|glide|leap/i);
  const idleClip =
    findClip(/idle|stand|breath/i) ??
    animations.find((c) => !/walk|strut|march|run|sprint|jog|jump|air|fall/i.test(c.name));

  const idleAct = idleClip ? mixer.clipAction(idleClip) : undefined;
  if (idleAct) {
    idleAct.play();
  }
  rig.mixer = mixer;
  rig.animActions = {
    idle: idleAct,
    walk: walkClip ? mixer.clipAction(walkClip) : undefined,
    run: runClip ? mixer.clipAction(runClip) : undefined,
    runReusesWalk: Boolean(!explicitRunClip && walkClip),
    jump: jumpClip ? mixer.clipAction(jumpClip) : undefined,
    active: idleAct,
  };
}

export function loadNormalized3DModel(
  params: {
    assetType: SkinAssetType;
    fileUrl: string;
    textureUrl?: string | null;
    previewColor?: string;
    rotationOffsetDeg?: number;
  },
  onLoaded: (modelRoot: THREE.Group, animations: THREE.AnimationClip[]) => void,
  onError?: () => void,
): void {
  const finalizeModel = (rawObject: THREE.Object3D, animations: THREE.AnimationClip[]) => {
    const fallbackMat = new THREE.MeshStandardMaterial({
      color: params.previewColor || '#06b6d4',
      roughness: 0.45,
      metalness: 0.2,
    });

    const applyTextureIfAny = (tex: THREE.Texture | null) => {
      rawObject.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.castShadow = true;
          child.receiveShadow = true;
          child.frustumCulled = false;
          if (tex) {
            const mat = new THREE.MeshStandardMaterial({
              map: tex,
              roughness: 0.55,
              metalness: 0.12,
            });
            child.material = mat;
          } else if (!child.material) {
            child.material = fallbackMat;
          }
        }
      });
    };

    if (params.textureUrl) {
      texLoader.load(
        params.textureUrl,
        (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          applyTextureIfAny(tex);
        },
        undefined,
        () => applyTextureIfAny(null),
      );
    } else {
      applyTextureIfAny(null);
    }

    // Wrap in an orientation pivot so rotationOffsetDeg rotates cleanly around centered feet
    const pivot = new THREE.Group();
    const rotRad = THREE.MathUtils.degToRad(params.rotationOffsetDeg || 0);
    rawObject.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(rawObject);
    if (!box.isEmpty()) {
      const size = new THREE.Vector3();
      box.getSize(size);
      const maxHeight = Math.max(0.05, size.y);
      const maxWidth = Math.max(0.05, size.x, size.z);
      let scale = 1.85 / maxHeight;
      if (maxWidth * scale > 2.2) {
        scale = 2.2 / maxWidth;
      }
      if (Number.isFinite(scale) && scale > 0) {
        rawObject.scale.multiplyScalar(scale);
        rawObject.updateMatrixWorld(true);
      }

      const scaledBox = new THREE.Box3().setFromObject(rawObject);
      if (!scaledBox.isEmpty()) {
        const scaledCenter = new THREE.Vector3();
        scaledBox.getCenter(scaledCenter);
        rawObject.position.x -= scaledCenter.x;
        rawObject.position.z -= scaledCenter.z;
        rawObject.position.y -= scaledBox.min.y;
      }
    }

    pivot.add(rawObject);
    pivot.rotation.y = rotRad;
    onLoaded(pivot, animations);
  };

  const { assetType, fileUrl } = params;
  if (assetType === 'glb' || assetType === 'gltf') {
    gltfLoader.load(
      fileUrl,
      (gltf) => finalizeModel(gltf.scene, gltf.animations || []),
      undefined,
      (err) => {
        console.warn('Failed to load GLB/GLTF skin:', fileUrl, err);
        onError?.();
      },
    );
  } else if (assetType === 'fbx') {
    fbxLoader.load(
      fileUrl,
      (fbx) => finalizeModel(fbx, fbx.animations || []),
      undefined,
      (err) => {
        console.warn('Failed to load FBX skin:', fileUrl, err);
        onError?.();
      },
    );
  } else if (assetType === 'obj') {
    objLoader.load(
      fileUrl,
      (obj) => {
        obj.traverse((child) => {
          if (child instanceof THREE.Mesh && !params.textureUrl) {
            const hasColors = Boolean(child.geometry?.getAttribute?.('color'));
            child.material = new THREE.MeshStandardMaterial({
              color: hasColors ? '#ffffff' : params.previewColor || '#cbd5e1',
              vertexColors: hasColors,
              roughness: 0.48,
              metalness: 0.22,
            });
          }
        });
        finalizeModel(obj, []);
      },
      undefined,
      (err) => {
        console.warn('Failed to load OBJ skin:', fileUrl, err);
        onError?.();
      },
    );
  } else if (assetType === 'stl') {
    stlLoader.load(
      fileUrl,
      (geom) => {
        geom.computeVertexNormals();
        const mesh = new THREE.Mesh(
          geom,
          new THREE.MeshStandardMaterial({
            color: params.previewColor || '#cbd5e1',
            roughness: 0.42,
            metalness: 0.28,
          }),
        );
        finalizeModel(mesh, []);
      },
      undefined,
      (err) => {
        console.warn('Failed to load STL skin:', fileUrl, err);
        onError?.();
      },
    );
  } else if (assetType === 'ply') {
    plyLoader.load(
      fileUrl,
      (geom) => {
        geom.computeVertexNormals();
        const hasColors = Boolean(geom.getAttribute('color'));
        const mesh = new THREE.Mesh(
          geom,
          new THREE.MeshStandardMaterial({
            color: hasColors ? '#ffffff' : params.previewColor || '#cbd5e1',
            vertexColors: hasColors,
            roughness: 0.45,
            metalness: 0.18,
          }),
        );
        finalizeModel(mesh, []);
      },
      undefined,
      (err) => {
        console.warn('Failed to load PLY skin:', fileUrl, err);
        onError?.();
      },
    );
  } else {
    onError?.();
  }
}

function getContactShadowTexture(): THREE.CanvasTexture {
  if (cachedContactShadowTex) return cachedContactShadowTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.52)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.2)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  cachedContactShadowTex = new THREE.CanvasTexture(canvas);
  return cachedContactShadowTex;
}

function buildGoldAngelWing(side: -1 | 1, goldMat: THREE.Material, brightGoldMat: THREE.Material): THREE.Group {
  const wingPivot = new THREE.Group();
  wingPivot.position.set(side * 0.14, 1.26, -0.19);

  // Primary wing shoulder arch
  const arch = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.11, 0.07), goldMat);
  arch.position.set(side * 0.3, 0.24, -0.05);
  arch.rotation.z = side * 0.42;
  arch.rotation.y = -side * 0.28;
  arch.castShadow = true;
  wingPivot.add(arch);

  // 7 layered fanned golden feathers per wing
  const featherSpecs = [
    { len: 0.78, w: 0.14, x: 0.76, y: 0.46, z: -0.14, rz: 0.62 },
    { len: 0.72, w: 0.13, x: 0.68, y: 0.28, z: -0.12, rz: 0.36 },
    { len: 0.64, w: 0.12, x: 0.58, y: 0.10, z: -0.10, rz: 0.14 },
    { len: 0.54, w: 0.11, x: 0.48, y: -0.06, z: -0.08, rz: -0.06 },
    { len: 0.44, w: 0.10, x: 0.38, y: -0.20, z: -0.06, rz: -0.24 },
    { len: 0.34, w: 0.09, x: 0.28, y: -0.32, z: -0.04, rz: -0.42 },
  ];

  for (let i = 0; i < featherSpecs.length; i++) {
    const f = featherSpecs[i];
    const mat = i % 2 === 0 ? goldMat : brightGoldMat;
    const feather = new THREE.Mesh(new THREE.BoxGeometry(f.len, f.w, 0.045), mat);
    feather.position.set(side * f.x, f.y, f.z);
    feather.rotation.z = side * f.rz;
    feather.rotation.y = -side * 0.32;
    feather.castShadow = true;
    wingPivot.add(feather);
  }

  return wingPivot;
}

function attachSkinPresetDetail(
  presetStyle: string,
  bodyGroup: THREE.Group,
  headGroup: THREE.Group,
  leftArmPivot: THREE.Group,
  rightArmPivot: THREE.Group,
): {
  leftWingPivot: THREE.Group | null;
  rightWingPivot: THREE.Group | null;
  haloMesh: THREE.Mesh | null;
} {
  if (presetStyle === 'cyber_sentinel') {
    const armorMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.25,
      metalness: 0.85,
    });
    const visorMat = new THREE.MeshStandardMaterial({
      color: '#22d3ee',
      emissive: '#06b6d4',
      emissiveIntensity: 1.5,
      roughness: 0.15,
    });
    const pauldronL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.36), armorMat);
    pauldronL.position.set(0, 0.04, 0);
    leftArmPivot.add(pauldronL);
    const pauldronR = pauldronL.clone();
    rightArmPivot.add(pauldronR);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 0.1), visorMat);
    visor.position.set(0, 0.25, 0.22);
    headGroup.add(visor);
  } else if (presetStyle === 'prism_dj') {
    const haloMat = new THREE.MeshStandardMaterial({
      color: '#ec4899',
      emissive: '#ec4899',
      emissiveIntensity: 1.4,
      roughness: 0.2,
    });
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.035, 10, 28), haloMat);
    halo.position.set(0, 1.35, -0.22);
    bodyGroup.add(halo);
  } else if (presetStyle === 'all_silver') {
    const silverMat = new THREE.MeshPhysicalMaterial({
      color: '#e2e8f0',
      roughness: 0.14,
      metalness: 0.94,
      clearcoat: 1.0,
    });
    const pL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.15, 0.34), silverMat);
    pL.position.set(-0.02, 0.05, 0);
    leftArmPivot.add(pL);
    const pR = pL.clone();
    pR.position.x = 0.02;
    rightArmPivot.add(pR);

    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, 0.085, 0.08),
      new THREE.MeshPhysicalMaterial({
        color: '#f8fafc',
        roughness: 0.08,
        metalness: 0.98,
        clearcoat: 1.0,
      }),
    );
    visor.position.set(0, 0.25, 0.22);
    headGroup.add(visor);
  } else if (presetStyle === 'golden_sovereign') {
    const goldMat = new THREE.MeshPhysicalMaterial({
      color: '#fbbf24',
      emissive: '#92400e',
      emissiveIntensity: 0.22,
      roughness: 0.14,
      metalness: 0.96,
      clearcoat: 1.0,
    });
    const brightGoldMat = new THREE.MeshPhysicalMaterial({
      color: '#fde047',
      emissive: '#b45309',
      emissiveIntensity: 0.3,
      roughness: 0.12,
      metalness: 0.94,
      clearcoat: 1.0,
    });

    // Royal All-Gold Crown (base band + 6 pointed spires)
    const crownGroup = new THREE.Group();
    crownGroup.position.set(0, 0.45, 0);
    const crownBand = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.19, 0.1, 16), goldMat);
    crownGroup.add(crownBand);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const spire = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.16, 5), brightGoldMat);
      spire.position.set(Math.cos(a) * 0.16, 0.11, Math.sin(a) * 0.16);
      crownGroup.add(spire);
    }
    headGroup.add(crownGroup);

    // Floating All-Gold Halo above the Crown
    const haloMat = new THREE.MeshStandardMaterial({
      color: '#fde047',
      emissive: '#fbbf24',
      emissiveIntensity: 1.35,
      roughness: 0.14,
      metalness: 0.92,
    });
    const haloMesh = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.032, 12, 32), haloMat);
    haloMesh.position.set(0, 0.76, 0);
    haloMesh.rotation.x = Math.PI / 2 - 0.12;
    headGroup.add(haloMesh);

    // Sculpted Gold Chestplate & Shoulder Pauldrons
    const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.46, 0.36), goldMat);
    chestPlate.position.set(0, 1.16, 0);
    chestPlate.castShadow = true;
    bodyGroup.add(chestPlate);

    const pL = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.28, 6), brightGoldMat);
    pL.rotation.z = 0.5;
    pL.position.set(-0.04, 0.08, 0);
    leftArmPivot.add(pL);

    const pR = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.28, 6), brightGoldMat);
    pR.rotation.z = -0.5;
    pR.position.set(0.04, 0.08, 0);
    rightArmPivot.add(pR);

    // Composite All-Gold Angel Wings
    const leftWingPivot = buildGoldAngelWing(-1, goldMat, brightGoldMat);
    const rightWingPivot = buildGoldAngelWing(1, goldMat, brightGoldMat);
    bodyGroup.add(leftWingPivot, rightWingPivot);

    return { leftWingPivot, rightWingPivot, haloMesh };
  }
  return { leftWingPivot: null, rightWingPivot: null, haloMesh: null };
}

export function buildAvatarRig(
  config: AvatarConfig,
  equippedSkin: SkinItem | null = null,
): AvatarRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 1.1),
    new THREE.MeshBasicMaterial({
      map: getContactShadowTexture(),
      transparent: true,
      depthWrite: false,
    }),
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.02;
  root.add(contactShadow);

  const voiceRing = new THREE.Mesh(
    new THREE.RingGeometry(0.54, 0.64, 32),
    new THREE.MeshBasicMaterial({
      color: '#22d3ee',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  voiceRing.rotation.x = -Math.PI / 2;
  voiceRing.position.y = 0.03;
  root.add(voiceRing);

  const headAnchor = new THREE.Object3D();
  headAnchor.position.set(0, 2.22, 0);
  root.add(headAnchor);

  const emptyPivot = () => new THREE.Group();
  const leftArmPivot = emptyPivot();
  const rightArmPivot = emptyPivot();
  const leftLegPivot = emptyPivot();
  const rightLegPivot = emptyPivot();
  const headGroup = emptyPivot();
  const heldItemGroup = emptyPivot();
  heldItemGroup.position.set(0, -0.48, 0.14);
  rightArmPivot.add(heldItemGroup);

  const weaponGroup = emptyPivot();
  weaponGroup.position.set(0.02, -0.42, 0.2);
  rightArmPivot.add(weaponGroup);

  const gliderGroup = new THREE.Group();
  gliderGroup.position.set(0, 2.35, -0.05);
  gliderGroup.visible = false;
  {
    const wingMat = new THREE.MeshStandardMaterial({
      color: '#0ea5e9',
      roughness: 0.35,
      metalness: 0.45,
    });
    const frameMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.35,
      metalness: 0.85,
    });
    const wingSpan = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.08, 0.72), wingMat);
    const finL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.56), frameMat);
    finL.position.set(-1.15, -0.08, -0.05);
    finL.rotation.z = 0.25;
    const finR = finL.clone();
    finR.position.x = 1.15;
    finR.rotation.z = -0.25;
    const handleBar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 8), frameMat);
    handleBar.rotation.z = Math.PI / 2;
    handleBar.position.y = -0.52;
    gliderGroup.add(wingSpan, finL, finR, handleBar);
  }
  root.add(gliderGroup);

  const configKey = buildAvatarConfigKey(config, equippedSkin);

  // Custom 3D Skin Model Loading (.glb, .gltf, .obj, .fbx, .stl, .ply — including Meshy exports)
  if (
    equippedSkin &&
    EXTERNAL_3D_TYPES.has(equippedSkin.assetType) &&
    equippedSkin.fileUrl
  ) {
    // Attach hand props & BR weapon to bodyGroup so external 3D skins can still hold items & fire weapons
    heldItemGroup.position.set(0.44, 1.02, 0.24);
    weaponGroup.position.set(0.44, 1.04, 0.3);
    bodyGroup.add(heldItemGroup, weaponGroup);

    const placeholder = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.28, 1.1, 6, 12),
      new THREE.MeshStandardMaterial({
        color: equippedSkin.previewColor || '#06b6d4',
        wireframe: true,
      }),
    );
    placeholder.position.y = 0.9;
    bodyGroup.add(placeholder);

    const rig: AvatarRig = {
      root,
      bodyGroup,
      headGroup,
      leftArmPivot,
      rightArmPivot,
      leftLegPivot,
      rightLegPivot,
      heldItemGroup,
      heldItemKey: '',
      gliderGroup,
      weaponGroup,
      weaponColorKey: '',
      leftWingPivot: null,
      rightWingPivot: null,
      haloMesh: null,
      voiceRing,
      headAnchor,
      configKey,
      isExternalModel: true,
      mixer: null,
    };

    loadNormalized3DModel(
      {
        assetType: equippedSkin.assetType,
        fileUrl: equippedSkin.fileUrl,
        textureUrl: equippedSkin.textureUrl,
        previewColor: equippedSkin.previewColor,
        rotationOffsetDeg: equippedSkin.rotationOffsetDeg,
      },
      (model, animations) => {
        bodyGroup.remove(placeholder);
        placeholder.geometry.dispose();
        (placeholder.material as THREE.Material).dispose();
        bodyGroup.add(model);
        attachExternalModelAnimations(rig, model, animations);
      },
      () => {
        (placeholder.material as THREE.MeshStandardMaterial).wireframe = false;
      },
    );

    return rig;
  }

  // Standard / Preset / Custom Texture Avatar Construction
  const isAllSilver = equippedSkin?.presetStyle === 'all_silver';
  const isAllGold = equippedSkin?.presetStyle === 'golden_sovereign';

  const outfitColor =
    equippedSkin?.presetStyle === 'cyber_sentinel'
      ? '#0e7490'
      : equippedSkin?.presetStyle === 'prism_dj'
        ? '#831843'
        : isAllGold
          ? '#fbbf24'
          : isAllSilver
            ? '#e2e8f0'
            : config.outfitColor;

  const accentColor =
    equippedSkin?.previewColor && equippedSkin.assetType === 'preset'
      ? equippedSkin.previewColor
      : config.accentColor;

  const skinMat = isAllGold
    ? new THREE.MeshPhysicalMaterial({
        color: '#fbbf24',
        emissive: '#78350f',
        emissiveIntensity: 0.16,
        roughness: 0.16,
        metalness: 0.94,
        clearcoat: 1.0,
      })
    : isAllSilver
      ? new THREE.MeshPhysicalMaterial({
          color: '#e2e8f0',
          roughness: 0.15,
          metalness: 0.94,
          clearcoat: 1.0,
        })
      : new THREE.MeshStandardMaterial({
          color: config.skinTone,
          roughness: 0.68,
          metalness: 0.04,
        });

  const outfitMat =
    isAllGold || isAllSilver
      ? new THREE.MeshPhysicalMaterial({
          color: outfitColor,
          roughness: 0.16,
          metalness: 0.94,
          clearcoat: 1.0,
        })
      : new THREE.MeshStandardMaterial({
          color: outfitColor,
          roughness: 0.52,
          metalness: 0.14,
        });

  if (equippedSkin?.assetType === 'texture' && equippedSkin.fileUrl) {
    texLoader.load(equippedSkin.fileUrl, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      outfitMat.map = tex;
      outfitMat.color.set('#ffffff');
      outfitMat.needsUpdate = true;
    });
  }

  const accentMat = new THREE.MeshStandardMaterial({
    color: isAllGold ? '#fde047' : isAllSilver ? '#f8fafc' : accentColor,
    roughness: isAllGold || isAllSilver ? 0.14 : 0.32,
    metalness: isAllGold || isAllSilver ? 0.94 : 0.25,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: isAllGold ? '#f59e0b' : isAllSilver ? '#cbd5e1' : '#1e293b',
    roughness: isAllGold || isAllSilver ? 0.18 : 0.78,
    metalness: isAllGold || isAllSilver ? 0.92 : 0.04,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: isAllGold ? '#fde047' : isAllSilver ? '#f1f5f9' : config.hairColor,
    roughness: isAllGold || isAllSilver ? 0.15 : 0.65,
    metalness: isAllGold || isAllSilver ? 0.92 : 0.06,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: isAllGold ? '#fbbf24' : isAllSilver ? '#e2e8f0' : '#f8fafc',
    roughness: isAllGold || isAllSilver ? 0.16 : 0.42,
    metalness: isAllGold || isAllSilver ? 0.92 : 0.1,
  });

  const makeLeg = (xOffset: number, pivot: THREE.Group) => {
    pivot.position.set(xOffset, 0.76, 0);
    const thigh = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.115, 0.36, 4, 10),
      pantsMat,
    );
    thigh.position.y = -0.3;
    thigh.castShadow = true;
    pivot.add(thigh);

    const shoe = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.14, 0.32),
      shoeMat,
    );
    shoe.position.set(0, -0.68, 0.04);
    shoe.castShadow = true;
    pivot.add(shoe);

    const sole = new THREE.Mesh(
      new THREE.BoxGeometry(0.23, 0.05, 0.33),
      accentMat,
    );
    sole.position.set(0, -0.735, 0.04);
    pivot.add(sole);
  };

  makeLeg(-0.15, leftLegPivot);
  makeLeg(0.15, rightLegPivot);
  bodyGroup.add(leftLegPivot, rightLegPivot);

  const torso = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.66, 0.32),
    outfitMat,
  );
  torso.position.y = 1.09;
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyGroup.add(torso);

  const chestStripe = new THREE.Mesh(
    new THREE.BoxGeometry(0.58, 0.1, 0.34),
    accentMat,
  );
  chestStripe.position.y = 1.16;
  bodyGroup.add(chestStripe);

  const makeArm = (xOffset: number, pivot: THREE.Group) => {
    pivot.position.set(xOffset, 1.36, 0);
    const sleeve = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.09, 0.34, 4, 10),
      outfitMat,
    );
    sleeve.position.y = -0.22;
    sleeve.castShadow = true;
    pivot.add(sleeve);

    const hand = new THREE.Mesh(
      new THREE.SphereGeometry(0.085, 10, 10),
      skinMat,
    );
    hand.position.y = -0.47;
    pivot.add(hand);
  };

  makeArm(-0.39, leftArmPivot);
  makeArm(0.39, rightArmPivot);
  bodyGroup.add(leftArmPivot, rightArmPivot);

  headGroup.position.set(0, 1.46, 0);
  bodyGroup.add(headGroup);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 14), skinMat);
  head.position.y = 0.22;
  head.castShadow = true;
  headGroup.add(head);

  const eyeMat = new THREE.MeshStandardMaterial({
    color: '#0f172a',
    roughness: 0.2,
    metalness: 0.1,
  });
  const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), eyeMat);
  leftEye.position.set(-0.08, 0.24, 0.215);
  const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), eyeMat);
  rightEye.position.set(0.08, 0.24, 0.215);
  headGroup.add(leftEye, rightEye);

  if (config.hairStyle === 'fade') {
    const topHair = new THREE.Mesh(
      new THREE.SphereGeometry(0.245, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
      hairMat,
    );
    topHair.position.y = 0.24;
    headGroup.add(topHair);
  } else if (config.hairStyle === 'bob') {
    const bobCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.265, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.68),
      hairMat,
    );
    bobCap.position.y = 0.23;
    bobCap.rotation.x = -0.18;
    headGroup.add(bobCap);
  } else if (config.hairStyle === 'spiky') {
    const base = new THREE.Mesh(
      new THREE.SphereGeometry(0.242, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
      hairMat,
    );
    base.position.y = 0.24;
    headGroup.add(base);
    for (let i = 0; i < 5; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.18, 6), hairMat);
      spike.position.set((i - 2) * 0.065, 0.48 - Math.abs(i - 2) * 0.03, 0.02);
      spike.rotation.z = -(i - 2) * 0.22;
      headGroup.add(spike);
    }
  } else if (config.hairStyle === 'bun') {
    const base = new THREE.Mesh(
      new THREE.SphereGeometry(0.245, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
      hairMat,
    );
    base.position.y = 0.23;
    headGroup.add(base);
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), hairMat);
    bun.position.set(0, 0.48, -0.06);
    headGroup.add(bun);
  } else if (config.hairStyle === 'waves') {
    const top = new THREE.Mesh(
      new THREE.SphereGeometry(0.255, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
      hairMat,
    );
    top.position.y = 0.23;
    top.rotation.x = -0.22;
    headGroup.add(top);
    const back = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.25, 0.28, 12),
      hairMat,
    );
    back.position.set(0, 0.12, -0.08);
    headGroup.add(back);
  }

  if (config.accessory === 'shades') {
    const lensMat = new THREE.MeshPhysicalMaterial({
      color: '#09090b',
      roughness: 0.08,
      metalness: 0.7,
      clearcoat: 1.0,
    });
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.07, 0.05), lensMat);
    bridge.position.set(0, 0.25, 0.235);
    headGroup.add(bridge);
  } else if (config.accessory === 'headphones') {
    const bandMat = new THREE.MeshStandardMaterial({
      color: accentColor,
      roughness: 0.25,
      metalness: 0.75,
    });
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(0.27, 0.025, 8, 20, Math.PI),
      bandMat,
    );
    band.position.y = 0.24;
    headGroup.add(band);

    const earL = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.085, 0.06, 12),
      bandMat,
    );
    earL.rotation.z = Math.PI / 2;
    earL.position.set(-0.26, 0.22, 0);
    const earR = earL.clone();
    earR.position.x = 0.26;
    headGroup.add(earL, earR);
  } else if (config.accessory === 'cap') {
    const capMat = new THREE.MeshStandardMaterial({
      color: accentColor,
      roughness: 0.55,
      metalness: 0.05,
    });
    const crown = new THREE.Mesh(
      new THREE.SphereGeometry(0.255, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.48),
      capMat,
    );
    crown.position.y = 0.26;
    const brim = new THREE.Mesh(
      new THREE.CylinderGeometry(
        0.24,
        0.24,
        0.025,
        14,
        1,
        false,
        -Math.PI * 0.35,
        Math.PI * 0.7,
      ),
      capMat,
    );
    brim.position.set(0, 0.33, 0.11);
    headGroup.add(crown, brim);
  }

  const presetAdditions = equippedSkin?.presetStyle
    ? attachSkinPresetDetail(
        equippedSkin.presetStyle,
        bodyGroup,
        headGroup,
        leftArmPivot,
        rightArmPivot,
      )
    : { leftWingPivot: null, rightWingPivot: null, haloMesh: null };

  return {
    root,
    bodyGroup,
    headGroup,
    leftArmPivot,
    rightArmPivot,
    leftLegPivot,
    rightLegPivot,
    heldItemGroup,
    heldItemKey: '',
    gliderGroup,
    weaponGroup,
    weaponColorKey: '',
    leftWingPivot: presetAdditions.leftWingPivot,
    rightWingPivot: presetAdditions.rightWingPivot,
    haloMesh: presetAdditions.haloMesh,
    voiceRing,
    headAnchor,
    configKey,
    isExternalModel: false,
    mixer: null,
  };
}

export function syncBattleRoyaleRigVisuals(
  rig: AvatarRig,
  gliding: boolean,
  weaponColor?: string | null,
): void {
  rig.gliderGroup.visible = gliding;
  const nextKey = !gliding && weaponColor ? weaponColor : '';
  if (nextKey === rig.weaponColorKey) return;
  rig.weaponColorKey = nextKey;

  while (rig.weaponGroup.children.length > 0) {
    const child = rig.weaponGroup.children[0];
    rig.weaponGroup.remove(child);
    if (child instanceof THREE.Mesh) {
      child.geometry.dispose();
      (child.material as THREE.Material).dispose();
    }
  }
  if (!nextKey) return;

  const metalMat = new THREE.MeshStandardMaterial({
    color: '#0f172a',
    roughness: 0.28,
    metalness: 0.85,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: nextKey,
    emissive: nextKey,
    emissiveIntensity: 0.9,
    roughness: 0.2,
    metalness: 0.4,
  });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.56), metalMat);
  body.position.set(0, 0, 0.16);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.34, 8), accentMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.02, 0.52);
  const coreStrip = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.045, 0.28), accentMat);
  coreStrip.position.set(0, 0.03, 0.18);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 0.09), metalMat);
  grip.position.set(0, -0.1, 0.04);
  grip.rotation.x = 0.22;

  rig.weaponGroup.add(body, barrel, coreStrip, grip);
}

export function syncHeldItemVisual(
  rig: AvatarRig,
  heldItem?: { name: string; kind: 'food' | 'drink'; color: string; until: number } | null,
): void {
  const active = heldItem && heldItem.until > Date.now() ? heldItem : null;
  const nextKey = active ? `${active.kind}:${active.name}:${active.color}` : '';
  if (nextKey === rig.heldItemKey) return;
  rig.heldItemKey = nextKey;

  while (rig.heldItemGroup.children.length > 0) {
    const child = rig.heldItemGroup.children[0];
    rig.heldItemGroup.remove(child);
    if (child instanceof THREE.Mesh) {
      child.geometry.dispose();
      (child.material as THREE.Material).dispose();
    }
  }
  if (!active) return;

  if (active.kind === 'drink') {
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.05, 0.18, 12),
      new THREE.MeshStandardMaterial({ color: active.color, roughness: 0.3, metalness: 0.1 }),
    );
    cup.position.y = 0.04;
    const lid = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.07, 0.025, 12),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.3 }),
    );
    lid.position.y = 0.14;
    const straw = new THREE.Mesh(
      new THREE.CylinderGeometry(0.01, 0.01, 0.11, 8),
      new THREE.MeshStandardMaterial({ color: '#22d3ee', emissive: '#06b6d4', emissiveIntensity: 0.5 }),
    );
    straw.position.set(0.015, 0.19, 0);
    rig.heldItemGroup.add(cup, lid, straw);
  } else {
    const plate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.08, 0.045, 14),
      new THREE.MeshStandardMaterial({ color: active.color, roughness: 0.5 }),
    );
    const topping = new THREE.Mesh(
      new THREE.SphereGeometry(0.065, 10, 8),
      new THREE.MeshStandardMaterial({ color: '#fde68a', roughness: 0.55 }),
    );
    topping.position.y = 0.04;
    rig.heldItemGroup.add(plate, topping);
  }
}

export function animateAvatarRig(
  rig: AvatarRig,
  animState: AnimState,
  emote: EmoteType,
  time: number,
  delta: number,
  isSpeaking: boolean,
): void {
  const dt = Math.min(delta, 0.1);
  const lambda = 12;

  const isIdleEmote = emote !== 'none' && animState === 'idle';
  let playingNativeClip = false;

  if (rig.mixer && rig.animActions) {
    const desiredAct = isIdleEmote
      ? undefined
      : animState === 'jump'
        ? rig.animActions.jump
        : animState === 'run'
          ? rig.animActions.run
          : animState === 'walk'
            ? rig.animActions.walk
            : rig.animActions.idle;

    if (desiredAct) {
      playingNativeClip = true;
      desiredAct.timeScale =
        animState === 'run' && rig.animActions.runReusesWalk ? 1.48 : 1.0;
      if (desiredAct !== rig.animActions.active) {
        rig.animActions.active?.fadeOut(0.16);
        desiredAct.reset().fadeIn(0.16).play();
        rig.animActions.active = desiredAct;
      }
      rig.mixer.update(dt);
    } else if (rig.animActions.active) {
      rig.animActions.active.fadeOut(0.12);
      rig.animActions.active = undefined;
    }
  }

  let targetBodyY = 0;
  let targetBodyRotX = 0;
  let targetBodyRotY = 0;
  let targetBodyRotZ = 0;
  let targetHeadRotZ = 0;
  let targetLArmX = 0;
  let targetLArmZ = 0.08;
  let targetRArmX = 0;
  let targetRArmZ = -0.08;
  let targetLLegX = 0;
  let targetRLegX = 0;
  let targetLKneeX = 0;
  let targetRKneeX = 0;

  if (animState === 'drive') {
    targetBodyY = -0.25;
    targetLArmX = -0.85;
    targetRArmX = -0.85;
    targetLLegX = -1.25;
    targetRLegX = -1.25;
  } else if (isIdleEmote) {
    if (emote === 'wave') {
      targetRArmZ = -2.5 + Math.sin(time * 9) * 0.45;
      targetRArmX = -0.3;
      targetHeadRotZ = Math.sin(time * 4) * 0.12;
      targetBodyRotY = Math.sin(time * 4) * 0.12;
    } else if (emote === 'eat' || emote === 'drink') {
      const sip = (Math.sin(time * 6.5) + 1) * 0.5;
      targetRArmX = -1.1 - sip * 0.65;
      targetRArmZ = 0.32;
      targetHeadRotZ = -0.06 + sip * 0.14;
      targetBodyY = Math.sin(time * 3) * 0.02;
    } else if (emote === 'dance') {
      const beat = time * 7.5;
      targetBodyY = Math.abs(Math.sin(beat)) * 0.14;
      targetBodyRotY = Math.sin(beat * 0.5) * 0.35;
      targetBodyRotZ = Math.sin(beat) * 0.08;
      targetLArmZ = 0.9 + Math.sin(beat) * 0.65;
      targetRArmZ = -0.9 + Math.sin(beat) * 0.65;
      targetLArmX = Math.cos(beat) * 0.5;
      targetRArmX = -Math.cos(beat) * 0.5;
      targetLLegX = Math.sin(beat) * 0.35;
      targetRLegX = -Math.sin(beat) * 0.35;
    } else if (emote === 'flip') {
      const cycle = (time * 1.4) % 1;
      targetBodyY = Math.sin(cycle * Math.PI) * 1.1;
      targetBodyRotX = -cycle * Math.PI * 2;
      targetLArmZ = 0.7;
      targetRArmZ = -0.7;
    } else if (emote === 'cheer') {
      targetBodyY = Math.abs(Math.sin(time * 8)) * 0.2;
      targetLArmZ = 2.6 + Math.sin(time * 10) * 0.2;
      targetRArmZ = -2.6 - Math.sin(time * 10) * 0.2;
    } else if (emote === 'chill') {
      targetBodyY = -0.18;
      targetLArmX = -0.4;
      targetRArmX = -0.4;
      targetLLegX = -0.55;
      targetRLegX = -0.45;
    }
  } else if (animState === 'walk' || animState === 'run') {
    const isRun = animState === 'run';
    const freq = isRun ? 14.2 : 8.8;
    const amp = isRun ? 1.04 : 0.62;
    const phase = time * freq;
    const swing = Math.sin(phase) * amp;
    const strideBounce = Math.abs(Math.cos(phase));

    if (!playingNativeClip) {
      const hasExternalSkeleton = Boolean(rig.isExternalModel && rig.externalBones?.hasLimbs);
      // Static/unrigged 3D skins get extra lively whole-body stride hop & sway so movement always reads clearly
      const bounceScale = rig.isExternalModel && !hasExternalSkeleton ? 1.6 : 1.0;
      targetBodyY = strideBounce * (isRun ? 0.14 : 0.07) * bounceScale;
      targetBodyRotX = (isRun ? 0.22 : 0.07) * (rig.isExternalModel && !hasExternalSkeleton ? 1.15 : 1);
      targetBodyRotY = -Math.sin(phase) * (isRun ? 0.16 : 0.09);
      targetBodyRotZ = Math.cos(phase) * (isRun ? 0.075 : 0.045) * bounceScale;
    }

    targetLLegX = swing;
    targetRLegX = -swing;
    targetLKneeX = Math.max(0, -Math.sin(phase)) * (isRun ? 0.85 : 0.45);
    targetRKneeX = Math.max(0, Math.sin(phase)) * (isRun ? 0.85 : 0.45);
    targetLArmX = -swing * (isRun ? 0.96 : 0.86);
    targetRArmX = swing * (isRun ? 0.96 : 0.86);
    targetLArmZ = isRun ? 0.18 : 0.1;
    targetRArmZ = isRun ? -0.18 : -0.1;
    targetHeadRotZ = Math.sin(phase) * (isRun ? 0.04 : 0.025);
  } else if (animState === 'jump') {
    if (!playingNativeClip) {
      targetBodyY = rig.isExternalModel ? 0.08 : 0;
      targetBodyRotX = rig.isExternalModel ? -0.15 : -0.06;
    }
    targetLArmZ = 1.9;
    targetRArmZ = -1.9;
    targetLLegX = 0.35;
    targetRLegX = -0.25;
  } else if (!playingNativeClip) {
    targetBodyY = Math.sin(time * 2.2) * 0.022;
    targetLArmZ = 0.09 + Math.sin(time * 2.2) * 0.02;
    targetRArmZ = -0.09 - Math.sin(time * 2.2) * 0.02;
  }

  rig.bodyGroup.position.y = THREE.MathUtils.damp(rig.bodyGroup.position.y, targetBodyY, lambda, dt);
  if (emote === 'flip' && animState === 'idle') {
    rig.bodyGroup.rotation.x = targetBodyRotX;
  } else {
    rig.bodyGroup.rotation.x = THREE.MathUtils.damp(rig.bodyGroup.rotation.x, targetBodyRotX, lambda, dt);
  }
  rig.bodyGroup.rotation.y = THREE.MathUtils.damp(rig.bodyGroup.rotation.y, targetBodyRotY, lambda, dt);
  rig.bodyGroup.rotation.z = THREE.MathUtils.damp(rig.bodyGroup.rotation.z, targetBodyRotZ, lambda, dt);

  if (!rig.isExternalModel) {
    rig.headGroup.rotation.z = THREE.MathUtils.damp(rig.headGroup.rotation.z, targetHeadRotZ, lambda, dt);
    rig.leftArmPivot.rotation.x = THREE.MathUtils.damp(rig.leftArmPivot.rotation.x, targetLArmX, lambda, dt);
    rig.leftArmPivot.rotation.z = THREE.MathUtils.damp(rig.leftArmPivot.rotation.z, targetLArmZ, lambda, dt);
    rig.rightArmPivot.rotation.x = THREE.MathUtils.damp(rig.rightArmPivot.rotation.x, targetRArmX, lambda, dt);
    rig.rightArmPivot.rotation.z = THREE.MathUtils.damp(rig.rightArmPivot.rotation.z, targetRArmZ, lambda, dt);
    rig.leftLegPivot.rotation.x = THREE.MathUtils.damp(rig.leftLegPivot.rotation.x, targetLLegX, lambda, dt);
    rig.rightLegPivot.rotation.x = THREE.MathUtils.damp(rig.rightLegPivot.rotation.x, targetRLegX, lambda, dt);
  } else if (!playingNativeClip && rig.externalBones) {
    const b = rig.externalBones;
    if (b.spine) {
      b.spine.bone.rotation.y = THREE.MathUtils.damp(
        b.spine.bone.rotation.y,
        b.spine.restRot.y + targetBodyRotY * 0.7,
        lambda,
        dt,
      );
      b.spine.bone.rotation.x = THREE.MathUtils.damp(
        b.spine.bone.rotation.x,
        b.spine.restRot.x + targetBodyRotX * 0.45,
        lambda,
        dt,
      );
    }
    if (b.head) {
      b.head.bone.rotation.z = THREE.MathUtils.damp(
        b.head.bone.rotation.z,
        b.head.restRot.z + targetHeadRotZ,
        lambda,
        dt,
      );
    }
    if (b.leftUpLeg) {
      b.leftUpLeg.bone.rotation.x = THREE.MathUtils.damp(
        b.leftUpLeg.bone.rotation.x,
        b.leftUpLeg.restRot.x + targetLLegX * 0.85,
        lambda,
        dt,
      );
    }
    if (b.rightUpLeg) {
      b.rightUpLeg.bone.rotation.x = THREE.MathUtils.damp(
        b.rightUpLeg.bone.rotation.x,
        b.rightUpLeg.restRot.x + targetRLegX * 0.85,
        lambda,
        dt,
      );
    }
    if (b.leftLeg) {
      b.leftLeg.bone.rotation.x = THREE.MathUtils.damp(
        b.leftLeg.bone.rotation.x,
        b.leftLeg.restRot.x + targetLKneeX,
        lambda,
        dt,
      );
    }
    if (b.rightLeg) {
      b.rightLeg.bone.rotation.x = THREE.MathUtils.damp(
        b.rightLeg.bone.rotation.x,
        b.rightLeg.restRot.x + targetRKneeX,
        lambda,
        dt,
      );
    }
    if (b.leftArm) {
      b.leftArm.bone.rotation.x = THREE.MathUtils.damp(
        b.leftArm.bone.rotation.x,
        b.leftArm.restRot.x + targetLArmX * 0.75,
        lambda,
        dt,
      );
    }
    if (b.rightArm) {
      b.rightArm.bone.rotation.x = THREE.MathUtils.damp(
        b.rightArm.bone.rotation.x,
        b.rightArm.restRot.x + targetRArmX * 0.75,
        lambda,
        dt,
      );
    }
    if (b.leftForeArm) {
      const armBend = animState === 'run' ? -0.65 : animState === 'walk' ? -0.3 : 0;
      b.leftForeArm.bone.rotation.x = THREE.MathUtils.damp(
        b.leftForeArm.bone.rotation.x,
        b.leftForeArm.restRot.x + armBend,
        lambda,
        dt,
      );
    }
    if (b.rightForeArm) {
      const armBend = animState === 'run' ? -0.65 : animState === 'walk' ? -0.3 : 0;
      b.rightForeArm.bone.rotation.x = THREE.MathUtils.damp(
        b.rightForeArm.bone.rotation.x,
        b.rightForeArm.restRot.x + armBend,
        lambda,
        dt,
      );
    }
  }

  if (rig.leftWingPivot && rig.rightWingPivot) {
    const flapSpeed = animState === 'jump' || animState === 'run' ? 8.5 : 3.2;
    const flapAmp = animState === 'jump' ? 0.35 : animState === 'run' ? 0.22 : 0.14;
    const flap = Math.sin(time * flapSpeed) * flapAmp;
    rig.leftWingPivot.rotation.y = 0.18 + flap;
    rig.rightWingPivot.rotation.y = -0.18 - flap;
  }
  if (rig.haloMesh) {
    rig.haloMesh.position.y = 0.76 + Math.sin(time * 2.8) * 0.035;
    rig.haloMesh.rotation.z = time * 0.8;
  }

  const ringMat = rig.voiceRing.material as THREE.MeshBasicMaterial;
  const targetRingOpacity = isSpeaking ? 0.55 + Math.sin(time * 10) * 0.2 : 0;
  ringMat.opacity = THREE.MathUtils.damp(ringMat.opacity, targetRingOpacity, 10, dt);
}

// ============================================================================
// MULTI-PART COMPOSITE 3D VEHICLE BUILDER
// ============================================================================
export interface VehicleRig {
  root: THREE.Group;
  wheels: THREE.Object3D[];
}

export function buildVehicleMesh(vehicle: VehicleState): VehicleRig {
  const root = new THREE.Group();
  const wheels: THREE.Object3D[] = [];

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: vehicle.color,
    roughness: 0.24,
    metalness: 0.55,
    clearcoat: 0.9,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: '#0f172a',
    roughness: 0.55,
    metalness: 0.35,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#bae6fd',
    roughness: 0.1,
    metalness: 0.15,
    transparent: true,
    opacity: 0.62,
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.85 });
  const rimMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.2, metalness: 0.9 });
  const headMat = new THREE.MeshStandardMaterial({
    color: '#fef08a',
    emissive: '#fef08a',
    emissiveIntensity: 1.2,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: '#fb7185',
    emissive: '#ef4444',
    emissiveIntensity: 1.0,
  });

  // Ground contact shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 4.9),
    new THREE.MeshBasicMaterial({
      map: getContactShadowTexture(),
      transparent: true,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  root.add(shadow);

  const length = vehicle.type === 'van' || vehicle.type === 'pickup' ? 4.5 : 4.1;
  const chassisH = vehicle.type === 'pickup' ? 0.72 : 0.62;

  // Lower skirt / bumper chassis
  const underbody = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.28, length + 0.12), trimMat);
  underbody.position.y = 0.42;
  underbody.castShadow = true;
  root.add(underbody);

  // Main painted body
  const mainBody = new THREE.Mesh(new THREE.BoxGeometry(1.98, chassisH, length), bodyMat);
  mainBody.position.y = 0.74;
  mainBody.castShadow = true;
  mainBody.receiveShadow = true;
  root.add(mainBody);

  // Cabin / Roof depending on vehicle type
  if (vehicle.type === 'van') {
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.92, 3.6), bodyMat);
    cabin.position.set(0, 1.45, -0.2);
    cabin.castShadow = true;
    root.add(cabin);
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.65, 0.14), glassMat);
    windshield.position.set(0, 1.42, 1.62);
    windshield.rotation.x = -0.22;
    root.add(windshield);
  } else if (vehicle.type === 'pickup') {
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.78, 1.75), bodyMat);
    cab.position.set(0, 1.42, 0.55);
    cab.castShadow = true;
    root.add(cab);
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.6, 0.14), glassMat);
    windshield.position.set(0, 1.38, 1.45);
    windshield.rotation.x = -0.28;
    root.add(windshield);
    const bed = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.16, 1.85), trimMat);
    bed.position.set(0, 1.0, -1.25);
    root.add(bed);
  } else if (vehicle.type === 'roadster') {
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.48, 0.12), glassMat);
    windshield.position.set(0, 1.24, 0.85);
    windshield.rotation.x = -0.42;
    root.add(windshield);
    const rollbar = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.06, 8, 18, Math.PI), rimMat);
    rollbar.position.set(0, 1.05, -0.75);
    root.add(rollbar);
  } else {
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.64, 2.05), bodyMat);
    cabin.position.set(0, 1.32, -0.15);
    cabin.castShadow = true;
    root.add(cabin);
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.55, 0.14), glassMat);
    windshield.position.set(0, 1.28, 0.92);
    windshield.rotation.x = -0.45;
    root.add(windshield);
    if (vehicle.type === 'coupe') {
      const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.08, 0.34), trimMat);
      spoiler.position.set(0, 1.22, -1.9);
      root.add(spoiler);
    }
  }

  // Headlights (+Z front) & Taillights (-Z rear)
  const frontZ = length / 2 + 0.03;
  const rearZ = -length / 2 - 0.03;
  for (const side of [-0.68, 0.68]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.08), headMat);
    hl.position.set(side, 0.72, frontZ);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.16, 0.08), tailMat);
    tl.position.set(side, 0.76, rearZ);
    root.add(hl, tl);
  }

  // 4 Wheels
  const wheelCoords: Array<[number, number]> = [
    [-0.98, 1.32],
    [0.98, 1.32],
    [-0.98, -1.32],
    [0.98, -1.32],
  ];
  for (const [wx, wz] of wheelCoords) {
    const wheelPivot = new THREE.Group();
    wheelPivot.position.set(wx, 0.36, wz);
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.26, 16), tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.28, 10), rimMat);
    hub.rotation.z = Math.PI / 2;
    wheelPivot.add(tire, hub);
    root.add(wheelPivot);
    wheels.push(wheelPivot);
  }

  return { root, wheels };
}

// ============================================================================
// MULTI-PART COMPOSITE 3D TREASURE CHEST BUILDER
// ============================================================================
export interface ChestRig {
  root: THREE.Group;
  gem: THREE.Mesh;
  ring: THREE.Mesh;
}

export function buildChestMesh(tier: ChestTier, chestId: string): ChestRig {
  const root = new THREE.Group();
  const tierColor =
    tier === 'epic' ? '#ec4899' : tier === 'rare' ? '#f59e0b' : '#22d3ee';

  const woodMat = new THREE.MeshStandardMaterial({
    color: tier === 'epic' ? '#3b0764' : tier === 'rare' ? '#78350f' : '#475569',
    roughness: 0.52,
    metalness: 0.15,
  });
  const bandMat = new THREE.MeshStandardMaterial({
    color: tier === 'common' ? '#cbd5e1' : '#fbbf24',
    roughness: 0.22,
    metalness: 0.88,
  });
  const gemMat = new THREE.MeshStandardMaterial({
    color: tierColor,
    emissive: tierColor,
    emissiveIntensity: 1.4,
    roughness: 0.15,
    metalness: 0.3,
  });

  const base = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.56, 0.78), woodMat);
  base.position.y = 0.28;
  base.castShadow = true;
  base.userData.chestId = chestId;

  const lid = new THREE.Mesh(
    new THREE.CylinderGeometry(0.39, 0.39, 1.1, 12, 1, false, 0, Math.PI),
    woodMat,
  );
  lid.rotation.z = Math.PI / 2;
  lid.rotation.y = Math.PI / 2;
  lid.position.y = 0.56;
  lid.castShadow = true;
  lid.userData.chestId = chestId;

  const trimL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.64, 0.82), bandMat);
  trimL.position.set(-0.42, 0.34, 0);
  trimL.userData.chestId = chestId;
  const trimR = trimL.clone();
  trimR.position.x = 0.42;

  const lockPlate = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.26, 0.08), bandMat);
  lockPlate.position.set(0, 0.52, 0.41);
  lockPlate.userData.chestId = chestId;

  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), gemMat);
  gem.position.set(0, 1.25, 0);
  gem.userData.chestId = chestId;

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.75, 0.88, 28),
    new THREE.MeshBasicMaterial({
      color: tierColor,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.03;

  root.add(base, lid, trimL, trimR, lockPlate, gem, ring);
  return { root, gem, ring };
}

// ============================================================================
// BATTLE ROYALE LOOT CHEST, FLOOR LOOT & STORM CIRCLE BUILDERS
// ============================================================================
export function buildBrChestMesh(rarity: BrRarity, chestId: string): ChestRig {
  const tier: ChestTier =
    rarity === 'legendary' || rarity === 'epic' ? 'epic' : rarity === 'rare' ? 'rare' : 'common';
  const rig = buildChestMesh(tier, chestId);
  rig.root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      delete obj.userData.chestId;
      obj.userData.brChestId = chestId;
    }
  });
  return rig;
}

export interface BrLootRig {
  root: THREE.Group;
  itemMesh: THREE.Group;
  ring: THREE.Mesh;
}

export function buildBrLootMesh(drop: BrLootDrop): BrLootRig {
  const root = new THREE.Group();
  root.position.set(drop.x, drop.y, drop.z);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.5, 0.64, 24),
    new THREE.MeshBasicMaterial({
      color: drop.color,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.04;
  ring.userData.brLootId = drop.id;

  const itemMesh = new THREE.Group();
  itemMesh.position.y = 0.48;

  const glowMat = new THREE.MeshStandardMaterial({
    color: drop.color,
    emissive: drop.color,
    emissiveIntensity: 0.85,
    roughness: 0.25,
    metalness: 0.55,
  });

  if (drop.kind === 'weapon') {
    const metal = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.3,
      metalness: 0.85,
    });
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, 0.74), metal);
    frame.userData.brLootId = drop.id;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.44), glowMat);
    stripe.position.y = 0.03;
    stripe.userData.brLootId = drop.id;
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.36, 8), glowMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.02, 0.48);
    barrel.userData.brLootId = drop.id;
    itemMesh.add(frame, stripe, barrel);
  } else {
    const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.42, 12), glowMat);
    bottle.userData.brLootId = drop.id;
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.09, 0.1, 10),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.35 }),
    );
    cap.position.y = 0.25;
    cap.userData.brLootId = drop.id;
    itemMesh.add(bottle, cap);
  }

  root.add(ring, itemMesh);
  return { root, itemMesh, ring };
}

export interface StormCircleRig {
  root: THREE.Group;
  wall: THREE.Mesh;
  groundRing: THREE.Mesh;
}

export function buildStormCircleRig(): StormCircleRig {
  const root = new THREE.Group();

  const wallMat = new THREE.MeshBasicMaterial({
    color: '#9333ea',
    transparent: true,
    opacity: 0.26,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 56, 64, 1, true), wallMat);
  wall.position.y = 28;

  const groundRing = new THREE.Mesh(
    new THREE.RingGeometry(0.985, 1.0, 64),
    new THREE.MeshBasicMaterial({
      color: '#e879f9',
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  groundRing.rotation.x = -Math.PI / 2;
  groundRing.position.y = 0.08;

  root.add(wall, groundRing);
  root.visible = false;
  return { root, wall, groundRing };
}

