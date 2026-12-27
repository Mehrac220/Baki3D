import * as THREE from 'three';
import { getPaintSwatch } from './constants';
import { createPlateTexture, type TextureBundle } from './textures';
import type { CarModelId } from './types';

export interface CarRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  model: CarModelId;
  paintMat: THREE.MeshPhysicalMaterial;
  frontWheelPivots: THREE.Group[];
  wheelsSpin: THREE.Object3D[];
  steeringWheel: THREE.Group;
  speedNeedle: THREE.Object3D;
  tachoNeedle: THREE.Object3D;
  headlightMats: THREE.MeshStandardMaterial[];
  taillightMats: THREE.MeshStandardMaterial[];
  reverseMats: THREE.MeshStandardMaterial[];
  headlightBeams: THREE.Mesh[];
  headlightSpot: THREE.SpotLight | null;
  plateMaterials: THREE.MeshBasicMaterial[];
  plateTexture: THREE.CanvasTexture | null;
  cockpitAnchor: THREE.Object3D;
  exhaustTipWorldPos: THREE.Vector3;
  setPaint: (paintId: string) => void;
  setPlate: (plateText: string, maxAnisotropy: number) => void;
  setLights: (headlightsOn: boolean, braking: boolean, reversing: boolean) => void;
  dispose: () => void;
}

interface SharedCarMaterials {
  chrome: THREE.MeshStandardMaterial;
  darkTrim: THREE.MeshStandardMaterial;
  rubber: THREE.MeshStandardMaterial;
  glass: THREE.MeshPhysicalMaterial;
  interior: THREE.MeshStandardMaterial;
  seat: THREE.MeshStandardMaterial;
  rimSteel: THREE.MeshStandardMaterial;
  rimDark: THREE.MeshStandardMaterial;
  amber: THREE.MeshStandardMaterial;
}

function createSideProfileShape(model: CarModelId): THREE.Shape {
  // Side profile in (Z, Y) coordinates — Z is length (-2.04 to +2.06), Y is height from ground
  const s = new THREE.Shape();
  if (model === '2106') {
    // Classic VAZ-2106 profile: slightly rounder hood nose & classic rear overhang
    s.moveTo(-2.02, 0.34);
    s.lineTo(-2.02, 0.80);
    s.lineTo(-1.35, 0.88);
    s.lineTo(-1.26, 0.90);
    // C-pillar slight slope
    s.lineTo(-0.88, 1.38);
    s.lineTo(0.32, 1.40);
    // Windshield
    s.lineTo(0.76, 0.92);
    // Long flat hood
    s.lineTo(1.94, 0.84);
    s.lineTo(2.04, 0.78);
    s.lineTo(2.04, 0.36);
    s.lineTo(1.62, 0.32);
    // Front wheel arch cutout
    s.absarc(1.22, 0.32, 0.36, 0, Math.PI, false);
    s.lineTo(-0.84, 0.32);
    // Rear wheel arch cutout
    s.absarc(-1.20, 0.32, 0.36, 0, Math.PI, false);
    s.lineTo(-2.02, 0.34);
  } else {
    // VAZ-2107 profile: sharper boxy tail, crisper beltline, slightly proud hood nose
    s.moveTo(-2.04, 0.30);
    s.lineTo(-2.04, 0.84);
    s.lineTo(-1.32, 0.90);
    s.lineTo(-0.86, 1.39);
    s.lineTo(0.34, 1.40);
    s.lineTo(0.78, 0.93);
    s.lineTo(1.98, 0.86);
    s.lineTo(2.06, 0.82);
    s.lineTo(2.06, 0.32);
    s.lineTo(1.60, 0.28);
    s.absarc(1.22, 0.29, 0.35, 0, Math.PI, false);
    s.lineTo(-0.85, 0.28);
    s.absarc(-1.20, 0.29, 0.35, 0, Math.PI, false);
    s.lineTo(-2.04, 0.30);
  }
  return s;
}

function buildWheel(
  radius: number,
  width: number,
  mats: SharedCarMaterials,
  model: CarModelId
): THREE.Group {
  const pivot = new THREE.Group();

  // Tire (cylinder oriented along X axis)
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 24);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, mats.rubber);
  tire.castShadow = true;
  tire.receiveShadow = true;
  pivot.add(tire);

  // Inner tire sidewall ring
  const sideGeo = new THREE.CylinderGeometry(radius * 0.72, radius * 0.72, width + 0.014, 20);
  sideGeo.rotateZ(Math.PI / 2);
  const rimBase = new THREE.Mesh(sideGeo, model === '2107' ? mats.rimDark : mats.rimSteel);
  pivot.add(rimBase);

  // Outer lip ring
  const lipGeo = new THREE.TorusGeometry(radius * 0.64, 0.018, 10, 22);
  lipGeo.rotateY(Math.PI / 2);
  const outerLipL = new THREE.Mesh(lipGeo, mats.chrome);
  outerLipL.position.x = width * 0.48;
  pivot.add(outerLipL);
  const outerLipR = new THREE.Mesh(lipGeo, mats.chrome);
  outerLipR.position.x = -width * 0.48;
  pivot.add(outerLipR);

  if (model === '2106') {
    // Iconic domed chrome hubcap on both sides
    const capGeo = new THREE.SphereGeometry(radius * 0.40, 14, 10);
    capGeo.scale(0.32, 1, 1);
    const capL = new THREE.Mesh(capGeo, mats.chrome);
    capL.position.x = width * 0.48;
    pivot.add(capL);
    const capR = new THREE.Mesh(capGeo, mats.chrome);
    capR.position.x = -width * 0.48;
    pivot.add(capR);
  } else {
    // Classic 2107 sporty 5-slot/cross spokes
    for (let i = 0; i < 4; i++) {
      const spoke = new THREE.Mesh(
        new THREE.BoxGeometry(width + 0.028, 0.036, radius * 1.1),
        mats.chrome
      );
      spoke.rotation.x = (i * Math.PI) / 4;
      pivot.add(spoke);
    }
    const centerCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, width + 0.05, 12).rotateZ(Math.PI / 2),
      mats.chrome
    );
    pivot.add(centerCap);
  }

  return pivot;
}

function createBmwRoundelTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);
  // Outer silver chrome ring
  ctx.beginPath();
  ctx.arc(64, 64, 62, 0, Math.PI * 2);
  ctx.fillStyle = '#dfe5ee';
  ctx.fill();
  // Black ring
  ctx.beginPath();
  ctx.arc(64, 64, 54, 0, Math.PI * 2);
  ctx.fillStyle = '#111318';
  ctx.fill();
  // White/Silver inner ring
  ctx.beginPath();
  ctx.arc(64, 64, 37, 0, Math.PI * 2);
  ctx.fillStyle = '#e5eaf2';
  ctx.fill();
  // Blue & white quadrants
  const r = 34;
  ctx.beginPath();
  ctx.moveTo(64, 64);
  ctx.arc(64, 64, r, Math.PI, Math.PI * 1.5);
  ctx.closePath();
  ctx.fillStyle = '#1c69d4';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(64, 64);
  ctx.arc(64, 64, r, 0, Math.PI * 0.5);
  ctx.closePath();
  ctx.fillStyle = '#1c69d4';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(64, 64);
  ctx.arc(64, 64, r, Math.PI * 1.5, Math.PI * 2);
  ctx.closePath();
  ctx.fillStyle = '#f8fafc';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(64, 64);
  ctx.arc(64, 64, r, Math.PI * 0.5, Math.PI);
  ctx.closePath();
  ctx.fillStyle = '#f8fafc';
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createHoneycombTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#07080b';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#252933';
  ctx.lineWidth = 2.4;
  const r = 9;
  const dx = r * 1.5;
  const dy = r * Math.sqrt(3);
  for (let row = -1; row < 128 / dy + 2; row++) {
    for (let col = -1; col < 128 / dx + 2; col++) {
      const cx = col * dx;
      const cy = row * dy + (col % 2 === 0 ? 0 : dy / 2);
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i;
        const px = cx + r * 0.92 * Math.cos(a);
        const py = cy + r * 0.92 * Math.sin(a);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3.2, 1.3);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createM5BadgeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 48;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 48);
  // Slanted tricolor M stripes
  const drawBar = (x: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x + 12, 8);
    ctx.lineTo(x + 24, 8);
    ctx.lineTo(x + 12, 40);
    ctx.lineTo(x, 40);
    ctx.closePath();
    ctx.fill();
  };
  drawBar(8, '#38bdf8');
  drawBar(22, '#1d4ed8');
  drawBar(36, '#ef4444');
  ctx.fillStyle = '#e5e7eb';
  ctx.font = 'italic 900 32px Arial, sans-serif';
  ctx.fillText('M5', 60, 38);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Sculpted rounded trapezoidal BMW kidney grille shape (in X, Y)
function createKidneyGrilleShape(w: number, h: number, innerSide: number): THREE.Shape {
  // innerSide = +1 means flat/tapered center edge is on +X, -1 means on -X
  const hw = w * 0.5;
  const hh = h * 0.5;
  const s = new THREE.Shape();
  if (innerSide > 0) {
    // Left kidney (inner edge on +X)
    s.moveTo(-hw * 0.88, -hh * 0.72);
    s.quadraticCurveTo(-hw * 0.25, -hh * 1.04, hw * 0.78, -hh * 0.84);
    s.quadraticCurveTo(hw * 1.02, -hh * 0.55, hw * 0.98, 0.02);
    s.quadraticCurveTo(hw * 0.96, hh * 0.82, hw * 0.55, hh * 0.98);
    s.quadraticCurveTo(-hw * 0.12, hh * 1.08, -hw * 0.74, hh * 0.86);
    s.quadraticCurveTo(-hw * 1.08, hh * 0.42, -hw * 1.0, -hh * 0.18);
    s.quadraticCurveTo(-hw * 0.96, -hh * 0.55, -hw * 0.88, -hh * 0.72);
  } else {
    // Right kidney (mirrored)
    s.moveTo(hw * 0.88, -hh * 0.72);
    s.quadraticCurveTo(hw * 0.25, -hh * 1.04, -hw * 0.78, -hh * 0.84);
    s.quadraticCurveTo(-hw * 1.02, -hh * 0.55, -hw * 0.98, 0.02);
    s.quadraticCurveTo(-hw * 0.96, hh * 0.82, -hw * 0.55, hh * 0.98);
    s.quadraticCurveTo(hw * 0.12, hh * 1.08, hw * 0.74, hh * 0.86);
    s.quadraticCurveTo(hw * 1.08, hh * 0.42, hw * 1.0, -hh * 0.18);
    s.quadraticCurveTo(hw * 0.96, -hh * 0.55, hw * 0.88, -hh * 0.72);
  }
  return s;
}

// Create sculpted BMW kidney chrome perimeter ring (outer shape minus inner hole)
function createKidneyRingGeometry(w: number, h: number, innerSide: number, thickness: number): THREE.ExtrudeGeometry {
  const outer = createKidneyGrilleShape(w, h, innerSide);
  const inner = createKidneyGrilleShape(w - thickness * 2, h - thickness * 2, innerSide);
  outer.holes.push(new THREE.Path(inner.getPoints(28)));
  return new THREE.ExtrudeGeometry(outer, {
    depth: 0.055,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.011,
    bevelSegments: 3,
    curveSegments: 22,
  });
}

// Sculpted lower flank side profile of the F90 (in Z, Y) — rotated so shape X maps to world Z!
function createF90LowerFlankShape(): THREE.Shape {
  const s = new THREE.Shape();
  // Note: shape X -> world -Z after rotateY(-Math.PI / 2), so we author using x = -z
  // Rear bumper x = +2.18, Front bumper x = -2.22 (bevelSize 0.04 adds ~0.04m cleanly outward)
  s.moveTo(2.08, 0.29);
  s.quadraticCurveTo(2.20, 0.34, 2.21, 0.50);
  s.quadraticCurveTo(2.22, 0.74, 2.12, 0.85);
  // Crisp flat trunk deck forward to C-pillar base
  s.lineTo(1.26, 0.90);
  // Beltline sweeps slightly downward toward front fender
  s.lineTo(-0.76, 0.86);
  // Long low curving hood sweeping down to kidney grille nose
  s.quadraticCurveTo(-1.55, 0.82, -2.02, 0.71);
  s.quadraticCurveTo(-2.21, 0.64, -2.24, 0.51);
  // Lower bumper lip curving cleanly under
  s.quadraticCurveTo(-2.26, 0.32, -2.14, 0.28);
  s.lineTo(-1.82, 0.28);
  // Front wheel arch cutout centered at x = -1.42 (world Z = +1.42) — clockwise from PI (left) over top to 0 (right)
  s.absarc(-1.42, 0.34, 0.385, Math.PI + 0.16, -0.16, true);
  // Rocker sill between axles
  s.lineTo(0.98, 0.28);
  // Rear wheel arch cutout centered at x = +1.38 (world Z = -1.38)
  s.absarc(1.38, 0.34, 0.385, Math.PI + 0.16, -0.16, true);
  s.lineTo(2.08, 0.29);
  return s;
}

// Authentic BMW side window contour with iconic Hofmeister kink (shape X -> world -Z)
function createF90SideGlassShape(): THREE.Shape {
  const s = new THREE.Shape();
  // Front bottom corner near mirror -> sweeps along beltline -> Hofmeister kink upward at C-pillar
  s.moveTo(-0.74, 0.88);
  s.lineTo(0.96, 0.90);
  // Classic BMW Hofmeister kink curved forward kick!
  s.quadraticCurveTo(1.18, 0.91, 1.24, 0.99);
  s.quadraticCurveTo(1.20, 1.07, 0.98, 1.21);
  // Sweeping arched roofline top edge
  s.quadraticCurveTo(0.45, 1.32, -0.15, 1.31);
  s.quadraticCurveTo(-0.48, 1.29, -0.78, 1.06);
  // Down along A-pillar
  s.lineTo(-0.74, 0.88);
  return s;
}

function buildF90Wheel(
  radius: number,
  width: number,
  mats: SharedCarMaterials,
  roundelTex: THREE.CanvasTexture
): THREE.Group {
  const pivot = new THREE.Group();

  // Wide low-profile Michelin-style M tire with rounded shoulder
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 32);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, mats.rubber);
  tire.castShadow = true;
  tire.receiveShadow = true;
  pivot.add(tire);

  // Dark inner barrel (concave wheel look)
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.80, radius * 0.80, width - 0.015, 28).rotateZ(Math.PI / 2),
    mats.darkTrim
  );
  pivot.add(barrel);

  // Ventilated brake rotor disc
  const rotor = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.59, radius * 0.59, width * 0.42, 24).rotateZ(Math.PI / 2),
    mats.rimSteel
  );
  pivot.add(rotor);

  // Gold M carbon-ceramic brake caliper tucked clearly behind spokes
  const caliperMat = new THREE.MeshStandardMaterial({
    color: 0xd9a628,
    metalness: 0.72,
    roughness: 0.24,
  });
  const caliper = new THREE.Mesh(new THREE.BoxGeometry(width * 0.65, 0.145, 0.105), caliperMat);
  caliper.position.set(0, radius * 0.20, -radius * 0.42);
  pivot.add(caliper);

  // Gloss machined silver outer rim lip + 5 twin Y-spokes (matches photo!)
  const lipGeo = new THREE.TorusGeometry(radius * 0.79, 0.015, 10, 32);
  lipGeo.rotateY(Math.PI / 2);
  const spokeMat = new THREE.MeshStandardMaterial({
    color: 0xcbd3df,
    metalness: 0.90,
    roughness: 0.18,
  });
  const roundelMat = new THREE.MeshBasicMaterial({ map: roundelTex });

  for (const side of [-1, 1]) {
    const faceX = side * (width * 0.47);
    const lip = new THREE.Mesh(lipGeo, spokeMat);
    lip.position.x = faceX;
    pivot.add(lip);

    // Subtle dark recessed inner rim lip
    const innerLip = new THREE.Mesh(
      new THREE.TorusGeometry(radius * 0.75, 0.010, 8, 28).rotateY(Math.PI / 2),
      mats.rimDark
    );
    innerLip.position.x = side * (width * 0.44);
    pivot.add(innerLip);

    // 5-pair twin Y-spoke BMW Style 789M design
    for (let i = 0; i < 5; i++) {
      const baseA = (i / 5) * Math.PI * 2;
      for (const sOff of [-0.145, 0.145]) {
        const a = baseA + sOff;
        const spoke = new THREE.Mesh(
          new THREE.BoxGeometry(0.022, radius * 0.74, 0.019),
          spokeMat
        );
        spoke.position.set(
          side * (width * 0.45),
          Math.sin(a) * radius * 0.39,
          Math.cos(a) * radius * 0.39
        );
        spoke.rotation.x = -(a - Math.PI * 0.5);
        spoke.rotation.z = side * 0.08; // subtle concave dish!
        pivot.add(spoke);
      }
      // Subtle dark lug bolt dots
      const la = baseA;
      const lug = new THREE.Mesh(
        new THREE.CylinderGeometry(0.009, 0.009, 0.025, 8).rotateZ(Math.PI / 2),
        mats.rimDark
      );
      lug.position.set(side * (width * 0.48), Math.sin(la) * 0.085, Math.cos(la) * 0.085);
      pivot.add(lug);
    }

    // Authentic BMW roundel center cap
    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.056, 0.056, 0.024, 18).rotateZ(Math.PI / 2),
      mats.darkTrim
    );
    hub.position.x = side * (width * 0.485);
    pivot.add(hub);

    const cap = new THREE.Mesh(new THREE.CircleGeometry(0.044, 18), roundelMat);
    cap.position.x = side * (width * 0.499);
    cap.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    pivot.add(cap);
  }

  return pivot;
}

function createIDriveScreenTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 104;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 256, 104);
  grad.addColorStop(0, '#0c1626');
  grad.addColorStop(1, '#152742');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 104);
  // Subtle map card on left half
  ctx.fillStyle = '#112035';
  ctx.fillRect(8, 10, 128, 84);
  ctx.strokeStyle = '#2f65a8';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(16, 86);
  ctx.quadraticCurveTo(60, 48, 126, 22);
  ctx.stroke();
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(72, 86);
  ctx.lineTo(72, 16);
  ctx.stroke();
  // Nav arrow dot
  ctx.fillStyle = '#38bdf8';
  ctx.beginPath();
  ctx.arc(72, 52, 5, 0, Math.PI * 2);
  ctx.fill();
  // Right media / M-Mode tiles
  ctx.fillStyle = '#1c304d';
  ctx.fillRect(146, 10, 102, 38);
  ctx.fillStyle = '#e86b4b';
  ctx.fillRect(146, 10, 4, 38);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 13px Arial, sans-serif';
  ctx.fillText('BAKI · M5', 158, 28);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '10px Arial, sans-serif';
  ctx.fillText('Neftçilər pr.', 158, 42);
  ctx.fillStyle = '#1c304d';
  ctx.fillRect(146, 56, 102, 38);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(146, 56, 4, 38);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 12px Arial, sans-serif';
  ctx.fillText('SPORT PLUS', 158, 76);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '10px Arial, sans-serif';
  ctx.fillText('24.5°C  ·  AZ', 158, 89);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Helper: creates a pillar/strut spanning cleanly between exact 3D points (zero overhang!)
function makeStrut(
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  thicknessX: number,
  thicknessZ: number,
  mat: THREE.Material
): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(p2, p1);
  const len = dir.length();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(thicknessX, len, thicknessZ), mat);
  mesh.position.addVectors(p1, p2).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return mesh;
}

// Helper: creates a sleek curved tilted side-glass quad strictly connecting exact corner coordinates
function makeQuadGeometry(
  pBL: THREE.Vector3,
  pBR: THREE.Vector3,
  pTR: THREE.Vector3,
  pTL: THREE.Vector3
): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const verts = new Float32Array([
    pBL.x, pBL.y, pBL.z,
    pBR.x, pBR.y, pBR.z,
    pTR.x, pTR.y, pTR.z,
    pTL.x, pTL.y, pTL.z,
  ]);
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  geo.computeVertexNormals();
  return geo;
}

function buildF90Car(
  paintId: string,
  plateText: string,
  textures: TextureBundle,
  maxAnisotropy: number,
  options: { isPlayer?: boolean; isSoftwareGl?: boolean } = {}
): CarRig {
  const isPlayer = options.isPlayer ?? false;
  const isSoftwareGl = options.isSoftwareGl ?? false;

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const roundelTex = createBmwRoundelTexture();
  const honeycombTex = createHoneycombTexture();
  const m5BadgeTex = createM5BadgeTexture();
  const iDriveTex = createIDriveScreenTexture();

  const initialPaint = getPaintSwatch(paintId);
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(initialPaint.hex),
    metalness: Math.max(0.62, initialPaint.metalness),
    roughness: Math.min(0.18, initialPaint.roughness),
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    reflectivity: 1.0,
  });

  const glossBlack = new THREE.MeshPhysicalMaterial({
    color: 0x0b0c10,
    metalness: 0.55,
    roughness: 0.14,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });

  const carbonRoofMat = new THREE.MeshPhysicalMaterial({
    color: 0x101219,
    metalness: 0.44,
    roughness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.045,
  });

  const honeycombMat = new THREE.MeshStandardMaterial({
    map: honeycombTex,
    color: 0x9aa2b0,
    metalness: 0.35,
    roughness: 0.62,
  });

  const ambientLightMat = new THREE.MeshBasicMaterial({ color: 0x2b8cff });
  const aluminumMat = new THREE.MeshStandardMaterial({
    color: 0x8f98a6,
    metalness: 0.85,
    roughness: 0.28,
  });

  const mats: SharedCarMaterials = {
    chrome: new THREE.MeshStandardMaterial({ color: 0xe6ecf4, metalness: 0.96, roughness: 0.10 }),
    darkTrim: new THREE.MeshStandardMaterial({ color: 0x101217, metalness: 0.25, roughness: 0.52 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x121216, metalness: 0.05, roughness: 0.90 }),
    glass: new THREE.MeshPhysicalMaterial({
      color: 0x09111f,
      metalness: 0.25,
      roughness: 0.03,
      transparent: true,
      opacity: isPlayer ? 0.36 : 0.68,
      depthWrite: false,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      side: THREE.DoubleSide,
    }),
    interior: new THREE.MeshStandardMaterial({ color: 0x15151a, metalness: 0.08, roughness: 0.82 }),
    // Rich Cognac / Caramel Merino Leather (real-life BMW M5 F90 cabin!)
    seat: new THREE.MeshStandardMaterial({ color: 0x6b3a24, metalness: 0.06, roughness: 0.72 }),
    rimSteel: new THREE.MeshStandardMaterial({ color: 0x717885, metalness: 0.86, roughness: 0.22 }),
    rimDark: new THREE.MeshStandardMaterial({ color: 0x1a1c22, metalness: 0.65, roughness: 0.32 }),
    amber: new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.85,
      roughness: 0.18,
    }),
  };

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xf8fbff,
    emissive: 0xd8ecff,
    emissiveIntensity: 2.8,
    roughness: 0.08,
  });
  const headlightCoreMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xeaf4ff,
    emissiveIntensity: 3.4,
    roughness: 0.05,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xa01218,
    emissive: 0xff1e24,
    emissiveIntensity: 1.5,
    roughness: 0.14,
  });
  const reverseMat = new THREE.MeshStandardMaterial({
    color: 0xf0f4f8,
    emissive: 0xffffff,
    emissiveIntensity: 0.0,
    roughness: 0.18,
  });

  // Soft wide contact shadow
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(2.84, 5.62),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.84,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.03;
  root.add(shadowPlane);

  // Clean underbody floorpan
  const floor = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.10, 4.22), glossBlack);
  floor.position.set(0, 0.27, 0.0);
  floor.castShadow = true;
  bodyGroup.add(floor);

  // =========================================================================
  // SMOOTH, SEAMLESS LOWER BODY SHELL (ZERO sausage arches, ZERO floating hood slabs!)
  // =========================================================================
  const lowerShape = createF90LowerFlankShape();
  const bodyCoreWidth = 1.62;
  const bevelT = 0.145; // Smooth organic rounded flanks, half-width = 0.81 + 0.145 = 0.955m
  const lowerGeo = new THREE.ExtrudeGeometry(lowerShape, {
    depth: bodyCoreWidth,
    bevelEnabled: true,
    bevelThickness: bevelT,
    bevelSize: 0.04,
    bevelSegments: 6,
    curveSegments: 28,
  });
  lowerGeo.translate(0, 0, -bodyCoreWidth * 0.5);
  lowerGeo.rotateY(Math.PI / 2); // Maps shape X -> world -Z (front x=-2.24 -> z=+2.24, rear x=+2.21 -> z=-2.21)
  const lowerShell = new THREE.Mesh(lowerGeo, paintMat);
  lowerShell.castShadow = true;
  lowerShell.receiveShadow = true;
  bodyGroup.add(lowerShell);

  // Inner dark wheel well liners & subtle flush side trim (NO protruding flares or rails!)
  for (const side of [-1, 1]) {
    // Tucked under-door aero rocker trim (flush underneath flank!)
    const skirtBlade = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.035, 1.98), glossBlack);
    skirtBlade.position.set(side * 0.885, 0.245, 0.02);
    bodyGroup.add(skirtBlade);

    for (const wz of [1.42, -1.38]) {
      const well = new THREE.Mesh(
        new THREE.CylinderGeometry(0.38, 0.38, 0.36, 22).rotateZ(Math.PI / 2),
        mats.darkTrim
      );
      well.position.set(side * 0.72, 0.34, wz);
      bodyGroup.add(well);
    }

    // Flush ultra-thin M5 front fender side gill accent (behind front arch)
    const gillRecess = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.056, 0.28), glossBlack);
    gillRecess.position.set(side * 0.949, 0.695, 0.90);
    bodyGroup.add(gillRecess);
    const gillSpear = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.015, 0.22), mats.chrome);
    gillSpear.position.set(side * 0.951, 0.70, 0.88);
    bodyGroup.add(gillSpear);

    // Sleek flush painted door handles
    for (const hz of [0.14, -0.78]) {
      const dhRecess = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.044, 0.145), glossBlack);
      dhRecess.position.set(side * 0.948, 0.775, hz);
      bodyGroup.add(dhRecess);
      const dh = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.024, 0.155), paintMat);
      dh.position.set(side * 0.953, 0.775, hz);
      bodyGroup.add(dh);
    }

    // Smooth teardrop aerodynamic mirror hugging the A-pillar base (ZERO spiky winglets!)
    const mirrorBase = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.055, 0.10), glossBlack);
    mirrorBase.position.set(side * 0.865, 0.905, 0.62);
    bodyGroup.add(mirrorBase);
    const mirrorArm = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.028, 0.055), glossBlack);
    mirrorArm.position.set(side * 0.925, 0.915, 0.59);
    mirrorArm.rotation.z = side * 0.12;
    bodyGroup.add(mirrorArm);
    const mirrorCap = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 12), paintMat);
    mirrorCap.scale.set(1.22, 0.58, 0.76);
    mirrorCap.position.set(side * 1.005, 0.94, 0.57);
    mirrorCap.rotation.y = side * 0.16;
    bodyGroup.add(mirrorCap);
  }

  // Authentic BMW Roundel emblem sitting FLUSH on the curved front nose surface!
  const hoodRoundel = new THREE.Mesh(
    new THREE.CircleGeometry(0.044, 24),
    new THREE.MeshBasicMaterial({ map: roundelTex })
  );
  hoodRoundel.rotation.x = -Math.PI / 2 + 0.28;
  hoodRoundel.position.set(0, 0.742, 2.13);
  bodyGroup.add(hoodRoundel);

  // =========================================================================
  // SEAMLESS FLUSH GREENHOUSE (exact shared corner coordinates — ZERO poke-outs!)
  // =========================================================================
  // Shared corner endpoints connecting beltline cleanly to curved roof edges
  const fBeltX = 0.815;
  const rBeltX = 0.805;
  const roofX = 0.675;
  const frontTopZ = 0.42;
  const rearTopZ = -0.86;
  const roofY = 1.295;
  const frontBotZ = 0.82;
  const midZ = -0.14;
  const rearBotZ = -1.24;
  const frontBotY = 0.895;
  const midBotY = 0.915;
  const rearBotY = 0.935;

  // Flush curved carbon-fiber roof panel nested exactly between pillar tops
  const roofCurve = new THREE.Shape();
  // Shape X -> world -Z after rotateY(+Math.PI / 2): rear = -rearTopZ (+0.86), front = -frontTopZ (-0.42)
  roofCurve.moveTo(-rearTopZ + 0.02, roofY - 0.02);
  roofCurve.quadraticCurveTo(0.25, roofY + 0.045, -0.12, roofY + 0.042);
  roofCurve.quadraticCurveTo(-0.34, roofY + 0.025, -frontTopZ - 0.02, roofY - 0.02);
  roofCurve.lineTo(-frontTopZ - 0.02, roofY - 0.045);
  roofCurve.quadraticCurveTo(-0.34, roofY + 0.002, -0.12, roofY + 0.015);
  roofCurve.quadraticCurveTo(0.25, roofY + 0.018, -rearTopZ + 0.02, roofY - 0.045);
  roofCurve.closePath();

  const roofGeo = new THREE.ExtrudeGeometry(roofCurve, {
    depth: roofX * 2 - 0.05,
    bevelEnabled: true,
    bevelThickness: 0.032,
    bevelSize: 0.018,
    bevelSegments: 4,
    curveSegments: 22,
  });
  roofGeo.translate(0, 0, -(roofX * 2 - 0.05) * 0.5);
  roofGeo.rotateY(Math.PI / 2);
  const roofMesh = new THREE.Mesh(roofGeo, carbonRoofMat);
  roofMesh.castShadow = true;
  bodyGroup.add(roofMesh);

  // Subtle low flush shark-fin antenna
  const sharkFin = new THREE.Mesh(
    new THREE.ConeGeometry(0.038, 0.16, 4).rotateX(-1.05),
    glossBlack
  );
  sharkFin.scale.set(0.45, 0.85, 1.4);
  sharkFin.position.set(0, roofY + 0.068, -0.74);
  bodyGroup.add(sharkFin);

  // Build exact flush A/B/C pillars & perfectly fitted glass quads (ZERO overhangs!)
  for (const side of [-1, 1]) {
    const pABot = new THREE.Vector3(side * fBeltX, frontBotY, frontBotZ);
    const pATop = new THREE.Vector3(side * roofX, roofY - 0.015, frontTopZ);
    const pBBot = new THREE.Vector3(side * fBeltX, midBotY, midZ);
    const pBTop = new THREE.Vector3(side * (roofX + 0.008), roofY + 0.012, midZ);
    const pCBot = new THREE.Vector3(side * rBeltX, rearBotY, rearBotZ);
    const pCTop = new THREE.Vector3(side * roofX, roofY - 0.015, rearTopZ);

    // Exact aligned pillars
    bodyGroup.add(makeStrut(pABot, pATop, 0.055, 0.068, paintMat));
    bodyGroup.add(makeStrut(pBBot, pBTop, 0.036, 0.068, glossBlack));
    bodyGroup.add(makeStrut(pCBot, pCTop, 0.072, 0.18, paintMat));

    // Sleek slim flush Shadowline window bottom trim strip hugging beltline
    bodyGroup.add(makeStrut(pABot, pCBot, 0.025, 0.022, glossBlack));

    // Exact-fit front & rear side window glass quads (ZERO floating offset!)
    const fSideGlass = new THREE.Mesh(
      makeQuadGeometry(
        pABot.clone().add(new THREE.Vector3(-side * 0.015, 0, 0)),
        pBBot.clone().add(new THREE.Vector3(-side * 0.015, 0, 0)),
        pBTop.clone().add(new THREE.Vector3(-side * 0.015, 0, 0)),
        pATop.clone().add(new THREE.Vector3(-side * 0.015, 0, 0))
      ),
      mats.glass
    );
    fSideGlass.renderOrder = 3;
    bodyGroup.add(fSideGlass);

    const rSideGlass = new THREE.Mesh(
      makeQuadGeometry(
        pBBot.clone().add(new THREE.Vector3(-side * 0.015, 0, 0)),
        pCBot.clone().add(new THREE.Vector3(-side * 0.015, 0, 0.08)),
        pCTop.clone().add(new THREE.Vector3(-side * 0.015, 0, 0.02)),
        pBTop.clone().add(new THREE.Vector3(-side * 0.015, 0, 0))
      ),
      mats.glass
    );
    rSideGlass.renderOrder = 3;
    bodyGroup.add(rSideGlass);
  }

  // Exact-fit front windshield & rear fastback window spanning precisely between A/C pillars!
  const windshield = new THREE.Mesh(
    makeQuadGeometry(
      new THREE.Vector3(-fBeltX + 0.01, frontBotY, frontBotZ),
      new THREE.Vector3(fBeltX - 0.01, frontBotY, frontBotZ),
      new THREE.Vector3(roofX - 0.01, roofY - 0.015, frontTopZ),
      new THREE.Vector3(-roofX + 0.01, roofY - 0.015, frontTopZ)
    ),
    mats.glass
  );
  windshield.renderOrder = 3;
  bodyGroup.add(windshield);

  const rearGlass = new THREE.Mesh(
    makeQuadGeometry(
      new THREE.Vector3(rBeltX - 0.02, rearBotY, rearBotZ),
      new THREE.Vector3(-rBeltX + 0.02, rearBotY, rearBotZ),
      new THREE.Vector3(-roofX + 0.01, roofY - 0.015, rearTopZ),
      new THREE.Vector3(roofX - 0.01, roofY - 0.015, rearTopZ)
    ),
    mats.glass
  );
  rearGlass.renderOrder = 3;
  bodyGroup.add(rearGlass);

  // Sleek flush rear trunk lip spoiler seated directly on the rounded trunk trailing edge
  const lipSpoiler = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.028, 0.095), glossBlack);
  lipSpoiler.position.set(0, 0.892, -2.12);
  lipSpoiler.rotation.x = 0.22;
  bodyGroup.add(lipSpoiler);

  // =========================================================================
  // REAL-LIFE BMW M5 F90 COCKPIT INTERIOR (Cognac Merino Leather + Ambient LEDs + iDrive!)
  // =========================================================================
  const interiorGroup = new THREE.Group();
  bodyGroup.add(interiorGroup);

  // Wrap-around dark leather dashboard
  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.25, 0.46), mats.interior);
  dash.position.set(0, 0.78, 0.56);
  interiorGroup.add(dash);

  // Brushed aluminum trim strip + glowing electric-blue BMW Ambient Light bar across dash!
  const dashTrim = new THREE.Mesh(new THREE.BoxGeometry(1.50, 0.038, 0.04), aluminumMat);
  dashTrim.position.set(0, 0.805, 0.34);
  interiorGroup.add(dashTrim);
  const dashAmbient = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.010, 0.044), ambientLightMat);
  dashAmbient.position.set(0, 0.786, 0.338);
  interiorGroup.add(dashAmbient);

  // Real BMW iDrive widescreen infotainment display (custom map + SPORT PLUS UI!)
  const iDriveFrame = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.135, 0.024), glossBlack);
  iDriveFrame.position.set(-0.02, 0.96, 0.42);
  iDriveFrame.rotation.y = 0.08;
  interiorGroup.add(iDriveFrame);
  const iDriveScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.335, 0.115),
    new THREE.MeshBasicMaterial({ map: iDriveTex })
  );
  iDriveScreen.position.set(-0.02, 0.96, 0.406);
  iDriveScreen.rotation.y = Math.PI + 0.08;
  interiorGroup.add(iDriveScreen);

  // Wide center console tunnel with gloss carbon top, M shifter, iDrive rotary dial & leather armrest!
  const consoleTunnel = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.23, 1.14), mats.interior);
  consoleTunnel.position.set(0, 0.55, -0.04);
  interiorGroup.add(consoleTunnel);
  const consoleDeck = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.016, 0.72), carbonRoofMat);
  consoleDeck.position.set(0, 0.672, 0.14);
  interiorGroup.add(consoleDeck);
  const shifterBase = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, 0.075), aluminumMat);
  shifterBase.position.set(0.03, 0.69, 0.22);
  interiorGroup.add(shifterBase);
  const shifter = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.105, 0.055), glossBlack);
  shifter.position.set(0.03, 0.735, 0.22);
  shifter.rotation.x = 0.12;
  interiorGroup.add(shifter);
  const iDriveDial = new THREE.Mesh(
    new THREE.CylinderGeometry(0.030, 0.032, 0.022, 18),
    aluminumMat
  );
  iDriveDial.position.set(-0.045, 0.688, 0.08);
  interiorGroup.add(iDriveDial);
  // Padded Cognac leather center armrest
  const armrest = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.075, 0.38), mats.seat);
  armrest.position.set(0, 0.70, -0.34);
  interiorGroup.add(armrest);

  // Inner sculpted door cards with Cognac leather inserts & blue BMW ambient LED strips
  for (const side of [-1, 1]) {
    const doorCard = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.36, 1.65), mats.interior);
    doorCard.position.set(side * 0.79, 0.70, -0.18);
    interiorGroup.add(doorCard);
    const doorLeather = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.16, 1.15), mats.seat);
    doorLeather.position.set(side * 0.758, 0.68, -0.12);
    interiorGroup.add(doorLeather);
    const doorAmbient = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.010, 1.48), ambientLightMat);
    doorAmbient.position.set(side * 0.755, 0.785, -0.14);
    interiorGroup.add(doorAmbient);
  }

  // Digital M Instrument Cluster cowl + live analog/digital gauges
  const clusterCowl = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.14, 0.16), glossBlack);
  clusterCowl.position.set(0.39, 0.89, 0.42);
  interiorGroup.add(clusterCowl);

  const dialGeo = new THREE.CircleGeometry(0.054, 22);
  const speedDial = new THREE.Mesh(dialGeo, new THREE.MeshBasicMaterial({ map: textures.speedoGauge }));
  speedDial.position.set(0.46, 0.885, 0.338);
  speedDial.rotation.y = Math.PI;
  interiorGroup.add(speedDial);

  const tachoDial = new THREE.Mesh(dialGeo, new THREE.MeshBasicMaterial({ map: textures.tachoGauge }));
  tachoDial.position.set(0.32, 0.885, 0.338);
  tachoDial.rotation.y = Math.PI;
  interiorGroup.add(tachoDial);

  const needleGeo = new THREE.BoxGeometry(0.005, 0.044, 0.005);
  needleGeo.translate(0, 0.018, 0);
  const needleMat = new THREE.MeshBasicMaterial({ color: 0xff2d20 });
  const speedNeedle = new THREE.Group();
  speedNeedle.position.set(0.46, 0.885, 0.331);
  speedNeedle.add(new THREE.Mesh(needleGeo, needleMat));
  interiorGroup.add(speedNeedle);
  const tachoNeedle = new THREE.Group();
  tachoNeedle.position.set(0.32, 0.885, 0.331);
  tachoNeedle.add(new THREE.Mesh(needleGeo, needleMat));
  interiorGroup.add(tachoNeedle);

  // Thick 3-Spoke M Steering Wheel (red 12 o'clock stripe, RED M1/M2 buttons, shift paddles, BMW roundel!)
  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(0.39, 0.825, 0.19);
  steeringWheel.rotation.x = 0.28;
  const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.023, 14, 30), mats.darkTrim);
  steeringWheel.add(wheelRim);
  const topStripe = new THREE.Mesh(
    new THREE.BoxGeometry(0.020, 0.048, 0.048),
    new THREE.MeshBasicMaterial({ color: 0xe22718 })
  );
  topStripe.position.set(0, 0.155, 0);
  steeringWheel.add(topStripe);
  const wheelHub = new THREE.Mesh(
    new THREE.CylinderGeometry(0.056, 0.056, 0.042, 18).rotateX(Math.PI / 2),
    mats.darkTrim
  );
  steeringWheel.add(wheelHub);
  const hubRoundel = new THREE.Mesh(
    new THREE.CircleGeometry(0.024, 16),
    new THREE.MeshBasicMaterial({ map: roundelTex })
  );
  hubRoundel.position.set(0, 0, -0.023);
  hubRoundel.rotation.y = Math.PI;
  steeringWheel.add(hubRoundel);
  for (const ang of [Math.PI * 0.5, Math.PI * 1.15, Math.PI * 1.85]) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.13, 0.018), aluminumMat);
    spoke.position.set(Math.cos(ang) * 0.078, Math.sin(ang) * 0.078, 0);
    spoke.rotation.z = ang - Math.PI / 2;
    steeringWheel.add(spoke);
  }
  // Iconic red M1 & M2 drive-mode buttons + shift paddles!
  const mBtnMat = new THREE.MeshBasicMaterial({ color: 0xdc2626 });
  for (const bx of [-0.075, 0.075]) {
    const mBtn = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.026, 0.022), mBtnMat);
    mBtn.position.set(bx, 0.052, -0.014);
    steeringWheel.add(mBtn);
    const paddle = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.095, 0.010), aluminumMat);
    paddle.position.set(bx * 1.45, 0.022, 0.026);
    steeringWheel.add(paddle);
  }
  interiorGroup.add(steeringWheel);

  // Sculpted Cognac Merino Leather M Sport Bucket Seats + Side Bolsters + Glowing Headrest M5 emblem!
  const mGlowMat = new THREE.MeshBasicMaterial({ color: 0xeaf4ff });
  for (const sx of [-0.39, 0.39]) {
    const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.125, 0.50), mats.seat);
    cushion.position.set(sx, 0.44, -0.08);
    interiorGroup.add(cushion);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.56, 0.12), mats.seat);
    back.position.set(sx, 0.72, -0.32);
    back.rotation.x = -0.22;
    interiorGroup.add(back);
    // Aggressive M Sport lateral side bolsters
    for (const bx of [-0.23, 0.23]) {
      const bolster = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.52, 0.155), mats.seat);
      bolster.position.set(sx + bx, 0.72, -0.28);
      bolster.rotation.x = -0.22;
      bolster.rotation.y = bx > 0 ? 0.35 : -0.35;
      interiorGroup.add(bolster);
    }
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.105), mats.seat);
    head.position.set(sx, 1.04, -0.39);
    interiorGroup.add(head);
    // Subtle glowing white M5 headrest strip
    const mGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.075, 0.018), mGlowMat);
    mGlow.position.set(sx, 0.99, -0.333);
    mGlow.rotation.y = Math.PI;
    interiorGroup.add(mGlow);
  }

  // Matching Cognac leather rear bench
  const rearBench = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.42, 0.22), mats.seat);
  rearBench.position.set(0, 0.72, -0.92);
  interiorGroup.add(rearBench);
  const rearCushion = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.14, 0.46), mats.seat);
  rearCushion.position.set(0, 0.46, -0.74);
  interiorGroup.add(rearCushion);

  // Suspended interior rearview mirror
  const rvStem = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.08, 0.025), glossBlack);
  rvStem.position.set(0, 1.24, 0.44);
  interiorGroup.add(rvStem);
  const rvMirror = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.056, 0.028), glossBlack);
  rvMirror.position.set(0, 1.195, 0.43);
  interiorGroup.add(rvMirror);

  const cockpitAnchor = new THREE.Object3D();
  cockpitAnchor.position.set(0.39, 1.04, -0.14);
  bodyGroup.add(cockpitAnchor);

  // =========================================================================
  // FLUSH, SEAMLESS FRONT & REAR FASCIA (zero protruding blocks, fangs, or lips!)
  // =========================================================================
  for (const side of [-1, 1]) {
    // 1. Flush sculpted Twin Kidney Grille with slim chrome surround hugging nose curve
    const kw = 0.39;
    const kh = 0.22;
    const ringGeo = createKidneyRingGeometry(kw, kh, side === -1 ? 1 : -1, 0.018);
    // Keep chrome frame slim and flush against bumper nose!
    ringGeo.scale(1, 1, 0.34);
    const ring = new THREE.Mesh(ringGeo, mats.chrome);
    ring.position.set(side * 0.215, 0.615, 2.262);
    ring.rotation.y = side * 0.07;
    bodyGroup.add(ring);

    const backGeo = new THREE.ShapeGeometry(createKidneyGrilleShape(kw - 0.028, kh - 0.028, side === -1 ? 1 : -1), 18);
    const back = new THREE.Mesh(backGeo, mats.darkTrim);
    back.position.set(side * 0.215, 0.615, 2.268);
    back.rotation.y = side * 0.07;
    bodyGroup.add(back);

    for (let i = -3; i <= 3; i++) {
      const lx = i * 0.045;
      const hScale = 1 - Math.abs(i) * 0.06;
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.010, 0.175 * hScale, 0.016), glossBlack);
      slat.position.set(side * 0.215 + lx, 0.615, 2.275 - Math.abs(lx) * 0.06);
      slat.rotation.y = side * 0.07;
      bodyGroup.add(slat);
    }

    // 2. Flush Swept-Back Pre-LCI F90 Angel-Eye Headlights (zero boxy outer poke-out!)
    const headGroup = new THREE.Group();
    headGroup.position.set(side * 0.64, 0.645, 2.225);
    headGroup.rotation.y = side * 0.19;
    headGroup.rotation.x = 0.04;
    bodyGroup.add(headGroup);

    const hShape = new THREE.Shape();
    if (side > 0) {
      hShape.moveTo(-0.22, -0.048);
      hShape.lineTo(0.18, -0.036);
      hShape.quadraticCurveTo(0.24, -0.015, 0.22, 0.052);
      hShape.lineTo(-0.18, 0.062);
      hShape.quadraticCurveTo(-0.25, 0.032, -0.22, -0.048);
    } else {
      hShape.moveTo(0.22, -0.048);
      hShape.lineTo(-0.18, -0.036);
      hShape.quadraticCurveTo(-0.24, -0.015, -0.22, 0.052);
      hShape.lineTo(0.18, 0.062);
      hShape.quadraticCurveTo(0.25, 0.032, 0.22, -0.048);
    }
    const hHousing = new THREE.Mesh(
      new THREE.ExtrudeGeometry(hShape, { depth: 0.022, bevelEnabled: false }),
      glossBlack
    );
    headGroup.add(hHousing);

    for (const rx of [-0.08, 0.075]) {
      const ringPts = [
        new THREE.Vector3(rx - 0.056, 0.028, 0.026),
        new THREE.Vector3(rx - 0.054, -0.018, 0.026),
        new THREE.Vector3(rx - 0.028, -0.036, 0.026),
        new THREE.Vector3(rx + 0.028, -0.036, 0.026),
        new THREE.Vector3(rx + 0.054, -0.018, 0.026),
        new THREE.Vector3(rx + 0.056, 0.028, 0.026),
      ];
      const uTube = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ringPts), 16, 0.007, 6, false),
        headlightMat
      );
      headGroup.add(uTube);

      const proj = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 10), headlightCoreMat);
      proj.scale.set(1, 0.85, 0.35);
      proj.position.set(rx, 0.006, 0.026);
      headGroup.add(proj);
    }

    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.012, 0.010), headlightMat);
    brow.position.set(side * 0.01, 0.048, 0.026);
    headGroup.add(brow);

    const amb = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.024, 0.010), mats.amber);
    amb.position.set(side * 0.19, 0.018, 0.026);
    headGroup.add(amb);

    // 3. Flush Corner Lower Honeycomb Air Intakes (NO bulky protruding fang wedges!)
    const intakeBack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.018), honeycombMat);
    intakeBack.position.set(side * 0.63, 0.365, 2.262);
    intakeBack.rotation.y = side * 0.16;
    bodyGroup.add(intakeBack);

    const sBar = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.018, 0.024), glossBlack);
    sBar.position.set(side * 0.63, 0.375, 2.268);
    sBar.rotation.y = side * 0.16;
    bodyGroup.add(sBar);
  }

  // Crisp flush M5 badge on right kidney grille
  const frontM5 = new THREE.Mesh(
    new THREE.PlaneGeometry(0.105, 0.040),
    new THREE.MeshBasicMaterial({ map: m5BadgeTex, transparent: true })
  );
  frontM5.position.set(-0.30, 0.655, 2.288);
  frontM5.rotation.y = -0.07;
  bodyGroup.add(frontM5);

  // Flush wide central lower honeycomb mouth + clean radar sensor disc
  const centerIntake = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.165, 0.018), honeycombMat);
  centerIntake.position.set(0, 0.355, 2.278);
  bodyGroup.add(centerIntake);

  const radarDome = new THREE.Mesh(
    new THREE.CylinderGeometry(0.048, 0.048, 0.020, 16).rotateX(Math.PI / 2),
    glossBlack
  );
  radarDome.position.set(0, 0.355, 2.285);
  bodyGroup.add(radarDome);

  // Subtle tucked lower front aero chin strip (flush under nose!)
  const frontLipEdge = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.024, 0.10), glossBlack);
  frontLipEdge.position.set(0, 0.245, 2.23);
  bodyGroup.add(frontLipEdge);

  // --- FLUSH REAR FASCIA (slim L-shaped LEDs + recessed diffuser + quad exhaust tips) ---
  const rearDiffuser = new THREE.Mesh(new THREE.BoxGeometry(1.60, 0.145, 0.032), glossBlack);
  rearDiffuser.position.set(0, 0.33, -2.232);
  bodyGroup.add(rearDiffuser);

  for (const fx of [-0.24, -0.08, 0.08, 0.24]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.12, 0.038), mats.darkTrim);
    fin.position.set(fx, 0.325, -2.24);
    bodyGroup.add(fin);
  }

  // Quad M5 exhaust tips tucked neatly into rear diffuser
  for (const ex of [-0.62, -0.49, 0.49, 0.62]) {
    const tip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.045, 0.16, 16).rotateX(Math.PI / 2),
      mats.chrome
    );
    tip.position.set(ex, 0.315, -2.25);
    bodyGroup.add(tip);
    const bore = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, 0.02, 12).rotateX(Math.PI / 2),
      mats.darkTrim
    );
    bore.position.set(ex, 0.315, -2.325);
    bodyGroup.add(bore);
  }

  // Flush rear BMW roundel & M5 badge
  const rearRoundel = new THREE.Mesh(
    new THREE.CircleGeometry(0.040, 20),
    new THREE.MeshBasicMaterial({ map: roundelTex })
  );
  rearRoundel.position.set(0, 0.805, -2.248);
  rearRoundel.rotation.y = Math.PI;
  bodyGroup.add(rearRoundel);

  const rearM5 = new THREE.Mesh(
    new THREE.PlaneGeometry(0.145, 0.055),
    new THREE.MeshBasicMaterial({ map: m5BadgeTex, transparent: true })
  );
  rearM5.position.set(-0.54, 0.812, -2.248);
  rearM5.rotation.y = Math.PI;
  bodyGroup.add(rearM5);

  // Flush wide L-shaped 3D glowing red LED taillights
  for (const side of [-1, 1]) {
    const tHouse = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.14, 0.022), glossBlack);
    tHouse.position.set(side * 0.59, 0.725, -2.242);
    bodyGroup.add(tHouse);

    const ledMain = new THREE.Mesh(new THREE.BoxGeometry(0.49, 0.048, 0.026), taillightMat);
    ledMain.position.set(side * 0.59, 0.748, -2.246);
    bodyGroup.add(ledMain);

    const ledLow = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.022, 0.026), taillightMat);
    ledLow.position.set(side * 0.61, 0.69, -2.246);
    bodyGroup.add(ledLow);

    const ledHook = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.108, 0.026), taillightMat);
    ledHook.position.set(side * 0.79, 0.718, -2.244);
    bodyGroup.add(ledHook);

    const rev = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.026, 0.026), reverseMat);
    rev.position.set(side * 0.48, 0.712, -2.247);
    bodyGroup.add(rev);
  }

  // Front & Rear Azerbaijani License Plates (flush!)
  const plateMaterials: THREE.MeshBasicMaterial[] = [];
  const plateTexture = createPlateTexture(plateText, maxAnisotropy);
  const makePlateMesh = (): THREE.Mesh => {
    const pm = new THREE.MeshBasicMaterial({ map: plateTexture });
    plateMaterials.push(pm);
    return new THREE.Mesh(new THREE.PlaneGeometry(0.50, 0.114), pm);
  };

  const rearPlate = makePlateMesh();
  rearPlate.position.set(0, 0.67, -2.254);
  rearPlate.rotation.y = Math.PI;
  bodyGroup.add(rearPlate);

  const frontPlate = makePlateMesh();
  frontPlate.position.set(0, 0.478, 2.292);
  bodyGroup.add(frontPlate);

  // Low ground headlight pools
  const headlightBeams: THREE.Mesh[] = [];
  if (isPlayer) {
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xe6f2ff,
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    for (const side of [-1, 1]) {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(1.65, 13.5), beamMat);
      strip.rotation.x = -Math.PI / 2;
      strip.position.set(side * 0.62, 0.06, 9.1);
      bodyGroup.add(strip);
      headlightBeams.push(strip);
    }
  }

  let headlightSpot: THREE.SpotLight | null = null;
  if (isPlayer && !isSoftwareGl) {
    headlightSpot = new THREE.SpotLight(0xeef6ff, 15, 62, Math.PI * 0.23, 0.70, 1.45);
    headlightSpot.position.set(0, 0.78, 2.50);
    headlightSpot.target.position.set(0, 0.0, 29);
    bodyGroup.add(headlightSpot);
    bodyGroup.add(headlightSpot.target);
  }

  // 4 Flush Staggered 20" M Competition Wheels
  const wheelRadius = 0.35;
  const wheelWidth = 0.26;
  const trackHalf = 0.83;
  const frontWheelPivots: THREE.Group[] = [];
  const wheelsSpin: THREE.Object3D[] = [];
  const wheelPositions: Array<{ x: number; z: number; front: boolean }> = [
    { x: trackHalf, z: 1.42, front: true },
    { x: -trackHalf, z: 1.42, front: true },
    { x: trackHalf + 0.015, z: -1.38, front: false },
    { x: -(trackHalf + 0.015), z: -1.38, front: false },
  ];

  for (const wp of wheelPositions) {
    const pivot = new THREE.Group();
    pivot.position.set(wp.x, wheelRadius, wp.z);
    const wheelMesh = buildF90Wheel(wheelRadius, wheelWidth, mats, roundelTex);
    pivot.add(wheelMesh);
    root.add(pivot);
    wheelsSpin.push(wheelMesh);
    if (wp.front) frontWheelPivots.push(pivot);
  }

  let currentPlateTex: THREE.CanvasTexture | null = plateTexture;
  const headlightMats = [headlightMat, headlightCoreMat];
  const taillightMats = [taillightMat];
  const reverseMats = [reverseMat];

  return {
    root,
    bodyGroup,
    model: 'f90',
    paintMat,
    frontWheelPivots,
    wheelsSpin,
    steeringWheel,
    speedNeedle,
    tachoNeedle,
    headlightMats,
    taillightMats,
    reverseMats,
    headlightBeams,
    headlightSpot,
    plateMaterials,
    plateTexture: currentPlateTex,
    cockpitAnchor,
    exhaustTipWorldPos: new THREE.Vector3(-0.56, 0.315, -2.35),
    setPaint: (nextPaintId: string) => {
      const sw = getPaintSwatch(nextPaintId);
      paintMat.color.set(sw.hex);
      paintMat.metalness = Math.max(0.62, sw.metalness);
      paintMat.roughness = Math.min(0.18, sw.roughness);
    },
    setPlate: (nextPlate: string, maxAniso: number) => {
      const nextTex = createPlateTexture(nextPlate, maxAniso);
      for (const pm of plateMaterials) {
        pm.map = nextTex;
        pm.needsUpdate = true;
      }
      if (currentPlateTex) currentPlateTex.dispose();
      currentPlateTex = nextTex;
    },
    setLights: (headlightsOn: boolean, braking: boolean, reversing: boolean) => {
      headlightMat.emissiveIntensity = headlightsOn ? 2.8 : 0.45;
      headlightCoreMat.emissiveIntensity = headlightsOn ? 3.6 : 0.25;
      for (const tm of taillightMats) tm.emissiveIntensity = braking ? 3.4 : headlightsOn ? 1.5 : 0.35;
      for (const rm of reverseMats) rm.emissiveIntensity = reversing ? 2.0 : 0.0;
      for (const b of headlightBeams) b.visible = headlightsOn;
      if (headlightSpot) headlightSpot.intensity = headlightsOn ? 15 : 0;
    },
    dispose: () => {
      if (currentPlateTex) currentPlateTex.dispose();
      roundelTex.dispose();
      honeycombTex.dispose();
      m5BadgeTex.dispose();
      iDriveTex.dispose();
      paintMat.dispose();
      glossBlack.dispose();
      carbonRoofMat.dispose();
      honeycombMat.dispose();
      ambientLightMat.dispose();
      aluminumMat.dispose();
      mGlowMat.dispose();
      mBtnMat.dispose();
      Object.values(mats).forEach((m) => m.dispose());
      headlightMat.dispose();
      headlightCoreMat.dispose();
      taillightMat.dispose();
      reverseMat.dispose();
      root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          (obj as THREE.Mesh).geometry.dispose();
        }
      });
    },
  };
}

export function buildVazCar(
  model: CarModelId,
  paintId: string,
  plateText: string,
  textures: TextureBundle,
  maxAnisotropy: number,
  options: { isPlayer?: boolean; isSoftwareGl?: boolean } = {}
): CarRig {
  if (model === 'f90') {
    return buildF90Car(paintId, plateText, textures, maxAnisotropy, options);
  }
  const isPlayer = options.isPlayer ?? false;
  const isSoftwareGl = options.isSoftwareGl ?? false;

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const initialPaint = getPaintSwatch(paintId);
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(initialPaint.hex),
    metalness: initialPaint.metalness,
    roughness: initialPaint.roughness,
    clearcoat: 0.92,
    clearcoatRoughness: 0.12,
  });

  const mats: SharedCarMaterials = {
    chrome: new THREE.MeshStandardMaterial({
      color: 0xe6e8ec,
      metalness: 0.95,
      roughness: 0.14,
    }),
    darkTrim: new THREE.MeshStandardMaterial({
      color: 0x1a1a1f,
      metalness: 0.18,
      roughness: 0.68,
    }),
    rubber: new THREE.MeshStandardMaterial({
      color: 0x18181b,
      metalness: 0.05,
      roughness: 0.88,
    }),
    glass: new THREE.MeshPhysicalMaterial({
      color: 0x1c2536,
      metalness: 0.1,
      roughness: 0.06,
      transparent: true,
      opacity: isPlayer ? 0.42 : 0.66,
      depthWrite: false,
      clearcoat: 1,
      side: THREE.DoubleSide,
    }),
    interior: new THREE.MeshStandardMaterial({
      color: 0x1c191c,
      metalness: 0.08,
      roughness: 0.84,
    }),
    seat: new THREE.MeshStandardMaterial({
      color: 0x2f2523,
      metalness: 0.04,
      roughness: 0.9,
    }),
    rimSteel: new THREE.MeshStandardMaterial({
      color: 0xc2c5ca,
      metalness: 0.82,
      roughness: 0.28,
    }),
    rimDark: new THREE.MeshStandardMaterial({
      color: 0x26282e,
      metalness: 0.55,
      roughness: 0.42,
    }),
    amber: new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xaa5500,
      emissiveIntensity: 0.5,
      roughness: 0.25,
    }),
  };

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff8e6,
    emissive: 0xffe4ad,
    emissiveIntensity: 1.6,
    roughness: 0.15,
    metalness: 0.1,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xdc2626,
    emissiveIntensity: 0.9,
    roughness: 0.22,
  });
  const reverseMat = new THREE.MeshStandardMaterial({
    color: 0xe8e8e8,
    emissive: 0xffffff,
    emissiveIntensity: 0.0,
    roughness: 0.25,
  });

  const headlightMats = [headlightMat];
  const taillightMats = [taillightMat];
  const reverseMats = [reverseMat];

  // Soft radial contact shadow grounded beneath chassis
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(2.35, 4.95),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.03;
  root.add(shadowPlane);

  // Underbody chassis floor (solid dark slab so looking under shows solid bottom)
  const floor = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.14, 3.84), mats.darkTrim);
  floor.position.set(0, 0.36, 0.0);
  floor.castShadow = true;
  bodyGroup.add(floor);

  // Wheel well inner dark arches
  for (const wz of [1.22, -1.20]) {
    const well = new THREE.Mesh(
      new THREE.CylinderGeometry(0.355, 0.355, 1.54, 16).rotateZ(Math.PI / 2),
      mats.darkTrim
    );
    well.position.set(0, 0.32, wz);
    bodyGroup.add(well);
  }

  // Extruded lower body flanks + painted outer shell
  // Build lower body, hood, trunk, and hollow greenhouse cleanly so cockpit camera works inside!
  const lowerBodyH = model === '2107' ? 0.54 : 0.51;
  const lowerBodyY = model === '2107' ? 0.58 : 0.59;
  const lowerMain = new THREE.Mesh(
    new THREE.BoxGeometry(1.62, lowerBodyH, 4.02),
    paintMat
  );
  lowerMain.position.set(0, lowerBodyY, 0.01);
  lowerMain.castShadow = true;
  lowerMain.receiveShadow = true;
  bodyGroup.add(lowerMain);

  // Slight sculpted side bevel/beltline shoulder
  const shoulderShape = createSideProfileShape(model);
  // Keep side profile purely as thin outer door skins so interior cabin stays open!
  const flankL = new THREE.Mesh(new THREE.BoxGeometry(0.055, lowerBodyH + 0.04, 4.06), paintMat);
  flankL.position.set(0.805, lowerBodyY + 0.02, 0.01);
  flankL.castShadow = true;
  bodyGroup.add(flankL);
  const flankR = flankL.clone();
  flankR.position.x = -0.805;
  bodyGroup.add(flankR);
  // Suppress unused variable while keeping helper ready
  void shoulderShape;

  // Raised center hood bulge (iconic subtle crease on 06, sharper raised nose on 07)
  const hoodCreaseW = model === '2107' ? 0.86 : 0.72;
  const hoodCrease = new THREE.Mesh(
    new THREE.BoxGeometry(hoodCreaseW, 0.055, 1.32),
    paintMat
  );
  hoodCrease.position.set(0, model === '2107' ? 0.87 : 0.86, 1.30);
  hoodCrease.rotation.x = 0.025;
  hoodCrease.castShadow = true;
  bodyGroup.add(hoodCrease);

  // Slightly raised trunk lid surface
  const trunkLid = new THREE.Mesh(new THREE.BoxGeometry(1.50, 0.05, 0.78), paintMat);
  trunkLid.position.set(0, model === '2107' ? 0.87 : 0.85, -1.62);
  trunkLid.rotation.x = -0.025;
  trunkLid.castShadow = true;
  bodyGroup.add(trunkLid);

  // Roof panel (thin, elevated above hollow interior)
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.075, 1.36), paintMat);
  roof.position.set(0, 1.38, -0.24);
  roof.castShadow = true;
  roof.receiveShadow = true;
  bodyGroup.add(roof);

  // Roof rain gutter trim
  for (const side of [-1, 1]) {
    const gutter = new THREE.Mesh(
      new THREE.BoxGeometry(0.025, 0.025, 1.40),
      model === '2106' ? mats.chrome : mats.darkTrim
    );
    gutter.position.set(side * 0.72, 1.36, -0.24);
    bodyGroup.add(gutter);
  }

  // Hollow Greenhouse Pillars (A, B, C pillars)
  const pillarMat = model === '2106' ? paintMat : paintMat;
  for (const side of [-1, 1]) {
    // A-pillar (front windshield frame)
    const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.59, 0.07), pillarMat);
    aPillar.position.set(side * 0.70, 1.13, 0.56);
    aPillar.rotation.x = -0.58;
    aPillar.rotation.z = side * 0.12;
    bodyGroup.add(aPillar);

    // B-pillar (center door frame)
    const bPillar = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 0.50, 0.075),
      model === '2107' ? mats.darkTrim : pillarMat
    );
    bPillar.position.set(side * 0.72, 1.12, -0.18);
    bPillar.rotation.z = side * 0.12;
    bodyGroup.add(bPillar);

    // C-pillar (thick classic Soviet rear pillar)
    const cPillar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.58, 0.24), pillarMat);
    cPillar.position.set(side * 0.69, 1.13, -1.04);
    cPillar.rotation.x = 0.54;
    cPillar.rotation.z = side * 0.12;
    bodyGroup.add(cPillar);

    // Window trim molding along beltline
    const beltTrim = new THREE.Mesh(
      new THREE.BoxGeometry(0.03, 0.028, 1.88),
      model === '2106' ? mats.chrome : mats.darkTrim
    );
    beltTrim.position.set(side * 0.79, 0.875, -0.22);
    bodyGroup.add(beltTrim);

    // Door side molding strip
    const sideStrip = new THREE.Mesh(
      new THREE.BoxGeometry(0.032, model === '2106' ? 0.03 : 0.055, 3.84),
      model === '2106' ? mats.chrome : mats.darkTrim
    );
    sideStrip.position.set(side * 0.835, model === '2106' ? 0.64 : 0.50, 0.0);
    bodyGroup.add(sideStrip);

    // Door handles (front & rear)
    for (const hz of [0.10, -0.78]) {
      const handle = new THREE.Mesh(
        new THREE.BoxGeometry(0.04, 0.036, 0.15),
        model === '2106' ? mats.chrome : mats.darkTrim
      );
      handle.position.set(side * 0.835, 0.78, hz);
      bodyGroup.add(handle);
    }

    // Side mirrors
    const mirrorArm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.025, 0.03), model === '2106' ? mats.chrome : mats.darkTrim);
    mirrorArm.position.set(side * 0.86, 0.94, 0.44);
    bodyGroup.add(mirrorArm);
    const mirrorHead = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.095, 0.07),
      model === '2106' ? mats.chrome : mats.darkTrim
    );
    mirrorHead.position.set(side * 0.93, 0.96, 0.42);
    bodyGroup.add(mirrorHead);
  }

  // Transparent glass panes (renderOrder ensures crisp interior visibility)
  const windshield = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 0.62), mats.glass);
  windshield.position.set(0, 1.13, 0.57);
  windshield.rotation.x = -0.58;
  windshield.renderOrder = 3;
  bodyGroup.add(windshield);

  const rearGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.34, 0.60), mats.glass);
  rearGlass.position.set(0, 1.13, -1.04);
  rearGlass.rotation.x = 0.54;
  rearGlass.renderOrder = 3;
  bodyGroup.add(rearGlass);

  for (const side of [-1, 1]) {
    const sideGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.56, 0.46), mats.glass);
    sideGlass.position.set(side * 0.735, 1.12, -0.22);
    sideGlass.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    sideGlass.renderOrder = 3;
    bodyGroup.add(sideGlass);
  }

  // Interior Cabin (visible through glass & in Cockpit Camera!)
  const interiorGroup = new THREE.Group();
  bodyGroup.add(interiorGroup);

  // Dashboard main block
  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.24, 0.44), mats.interior);
  dash.position.set(0, 0.80, 0.48);
  interiorGroup.add(dash);

  // Dash trim strip (woodgrain tone for 2106, dark charcoal for 2107)
  const dashTrim = new THREE.Mesh(
    new THREE.BoxGeometry(1.38, 0.055, 0.04),
    new THREE.MeshStandardMaterial({
      color: model === '2106' ? 0x6e4327 : 0x24242a,
      roughness: model === '2106' ? 0.42 : 0.72,
    })
  );
  dashTrim.position.set(0, 0.80, 0.27);
  interiorGroup.add(dashTrim);

  // Instrument cluster bezel on LEFT (+X) side (LHD Baku Lada!)
  const clusterCowl = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.14), mats.darkTrim);
  clusterCowl.position.set(0.36, 0.90, 0.34);
  interiorGroup.add(clusterCowl);

  // Speedometer dial (left) & Tachometer dial (right) facing driver (-Z)
  const dialGeo = new THREE.CircleGeometry(0.052, 20);
  const speedDial = new THREE.Mesh(
    dialGeo,
    new THREE.MeshBasicMaterial({ map: textures.speedoGauge })
  );
  speedDial.position.set(0.43, 0.895, 0.268);
  speedDial.rotation.y = Math.PI;
  interiorGroup.add(speedDial);

  const tachoDial = new THREE.Mesh(
    dialGeo,
    new THREE.MeshBasicMaterial({ map: textures.tachoGauge })
  );
  tachoDial.position.set(0.29, 0.895, 0.268);
  tachoDial.rotation.y = Math.PI;
  interiorGroup.add(tachoDial);

  // Live gauge needles
  const needleGeo = new THREE.BoxGeometry(0.005, 0.042, 0.005);
  needleGeo.translate(0, 0.017, 0);
  const needleMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });

  const speedNeedle = new THREE.Group();
  speedNeedle.position.set(0.43, 0.895, 0.262);
  speedNeedle.add(new THREE.Mesh(needleGeo, needleMat));
  interiorGroup.add(speedNeedle);

  const tachoNeedle = new THREE.Group();
  tachoNeedle.position.set(0.29, 0.895, 0.262);
  tachoNeedle.add(new THREE.Mesh(needleGeo, needleMat));
  interiorGroup.add(tachoNeedle);

  // Steering Wheel Assembly (turns with steering!)
  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(0.36, 0.83, 0.14);
  steeringWheel.rotation.x = 0.34;
  const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.018, 10, 24), mats.darkTrim);
  steeringWheel.add(wheelRim);
  const wheelHub = new THREE.Mesh(
    new THREE.CylinderGeometry(0.042, 0.042, 0.04, 14).rotateX(Math.PI / 2),
    mats.darkTrim
  );
  steeringWheel.add(wheelHub);
  // 3 classic spokes
  for (const ang of [Math.PI * 0.5, Math.PI * 1.18, Math.PI * 1.82]) {
    const spoke = new THREE.Mesh(
      new THREE.BoxGeometry(0.024, 0.14, 0.016),
      model === '2106' ? mats.chrome : mats.darkTrim
    );
    spoke.position.set(Math.cos(ang) * 0.075, Math.sin(ang) * 0.075, 0);
    spoke.rotation.z = ang - Math.PI / 2;
    steeringWheel.add(spoke);
  }
  interiorGroup.add(steeringWheel);

  // Steering column shaft
  const colShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.028, 0.24, 10).rotateX(Math.PI / 2 + 0.34),
    mats.darkTrim
  );
  colShaft.position.set(0.36, 0.84, 0.26);
  interiorGroup.add(colShaft);

  // Seats (front left/right + rear bench)
  for (const sx of [-0.36, 0.36]) {
    const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.14, 0.50), mats.seat);
    cushion.position.set(sx, 0.48, -0.05);
    interiorGroup.add(cushion);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.48, 0.14), mats.seat);
    back.position.set(sx, 0.74, -0.28);
    back.rotation.x = -0.18;
    interiorGroup.add(back);
    const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.10), mats.seat);
    headrest.position.set(sx, 1.03, -0.34);
    interiorGroup.add(headrest);
  }
  const rearBench = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.42, 0.24), mats.seat);
  rearBench.position.set(0, 0.74, -0.84);
  interiorGroup.add(rearBench);

  // Simple driver silhouette (visible from outside & chase view through rear window, hidden in cockpit)
  const rearview = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.055, 0.025), mats.darkTrim);
  rearview.position.set(0, 1.24, 0.36);
  interiorGroup.add(rearview);

  // Cockpit anchor (eye point inside driver's seat looking over hood + gauges)
  const cockpitAnchor = new THREE.Object3D();
  cockpitAnchor.position.set(0.36, 1.09, -0.18);
  bodyGroup.add(cockpitAnchor);

  // --- FRONT & REAR SIGNATURE FASCIA (Distinct 2106 vs 2107!) ---
  const plateMaterials: THREE.MeshBasicMaterial[] = [];
  const plateTexture = createPlateTexture(plateText, maxAnisotropy);

  const makePlateMesh = (): THREE.Mesh => {
    const pm = new THREE.MeshBasicMaterial({ map: plateTexture });
    plateMaterials.push(pm);
    return new THREE.Mesh(new THREE.PlaneGeometry(0.50, 0.125), pm);
  };

  if (model === '2106') {
    // 2106 Front Grille: wide black backing + horizontal chrome slats + 4 ROUND HEADLIGHTS!
    const grilleBack = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.26, 0.06), mats.darkTrim);
    grilleBack.position.set(0, 0.65, 2.02);
    bodyGroup.add(grilleBack);

    // Chrome surround bezel
    const bezelTop = new THREE.Mesh(new THREE.BoxGeometry(1.50, 0.025, 0.08), mats.chrome);
    bezelTop.position.set(0, 0.785, 2.025);
    bodyGroup.add(bezelTop);
    const bezelBot = bezelTop.clone();
    bezelBot.position.y = 0.515;
    bodyGroup.add(bezelBot);

    // Center horizontal chrome grille bars
    for (const gy of [0.60, 0.65, 0.70]) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.018, 0.04), mats.chrome);
      slat.position.set(0, gy, 2.045);
      bodyGroup.add(slat);
    }

    // Center red VAZ badge
    const badge = new THREE.Mesh(
      new THREE.BoxGeometry(0.065, 0.09, 0.045),
      new THREE.MeshStandardMaterial({ color: 0xaa2024, roughness: 0.3 })
    );
    badge.position.set(0, 0.65, 2.055);
    bodyGroup.add(badge);

    // ICONIC 4 ROUND HEADLIGHTS (2 on each side inside rectangular chrome pods!)
    const lampXs = [-0.60, -0.39, 0.39, 0.60];
    for (const side of [-1, 1]) {
      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.05), mats.chrome);
      pod.position.set(side * 0.495, 0.65, 2.035);
      bodyGroup.add(pod);
      const podInner = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.19, 0.052), mats.darkTrim);
      podInner.position.set(side * 0.495, 0.65, 2.038);
      bodyGroup.add(podInner);
    }
    const roundGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.04, 18).rotateX(Math.PI / 2);
    const ringGeo = new THREE.TorusGeometry(0.083, 0.011, 8, 18);
    for (const lx of lampXs) {
      const lens = new THREE.Mesh(roundGeo, headlightMat);
      lens.position.set(lx, 0.65, 2.055);
      bodyGroup.add(lens);
      const ring = new THREE.Mesh(ringGeo, mats.chrome);
      ring.position.set(lx, 0.65, 2.072);
      bodyGroup.add(ring);
    }

    // Classic amber front parking/turn lamps below grille
    for (const side of [-1, 1]) {
      const turn = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.055, 0.04), mats.amber);
      turn.position.set(side * 0.62, 0.48, 2.03);
      bodyGroup.add(turn);
    }

    // Chrome front bumper with rubber over-riders
    const fBumper = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.11, 0.14), mats.chrome);
    fBumper.position.set(0, 0.40, 2.08);
    fBumper.castShadow = true;
    bodyGroup.add(fBumper);
    for (const bx of [-0.42, 0.42]) {
      const ov = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.16, 0.08), mats.rubber);
      ov.position.set(bx, 0.41, 2.15);
      bodyGroup.add(ov);
    }

    // 2106 Rear bumper + classic wide rectangular taillights
    const rBumper = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.11, 0.14), mats.chrome);
    rBumper.position.set(0, 0.40, -2.07);
    rBumper.castShadow = true;
    bodyGroup.add(rBumper);
    for (const bx of [-0.42, 0.42]) {
      const ov = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.16, 0.08), mats.rubber);
      ov.position.set(bx, 0.41, -2.14);
      bodyGroup.add(ov);
    }

    // Classic 2106 twin-segment wide horizontal rear taillights
    for (const side of [-1, 1]) {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.15, 0.05), mats.chrome);
      frame.position.set(side * 0.54, 0.63, -2.01);
      bodyGroup.add(frame);

      const redL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.11, 0.055), taillightMat);
      redL.position.set(side * 0.45, 0.63, -2.018);
      bodyGroup.add(redL);

      const ambL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.055), mats.amber);
      ambL.position.set(side * 0.63, 0.63, -2.018);
      bodyGroup.add(ambL);

      const revL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.11, 0.055), reverseMat);
      revL.position.set(side * 0.72, 0.63, -2.018);
      bodyGroup.add(revL);
    }
  } else {
    // 2107 FRONT: Signature tall protruding VERTICAL-SLAT CHROME "MERCEDES" GRILLE + large rectangular headlights!
    const grilleHousing = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.34, 0.10), mats.chrome);
    grilleHousing.position.set(0, 0.68, 2.06);
    bodyGroup.add(grilleHousing);

    const grilleVoid = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.28, 0.09), mats.darkTrim);
    grilleVoid.position.set(0, 0.68, 2.075);
    bodyGroup.add(grilleVoid);

    // Tall vertical chrome radiator slats (unmistakable 2107!)
    for (let i = -4; i <= 4; i++) {
      const slat = new THREE.Mesh(
        new THREE.BoxGeometry(i === 0 ? 0.028 : 0.015, 0.28, 0.03),
        mats.chrome
      );
      slat.position.set(i * 0.062, 0.68, 2.112);
      bodyGroup.add(slat);
    }
    // Red vertical center emblem badge
    const badge07 = new THREE.Mesh(
      new THREE.BoxGeometry(0.055, 0.08, 0.03),
      new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.28 })
    );
    badge07.position.set(0, 0.69, 2.125);
    bodyGroup.add(badge07);

    // Large rectangular 2107 glass headlights + amber outer corners
    for (const side of [-1, 1]) {
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.20, 0.06), headlightMat);
      head.position.set(side * 0.50, 0.67, 2.03);
      bodyGroup.add(head);

      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.23, 0.03), mats.darkTrim);
      frame.position.set(side * 0.55, 0.67, 2.012);
      bodyGroup.add(frame);

      const amber = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.20, 0.06), mats.amber);
      amber.position.set(side * 0.72, 0.67, 2.025);
      bodyGroup.add(amber);
    }

    // Modern flush 2107 bumpers (black rubber molding + chrome top strip)
    const fBumper = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.14, 0.16), mats.darkTrim);
    fBumper.position.set(0, 0.39, 2.09);
    fBumper.castShadow = true;
    bodyGroup.add(fBumper);
    const fStrip = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.04, 0.03), mats.chrome);
    fStrip.position.set(0, 0.44, 2.16);
    bodyGroup.add(fStrip);

    const rBumper = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.14, 0.16), mats.darkTrim);
    rBumper.position.set(0, 0.39, -2.09);
    rBumper.castShadow = true;
    bodyGroup.add(rBumper);
    const rStrip = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.04, 0.03), mats.chrome);
    rStrip.position.set(0, 0.44, -2.16);
    bodyGroup.add(rStrip);

    // ICONIC 2107 LARGE STACKED REAR TAILLIGHTS!
    for (const side of [-1, 1]) {
      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.05), mats.darkTrim);
      housing.position.set(side * 0.56, 0.67, -2.01);
      bodyGroup.add(housing);

      // Top red brake bar
      const redTop = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.10, 0.058), taillightMat);
      redTop.position.set(side * 0.56, 0.72, -2.016);
      bodyGroup.add(redTop);

      // Bottom split amber + reverse
      const ambBot = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.08, 0.058), mats.amber);
      ambBot.position.set(side * 0.65, 0.62, -2.016);
      bodyGroup.add(ambBot);

      const revBot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.058), reverseMat);
      revBot.position.set(side * 0.46, 0.62, -2.016);
      bodyGroup.add(revBot);
    }

    // Subtle dark rear deck trim panel connecting lights
    const deckStrip = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.10, 0.03), mats.darkTrim);
    deckStrip.position.set(0, 0.64, -2.01);
    bodyGroup.add(deckStrip);
  }

  // Front & Rear Azerbaijani License Plates
  const rearPlate = makePlateMesh();
  rearPlate.position.set(0, 0.59, -2.028);
  rearPlate.rotation.y = Math.PI;
  bodyGroup.add(rearPlate);

  const frontPlate = makePlateMesh();
  frontPlate.position.set(0, 0.39, model === '2107' ? 2.18 : 2.16);
  bodyGroup.add(frontPlate);

  // Rear exhaust pipe (classic single chrome tip on right rear = -X)
  const exhaust = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.035, 0.24, 12).rotateX(Math.PI / 2),
    mats.chrome
  );
  exhaust.position.set(-0.46, 0.26, -2.08);
  bodyGroup.add(exhaust);

  // Subtle low ground headlight light pools ahead of bumper (never obscuring roof or camera!)
  const headlightBeams: THREE.Mesh[] = [];
  if (isPlayer) {
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xffe4a8,
      transparent: true,
      opacity: 0.11,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    for (const side of [-1, 1]) {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 11.0), beamMat);
      strip.rotation.x = -Math.PI / 2;
      strip.position.set(side * 0.56, 0.06, 7.65);
      bodyGroup.add(strip);
      headlightBeams.push(strip);
    }
  }

  // Optional player SpotLight positioned clearly ahead of hood so paint never blows out white
  let headlightSpot: THREE.SpotLight | null = null;
  if (isPlayer && !isSoftwareGl) {
    headlightSpot = new THREE.SpotLight(0xffe6b3, 12, 52, Math.PI * 0.22, 0.72, 1.5);
    headlightSpot.position.set(0, 0.78, 2.25);
    headlightSpot.target.position.set(0, 0.0, 24);
    bodyGroup.add(headlightSpot);
    bodyGroup.add(headlightSpot.target);
  }

  // 4 Wheels (Front pivot + spin)
  const wheelRadius = model === '2107' ? 0.305 : 0.315;
  const wheelWidth = 0.20;
  const trackHalf = 0.75;
  const frontWheelPivots: THREE.Group[] = [];
  const wheelsSpin: THREE.Object3D[] = [];

  const wheelPositions: Array<{ x: number; z: number; front: boolean }> = [
    { x: trackHalf, z: 1.22, front: true },
    { x: -trackHalf, z: 1.22, front: true },
    { x: trackHalf, z: -1.20, front: false },
    { x: -trackHalf, z: -1.20, front: false },
  ];

  for (const wp of wheelPositions) {
    const pivot = new THREE.Group();
    pivot.position.set(wp.x, wheelRadius, wp.z);
    const wheelMesh = buildWheel(wheelRadius, wheelWidth, mats, model);
    pivot.add(wheelMesh);
    root.add(pivot);
    wheelsSpin.push(wheelMesh);
    if (wp.front) {
      frontWheelPivots.push(pivot);
    }
  }

  let currentPlateTex: THREE.CanvasTexture | null = plateTexture;

  return {
    root,
    bodyGroup,
    model,
    paintMat,
    frontWheelPivots,
    wheelsSpin,
    steeringWheel,
    speedNeedle,
    tachoNeedle,
    headlightMats,
    taillightMats,
    reverseMats,
    headlightBeams,
    headlightSpot,
    plateMaterials,
    plateTexture: currentPlateTex,
    cockpitAnchor,
    exhaustTipWorldPos: new THREE.Vector3(-0.46, 0.26, -2.2),
    setPaint: (nextPaintId: string) => {
      const sw = getPaintSwatch(nextPaintId);
      paintMat.color.set(sw.hex);
      paintMat.metalness = sw.metalness;
      paintMat.roughness = sw.roughness;
    },
    setPlate: (nextPlate: string, maxAniso: number) => {
      const nextTex = createPlateTexture(nextPlate, maxAniso);
      for (const pm of plateMaterials) {
        pm.map = nextTex;
        pm.needsUpdate = true;
      }
      if (currentPlateTex) {
        currentPlateTex.dispose();
      }
      currentPlateTex = nextTex;
    },
    setLights: (headlightsOn: boolean, braking: boolean, reversing: boolean) => {
      for (const hm of headlightMats) {
        hm.emissiveIntensity = headlightsOn ? 2.4 : 0.25;
      }
      for (const tm of taillightMats) {
        tm.emissiveIntensity = braking ? 2.8 : headlightsOn ? 1.15 : 0.3;
      }
      for (const rm of reverseMats) {
        rm.emissiveIntensity = reversing ? 1.8 : 0.0;
      }
      for (const b of headlightBeams) {
        b.visible = headlightsOn;
      }
      if (headlightSpot) {
        headlightSpot.intensity = headlightsOn ? 22 : 0;
      }
    },
    dispose: () => {
      if (currentPlateTex) {
        currentPlateTex.dispose();
      }
      paintMat.dispose();
      Object.values(mats).forEach((m) => m.dispose());
      headlightMat.dispose();
      taillightMat.dispose();
      reverseMat.dispose();
      root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          (obj as THREE.Mesh).geometry.dispose();
        }
      });
    },
  };
}
