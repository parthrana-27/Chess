import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Chess, type PieceSymbol, type Square } from 'chess.js';
import { Camera, Layers, RotateCcw } from 'lucide-react';
import type { SideColor } from '../chess/types';
import { cn } from '../lib/utils';

export type Board3DFinish = 'walnut' | 'marble' | 'slate';
export type CameraPreset = 'classic' | 'low' | 'overhead' | 'side';

interface Chess3DSceneProps {
  fen: string;
  orientation?: SideColor;
  interactive?: boolean;
  finish?: Board3DFinish;
  lastMove?: { from: string; to: string } | null;
  onMove?: (move: { from: string; to: string; promotion?: string }) => boolean | void;
  className?: string;
  showControls?: boolean;
  darkBackdrop?: boolean;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = ['1', '2', '3', '4', '5', '6', '7', '8'] as const;

const SQUARE_SIZE = 1;
const BOARD_TOP_Y = 0;

interface FinishPalette {
  label: string;
  lightSquare: number;
  darkSquare: number;
  frame: number;
  whitePiece: number;
  blackPiece: number;
  brass: number;
}

const FINISH_PALETTES: Record<Board3DFinish, FinishPalette> = {
  walnut: {
    label: 'Walnut & Maple',
    lightSquare: 0xf1e3cc,
    darkSquare: 0x7b5134,
    frame: 0x3b2416,
    whitePiece: 0xf6efe2,
    blackPiece: 0x241d19,
    brass: 0xc29b57,
  },
  marble: {
    label: 'Carrara Marble',
    lightSquare: 0xf4f4f1,
    darkSquare: 0x5c6670,
    frame: 0x262b30,
    whitePiece: 0xfafaf8,
    blackPiece: 0x1e242b,
    brass: 0xb89c66,
  },
  slate: {
    label: 'Tournament Forest',
    lightSquare: 0xeeebd9,
    darkSquare: 0x356249,
    frame: 0x1d2922,
    whitePiece: 0xf7f3e8,
    blackPiece: 0x1b1e1d,
    brass: 0xc7a762,
  },
};

function squareToWorld(sq: string): { x: number; z: number } {
  const fileIdx = FILES.indexOf(sq[0] as (typeof FILES)[number]);
  const rankIdx = RANKS.indexOf(sq[1] as (typeof RANKS)[number]);
  return {
    x: (fileIdx - 3.5) * SQUARE_SIZE,
    z: (3.5 - rankIdx) * SQUARE_SIZE,
  };
}

function createProceduralWoodBumpTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y++) {
      const wave = Math.sin(y * 0.14) * 14 + Math.sin(y * 0.43) * 6;
      const shade = Math.max(0, Math.min(255, Math.round(128 + wave)));
      ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
      ctx.fillRect(0, y, 256, 1);
    }
    for (let i = 0; i < 60; i++) {
      const x = (i * 47) % 256;
      const w = 1 + (i % 3);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
      ctx.fillRect(x, 0, w, 256);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = anisotropy;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
    grad.addColorStop(0, 'rgba(15, 18, 22, 0.42)');
    grad.addColorStop(0.55, 'rgba(15, 18, 22, 0.18)');
    grad.addColorStop(1, 'rgba(15, 18, 22, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createLatheProfile(points: Array<[number, number]>, segments = 24): THREE.LatheGeometry {
  const vecs = points.map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(vecs, segments);
  geo.computeVertexNormals();
  return geo;
}

interface SharedPieceGeometries {
  feltBase: THREE.CylinderGeometry;
  brassCollar: THREE.TorusGeometry;
  pawnBody: THREE.LatheGeometry;
  pawnHead: THREE.SphereGeometry;
  rookBody: THREE.LatheGeometry;
  rookMerlon: THREE.BoxGeometry;
  knightPedestal: THREE.LatheGeometry;
  knightHead: THREE.ExtrudeGeometry;
  knightEar: THREE.ConeGeometry;
  bishopBody: THREE.LatheGeometry;
  bishopFinial: THREE.SphereGeometry;
  queenBody: THREE.LatheGeometry;
  queenOrb: THREE.SphereGeometry;
  queenSpike: THREE.ConeGeometry;
  kingBody: THREE.LatheGeometry;
  kingCrossV: THREE.BoxGeometry;
  kingCrossH: THREE.BoxGeometry;
  shadowDisc: THREE.CircleGeometry;
}

function buildSharedGeometries(): SharedPieceGeometries {
  const feltBase = new THREE.CylinderGeometry(0.32, 0.34, 0.04, 24);
  const brassCollar = new THREE.TorusGeometry(0.24, 0.022, 10, 24);
  brassCollar.rotateX(Math.PI / 2);

  const pawnBody = createLatheProfile([
    [0.0, 0.03],
    [0.30, 0.03],
    [0.29, 0.09],
    [0.22, 0.14],
    [0.16, 0.24],
    [0.12, 0.44],
    [0.18, 0.48],
    [0.12, 0.52],
    [0.0, 0.52],
  ]);
  const pawnHead = new THREE.SphereGeometry(0.16, 20, 16);

  const rookBody = createLatheProfile([
    [0.0, 0.03],
    [0.33, 0.03],
    [0.32, 0.11],
    [0.24, 0.18],
    [0.19, 0.46],
    [0.25, 0.56],
    [0.27, 0.72],
    [0.20, 0.72],
    [0.18, 0.65],
    [0.0, 0.65],
  ]);
  const rookMerlon = new THREE.BoxGeometry(0.11, 0.11, 0.09);

  const knightPedestal = createLatheProfile([
    [0.0, 0.03],
    [0.33, 0.03],
    [0.31, 0.11],
    [0.23, 0.18],
    [0.21, 0.28],
    [0.0, 0.28],
  ]);

  const horseShape = new THREE.Shape();
  horseShape.moveTo(-0.14, 0.0);
  horseShape.quadraticCurveTo(-0.20, 0.24, -0.11, 0.48);
  horseShape.quadraticCurveTo(-0.04, 0.64, 0.06, 0.66);
  horseShape.lineTo(0.23, 0.50);
  horseShape.quadraticCurveTo(0.27, 0.42, 0.18, 0.36);
  horseShape.lineTo(0.06, 0.38);
  horseShape.quadraticCurveTo(0.12, 0.22, 0.15, 0.0);
  horseShape.closePath();

  const knightHead = new THREE.ExtrudeGeometry(horseShape, {
    depth: 0.16,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.03,
    bevelSegments: 3,
    curveSegments: 12,
  });
  knightHead.translate(0, 0, -0.08);
  knightHead.computeVertexNormals();
  const knightEar = new THREE.ConeGeometry(0.042, 0.12, 10);

  const bishopBody = createLatheProfile([
    [0.0, 0.03],
    [0.32, 0.03],
    [0.31, 0.10],
    [0.23, 0.18],
    [0.15, 0.48],
    [0.21, 0.56],
    [0.19, 0.72],
    [0.10, 0.88],
    [0.0, 0.92],
  ]);
  const bishopFinial = new THREE.SphereGeometry(0.065, 16, 14);

  const queenBody = createLatheProfile([
    [0.0, 0.03],
    [0.35, 0.03],
    [0.34, 0.11],
    [0.25, 0.20],
    [0.16, 0.56],
    [0.23, 0.66],
    [0.18, 0.74],
    [0.25, 0.94],
    [0.18, 0.98],
    [0.0, 0.96],
  ]);
  const queenOrb = new THREE.SphereGeometry(0.075, 16, 14);
  const queenSpike = new THREE.ConeGeometry(0.036, 0.12, 8);

  const kingBody = createLatheProfile([
    [0.0, 0.03],
    [0.36, 0.03],
    [0.35, 0.12],
    [0.26, 0.22],
    [0.17, 0.62],
    [0.25, 0.72],
    [0.20, 0.80],
    [0.26, 1.02],
    [0.18, 1.07],
    [0.0, 1.07],
  ]);
  const kingCrossV = new THREE.BoxGeometry(0.065, 0.24, 0.065);
  const kingCrossH = new THREE.BoxGeometry(0.18, 0.062, 0.065);

  const shadowDisc = new THREE.CircleGeometry(0.42, 20);
  shadowDisc.rotateX(-Math.PI / 2);

  return {
    feltBase,
    brassCollar,
    pawnBody,
    pawnHead,
    rookBody,
    rookMerlon,
    knightPedestal,
    knightHead,
    knightEar,
    bishopBody,
    bishopFinial,
    queenBody,
    queenOrb,
    queenSpike,
    kingBody,
    kingCrossV,
    kingCrossH,
    shadowDisc,
  };
}

function createCompositePiece(
  type: PieceSymbol,
  color: 'w' | 'b',
  geos: SharedPieceGeometries,
  materials: {
    body: THREE.MeshPhysicalMaterial;
    felt: THREE.MeshStandardMaterial;
    brass: THREE.MeshStandardMaterial;
    shadow: THREE.MeshBasicMaterial;
  },
  castShadow: boolean
): THREE.Group {
  const group = new THREE.Group();
  group.userData = { pieceType: type, pieceColor: color };

  // Contact shadow disc grounded just above board top
  const shadow = new THREE.Mesh(geos.shadowDisc, materials.shadow);
  shadow.position.y = 0.012;
  group.add(shadow);

  // Matte green baize felt base pad
  const felt = new THREE.Mesh(geos.feltBase, materials.felt);
  felt.position.y = 0.02;
  felt.castShadow = castShadow;
  felt.receiveShadow = true;
  group.add(felt);

  // Subtle brass collar ring on royal/major pieces (accent detail with high metalness contrast)
  if (type !== 'p') {
    const collar = new THREE.Mesh(geos.brassCollar, materials.brass);
    collar.position.y = type === 'k' ? 0.72 : type === 'q' ? 0.66 : 0.14;
    collar.scale.setScalar(type === 'k' || type === 'q' ? 0.88 : 1.05);
    group.add(collar);
  }

  const addPart = (mesh: THREE.Mesh) => {
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    group.add(mesh);
  };

  if (type === 'p') {
    addPart(new THREE.Mesh(geos.pawnBody, materials.body));
    const head = new THREE.Mesh(geos.pawnHead, materials.body);
    head.position.y = 0.64;
    addPart(head);
    const ring = new THREE.Mesh(geos.brassCollar, materials.brass);
    ring.position.y = 0.49;
    ring.scale.setScalar(0.68);
    group.add(ring);
  } else if (type === 'r') {
    addPart(new THREE.Mesh(geos.rookBody, materials.body));
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2;
      const merlon = new THREE.Mesh(geos.rookMerlon, materials.body);
      merlon.position.set(Math.cos(angle) * 0.22, 0.77, Math.sin(angle) * 0.22);
      merlon.rotation.y = -angle;
      addPart(merlon);
    }
  } else if (type === 'n') {
    addPart(new THREE.Mesh(geos.knightPedestal, materials.body));
    const head = new THREE.Mesh(geos.knightHead, materials.body);
    head.position.y = 0.26;
    head.rotation.y = color === 'w' ? Math.PI / 2 : -Math.PI / 2;
    addPart(head);

    const earL = new THREE.Mesh(geos.knightEar, materials.body);
    earL.position.set(-0.045, 0.94, color === 'w' ? -0.02 : 0.02);
    addPart(earL);
    const earR = new THREE.Mesh(geos.knightEar, materials.body);
    earR.position.set(0.045, 0.94, color === 'w' ? -0.02 : 0.02);
    addPart(earR);
  } else if (type === 'b') {
    addPart(new THREE.Mesh(geos.bishopBody, materials.body));
    const finial = new THREE.Mesh(geos.bishopFinial, materials.brass);
    finial.position.y = 0.95;
    addPart(finial);
    const miterBand = new THREE.Mesh(geos.brassCollar, materials.brass);
    miterBand.position.y = 0.56;
    miterBand.scale.setScalar(0.84);
    group.add(miterBand);
  } else if (type === 'q') {
    addPart(new THREE.Mesh(geos.queenBody, materials.body));
    const orb = new THREE.Mesh(geos.queenOrb, materials.brass);
    orb.position.y = 1.03;
    addPart(orb);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const spike = new THREE.Mesh(geos.queenSpike, materials.body);
      spike.position.set(Math.cos(a) * 0.20, 0.98, Math.sin(a) * 0.20);
      addPart(spike);
    }
  } else if (type === 'k') {
    addPart(new THREE.Mesh(geos.kingBody, materials.body));
    const crossV = new THREE.Mesh(geos.kingCrossV, materials.brass);
    crossV.position.y = 1.18;
    addPart(crossV);
    const crossH = new THREE.Mesh(geos.kingCrossH, materials.brass);
    crossH.position.y = 1.22;
    addPart(crossH);
  }

  return group;
}

interface PieceAnim {
  group: THREE.Group;
  startX: number;
  startZ: number;
  endX: number;
  endZ: number;
  elapsed: number;
  duration: number;
  arcHeight: number;
}

// Reusable scratch vectors (zero GC in animation loop)
const _camTargetPos = new THREE.Vector3();
const _mouseNdc = new THREE.Vector2();

function getPresetCameraPosition(
  preset: CameraPreset,
  orientation: SideColor,
  aspect = 1.35
): [number, number, number] {
  const sign = orientation === 'white' ? 1 : -1;
  // Pull back smoothly in narrower/square containers so all 4 corners of the plinth fit cleanly
  const scale = aspect < 1.35 ? Math.min(1.52, 1.38 / Math.max(0.85, aspect)) : 1.06;
  let base: [number, number, number];
  switch (preset) {
    case 'low':
      base = [sign * 2.2, 4.7, sign * 9.5];
      break;
    case 'overhead':
      base = [0, 11.8, sign * 2.3];
      break;
    case 'side':
      base = [sign * 8.6, 5.9, sign * 4.3];
      break;
    case 'classic':
    default:
      base = [sign * 3.7, 7.9, sign * 8.7];
      break;
  }
  return [base[0] * scale, base[1] * scale, base[2] * scale];
}

export const Chess3DScene: React.FC<Chess3DSceneProps> = ({
  fen,
  orientation = 'white',
  interactive = true,
  finish: initialFinish = 'walnut',
  lastMove = null,
  onMove,
  className,
  showControls = true,
  darkBackdrop = false,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [finish, setFinish] = useState<Board3DFinish>(initialFinish);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('classic');
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [hoveredSquare, setHoveredSquare] = useState<Square | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  // Store reactive props/callbacks in refs so the WebGL canvas mounts ONCE and never resets
  const propsRef = useRef({
    fen,
    orientation,
    interactive,
    finish,
    lastMove,
    onMove,
    darkBackdrop,
  });
  propsRef.current = { fen, orientation, interactive, finish, lastMove, onMove, darkBackdrop };

  const selectedSquareRef = useRef<Square | null>(null);
  selectedSquareRef.current = selectedSquare;

  const sceneApiRef = useRef<{
    syncPosition: (nextFen: string, moveHint?: { from: string; to: string } | null) => void;
    applyFinish: (f: Board3DFinish) => void;
    applyBackdrop: (dark: boolean) => void;
    setCameraGoal: (preset: CameraPreset, side: SideColor) => void;
    updateHighlights: (sel: Square | null, hover: Square | null, last: { from: string; to: string } | null) => void;
  } | null>(null);

  // Mount Three.js engine ONCE
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // Detect software WebGL (SwiftShader, llvmpipe, etc.) from GPU renderer string
    const isSoftwareGl = (() => {
      try {
        const probeCanvas = document.createElement('canvas');
        const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param) || '');
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const initW = Math.max(container.clientWidth, 320);
    const initH = Math.max(container.clientHeight, 320);
    renderer.setSize(initW, initH);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.setAttribute('aria-label', 'Interactive 3D Chessboard');
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const scene = new THREE.Scene();
    const bgHex = propsRef.current.darkBackdrop ? 0x0c111b : 0xf6f6f3;
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.Fog(bgHex, 20, 44);

    // Mandatory studio environment reflections via RoomEnvironment
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(34, initW / initH, 0.1, 100);
    const [cx, cy, cz] = getPresetCameraPosition('classic', propsRef.current.orientation, initW / initH);
    camera.position.set(cx, cy, cz);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.enablePan = false;
    controls.minDistance = 7.0;
    controls.maxDistance = 21.0;
    controls.minPolarAngle = 0.22;
    controls.maxPolarAngle = Math.PI / 2 - 0.14;
    controls.target.set(0, 0.25, 0);
    controls.update();

    // 3-Point Warm/Cool Studio Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0xf3f7ff, 0xded5c5, 0.92);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff4e2, 1.55);
    keyLight.position.set(7.5, 13.5, 6.5);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 32;
    keyLight.shadow.camera.left = -7;
    keyLight.shadow.camera.right = 7;
    keyLight.shadow.camera.top = 7;
    keyLight.shadow.camera.bottom = -7;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xe4eeff, 0.65);
    rimLight.position.set(-8, 8, -7);
    scene.add(rimLight);

    // Procedural wood micro-grain bump texture
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const woodBump = createProceduralWoodBumpTexture(maxAniso);
    const shadowTex = createContactShadowTexture();

    // Materials
    const palette = FINISH_PALETTES[propsRef.current.finish];
    const lightSqMat = new THREE.MeshStandardMaterial({
      color: palette.lightSquare,
      roughness: 0.44,
      metalness: 0.04,
      bumpMap: woodBump,
      bumpScale: 0.012,
    });
    const darkSqMat = new THREE.MeshStandardMaterial({
      color: palette.darkSquare,
      roughness: 0.48,
      metalness: 0.06,
      bumpMap: woodBump,
      bumpScale: 0.016,
    });
    const frameMat = new THREE.MeshStandardMaterial({
      color: palette.frame,
      roughness: 0.36,
      metalness: 0.08,
      bumpMap: woodBump,
      bumpScale: 0.014,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: palette.brass,
      roughness: 0.22,
      metalness: 0.88,
    });
    const whitePieceMat = new THREE.MeshPhysicalMaterial({
      color: palette.whitePiece,
      roughness: 0.22,
      metalness: 0.03,
      clearcoat: 0.55,
      clearcoatRoughness: 0.18,
    });
    const blackPieceMat = new THREE.MeshPhysicalMaterial({
      color: palette.blackPiece,
      roughness: 0.24,
      metalness: 0.08,
      clearcoat: 0.65,
      clearcoatRoughness: 0.15,
    });
    const feltMat = new THREE.MeshStandardMaterial({
      color: 0x1c563a,
      roughness: 0.88,
      metalness: 0.0,
    });
    const pieceShadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });

    // Studio table surface & soft board contact shadow
    const tableMat = new THREE.MeshStandardMaterial({
      color: propsRef.current.darkBackdrop ? 0x0c111b : 0xf4f4f0,
      roughness: 0.92,
      metalness: 0.0,
    });
    const tablePlane = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), tableMat);
    tablePlane.rotation.x = -Math.PI / 2;
    tablePlane.position.y = -0.36;
    tablePlane.receiveShadow = true;
    scene.add(tablePlane);

    const boardShadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const boardShadow = new THREE.Mesh(new THREE.PlaneGeometry(11.4, 11.4), boardShadowMat);
    boardShadow.rotation.x = -Math.PI / 2;
    boardShadow.position.y = -0.34;
    scene.add(boardShadow);

    // Handcrafted Board Group
    const boardGroup = new THREE.Group();
    scene.add(boardGroup);

    // Solid bevelled wooden plinth & brass inlay border
    const plinthGeo = new THREE.BoxGeometry(9.0, 0.34, 9.0);
    const plinth = new THREE.Mesh(plinthGeo, frameMat);
    plinth.position.y = -0.19;
    plinth.castShadow = !isSoftwareGl;
    plinth.receiveShadow = true;
    boardGroup.add(plinth);

    const inlayGeo = new THREE.BoxGeometry(8.22, 0.03, 8.22);
    const inlay = new THREE.Mesh(inlayGeo, brassMat);
    inlay.position.y = -0.018;
    inlay.receiveShadow = true;
    boardGroup.add(inlay);

    // 64 Squares via InstancedMesh (2 draw calls total!) + invisible raycast hit tiles
    const sqGeo = new THREE.BoxGeometry(SQUARE_SIZE, 0.04, SQUARE_SIZE);
    const lightInst = new THREE.InstancedMesh(sqGeo, lightSqMat, 32);
    const darkInst = new THREE.InstancedMesh(sqGeo, darkSqMat, 32);
    lightInst.receiveShadow = true;
    darkInst.receiveShadow = true;

    const hitGeo = new THREE.PlaneGeometry(SQUARE_SIZE, SQUARE_SIZE);
    hitGeo.rotateX(-Math.PI / 2);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const squareHitMeshes: THREE.Mesh[] = [];

    const dummy = new THREE.Object3D();
    let lIdx = 0;
    let dIdx = 0;

    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const sq = `${FILES[f]}${RANKS[r]}` as Square;
        const { x, z } = squareToWorld(sq);
        const isLight = (f + r) % 2 === 1;
        dummy.position.set(x, -0.02, z);
        dummy.updateMatrix();
        if (isLight) {
          lightInst.setMatrixAt(lIdx++, dummy.matrix);
        } else {
          darkInst.setMatrixAt(dIdx++, dummy.matrix);
        }

        const hitTile = new THREE.Mesh(hitGeo, hitMat);
        hitTile.position.set(x, 0.005, z);
        hitTile.userData = { square: sq };
        boardGroup.add(hitTile);
        squareHitMeshes.push(hitTile);
      }
    }
    lightInst.instanceMatrix.needsUpdate = true;
    darkInst.instanceMatrix.needsUpdate = true;
    lightInst.computeBoundingSphere();
    darkInst.computeBoundingSphere();
    boardGroup.add(lightInst);
    boardGroup.add(darkInst);

    // Highlight overlays (Last Move, Selected, Hover, Legal Targets)
    const highlightGroup = new THREE.Group();
    scene.add(highlightGroup);

    const tileHighlightGeo = new THREE.PlaneGeometry(0.94, 0.94);
    tileHighlightGeo.rotateX(-Math.PI / 2);
    const ringGeo = new THREE.RingGeometry(0.24, 0.34, 24);
    ringGeo.rotateX(-Math.PI / 2);
    const dotGeo = new THREE.CircleGeometry(0.14, 20);
    dotGeo.rotateX(-Math.PI / 2);

    const lastMoveMat = new THREE.MeshBasicMaterial({
      color: 0x15803d,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const selectedMat = new THREE.MeshBasicMaterial({
      color: 0xb45309,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const hoverMat = new THREE.MeshBasicMaterial({
      color: 0x0f766e,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const legalDotMat = new THREE.MeshBasicMaterial({
      color: 0x166534,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const legalCaptureMat = new THREE.MeshBasicMaterial({
      color: 0xb91c1c,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });

    // Shared Piece Geometries & Active Piece Map
    const sharedGeos = buildSharedGeometries();
    const piecesGroup = new THREE.Group();
    scene.add(piecesGroup);

    const pieceMap = new Map<string, { group: THREE.Group; type: PieceSymbol; color: 'w' | 'b' }>();
    const activeAnims: PieceAnim[] = [];

    // Camera transition state
    let cameraTransitionActive = false;
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let lastTimestamp = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 80);
      }
    }

    function stepFrame() {
      const now = performance.now();
      const dt = Math.min((now - lastTimestamp) / 1000, 0.05);
      lastTimestamp = now;

      let needsMoreFrames = false;

      // Advance piece gliding/jumping arcs
      for (let i = activeAnims.length - 1; i >= 0; i--) {
        const anim = activeAnims[i];
        anim.elapsed += Math.max(dt, 0.016);
        const rawT = Math.min(1, anim.elapsed / anim.duration);
        // Smooth ease-out cubic
        const easeT = 1 - Math.pow(1 - rawT, 3);
        const x = THREE.MathUtils.lerp(anim.startX, anim.endX, easeT);
        const z = THREE.MathUtils.lerp(anim.startZ, anim.endZ, easeT);
        const y = BOARD_TOP_Y + Math.sin(rawT * Math.PI) * anim.arcHeight;
        anim.group.position.set(x, y, z);

        if (rawT >= 1) {
          anim.group.position.set(anim.endX, BOARD_TOP_Y, anim.endZ);
          activeAnims.splice(i, 1);
        } else {
          needsMoreFrames = true;
        }
      }

      // Smoothly hover-lift currently selected piece slightly
      pieceMap.forEach((entry, sq) => {
        const isAnimating = activeAnims.some((a) => a.group === entry.group);
        if (isAnimating) return;
        const targetY = selectedSquareRef.current === sq ? 0.24 : BOARD_TOP_Y;
        const nextY = THREE.MathUtils.damp(entry.group.position.y, targetY, 12, Math.max(dt, 0.016));
        if (Math.abs(nextY - targetY) > 0.004) {
          entry.group.position.y = nextY;
          needsMoreFrames = true;
        } else {
          entry.group.position.y = targetY;
        }
      });

      // Smooth scripted camera preset interpolation
      if (cameraTransitionActive) {
        const dampLambda = 6.5;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _camTargetPos.x, dampLambda, Math.max(dt, 0.016));
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _camTargetPos.y, dampLambda, Math.max(dt, 0.016));
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _camTargetPos.z, dampLambda, Math.max(dt, 0.016));
        if (camera.position.distanceTo(_camTargetPos) < 0.04) {
          camera.position.copy(_camTargetPos);
          cameraTransitionActive = false;
        } else {
          needsMoreFrames = true;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      const done = () => {
        renderBusy = false;
        if (renderDirty || needsMoreFrames) {
          renderDirty = false;
          requestRender();
        }
      };

      if (isSoftwareGl) {
        afterDraw(done);
      } else {
        done();
      }
    }

    function requestRender() {
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      lastTimestamp = performance.now();
      frameId = requestAnimationFrame(stepFrame);
    }

    controls.addEventListener('start', () => {
      cameraTransitionActive = false;
    });
    controls.addEventListener('change', () => {
      requestRender();
    });

    // Sync FEN -> 3D Pieces with parabolic jump animation on moved piece
    const syncPosition = (nextFen: string, moveHint?: { from: string; to: string } | null) => {
      let chess: Chess;
      try {
        chess = new Chess(nextFen);
      } catch {
        chess = new Chess();
      }

      // Compute desired board state
      const desired = new Map<string, { type: PieceSymbol; color: 'w' | 'b' }>();
      const board = chess.board();
      for (let r = 0; r < 8; r++) {
        for (let f = 0; f < 8; f++) {
          const p = board[r][f];
          if (p) {
            const sq = `${FILES[f]}${8 - r}`;
            desired.set(sq, { type: p.type, color: p.color });
          }
        }
      }

      // If we have a moveHint and the piece moved from -> to, animate the existing 3D mesh smoothly!
      if (moveHint && pieceMap.has(moveHint.from) && desired.has(moveHint.to)) {
        const movingEntry = pieceMap.get(moveHint.from)!;
        const destPiece = desired.get(moveHint.to)!;

        if (movingEntry.color === destPiece.color && movingEntry.type === destPiece.type) {
          // Remove any captured piece at destination
          if (pieceMap.has(moveHint.to)) {
            const captured = pieceMap.get(moveHint.to)!;
            piecesGroup.remove(captured.group);
            pieceMap.delete(moveHint.to);
          }

          pieceMap.delete(moveHint.from);
          pieceMap.set(moveHint.to, movingEntry);

          const startPos = squareToWorld(moveHint.from);
          const endPos = squareToWorld(moveHint.to);
          const dist = Math.hypot(endPos.x - startPos.x, endPos.z - startPos.z);

          // Cancel any existing animation for this mesh
          const existingIdx = activeAnims.findIndex((a) => a.group === movingEntry.group);
          if (existingIdx !== -1) activeAnims.splice(existingIdx, 1);

          activeAnims.push({
            group: movingEntry.group,
            startX: movingEntry.group.position.x,
            startZ: movingEntry.group.position.z,
            endX: endPos.x,
            endZ: endPos.z,
            elapsed: 0,
            duration: Math.min(0.55, 0.28 + dist * 0.055),
            arcHeight: movingEntry.type === 'n' ? 0.95 : 0.34,
          });
        }
      }

      // Reconcile any remaining differences (resets, castling rook, en passant, promotions)
      pieceMap.forEach((entry, sq) => {
        const want = desired.get(sq);
        if (!want || want.type !== entry.type || want.color !== entry.color) {
          piecesGroup.remove(entry.group);
          pieceMap.delete(sq);
        }
      });

      desired.forEach((want, sq) => {
        if (!pieceMap.has(sq)) {
          const group = createCompositePiece(
            want.type,
            want.color,
            sharedGeos,
            {
              body: want.color === 'w' ? whitePieceMat : blackPieceMat,
              felt: feltMat,
              brass: brassMat,
              shadow: pieceShadowMat,
            },
            !isSoftwareGl
          );
          const { x, z } = squareToWorld(sq);
          group.position.set(x, BOARD_TOP_Y, z);
          piecesGroup.add(group);
          pieceMap.set(sq, { group, type: want.type, color: want.color });
        }
      });

      requestRender();
    };

    const updateHighlights = (
      sel: Square | null,
      hover: Square | null,
      last: { from: string; to: string } | null
    ) => {
      while (highlightGroup.children.length > 0) {
        highlightGroup.remove(highlightGroup.children[0]);
      }

      const addTile = (sq: string, mat: THREE.Material, y = 0.016) => {
        const { x, z } = squareToWorld(sq);
        const mesh = new THREE.Mesh(tileHighlightGeo, mat);
        mesh.position.set(x, y, z);
        highlightGroup.add(mesh);
      };

      if (last) {
        addTile(last.from, lastMoveMat, 0.014);
        addTile(last.to, lastMoveMat, 0.014);
      }
      if (hover && propsRef.current.interactive) {
        addTile(hover, hoverMat, 0.018);
      }
      if (sel && propsRef.current.interactive) {
        addTile(sel, selectedMat, 0.02);
        try {
          const c = new Chess(propsRef.current.fen);
          const moves = c.moves({ square: sel, verbose: true });
          for (const m of moves) {
            const { x, z } = squareToWorld(m.to);
            const marker = new THREE.Mesh(
              m.captured ? ringGeo : dotGeo,
              m.captured ? legalCaptureMat : legalDotMat
            );
            marker.position.set(x, 0.025, z);
            highlightGroup.add(marker);
          }
        } catch {
          // ignore
        }
      }
      requestRender();
    };

    const applyFinish = (nextFinish: Board3DFinish) => {
      const p = FINISH_PALETTES[nextFinish];
      lightSqMat.color.setHex(p.lightSquare);
      darkSqMat.color.setHex(p.darkSquare);
      frameMat.color.setHex(p.frame);
      whitePieceMat.color.setHex(p.whitePiece);
      blackPieceMat.color.setHex(p.blackPiece);
      brassMat.color.setHex(p.brass);
      requestRender();
    };

    const applyBackdrop = (dark: boolean) => {
      const hex = dark ? 0x0c111b : 0xf6f6f3;
      scene.background = new THREE.Color(hex);
      scene.fog = new THREE.Fog(hex, 20, 44);
      tableMat.color.setHex(dark ? 0x0c111b : 0xf4f4f0);
      requestRender();
    };

    const setCameraGoal = (preset: CameraPreset, side: SideColor) => {
      const [tx, ty, tz] = getPresetCameraPosition(preset, side, camera.aspect || 1.35);
      _camTargetPos.set(tx, ty, tz);
      if (isSoftwareGl) {
        camera.position.copy(_camTargetPos);
        controls.update();
        cameraTransitionActive = false;
      } else {
        cameraTransitionActive = true;
      }
      requestRender();
    };

    sceneApiRef.current = {
      syncPosition,
      applyFinish,
      applyBackdrop,
      setCameraGoal,
      updateHighlights,
    };

    // Raycasting for Click-to-Move & Hover on 3D Squares
    const raycaster = new THREE.Raycaster();
    let pointerDownPos = { x: 0, y: 0 };
    let lastHoverTime = 0;

    const pickSquare = (clientX: number, clientY: number): Square | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return null;
      _mouseNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _mouseNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(_mouseNdc, camera);
      const hits = raycaster.intersectObjects(squareHitMeshes, false);
      if (hits.length > 0) {
        return (hits[0].object.userData.square as Square) ?? null;
      }
      return null;
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!propsRef.current.interactive) return;
      const now = performance.now();
      if (now - lastHoverTime < 60) return;
      lastHoverTime = now;
      const sq = pickSquare(e.clientX, e.clientY);
      setHoveredSquare((prev) => (prev === sq ? prev : sq));
      renderer.domElement.style.cursor = sq ? 'pointer' : 'grab';
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!propsRef.current.interactive) return;
      const movedDist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (movedDist > 7) return; // User orbited camera rather than clicking

      const sq = pickSquare(e.clientX, e.clientY);
      if (!sq) {
        setSelectedSquare(null);
        return;
      }

      const c = new Chess(propsRef.current.fen);
      const currentSel = selectedSquareRef.current;

      if (currentSel) {
        if (currentSel === sq) {
          setSelectedSquare(null);
          return;
        }
        const legal = c.moves({ square: currentSel, verbose: true }).find((m) => m.to === sq);
        if (legal) {
          propsRef.current.onMove?.({
            from: currentSel,
            to: sq,
            promotion: legal.promotion ? 'q' : undefined,
          });
          setSelectedSquare(null);
          return;
        }
      }

      const piece = c.get(sq);
      if (piece && piece.color === c.turn()) {
        setSelectedSquare(sq);
      } else {
        setSelectedSquare(null);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // Responsive ResizeObserver
    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(200, Math.floor(entry.contentRect.width));
      const h = Math.max(200, Math.floor(entry.contentRect.height));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    resizeObserver.observe(container);

    // Initial board sync & shader pre-warm (skipped on software WebGL)
    syncPosition(propsRef.current.fen, propsRef.current.lastMove);
    updateHighlights(null, null, propsRef.current.lastMove);
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    requestRender();

    return () => {
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      Object.values(sharedGeos).forEach((g) => g.dispose());
      sqGeo.dispose();
      hitGeo.dispose();
      plinthGeo.dispose();
      inlayGeo.dispose();
      tileHighlightGeo.dispose();
      ringGeo.dispose();
      dotGeo.dispose();
      woodBump.dispose();
      shadowTex.dispose();
      envRT.dispose();
      [
        lightSqMat,
        darkSqMat,
        frameMat,
        brassMat,
        whitePieceMat,
        blackPieceMat,
        feltMat,
        pieceShadowMat,
        tableMat,
        boardShadowMat,
        hitMat,
        lastMoveMat,
        selectedMat,
        hoverMat,
        legalDotMat,
        legalCaptureMat,
      ].forEach((m) => m.dispose());
      renderer.dispose();
      sceneApiRef.current = null;
    };
  }, []);

  // Reactive FEN / LastMove sync
  useEffect(() => {
    sceneApiRef.current?.syncPosition(fen, lastMove);
    sceneApiRef.current?.updateHighlights(selectedSquare, hoveredSquare, lastMove);
  }, [fen, lastMove, selectedSquare, hoveredSquare]);

  // Reactive Finish sync
  useEffect(() => {
    sceneApiRef.current?.applyFinish(finish);
  }, [finish]);

  // Reactive Light/Dark studio backdrop sync
  useEffect(() => {
    sceneApiRef.current?.applyBackdrop(darkBackdrop);
  }, [darkBackdrop]);

  // Reactive Camera orientation & preset sync
  useEffect(() => {
    sceneApiRef.current?.setCameraGoal(cameraPreset, orientation);
  }, [cameraPreset, orientation]);

  if (webglFailed) {
    return (
      <div
        className={cn(
          'flex min-h-[340px] items-center justify-center rounded-xl border border-stone-200 bg-stone-50 p-6 text-center text-sm text-stone-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300',
          className
        )}
      >
        Interactive 3D view requires WebGL. Switch to 2D board view to continue analyzing.
      </div>
    );
  }

  return (
    <div
      className={cn(
        'flex w-full flex-col overflow-hidden rounded-xl border border-stone-200/90 bg-[#F6F6F3] dark:border-slate-800 dark:bg-[#0C111B]',
        className
      )}
      data-testid="chess-3d-viewport"
    >
      {/* Dedicated isolated WebGL canvas mount — zero overlaid controls blocking pieces */}
      <div ref={mountRef} className="relative min-h-[300px] w-full flex-1" />

      {/* Sleek docked 3D Studio controls strip cleanly below the canvas */}
      {showControls && (
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-t border-stone-200/80 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900">
          {/* Camera presets */}
          <div className="flex items-center gap-1" role="group" aria-label="3D camera angles">
            <Camera className="mr-0.5 h-3.5 w-3.5 text-stone-400" />
            {(
              [
                ['classic', '3/4'],
                ['low', 'Low'],
                ['overhead', 'Top'],
                ['side', 'Side'],
              ] as const
            ).map(([preset, label]) => (
              <button
                key={preset}
                type="button"
                onClick={() => setCameraPreset(preset)}
                className={cn(
                  'rounded-md px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap',
                  cameraPreset === preset
                    ? 'bg-stone-950 text-white dark:bg-white dark:text-stone-950'
                    : 'text-stone-600 hover:bg-stone-100 hover:text-stone-950 dark:text-slate-300 dark:hover:bg-slate-800'
                )}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            {/* Finish switcher */}
            <div className="flex items-center gap-1" role="group" aria-label="3D board material">
              <Layers className="mr-0.5 h-3.5 w-3.5 text-stone-400" />
              {(Object.keys(FINISH_PALETTES) as Board3DFinish[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFinish(key)}
                  className={cn(
                    'rounded-md px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap',
                    finish === key
                      ? 'bg-emerald-800 text-white dark:bg-emerald-600'
                      : 'text-stone-600 hover:bg-stone-100 hover:text-stone-950 dark:text-slate-300 dark:hover:bg-slate-800'
                  )}
                >
                  {key === 'walnut' ? 'Walnut' : key === 'marble' ? 'Marble' : 'Forest'}
                </button>
              ))}
            </div>

            <button
              type="button"
              aria-label="Reset 3D camera"
              onClick={() => {
                setCameraPreset('classic');
                sceneApiRef.current?.setCameraGoal('classic', orientation);
              }}
              className="rounded-md border border-stone-200 p-1 text-stone-500 transition-colors hover:border-stone-400 hover:text-stone-950 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
