import * as THREE from 'three';
import {
  DENIZ_MALL_CENTER,
  DENIZ_MALL_Z_RANGE,
  FLAG_CENTER,
  FLAG_PLATEAU_Y,
  HILL_RAMP_END_Z,
  HILL_RAMP_START_Z,
  ROAD_MAIN_HALF_W,
  SOYUQ_ELLER_Z_RANGE,
  getGroundY,
} from './constants';
import type { TextureBundle } from './textures';
import type { BoxCollider, TimeMode } from './types';

export interface TrafficLanePath {
  points: THREE.Vector3[];
  speed: number;
  closed: boolean;
}

export interface BakuWorldHandle {
  group: THREE.Group;
  colliders: BoxCollider[];
  trafficPaths: TrafficLanePath[];
  ferrisWheel: THREE.Group;
  seaMat: THREE.MeshStandardMaterial;
  flameMat: THREE.MeshStandardMaterial;
  lampBulbMat: THREE.MeshBasicMaterial;
  lampLightMats: THREE.MeshStandardMaterial[];
  updateEnvironment: (mode: TimeMode, elapsed: number) => void;
  dispose: () => void;
}

function createFlameTowerGeometry(height: number, baseW: number, curveX: number, curveZ: number): THREE.BufferGeometry {
  // Build a sweeping tapered curved flame-shaped tower using custom vertical rings
  const segY = 20;
  const segR = 14;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= segY; iy++) {
    const t = iy / segY;
    const y = t * height;
    // Bulge slightly near 25%, taper sharply to flame tip at top
    const profile = Math.sin(Math.pow(1 - t, 0.72) * Math.PI * 0.56);
    const rx = baseW * (0.20 + 0.95 * profile) * (1 - 0.85 * Math.pow(t, 2.2));
    const rz = baseW * 0.42 * (0.25 + 0.85 * profile) * (1 - 0.82 * Math.pow(t, 2.0));
    const offX = Math.sin(t * Math.PI * 0.9) * curveX;
    const offZ = Math.pow(t, 1.4) * curveZ;

    for (let ir = 0; ir <= segR; ir++) {
      const a = (ir / segR) * Math.PI * 2;
      // Almond/triangular flame cross-section
      const pinch = 1 + 0.22 * Math.cos(a * 2);
      const vx = offX + Math.cos(a) * rx * pinch;
      const vz = offZ + Math.sin(a) * rz;
      positions.push(vx, y, vz);
      uvs.push(ir / segR, t);
    }
  }

  const row = segR + 1;
  for (let iy = 0; iy < segY; iy++) {
    for (let ir = 0; ir < segR; ir++) {
      const a = iy * row + ir;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function buildBakuWorld(textures: TextureBundle): BakuWorldHandle {
  const group = new THREE.Group();
  const colliders: BoxCollider[] = [];
  const lampLightMats: THREE.MeshStandardMaterial[] = [];

  const addBoxCollider = (cx: number, cz: number, w: number, d: number, kind: BoxCollider['kind'] = 'building') => {
    colliders.push({
      minX: cx - w * 0.5,
      maxX: cx + w * 0.5,
      minZ: cz - d * 0.5,
      maxZ: cz + d * 0.5,
      kind,
    });
  };

  // --- Shared Environment Materials ---
  const roadMat = new THREE.MeshStandardMaterial({
    map: textures.asphaltMap,
    roughnessMap: textures.asphaltRoughness,
    roughness: 0.48,
    metalness: 0.14,
  });

  const sideRoadMat = new THREE.MeshStandardMaterial({
    map: textures.sideRoadMap,
    roughness: 0.58,
    metalness: 0.08,
  });

  const cobbleMat = new THREE.MeshStandardMaterial({
    map: textures.cobbleMap,
    roughnessMap: textures.cobbleRoughness,
    roughness: 0.65,
    metalness: 0.06,
  });

  const sidewalkMat = new THREE.MeshStandardMaterial({
    map: textures.sidewalkMap,
    roughness: 0.78,
    metalness: 0.04,
  });

  const neoclassicMat = new THREE.MeshStandardMaterial({
    map: textures.neoclassicFacade,
    roughness: 0.72,
    metalness: 0.06,
  });

  const hotelMat = new THREE.MeshStandardMaterial({
    map: textures.hotelFacade,
    roughness: 0.66,
    metalness: 0.08,
  });

  const oldWallMat = new THREE.MeshStandardMaterial({
    map: textures.oldCityWall,
    roughness: 0.84,
    metalness: 0.02,
  });

  const roofMat = new THREE.MeshStandardMaterial({
    color: 0x3b3036,
    roughness: 0.82,
    metalness: 0.08,
  });

  const copperDomeMat = new THREE.MeshStandardMaterial({
    color: 0x3b6e66,
    roughness: 0.36,
    metalness: 0.58,
  });

  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x5c3422,
    roughness: 0.78,
    metalness: 0.05,
  });

  const lampBulbMat = new THREE.MeshBasicMaterial({
    color: 0xffd782,
  });

  const lampEmissiveMat = new THREE.MeshStandardMaterial({
    color: 0xffd479,
    emissive: 0xffaa44,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });
  lampLightMats.push(lampEmissiveMat);

  // --- 1. Continuous Ground & Horizon Caspian Sea ---
  const landBase = new THREE.Mesh(
    new THREE.PlaneGeometry(1800, 2600),
    new THREE.MeshStandardMaterial({ color: 0x4b3f3d, roughness: 0.92, metalness: 0.02 })
  );
  landBase.rotation.x = -Math.PI / 2;
  landBase.position.set(-870, -0.06, -640);
  landBase.receiveShadow = true;
  group.add(landBase);

  const seaMat = new THREE.MeshStandardMaterial({
    color: 0x1e6b96,
    map: textures.seaWaterMap,
    roughness: 0.24,
    metalness: 0.36,
    emissive: 0x0b3554,
    emissiveIntensity: 0.42,
  });
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(1800, 3200), seaMat);
  sea.rotation.x = -Math.PI / 2;
  sea.position.set(930, -0.22, -640);
  group.add(sea);

  // Subtle white coastal sea-foam strips hugging Bulvar seawall & Dəniz Mall pier so water behind mall pops immediately
  const foamMat = new THREE.MeshBasicMaterial({
    color: 0xcfe8f4,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const addFoam = (cx: number, cz: number, w: number, d: number) => {
    const fm = new THREE.Mesh(new THREE.PlaneGeometry(w, d), foamMat);
    fm.rotation.x = -Math.PI / 2;
    fm.position.set(cx, -0.18, cz);
    group.add(fm);
  };
  addFoam(36.2, (260 + DENIZ_MALL_Z_RANGE[1]) * 0.5, 2.8, 260 - DENIZ_MALL_Z_RANGE[1]);
  addFoam(36.2, (DENIZ_MALL_Z_RANGE[0] + HILL_RAMP_START_Z) * 0.5, 2.8, DENIZ_MALL_Z_RANGE[0] - HILL_RAMP_START_Z);
  // Foam wrapping right behind & along all 3 outer sides of Dəniz Mall pier!
  addFoam(99.6, DENIZ_MALL_CENTER.z, 3.6, DENIZ_MALL_Z_RANGE[1] - DENIZ_MALL_Z_RANGE[0] + 6);
  addFoam(66.5, DENIZ_MALL_Z_RANGE[1] + 1.6, 67, 3.2);
  addFoam(66.5, DENIZ_MALL_Z_RANGE[0] - 1.6, 67, 3.2);

  // Gently bobbing illuminated Baku Bay yachts & cruise boats behind Dəniz Mall
  const bayBoats: Array<{ g: THREE.Group; baseY: number; phase: number }> = [];
  const boatHullMat = new THREE.MeshStandardMaterial({ color: 0xf2f0eb, roughness: 0.35, metalness: 0.15 });
  const boatTrimMat = new THREE.MeshStandardMaterial({ color: 0x1d3f5e, roughness: 0.4, metalness: 0.25 });
  const boatConfigs: Array<[number, number, number, number]> = [
    [136, -535, 1.15, 0.28],
    [172, -605, 1.55, -0.18],
    [144, -745, 1.25, 0.42],
    [158, -370, 1.1, -0.35],
    [128, -960, 1.35, 0.15],
  ];
  boatConfigs.forEach(([bx, bz, sc, rotY], i) => {
    const bg = new THREE.Group();
    bg.position.set(bx, 0.35, bz);
    bg.rotation.y = rotY;
    bg.scale.setScalar(sc);
    const hull = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.2, 16), boatHullMat);
    hull.position.y = 0.7;
    bg.add(hull);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.6, 9.5), boatTrimMat);
    deck.position.set(0, 2.4, -0.6);
    bg.add(deck);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.8, 6.2), boatHullMat);
    cabin.position.set(0, 3.8, -1.2);
    bg.add(cabin);
    const winBand = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.55, 5.2), lampEmissiveMat);
    winBand.position.set(0, 3.9, -1.2);
    bg.add(winBand);
    group.add(bg);
    bayBoats.push({ g: bg, baseY: 0.35, phase: i * 1.4 });
  });

  // --- 2. Road Network (Offset >= 0.02 on Y to prevent Z-fighting) ---
  // Flat coastal highway: Neftçilər prospekti running straight ahead (-Z) from Z=+260 down to ramp start Z=-1080
  const mainRoadLen = 260 - HILL_RAMP_START_Z;
  const mainRoad = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_MAIN_HALF_W * 2, mainRoadLen), roadMat);
  mainRoad.rotation.x = -Math.PI / 2;
  mainRoad.position.set(0, 0.0, (260 + HILL_RAMP_START_Z) * 0.5);
  mainRoad.receiveShadow = true;
  group.add(mainRoad);

  // Extended Dənizkənarı Bulvar seaside promenade park (X: 14.5..34) with opening for Soyuq Əllər, İsti Ürək fair & Dəniz Mall pier!
  const bulvarSegs: Array<[number, number]> = [
    [SOYUQ_ELLER_Z_RANGE[1], 260],            // North & Central Bulvar past Qız Qalası, Grand Hotel, Baku Eye
    [DENIZ_MALL_Z_RANGE[1], SOYUQ_ELLER_Z_RANGE[0]], // Bulvar stretch between fair & Dəniz Mall
    [HILL_RAMP_START_Z, DENIZ_MALL_Z_RANGE[0]], // Long scenic coastal Bulvar between Dəniz Mall & Bayraq hill
  ];
  for (const [z0, z1] of bulvarSegs) {
    const len = z1 - z0;
    const zc = (z0 + z1) * 0.5;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(19.5, 0.22, len), sidewalkMat);
    deck.position.set(ROAD_MAIN_HALF_W + 9.75, 0.04, zc);
    deck.receiveShadow = true;
    group.add(deck);

    // Lush green seaside lawn strip inside Bulvar park
    const lawn = new THREE.Mesh(
      new THREE.BoxGeometry(6.8, 0.24, Math.max(10, len - 12)),
      new THREE.MeshStandardMaterial({ color: 0x3f5b38, roughness: 0.94 })
    );
    lawn.position.set(27.8, 0.05, zc);
    lawn.receiveShadow = true;
    group.add(lawn);

    // Low seaside balustrade wall along outer Bulvar edge (X = 34.2)
    const wall = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.15, len), oldWallMat);
    wall.position.set(34.2, 0.58, zc);
    wall.castShadow = true;
    wall.receiveShadow = true;
    group.add(wall);
    addBoxCollider(34.2, zc, 1.4, len, 'wall');
  }

  // Central Bulvar Architectural Fountain Plaza (across from Qız Qalası!)
  const fountainGroup = new THREE.Group();
  fountainGroup.position.set(24.0, 0, 22);
  const fRim = new THREE.Mesh(
    new THREE.TorusGeometry(4.2, 0.45, 10, 28).rotateX(Math.PI / 2),
    oldWallMat
  );
  fRim.position.y = 0.45;
  fountainGroup.add(fRim);
  const fWater = new THREE.Mesh(
    new THREE.CircleGeometry(3.9, 28).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x3894b8, emissive: 0x1c4c68, emissiveIntensity: 0.45, roughness: 0.14, metalness: 0.35 })
  );
  fWater.position.y = 0.48;
  fountainGroup.add(fWater);
  const fSpire = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.55, 3.2, 12),
    lampEmissiveMat
  );
  fSpire.position.y = 1.6;
  fountainGroup.add(fSpire);
  group.add(fountainGroup);

  // Bulvar seaside white curved café pavilions along the coastal promenade
  const pavilionMat = new THREE.MeshStandardMaterial({ color: 0xeae4da, roughness: 0.45, metalness: 0.15 });
  for (const pz of [76, -58, -220, -390, -760, -940]) {
    const pav = new THREE.Group();
    pav.position.set(26.5, 0, pz);
    const roof = new THREE.Mesh(
      new THREE.CylinderGeometry(4.6, 5.2, 0.65, 18),
      pavilionMat
    );
    roof.position.y = 3.8;
    roof.castShadow = true;
    pav.add(roof);
    const core = new THREE.Mesh(
      new THREE.CylinderGeometry(2.6, 2.8, 3.4, 16),
      lampEmissiveMat
    );
    core.position.y = 1.8;
    pav.add(core);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 3.6, 8), pavilionMat);
      col.position.set(Math.cos(a) * 4.1, 1.8, Math.sin(a) * 4.1);
      pav.add(col);
    }
    group.add(pav);
  }

  // --- 2A-2. "SOYUQ ƏLLƏR, İSTİ ÜRƏK" Iconic Baku Charity Fair Plaza on Bulvar (Z: -356..-268)! ---
  const fairZ0 = SOYUQ_ELLER_Z_RANGE[0];
  const fairZ1 = SOYUQ_ELLER_Z_RANGE[1];
  const fairCenterZ = (fairZ0 + fairZ1) * 0.5; // -312
  const fairLen = fairZ1 - fairZ0; // 88m

  // Glossy dark-and-cream concentric arc-patterned marble terrace jutting slightly over Caspian shore!
  const fairFloorMat = new THREE.MeshStandardMaterial({
    map: textures.fairPlazaMap,
    roughness: 0.22,
    metalness: 0.28,
  });
  const fairDeck = new THREE.Mesh(new THREE.BoxGeometry(38.5, 0.36, fairLen), fairFloorMat);
  fairDeck.position.set(33.5, -0.175, fairCenterZ);
  fairDeck.receiveShadow = true;
  group.add(fairDeck);

  // Outer balustrade wrapping sea side (X = 52.6), north & south terrace edges
  const fWallMat = oldWallMat;
  for (const [wx, wz, ww, wd] of [
    [52.6, fairCenterZ, 1.1, fairLen],
    [43.2, fairZ1 - 0.5, 19.0, 1.1],
    [43.2, fairZ0 + 0.5, 19.0, 1.1],
  ]) {
    const fw = new THREE.Mesh(new THREE.BoxGeometry(ww, 1.15, wd), fWallMat);
    fw.position.set(wx, 0.58, wz);
    fw.receiveShadow = true;
    group.add(fw);
    addBoxCollider(wx, wz, ww + 0.3, wd + 0.3, 'wall');
  }

  // Materials for the 6 green wagon kiosks matching the user's photo!
  const kioskGreenMat = new THREE.MeshStandardMaterial({ color: 0x265928, roughness: 0.68, metalness: 0.08 });
  const kioskRoofMat = new THREE.MeshStandardMaterial({ map: textures.fairRoofPattern, roughness: 0.48, metalness: 0.08 });
  const kioskWheelMat = new THREE.MeshStandardMaterial({
    color: 0xe32424,
    emissive: 0xd91818,
    emissiveIntensity: 0.72,
    roughness: 0.28,
  });
  const kioskGlowMat = new THREE.MeshBasicMaterial({ color: 0xffe48c });
  const kioskCounterMat = new THREE.MeshStandardMaterial({
    color: 0x4b2f1d,
    emissive: 0xffb34d,
    emissiveIntensity: 0.55,
    roughness: 0.55,
  });

  const stallLabels = ['LORİS', 'BAKI QUTABI', 'CHAY CHI', 'BİR DOXSAN', 'SNACK BAR', 'İSTİ ÜRƏK'];
  const buildSpokedWheel = (rad: number): THREE.Group => {
    const wg = new THREE.Group();
    const rim = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.085, 8, 18), kioskWheelMat);
    wg.add(rim);
    for (let i = 0; i < 4; i++) {
      const sp = new THREE.Mesh(new THREE.BoxGeometry(rad * 1.9, 0.065, 0.065), kioskWheelMat);
      sp.rotation.z = (i * Math.PI) / 4;
      wg.add(sp);
    }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.12, 10).rotateX(Math.PI / 2), kioskGlowMat);
    wg.add(hub);
    return wg;
  };

  stallLabels.forEach((label, idx) => {
    const kz = -280 - idx * 12.2;
    const kx = 41.2;
    const kg = new THREE.Group();
    kg.position.set(kx, 0, kz);
    // Rotate so front counter faces -X toward the patterned plaza & Neftçilər prospekti!
    kg.rotation.y = -Math.PI * 0.5;

    // Lower green wooden wagon base
    const base = new THREE.Mesh(new THREE.BoxGeometry(6.6, 1.55, 3.6), kioskGreenMat);
    base.position.y = 1.0;
    base.castShadow = true;
    base.receiveShadow = true;
    kg.add(base);

    // Side & back walls leaving warm glowing serving alcove open at front (+Z in local kiosk coords)
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(6.6, 2.3, 0.45), kioskGreenMat);
    backWall.position.set(0, 2.9, -1.58);
    kg.add(backWall);
    for (const sx of [-3.08, 3.08]) {
      const sideW = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.3, 3.6), kioskGreenMat);
      sideW.position.set(sx, 2.9, 0);
      kg.add(sideW);
    }

    // Warm golden illuminated interior serving counter
    const alcove = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.85, 1.8), kioskCounterMat);
    alcove.position.set(0, 2.75, 0.45);
    kg.add(alcove);
    const counterShelf = new THREE.Mesh(new THREE.BoxGeometry(6.1, 0.18, 0.9), new THREE.MeshStandardMaterial({ color: 0xe6dac6, roughness: 0.5 }));
    counterShelf.position.set(0, 1.82, 1.75);
    kg.add(counterShelf);

    // Glowing yellow-gold fairy LED strips lining counter frame & lower skirt
    for (const lx of [-2.85, 2.85]) {
      const vStrip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.15, 0.14), kioskGlowMat);
      vStrip.position.set(lx, 2.82, 1.84);
      kg.add(vStrip);
    }
    const hStripTop = new THREE.Mesh(new THREE.BoxGeometry(5.85, 0.14, 0.14), kioskGlowMat);
    hStripTop.position.set(0, 3.88, 1.84);
    kg.add(hStripTop);
    const hStripBot = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.12, 0.12), kioskGlowMat);
    hStripBot.position.set(0, 0.42, 1.85);
    kg.add(hStripBot);

    // Iconic red/white patterned curved arched wagon roof!
    const roofBox = new THREE.Mesh(new THREE.BoxGeometry(7.5, 1.05, 4.4), kioskRoofMat);
    roofBox.position.set(0, 4.48, 0.05);
    roofBox.castShadow = true;
    kg.add(roofBox);
    const roofArch = new THREE.Mesh(
      new THREE.CylinderGeometry(2.1, 2.1, 7.6, 16, 1, false, 0, Math.PI).rotateZ(Math.PI * 0.5),
      kioskRoofMat
    );
    roofArch.scale.set(1, 0.52, 1);
    roofArch.position.set(0, 4.92, 0.05);
    kg.add(roofArch);

    // White framed shop signboard facing plaza
    const signC = document.createElement('canvas');
    signC.width = 512;
    signC.height = 128;
    const sc = signC.getContext('2d')!;
    sc.fillStyle = '#f6f2eb';
    sc.fillRect(0, 0, 512, 128);
    sc.strokeStyle = '#9c2028';
    sc.lineWidth = 10;
    sc.strokeRect(6, 6, 500, 116);
    sc.fillStyle = '#1e2420';
    sc.font = 'bold 54px sans-serif';
    sc.textAlign = 'center';
    sc.textBaseline = 'middle';
    sc.fillText(label, 256, 66);
    const sTex = new THREE.CanvasTexture(signC);
    sTex.colorSpace = THREE.SRGBColorSpace;
    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(3.5, 0.88, 0.16),
      new THREE.MeshBasicMaterial({ map: sTex })
    );
    signBoard.position.set(0, 4.55, 2.3);
    kg.add(signBoard);

    // 2 Iconic glowing RED spoked wagon wheels mounted on front ends!
    for (const wx of [-2.45, 2.45]) {
      const wheel = buildSpokedWheel(0.95);
      wheel.position.set(wx, 0.95, 1.98);
      kg.add(wheel);
    }

    group.add(kg);
  });
  addBoxCollider(41.2, -311, 5.2, 70, 'building');

  // 5 Green stylized Christmas-tree standing cocktail tables (matches photo!)
  const tableMat = new THREE.MeshStandardMaterial({ color: 0x1e5c3e, roughness: 0.65 });
  for (let i = 0; i < 5; i++) {
    const tg = new THREE.Group();
    tg.position.set(33.2, 0, -285 - i * 13.0);
    const topDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.08, 16), tableMat);
    topDisc.position.y = 1.25;
    tg.add(topDisc);
    const treeFinA = new THREE.Mesh(new THREE.ConeGeometry(0.72, 1.75, 4), tableMat);
    treeFinA.position.y = 0.88;
    tg.add(treeFinA);
    const treeFinB = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.55, 4), tableMat);
    treeFinB.position.y = 1.15;
    treeFinB.rotation.y = Math.PI * 0.25;
    tg.add(treeFinB);
    group.add(tg);
  }

  // Fluffy pink & white cotton candy stand near Snack Bar kiosk!
  const ccStand = new THREE.Group();
  ccStand.position.set(35.8, 0, -333);
  const ccPole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.10, 2.5, 8), kioskGlowMat);
  ccPole.position.y = 1.25;
  ccStand.add(ccPole);
  const pinkMat = new THREE.MeshStandardMaterial({ color: 0xf4a8c0, roughness: 0.92, emissive: 0x6c243a, emissiveIntensity: 0.25 });
  const whiteCottonMat = new THREE.MeshStandardMaterial({ color: 0xfaf2f4, roughness: 0.92 });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), i % 2 === 0 ? pinkMat : whiteCottonMat);
    puff.position.set(Math.cos(a) * 0.34, 1.55 + (i % 3) * 0.38, Math.sin(a) * 0.34);
    ccStand.add(puff);
  }
  group.add(ccStand);

  // Festive illuminated New Year / Winter Fair corner fir tree!
  const fairTree = new THREE.Group();
  fairTree.position.set(29.0, 0, -274.5);
  const firMat = new THREE.MeshStandardMaterial({ color: 0x1b4f2b, roughness: 0.85 });
  for (let tier = 0; tier < 4; tier++) {
    const rad = 3.2 - tier * 0.65;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(rad, 3.4, 12), firMat);
    cone.position.y = 2.4 + tier * 2.15;
    cone.castShadow = true;
    fairTree.add(cone);
  }
  const starTop = new THREE.Mesh(new THREE.OctahedronGeometry(0.65), kioskGlowMat);
  starTop.position.y = 10.9;
  fairTree.add(starTop);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const h = 2.0 + (i % 5) * 1.4;
    const r = Math.max(0.5, 3.0 - h * 0.28);
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 8, 8),
      i % 2 === 0 ? kioskWheelMat : kioskGlowMat
    );
    orb.position.set(Math.cos(a) * r, h, Math.sin(a) * r);
    fairTree.add(orb);
  }
  group.add(fairTree);

  // Overhead crisscrossing colorful triangular festival pennant strings + fairy lights!
  const pennantColors = [0x1c6fd4, 0xf27d1c, 0x0fb5a4, 0xf0c929, 0xd4227b, 0x2fb344, 0xf2ede4, 0x7b4ce2];
  const pennantMats = pennantColors.map((hex) => new THREE.MeshBasicMaterial({ color: hex, side: THREE.DoubleSide }));
  const triGeo = new THREE.ConeGeometry(0.42, 0.85, 3);
  triGeo.rotateX(Math.PI);

  const wireMat = new THREE.MeshBasicMaterial({ color: 0x242028 });
  const poleFairMat = new THREE.MeshStandardMaterial({ color: 0x1e1d24, metalness: 0.65, roughness: 0.45 });
  for (let pz = -275; pz >= -349; pz -= 14.8) {
    // Support poles on road edge (X=16.5) & kiosk edge (X=38.5)
    for (const px of [16.5, 38.5]) {
      const fPole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 7.6, 8), poleFairMat);
      fPole.position.set(px, 3.8, pz);
      group.add(fPole);
    }
    // Overhead span cable
    const cable = new THREE.Mesh(new THREE.BoxGeometry(22.2, 0.06, 0.06), wireMat);
    cable.position.set(27.5, 7.1, pz);
    group.add(cable);
    // Colorful triangular pennants + warm tiny bulb every other flag
    for (let i = 0; i < 16; i++) {
      const fx = 17.6 + i * 1.32;
      const sag = Math.sin((i / 15) * Math.PI) * 0.65;
      const flag = new THREE.Mesh(triGeo, pennantMats[(i + Math.abs(Math.round(pz))) % pennantMats.length]);
      flag.position.set(fx, 6.68 - sag, pz);
      group.add(flag);
      if (i % 2 === 0) {
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 6), kioskGlowMat);
        bulb.position.set(fx + 0.5, 7.05 - sag, pz);
        group.add(bulb);
      }
    }
  }

  // Welcoming illuminated "SOYUQ ƏLLƏR · İSTİ ÜRƏK" roadside arch facing Neftçilər prospekti!
  const archFairCanvas = document.createElement('canvas');
  archFairCanvas.width = 512;
  archFairCanvas.height = 128;
  const afCtx = archFairCanvas.getContext('2d')!;
  afCtx.fillStyle = '#8f1d24';
  afCtx.fillRect(0, 0, 512, 128);
  afCtx.strokeStyle = '#f5d47a';
  afCtx.lineWidth = 8;
  afCtx.strokeRect(5, 5, 502, 118);
  afCtx.fillStyle = '#ffffff';
  afCtx.font = 'bold 40px sans-serif';
  afCtx.textAlign = 'center';
  afCtx.textBaseline = 'middle';
  afCtx.fillText('SOYUQ ƏLLƏR · İSTİ ÜRƏK', 256, 64);
  const archFairTex = new THREE.CanvasTexture(archFairCanvas);
  archFairTex.colorSpace = THREE.SRGBColorSpace;
  const fairSignBoard = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 2.1, 13.5),
    new THREE.MeshBasicMaterial({ map: archFairTex })
  );
  fairSignBoard.position.set(16.5, 7.6, fairCenterZ);
  group.add(fairSignBoard);

  // West sidewalk curb strip along Neftçilər prospekti (extended down to hill ramp Z=-1080!)
  const westSidewalkSegs: Array<[number, number]> = [
    [HILL_RAMP_START_Z, -150],
    [-118, -32],
    [16, 86],
    [118, 255],
  ];
  for (const [z0, z1] of westSidewalkSegs) {
    const len = z1 - z0;
    const sw = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.20, len), sidewalkMat);
    sw.position.set(-ROAD_MAIN_HALF_W - 3.0, 0.04, (z0 + z1) * 0.5);
    sw.receiveShadow = true;
    group.add(sw);
  }

  // Drivable Cross-Streets & Old City Cobblestone Loop!
  const addCrossRoad = (cx: number, cz: number, w: number, l: number, useCobble = false, rotY = 0) => {
    const geo = new THREE.PlaneGeometry(w, l);
    const mat = useCobble ? cobbleMat : sideRoadMat;
    const m = new THREE.Mesh(geo, mat);
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = rotY;
    m.position.set(cx, 0.02, cz);
    m.receiveShadow = true;
    group.add(m);
  };

  // Azneft connecting avenue (south-west, Z = -134, from boulevard to X = -104)
  addCrossRoad(-56, -134, 92, 22, false, 0);
  // North cross street (İstiqlaliyyət connector, Z = 102, from boulevard to X = -104)
  addCrossRoad(-56, 102, 92, 22, false, 0);
  // Outer back avenue running parallel to Neftçilər prospekti at X = -96
  addCrossRoad(-96, -16, 18, 256, false, 0);

  // İçərişəhər (Old City) cobblestone entrance lane at Z = -8 (connects boulevard X=-14 to outer street X=-96)
  addCrossRoad(-56, -8, 86, 16, true, 0);
  // Inner Old City north-south narrow cobbled lane at X = -64
  addCrossRoad(-64, -71, 14, 134, true, 0);
  // Old City & Qız Qalası open cobblestone plaza facing Neftçilər prospekti
  const oldPlaza = new THREE.Mesh(new THREE.PlaneGeometry(58, 50), cobbleMat);
  oldPlaza.rotation.x = -Math.PI / 2;
  oldPlaza.position.set(-46, 0.015, 20);
  oldPlaza.receiveShadow = true;
  group.add(oldPlaza);

  // Grounded north turnaround stone barrier & embankment (never floats in night mode!)
  const northCapBase = new THREE.Mesh(new THREE.BoxGeometry(48, 0.45, 8.0), sidewalkMat);
  northCapBase.position.set(0, 0.22, 260);
  northCapBase.receiveShadow = true;
  group.add(northCapBase);
  const northCapWall = new THREE.Mesh(new THREE.BoxGeometry(44, 2.2, 2.4), oldWallMat);
  northCapWall.position.set(0, 1.1, 258.5);
  northCapWall.receiveShadow = true;
  group.add(northCapWall);
  const northBackWall = new THREE.Mesh(new THREE.BoxGeometry(120, 8.0, 4.0), neoclassicMat);
  northBackWall.position.set(0, 4.0, 268);
  group.add(northBackWall);
  addBoxCollider(0, 258, 46, 3.5, 'wall');

  // West perimeter low balustrade along outer road
  addBoxCollider(-112, -16, 3, 290, 'wall');

  // Coastal highway overhead/roadside green distance signs leading forward to Dəniz Mall & hilltop Flag Square!
  const addHighwaySign = (x: number, y: number, z: number, title: string, subtitle: string) => {
    const sc = document.createElement('canvas');
    sc.width = 512;
    sc.height = 160;
    const ctx = sc.getContext('2d')!;
    ctx.fillStyle = '#15543c';
    ctx.fillRect(0, 0, 512, 160);
    ctx.strokeStyle = '#f4f0e8';
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, 500, 148);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 46px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, 256, 70);
    ctx.fillStyle = '#f4d37e';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText(subtitle, 256, 124);
    const tex = new THREE.CanvasTexture(sc);
    tex.colorSpace = THREE.SRGBColorSpace;
    const postMat = new THREE.MeshStandardMaterial({ color: 0x3b3d44, metalness: 0.65, roughness: 0.4 });
    const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 7.6, 8), postMat);
    postL.position.set(x - 3.6, y + 3.8, z);
    group.add(postL);
    const postR = postL.clone();
    postR.position.x = x + 3.6;
    group.add(postR);
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(8.2, 2.55, 0.24),
      new THREE.MeshBasicMaterial({ map: tex })
    );
    board.position.set(x, y + 7.2, z);
    group.add(board);
  };

  addHighwaySign(19.5, 0, -245, 'DƏNİZ MALL →', '2.0 KM');
  addHighwaySign(19.5, 0, -455, 'DƏNİZ MALL →', '0.6 KM');
  addHighwaySign(-17.5, 0, -760, '↑ BAYRAQ MEYDANI', 'TƏPƏ · 5.5 KM');
  addHighwaySign(-17.5, 0, -1020, '↑ BAYRAQ TƏPƏSİ', 'YOXUŞ · 2.5 KM');

  // --- 2B. DƏNİZ MALL Waterfront Pier & Iconic 8-Petal Lotus Star Building (Z = -580, 3 km ahead!) ---
  const plazaMat = new THREE.MeshStandardMaterial({
    map: textures.marblePlazaMap,
    roughness: 0.42,
    metalness: 0.12,
  });

  const mallCenterX = DENIZ_MALL_CENTER.x;
  const mallCenterZ = DENIZ_MALL_CENTER.z;
  const mallPierLen = DENIZ_MALL_Z_RANGE[1] - DENIZ_MALL_Z_RANGE[0];

  // Wide coastal pier esplanade bridging off Neftçilər prospekti (X: 14.5..98, Z: -635..-525)
  const mallPier = new THREE.Mesh(new THREE.BoxGeometry(84, 0.36, mallPierLen), plazaMat);
  mallPier.position.set(56, -0.175, mallCenterZ);
  mallPier.receiveShadow = true;
  group.add(mallPier);

  // Clean approach asphalt lane turning east from Neftçilər prospekti toward Deniz Mall entrance
  const mallDrive = new THREE.Mesh(new THREE.PlaneGeometry(36, 30), roadMat);
  mallDrive.rotation.x = -Math.PI / 2;
  mallDrive.position.set(26, 0.014, mallCenterZ);
  mallDrive.receiveShadow = true;
  group.add(mallDrive);

  const addParapet = (cx: number, cz: number, w: number, d: number, baseY = 0) => {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, 1.25, d), oldWallMat);
    wall.position.set(cx, baseY + 0.62, cz);
    wall.castShadow = true;
    wall.receiveShadow = true;
    group.add(wall);
    addBoxCollider(cx, cz, w + 0.4, d + 0.4, 'wall');
  };
  // Deniz Mall seaside parapets (leaving wide open drive entry along west edge X = 14.5!)
  addParapet(97.5, mallCenterZ, 1.3, mallPierLen);
  addParapet(65.5, DENIZ_MALL_Z_RANGE[1] - 0.5, 64, 1.3);
  addParapet(65.5, DENIZ_MALL_Z_RANGE[0] + 0.5, 64, 1.3);

  // Iconic 8-Petal Star/Lotus Deniz Mall Architecture!
  const mallGroup = new THREE.Group();
  mallGroup.position.set(mallCenterX, 0, mallCenterZ);

  const mallWhiteMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4f2ee,
    roughness: 0.24,
    metalness: 0.14,
    clearcoat: 0.65,
    clearcoatRoughness: 0.18,
  });
  const mallGlassMat = new THREE.MeshStandardMaterial({
    map: textures.denizMallGlass,
    emissive: new THREE.Color(0xffba6a),
    emissiveMap: textures.denizMallGlass,
    emissiveIntensity: 0.42,
    roughness: 0.18,
    metalness: 0.58,
  });

  // Main stepped circular podium base
  const mallBase = new THREE.Mesh(
    new THREE.CylinderGeometry(24.5, 25.6, 5.2, 24),
    mallGlassMat
  );
  mallBase.position.y = 2.6;
  mallBase.castShadow = true;
  mallBase.receiveShadow = true;
  mallGroup.add(mallBase);

  const baseTrim = new THREE.Mesh(
    new THREE.TorusGeometry(25.2, 0.55, 8, 32).rotateX(Math.PI / 2),
    mallWhiteMat
  );
  baseTrim.position.y = 5.2;
  mallGroup.add(baseTrim);

  // 8 Sculpted Radial Star/Lotus Petals sweeping upward!
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    const petalPivot = new THREE.Group();
    petalPivot.rotation.y = angle;

    // White angled curved wing shell
    const wing = new THREE.Mesh(
      new THREE.BoxGeometry(16.5, 11.5, 8.6),
      mallWhiteMat
    );
    wing.position.set(16.2, 9.2, 0);
    wing.rotation.z = -0.36;
    wing.castShadow = true;
    wing.receiveShadow = true;
    petalPivot.add(wing);

    // Sculpted white pointed tip fin extending outward
    const tip = new THREE.Mesh(
      new THREE.ConeGeometry(5.6, 13.5, 4).rotateZ(-Math.PI * 0.5 - 0.14),
      mallWhiteMat
    );
    tip.scale.set(1, 0.55, 1.05);
    tip.position.set(27.5, 11.2, 0);
    tip.castShadow = true;
    petalPivot.add(tip);

    // Warm glass window strip nested beneath each petal wing
    const glassUnder = new THREE.Mesh(
      new THREE.BoxGeometry(15.0, 7.6, 7.6),
      mallGlassMat
    );
    glassUnder.position.set(15.4, 6.2, 0);
    glassUnder.rotation.z = -0.18;
    petalPivot.add(glassUnder);

    mallGroup.add(petalPivot);
  }

  // Soaring Central Glass Atrium Dome & Glowing Golden Skylight Spire
  const centerDrum = new THREE.Mesh(
    new THREE.CylinderGeometry(11.8, 14.2, 16.5, 24),
    mallGlassMat
  );
  centerDrum.position.y = 13.0;
  centerDrum.castShadow = true;
  mallGroup.add(centerDrum);

  const domeCap = new THREE.Mesh(
    new THREE.SphereGeometry(11.9, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.52),
    mallWhiteMat
  );
  domeCap.position.y = 21.0;
  mallGroup.add(domeCap);

  const domeSpire = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.65, 14, 12),
    lampEmissiveMat
  );
  domeSpire.position.y = 35.5;
  mallGroup.add(domeSpire);

  // Crisp illuminated sign canopy facing west toward Neftçilər prospekti (-X)
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 512;
  signCanvas.height = 128;
  const sCtx = signCanvas.getContext('2d')!;
  sCtx.fillStyle = '#152035';
  sCtx.fillRect(0, 0, 512, 128);
  sCtx.strokeStyle = '#f0d49a';
  sCtx.lineWidth = 6;
  sCtx.strokeRect(4, 4, 504, 120);
  sCtx.fillStyle = '#ffffff';
  sCtx.font = 'bold 54px sans-serif';
  sCtx.textAlign = 'center';
  sCtx.textBaseline = 'middle';
  sCtx.fillText('DƏNİZ MALL', 256, 66);
  const signTex = new THREE.CanvasTexture(signCanvas);
  signTex.colorSpace = THREE.SRGBColorSpace;
  const mallSign = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 3.2, 13.5),
    new THREE.MeshBasicMaterial({ map: signTex })
  );
  mallSign.position.set(-25.6, 8.2, 0);
  mallGroup.add(mallSign);

  // Warm waterfront globe lights around Deniz Mall perimeter
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const glb = new THREE.Mesh(new THREE.SphereGeometry(0.38, 8, 8), lampEmissiveMat);
    glb.position.set(Math.cos(a) * 28.5, 1.3, Math.sin(a) * 28.5);
    mallGroup.add(glb);
  }
  group.add(mallGroup);
  addBoxCollider(mallCenterX, mallCenterZ, 44, 44, 'building');

  // --- 2C. Smooth Coastal Hill Ramp (-1080..-1380 -> Y: 0..24m) climbing up to Bayraq Meydanı! ---
  const rampLen = HILL_RAMP_START_Z - HILL_RAMP_END_Z; // 300m smooth hill climb
  const rampSegsZ = 40;
  const rampRoadMat = roadMat.clone();
  const rampMap = textures.asphaltMap.clone();
  rampMap.needsUpdate = true;
  rampMap.repeat.set(1, 10);
  rampRoadMat.map = rampMap;
  const rampRough = textures.asphaltRoughness.clone();
  rampRough.needsUpdate = true;
  rampRough.repeat.set(1, 10);
  rampRoadMat.roughnessMap = rampRough;

  const rampGeo = new THREE.PlaneGeometry(ROAD_MAIN_HALF_W * 2, rampLen, 2, rampSegsZ);
  rampGeo.rotateX(-Math.PI / 2);
  const rampCenterZ = (HILL_RAMP_START_Z + HILL_RAMP_END_Z) * 0.5;
  const rPos = rampGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < rPos.count; i++) {
    const wz = rPos.getZ(i) + rampCenterZ;
    rPos.setY(i, getGroundY(0, wz) + 0.008);
  }
  rPos.needsUpdate = true;
  rampGeo.computeVertexNormals();
  const rampRoad = new THREE.Mesh(rampGeo, rampRoadMat);
  rampRoad.position.set(0, 0, rampCenterZ);
  rampRoad.receiveShadow = true;
  group.add(rampRoad);

  // Solid grassy/limestone hill embankment beneath the ramp so it never floats from any angle!
  const hillSlopeMat = new THREE.MeshStandardMaterial({ color: 0x4b513e, roughness: 0.94 });
  const rampSideWallMat = new THREE.MeshStandardMaterial({ map: textures.oldCityWall, roughness: 0.85 });
  const buildRampSide = (sideSign: number, innerOffset: number, outerWidth: number) => {
    const sGeo = new THREE.BoxGeometry(outerWidth, 1, rampLen / rampSegsZ + 0.4);
    for (let s = 0; s < rampSegsZ; s++) {
      const zMid = HILL_RAMP_START_Z - ((s + 0.5) / rampSegsZ) * rampLen;
      const yTop = getGroundY(0, zMid);
      const colH = Math.max(1.2, yTop + 1.0);
      const block = new THREE.Mesh(sGeo, sideSign > 0 ? rampSideWallMat : hillSlopeMat);
      block.scale.set(1, colH, 1);
      block.position.set(sideSign * (ROAD_MAIN_HALF_W + innerOffset + outerWidth * 0.5), yTop - colH * 0.5, zMid);
      block.receiveShadow = true;
      group.add(block);
    }
  };
  buildRampSide(1, 0, 5.5);   // Sea-side stone viaduct wall
  buildRampSide(-1, 0, 26.0); // Land-side green hillside shoulder

  // Continuous sloped ramp guardrails + warm amber climbing beacon lights every 18m!
  const railPostMat = new THREE.MeshStandardMaterial({ color: 0xd8d3c9, metalness: 0.55, roughness: 0.4 });
  for (let z = HILL_RAMP_START_Z; z >= HILL_RAMP_END_Z; z -= 18) {
    const gy = getGroundY(0, z);
    for (const sx of [-ROAD_MAIN_HALF_W - 0.8, ROAD_MAIN_HALF_W + 0.8]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.3, 0.45), railPostMat);
      post.position.set(sx, gy + 0.65, z);
      group.add(post);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), lampEmissiveMat);
      cap.position.set(sx, gy + 1.4, z);
      group.add(cap);
    }
  }
  addBoxCollider(-ROAD_MAIN_HALF_W - 1.6, rampCenterZ, 1.6, rampLen, 'wall');
  addBoxCollider(ROAD_MAIN_HALF_W + 1.6, rampCenterZ, 1.6, rampLen, 'wall');

  // --- 2D. Dövlət Bayrağı Meydanı — Hilltop Coastal Peninsula (Y = 24m, Z: -1380..-1510!) ---
  const flagPlazaTopZ = HILL_RAMP_END_Z;
  const flagCenterX = FLAG_CENTER.x;
  const flagCenterZ = FLAG_CENTER.z;
  const flagY = FLAG_PLATEAU_Y;

  // Massive grounded stone cliff & hillside base supporting the elevated Flag Square plateau down into the sea!
  const cliffBase = new THREE.Mesh(new THREE.BoxGeometry(92, flagY + 2, 138), rampSideWallMat);
  cliffBase.position.set(16, (flagY - 2) * 0.5 - 0.25, -1445);
  cliffBase.receiveShadow = true;
  group.add(cliffBase);

  // Sloped green land-side hill apron blending cliffBase into western terrain
  const westHillApron = new THREE.Mesh(
    new THREE.ConeGeometry(92, flagY + 12, 18),
    hillSlopeMat
  );
  westHillApron.position.set(-48, (flagY - 12) * 0.5, -1435);
  group.add(westHillApron);

  // Grand marble hilltop esplanade resting at Y = 24.005 (allows shadows & skidmarks cleanly above!)
  const flagPlaza = new THREE.Mesh(new THREE.BoxGeometry(86, 0.36, 130), plazaMat);
  flagPlaza.position.set(16, flagY - 0.175, -1445);
  flagPlaza.receiveShadow = true;
  group.add(flagPlaza);

  // Smooth connector asphalt apron bridging hill crest into Flag Square marble
  const flagEntry = new THREE.Mesh(new THREE.PlaneGeometry(29, 28), roadMat);
  flagEntry.rotation.x = -Math.PI / 2;
  flagEntry.position.set(0, flagY + 0.012, flagPlazaTopZ - 14);
  flagEntry.receiveShadow = true;
  group.add(flagEntry);

  // Decorative dark granite inlaid compass rings around flagpole pedestal
  const ringDarkMat = new THREE.MeshStandardMaterial({
    color: 0x2f282c,
    roughness: 0.38,
    metalness: 0.25,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const outerRingInlay = new THREE.Mesh(
    new THREE.RingGeometry(18.5, 20.4, 48).rotateX(-Math.PI / 2),
    ringDarkMat
  );
  outerRingInlay.position.set(flagCenterX, flagY + 0.016, flagCenterZ);
  group.add(outerRingInlay);

  const innerRingInlay = new THREE.Mesh(
    new THREE.RingGeometry(11.5, 13.0, 48).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({
      color: 0x8b2e33,
      roughness: 0.5,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  innerRingInlay.position.set(flagCenterX, flagY + 0.018, flagCenterZ);
  group.add(innerRingInlay);

  // Elevated sea parapet walls wrapping east, south, west, and north-east edge
  addParapet(58.5, -1445, 1.3, 130, flagY);       // East Caspian overlook edge
  addParapet(16, -1509.5, 86, 1.3, flagY);       // Far edge facing open sea
  addParapet(-26.5, -1445, 1.3, 130, flagY);     // West cliffside edge
  addParapet(37.0, flagPlazaTopZ - 0.5, 42, 1.3, flagY); // North-east overlook rail

  // Monumental Stepped Pedestal & Giant 108m Flagpole atop the hill!
  const flagGroup = new THREE.Group();
  flagGroup.position.set(flagCenterX, flagY, flagCenterZ);

  const step1 = new THREE.Mesh(
    new THREE.CylinderGeometry(7.8, 8.6, 0.85, 8),
    new THREE.MeshStandardMaterial({ color: 0xbda992, roughness: 0.55, metalness: 0.08 })
  );
  step1.position.y = 0.42;
  step1.receiveShadow = true;
  flagGroup.add(step1);

  const step2 = new THREE.Mesh(
    new THREE.CylinderGeometry(5.6, 6.2, 1.15, 8),
    new THREE.MeshStandardMaterial({ color: 0x3b3135, roughness: 0.42, metalness: 0.25 })
  );
  step2.position.y = 1.42;
  step2.castShadow = true;
  flagGroup.add(step2);

  // Bronze ornamental collar
  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(3.4, 4.1, 2.2, 16),
    new THREE.MeshStandardMaterial({ color: 0xc2974e, roughness: 0.32, metalness: 0.78 })
  );
  collar.position.y = 3.0;
  flagGroup.add(collar);

  // Soaring 108m tapering steel flagpole (peaks at 135m above sea level!)
  const poleMast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 1.48, 108, 16),
    new THREE.MeshStandardMaterial({ color: 0xe6e4de, roughness: 0.24, metalness: 0.86 })
  );
  poleMast.position.y = 57;
  poleMast.castShadow = true;
  flagGroup.add(poleMast);

  // Golden finial sphere at peak
  const finial = new THREE.Mesh(
    new THREE.SphereGeometry(1.15, 14, 12),
    new THREE.MeshStandardMaterial({ color: 0xf4c45d, emissive: 0x996515, emissiveIntensity: 0.35, roughness: 0.2, metalness: 0.9 })
  );
  finial.position.y = 111.5;
  flagGroup.add(finial);

  // Architectural warm uplight bollards encircling pedestal
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 1.35, 8), poleMast.material);
    bollard.position.set(Math.cos(a) * 9.8, 0.68, Math.sin(a) * 9.8);
    flagGroup.add(bollard);
    const bGlow = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), lampEmissiveMat);
    bGlow.position.set(Math.cos(a) * 9.8, 1.45, Math.sin(a) * 9.8);
    flagGroup.add(bGlow);
  }

  // Flag Square corner floodlight masts (tall glowing beacons visible from Deniz Mall!)
  for (const [fx, fz] of [
    [-16, -1398],
    [48, -1398],
    [-16, -1490],
    [48, -1490],
  ]) {
    const mPole = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.36, 16, 8), new THREE.MeshStandardMaterial({ color: 0x26242b, metalness: 0.7, roughness: 0.4 }));
    mPole.position.set(fx, flagY + 8, fz);
    group.add(mPole);
    const mLamp = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.85, 1.6), lampBulbMat);
    mLamp.position.set(fx, flagY + 16.2, fz);
    group.add(mLamp);
  }

  // Giant Animated Waving Azerbaijan Tricolor Flag (42m x 21m)
  const flagWidth = 42;
  const flagHeight = 21;
  const flagGeo = new THREE.PlaneGeometry(flagWidth, flagHeight, 26, 10);
  flagGeo.translate(flagWidth * 0.5, 0, 0);
  const flagBasePos = new Float32Array(flagGeo.attributes.position.array);
  const flagMat = new THREE.MeshStandardMaterial({
    map: textures.azFlagTexture,
    side: THREE.DoubleSide,
    roughness: 0.58,
    metalness: 0.04,
    emissive: new THREE.Color(0x283244),
    emissiveMap: textures.azFlagTexture,
    emissiveIntensity: 0.42,
  });
  const flagMesh = new THREE.Mesh(flagGeo, flagMat);
  flagMesh.position.set(0.45, 98.5, 0);
  flagMesh.rotation.y = 0.25;
  flagGroup.add(flagMesh);

  group.add(flagGroup);
  addBoxCollider(flagCenterX, flagCenterZ, 16.4, 16.4, 'building');

  // --- 3. Iconic Vaulted Old City Stone Arch Gate (Video 00:03!) ---
  const archGroup = new THREE.Group();
  archGroup.position.set(-22, 0, -8);
  // Two sturdy stone piers on either side of the 16m cobbled lane
  for (const sz of [-8.8, 8.8]) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(6.8, 9.2, 4.2), oldWallMat);
    pier.position.set(0, 4.6, sz);
    pier.castShadow = true;
    pier.receiveShadow = true;
    archGroup.add(pier);
    addBoxCollider(-22, -8 + sz, 6.8, 4.2, 'arch-pillar');
  }
  // Arch lintel bridge high above cars (clear driving height = 6.2m!)
  const archTop = new THREE.Mesh(new THREE.BoxGeometry(7.2, 3.2, 21.8), oldWallMat);
  archTop.position.set(0, 10.6, 0);
  archTop.castShadow = true;
  archGroup.add(archTop);
  // Decorative crenellations along top
  for (let bz = -9; bz <= 9; bz += 3.0) {
    const merlon = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.2, 1.8), oldWallMat);
    merlon.position.set(2.4, 12.6, bz);
    archGroup.add(merlon);
  }
  // Inner warm stone arch curve (semi-torus)
  const archCurve = new THREE.Mesh(
    new THREE.TorusGeometry(6.9, 0.72, 10, 24, Math.PI).rotateY(Math.PI / 2),
    oldWallMat
  );
  archCurve.position.set(0, 6.1, 0);
  archGroup.add(archCurve);
  // Hanging warm lantern under arch
  const archLantern = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.6, 0.45), lampEmissiveMat);
  archLantern.position.set(0, 8.6, 0);
  archGroup.add(archLantern);
  group.add(archGroup);

  // --- 4. Helper for Baku Buildings & Wooden Balconies (Eyvan) ---
  const addBuilding = (
    cx: number,
    cz: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    opts: { balconies?: boolean; dome?: boolean; carpetStall?: boolean; addCollider?: boolean } = {}
  ) => {
    const bGroup = new THREE.Group();
    bGroup.position.set(cx, 0, cz);

    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.y = h * 0.5;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    bGroup.add(mesh);

    // Cornice roof lip
    const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.8, 0.9, d + 0.8), roofMat);
    cap.position.y = h + 0.4;
    bGroup.add(cap);

    // Traditional wooden cantilevered balconies (şəbəkə/eyvan) seen in the video!
    if (opts.balconies) {
      for (const bz of [-d * 0.25, d * 0.25]) {
        const eyvan = new THREE.Mesh(new THREE.BoxGeometry(1.7, 2.8, 3.6), woodMat);
        eyvan.position.set(w * 0.5 + 0.65, Math.min(h * 0.52, 6.8), bz);
        eyvan.castShadow = true;
        bGroup.add(eyvan);
        const eWin = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.5), lampBulbMat);
        eWin.position.set(w * 0.5 + 1.52, Math.min(h * 0.54, 7.0), bz);
        eWin.rotation.y = Math.PI / 2;
        bGroup.add(eWin);
      }
      // Small wall lantern
      const lantern = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.5, 0.35), lampEmissiveMat);
      lantern.position.set(w * 0.5 + 0.4, 3.2, 0);
      bGroup.add(lantern);
    }

    if (opts.carpetStall) {
      const carpet = new THREE.Mesh(
        new THREE.BoxGeometry(0.35, 3.6, 6.8),
        new THREE.MeshStandardMaterial({ map: textures.carpetTexture, roughness: 0.9 })
      );
      carpet.position.set(w * 0.5 + 0.3, 2.1, 0);
      bGroup.add(carpet);
      const awning = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.16, 7.2), woodMat);
      awning.position.set(w * 0.5 + 0.6, 4.0, 0);
      bGroup.add(awning);
    }

    if (opts.dome) {
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(Math.min(w, d) * 0.32, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
        copperDomeMat
      );
      dome.position.y = h + 0.8;
      bGroup.add(dome);
    }

    group.add(bGroup);
    if (opts.addCollider !== false) {
      addBoxCollider(cx, cz, w, d, 'building');
    }
  };

  // --- 5. Iconic Grand Corner Boulevard Hotel (Inspired by Four Seasons Baku!) ---
  const hotelGroup = new THREE.Group();
  hotelGroup.position.set(-34, 0, 56);
  const hotelMain = new THREE.Mesh(new THREE.BoxGeometry(28, 26, 36), hotelMat);
  hotelMain.position.y = 13;
  hotelMain.castShadow = true;
  hotelMain.receiveShadow = true;
  hotelGroup.add(hotelMain);

  // Iconic rounded corner turret facing boulevard & Azneft
  const turret = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 7.6, 28, 24), hotelMat);
  turret.position.set(11.5, 14, 15.5);
  turret.castShadow = true;
  hotelGroup.add(turret);

  const turretDome = new THREE.Mesh(
    new THREE.SphereGeometry(7.0, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.54),
    copperDomeMat
  );
  turretDome.position.set(11.5, 28, 15.5);
  hotelGroup.add(turretDome);

  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.9, 5.2, 10), lampEmissiveMat);
  spire.position.set(11.5, 36.2, 15.5);
  hotelGroup.add(spire);

  // Red entrance canopy facing Neftçilər prospekti
  const canopy = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 0.45, 7.4),
    new THREE.MeshStandardMaterial({ color: 0x7c1f28, roughness: 0.6 })
  );
  canopy.position.set(16.0, 4.2, 0);
  hotelGroup.add(canopy);
  group.add(hotelGroup);
  addBoxCollider(-34, 56, 30, 38, 'building');

  // --- 6. Iconic Maiden Tower (Qız Qalası) — Enhanced Prominent Landmark! ---
  const maidenGroup = new THREE.Group();
  maidenGroup.position.set(-38, 0, 22);

  // Stepped circular stone plinth terrace
  const maidenBase = new THREE.Mesh(
    new THREE.CylinderGeometry(9.4, 10.2, 0.65, 28),
    sidewalkMat
  );
  maidenBase.position.y = 0.32;
  maidenBase.receiveShadow = true;
  maidenGroup.add(maidenBase);

  // Main battered/tapered limestone cylindrical tower (30m high)
  const maidenBody = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 8.3, 30, 28), oldWallMat);
  maidenBody.position.y = 15.5;
  maidenBody.castShadow = true;
  maidenBody.receiveShadow = true;
  maidenGroup.add(maidenBody);

  // Signature projecting buttress wing (çıxıntı) angled cleanly toward the boulevard/sea
  const wingGroup = new THREE.Group();
  wingGroup.rotation.y = 0.42;
  const maidenWing = new THREE.Mesh(new THREE.BoxGeometry(6.8, 28.5, 6.2), oldWallMat);
  maidenWing.position.set(7.2, 14.6, 0);
  maidenWing.castShadow = true;
  maidenWing.receiveShadow = true;
  wingGroup.add(maidenWing);
  const wingEnd = new THREE.Mesh(
    new THREE.CylinderGeometry(3.1, 3.3, 28.5, 16),
    oldWallMat
  );
  wingEnd.position.set(10.6, 14.6, 0);
  wingEnd.castShadow = true;
  wingGroup.add(wingEnd);
  maidenGroup.add(wingGroup);

  // Crisp signature horizontal ribbed masonry bands wrapping the tower
  for (let i = 0; i < 11; i++) {
    const my = 3.2 + i * 2.45;
    const t = my / 30;
    const rad = THREE.MathUtils.lerp(8.25, 6.85, t);
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(rad, 0.20, 6, 28).rotateX(Math.PI / 2),
      oldWallMat
    );
    band.position.y = my;
    maidenGroup.add(band);
  }

  // Arched dark wooden entrance portal facing the boulevard (+X)
  const portalFrame = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 4.4, 3.2),
    new THREE.MeshStandardMaterial({ color: 0xa68964, roughness: 0.85 })
  );
  portalFrame.position.set(7.8, 2.5, 2.8);
  portalFrame.rotation.y = -0.35;
  maidenGroup.add(portalFrame);
  const portalDoor = new THREE.Mesh(new THREE.BoxGeometry(0.4, 3.6, 2.0), woodMat);
  portalDoor.position.set(8.25, 2.2, 2.95);
  portalDoor.rotation.y = -0.35;
  maidenGroup.add(portalDoor);

  // Warm narrow vertical arrow-slit windows (mazğallar)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    const slit = new THREE.Mesh(new THREE.BoxGeometry(0.55, 2.2, 0.35), lampEmissiveMat);
    const my = 11 + (i % 3) * 6.5;
    const rad = THREE.MathUtils.lerp(8.2, 6.85, my / 30);
    slit.position.set(Math.cos(a) * rad, my, Math.sin(a) * rad);
    slit.rotation.y = -a;
    maidenGroup.add(slit);
  }

  // Crenellated stone crown parapet & warm architectural rim glow
  const maidenCrown = new THREE.Mesh(new THREE.CylinderGeometry(7.1, 6.9, 1.8, 28), oldWallMat);
  maidenCrown.position.y = 30.8;
  maidenGroup.add(maidenCrown);
  const maidenTop = new THREE.Mesh(new THREE.CylinderGeometry(6.4, 6.4, 0.6, 24), roofMat);
  maidenTop.position.y = 31.2;
  maidenGroup.add(maidenTop);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const merlon = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.25, 1.4), oldWallMat);
    merlon.position.set(Math.cos(a) * 6.8, 32.1, Math.sin(a) * 6.8);
    merlon.rotation.y = -a;
    maidenGroup.add(merlon);
  }

  // Warm architectural uplight globes around Maiden Tower base
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const ul = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), lampEmissiveMat);
    ul.position.set(Math.cos(a) * 9.3, 0.85, Math.sin(a) * 9.3);
    maidenGroup.add(ul);
  }

  group.add(maidenGroup);
  addBoxCollider(-38, 22, 16.5, 16.5, 'building');

  // --- 7. Classic Old City & Neoclassical Boulevard Blocks ---
  // Inside İçərişəhər (between X=-24 and X=-90, Z=-115 to -20)
  addBuilding(-40, -40, 18, 12, 28, oldWallMat, { balconies: true, carpetStall: true });
  addBuilding(-40, -82, 18, 14, 30, neoclassicMat, { balconies: true });
  addBuilding(-42, -108, 16, 11, 18, oldWallMat, { balconies: true });
  addBuilding(-80, -34, 14, 12, 22, oldWallMat, { balconies: true });
  addBuilding(-80, -68, 14, 13, 28, oldWallMat, { balconies: true, carpetStall: true });
  addBuilding(-80, -100, 14, 11, 20, neoclassicMat, { balconies: true });
  // Southern İçərişəhər townhouses facing plaza
  addBuilding(-78, 14, 15, 13, 24, oldWallMat, { balconies: true, carpetStall: true });
  addBuilding(-78, 52, 15, 16, 28, neoclassicMat, { dome: true });

  // Grand Neoclassical blocks along North Neftçilər prospekti (Z = 128..235)
  addBuilding(-36, 144, 24, 20, 44, neoclassicMat, { dome: true });
  addBuilding(-36, 196, 24, 22, 44, neoclassicMat, { balconies: false });
  addBuilding(-74, 144, 22, 24, 42, hotelMat, { dome: true });
  addBuilding(-74, 198, 22, 19, 44, neoclassicMat);

  // South of Azneft (Z = -165..-235)
  addBuilding(-36, -172, 24, 18, 38, neoclassicMat, { dome: true });
  addBuilding(-36, -218, 24, 20, 36, neoclassicMat);

  // Outer West background city skyline (behind X = -112)
  const modernMat = new THREE.MeshStandardMaterial({
    map: textures.modernFacade,
    roughness: 0.45,
    metalness: 0.42,
  });
  const bgBlocks: Array<[number, number, number, number, number]> = [
    [-136, 180, 26, 34, 30],
    [-138, 110, 24, 28, 34],
    [-136, 42, 26, 26, 38],
    [-134, -22, 24, 22, 32],
    [-138, -88, 26, 28, 34],
    [-142, 232, 28, 42, 28],
    [-38, 260, 42, 30, 24],
    [-92, 264, 34, 38, 24],
    [-58, -284, 32, 24, 24],
  ];
  for (const [bx, bz, bw, bh, bd] of bgBlocks) {
    addBuilding(bx, bz, bw, bh, bd, bh > 30 ? modernMat : neoclassicMat, { addCollider: false });
  }

  // --- 7B. Coastal Baku Buildings & Bayıl District (Opposite the road, Dəniz Mall & Hill Ramp!) ---
  const addElevatedBuilding = (
    cx: number,
    baseY: number,
    cz: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    opts: { dome?: boolean; balconies?: boolean; addCollider?: boolean } = {}
  ) => {
    const bGroup = new THREE.Group();
    bGroup.position.set(cx, baseY, cz);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.y = h * 0.5;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    bGroup.add(mesh);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 1.0, 1.0, d + 1.0), roofMat);
    cap.position.y = h + 0.5;
    bGroup.add(cap);
    if (opts.dome) {
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(Math.min(w, d) * 0.28, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
        copperDomeMat
      );
      dome.position.y = h + 1.0;
      bGroup.add(dome);
    }
    group.add(bGroup);
    if (opts.addCollider) {
      addBoxCollider(cx, cz, w, d, 'building');
    }
  };

  // Front row lining the opposite (west, -X) side of Neftçilər prospekti down to hill ramp (Z = -265..-1060)
  const coastalFrontBlocks: Array<[number, number, number, number, number, 'neo' | 'hotel' | 'mod', boolean]> = [
    [-38, -278, 24, 22, 42, 'neo', true],
    [-38, -338, 24, 28, 44, 'mod', false],
    [-38, -398, 24, 24, 42, 'hotel', true],
    [-38, -456, 24, 20, 38, 'neo', false],
    // Grand buildings directly opposite Dəniz Mall (Z = -515..-645)!
    [-40, -522, 26, 26, 46, 'hotel', true],
    [-40, -582, 28, 34, 48, 'mod', false],
    [-40, -646, 26, 24, 44, 'neo', true],
    // Bayıl boulevard apartment blocks leading to the Flag Square hill!
    [-38, -714, 24, 28, 46, 'neo', false],
    [-38, -778, 24, 32, 44, 'mod', false],
    [-38, -844, 24, 24, 46, 'hotel', true],
    [-38, -912, 24, 26, 42, 'neo', false],
    [-38, -978, 24, 30, 46, 'mod', false],
    [-38, -1042, 24, 22, 38, 'neo', true],
  ];
  for (const [cx, cz, w, h, d, kind, dome] of coastalFrontBlocks) {
    const mat = kind === 'hotel' ? hotelMat : kind === 'mod' ? modernMat : neoclassicMat;
    addElevatedBuilding(cx, 0, cz, w, h, d, mat, { dome, addCollider: true });
  }

  // Taller second-row Baku skyline rising behind the front coastal row (Z = -260..-1080)
  const coastalBackSkyline: Array<[number, number, number, number, number, 'neo' | 'hotel' | 'mod']> = [
    [-86, -295, 28, 40, 40, 'mod'],
    [-92, -370, 30, 48, 38, 'mod'],
    [-86, -455, 28, 36, 42, 'hotel'],
    [-94, -540, 32, 54, 44, 'mod'],
    [-88, -625, 30, 44, 42, 'hotel'],
    [-96, -710, 30, 52, 40, 'mod'],
    [-88, -805, 28, 38, 42, 'neo'],
    [-96, -895, 32, 50, 44, 'mod'],
    [-86, -985, 28, 42, 40, 'hotel'],
    [-98, -1060, 30, 46, 38, 'mod'],
  ];
  for (const [cx, cz, w, h, d, kind] of coastalBackSkyline) {
    const mat = kind === 'hotel' ? hotelMat : kind === 'mod' ? modernMat : neoclassicMat;
    addElevatedBuilding(cx, 0, cz, w, h, d, mat, { addCollider: false });
  }

  // Terraced Bayıl hillside residential blocks rising along the west side of the Flag Square hill ramp!
  const hillSideBlocks: Array<[number, number, number, number, number, 'neo' | 'hotel' | 'mod']> = [
    [-58, -1125, 26, 26, 38, 'neo'],
    [-60, -1190, 26, 32, 40, 'hotel'],
    [-58, -1255, 26, 28, 38, 'mod'],
    [-62, -1322, 26, 34, 40, 'neo'],
    [-108, -1160, 32, 46, 42, 'mod'],
    [-112, -1245, 30, 42, 42, 'hotel'],
    [-108, -1330, 32, 50, 42, 'mod'],
  ];
  for (const [cx, cz, w, h, d, kind] of hillSideBlocks) {
    const gy = getGroundY(0, cz);
    const mat = kind === 'hotel' ? hotelMat : kind === 'mod' ? modernMat : neoclassicMat;
    addElevatedBuilding(cx, Math.max(0, gy - 1.5), cz, w, h, d, mat, { dome: kind === 'hotel', addCollider: false });
  }

  // --- 8. Iconic FLAME TOWERS (Alov Qüllələri) rising on SW hillside! ---
  const flameGroup = new THREE.Group();
  flameGroup.position.set(-108, 14, -198);

  // Flat-topped green terraced hillside plateau so all 3 separated towers sit solidly grounded
  const hill = new THREE.Mesh(
    new THREE.CylinderGeometry(78, 94, 28, 28),
    new THREE.MeshStandardMaterial({ color: 0x354236, roughness: 0.94 })
  );
  hill.position.set(-4, -14, -4);
  flameGroup.add(hill);

  const flameTowerStates: Array<{
    mat: THREE.MeshStandardMaterial;
    emissiveMap: THREE.CanvasTexture;
    phaseX: number;
    phaseY: number;
    speedX: number;
    speedY: number;
  }> = [];

  // Generous spacing and slight outward curve keep clear sky gaps between all 3 towers
  const towerConfigs = [
    { x: -46, z: 40, h: 126, w: 12.2, cx: -6, cz: 4, ry: 0.28, phaseX: 0.0, phaseY: 0.0, speedX: 0.08, speedY: 0.085 },
    { x: 0, z: -4, h: 148, w: 13.8, cx: 0, cz: 0, ry: -0.22, phaseX: 0.33, phaseY: -0.1, speedX: 0.095, speedY: 0.1 },
    { x: 38, z: -48, h: 112, w: 11.4, cx: 6, cz: -4, ry: 0.65, phaseX: 0.67, phaseY: -0.2, speedX: 0.072, speedY: 0.078 },
  ];
  for (const tc of towerConfigs) {
    const emTex = textures.flameEmissive.clone();
    emTex.wrapS = THREE.RepeatWrapping;
    emTex.wrapT = THREE.RepeatWrapping;
    emTex.colorSpace = THREE.SRGBColorSpace;
    emTex.needsUpdate = true;

    const tMat = new THREE.MeshStandardMaterial({
      map: textures.flameFacade,
      emissiveMap: emTex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 1.7,
      roughness: 0.22,
      metalness: 0.62,
      side: THREE.DoubleSide,
    });
    const tGeo = createFlameTowerGeometry(tc.h, tc.w, tc.cx, tc.cz);
    const tower = new THREE.Mesh(tGeo, tMat);
    tower.position.set(tc.x, 0, tc.z);
    tower.rotation.y = tc.ry;
    flameGroup.add(tower);
    flameTowerStates.push({
      mat: tMat,
      emissiveMap: emTex,
      phaseX: tc.phaseX,
      phaseY: tc.phaseY,
      speedX: tc.speedX,
      speedY: tc.speedY,
    });
  }
  const flameMat = flameTowerStates[0].mat;
  group.add(flameGroup);

  // --- 9. Baku Ferris Wheel ("Baku Eye") rotating gently on Caspian waterfront ---
  const ferrisGroup = new THREE.Group();
  ferrisGroup.position.set(52, 0, 108);
  const fwSteel = new THREE.MeshStandardMaterial({ color: 0xded9cf, roughness: 0.35, metalness: 0.65 });
  // Support legs
  for (const side of [-1, 1]) {
    const legA = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.9, 32, 10), fwSteel);
    legA.position.set(side * 4.5, 14, -7.5);
    legA.rotation.x = 0.42;
    ferrisGroup.add(legA);
    const legB = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.9, 32, 10), fwSteel);
    legB.position.set(side * 4.5, 14, 7.5);
    legB.rotation.x = -0.42;
    ferrisGroup.add(legB);
  }
  const ferrisWheel = new THREE.Group();
  ferrisWheel.position.set(0, 27, 0);
  const outerRim = new THREE.Mesh(new THREE.TorusGeometry(21, 0.55, 8, 36), fwSteel);
  outerRim.rotation.y = Math.PI / 2;
  ferrisWheel.add(outerRim);
  const innerRim = new THREE.Mesh(new THREE.TorusGeometry(15, 0.35, 6, 28), lampEmissiveMat);
  innerRim.rotation.y = Math.PI / 2;
  ferrisWheel.add(innerRim);
  const cabinMat = new THREE.MeshStandardMaterial({ color: 0xf4ebe0, roughness: 0.3 });
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 42, 6), fwSteel);
    spoke.rotation.x = a;
    ferrisWheel.add(spoke);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.8, 2.0), cabinMat);
    cab.position.set(0, Math.cos(a) * 21, Math.sin(a) * 21);
    ferrisWheel.add(cab);
  }
  ferrisGroup.add(ferrisWheel);
  group.add(ferrisGroup);

  // --- 10. Instanced Boulevard Lampposts & Warm Golden Trees (extended down to hill ramp Z=-1070!) ---
  const lampPositions: Array<{ x: number; z: number; armDir: number }> = [];
  for (let z = HILL_RAMP_START_Z + 10; z <= 230; z += 32) {
    // East Bulvar lamps (skip wide Deniz Mall pier & Soyuq Əllər fair opening)
    const inFair = z >= SOYUQ_ELLER_Z_RANGE[0] - 6 && z <= SOYUQ_ELLER_Z_RANGE[1] + 6;
    if (!inFair && (z < DENIZ_MALL_Z_RANGE[0] - 4 || z > DENIZ_MALL_Z_RANGE[1] + 4)) {
      lampPositions.push({ x: 17.5, z, armDir: -1 });
    }
    // West sidewalk lamps where not inside cross streets
    const inGap = (z > -148 && z < -120) || (z > -20 && z < 8) || (z > 88 && z < 116);
    if (!inGap) {
      lampPositions.push({ x: -16.5, z, armDir: 1 });
    }
  }

  const poleGeo = new THREE.CylinderGeometry(0.11, 0.16, 6.8, 8);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x222026, roughness: 0.55, metalness: 0.65 });
  const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, lampPositions.length);
  const globeGeo = new THREE.SphereGeometry(0.38, 10, 8);
  const globeInst = new THREE.InstancedMesh(globeGeo, lampBulbMat, lampPositions.length);
  const dummy = new THREE.Object3D();

  lampPositions.forEach((lp, i) => {
    dummy.position.set(lp.x, 3.4, lp.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    poleInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(lp.x + lp.armDir * 0.45, 7.0, lp.z);
    dummy.updateMatrix();
    globeInst.setMatrixAt(i, dummy.matrix);
  });
  poleInst.instanceMatrix.needsUpdate = true;
  globeInst.instanceMatrix.needsUpdate = true;
  poleInst.computeBoundingSphere();
  globeInst.computeBoundingSphere();
  group.add(poleInst, globeInst);

  // Boulevard Trees (Instanced trunks + warm golden-olive crowns all down the Bulvar park!)
  const treeCoords: Array<[number, number]> = [];
  for (let z = HILL_RAMP_START_Z + 14; z <= 225; z += 24) {
    // Keep fountain plaza, Soyuq Əllər fair & Deniz Mall entrance pier open!
    const inFair = z >= SOYUQ_ELLER_Z_RANGE[0] - 6 && z <= SOYUQ_ELLER_Z_RANGE[1] + 6;
    if (!inFair && (z < DENIZ_MALL_Z_RANGE[0] - 4 || z > DENIZ_MALL_Z_RANGE[1] + 4) && Math.abs(z - 22) > 12) {
      treeCoords.push([28.5, z]);
      if (
        Math.abs(z - 76) > 10 &&
        Math.abs(z + 58) > 10 &&
        Math.abs(z + 220) > 10 &&
        Math.abs(z + 390) > 10 &&
        Math.abs(z + 760) > 10 &&
        Math.abs(z + 940) > 10
      ) {
        treeCoords.push([22.5, z + 7]);
      }
    }
    if (Math.abs(z - 102) > 18 && Math.abs(z + 134) > 18 && Math.abs(z + 8) > 16) {
      if (z % 2 !== 0) treeCoords.push([-20.5, z]);
    }
  }
  const trunkGeo = new THREE.CylinderGeometry(0.24, 0.34, 3.4, 8);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b3328, roughness: 0.92 });
  const crownGeo = new THREE.IcosahedronGeometry(2.8, 1);
  const crownMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0.02 });

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCoords.length);
  const crownInst = new THREE.InstancedMesh(crownGeo, crownMat, treeCoords.length);
  const crownColors = [
    new THREE.Color('#6a7239'),
    new THREE.Color('#7f7a38'),
    new THREE.Color('#536b38'),
    new THREE.Color('#95823b'),
  ];

  treeCoords.forEach(([tx, tz], i) => {
    const s = 0.86 + (i % 5) * 0.08;
    dummy.position.set(tx, 1.7 * s, tz);
    dummy.scale.set(s, s, s);
    dummy.rotation.set(0, i * 0.7, 0);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(tx, 4.9 * s, tz);
    dummy.scale.set(s * 1.05, s * 0.88, s * 1.05);
    dummy.updateMatrix();
    crownInst.setMatrixAt(i, dummy.matrix);
    crownInst.setColorAt(i, crownColors[i % crownColors.length]);
  });
  trunkInst.instanceMatrix.needsUpdate = true;
  crownInst.instanceMatrix.needsUpdate = true;
  if (crownInst.instanceColor) crownInst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  crownInst.computeBoundingSphere();
  group.add(trunkInst, crownInst);

  // --- 11. Traffic Paths (Closed loops for colored AI 06 & 07 traffic!) ---
  const trafficPaths: TrafficLanePath[] = [
    // Northbound right lane on Neftçilər prospekti -> loops via Z=102 -> X=-96 -> Z=-134 -> back!
    {
      closed: true,
      speed: 13.5,
      points: [
        new THREE.Vector3(4.0, 0, -210),
        new THREE.Vector3(4.0, 0, -134),
        new THREE.Vector3(4.0, 0, 102),
        new THREE.Vector3(4.0, 0, 195),
        new THREE.Vector3(-4.0, 0, 195),
        new THREE.Vector3(-4.0, 0, -210),
      ],
    },
    // Southbound lane cruising opposite side
    {
      closed: true,
      speed: 12.0,
      points: [
        new THREE.Vector3(-10.2, 0, 190),
        new THREE.Vector3(-10.2, 0, -134),
        new THREE.Vector3(-92, 0, -134),
        new THREE.Vector3(-92, 0, 102),
        new THREE.Vector3(-10.2, 0, 102),
      ],
    },
  ];

  const updateEnvironment = (mode: TimeMode, elapsed: number) => {
    // Realistic Caspian sea breeze rippling through the giant Azerbaijan flag!
    const posAttr = flagGeo.attributes.position as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    for (let i = 0; i < posAttr.count; i++) {
      const i3 = i * 3;
      const bx = flagBasePos[i3];
      const by = flagBasePos[i3 + 1];
      const ratio = bx / flagWidth; // 0 pinned to pole, 1 free trailing edge
      const wave =
        Math.sin(bx * 0.22 - elapsed * 3.8 + by * 0.08) * 2.15 +
        Math.sin(bx * 0.48 - elapsed * 6.2) * 0.65;
      arr[i3 + 2] = wave * Math.pow(ratio, 1.15);
      // Slight natural droop & flutter along Y
      arr[i3 + 1] = by - ratio * ratio * 1.1 + Math.cos(bx * 0.18 - elapsed * 3.1) * 0.45 * ratio;
    }
    posAttr.needsUpdate = true;
    flagGeo.computeVertexNormals();

    // Gentle animated Caspian Sea shimmer & bobbing bay yachts
    textures.seaWaterMap.offset.x = elapsed * 0.012;
    textures.seaWaterMap.offset.y = elapsed * 0.008;
    for (const bt of bayBoats) {
      bt.g.position.y = bt.baseY + Math.sin(elapsed * 1.1 + bt.phase) * 0.16;
      bt.g.rotation.z = Math.sin(elapsed * 0.8 + bt.phase) * 0.03;
    }

    // Animate Azerbaijan tricolor LED waves flowing upward and rippling around each Flame Tower
    const baseFlameIntensity = mode === 'night' ? 2.35 : mode === 'sunset' ? 1.75 : 0.92;
    for (let i = 0; i < flameTowerStates.length; i++) {
      const ft = flameTowerStates[i];
      ft.emissiveMap.offset.x = (elapsed * ft.speedX + ft.phaseX) % 1;
      ft.emissiveMap.offset.y = -(elapsed * ft.speedY - ft.phaseY) % 1;
      const towerPulse = 0.9 + 0.18 * Math.sin(elapsed * 1.45 + i * 2.1);
      ft.mat.emissive.setHex(0xffffff);
      ft.mat.emissiveIntensity = baseFlameIntensity * towerPulse;
    }

    if (mode === 'sunset') {
      seaMat.color.setHex(0x1f6c9a);
      seaMat.emissive.setHex(0x0c3456);
      seaMat.emissiveIntensity = 0.44;
      foamMat.color.setHex(0xe8eef4);
      foamMat.opacity = 0.42;
      flagMat.emissiveIntensity = 0.45;
      lampBulbMat.color.setHex(0xffde8a);
      lampEmissiveMat.emissiveIntensity = 1.6;
      roadMat.roughness = 0.44;
    } else if (mode === 'night') {
      seaMat.color.setHex(0x0e3252);
      seaMat.emissive.setHex(0x0a1e3c);
      seaMat.emissiveIntensity = 0.45;
      foamMat.color.setHex(0x88b4d2);
      foamMat.opacity = 0.26;
      flagMat.emissiveIntensity = 0.72;
      lampBulbMat.color.setHex(0xffe7a8);
      lampEmissiveMat.emissiveIntensity = 2.4;
      roadMat.roughness = 0.36;
    } else {
      seaMat.color.setHex(0x2180b5);
      seaMat.emissive.setHex(0x0f496e);
      seaMat.emissiveIntensity = 0.22;
      foamMat.color.setHex(0xf2f8fc);
      foamMat.opacity = 0.56;
      flagMat.emissiveIntensity = 0.12;
      lampBulbMat.color.setHex(0xdcdad2);
      lampEmissiveMat.emissiveIntensity = 0.1;
      roadMat.roughness = 0.64;
    }
  };

  return {
    group,
    colliders,
    trafficPaths,
    ferrisWheel,
    seaMat,
    flameMat,
    lampBulbMat,
    lampLightMats,
    updateEnvironment,
    dispose: () => {
      flameTowerStates.forEach((ft) => ft.emissiveMap.dispose());
      group.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) {
            m.material.forEach((mat) => mat.dispose());
          } else {
            m.material.dispose();
          }
        }
      });
    },
  };
}
