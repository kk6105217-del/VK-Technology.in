import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RotateCcw, Eye, Grid, Loader2, AlertTriangle, Maximize2 } from 'lucide-react';
import { api } from '../services/api';

interface StlViewer3DProps {
  arrayBuffer?: ArrayBuffer | null;
  stlFileId?: string | null;
  isAdmin?: boolean;
  fileName?: string;
  serverDimensions?: { xMm: number; yMm: number; zMm: number } | null;
  className?: string;
  heightClass?: string;
  onError?: (message: string) => void;
}

export const StlViewer3D: React.FC<StlViewer3DProps> = ({
  arrayBuffer,
  stlFileId,
  isAdmin = false,
  fileName,
  serverDimensions,
  className = '',
  heightClass = 'h-[360px] sm:h-[440px]',
  onError
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const meshRef = useRef<THREE.Mesh | null>(null);
  const initialCamPosRef = useRef<THREE.Vector3>(new THREE.Vector3(120, 95, 120));
  const initialTargetRef = useRef<THREE.Vector3>(new THREE.Vector3(0, 15, 0));

  const [wireframe, setWireframe] = useState(false);
  const [autoRotate, setAutoRotate] = useState(false);
  const [loading, setLoading] = useState(false);
  const [renderError, setRenderError] = useState<string>('');
  const [measuredDims, setMeasuredDims] = useState<{ xMm: number; yMm: number; zMm: number } | null>(null);
  const [loadedBuffer, setLoadedBuffer] = useState<ArrayBuffer | null>(null);

  // Sync buffer either from direct File drop or protected backend STL endpoint
  useEffect(() => {
    let cancelled = false;
    if (arrayBuffer) {
      setRenderError('');
      setLoadedBuffer(arrayBuffer);
      return;
    }
    if (!stlFileId) {
      setLoadedBuffer(null);
      return;
    }

    setLoading(true);
    setRenderError('');
    api.custom3dPrinting
      .fetchStlBuffer(stlFileId, isAdmin)
      .then((buf) => {
        if (!cancelled) {
          setLoadedBuffer(buf);
          setLoading(false);
        }
      })
      .catch((err: any) => {
        if (!cancelled) {
          const msg = err?.message || 'Unable to load STL 3D model for preview.';
          setRenderError(msg);
          setLoading(false);
          if (onError) onError(msg);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [arrayBuffer, stlFileId, isAdmin, onError]);

  const resetCamera = useCallback(() => {
    if (cameraRef.current && controlsRef.current) {
      cameraRef.current.position.copy(initialCamPosRef.current);
      controlsRef.current.target.copy(initialTargetRef.current);
      controlsRef.current.update();
    }
  }, []);

  useEffect(() => {
    if (controlsRef.current) {
      controlsRef.current.autoRotate = autoRotate;
    }
  }, [autoRotate]);

  useEffect(() => {
    if (meshRef.current && meshRef.current.material instanceof THREE.MeshStandardMaterial) {
      meshRef.current.material.wireframe = wireframe;
      meshRef.current.material.needsUpdate = true;
    }
  }, [wireframe]);

  // Mount Three.js WebGLRenderer, Lights, Grid, OrbitControls, and Parse Actual Uploaded STL
  useEffect(() => {
    const container = containerRef.current;
    if (!container || !loadedBuffer) return;

    setLoading(true);
    setRenderError('');

    let animationFrameId = 0;
    let renderer: THREE.WebGLRenderer | null = null;
    let geometry: THREE.BufferGeometry | null = null;
    let material: THREE.MeshStandardMaterial | null = null;
    let controls: OrbitControls | null = null;
    let resizeObserver: ResizeObserver | null = null;

    try {
      const width = Math.max(280, container.clientWidth);
      const height = Math.max(260, container.clientHeight);

      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#0f172a');

      const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 50000);
      cameraRef.current = camera;

      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      // Studio 3-point lighting for crisp CAD surface inspection
      const ambientLight = new THREE.AmbientLight(0xffffff, 0.65);
      scene.add(ambientLight);

      const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.35);
      keyLight.position.set(160, 260, 180);
      keyLight.castShadow = true;
      scene.add(keyLight);

      const fillLight = new THREE.DirectionalLight(0x93c5fd, 0.65);
      fillLight.position.set(-180, 120, -140);
      scene.add(fillLight);

      const rimLight = new THREE.DirectionalLight(0xfbbf24, 0.45);
      rimLight.position.set(0, -120, 140);
      scene.add(rimLight);

      // Normalize ASCII (uppercase/BOM/leading whitespace) & padded Binary STL buffers before Three.js STLLoader.parse
      const normalizeStlForThree = (rawBuf: ArrayBuffer): ArrayBuffer => {
        if (rawBuf.byteLength < 84) return rawBuf;
        const view = new DataView(rawBuf);
        const triCount = view.getUint32(80, true);
        const expectedBinaryBytes = 84 + triCount * 50;

        const headBytes = new Uint8Array(rawBuf, 0, Math.min(4096, rawBuf.byteLength));
        const headText = new TextDecoder('utf-8', { fatal: false }).decode(headBytes).replace(/^\uFEFF/, '');
        const trimmedHeadLower = headText.trimStart().toLowerCase();
        const looksAsciiStl = trimmedHeadLower.startsWith('solid') && /facet\s+normal/i.test(headText);

        if (looksAsciiStl && rawBuf.byteLength !== expectedBinaryBytes) {
          const fullText = new TextDecoder('utf-8', { fatal: false }).decode(rawBuf).replace(/^\uFEFF/, '').trimStart();
          return new TextEncoder().encode(fullText.toLowerCase()).buffer;
        }

        if (!looksAsciiStl && triCount >= 1 && triCount <= 5_000_000 && rawBuf.byteLength > expectedBinaryBytes && rawBuf.byteLength <= expectedBinaryBytes + 4096) {
          return rawBuf.slice(0, expectedBinaryBytes);
        }

        return rawBuf;
      };

      // Parse the real STL bytes
      const loader = new STLLoader();
      geometry = loader.parse(normalizeStlForThree(loadedBuffer));
      geometry.computeBoundingBox();
      geometry.computeVertexNormals();

      const rawBox = geometry.boundingBox;
      if (!rawBox || rawBox.isEmpty()) {
        throw new Error('STL file contains empty or invalid 3D geometry.');
      }

      const rawSize = new THREE.Vector3();
      rawBox.getSize(rawSize);
      const xMm = Math.round(rawSize.x * 100) / 100;
      const yMm = Math.round(rawSize.y * 100) / 100;
      const zMm = Math.round(rawSize.z * 100) / 100;
      setMeasuredDims({ xMm, yMm, zMm });

      // Center raw STL geometry around origin, rotate CAD Z-up -> Three.js Y-up, and sit base on grid
      geometry.center();
      material = new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        metalness: 0.12,
        roughness: 0.42,
        wireframe
      });

      const mesh = new THREE.Mesh(geometry, material);
      mesh.rotation.x = -Math.PI / 2;
      mesh.updateMatrixWorld(true);

      const placedBox = new THREE.Box3().setFromObject(mesh);
      mesh.position.y = -placedBox.min.y;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      meshRef.current = mesh;
      scene.add(mesh);

      // Adaptive build-plate grid sized to model footprint
      const maxDim = Math.max(rawSize.x, rawSize.y, rawSize.z, 20);
      const gridSize = Math.max(120, Math.ceil((maxDim * 2.2) / 20) * 20);
      const gridHelper = new THREE.GridHelper(gridSize, 24, 0x334155, 0x1e293b);
      scene.add(gridHelper);

      const axesHelper = new THREE.AxesHelper(maxDim * 0.45);
      scene.add(axesHelper);

      // Frame camera dynamically to fit the uploaded STL model completely
      const dist = maxDim * 1.95;
      const centerHeight = rawSize.z * 0.45;
      initialCamPosRef.current.set(dist * 0.78, dist * 0.62 + centerHeight, dist * 0.85);
      initialTargetRef.current.set(0, centerHeight, 0);

      camera.position.copy(initialCamPosRef.current);
      camera.far = Math.max(5000, dist * 40);
      camera.updateProjectionMatrix();

      controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
      controls.enablePan = true;
      controls.enableZoom = true;
      controls.minDistance = Math.max(5, maxDim * 0.25);
      controls.maxDistance = maxDim * 12;
      controls.autoRotate = autoRotate;
      controls.autoRotateSpeed = 1.6;
      controls.target.copy(initialTargetRef.current);
      controls.update();
      controlsRef.current = controls;

      resizeObserver = new ResizeObserver(() => {
        if (!container || !renderer || !camera) return;
        const w = Math.max(240, container.clientWidth);
        const h = Math.max(220, container.clientHeight);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      });
      resizeObserver.observe(container);

      setLoading(false);

      const animate = () => {
        animationFrameId = requestAnimationFrame(animate);
        controls?.update();
        renderer?.render(scene, camera);
      };
      animate();
    } catch (err: any) {
      const msg = err?.message || 'Unable to initialize 3D WebGL viewer for this STL file.';
      setRenderError(msg);
      setLoading(false);
      if (onError) onError(msg);
    }

    return () => {
      cancelAnimationFrame(animationFrameId);
      resizeObserver?.disconnect();
      controls?.dispose();
      geometry?.dispose();
      material?.dispose();
      renderer?.dispose();
      meshRef.current = null;
      controlsRef.current = null;
      cameraRef.current = null;
      if (container) {
        container.innerHTML = '';
      }
    };
  }, [loadedBuffer, onError]);

  const dims = serverDimensions || measuredDims;

  return (
    <div className={`relative rounded-xl overflow-hidden bg-slate-900 border border-slate-700 shadow-inner ${className}`}>
      {/* Interactive WebGL Mount */}
      <div ref={containerRef} className={`w-full ${heightClass} cursor-grab active:cursor-grabbing`} />

      {/* Top Overlay Toolbar */}
      <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="pointer-events-auto bg-slate-950/80 backdrop-blur px-3 py-1.5 rounded-lg border border-slate-700/80 text-white flex items-center space-x-2 text-xs">
          <Maximize2 size={13} className="text-amber-400" />
          <span className="font-semibold truncate max-w-[180px] sm:max-w-[260px]">
            {fileName || '3D Model Preview'}
          </span>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setWireframe((w) => !w)}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold flex items-center space-x-1 transition border ${
              wireframe
                ? 'bg-amber-400 text-gray-950 border-amber-300'
                : 'bg-slate-950/80 text-slate-200 border-slate-700 hover:bg-slate-800'
            }`}
            title="Toggle Mesh Wireframe"
          >
            <Grid size={12} />
            <span className="hidden sm:inline">Wireframe</span>
          </button>

          <button
            type="button"
            onClick={() => setAutoRotate((r) => !r)}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold flex items-center space-x-1 transition border ${
              autoRotate
                ? 'bg-amber-400 text-gray-950 border-amber-300'
                : 'bg-slate-950/80 text-slate-200 border-slate-700 hover:bg-slate-800'
            }`}
            title="Toggle Turntable Spin"
          >
            <Eye size={12} />
            <span className="hidden sm:inline">Spin</span>
          </button>

          <button
            type="button"
            onClick={resetCamera}
            className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-slate-950/80 text-slate-200 border border-slate-700 hover:bg-slate-800 flex items-center space-x-1 transition"
            title="Reset Camera View"
          >
            <RotateCcw size={12} />
            <span>Reset Camera</span>
          </button>
        </div>
      </div>

      {/* Bottom Dimensions & Controls Bar */}
      <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        {dims ? (
          <div className="pointer-events-auto bg-slate-950/85 backdrop-blur px-3 py-1.5 rounded-lg border border-slate-700/80 text-[11px] text-slate-200 flex items-center space-x-3">
            <span className="text-amber-400 font-bold">X: {dims.xMm.toFixed(1)} mm</span>
            <span className="text-emerald-400 font-bold">Y: {dims.yMm.toFixed(1)} mm</span>
            <span className="text-sky-400 font-bold">Z: {dims.zMm.toFixed(1)} mm</span>
          </div>
        ) : <div />}

        <div className="bg-slate-950/75 px-2.5 py-1 rounded text-[10px] text-slate-400 hidden sm:block">
          Drag to rotate • Scroll to zoom • Right-drag to pan
        </div>
      </div>

      {/* Loading Indicator */}
      {loading && (
        <div className="absolute inset-0 bg-slate-950/75 backdrop-blur-sm flex flex-col items-center justify-center text-white space-y-2 z-10">
          <Loader2 size={28} className="animate-spin text-amber-400" />
          <span className="text-xs font-semibold">Rendering 3D Mesh Geometry...</span>
        </div>
      )}

      {/* Error State */}
      {renderError && !loading && (
        <div className="absolute inset-0 bg-slate-950/90 flex flex-col items-center justify-center text-center p-6 space-y-2 z-10">
          <AlertTriangle size={32} className="text-red-400" />
          <p className="text-sm font-bold text-white">3D Model Preview Error</p>
          <p className="text-xs text-slate-300 max-w-sm">{renderError}</p>
        </div>
      )}
    </div>
  );
};
