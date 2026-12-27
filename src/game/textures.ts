import * as THREE from 'three';
import type { TimeMode } from './types';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  options: {
    srgb?: boolean;
    repeatX?: number;
    repeatY?: number;
    anisotropy?: number;
    wrap?: boolean;
  } = {}
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = options.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  if (options.wrap !== false) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  } else {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  if (options.repeatX || options.repeatY) {
    tex.repeat.set(options.repeatX ?? 1, options.repeatY ?? 1);
  }
  if (options.anisotropy) {
    tex.anisotropy = options.anisotropy;
  }
  tex.needsUpdate = true;
  return tex;
}

export interface TextureBundle {
  asphaltMap: THREE.CanvasTexture;
  asphaltRoughness: THREE.CanvasTexture;
  sideRoadMap: THREE.CanvasTexture;
  cobbleMap: THREE.CanvasTexture;
  cobbleRoughness: THREE.CanvasTexture;
  sidewalkMap: THREE.CanvasTexture;
  neoclassicFacade: THREE.CanvasTexture;
  hotelFacade: THREE.CanvasTexture;
  oldCityWall: THREE.CanvasTexture;
  carpetTexture: THREE.CanvasTexture;
  flameFacade: THREE.CanvasTexture;
  flameEmissive: THREE.CanvasTexture;
  modernFacade: THREE.CanvasTexture;
  speedoGauge: THREE.CanvasTexture;
  tachoGauge: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  smokePuff: THREE.CanvasTexture;
  azFlagTexture: THREE.CanvasTexture;
  marblePlazaMap: THREE.CanvasTexture;
  denizMallGlass: THREE.CanvasTexture;
  seaWaterMap: THREE.CanvasTexture;
  fairPlazaMap: THREE.CanvasTexture;
  fairRoofPattern: THREE.CanvasTexture;
  skyTextures: Record<TimeMode, THREE.CanvasTexture>;
  dispose: () => void;
}

export function createTextureBundle(maxAnisotropy: number): TextureBundle {
  const disposables: THREE.Texture[] = [];
  const track = <T extends THREE.Texture>(t: T): T => {
    disposables.push(t);
    return t;
  };

  // 1. Main Boulevard wet-sheen asphalt (4 lanes)
  const [asphC, asph] = makeCanvas(1024, 1024);
  asph.fillStyle = '#2d2a30';
  asph.fillRect(0, 0, 1024, 1024);

  // Fine mineral grain
  for (let i = 0; i < 16000; i++) {
    const x = Math.random() * 1024;
    const y = Math.random() * 1024;
    const v = 34 + Math.floor(Math.random() * 28);
    asph.fillStyle = `rgb(${v + 2}, ${v}, ${v + 4})`;
    asph.fillRect(x, y, 2, 2);
  }

  // Slight tire wear tracks across 4 lanes
  const laneCenters = [150, 385, 639, 874];
  for (const cx of laneCenters) {
    const g = asph.createLinearGradient(cx - 80, 0, cx + 80, 0);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.28, 'rgba(18,16,22,0.34)');
    g.addColorStop(0.5, 'rgba(26,22,28,0.08)');
    g.addColorStop(0.72, 'rgba(18,16,22,0.34)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    asph.fillStyle = g;
    asph.fillRect(cx - 80, 0, 160, 1024);
  }

  // Outer solid shoulder lines
  asph.fillStyle = '#e8dfc9';
  asph.fillRect(26, 0, 14, 1024);
  asph.fillRect(984, 0, 14, 1024);

  // Center double golden/cream median line
  asph.fillStyle = '#f2be63';
  asph.fillRect(496, 0, 11, 1024);
  asph.fillRect(517, 0, 11, 1024);

  // Dashed inner lane dividers
  asph.fillStyle = 'rgba(236, 228, 212, 0.88)';
  for (let y = 30; y < 1024; y += 170) {
    asph.fillRect(262, y, 10, 88);
    asph.fillRect(752, y, 10, 88);
  }

  const asphaltMap = track(
    finalizeTexture(asphC, { srgb: true, repeatX: 1, repeatY: 44, anisotropy: maxAnisotropy })
  );

  // Wet-road roughness map (puddle streaks reflect sunset beautifully)
  const [arC, ar] = makeCanvas(512, 512);
  ar.fillStyle = '#9c9c9c';
  ar.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 65; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const rx = 25 + Math.random() * 65;
    const ry = 40 + Math.random() * 140;
    const rg = ar.createRadialGradient(x, y, 4, x, y, Math.max(rx, ry));
    const dark = 40 + Math.floor(Math.random() * 45);
    rg.addColorStop(0, `rgb(${dark},${dark},${dark})`);
    rg.addColorStop(1, 'rgba(156,156,156,0)');
    ar.fillStyle = rg;
    ar.beginPath();
    ar.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ar.fill();
  }
  const asphaltRoughness = track(
    finalizeTexture(arC, { srgb: false, repeatX: 1, repeatY: 44, anisotropy: maxAnisotropy })
  );

  // 2. Side street asphalt (2 lanes)
  const [srC, sr] = makeCanvas(512, 512);
  sr.fillStyle = '#333036';
  sr.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 5000; i++) {
    const v = 38 + Math.floor(Math.random() * 24);
    sr.fillStyle = `rgb(${v + 2}, ${v}, ${v + 3})`;
    sr.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  sr.fillStyle = 'rgba(235,224,202,0.75)';
  for (let y = 20; y < 512; y += 128) {
    sr.fillRect(251, y, 10, 64);
  }
  sr.fillStyle = 'rgba(232,223,201,0.55)';
  sr.fillRect(14, 0, 8, 512);
  sr.fillRect(490, 0, 8, 512);
  const sideRoadMap = track(
    finalizeTexture(srC, { srgb: true, repeatX: 1, repeatY: 8, anisotropy: maxAnisotropy })
  );

  // 3. İçərişəhər cobblestone
  const [cbC, cb] = makeCanvas(512, 512);
  const [cbrC, cbr] = makeCanvas(512, 512);
  cb.fillStyle = '#40383c';
  cb.fillRect(0, 0, 512, 512);
  cbr.fillStyle = '#e0e0e0';
  cbr.fillRect(0, 0, 512, 512);

  const rows = 16;
  const cols = 10;
  const cellH = 512 / rows;
  const cellW = 512 / cols;
  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : cellW * 0.5;
    for (let c = -1; c <= cols; c++) {
      const bx = c * cellW + offset + 3;
      const by = r * cellH + 3;
      const bw = cellW - 6;
      const bh = cellH - 6;
      const tone = 88 + Math.floor(Math.random() * 34);
      const warm = Math.floor(Math.random() * 14);
      cb.fillStyle = `rgb(${tone + warm}, ${tone - 2}, ${tone + 6})`;
      cb.beginPath();
      cb.roundRect(bx, by, bw, bh, 5);
      cb.fill();

      const rough = 120 + Math.floor(Math.random() * 80);
      cbr.fillStyle = `rgb(${rough},${rough},${rough})`;
      cbr.beginPath();
      cbr.roundRect(bx, by, bw, bh, 5);
      cbr.fill();
    }
  }
  const cobbleMap = track(
    finalizeTexture(cbC, { srgb: true, repeatX: 6, repeatY: 10, anisotropy: maxAnisotropy })
  );
  const cobbleRoughness = track(
    finalizeTexture(cbrC, { srgb: false, repeatX: 6, repeatY: 10, anisotropy: maxAnisotropy })
  );

  // 4. Boulevard sandstone promenade tile
  const [swC, sw] = makeCanvas(512, 512);
  sw.fillStyle = '#b99c7f';
  sw.fillRect(0, 0, 512, 512);
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const shade = 165 + Math.floor(Math.random() * 26);
      sw.fillStyle = `rgb(${shade + 14}, ${shade - 4}, ${shade - 26})`;
      sw.fillRect(c * 64 + 2, r * 64 + 2, 60, 60);
    }
  }
  const sidewalkMap = track(
    finalizeTexture(swC, { srgb: true, repeatX: 3, repeatY: 24, anisotropy: maxAnisotropy })
  );

  // 5. Neoclassical Baku limestone facade
  const [nfC, nf] = makeCanvas(512, 512);
  nf.fillStyle = '#d8bfa0';
  nf.fillRect(0, 0, 512, 512);

  // Stone courses
  for (let y = 0; y < 512; y += 32) {
    nf.fillStyle = y % 64 === 0 ? 'rgba(120,88,62,0.12)' : 'rgba(255,244,225,0.1)';
    nf.fillRect(0, y, 512, 2);
  }
  // Horizontal cornice bands
  nf.fillStyle = '#c4a482';
  nf.fillRect(0, 118, 512, 14);
  nf.fillRect(0, 252, 512, 12);
  nf.fillRect(0, 386, 512, 14);
  nf.fillStyle = '#a88462';
  nf.fillRect(0, 0, 512, 16);

  // Ground floor arches
  for (let x = 24; x < 512; x += 120) {
    nf.fillStyle = '#3b2e33';
    nf.fillRect(x, 422, 72, 90);
    nf.beginPath();
    nf.arc(x + 36, 422, 36, Math.PI, 0);
    nf.fill();
    // Warm shop glow
    const wg = nf.createLinearGradient(x, 400, x, 512);
    wg.addColorStop(0, '#ffcb74');
    wg.addColorStop(1, '#d8813c');
    nf.fillStyle = wg;
    nf.globalAlpha = 0.72;
    nf.fillRect(x + 8, 426, 56, 78);
    nf.globalAlpha = 1;
  }

  // Upper floor arched windows
  const floorYs = [42, 160, 294];
  for (const fy of floorYs) {
    for (let x = 32; x < 512; x += 96) {
      // Carved stone frame
      nf.fillStyle = '#ead5b8';
      nf.fillRect(x - 6, fy - 6, 60, 74);
      const lit = Math.random() > 0.34;
      nf.fillStyle = lit ? '#ffcb76' : '#3a3448';
      nf.fillRect(x, fy, 48, 62);
      if (lit) {
        const lg = nf.createLinearGradient(x, fy, x, fy + 62);
        lg.addColorStop(0, 'rgba(255,232,175,0.9)');
        lg.addColorStop(1, 'rgba(218,125,52,0.85)');
        nf.fillStyle = lg;
        nf.fillRect(x, fy, 48, 62);
      }
      // Mullion cross
      nf.fillStyle = '#5a4332';
      nf.fillRect(x + 22, fy, 4, 62);
      nf.fillRect(x, fy + 30, 48, 4);
      // Sill
      nf.fillStyle = '#bfa07e';
      nf.fillRect(x - 10, fy + 64, 68, 8);
    }
  }
  const neoclassicFacade = track(
    finalizeTexture(nfC, { srgb: true, repeatX: 2, repeatY: 1, anisotropy: maxAnisotropy })
  );

  // 6. Grand Boulevard Hotel (warm terracotta/brown sandstone like the Four Seasons shot)
  const [hfC, hf] = makeCanvas(512, 512);
  hf.fillStyle = '#8b5743';
  hf.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 22) {
    hf.fillStyle = 'rgba(55,30,24,0.16)';
    hf.fillRect(0, y, 512, 2);
  }
  // Ornate stone trim bands
  hf.fillStyle = '#d3b89a';
  hf.fillRect(0, 0, 512, 16);
  hf.fillRect(0, 140, 512, 12);
  hf.fillRect(0, 270, 512, 12);
  hf.fillRect(0, 398, 512, 18);

  for (const fy of [38, 174, 304]) {
    for (let x = 22; x < 512; x += 64) {
      hf.fillStyle = '#cfb08e';
      hf.fillRect(x - 4, fy - 4, 42, 76);
      const lit = Math.random() > 0.25;
      hf.fillStyle = lit ? '#ffda88' : '#2d293a';
      hf.fillRect(x, fy, 34, 68);
      hf.fillStyle = '#603b2e';
      hf.fillRect(x + 15, fy, 4, 68);
      hf.fillRect(x, fy + 34, 34, 4);
      // Small balcony rail
      hf.fillStyle = '#241e22';
      hf.fillRect(x - 5, fy + 58, 44, 10);
    }
  }
  // Ground floor grand arches + hotel sign strip
  hf.fillStyle = '#1f2847';
  hf.fillRect(0, 412, 512, 28);
  hf.fillStyle = '#f3d28f';
  hf.font = 'bold 20px Georgia, serif';
  hf.textAlign = 'center';
  hf.fillText('BAKU GRAND PALACE', 256, 433);
  for (let x = 24; x < 512; x += 122) {
    hf.fillStyle = '#ffcf7e';
    hf.fillRect(x, 452, 76, 60);
    hf.strokeStyle = '#3d2820';
    hf.lineWidth = 4;
    hf.strokeRect(x, 452, 76, 60);
  }
  const hotelFacade = track(
    finalizeTexture(hfC, { srgb: true, repeatX: 2, repeatY: 1, anisotropy: maxAnisotropy })
  );

  // 7. Old City carved stone wall texture
  const [ocC, oc] = makeCanvas(512, 512);
  oc.fillStyle = '#cbb08a';
  oc.fillRect(0, 0, 512, 512);
  for (let r = 0; r < 14; r++) {
    const off = (r % 2) * 32;
    for (let c = -1; c < 9; c++) {
      const shade = 186 + Math.floor(Math.random() * 28);
      oc.fillStyle = `rgb(${shade + 10}, ${shade - 8}, ${shade - 36})`;
      oc.fillRect(c * 64 + off + 2, r * 36.6 + 2, 60, 32);
    }
  }
  // subtle warm base weathering
  const owg = oc.createLinearGradient(0, 340, 0, 512);
  owg.addColorStop(0, 'rgba(90,65,45,0)');
  owg.addColorStop(1, 'rgba(72,48,36,0.34)');
  oc.fillStyle = owg;
  oc.fillRect(0, 340, 512, 172);
  const oldCityWall = track(
    finalizeTexture(ocC, { srgb: true, repeatX: 2, repeatY: 1, anisotropy: maxAnisotropy })
  );

  // 8. Azerbaijan Carpet Stall texture (iconic geometric lozenges from video!)
  const [cpC, cp] = makeCanvas(512, 256);
  const panels = [
    { x: 0, bg: '#8d2a30', inner: '#d9b574', accent: '#1e3f58' },
    { x: 170, bg: '#1e465f', inner: '#e2c07a', accent: '#992d34' },
    { x: 340, bg: '#9b2938', inner: '#f0cf86', accent: '#1b3a50' },
  ];
  for (const p of panels) {
    cp.fillStyle = p.bg;
    cp.fillRect(p.x, 0, 172, 256);
    cp.strokeStyle = p.inner;
    cp.lineWidth = 10;
    cp.strokeRect(p.x + 12, 12, 148, 232);
    cp.strokeStyle = p.accent;
    cp.lineWidth = 4;
    cp.strokeRect(p.x + 24, 24, 124, 208);

    // 3 stacked diamonds
    for (const dy of [66, 128, 190]) {
      cp.fillStyle = p.inner;
      cp.beginPath();
      cp.moveTo(p.x + 86, dy - 28);
      cp.lineTo(p.x + 118, dy);
      cp.lineTo(p.x + 86, dy + 28);
      cp.lineTo(p.x + 54, dy);
      cp.closePath();
      cp.fill();

      cp.fillStyle = p.accent;
      cp.beginPath();
      cp.moveTo(p.x + 86, dy - 14);
      cp.lineTo(p.x + 102, dy);
      cp.lineTo(p.x + 86, dy + 14);
      cp.lineTo(p.x + 70, dy);
      cp.closePath();
      cp.fill();
    }
  }
  const carpetTexture = track(finalizeTexture(cpC, { srgb: true, anisotropy: maxAnisotropy }));

  // 9. Flame Towers dark reflective glass grid + animated Azerbaijan tricolor LEDs
  const [ftC, ft] = makeCanvas(512, 512);
  const [feC, fe] = makeCanvas(512, 512);
  const fg = ft.createLinearGradient(0, 0, 0, 512);
  fg.addColorStop(0, '#1c2640');
  fg.addColorStop(0.5, '#141c30');
  fg.addColorStop(1, '#0e1424');
  ft.fillStyle = fg;
  ft.fillRect(0, 0, 512, 512);
  fe.fillStyle = '#000000';
  fe.fillRect(0, 0, 512, 512);

  // Diagonal architectural glass mullions
  ft.strokeStyle = 'rgba(10, 14, 24, 0.72)';
  ft.lineWidth = 3;
  for (let y = 0; y < 512; y += 16) {
    ft.beginPath();
    ft.moveTo(0, y);
    ft.lineTo(512, y);
    ft.stroke();
  }
  for (let x = -512; x < 1024; x += 28) {
    ft.beginPath();
    ft.moveTo(x, 0);
    ft.lineTo(x + 120, 512);
    ft.stroke();
  }

  // Seamless waving Azerbaijan tricolor LED pixel array: Blue (#00b5e2), Red (#ef3340), Green (#4cb035)
  const azColors: [number, number, number][] = [
    [0, 181, 226],   // Blue (top)
    [239, 51, 64],   // Red (middle)
    [76, 176, 53],   // Green (bottom)
  ];
  const smoothstep = (edge0: number, edge1: number, x: number): number => {
    const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
  };
  const sampleFlagColor = (p: number): [number, number, number] => {
    // Seamless wrap across [0, 1): 0..1/3 blue, 1/3..2/3 red, 2/3..1 green
    const blend = 0.022;
    const b = azColors[0];
    const r = azColors[1];
    const g = azColors[2];
    const lerpC = (a: [number, number, number], c: [number, number, number], t: number): [number, number, number] => [
      a[0] + (c[0] - a[0]) * t,
      a[1] + (c[1] - a[1]) * t,
      a[2] + (c[2] - a[2]) * t,
    ];
    if (p < 1 / 3 - blend) return b;
    if (p < 1 / 3 + blend) return lerpC(b, r, smoothstep(1 / 3 - blend, 1 / 3 + blend, p));
    if (p < 2 / 3 - blend) return r;
    if (p < 2 / 3 + blend) return lerpC(r, g, smoothstep(2 / 3 - blend, 2 / 3 + blend, p));
    if (p < 1 - blend) return g;
    return lerpC(g, b, smoothstep(1 - blend, 1, p));
  };

  const waveAtU = (u: number): number =>
    Math.sin(u * Math.PI * 4) * 0.045 + Math.sin(u * Math.PI * 2 + 0.8) * 0.02;

  const rowStep = 8;
  const colStep = 16;
  for (let y = 0; y < 512; y += rowStep) {
    const v = (y + rowStep * 0.5) / 512; // 0 = top (blue), 1 = bottom (green)
    for (let x = 0; x < 512; x += colStep) {
      const u = (x + colStep * 0.5) / 512;
      const wave = waveAtU(u);
      const p = (((v + wave) % 1) + 1) % 1;
      const [cr, cg, cb] = sampleFlagColor(p);
      // Periodic diagonal shimmer ribbon so LEDs sparkle as they move
      const shimmer = 0.78 + 0.22 * Math.sin(u * Math.PI * 4 + v * Math.PI * 6);
      const r = Math.min(255, Math.round(cr * shimmer));
      const g = Math.min(255, Math.round(cg * shimmer));
      const b = Math.min(255, Math.round(cb * shimmer));
      fe.fillStyle = `rgb(${r},${g},${b})`;
      fe.fillRect(x + 2, y + 1, colStep - 4, rowStep - 2);
    }
  }

  // Crisp glowing white crescent moon & 8-pointed star inside the waving red band on opposite faces
  const drawCrescentAndStar = (cx: number) => {
    const u = cx / 512;
    const cy = (0.5 - waveAtU(u)) * 512;
    fe.save();
    fe.translate(cx, cy);
    // Outer white crescent
    fe.fillStyle = '#ffffff';
    fe.beginPath();
    fe.arc(-8, 0, 26, 0, Math.PI * 2);
    fe.fill();
    // Cut out inner circle using red flag hue so the crescent silhouette glows cleanly
    fe.fillStyle = 'rgb(235, 48, 60)';
    fe.beginPath();
    fe.arc(0, 0, 21, 0, Math.PI * 2);
    fe.fill();
    // 8-pointed star
    fe.fillStyle = '#ffffff';
    fe.beginPath();
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2 - Math.PI / 2;
      const rad = i % 2 === 0 ? 13 : 5.6;
      const sx = 24 + Math.cos(ang) * rad;
      const sy = Math.sin(ang) * rad;
      if (i === 0) fe.moveTo(sx, sy);
      else fe.lineTo(sx, sy);
    }
    fe.closePath();
    fe.fill();
    fe.restore();
  };
  drawCrescentAndStar(128);
  drawCrescentAndStar(384);

  // Subtle dark LED mullion lines across the entire emissive map for architectural realism
  fe.strokeStyle = 'rgba(0, 0, 0, 0.35)';
  fe.lineWidth = 2;
  for (let y = 0; y < 512; y += 16) {
    fe.beginPath();
    fe.moveTo(0, y);
    fe.lineTo(512, y);
    fe.stroke();
  }
  for (let x = -512; x < 1024; x += 28) {
    fe.beginPath();
    fe.moveTo(x, 0);
    fe.lineTo(x + 120, 512);
    fe.stroke();
  }

  const flameFacade = track(
    finalizeTexture(ftC, { srgb: true, repeatX: 1, repeatY: 1, anisotropy: maxAnisotropy })
  );
  const flameEmissive = track(
    finalizeTexture(feC, { srgb: true, repeatX: 1, repeatY: 1, anisotropy: maxAnisotropy })
  );

  // 10. Modern Baku tower facade
  const [mfC, mf] = makeCanvas(256, 512);
  mf.fillStyle = '#332f42';
  mf.fillRect(0, 0, 256, 512);
  for (let y = 12; y < 500; y += 22) {
    for (let x = 10; x < 246; x += 28) {
      const lit = Math.random() > 0.45;
      mf.fillStyle = lit ? '#ffbe6c' : '#4a4a68';
      mf.fillRect(x, y, 20, 14);
    }
  }
  const modernFacade = track(
    finalizeTexture(mfC, { srgb: true, repeatX: 1, repeatY: 1, anisotropy: maxAnisotropy })
  );

  // 11. Cockpit gauges (Speedometer & Tachometer)
  const makeGauge = (isSpeed: boolean): THREE.CanvasTexture => {
    const [gC, g] = makeCanvas(256, 256);
    g.fillStyle = '#151418';
    g.beginPath();
    g.arc(128, 128, 124, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#d4b483';
    g.lineWidth = 6;
    g.stroke();

    const startA = Math.PI * 0.75;
    const endA = Math.PI * 2.25;
    const steps = isSpeed ? 9 : 8;
    for (let i = 0; i <= steps; i++) {
      const a = startA + (i / steps) * (endA - startA);
      const x1 = 128 + Math.cos(a) * 90;
      const y1 = 128 + Math.sin(a) * 90;
      const x2 = 128 + Math.cos(a) * 108;
      const y2 = 128 + Math.sin(a) * 108;
      g.strokeStyle = !isSpeed && i >= 6 ? '#ef4444' : '#f3ead9';
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(x1, y1);
      g.lineTo(x2, y2);
      g.stroke();

      const tx = 128 + Math.cos(a) * 70;
      const ty = 128 + Math.sin(a) * 70;
      g.fillStyle = !isSpeed && i >= 6 ? '#f87171' : '#f5ebd6';
      g.font = 'bold 20px sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(isSpeed ? String(i * 20) : String(i), tx, ty);
    }
    g.fillStyle = '#d8bfa0';
    g.font = 'bold 16px sans-serif';
    g.textAlign = 'center';
    g.fillText(isSpeed ? 'KM/S' : 'x1000', 128, 178);
    return track(finalizeTexture(gC, { srgb: true, wrap: false, anisotropy: maxAnisotropy }));
  };
  const speedoGauge = makeGauge(true);
  const tachoGauge = makeGauge(false);

  // 12. Soft radial contact shadow
  const [csC, cs] = makeCanvas(256, 256);
  const csg = cs.createRadialGradient(128, 128, 22, 128, 128, 122);
  csg.addColorStop(0, 'rgba(0,0,0,0.68)');
  csg.addColorStop(0.55, 'rgba(0,0,0,0.38)');
  csg.addColorStop(1, 'rgba(0,0,0,0)');
  cs.fillStyle = csg;
  cs.fillRect(0, 0, 256, 256);
  const contactShadow = track(finalizeTexture(csC, { srgb: true, wrap: false }));

  // 13. Tire smoke puff
  const [smC, sm] = makeCanvas(128, 128);
  const smg = sm.createRadialGradient(64, 64, 8, 64, 64, 60);
  smg.addColorStop(0, 'rgba(240,232,226,0.82)');
  smg.addColorStop(0.5, 'rgba(218,204,200,0.38)');
  smg.addColorStop(1, 'rgba(200,190,190,0)');
  sm.fillStyle = smg;
  sm.fillRect(0, 0, 128, 128);
  const smokePuff = track(finalizeTexture(smC, { srgb: true, wrap: false }));

  // 14. Procedural Equirectangular Sky Textures (Qürub / Gecə / Səhər)
  const makeSky = (mode: TimeMode): THREE.CanvasTexture => {
    const [skC, sk] = makeCanvas(1024, 512);
    const grad = sk.createLinearGradient(0, 0, 0, 512);
    if (mode === 'sunset') {
      grad.addColorStop(0, '#1e1948');
      grad.addColorStop(0.24, '#5a2d6b');
      grad.addColorStop(0.42, '#c85c6b');
      grad.addColorStop(0.51, '#f49a58');
      grad.addColorStop(0.56, '#ffd27a');
      grad.addColorStop(0.66, '#7a4754');
      grad.addColorStop(1, '#261824');
    } else if (mode === 'night') {
      grad.addColorStop(0, '#070918');
      grad.addColorStop(0.32, '#131836');
      grad.addColorStop(0.48, '#281f47');
      grad.addColorStop(0.55, '#3b2546');
      grad.addColorStop(1, '#0d0c18');
    } else {
      grad.addColorStop(0, '#2a6bb5');
      grad.addColorStop(0.28, '#6ca9df');
      grad.addColorStop(0.46, '#c4e0f0');
      grad.addColorStop(0.53, '#f7e5c6');
      grad.addColorStop(0.62, '#99b8c8');
      grad.addColorStop(1, '#4c6578');
    }
    sk.fillStyle = grad;
    sk.fillRect(0, 0, 1024, 512);

    if (mode === 'sunset') {
      // Glowing low golden sun disk near the southwest horizon
      const sx = 240;
      const sy = 258;
      const sg = sk.createRadialGradient(sx, sy, 8, sx, sy, 165);
      sg.addColorStop(0, 'rgba(255,252,225,1)');
      sg.addColorStop(0.16, 'rgba(255,222,135,0.92)');
      sg.addColorStop(0.42, 'rgba(255,146,72,0.42)');
      sg.addColorStop(1, 'rgba(255,110,60,0)');
      sk.fillStyle = sg;
      sk.fillRect(0, 0, 1024, 512);

      // Soft warm clouds
      for (let i = 0; i < 24; i++) {
        const cx = Math.random() * 1024;
        const cy = 110 + Math.random() * 125;
        const rx = 55 + Math.random() * 120;
        const ry = 8 + Math.random() * 16;
        sk.fillStyle = 'rgba(255,180,128,0.16)';
        sk.beginPath();
        sk.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        sk.fill();
      }
    } else if (mode === 'night') {
      // Stars
      for (let i = 0; i < 260; i++) {
        const x = Math.random() * 1024;
        const y = Math.random() * 220;
        const r = 0.6 + Math.random() * 1.4;
        sk.fillStyle = `rgba(255,248,232,${0.35 + Math.random() * 0.65})`;
        sk.beginPath();
        sk.arc(x, y, r, 0, Math.PI * 2);
        sk.fill();
      }
      // Subtle moon
      const mg = sk.createRadialGradient(740, 118, 4, 740, 118, 50);
      mg.addColorStop(0, 'rgba(245,240,220,0.96)');
      mg.addColorStop(0.26, 'rgba(210,218,245,0.45)');
      mg.addColorStop(1, 'rgba(150,170,220,0)');
      sk.fillStyle = mg;
      sk.fillRect(680, 58, 120, 120);
    } else {
      for (let i = 0; i < 18; i++) {
        sk.fillStyle = 'rgba(255,255,255,0.28)';
        sk.beginPath();
        sk.ellipse(
          Math.random() * 1024,
          95 + Math.random() * 120,
          60 + Math.random() * 110,
          14 + Math.random() * 18,
          0,
          0,
          Math.PI * 2
        );
        sk.fill();
      }
    }

    const t = track(finalizeTexture(skC, { srgb: true, wrap: false }));
    t.mapping = THREE.EquirectangularReflectionMapping;
    return t;
  };

  // 15. Azerbaijan Tricolor Flag Texture (for giant waving flag at Bayraq Meydanı)
  const [flC, fl] = makeCanvas(1024, 512);
  // Official proportions: 3 equal horizontal stripes (blue, red, green)
  fl.fillStyle = '#00b5e2';
  fl.fillRect(0, 0, 1024, 171);
  fl.fillStyle = '#ef3340';
  fl.fillRect(0, 171, 1024, 170);
  fl.fillStyle = '#509e2f';
  fl.fillRect(0, 341, 1024, 171);

  // Subtle woven fabric sheen lines
  fl.fillStyle = 'rgba(255,255,255,0.045)';
  for (let y = 0; y < 512; y += 8) {
    fl.fillRect(0, y, 1024, 2);
  }

  // White crescent centered in red band
  const cx = 486;
  const cy = 256;
  fl.fillStyle = '#ffffff';
  fl.beginPath();
  fl.arc(cx, cy, 66, 0, Math.PI * 2);
  fl.fill();
  fl.fillStyle = '#ef3340';
  fl.beginPath();
  fl.arc(cx + 16, cy, 53, 0, Math.PI * 2);
  fl.fill();

  // Crisp 8-pointed star inside crescent opening
  const sx = cx + 56;
  const sy = cy;
  const outerR = 32;
  const innerR = 13.5;
  fl.fillStyle = '#ffffff';
  fl.beginPath();
  for (let i = 0; i < 16; i++) {
    const rad = i % 2 === 0 ? outerR : innerR;
    const ang = (i * Math.PI) / 8 - Math.PI / 2;
    const px = sx + Math.cos(ang) * rad;
    const py = sy + Math.sin(ang) * rad;
    if (i === 0) fl.moveTo(px, py);
    else fl.lineTo(px, py);
  }
  fl.closePath();
  fl.fill();

  const azFlagTexture = track(
    finalizeTexture(flC, { srgb: true, wrap: false, anisotropy: maxAnisotropy })
  );

  // 16. Flag Square Granite / Marble Plaza Texture
  const [mpC, mp] = makeCanvas(512, 512);
  mp.fillStyle = '#d3c5b2';
  mp.fillRect(0, 0, 512, 512);
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const checker = (r + c) % 2 === 0;
      const base = checker ? 204 : 184;
      const jitter = Math.floor(Math.random() * 14);
      mp.fillStyle = `rgb(${base + jitter}, ${base - 12 + jitter}, ${base - 28 + jitter})`;
      mp.fillRect(c * 64 + 2, r * 64 + 2, 60, 60);
    }
  }
  mp.strokeStyle = 'rgba(110, 88, 68, 0.25)';
  mp.lineWidth = 2;
  for (let i = 0; i <= 512; i += 64) {
    mp.beginPath();
    mp.moveTo(i, 0);
    mp.lineTo(i, 512);
    mp.stroke();
    mp.beginPath();
    mp.moveTo(0, i);
    mp.lineTo(512, i);
    mp.stroke();
  }
  const marblePlazaMap = track(
    finalizeTexture(mpC, { srgb: true, repeatX: 6, repeatY: 6, anisotropy: maxAnisotropy })
  );

  // 17. Deniz Mall Reflective Glass Curtain Wall & White Architectural Ribs
  const [dmC, dm] = makeCanvas(512, 512);
  const dmg = dm.createLinearGradient(0, 0, 0, 512);
  dmg.addColorStop(0, '#36587a');
  dmg.addColorStop(0.45, '#547392');
  dmg.addColorStop(0.75, '#f0ae76');
  dmg.addColorStop(1, '#26384e');
  dm.fillStyle = dmg;
  dm.fillRect(0, 0, 512, 512);

  // Warm illuminated interior mall atrium windows
  for (let y = 32; y < 480; y += 56) {
    for (let x = 16; x < 500; x += 64) {
      if ((x + y) % 128 < 64) {
        dm.fillStyle = 'rgba(255, 224, 152, 0.45)';
        dm.fillRect(x, y, 48, 38);
      }
    }
  }
  // White diagrid mullion ribs
  dm.strokeStyle = 'rgba(245, 245, 248, 0.85)';
  dm.lineWidth = 4;
  for (let i = -512; i < 1024; i += 64) {
    dm.beginPath();
    dm.moveTo(i, 0);
    dm.lineTo(i + 260, 512);
    dm.stroke();
    dm.beginPath();
    dm.moveTo(i, 512);
    dm.lineTo(i + 260, 0);
    dm.stroke();
  }
  // Clean horizontal floor fascia lines
  dm.strokeStyle = 'rgba(248, 248, 252, 0.92)';
  dm.lineWidth = 6;
  for (let y = 0; y <= 512; y += 128) {
    dm.beginPath();
    dm.moveTo(0, y);
    dm.lineTo(512, y);
    dm.stroke();
  }
  const denizMallGlass = track(
    finalizeTexture(dmC, { srgb: true, repeatX: 2, repeatY: 1, anisotropy: maxAnisotropy })
  );

  // 18. Seamless Caspian Sea wave & shimmer texture
  const [swW, swCtx] = makeCanvas(512, 512);
  swCtx.fillStyle = '#185478';
  swCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 420; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const w = 26 + Math.random() * 72;
    const h = 3 + Math.random() * 6;
    const light = Math.random() > 0.38;
    swCtx.fillStyle = light
      ? `rgba(115, 198, 232, ${0.12 + Math.random() * 0.22})`
      : `rgba(8, 38, 62, ${0.22 + Math.random() * 0.25})`;
    swCtx.beginPath();
    swCtx.ellipse(x, y, w * 0.5, h * 0.5, 0, 0, Math.PI * 2);
    swCtx.fill();
    // Wrap horizontally so tiling is seamless
    if (x + w > 512) {
      swCtx.beginPath();
      swCtx.ellipse(x - 512, y, w * 0.5, h * 0.5, 0, 0, Math.PI * 2);
      swCtx.fill();
    }
    if (x - w < 0) {
      swCtx.beginPath();
      swCtx.ellipse(x + 512, y, w * 0.5, h * 0.5, 0, 0, Math.PI * 2);
      swCtx.fill();
    }
  }
  const seaWaterMap = track(
    finalizeTexture(swW, { srgb: true, repeatX: 28, repeatY: 46, anisotropy: maxAnisotropy })
  );

  // 19. Soyuq Əllər, İsti Ürək glossy dark-and-cream concentric arc plaza pavement (matches photo!)
  const [fpC, fpCtx] = makeCanvas(512, 512);
  fpCtx.fillStyle = '#18181e';
  fpCtx.fillRect(0, 0, 512, 512);
  const drawArcSet = (cx: number, cy: number) => {
    for (let r = 38; r <= 260; r += 34) {
      fpCtx.strokeStyle = '#dfd5c3';
      fpCtx.lineWidth = 7;
      fpCtx.beginPath();
      fpCtx.arc(cx, cy, r, 0, Math.PI * 2);
      fpCtx.stroke();
    }
  };
  drawArcSet(0, 0);
  drawArcSet(512, 0);
  drawArcSet(0, 512);
  drawArcSet(512, 512);
  drawArcSet(256, 256);
  const fairPlazaMap = track(
    finalizeTexture(fpC, { srgb: true, repeatX: 4, repeatY: 9, anisotropy: maxAnisotropy })
  );

  // 20. Festive red, cream & dark diamond/nordic kiosk roof pattern (matches photo!)
  const [frC, frCtx] = makeCanvas(512, 256);
  frCtx.fillStyle = '#8f1d24';
  frCtx.fillRect(0, 0, 512, 256);
  // White decorative diamond/checker band along lower roof overhang
  for (let x = 0; x < 512; x += 32) {
    for (let r = 0; r < 3; r++) {
      const y = 160 + r * 32;
      const white = ((x / 32) + r) % 2 === 0;
      frCtx.fillStyle = white ? '#f4ede2' : (r === 1 ? '#1e2028' : '#b2222c');
      frCtx.beginPath();
      frCtx.moveTo(x + 16, y);
      frCtx.lineTo(x + 32, y + 16);
      frCtx.lineTo(x + 16, y + 32);
      frCtx.lineTo(x, y + 16);
      frCtx.closePath();
      frCtx.fill();
    }
  }
  // Golden & cream scalloped festive trim stars/dots across red roof
  for (let i = 0; i < 48; i++) {
    const x = 16 + (i % 12) * 42;
    const y = 26 + Math.floor(i / 12) * 32;
    frCtx.fillStyle = i % 3 === 0 ? '#f6d47e' : '#f2e8dc';
    frCtx.beginPath();
    frCtx.arc(x, y, 4.5, 0, Math.PI * 2);
    frCtx.fill();
  }
  frCtx.strokeStyle = '#f4ede2';
  frCtx.lineWidth = 8;
  frCtx.strokeRect(4, 4, 504, 152);
  const fairRoofPattern = track(
    finalizeTexture(frC, { srgb: true, anisotropy: maxAnisotropy })
  );

  const skyTextures: Record<TimeMode, THREE.CanvasTexture> = {
    sunset: makeSky('sunset'),
    night: makeSky('night'),
    morning: makeSky('morning'),
  };

  return {
    asphaltMap,
    asphaltRoughness,
    sideRoadMap,
    cobbleMap,
    cobbleRoughness,
    sidewalkMap,
    neoclassicFacade,
    hotelFacade,
    oldCityWall,
    carpetTexture,
    flameFacade,
    flameEmissive,
    modernFacade,
    speedoGauge,
    tachoGauge,
    contactShadow,
    smokePuff,
    azFlagTexture,
    marblePlazaMap,
    denizMallGlass,
    seaWaterMap,
    fairPlazaMap,
    fairRoofPattern,
    skyTextures,
    dispose: () => {
      for (const tex of disposables) {
        tex.dispose();
      }
    },
  };
}

export function createPlateTexture(rawText: string, maxAnisotropy: number): THREE.CanvasTexture {
  const plate = (rawText || '10-AA-006').toUpperCase().slice(0, 11);
  const [c, ctx] = makeCanvas(512, 128);

  // White reflective base
  ctx.fillStyle = '#f4f2ec';
  ctx.fillRect(0, 0, 512, 128);

  // Outer black border
  ctx.strokeStyle = '#18181b';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 502, 118);

  // Left blue AZ strip + Azerbaijan flag
  ctx.fillStyle = '#0e3c91';
  ctx.fillRect(10, 10, 68, 108);

  // Tricolor flag inside strip
  ctx.fillStyle = '#00b5e2';
  ctx.fillRect(20, 22, 48, 13);
  ctx.fillStyle = '#ef3340';
  ctx.fillRect(20, 35, 48, 13);
  ctx.fillStyle = '#509e2f';
  ctx.fillRect(20, 48, 48, 13);
  // Tiny crescent hint
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(44, 41.5, 4.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ef3340';
  ctx.beginPath();
  ctx.arc(45.5, 41.5, 3.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px "JetBrains Mono", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('AZ', 44, 91);

  // Plate characters
  ctx.fillStyle = '#111217';
  ctx.font = 'bold 68px "JetBrains Mono", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(plate, 290, 68);

  return finalizeTexture(c, { srgb: true, wrap: false, anisotropy: maxAnisotropy });
}
