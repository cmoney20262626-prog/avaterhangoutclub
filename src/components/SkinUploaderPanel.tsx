import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  Box,
  Image as ImageIcon,
  Link2,
  RotateCw,
  Sparkles,
  Upload,
} from 'lucide-react';
import type { AuthUser, SkinAssetType, SkinItem } from '../../shared/types';
import { EXTERNAL_3D_TYPES, loadNormalized3DModel } from '../engine/avatarBuilder';

interface SkinUploaderPanelProps {
  mode: 'player' | 'owner';
  authToken: string | null;
  onSuccess: (payload: { skin: SkinItem; user?: AuthUser }) => void;
  onRequireAuth?: () => void;
}

const ACCEPTED_MODEL_EXTS = new Set(['glb', 'gltf', 'obj', 'fbx', 'stl', 'ply']);
const ACCEPTED_TEX_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp']);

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

export function SkinUploaderPanel({
  mode,
  authToken,
  onSuccess,
  onRequireAuth,
}: SkinUploaderPanelProps) {
  const [sourceKind, setSourceKind] = useState<'file' | 'url'>('file');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [priceCbucks, setPriceCbucks] = useState(mode === 'owner' ? '250' : '0');
  const [previewColor, setPreviewColor] = useState('#06b6d4');
  const [rotationOffsetDeg, setRotationOffsetDeg] = useState<number>(0);

  // Player vs Owner options
  const [shareToShop, setShareToShop] = useState(mode === 'owner');
  const [ownerOnly, setOwnerOnly] = useState(false);
  const [autoEquip, setAutoEquip] = useState(true);

  // Local file state
  const [fileName, setFileName] = useState('');
  const [fileBase64, setFileBase64] = useState('');
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const [localAssetType, setLocalAssetType] = useState<SkinAssetType | null>(null);

  // Optional custom texture for OBJ/STL/PLY
  const [textureFileName, setTextureFileName] = useState('');
  const [textureFileBase64, setTextureFileBase64] = useState('');
  const [localTexturePreviewUrl, setLocalTexturePreviewUrl] = useState<string | null>(null);

  // Remote / Meshy URL state
  const [sourceUrl, setSourceUrl] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const previewMountRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => {
      if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
      if (localTexturePreviewUrl) URL.revokeObjectURL(localTexturePreviewUrl);
    };
  }, [localPreviewUrl, localTexturePreviewUrl]);

  // Live 3D Model Preview for uploaded local 3D files
  useEffect(() => {
    const mount = previewMountRef.current;
    if (!mount || !localPreviewUrl || !localAssetType || !EXTERNAL_3D_TYPES.has(localAssetType)) {
      return;
    }

    const width = Math.max(200, mount.clientWidth || 240);
    const height = Math.max(180, mount.clientHeight || 200);
    const isSoftwareGl = detectSoftwareGl();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 50);
    camera.position.set(0, 1.15, 3.0);
    camera.lookAt(0, 0.9, 0);

    const hemi = new THREE.HemisphereLight('#e0f2fe', '#0f172a', 0.9);
    const key = new THREE.DirectionalLight('#fff7ed', 2.0);
    key.position.set(2.5, 4, 3);
    scene.add(hemi, key);

    const turntable = new THREE.Group();
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(0.72, 0.78, 0.06, 28),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.4, metalness: 0.5 }),
    );
    pad.position.y = -0.03;
    turntable.add(pad);
    scene.add(turntable);

    let mixer: THREE.AnimationMixer | null = null;
    loadNormalized3DModel(
      {
        assetType: localAssetType,
        fileUrl: localPreviewUrl,
        textureUrl: localTexturePreviewUrl,
        previewColor,
        rotationOffsetDeg,
      },
      (model, animations) => {
        turntable.add(model);
        if (animations.length > 0) {
          mixer = new THREE.AnimationMixer(model);
          mixer.clipAction(animations[0]).play();
        }
      },
    );

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.08);
      turntable.rotation.y += dt * 0.75;
      mixer?.update(dt);
      renderer.render(scene, camera);
      if (isSoftwareGl) {
        frameId = window.setTimeout(tick, 90);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };
    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      envTex.dispose();
      renderer.dispose();
      mount.innerHTML = '';
    };
  }, [localPreviewUrl, localAssetType, localTexturePreviewUrl, previewColor, rotationOffsetDeg]);

  const handleModelFileSelect = (file: File | undefined) => {
    if (!file) return;
    setError(null);
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!ACCEPTED_MODEL_EXTS.has(ext) && !ACCEPTED_TEX_EXTS.has(ext)) {
      setError('Unsupported file. Pick .glb, .gltf, .obj, .fbx, .stl, .ply, .png, .jpg, or .webp.');
      return;
    }
    if (file.size > 32 * 1024 * 1024) {
      setError('File is larger than 32 MB limit.');
      return;
    }
    setFileName(file.name);
    if (!name.trim()) {
      const cleanTitle = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').slice(0, 36);
      setName(cleanTitle);
    }

    const mappedType: SkinAssetType = ACCEPTED_TEX_EXTS.has(ext)
      ? 'texture'
      : (ext as SkinAssetType);
    setLocalAssetType(mappedType);

    if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
    setLocalPreviewUrl(URL.createObjectURL(file));

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setFileBase64(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleTextureFileSelect = (file: File | undefined) => {
    if (!file) return;
    setError(null);
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!ACCEPTED_TEX_EXTS.has(ext)) {
      setError('Texture image must be .png, .jpg, .jpeg, or .webp');
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setError('Texture image must be under 12 MB.');
      return;
    }
    setTextureFileName(file.name);
    if (localTexturePreviewUrl) URL.revokeObjectURL(localTexturePreviewUrl);
    setLocalTexturePreviewUrl(URL.createObjectURL(file));

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setTextureFileBase64(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken) {
      onRequireAuth?.();
      return;
    }
    if (!name.trim() || name.trim().length < 2) {
      setError('Enter a skin name (at least 2 characters)');
      return;
    }
    if (sourceKind === 'file' && !fileBase64) {
      setError('Select a 3D model (.glb, .gltf, .obj, .fbx, .stl, .ply) or image texture');
      return;
    }
    if (sourceKind === 'url' && !sourceUrl.trim()) {
      setError('Paste a Meshy link or HTTPS 3D model URL');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const endpoint = mode === 'owner' ? '/api/owner/skins/upload' : '/api/skins/upload';
      const body =
        mode === 'owner'
          ? {
              name: name.trim(),
              description: description.trim(),
              priceCbucks: ownerOnly ? 0 : Math.max(0, Number(priceCbucks) || 0),
              ownerOnly,
              autoEquip,
              previewColor,
              rotationOffsetDeg,
              fileName: sourceKind === 'file' ? fileName : '',
              fileBase64: sourceKind === 'file' ? fileBase64 : '',
              sourceUrl: sourceKind === 'url' ? sourceUrl.trim() : '',
              textureFileName,
              textureFileBase64,
            }
          : {
              name: name.trim(),
              description: description.trim(),
              shareToShop,
              priceCbucks: shareToShop ? Math.max(0, Number(priceCbucks) || 0) : 0,
              previewColor,
              rotationOffsetDeg,
              autoEquip,
              fileName: sourceKind === 'file' ? fileName : '',
              fileBase64: sourceKind === 'file' ? fileBase64 : '',
              sourceUrl: sourceKind === 'url' ? sourceUrl.trim() : '',
              textureFileName,
              textureFileBase64,
            };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as {
        skin?: SkinItem;
        user?: AuthUser;
        error?: string;
      };
      if (!res.ok || !data.skin) {
        setError(data.error || 'Could not upload 3D skin');
        return;
      }

      setName('');
      setDescription('');
      setFileName('');
      setFileBase64('');
      setSourceUrl('');
      setTextureFileName('');
      setTextureFileBase64('');
      setRotationOffsetDeg(0);
      if (localPreviewUrl) {
        URL.revokeObjectURL(localPreviewUrl);
        setLocalPreviewUrl(null);
      }
      if (localTexturePreviewUrl) {
        URL.revokeObjectURL(localTexturePreviewUrl);
        setLocalTexturePreviewUrl(null);
      }
      setLocalAssetType(null);
      onSuccess({ skin: data.skin, user: data.user });
    } catch {
      setError('Upload failed — check file size (<32 MB) or network connection.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-white flex items-center gap-1.5">
            <Box className="w-4 h-4 text-cyan-400" />
            <span>Upload Any 3D Model or Meshy Skin</span>
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Supports Meshy AI exports and any 3D model (.glb, .gltf, .fbx, .obj, .stl, .ply) or
            texture (.png, .jpg, .webp) up to 32 MB.
          </p>
        </div>

        <div className="flex items-center gap-1 bg-slate-900 border border-white/10 rounded-lg p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setSourceKind('file')}
            className={`px-3 py-1.5 rounded-md font-medium flex items-center gap-1.5 ${
              sourceKind === 'file' ? 'bg-cyan-500 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Upload File</span>
          </button>
          <button
            type="button"
            onClick={() => setSourceKind('url')}
            className={`px-3 py-1.5 rounded-md font-medium flex items-center gap-1.5 ${
              sourceKind === 'url' ? 'bg-cyan-500 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>Meshy / URL</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg bg-rose-500/15 border border-rose-500/40 px-3 py-2 text-xs text-rose-200">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-3">
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-300">Skin Name</label>
            <input
              type="text"
              required
              maxLength={40}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Meshy Cyber Knight"
              className="w-full rounded-lg bg-slate-900 border border-white/10 px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-300">Description</label>
            <input
              type="text"
              maxLength={160}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Made in Meshy / custom 3D skin"
              className="w-full rounded-lg bg-slate-900 border border-white/10 px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
            />
          </div>

          {sourceKind === 'file' ? (
            <label
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                handleModelFileSelect(e.dataTransfer.files?.[0]);
              }}
              className="block rounded-xl border border-dashed border-cyan-400/40 hover:border-cyan-400 bg-slate-900/90 p-4 text-center cursor-pointer transition-colors"
            >
              <Upload className="w-5 h-5 text-cyan-400 mx-auto mb-1.5" />
              <span className="block text-xs font-semibold text-white truncate">
                {fileName || 'Drop or choose 3D model (.glb, .fbx, .obj, .gltf, .stl, .ply)'}
              </span>
              <span className="block text-[11px] text-slate-400 mt-0.5">
                Tip: In Meshy.ai, click Download → GLB (or FBX/OBJ) &amp; drop it here · Max 32 MB
              </span>
              <input
                type="file"
                accept=".glb,.gltf,.obj,.fbx,.stl,.ply,.png,.jpg,.jpeg,.webp"
                onChange={(e) => handleModelFileSelect(e.target.files?.[0])}
                className="hidden"
              />
            </label>
          ) : (
            <div className="space-y-1.5 rounded-xl bg-slate-900/90 border border-white/10 p-3.5">
              <label className="text-xs font-medium text-slate-200 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                <span>Meshy Share Link or Direct 3D Model HTTPS URL</span>
              </label>
              <input
                type="url"
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                placeholder="https://assets.meshy.ai/.../model.glb or meshy.ai/3d-models/..."
                className="w-full rounded-lg bg-slate-950 border border-white/10 px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
              />
              <p className="text-[11px] text-slate-400">
                Supports public Meshy model links, direct <code className="text-cyan-300">.glb</code> /{' '}
                <code className="text-cyan-300">.fbx</code> / <code className="text-cyan-300">.obj</code>{' '}
                CDN links, and hosted textures.
              </p>
            </div>
          )}

          {/* Optional Texture for untextured OBJ / STL / PLY */}
          <label className="flex items-center justify-between gap-2 rounded-lg bg-slate-900 border border-white/10 px-3 py-2 cursor-pointer hover:border-white/25">
            <span className="flex items-center gap-2 text-xs text-slate-300 truncate">
              <ImageIcon className="w-3.5 h-3.5 text-pink-400 shrink-0" />
              <span className="truncate">
                {textureFileName ? `Texture: ${textureFileName}` : 'Optional Skin Texture (.png / .jpg for OBJ/STL)'}
              </span>
            </span>
            <span className="px-2 py-0.5 rounded bg-slate-800 text-[11px] text-slate-200 shrink-0">
              Browse
            </span>
            <input
              type="file"
              accept=".png,.jpg,.jpeg,.webp"
              onChange={(e) => handleTextureFileSelect(e.target.files?.[0])}
              className="hidden"
            />
          </label>
        </div>

        {/* Right column: Live 3D Preview + Facing + Price/Sharing */}
        <div className="space-y-3">
          <div className="rounded-xl bg-slate-900 border border-white/10 overflow-hidden">
            <div className="px-3 py-1.5 border-b border-white/10 flex items-center justify-between text-[11px] text-slate-300">
              <span>Live 3D Preview</span>
              <div className="flex items-center gap-1">
                <RotateCw className="w-3 h-3 text-cyan-400" />
                {[0, 90, 180, -90].map((deg) => (
                  <button
                    key={deg}
                    type="button"
                    onClick={() => setRotationOffsetDeg(deg)}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono-tabular ${
                      rotationOffsetDeg === deg
                        ? 'bg-cyan-500 text-slate-950 font-bold'
                        : 'bg-slate-800 text-slate-300 hover:text-white'
                    }`}
                  >
                    {deg}°
                  </button>
                ))}
              </div>
            </div>
            <div className="h-[190px] w-full flex items-center justify-center bg-slate-950/70">
              {localPreviewUrl && localAssetType && EXTERNAL_3D_TYPES.has(localAssetType) ? (
                <div ref={previewMountRef} className="w-full h-full" />
              ) : localPreviewUrl && localAssetType === 'texture' ? (
                <img
                  src={localPreviewUrl}
                  alt="Texture preview"
                  className="max-h-[168px] rounded-lg object-contain border border-white/10"
                />
              ) : (
                <div className="text-center px-4">
                  <Box className="w-8 h-8 text-slate-600 mx-auto mb-1.5" />
                  <p className="text-xs text-slate-400">
                    {sourceKind === 'url'
                      ? 'Remote 3D / Meshy models auto-normalize to 1.85m height on import.'
                      : 'Select a 3D file to preview it spinning in 3D before uploading.'}
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-300">
                {mode === 'owner' ? 'CBucks Price' : 'Shop Price (CBucks)'}
              </label>
              <input
                type="number"
                min={0}
                max={1000000}
                disabled={mode === 'owner' ? ownerOnly : !shareToShop}
                value={priceCbucks}
                onChange={(e) => setPriceCbucks(e.target.value)}
                className="w-full rounded-lg bg-slate-900 border border-white/10 px-3 py-1.5 text-xs text-white font-mono-tabular disabled:opacity-40"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-300">Badge Accent</label>
              <input
                type="color"
                value={previewColor}
                onChange={(e) => setPreviewColor(e.target.value)}
                className="w-full h-8 rounded-lg bg-slate-900 border border-white/10 p-0.5 cursor-pointer"
              />
            </div>
          </div>

          {mode === 'owner' ? (
            <div className="space-y-1.5">
              <label className="flex items-center gap-2 text-xs text-amber-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={ownerOnly}
                  onChange={(e) => setOwnerOnly(e.target.checked)}
                  className="rounded border-white/20"
                />
                <span>Mark as Owner-Exclusive skin</span>
              </label>
              <label className="flex items-center gap-2 text-xs text-cyan-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoEquip}
                  onChange={(e) => setAutoEquip(e.target.checked)}
                  className="rounded border-white/20"
                />
                <span>Wear immediately after publishing</span>
              </label>
            </div>
          ) : (
            <div className="space-y-1.5">
              <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={shareToShop}
                  onChange={(e) => setShareToShop(e.target.checked)}
                  className="rounded border-white/20"
                />
                <span>Share in City Skin Shop (unchecked = Private to your Wardrobe)</span>
              </label>
              <label className="flex items-center gap-2 text-xs text-cyan-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoEquip}
                  onChange={(e) => setAutoEquip(e.target.checked)}
                  className="rounded border-white/20"
                />
                <span>Wear immediately after uploading</span>
              </label>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 font-bold text-xs transition-colors"
          >
            {submitting
              ? sourceKind === 'url'
                ? 'Importing 3D Model...'
                : 'Uploading 3D Skin...'
              : mode === 'owner'
                ? 'Publish Skin to City'
                : 'Upload & Wear 3D Skin'}
          </button>
        </div>
      </div>
    </form>
  );
}
