import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { ISLANDS, MAPS_CONFIG } from './data.js?v=20261213v37';

export const HEX_R = 2.02;
export const HEX_SPACING = 2.58;

export function axialToWorld(q, r, elevation = 0) {
  const x = HEX_SPACING * Math.sqrt(3) * (q + r / 2);
  const z = HEX_SPACING * 1.5 * r;
  return new THREE.Vector3(x, elevation, z);
}

export function getIslandWorldPos(isl, extraY = 0) {
  if (!isl) return new THREE.Vector3(0, extraY, 0);
  if (typeof isl.worldX === 'number' && typeof isl.worldZ === 'number') {
    return new THREE.Vector3(isl.worldX, (isl.elevation || 0) + extraY, isl.worldZ);
  }
  return axialToWorld(isl.q || 0, isl.r || 0, (isl.elevation || 0) + extraY);
}

export function hexDistance(a, b) {
  const dq = a.q - b.q;
  const dr = a.r - b.r;
  return (Math.abs(dq) + Math.abs(dq + dr) + Math.abs(dr)) / 2;
}

// Legacy exports kept for module compatibility
export function createToonGradient() {
  const colors = new Uint8Array([70, 170, 255]);
  const tex = new THREE.DataTexture(colors, 3, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}

export const TOON_GRADIENT = createToonGradient();
export function addComicEdges(mesh) { return mesh; }
export function addInkHull(mesh) { return mesh; }

// Deterministic PRNG for clean, repeatable diorama details
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// =========================================================
// Procedural Hand-Painted Stylized PBR Texture Library
// =========================================================
function createTextureLibrary() {
  const cache = new Map();

  function makeCanvas(size = 256) {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    return c;
  }

  function wrapTex(canvas, repeatX = 1, repeatY = 1, isColor = true) {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  function getStucco() {
    if (cache.has('stucco')) return cache.get('stucco');
    const c = makeCanvas(256);
    const ctx = c.getContext('2d');
    const rand = mulberry32(101);
    ctx.fillStyle = '#f6f3ee';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 420; i++) {
      const x = rand() * 256;
      const y = rand() * 256;
      const r = 4 + rand() * 14;
      const v = Math.floor(236 + rand() * 18);
      ctx.fillStyle = `rgba(${v},${v - 2},${v - 6},0.16)`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = wrapTex(c, 1.5, 1.5, true);
    cache.set('stucco', tex);
    return tex;
  }

  function getStone() {
    if (cache.has('stone')) return cache.get('stone');
    const c = makeCanvas(256);
    const ctx = c.getContext('2d');
    const rand = mulberry32(202);
    ctx.fillStyle = '#dcd7d0';
    ctx.fillRect(0, 0, 256, 256);

    const rows = 6;
    const rh = 256 / rows;
    for (let row = 0; row < rows; row++) {
      const cols = 4;
      const cw = 256 / cols;
      const offset = (row % 2) * (cw * 0.5);
      for (let col = -1; col <= cols; col++) {
        const bx = col * cw + offset;
        const by = row * rh;
        const shade = Math.floor(212 + rand() * 34);
        ctx.fillStyle = `rgb(${shade},${shade - 2},${shade - 6})`;
        ctx.fillRect(bx + 2, by + 2, cw - 4, rh - 4);
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fillRect(bx + 3, by + 3, cw - 6, 3);
        ctx.fillStyle = 'rgba(60,55,50,0.16)';
        ctx.fillRect(bx + 2, by + rh - 4, cw - 4, 2);
      }
    }
    const tex = wrapTex(c, 2, 1.4, true);
    cache.set('stone', tex);
    return tex;
  }

  function getShingles() {
    if (cache.has('shingles')) return cache.get('shingles');
    const c = makeCanvas(256);
    const ctx = c.getContext('2d');
    const rand = mulberry32(303);
    ctx.fillStyle = '#e5e5e5';
    ctx.fillRect(0, 0, 256, 256);
    const rows = 8;
    const rh = 256 / rows;
    const cols = 8;
    const cw = 256 / cols;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (cw * 0.5);
      for (let col = -1; col <= cols; col++) {
        const x = col * cw + off;
        const y = r * rh;
        const v = Math.floor(218 + rand() * 30);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.beginPath();
        ctx.roundRect(x + 1.5, y + 1.5, cw - 3, rh - 3, 5);
        ctx.fill();
        ctx.strokeStyle = 'rgba(30,30,35,0.16)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
    const tex = wrapTex(c, 2, 2, true);
    cache.set('shingles', tex);
    return tex;
  }

  function getWood() {
    if (cache.has('wood')) return cache.get('wood');
    const c = makeCanvas(256);
    const ctx = c.getContext('2d');
    const rand = mulberry32(404);
    ctx.fillStyle = '#e6d5c1';
    ctx.fillRect(0, 0, 256, 256);
    const planks = 6;
    const pw = 256 / planks;
    for (let p = 0; p < planks; p++) {
      const x = p * pw;
      const v = Math.floor(218 + rand() * 26);
      ctx.fillStyle = `rgb(${v},${v - 10},${v - 22})`;
      ctx.fillRect(x + 1, 0, pw - 2, 256);
      for (let g = 0; g < 8; g++) {
        ctx.fillStyle = 'rgba(110,70,35,0.08)';
        ctx.fillRect(x + 3 + rand() * (pw - 8), 0, 1.5, 256);
      }
    }
    const tex = wrapTex(c, 1, 1, true);
    cache.set('wood', tex);
    return tex;
  }

  function getTurf() {
    if (cache.has('turf')) return cache.get('turf');
    const c = makeCanvas(256);
    const ctx = c.getContext('2d');
    const rand = mulberry32(505);
    ctx.fillStyle = '#f2f5f0';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 600; i++) {
      const x = rand() * 256;
      const y = rand() * 256;
      const r = 3 + rand() * 11;
      const bright = rand() > 0.48 ? '255,255,255,0.18' : '180,200,175,0.16';
      ctx.fillStyle = `rgba(${bright})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = wrapTex(c, 1.2, 1.2, true);
    cache.set('turf', tex);
    return tex;
  }

  function getCobble() {
    if (cache.has('cobble')) return cache.get('cobble');
    const c = makeCanvas(256);
    const ctx = c.getContext('2d');
    const rand = mulberry32(606);
    ctx.fillStyle = '#ece9e4';
    ctx.fillRect(0, 0, 256, 256);
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const x = col * 32 + (row % 2) * 16;
        const y = row * 32;
        const v = Math.floor(225 + rand() * 24);
        ctx.fillStyle = `rgb(${v},${v - 1},${v - 4})`;
        ctx.beginPath();
        ctx.roundRect((x % 256) + 2, y + 2, 27, 27, 7);
        ctx.fill();
      }
    }
    const tex = wrapTex(c, 1.4, 1.4, true);
    cache.set('cobble', tex);
    return tex;
  }

  function getAoDecal() {
    if (cache.has('aoDecal')) return cache.get('aoDecal');
    const c = makeCanvas(128);
    const ctx = c.getContext('2d');
    const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
    grad.addColorStop(0, 'rgba(15, 23, 42, 0.42)');
    grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.18)');
    grad.addColorStop(1, 'rgba(15, 23, 42, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    cache.set('aoDecal', tex);
    return tex;
  }

  return { getStucco, getStone, getShingles, getWood, getTurf, getCobble, getAoDecal };
}

// Build a beveled rounded hexagon deck geometry
function createBeveledHexGeometry(radius, height, bevel = 0.08, cornerRound = 0.18) {
  const shape = new THREE.Shape();
  const pts = [];
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 + Math.PI / 6;
    pts.push(new THREE.Vector2(Math.cos(a) * radius, Math.sin(a) * radius));
  }
  for (let i = 0; i < 6; i++) {
    const prev = pts[(i + 5) % 6];
    const curr = pts[i];
    const next = pts[(i + 1) % 6];
    const d1 = prev.clone().sub(curr).normalize().multiplyScalar(cornerRound);
    const d2 = next.clone().sub(curr).normalize().multiplyScalar(cornerRound);
    const pStart = curr.clone().add(d1);
    const pEnd = curr.clone().add(d2);
    if (i === 0) shape.moveTo(pStart.x, pStart.y);
    else shape.lineTo(pStart.x, pStart.y);
    shape.quadraticCurveTo(curr.x, curr.y, pEnd.x, pEnd.y);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 4
  });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

// Build a beveled rounded diamond-square deck geometry (rotated PI/4 for 45° diamond edges)
function createBeveledDiamondSquareGeo(halfSize, height, bevel = 0.06, cornerRound = 0.22) {
  const s = halfSize;
  const r = Math.min(cornerRound, s * 0.45);
  const shape = new THREE.Shape();
  shape.moveTo(-s + r, -s);
  shape.lineTo(s - r, -s);
  shape.quadraticCurveTo(s, -s, s, -s + r);
  shape.lineTo(s, s - r);
  shape.quadraticCurveTo(s, s, s - r, s);
  shape.lineTo(-s + r, s);
  shape.quadraticCurveTo(-s, s, -s, s - r);
  shape.lineTo(-s, -s + r);
  shape.quadraticCurveTo(-s, -s, -s + r, -s);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 4
  });
  geo.rotateX(-Math.PI / 2);
  geo.rotateY(Math.PI / 4);
  return geo;
}

export function createWorld(scene, env, renderer, { mapId = 'classic', onLoaded } = {}) {
  const worldGroup = new THREE.Group();
  scene.add(worldGroup);

  const activeMap = MAPS_CONFIG[mapId] || MAPS_CONFIG.classic;
  const mapIslands = activeMap.islands;
  const mapDistricts = activeMap.districts || [];
  const isAstral = mapId === 'astral';

  const texLib = createTextureLibrary();
  const islandById = new Map();
  const districtById = new Map();
  const islandGroups = new Map();
  const adjacency = new Map();
  const interactiveMeshes = [];
  const animatedProps = [];
  const bounceTimers = new Map();
  const ownerFlags = new Map();
  const ownerHalos = new Map();
  const islandStatusEffects = new Map();
  const districtResonanceGroups = new Map();
  const tileRoadblockMeshes = new Map();
  const highlightBeacons = new Map();
  const propertyLandmarks = new Map();
  const districtEmblemTextures = new Map();
  const activeLandmarkBuilds = [];
  let previewRoadblockEntry = null;
  const shorelineRings = [];

  mapDistricts.forEach((d) => districtById.set(d.id, d));
  mapIslands.forEach((isl) => {
    islandById.set(isl.id, isl);
    adjacency.set(isl.id, []);
  });

  // Refined Stylized PBR Material Helpers
  const matCache = new Map();
  function pbrMat(color, opts = {}) {
    const {
      map = null,
      roughness = 0.72,
      metalness = 0.04,
      emissive = 0x000000,
      emissiveIntensity = 0,
      transparent = false,
      opacity = 1,
      side = THREE.FrontSide
    } = opts;
    const key = `${color}_${roughness}_${metalness}_${emissive}_${emissiveIntensity}_${transparent}_${opacity}_${side}_${map ? map.uuid : 'nomap'}`;
    if (!transparent && emissiveIntensity === 0 && matCache.has(key)) {
      return matCache.get(key);
    }
    const mat = new THREE.MeshStandardMaterial({
      color,
      map,
      roughness,
      metalness,
      emissive,
      emissiveIntensity,
      transparent,
      opacity,
      side
    });
    if (!transparent && emissiveIntensity === 0) matCache.set(key, mat);
    return mat;
  }

  const stuccoMat = (color, opts = {}) => pbrMat(color, { map: texLib.getStucco(), roughness: 0.78, ...opts });
  const stoneMat = (color, opts = {}) => pbrMat(color, { map: texLib.getStone(), roughness: 0.85, ...opts });
  const shingleMat = (color, opts = {}) => pbrMat(color, { map: texLib.getShingles(), roughness: 0.65, ...opts });
  const woodMat = (color, opts = {}) => pbrMat(color, { map: texLib.getWood(), roughness: 0.76, ...opts });
  const goldMat = () => pbrMat(0xf59e0b, { roughness: 0.26, metalness: 0.74 });
  const brassMat = () => pbrMat(0xd97706, { roughness: 0.32, metalness: 0.68 });
  const foliageMat = (color) => pbrMat(color, { map: texLib.getTurf(), roughness: 0.82, metalness: 0.0 });

  // Shared Dynamic Emissive Materials (glow at dusk & night)
  const matWinWarm = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xffb703,
    emissiveIntensity: 0,
    roughness: 0.18,
    metalness: 0.1
  });
  const matWinCool = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0,
    roughness: 0.18,
    metalness: 0.1
  });
  const matLampGlow = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfbbf24,
    emissiveIntensity: 0,
    roughness: 0.14
  });
  const matLavaGlow = new THREE.MeshStandardMaterial({
    color: 0xff4d4d,
    emissive: 0xff5400,
    emissiveIntensity: 0.65,
    roughness: 0.35
  });
  const matBeaconBeam = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const matBeamProxy = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfde047,
    emissiveIntensity: 0,
    transparent: true,
    opacity: 0.2
  });

  env.registerEmissive(matWinWarm, 2.0);
  env.registerEmissive(matWinCool, 1.8);
  env.registerEmissive(matLampGlow, 2.4);
  env.registerEmissive(matLavaGlow, 2.3);
  env.registerEmissive(matBeamProxy, 1.0);

  // Baked AO Contact Shadow Decal Helper
  const aoMat = new THREE.MeshBasicMaterial({
    map: texLib.getAoDecal(),
    transparent: true,
    depthWrite: false,
    opacity: 0.85
  });
  function addContactShadow(parent, x, y, z, rx = 0.7, rz = 0.7) {
    const disc = new THREE.Mesh(new THREE.PlaneGeometry(rx * 2, rz * 2), aoMat);
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(x, y + 0.006, z);
    disc.userData.excludeFromRoofBox = true;
    parent.add(disc);
    return disc;
  }

  function tagIslandGroup(group, islandId) {
    group.traverse((obj) => {
      obj.userData.islandId = islandId;
      if (obj.isMesh && !obj.userData.nonInteractive) {
        interactiveMeshes.push(obj);
      }
    });
  }

  // Shared beveled deck geometry for consistent crisp silhouettes
  const topDeckGeo = createBeveledHexGeometry(HEX_R * 0.90, 0.16, 0.075, 0.2);

  // =========================================================
  // 1. Organic Layered Terrain Base & Coastal Details
  // =========================================================
  function buildHexIslandBase(isl, idx) {
    const group = new THREE.Group();
    const elev = isl.elevation;
    const scale = isl.islandScale || 1.0;
    const isGo = isl.id === 'go';
    const baseDepth = 1.48 + elev;
    const rand = mulberry32(1000 + idx * 73);

    // Underwater rocky coastal shelf
    const shelfCol = isGo ? 0xd97706 : elev >= 1.2 ? 0x334155 : elev >= 0.7 ? 0x92400e : 0xb45309;
    const shelf = new THREE.Mesh(
      new THREE.CylinderGeometry(HEX_R * 1.04 * scale, HEX_R * 1.15 * scale, 0.42, 6),
      stoneMat(shelfCol, { roughness: 0.92 })
    );
    shelf.position.y = -0.32;
    shelf.receiveShadow = true;
    group.add(shelf);

    // Main stratified rock cliff body (GO gets prestigious warm limestone & gold band)
    const cliffColor = isGo ? 0xfef3c7 : elev >= 1.2 ? 0x475569 : elev >= 0.7 ? 0xd97706 : 0xfacc15;
    const cliffMidColor = isGo ? 0xf59e0b : new THREE.Color(cliffColor).multiplyScalar(0.84).getHex();

    const cliff = new THREE.Mesh(
      new THREE.CylinderGeometry(HEX_R * 0.97 * scale, HEX_R * 1.06 * scale, baseDepth, 6),
      stoneMat(cliffColor, { roughness: isGo ? 0.65 : 0.88 })
    );
    cliff.position.y = elev - baseDepth / 2;
    cliff.castShadow = true;
    cliff.receiveShadow = true;
    group.add(cliff);

    // Stratified middle rock band for visual depth
    const strataBand = new THREE.Mesh(
      new THREE.CylinderGeometry(HEX_R * 1.015 * scale, HEX_R * 1.045 * scale, baseDepth * 0.34, 6),
      isGo ? goldMat() : stoneMat(cliffMidColor, { roughness: 0.9 })
    );
    strataBand.position.y = elev - baseDepth * 0.56;
    strataBand.castShadow = true;
    strataBand.receiveShadow = true;
    group.add(strataBand);

    // Beveled rounded top terrain deck with biome surface texture
    const isTownOrPlaza = isGo || ['bank', 'station', 'hotel', 'villa', 'ferris_wheel', 'observatory', 'fort', 'chance_monument', 'fate_monument'].includes(isl.landmarkType);
    const deckTex = isTownOrPlaza ? texLib.getCobble() : texLib.getTurf();
    const deck = new THREE.Mesh(
      topDeckGeo,
      pbrMat(isl.deckColor, {
        map: deckTex,
        roughness: isl.isSpecial ? 0.62 : 0.76,
        metalness: isl.id === 'chance_isle' ? 0.18 : 0.02
      })
    );
    deck.scale.set(scale, 1, scale);
    deck.position.y = elev - 0.02;
    deck.castShadow = true;
    deck.receiveShadow = true;
    group.add(deck);

    // Retaining rim around top cliff edge (special islands get a gleaming golden border collar)
    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(HEX_R * 0.99 * scale, HEX_R * 0.99 * scale, 0.09, 6),
      isl.isSpecial ? goldMat() : stoneMat(cliffMidColor, { roughness: 0.84 })
    );
    rim.position.y = elev - 0.03;
    rim.receiveShadow = true;
    group.add(rim);

    // GO Island extra-special inlaid golden sun-compass plaza medallion & harbor pier jetty
    if (isGo) {
      const outerGoldRing = new THREE.Mesh(new THREE.RingGeometry(1.12, 1.32, 32), goldMat());
      outerGoldRing.rotation.x = -Math.PI / 2;
      outerGoldRing.position.set(0, elev + 0.222, 0.14);
      outerGoldRing.receiveShadow = true;
      group.add(outerGoldRing);

      const innerRing = new THREE.Mesh(new THREE.RingGeometry(0.66, 0.78, 24), pbrMat(0xfffbeb, { roughness: 0.35 }));
      innerRing.rotation.x = -Math.PI / 2;
      innerRing.position.set(0, elev + 0.222, 0.14);
      group.add(innerRing);

      for (let sp = 0; sp < 4; sp++) {
        const spoke = new THREE.Mesh(new RoundedBoxGeometry(2.48, 0.025, 0.09, 1, 0.006), goldMat());
        spoke.position.set(0, elev + 0.222, 0.14);
        spoke.rotation.y = (sp * Math.PI) / 4;
        group.add(spoke);
      }

      // Jutting wooden harbor pier jetty on front-left shoreline
      const pier = new THREE.Group();
      pier.position.set(-1.68 * scale, elev + 0.05, 0.78 * scale);
      pier.rotation.y = -Math.PI * 0.22;
      const pierDeck = new THREE.Mesh(new RoundedBoxGeometry(0.86, 0.1, 1.35, 2, 0.025), woodMat(0xd97706));
      pierDeck.castShadow = true;
      pierDeck.receiveShadow = true;
      pier.add(pierDeck);
      [-0.36, 0.36].forEach((px) => {
        [-0.45, 0.45].forEach((pz) => {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.46, 8), woodMat(0x78350f));
          post.position.set(px, -0.04, pz);
          post.castShadow = true;
          const postCap = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), goldMat());
          postCap.position.set(px, 0.2, pz);
          pier.add(post, postCap);
        });
      });
      group.add(pier);
    }

    // Organic sculpted coastal boulders nestled around cliff perimeter
    const rockCount = 4;
    for (let k = 0; k < rockCount; k++) {
      const ang = (k / rockCount) * Math.PI * 2 + rand() * 0.8;
      if (Math.abs(Math.sin(ang) - 1) < 0.25 && Math.cos(ang) > -0.4 && Math.cos(ang) < 0.4) continue;
      const dist = HEX_R * scale * (0.94 + rand() * 0.1);
      const rSize = 0.18 + rand() * 0.16;
      const rock = new THREE.Mesh(
        new THREE.DodecahedronGeometry(rSize, 1),
        stoneMat(k % 2 === 0 ? 0x64748b : 0x94a3b8, { roughness: 0.9 })
      );
      rock.scale.set(1.2, 0.72 + rand() * 0.35, 1.0);
      rock.position.set(Math.cos(ang) * dist, -0.14 + rand() * 0.12, Math.sin(ang) * dist);
      rock.rotation.set(rand() * 1.2, rand() * Math.PI, rand() * 0.8);
      rock.castShadow = true;
      rock.receiveShadow = true;
      group.add(rock);
    }

    // Refined beveled Monopoly color plaque with metallic brass end-caps
    const plaqueW = 1.72 * Math.min(1.16, scale);
    const plaqueZ = HEX_R * 0.72 * scale;
    const plaque = new THREE.Mesh(
      new RoundedBoxGeometry(plaqueW, 0.14, 0.34, 3, 0.045),
      pbrMat(isGo ? '#facc15' : isl.accentColor, { roughness: 0.42, metalness: 0.08 })
    );
    plaque.position.set(0, elev + 0.18, plaqueZ);
    plaque.castShadow = true;
    plaque.receiveShadow = true;
    group.add(plaque);

    [-plaqueW * 0.49, plaqueW * 0.49].forEach((cx) => {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.17, 10), goldMat());
      cap.position.set(cx, elev + 0.19, plaqueZ);
      cap.castShadow = true;
      group.add(cap);
    });

    // Dual-layer animated soft shoreline foam ring (GO gets golden-cyan aura)
    const foamMat1 = new THREE.MeshBasicMaterial({
      color: isGo ? 0xfef08a : 0xffffff,
      transparent: true,
      opacity: isGo ? 0.62 : 0.45,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const ripple1 = new THREE.Mesh(new THREE.RingGeometry(HEX_R * 1.07 * scale, HEX_R * 1.21 * scale, 6), foamMat1);
    ripple1.rotation.x = -Math.PI / 2;
    ripple1.rotation.z = Math.PI / 6;
    ripple1.position.y = -0.22;
    ripple1.userData.nonInteractive = true;
    group.add(ripple1);

    const foamMat2 = new THREE.MeshBasicMaterial({
      color: isGo ? 0x67e8f9 : 0xe0f2fe,
      transparent: true,
      opacity: isGo ? 0.42 : 0.25,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const ripple2 = new THREE.Mesh(new THREE.RingGeometry(HEX_R * 1.23 * scale, HEX_R * 1.33 * scale, 6), foamMat2);
    ripple2.rotation.x = -Math.PI / 2;
    ripple2.rotation.z = Math.PI / 6;
    ripple2.position.y = -0.23;
    ripple2.userData.nonInteractive = true;
    group.add(ripple2);

    shorelineRings.push({ r1: ripple1, r2: ripple2, m1: foamMat1, m2: foamMat2, phase: idx * 0.6 });

    return group;
  }

  // =========================================================
  // 2. Reusable Stylized Architectural & Landscaping Helpers
  // =========================================================
  function createFramedWindow(w, h, winMat = matWinWarm, frameCol = 0xfefce8) {
    const g = new THREE.Group();
    const frame = new THREE.Mesh(new RoundedBoxGeometry(w + 0.08, h + 0.08, 0.06, 2, 0.015), woodMat(frameCol));
    const pane = new THREE.Mesh(new RoundedBoxGeometry(w, h, 0.075, 2, 0.01), winMat);
    const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.025, h, 0.085), woodMat(frameCol));
    const mullionH = new THREE.Mesh(new THREE.BoxGeometry(w, 0.025, 0.085), woodMat(frameCol));
    const sill = new THREE.Mesh(new RoundedBoxGeometry(w + 0.14, 0.045, 0.11, 2, 0.015), stoneMat(0xe2e8f0));
    sill.position.y = -h / 2 - 0.03;
    g.add(frame, pane, mullionV, mullionH, sill);
    return g;
  }

  function createArchedDoor(w = 0.28, h = 0.44, doorCol = 0x78350f, frameCol = 0xe2e8f0) {
    const g = new THREE.Group();
    const frame = new THREE.Mesh(new RoundedBoxGeometry(w + 0.1, h + 0.06, 0.07, 2, 0.02), stoneMat(frameCol));
    frame.position.y = h / 2;
    const panel = new THREE.Mesh(new RoundedBoxGeometry(w, h, 0.085, 2, 0.015), woodMat(doorCol));
    panel.position.y = h / 2;
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), goldMat());
    knob.position.set(w * 0.3, h * 0.48, 0.05);
    g.add(frame, panel, knob);
    return g;
  }

  function createStreetLamp(height = 0.68) {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.12, 8), pbrMat(0x1e293b, { metalness: 0.4, roughness: 0.45 }));
    base.position.y = 0.06;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.034, height, 8), pbrMat(0x1e293b, { metalness: 0.4, roughness: 0.45 }));
    pole.position.y = height / 2 + 0.08;
    pole.castShadow = true;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 10), matLampGlow);
    bulb.position.y = height + 0.12;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.08, 8), pbrMat(0x0f172a, { metalness: 0.5, roughness: 0.4 }));
    cap.position.y = height + 0.19;
    g.add(base, pole, bulb, cap);
    return g;
  }

  function createStylizedTree(kind = 'broadleaf', scale = 1.0, rand = Math.random) {
    const g = new THREE.Group();
    if (kind === 'pine') {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.085, 0.35, 7), woodMat(0x78350f));
      trunk.position.y = 0.17;
      trunk.castShadow = true;
      g.add(trunk);
      const greens = [0x15803d, 0x16a34a, 0x22c55e];
      for (let i = 0; i < 3; i++) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.28 - i * 0.055, 0.36 - i * 0.04, 8), foliageMat(greens[i]));
        cone.position.y = 0.38 + i * 0.21;
        cone.castShadow = true;
        cone.receiveShadow = true;
        g.add(cone);
      }
    } else if (kind === 'palm') {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.075, 0.68, 7), woodMat(0x92400e));
      trunk.position.y = 0.34;
      trunk.rotation.z = (rand() - 0.5) * 0.22;
      trunk.castShadow = true;
      g.add(trunk);
      const top = new THREE.Group();
      top.position.set(-Math.sin(trunk.rotation.z) * 0.34, 0.66, 0);
      for (let i = 0; i < 5; i++) {
        const frond = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.46, 5), foliageMat(i % 2 === 0 ? 0x16a34a : 0x22c55e));
        frond.rotation.z = Math.PI * 0.42;
        frond.rotation.y = (i / 5) * Math.PI * 2;
        frond.position.set(Math.cos((i / 5) * Math.PI * 2) * 0.18, 0.02, -Math.sin((i / 5) * Math.PI * 2) * 0.18);
        frond.castShadow = true;
        top.add(frond);
      }
      g.add(top);
    } else {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.09, 0.38, 7), woodMat(0x7c2d12));
      trunk.position.y = 0.19;
      trunk.castShadow = true;
      g.add(trunk);
      const leafCols = kind === 'blossom' ? [0xf472b6, 0xf9a8d4, 0xfb7185] : [0x16a34a, 0x22c55e, 0x4ade80];
      const puffs = [
        [0, 0.48, 0, 0.24],
        [-0.14, 0.42, 0.1, 0.17],
        [0.14, 0.44, -0.08, 0.18]
      ];
      puffs.forEach(([px, py, pz, r], i) => {
        const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), foliageMat(leafCols[i % leafCols.length]));
        leaf.position.set(px, py, pz);
        leaf.castShadow = true;
        leaf.receiveShadow = true;
        g.add(leaf);
      });
    }
    g.scale.setScalar(scale);
    return g;
  }

  function createShrub(color = 0x22c55e, scale = 1) {
    const g = new THREE.Group();
    const s1 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.14, 1), foliageMat(color));
    s1.position.y = 0.1;
    s1.scale.set(1.15, 0.85, 1.15);
    s1.castShadow = true;
    const s2 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.1, 1), foliageMat(0x4ade80));
    s2.position.set(0.09, 0.08, 0.06);
    s2.castShadow = true;
    g.add(s1, s2);
    g.scale.setScalar(scale);
    return g;
  }

  function createParkBench() {
    const g = new THREE.Group();
    const seat = new THREE.Mesh(new RoundedBoxGeometry(0.38, 0.04, 0.14, 2, 0.01), woodMat(0xb45309));
    seat.position.y = 0.1;
    seat.castShadow = true;
    const back = new THREE.Mesh(new RoundedBoxGeometry(0.38, 0.12, 0.035, 2, 0.01), woodMat(0x92400e));
    back.position.set(0, 0.18, -0.055);
    back.rotation.x = -0.15;
    back.castShadow = true;
    [-0.14, 0.14].forEach((lx) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.1, 0.12), pbrMat(0x1e293b, { metalness: 0.4 }));
      leg.position.set(lx, 0.05, 0);
      g.add(leg);
    });
    g.add(seat, back);
    return g;
  }

  // =========================================================
  // 3. Premium AAA Stylized Landmarks (All 16 Types)
  // =========================================================
  function buildLandmark(isl) {
    const lm = new THREE.Group();
    lm.position.y = isl.elevation + 0.2;

    const addRBox = (w, h, d, mat, x = 0, y = 0, z = 0, r = 0.045) => {
      const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w * 0.3, h * 0.3, d * 0.3)), mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      m.receiveShadow = true;
      lm.add(m);
      return m;
    };

    // Soft contact shadow directly under main landmark footprint
    addContactShadow(lm, 0, 0, 0, 1.05, 0.92);

    switch (isl.landmarkType) {
      case 'go_arch': {
        // Grand Royal Harbor Portal: stepped marble dais, red-gold carpet, triumphal arch, flags & orbiting stars
        const dais = new THREE.Mesh(new THREE.CylinderGeometry(1.36, 1.46, 0.14, 16), stoneMat(0xf8fafc));
        dais.position.y = 0.07;
        dais.castShadow = true;
        dais.receiveShadow = true;
        lm.add(dais);

        const carpet = new THREE.Mesh(new RoundedBoxGeometry(0.68, 0.04, 1.42, 2, 0.015), pbrMat(0xef4444, { roughness: 0.78 }));
        carpet.position.set(0, 0.15, 0.34);
        carpet.receiveShadow = true;
        const carpetTrim = new THREE.Mesh(new RoundedBoxGeometry(0.76, 0.025, 1.46, 2, 0.01), goldMat());
        carpetTrim.position.set(0, 0.14, 0.34);
        lm.add(carpetTrim, carpet);

        // Twin multi-tiered fluted crimson & white marble columns + ceremonial flags
        [-0.92, 0.92].forEach((px, sideIdx) => {
          addRBox(0.46, 0.22, 0.46, stoneMat(0xf1f5f9), px, 0.22, 0, 0.04);
          const col = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 1.32, 14), stuccoMat(0xef4444));
          col.position.set(px, 0.98, 0);
          col.castShadow = true;
          const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.1, 14), goldMat());
          ring.position.set(px, 0.96, 0);
          const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.17, 0.15, 14), goldMat());
          cap.position.set(px, 1.66, 0);
          cap.castShadow = true;
          const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 10), matLampGlow);
          lantern.position.set(px * 0.74, 1.32, 0.24);
          lm.add(col, ring, cap, lantern);

          // Ceremonial pennant flagpole on outer flanks
          const fPole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 1.78, 8), goldMat());
          fPole.position.set(px * 1.24, 0.98, 0.16);
          const fTop = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), goldMat());
          fTop.position.set(px * 1.24, 1.9, 0.16);
          const fCloth = new THREE.Mesh(
            new RoundedBoxGeometry(0.36, 0.24, 0.04, 2, 0.01),
            pbrMat(sideIdx === 0 ? 0xfacc15 : 0x06b6d4, { roughness: 0.4 })
          );
          fCloth.position.set(px * 1.24 + (sideIdx === 0 ? -0.18 : 0.18), 1.68, 0.16);
          lm.add(fPole, fTop, fCloth);
        });

        // Curved grand triumphal arch + ornate golden entablature + crown emblem
        const arch = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.14, 12, 24, Math.PI), stuccoMat(0xfef08a));
        arch.position.set(0, 1.68, 0);
        arch.castShadow = true;
        lm.add(arch);

        addRBox(2.38, 0.28, 0.48, goldMat(), 0, 1.82, 0, 0.06);
        addRBox(2.48, 0.12, 0.56, shingleMat(0xef4444), 0, 1.98, 0, 0.03);

        // Royal Crown centerpiece
        const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.2, 0.24, 8), goldMat());
        crown.position.set(0, 2.16, 0);
        crown.castShadow = true;
        lm.add(crown);

        // Floating golden directional arrow + 3 orbiting star sparkles
        const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.62, 6), matLampGlow);
        arrow.rotation.z = -Math.PI / 2;
        arrow.position.set(0, 2.66, 0);
        arrow.castShadow = true;
        lm.add(arrow);
        animatedProps.push({ type: 'bob', mesh: arrow, baseY: 2.66 });

        const starRing = new THREE.Group();
        starRing.position.set(0, 2.66, 0);
        for (let st = 0; st < 3; st++) {
          const sa = (st / 3) * Math.PI * 2;
          const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), matLampGlow);
          star.position.set(Math.cos(sa) * 0.58, 0, Math.sin(sa) * 0.58);
          star.userData.excludeFromRoofBox = true;
          starRing.add(star);
        }
        lm.add(starRing);
        animatedProps.push({ type: 'spin_y', mesh: starRing, speed: 1.6 });

        // Harbor dock bollards
        [-1.08, 1.08].forEach((bx) => {
          const bol = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, 0.24, 8), woodMat(0x78350f));
          bol.position.set(bx, 0.14, 0.68);
          bol.castShadow = true;
          lm.add(bol);
        });
        break;
      }

      case 'cartoon_house': {
        // Cozy candy cottage with stone plinth, timber trim, pitched shingle roof, dormer, chimney & flower boxes
        addRBox(1.52, 0.16, 1.32, stoneMat(0xd6d3d1), 0, 0.08, 0, 0.03);
        addRBox(1.38, 0.92, 1.16, stuccoMat(0xfff7ed), 0, 0.62, 0, 0.06);
        // Timber corner beams
        [-0.66, 0.66].forEach((tx) => {
          [-0.55, 0.55].forEach((tz) => {
            addRBox(0.09, 0.94, 0.09, woodMat(0xb45309), tx, 0.62, tz, 0.02);
          });
        });
        // Pitched coral-pink layered roof
        const roof = new THREE.Mesh(new THREE.ConeGeometry(1.16, 0.86, 4), shingleMat(0xf43f5e));
        roof.rotation.y = Math.PI / 4;
        roof.position.y = 1.48;
        roof.castShadow = true;
        roof.receiveShadow = true;
        lm.add(roof);
        const roofTrim = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.0, 0.08, 4), stuccoMat(0xffffff));
        roofTrim.rotation.y = Math.PI / 4;
        roofTrim.position.y = 1.09;
        lm.add(roofTrim);

        // Chimney + rising puffing smoke
        addRBox(0.28, 0.62, 0.28, stoneMat(0xfbbf24), 0.38, 1.54, -0.24, 0.03);
        addRBox(0.34, 0.08, 0.34, stoneMat(0xfffbeb), 0.38, 1.85, -0.24, 0.02);
        for (let i = 0; i < 3; i++) {
          const puff = new THREE.Mesh(
            new THREE.SphereGeometry(0.11, 10, 10),
            pbrMat(0xffffff, { transparent: true, opacity: 0.65, roughness: 0.95 })
          );
          puff.position.set(0.38, 1.98 + i * 0.25, -0.24);
          puff.userData.excludeFromRoofBox = true;
          lm.add(puff);
          animatedProps.push({ type: 'smoke_small', mesh: puff, baseY: 1.98, offset: i / 3 });
        }

        // Front door + striped awning + glowing windows
        const door = createArchedDoor(0.28, 0.46, 0xb45309);
        door.position.set(0, 0.16, 0.59);
        lm.add(door);
        addRBox(0.46, 0.08, 0.22, shingleMat(0xfb7185), 0, 0.68, 0.68, 0.02);

        [-0.38, 0.38].forEach((wx) => {
          const win = createFramedWindow(0.28, 0.28, matWinWarm);
          win.position.set(wx, 0.68, 0.59);
          lm.add(win);
          // Mini flower box
          addRBox(0.32, 0.08, 0.11, woodMat(0x92400e), wx, 0.48, 0.64, 0.02);
          const fl = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 6), pbrMat(wx < 0 ? 0xfacc15 : 0xf472b6));
          fl.position.set(wx, 0.54, 0.65);
          lm.add(fl);
        });
        break;
      }

      case 'rainbow_house': {
        // 2-story coastal villa with turquoise layered roof, rainbow balcony, patio door & umbrella
        addRBox(1.56, 0.18, 1.32, stoneMat(0xe2e8f0), 0, 0.09, 0, 0.03);
        addRBox(1.42, 0.72, 1.16, stuccoMat(0xffffff), 0, 0.54, 0, 0.06);
        addRBox(1.18, 0.56, 0.96, stuccoMat(0xe0f2fe), 0, 1.14, -0.06, 0.05);

        // Rainbow balcony railing across 2nd floor front terrace
        const rainbowCols = [0xef4444, 0xf59e0b, 0x10b981, 0x06b6d4, 0x8b5cf6];
        rainbowCols.forEach((col, i) => {
          addRBox(0.24, 0.14, 0.06, pbrMat(col, { roughness: 0.45 }), -0.48 + i * 0.24, 0.98, 0.54, 0.015);
        });

        // Layered turquoise roof
        const roof = new THREE.Mesh(new THREE.ConeGeometry(1.06, 0.76, 4), shingleMat(0x06b6d4));
        roof.rotation.y = Math.PI / 4;
        roof.position.set(0, 1.78, -0.06);
        roof.castShadow = true;
        lm.add(roof);
        addRBox(0.24, 0.45, 0.24, stoneMat(0xfacc15), 0.36, 1.72, -0.22, 0.03);

        const door = createArchedDoor(0.32, 0.46, 0x0284c7);
        door.position.set(-0.3, 0.18, 0.59);
        lm.add(door);
        const win1 = createFramedWindow(0.34, 0.32, matWinWarm);
        win1.position.set(0.32, 0.58, 0.59);
        const win2 = createFramedWindow(0.3, 0.26, matWinCool);
        win2.position.set(0, 1.18, 0.43);
        lm.add(win1, win2);
        break;
      }

      case 'chance_monument':
      case 'fate_monument': {
        const isChance = isl.landmarkType === 'chance_monument';
        const gemCol = isChance ? 0xfbbf24 : 0xa855f7;
        // Stepped octagonal temple dais
        const step1 = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 0.16, 8), stoneMat(0xf1f5f9));
        step1.position.y = 0.08;
        step1.castShadow = true;
        step1.receiveShadow = true;
        const step2 = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.8, 0.16, 8), stoneMat(isChance ? 0xfef3c7 : 0xf3e8ff));
        step2.position.y = 0.24;
        step2.castShadow = true;
        lm.add(step1, step2);

        // 4 ornamental corner pillars with glowing crystals
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
          const px = Math.cos(a) * 0.66;
          const pz = Math.sin(a) * 0.66;
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.55, 8), stoneMat(0xe2e8f0));
          post.position.set(px, 0.42, pz);
          post.castShadow = true;
          const orb = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 10), isChance ? matLampGlow : matWinCool);
          orb.position.set(px, 0.74, pz);
          lm.add(post, orb);
        }

        // Floating faceted crystal + tilted celestial ring
        const crystalGroup = new THREE.Group();
        crystalGroup.position.y = 1.28;
        const gem = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.46, 0),
          pbrMat(gemCol, { roughness: 0.18, metalness: 0.25, emissive: gemCol, emissiveIntensity: 0.28 })
        );
        gem.scale.set(0.85, 1.25, 0.85);
        gem.castShadow = true;
        const halo = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.045, 10, 28), goldMat());
        halo.rotation.x = Math.PI * 0.38;
        crystalGroup.add(gem, halo);
        lm.add(crystalGroup);
        animatedProps.push({ type: 'spin_bob', mesh: crystalGroup, baseY: 1.28 });
        break;
      }

      case 'lighthouse': {
        // Stone coastal foundation + red/white striped tapered tower + iron gallery + lantern & beam
        const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.88, 0.28, 8), stoneMat(0xcbd5e1));
        plinth.position.y = 0.14;
        plinth.castShadow = true;
        plinth.receiveShadow = true;
        lm.add(plinth);

        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.66, 1.48, 16), stuccoMat(0xffffff));
        base.position.y = 0.96;
        base.castShadow = true;
        base.receiveShadow = true;
        lm.add(base);

        const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.51, 0.58, 0.44, 16), pbrMat(0xef4444, { roughness: 0.55 }));
        stripe.position.y = 0.96;
        stripe.castShadow = true;
        lm.add(stripe);

        const door = createArchedDoor(0.24, 0.38, 0x0284c7);
        door.position.set(0, 0.28, 0.56);
        lm.add(door);

        // Cantilevered observation balcony + railing
        const gallery = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.48, 0.12, 16), pbrMat(0x1e293b, { metalness: 0.4, roughness: 0.5 }));
        gallery.position.y = 1.72;
        gallery.castShadow = true;
        const rail = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.028, 8, 20), pbrMat(0x334155, { metalness: 0.5 }));
        rail.rotation.x = Math.PI / 2;
        rail.position.y = 1.88;
        lm.add(gallery, rail);

        // Glass lantern chamber + rotating searchlight cone
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.38, 12), matLampGlow);
        lamp.position.y = 1.94;
        lm.add(lamp);

        const beamPivot = new THREE.Group();
        beamPivot.position.y = 1.96;
        const beamCone = new THREE.Mesh(new THREE.ConeGeometry(0.62, 2.2, 16, 1, true), matBeaconBeam);
        beamCone.rotation.z = Math.PI / 2;
        beamCone.position.x = 1.15;
        beamCone.userData.excludeFromRoofBox = true;
        beamCone.userData.nonInteractive = true;
        beamPivot.add(beamCone);
        lm.add(beamPivot);
        animatedProps.push({ type: 'lighthouse_beam', mesh: beamPivot, beamMat: matBeaconBeam });

        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.46, 14), pbrMat(0x0ea5e9, { roughness: 0.35, metalness: 0.2 }));
        cap.position.y = 2.34;
        cap.castShadow = true;
        const finial = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), goldMat());
        finial.position.y = 2.6;
        lm.add(cap, finial);

        // Tiny harbor cargo crate
        addRBox(0.32, 0.24, 0.28, woodMat(0xd97706), 0.72, 0.12, 0.32, 0.025);
        break;
      }

      case 'windmill': {
        // Stone base + plaster tower + wooden balcony + emerald dome + spinning lattice sails
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.72, 0.42, 10), stoneMat(0xcbd5e1));
        base.position.y = 0.21;
        base.castShadow = true;
        lm.add(base);

        const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.58, 1.18, 12), stuccoMat(0xfffbeb));
        tower.position.y = 0.98;
        tower.castShadow = true;
        lm.add(tower);

        const balcony = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.58, 0.1, 10), woodMat(0x92400e));
        balcony.position.y = 0.45;
        balcony.castShadow = true;
        lm.add(balcony);

        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.54, 0.52, 12), shingleMat(0x10b981));
        cap.position.y = 1.82;
        cap.castShadow = true;
        lm.add(cap);

        const door = createArchedDoor(0.24, 0.38, 0x92400e);
        door.position.set(0, 0.05, 0.62);
        lm.add(door);

        const blades = new THREE.Group();
        blades.position.set(0, 1.38, 0.48);
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.18, 10), goldMat());
        hub.rotation.x = Math.PI / 2;
        blades.add(hub);
        for (let i = 0; i < 4; i++) {
          const arm = new THREE.Group();
          arm.rotation.z = (i * Math.PI) / 2;
          const spar = new THREE.Mesh(new RoundedBoxGeometry(0.06, 0.95, 0.05, 2, 0.01), woodMat(0x78350f));
          spar.position.y = 0.48;
          const sail = new THREE.Mesh(
            new RoundedBoxGeometry(0.22, 0.74, 0.025, 2, 0.01),
            pbrMat(i % 2 === 0 ? 0xfacc15 : 0xf43f5e, { roughness: 0.65 })
          );
          sail.position.set(0.11, 0.55, 0.01);
          sail.castShadow = true;
          arm.add(spar, sail);
          blades.add(arm);
        }
        lm.add(blades);
        animatedProps.push({ type: 'spin_z', mesh: blades, speed: 1.9 });

        // Rustic hay bale
        const hay = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.24, 10), pbrMat(0xeab308, { roughness: 0.9 }));
        hay.rotation.z = Math.PI / 2;
        hay.position.set(-0.74, 0.15, 0.35);
        hay.castShadow = true;
        lm.add(hay);
        break;
      }

      case 'station': {
        // Elevated stone platform + cyan stucco station + Mansard roof + golden clock tower
        addRBox(1.88, 0.2, 1.24, stoneMat(0xcbd5e1), 0, 0.1, 0, 0.04);
        addRBox(1.68, 0.78, 1.02, stuccoMat(0x0ea5e9), 0, 0.56, 0, 0.05);
        // Cornice & red Mansard roof
        addRBox(1.82, 0.1, 1.14, stuccoMat(0xf8fafc), 0, 0.98, 0, 0.03);
        addRBox(1.74, 0.26, 1.08, shingleMat(0xef4444), 0, 1.14, 0, 0.05);

        // Clock tower on left wing
        addRBox(0.58, 0.85, 0.58, stuccoMat(0xfacc15), -0.46, 1.48, 0, 0.04);
        const spire = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.68, 4), shingleMat(0xef4444));
        spire.rotation.y = Math.PI / 4;
        spire.position.set(-0.46, 2.22, 0);
        spire.castShadow = true;
        lm.add(spire);
        // Clock dial on front
        const clockDial = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.05, 16), pbrMat(0xffffff, { roughness: 0.3 }));
        clockDial.rotation.x = Math.PI / 2;
        clockDial.position.set(-0.46, 1.56, 0.3);
        const clockRing = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.025, 8, 16), goldMat());
        clockRing.position.set(-0.46, 1.56, 0.32);
        lm.add(clockDial, clockRing);

        // Arched entrance & glowing windows
        const door = createArchedDoor(0.32, 0.46, 0x1e293b);
        door.position.set(0.28, 0.2, 0.52);
        lm.add(door);
        addRBox(0.48, 0.08, 0.22, shingleMat(0xef4444), 0.28, 0.72, 0.6, 0.02);
        const winL = createFramedWindow(0.32, 0.34, matWinCool);
        winL.position.set(-0.44, 0.58, 0.52);
        const winR = createFramedWindow(0.28, 0.32, matWinWarm);
        winR.position.set(0.66, 0.58, 0.52);
        lm.add(winL, winR);
        break;
      }

      case 'bank': {
        // 3-step marble staircase + classical 6-column facade + triangular pediment + spinning embossed coin
        addRBox(1.82, 0.12, 1.46, stoneMat(0xe2e8f0), 0, 0.06, 0, 0.03);
        addRBox(1.66, 0.12, 1.32, stoneMat(0xf8fafc), 0, 0.18, 0, 0.03);
        addRBox(1.42, 0.92, 1.06, stuccoMat(0xfffdf5), 0, 0.7, -0.04, 0.04);
        addRBox(1.6, 0.16, 1.24, goldMat(), 0, 1.22, 0, 0.04);

        // Symmetrical classical triangular pediment roof
        const pedShape = new THREE.Shape();
        pedShape.moveTo(-0.84, 0);
        pedShape.lineTo(0.84, 0);
        pedShape.lineTo(0, 0.44);
        pedShape.closePath();
        const pedGeo = new THREE.ExtrudeGeometry(pedShape, {
          depth: 1.12,
          bevelEnabled: true,
          bevelThickness: 0.03,
          bevelSize: 0.03,
          bevelSegments: 2
        });
        pedGeo.translate(0, 0, -0.56);
        const ped = new THREE.Mesh(pedGeo, stoneMat(0xfef3c7));
        ped.position.set(0, 1.3, 0);
        ped.castShadow = true;
        ped.receiveShadow = true;
        lm.add(ped);

        // 4 front fluted gold/marble columns
        [-0.56, -0.2, 0.2, 0.56].forEach((px) => {
          const col = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.92, 12), stoneMat(0xfefce8));
          col.position.set(px, 0.7, 0.54);
          col.castShadow = true;
          const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.08, 0.1, 10), goldMat());
          cap.position.set(px, 1.12, 0.54);
          lm.add(col, cap);
        });

        // Glowing vault entrance
        const vault = createArchedDoor(0.32, 0.52, 0xf59e0b);
        vault.position.set(0, 0.24, 0.49);
        lm.add(vault);

        // Spinning sculpted golden coin on pedestal
        const coinGroup = new THREE.Group();
        coinGroup.position.set(0, 2.08, 0);
        const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.1, 20), goldMat());
        coin.rotation.x = Math.PI / 2;
        coin.castShadow = true;
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.035, 8, 24), matLampGlow);
        coinGroup.add(coin, rim);
        lm.add(coinGroup);
        animatedProps.push({ type: 'spin_y', mesh: coinGroup, speed: 2.2 });
        break;
      }

      case 'volcano': {
        // Multi-tiered basalt volcano + jagged ridge rocks + glowing magma pool + cedar onsen deck + rising steam
        const baseSlope = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 1.44, 0.72, 10), stoneMat(0x334155, { roughness: 0.92 }));
        baseSlope.position.y = 0.36;
        baseSlope.castShadow = true;
        baseSlope.receiveShadow = true;
        lm.add(baseSlope);

        const upperCone = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.88, 0.95, 9), stoneMat(0x1e293b, { roughness: 0.94 }));
        upperCone.position.y = 1.15;
        upperCone.castShadow = true;
        upperCone.receiveShadow = true;
        lm.add(upperCone);

        const craterRim = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.1, 8, 12), stoneMat(0x0f172a));
        craterRim.rotation.x = Math.PI / 2;
        craterRim.position.y = 1.62;
        lm.add(craterRim);

        const lava = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.32, 0.14, 12), matLavaGlow);
        lava.position.y = 1.56;
        lm.add(lava);

        // Cute cedar hot-spring tub tucked at the front-right base
        addRBox(0.58, 0.16, 0.48, woodMat(0xb45309), 0.78, 0.08, 0.56, 0.04);
        const onsenWater = new THREE.Mesh(
          new THREE.BoxGeometry(0.46, 0.04, 0.36),
          pbrMat(0x38bdf8, { roughness: 0.12, emissive: 0x0ea5e9, emissiveIntensity: 0.25 })
        );
        onsenWater.position.set(0.78, 0.16, 0.56);
        lm.add(onsenWater);

        // Layered soft translucent rising steam puffs (excluded from roof jump height!)
        for (let i = 0; i < 4; i++) {
          const puff = new THREE.Mesh(
            new THREE.IcosahedronGeometry(0.22, 1),
            pbrMat(0xf8fafc, { transparent: true, opacity: 0.72, roughness: 0.95 })
          );
          puff.position.set(0, 1.85 + i * 0.35, 0);
          puff.userData.excludeFromRoofBox = true;
          puff.userData.nonInteractive = true;
          lm.add(puff);
          animatedProps.push({ type: 'smoke', mesh: puff, baseY: 1.82, offset: i / 4 });
        }
        break;
      }

      case 'observatory': {
        // Stepped stone terrace + fluted drum + balcony + violet ribbed dome + brass telescope + orbit ring
        const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.04, 0.2, 14), stoneMat(0xe2e8f0));
        plinth.position.y = 0.1;
        plinth.castShadow = true;
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.82, 0.88, 16), stuccoMat(0xf8fafc));
        cyl.position.y = 0.62;
        cyl.castShadow = true;
        const cornice = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.78, 0.1, 16), goldMat());
        cornice.position.y = 1.08;
        lm.add(plinth, cyl, cornice);

        const dome = new THREE.Mesh(
          new THREE.SphereGeometry(0.76, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.54),
          pbrMat(0x6d28d9, { roughness: 0.32, metalness: 0.28 })
        );
        dome.position.y = 1.1;
        dome.castShadow = true;
        lm.add(dome);

        // Telescope barrel & glowing optical lens
        const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.88, 12), brassMat());
        scope.position.set(0.35, 1.54, 0.35);
        scope.rotation.z = -0.62;
        scope.rotation.y = -0.65;
        scope.castShadow = true;
        const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 12), matWinCool);
        lens.position.set(0.55, 1.82, 0.55);
        lens.rotation.copy(scope.rotation);
        lm.add(scope, lens);

        const door = createArchedDoor(0.26, 0.42, 0x4c1d95);
        door.position.set(0, 0.2, 0.78);
        lm.add(door);

        const starRing = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.028, 8, 28), matWinCool);
        starRing.rotation.x = Math.PI * 0.42;
        starRing.position.y = 1.45;
        starRing.userData.excludeFromRoofBox = true;
        lm.add(starRing);
        animatedProps.push({ type: 'spin_y', mesh: starRing, speed: 0.9 });
        break;
      }

      case 'villa': {
        // 3-tier luxury hillside modern-storybook mansion + panoramic glass + rooftop pinnacle + courtyard pool
        addRBox(1.76, 0.16, 1.44, stoneMat(0xf1f5f9), 0, 0.08, 0, 0.03);
        addRBox(1.48, 0.78, 1.18, stuccoMat(0xfff1f2), 0, 0.54, -0.05, 0.05);
        addRBox(1.16, 0.66, 0.92, pbrMat(0xec4899, { roughness: 0.48 }), 0, 1.24, -0.05, 0.05);
        addRBox(0.78, 0.48, 0.68, pbrMat(0xfacc15, { roughness: 0.38, metalness: 0.15 }), 0, 1.78, -0.05, 0.04);

        const roof = new THREE.Mesh(new THREE.ConeGeometry(0.58, 0.48, 4), shingleMat(0xdb2777));
        roof.rotation.y = Math.PI / 4;
        roof.position.set(0, 2.24, -0.05);
        roof.castShadow = true;
        lm.add(roof);

        // Panoramic windows
        addRBox(0.96, 0.28, 0.07, matWinWarm, 0, 0.56, 0.54, 0.02);
        addRBox(0.76, 0.26, 0.07, matWinCool, 0, 1.24, 0.42, 0.02);
        // Shimmering turquoise pool on side patio
        addRBox(0.68, 0.08, 0.44, stoneMat(0xffffff), 0.52, 0.18, 0.54, 0.02);
        const poolWater = new THREE.Mesh(
          new THREE.BoxGeometry(0.58, 0.03, 0.34),
          pbrMat(0x06b6d4, { roughness: 0.1, emissive: 0x0ea5e9, emissiveIntensity: 0.25 })
        );
        poolWater.position.set(0.52, 0.22, 0.54);
        lm.add(poolWater);
        break;
      }

      case 'hotel': {
        // Grand 5-tier resort hotel + VIP red carpet + rooftop garden + golden crown finial
        addRBox(1.82, 0.16, 1.48, stoneMat(0xe2e8f0), 0, 0.08, 0, 0.03);
        addRBox(1.52, 0.78, 1.22, stuccoMat(0xfff7ed), 0, 0.54, 0, 0.05);
        addRBox(1.62, 0.1, 1.32, goldMat(), 0, 0.94, 0, 0.025);
        addRBox(1.2, 0.68, 0.98, stuccoMat(0xf97316), 0, 1.3, 0, 0.05);
        addRBox(1.28, 0.09, 1.06, goldMat(), 0, 1.66, 0, 0.025);
        addRBox(0.84, 0.52, 0.74, stuccoMat(0xfbbf24), 0, 1.94, 0, 0.05);

        // VIP arched entry + red carpet
        const carpet = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.03, 0.48), pbrMat(0xef4444, { roughness: 0.85 }));
        carpet.position.set(0, 0.17, 0.68);
        lm.add(carpet);
        const entry = createArchedDoor(0.36, 0.48, 0x0ea5e9);
        entry.position.set(0, 0.16, 0.61);
        lm.add(entry);

        // Glowing window bands
        [-0.44, 0.44].forEach((wx) => {
          const w1 = createFramedWindow(0.24, 0.28, matWinWarm);
          w1.position.set(wx, 0.58, 0.62);
          lm.add(w1);
        });
        addRBox(0.8, 0.26, 0.07, matWinCool, 0, 1.32, 0.5, 0.02);
        addRBox(0.52, 0.22, 0.07, matWinWarm, 0, 1.94, 0.38, 0.02);

        // Sculpted golden crown finial on penthouse
        const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.18, 0.24, 8), goldMat());
        crown.position.y = 2.32;
        crown.castShadow = true;
        lm.add(crown);
        break;
      }

      case 'fort': {
        // Battered stone keep + battlements + portcullis gate + twin watchtowers with pointed roofs & braziers
        addRBox(1.56, 0.16, 1.38, stoneMat(0x94a3b8), 0, 0.08, 0, 0.03);
        addRBox(1.36, 0.86, 1.18, stoneMat(0x64748b), 0, 0.56, 0, 0.04);

        // Crenelations across front parapet
        [-0.48, -0.16, 0.16, 0.48].forEach((mx) => {
          addRBox(0.18, 0.16, 0.14, stoneMat(0x475569), mx, 1.05, 0.52, 0.02);
        });

        // Twin corner watchtowers
        [-0.58, 0.58].forEach((tx) => {
          const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 1.32, 8), stoneMat(0x475569));
          tower.position.set(tx, 0.72, -0.34);
          tower.castShadow = true;
          const tRoof = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.42, 8), shingleMat(0x334155));
          tRoof.position.set(tx, 1.56, -0.34);
          tRoof.castShadow = true;
          const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), matLampGlow);
          lantern.position.set(tx, 1.32, -0.06);
          lm.add(tower, tRoof, lantern);
        });

        // Arched iron gate
        const gate = createArchedDoor(0.36, 0.5, 0x1e293b, 0x94a3b8);
        gate.position.set(0, 0.16, 0.59);
        lm.add(gate);
        break;
      }

      case 'ferris_wheel': {
        // Paved plaza + ticket booth + braced A-frame + dual-rim 8-pod rotating Ferris wheel
        addRBox(1.62, 0.18, 1.16, stoneMat(0xfce7f3), 0, 0.09, 0, 0.04);
        // Cute striped ticket kiosk
        addRBox(0.42, 0.42, 0.36, stuccoMat(0xffffff), -0.62, 0.36, 0.34, 0.03);
        const kRoof = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.24, 4), shingleMat(0xf43f5e));
        kRoof.rotation.y = Math.PI / 4;
        kRoof.position.set(-0.62, 0.68, 0.34);
        lm.add(kRoof);

        const legMat = pbrMat(0x1e293b, { metalness: 0.45, roughness: 0.4 });
        [-0.38, 0.38].forEach((lx) => {
          const leg = new THREE.Mesh(new RoundedBoxGeometry(0.11, 1.48, 0.12, 2, 0.02), legMat);
          leg.position.set(lx, 0.8, 0);
          leg.rotation.z = lx < 0 ? -0.24 : 0.24;
          leg.castShadow = true;
          lm.add(leg);
        });

        const wheel = new THREE.Group();
        wheel.name = 'FerrisWheel';
        wheel.position.set(0, 1.46, 0);
        const rim1 = new THREE.Mesh(new THREE.TorusGeometry(0.94, 0.055, 10, 28), pbrMat(0xf43f5e, { roughness: 0.35 }));
        rim1.position.z = 0.09;
        const rim2 = new THREE.Mesh(new THREE.TorusGeometry(0.94, 0.055, 10, 28), pbrMat(0xf43f5e, { roughness: 0.35 }));
        rim2.position.z = -0.09;
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.28, 12), matLampGlow);
        hub.rotation.x = Math.PI / 2;
        wheel.add(rim1, rim2, hub);

        // Spokes
        for (let i = 0; i < 8; i++) {
          const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.88, 0.03), goldMat());
          spoke.rotation.z = (i / 8) * Math.PI;
          wheel.add(spoke);
        }

        const podColors = [0xfacc15, 0x06b6d4, 0xa855f7, 0x22c55e, 0xf97316, 0xf472b6, 0x3b82f6, 0xef4444];
        const pods = [];
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          const pod = new THREE.Group();
          pod.name = `FerrisPod_${i}`;
          pod.position.set(Math.cos(a) * 0.94, Math.sin(a) * 0.94, 0);
          const cabin = new THREE.Mesh(
            new RoundedBoxGeometry(0.24, 0.24, 0.24, 2, 0.045),
            pbrMat(podColors[i], { roughness: 0.38 })
          );
          const pWin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.25), matWinWarm);
          pWin.position.y = 0.03;
          pod.add(cabin, pWin);
          wheel.add(pod);
          pods.push(pod);
        }
        lm.add(wheel);
        animatedProps.push({ type: 'ferris', mesh: wheel, pods });
        break;
      }

      case 'treehouse':
      default: {
        // Sculpted giant tree trunk + flared roots + layered multi-puff foliage with fruits + cozy elevated timber cabin
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.38, 1.38, 10), woodMat(0x78350f));
        trunk.position.set(-0.22, 0.69, 0);
        trunk.castShadow = true;
        trunk.receiveShadow = true;
        lm.add(trunk);

        const canopy = new THREE.Group();
        canopy.position.set(-0.22, 1.54, 0);
        [
          { p: [0, 0.24, 0], r: 0.78, c: 0x15803d },
          { p: [-0.52, -0.02, 0.22], r: 0.56, c: 0x16a34a },
          { p: [0.52, 0.04, -0.18], r: 0.58, c: 0x22c55e },
          { p: [0.08, 0.45, 0.32], r: 0.46, c: 0x4ade80 },
          { p: [-0.28, 0.36, -0.34], r: 0.44, c: 0x22c55e }
        ].forEach((f) => {
          const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(f.r, 1), foliageMat(f.c));
          leaf.position.set(...f.p);
          leaf.castShadow = true;
          leaf.receiveShadow = true;
          canopy.add(leaf);
        });
        // Colorful stylized tree fruits
        [[0.4, 0.1, 0.42], [-0.55, 0.15, 0.42], [0.1, 0.55, -0.32]].forEach(([fx, fy, fz], idx) => {
          const fruit = new THREE.Mesh(
            new THREE.SphereGeometry(0.085, 8, 8),
            pbrMat(idx % 2 === 0 ? 0xf43f5e : 0xfacc15, { roughness: 0.35 })
          );
          fruit.position.set(fx, fy, fz);
          canopy.add(fruit);
        });
        lm.add(canopy);
        animatedProps.push({ type: 'sway', mesh: canopy });

        // Cozy timber treehouse cabin next to trunk
        addRBox(0.84, 0.14, 0.84, woodMat(0x92400e), 0.56, 0.26, 0.32, 0.03);
        addRBox(0.72, 0.56, 0.72, woodMat(0xfbbf24), 0.56, 0.58, 0.32, 0.04);
        const cRoof = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.46, 4), shingleMat(0xef4444));
        cRoof.rotation.y = Math.PI / 4;
        cRoof.position.set(0.56, 1.08, 0.32);
        cRoof.castShadow = true;
        lm.add(cRoof);
        const cWin = createFramedWindow(0.24, 0.24, matWinWarm);
        cWin.position.set(0.56, 0.58, 0.69);
        lm.add(cWin);
        break;
      }
    }

    return lm;
  }

  // =========================================================
  // 4. Per-Island Environmental Props (Trees, Lamps, Benches, Bushes)
  // =========================================================
  function addIslandProps(group, isl, idx) {
    const rand = mulberry32(3000 + idx * 97);
    const scale = isl.islandScale || 1.0;
    const y = isl.elevation + 0.18;
    const treeKind =
      isl.elevation >= 1.1
        ? 'pine'
        : isl.elevation <= 0.4
          ? 'palm'
          : isl.landmarkType === 'cartoon_house' || isl.landmarkType === 'villa'
            ? 'blossom'
            : 'broadleaf';

    // Two side pockets well inside the beveled hex deck & clear of front player plaza
    const pockets = [
      { x: -1.08 * scale, z: -0.44 * scale },
      { x: 1.08 * scale, z: -0.42 * scale },
      { x: -0.98 * scale, z: 0.22 * scale }
    ];

    pockets.forEach((p, k) => {
      if (k === 0) {
        const tree = createStylizedTree(treeKind, 0.76 + rand() * 0.18, rand);
        tree.position.set(p.x, y, p.z);
        addContactShadow(group, p.x, y, p.z, 0.28, 0.28);
        group.add(tree);
      } else if (k === 1) {
        const lamp = createStreetLamp(0.56);
        lamp.position.set(p.x, y, p.z);
        group.add(lamp);
        if (isl.id === 'go') {
          const palmR = createStylizedTree('palm', 0.85, rand);
          palmR.position.set(p.x + 0.12, y, p.z - 0.18);
          addContactShadow(group, p.x + 0.12, y, p.z - 0.18, 0.28, 0.28);
          group.add(palmR);
        } else {
          const shrub = createShrub(0x22c55e, 0.85);
          shrub.position.set(p.x - 0.16, y, p.z + 0.24);
          group.add(shrub);
        }
      } else if (idx % 2 === 0) {
        const bench = createParkBench();
        bench.position.set(p.x, y, p.z);
        bench.rotation.y = Math.PI * 0.32;
        group.add(bench);
      } else {
        const shrub = createShrub(0x16a34a, 0.95);
        shrub.position.set(p.x, y, p.z);
        group.add(shrub);
      }
    });
  }

  const islandHeights = new Map();
  const landmarkSpots = new Map();
  const oceanSharks = [];
  const seagulls = [];
  let boat = null;

  function getTileSurfaceY(islandOrId) {
    const isl = typeof islandOrId === 'string' ? islandById.get(islandOrId) : islandOrId;
    if (!isl) return 0.215;
    return (isl.elevation || 0) + (isAstral ? 0.26 : 0.215);
  }

  function createStarCompassTex() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 256, 256);
    ctx.save();
    ctx.translate(128, 128);
    // Outer luminous golden circle
    ctx.beginPath();
    ctx.arc(0, 0, 106, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(254, 240, 138, 0.24)';
    ctx.fill();
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#facc15';
    ctx.stroke();
    // 8-point compass star
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8;
      const r = i % 2 === 0 ? 92 : (i % 4 === 1 ? 30 : 48);
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = '#fde047';
    ctx.shadowColor = '#f59e0b';
    ctx.shadowBlur = 12;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#b45309';
    ctx.stroke();
    ctx.restore();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function buildClassicHouseStages(isl) {
    const root = new THREE.Group();
    const colHex = new THREE.Color(isl.accentColor || '#f59e0b').getHex();

    // Stage 1: Cozy timber-and-stucco cottage
    const s1 = new THREE.Group();
    const s1Plinth = new THREE.Mesh(new RoundedBoxGeometry(0.66, 0.1, 0.56, 2, 0.025), stoneMat(0xe2e8f0));
    s1Plinth.position.y = 0.05;
    const s1Body = new THREE.Mesh(new RoundedBoxGeometry(0.56, 0.44, 0.48, 2, 0.03), stuccoMat(0xfffbeb));
    s1Body.position.y = 0.32;
    s1Body.castShadow = true;
    const s1Roof = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.36, 4), shingleMat(colHex));
    s1Roof.rotation.y = Math.PI / 4;
    s1Roof.position.y = 0.72;
    s1Roof.castShadow = true;
    const s1Door = new THREE.Mesh(new RoundedBoxGeometry(0.14, 0.24, 0.04, 1, 0.01), woodMat(0x92400e));
    s1Door.position.set(0, 0.22, 0.25);
    s1.add(s1Plinth, s1Body, s1Roof, s1Door);
    s1.visible = false;

    // Stage 2: Side wing + upper turret
    const s2 = new THREE.Group();
    const s2Wing = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.56, 0.4, 2, 0.03), stuccoMat(0xfef3c7));
    s2Wing.position.set(-0.34, 0.38, 0.02);
    s2Wing.castShadow = true;
    const s2Roof = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.34, 6), shingleMat(0xef4444));
    s2Roof.position.set(-0.34, 0.82, 0.02);
    s2Roof.castShadow = true;
    const s2Win = createFramedWindow(0.14, 0.14, matWinWarm);
    s2Win.position.set(-0.34, 0.44, 0.23);
    s2.add(s2Wing, s2Roof, s2Win);
    s2.visible = false;

    // Stage 3: Grand golden-crowned manor spire
    const s3 = new THREE.Group();
    const s3Tower = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.86, 8), stuccoMat(0xf8fafc));
    s3Tower.position.set(0.22, 0.52, -0.08);
    s3Tower.castShadow = true;
    const s3Cap = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.42, 8), goldMat());
    s3Cap.position.set(0.22, 1.14, -0.08);
    s3Cap.castShadow = true;
    const s3Star = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), pbrMat(0xfde047, { emissive: 0xf59e0b, emissiveIntensity: 0.9 }));
    s3Star.position.set(0.22, 1.48, -0.08);
    animatedProps.push({ type: 'spin_bob', mesh: s3Star, baseY: 1.48 });
    s3.add(s3Tower, s3Cap, s3Star);
    s3.visible = false;

    root.add(s1, s2, s3);
    return { root, stages: [s1, s2, s3] };
  }

  if (!isAstral) {
    ISLANDS.forEach((isl, idx) => {
      const group = new THREE.Group();
      group.name = `Island_${isl.id}`;
      const pos = axialToWorld(isl.q, isl.r, 0);
      group.position.set(pos.x, 0, pos.z);

      group.add(buildHexIslandBase(isl, idx));
      addIslandProps(group, isl, idx);

      const scale = isl.islandScale || 1.0;
      const surfaceY = getTileSurfaceY(isl);
      const lm = buildLandmark(isl);
      lm.position.z = -0.42 * scale;
      const lmScale = 0.8 * (isl.id === 'go' ? 1.15 : isl.isSpecial ? 1.06 : 1.0);
      lm.scale.setScalar(lmScale);
      group.add(lm);

      if (!isl.isSpecial && isl.cost > 0) {
        const houseBuild = buildClassicHouseStages(isl);
        houseBuild.root.position.set(0.74 * scale, surfaceY, -0.48 * scale);
        houseBuild.root.scale.setScalar(0.95 * scale);
        group.add(houseBuild.root);
        propertyLandmarks.set(isl.id, {
          mesh: houseBuild.root,
          stages: houseBuild.stages,
          baseY: surfaceY,
          targetScale: 0.95 * scale,
          level: 0,
          built: false
        });
      }

      tagIslandGroup(group, isl.id);
      worldGroup.add(group);
      islandGroups.set(isl.id, group);

      // Measure bounding box excluding rising smoke/beam effects so roof-jump lands cleanly on the roof
      const box = new THREE.Box3();
      group.traverse((child) => {
        if (child.isMesh && !child.userData.excludeFromRoofBox && !child.userData.nonInteractive) {
          box.expandByObject(child);
        }
      });
      islandHeights.set(isl.id, box.max.y);

      const lmBox = new THREE.Box3();
      lm.traverse((child) => {
        if (child.isMesh && !child.userData.excludeFromRoofBox) {
          lmBox.expandByObject(child);
        }
      });
      landmarkSpots.set(isl.id, {
        roofWorld: new THREE.Vector3(pos.x, lmBox.max.y, pos.z + lm.position.z),
        plazaY: surfaceY
      });
    });

    // =========================================================
    // 5. Sequential Ring Bridges (EXACTLY 2 Bridges per Island: prev & next)
    // =========================================================
    const bridgeWood = woodMat(0xd97706);
    const bridgeRail = woodMat(0xfef3c7);
    const abutmentMat = stoneMat(0x94a3b8);

    for (let i = 0; i < ISLANDS.length; i++) {
      const a = ISLANDS[i];
      const b = ISLANDS[(i + 1) % ISLANDS.length];
      adjacency.get(a.id).push(b.id);
      adjacency.get(b.id).push(a.id);

      const pa = axialToWorld(a.q, a.r, a.elevation + 0.14);
      const pb = axialToWorld(b.q, b.r, b.elevation + 0.14);
      const dirH = new THREE.Vector3(pb.x - pa.x, 0, pb.z - pa.z).normalize();

      const scaleA = a.islandScale || 1.0;
      const scaleB = b.islandScale || 1.0;
      const edgeA = pa.clone().addScaledVector(dirH, HEX_R * 0.78 * scaleA);
      const edgeB = pb.clone().addScaledVector(dirH, -HEX_R * 0.78 * scaleB);
      const mid = edgeA.clone().add(edgeB).multiplyScalar(0.5);
      const bridgeLen = Math.max(0.55, edgeA.distanceTo(edgeB));

      const bridge = new THREE.Group();
      bridge.position.copy(mid);
      bridge.lookAt(edgeB);

      const plank = new THREE.Mesh(new RoundedBoxGeometry(0.76, 0.14, bridgeLen, 2, 0.03), bridgeWood);
      plank.castShadow = true;
      plank.receiveShadow = true;
      bridge.add(plank);

      const slatCount = Math.max(3, Math.floor(bridgeLen / 0.24));
      for (let s = 0; s < slatCount; s++) {
        const zPos = -bridgeLen / 2 + ((s + 0.5) / slatCount) * bridgeLen;
        const slat = new THREE.Mesh(new RoundedBoxGeometry(0.72, 0.04, 0.16, 2, 0.012), woodMat(s % 2 === 0 ? 0xf59e0b : 0xd97706));
        slat.position.set(0, 0.075, zPos);
        slat.castShadow = true;
        bridge.add(slat);
      }

      [-0.36, 0.36].forEach((rx) => {
        const rail = new THREE.Mesh(new RoundedBoxGeometry(0.07, 0.07, bridgeLen, 2, 0.02), bridgeRail);
        rail.position.set(rx, 0.26, 0);
        rail.castShadow = true;
        bridge.add(rail);

        [-bridgeLen * 0.44, 0, bridgeLen * 0.44].forEach((pz) => {
          const post = new THREE.Mesh(new RoundedBoxGeometry(0.08, 0.26, 0.08, 2, 0.02), bridgeRail);
          post.position.set(rx, 0.16, pz);
          post.castShadow = true;
          bridge.add(post);
        });
      });

      [-bridgeLen * 0.48, bridgeLen * 0.48].forEach((az) => {
        const abut = new THREE.Mesh(new RoundedBoxGeometry(0.86, 0.22, 0.18, 2, 0.03), abutmentMat);
        abut.position.set(0, -0.02, az);
        abut.receiveShadow = true;
        bridge.add(abut);
      });

      worldGroup.add(bridge);
    }

    // =========================================================
    // 6. Ocean Life: Stylized Sharks, Sleek Sailboat & Soaring Seagulls
    // =========================================================
    function makeShark(colorHex) {
      const g = new THREE.Group();
      const mat = pbrMat(colorHex, { roughness: 0.35, metalness: 0.1 });
      const bellyMat = pbrMat(0xf1f5f9, { roughness: 0.5 });

      const body = new THREE.Mesh(new THREE.SphereGeometry(0.45, 14, 10), mat);
      body.scale.set(0.66, 0.66, 2.15);
      body.castShadow = true;
      const belly = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 8), bellyMat);
      belly.scale.set(0.6, 0.42, 1.8);
      belly.position.y = -0.1;

      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.58, 5), mat);
      fin.position.set(0, 0.36, -0.05);
      fin.rotation.x = -0.25;

      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.48, 4), mat);
      tail.position.set(0, 0.06, -1.02);
      tail.rotation.x = Math.PI / 2;
      tail.scale.set(0.35, 1, 1.2);
      g.add(body, belly, fin, tail);
      return g;
    }

    oceanSharks.push(
      { mesh: makeShark(0x334155), rx: 14.2, rz: 12.2, speed: 0.34, angle: 0.4 },
      { mesh: makeShark(0x0284c7), rx: 16.5, rz: 14.0, speed: -0.26, angle: 3.1 }
    );
    oceanSharks.forEach((s) => worldGroup.add(s.mesh));

    boat = new THREE.Group();
    const hull = new THREE.Mesh(new RoundedBoxGeometry(0.92, 0.42, 1.86, 3, 0.14), pbrMat(0xef4444, { roughness: 0.45 }));
    hull.position.y = 0.04;
    hull.castShadow = true;
    const deckTrim = new THREE.Mesh(new RoundedBoxGeometry(0.84, 0.12, 1.68, 2, 0.04), woodMat(0xfef3c7));
    deckTrim.position.y = 0.24;
    const cabin = new THREE.Mesh(new RoundedBoxGeometry(0.56, 0.28, 0.72, 2, 0.05), stuccoMat(0xffffff));
    cabin.position.set(0, 0.42, -0.18);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 2.05, 8), woodMat(0x78350f));
    mast.position.y = 1.14;
    mast.castShadow = true;
    const sail = new THREE.Mesh(new THREE.ConeGeometry(0.72, 1.48, 4), pbrMat(0xfef08a, { roughness: 0.68 }));
    sail.position.set(0, 1.32, 0.05);
    sail.scale.set(0.18, 1, 1.05);
    sail.castShadow = true;
    const boatLantern = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 10), matLampGlow);
    boatLantern.position.set(0, 0.46, 0.88);
    boat.add(hull, deckTrim, cabin, mast, sail, boatLantern);
    worldGroup.add(boat);

    for (let i = 0; i < 3; i++) {
      const bird = new THREE.Group();
      const wingMat = pbrMat(0xffffff, { roughness: 0.6 });
      const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.03, 0.09), wingMat);
      wingL.position.x = -0.14;
      const wingR = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.03, 0.09), wingMat);
      wingR.position.x = 0.14;
      bird.add(wingL, wingR);
      worldGroup.add(bird);
      seagulls.push({ mesh: bird, wingL, wingR, angle: i * 2.1, radius: 9 + i * 2.4, y: 5.5 + i * 0.7, speed: 0.28 + i * 0.04 });
    }
  } else {
    // =========================================================
    // Astral Starlight World Builder (Isometric 4-Biome Diamond Ring)
    // =========================================================
    const astralDarkStone = stoneMat(0x2e1f47);
    const astralStoneCream = stuccoMat(0xf5f0e1);
    const astralBridgeStone = stoneMat(0xd6d3d1);
    const starCompassTex = createStarCompassTex();

    function getAstralBiome(isl, idx) {
      if (isl.id === 'astral_go') return 'go';
      if (isl.districtId) return isl.districtId;
      if (idx >= 1 && idx <= 7) return 'aries_fire';
      if (idx >= 8 && idx <= 15) return 'taurus_jade';
      if (idx >= 16 && idx <= 23) return 'scorpio_tide';
      return 'aurora_crown';
    }

    function getDistrictFloorEmblemTex(district) {
      if (!district) return null;
      if (districtEmblemTextures.has(district.id)) {
        return districtEmblemTextures.get(district.id);
      }
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      const ctx = c.getContext('2d');
      ctx.clearRect(0, 0, 256, 256);

      const glyphs = {
        aries_fire: { sym: '♈', icon: '🔥', ring: '#fb923c', fill: 'rgba(249, 115, 22, 0.28)' },
        taurus_jade: { sym: '♉', icon: '🌿', ring: '#34d399', fill: 'rgba(16, 185, 129, 0.28)' },
        scorpio_tide: { sym: '♏', icon: '💧', ring: '#38bdf8', fill: 'rgba(56, 189, 248, 0.28)' },
        aurora_crown: { sym: '✦', icon: '✨', ring: '#c084fc', fill: 'rgba(168, 85, 247, 0.28)' }
      };
      const cfg = glyphs[district.id] || { sym: '★', icon: '✨', ring: district.colorHex || '#facc15', fill: 'rgba(168, 85, 247, 0.24)' };

      ctx.beginPath();
      ctx.arc(128, 128, 108, 0, Math.PI * 2);
      ctx.fillStyle = cfg.fill;
      ctx.fill();
      ctx.lineWidth = 10;
      ctx.strokeStyle = cfg.ring;
      ctx.stroke();

      ctx.save();
      ctx.beginPath();
      ctx.arc(128, 128, 84, 0, Math.PI * 2);
      ctx.setLineDash([12, 10]);
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(255,255,255,0.78)';
      ctx.stroke();
      ctx.restore();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 74px "Segoe UI Symbol", "Noto Sans TC", sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = cfg.ring;
      ctx.shadowBlur = 14;
      ctx.fillText(cfg.sym, 128, 114);
      ctx.shadowBlur = 0;
      ctx.font = 'bold 34px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
      ctx.fillText(cfg.icon, 128, 178);

      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      districtEmblemTextures.set(district.id, tex);
      return tex;
    }

    function buildAstralSpecialLandmark(isl, district) {
      const g = new THREE.Group();
      const dCol = district ? district.glowHex : new THREE.Color(isl.accentColor || '#c084fc').getHex();
      const glowMat = new THREE.MeshStandardMaterial({
        color: dCol,
        emissive: dCol,
        emissiveIntensity: 0.72,
        roughness: 0.22,
        metalness: 0.25
      });

      if (isl.tileType === 'go') {
        const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), pbrMat(0xfde047, { emissive: 0xf59e0b, emissiveIntensity: 0.92 }));
        star.position.set(0, 0.75, 0);
        animatedProps.push({ type: 'spin_bob', mesh: star, baseY: 0.75 });
        [-0.45, 0.45].forEach((px, idx) => {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.48, 8), goldMat());
          post.position.set(px, 0.24, 0.1);
          const orb = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), pbrMat(0xfef08a, { emissive: 0xfacc15, emissiveIntensity: 0.85 }));
          orb.position.set(px, 0.54, 0.1);
          g.add(post, orb);
          if (idx === 0) g.add(star);
        });
      } else if (isl.tileType === 'academy_rest') {
        // 2-story cream-stone observatory dome + brass telescope + pitched-roof library wing
        const mainHall = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.64, 0.62, 10), astralStoneCream);
        mainHall.position.set(-0.18, 0.31, 0);
        mainHall.castShadow = true;
        const dome = new THREE.Mesh(
          new THREE.SphereGeometry(0.54, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
          pbrMat(0x5b21b6, { emissive: 0x4c1d95, emissiveIntensity: 0.48, roughness: 0.28 })
        );
        dome.position.set(-0.18, 0.62, 0);
        const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.48, 8), brassMat());
        scope.position.set(0.14, 0.96, 0.18);
        scope.rotation.z = -Math.PI / 3.5;
        const wing = new THREE.Mesh(new RoundedBoxGeometry(0.62, 0.44, 0.48, 2, 0.03), astralStoneCream);
        wing.position.set(0.42, 0.22, 0.06);
        wing.castShadow = true;
        const wingRoof = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.32, 4), pbrMat(0x6d28d9, { roughness: 0.45 }));
        wingRoof.rotation.y = Math.PI / 4;
        wingRoof.position.set(0.42, 0.6, 0.06);
        g.add(mainHall, dome, scope, wing, wingRoof);
      } else if (isl.tileType === 'twin_gate') {
        const isWest = isl.id === 'twin_gate_west';
        const vCol = isWest ? 0x22d3ee : 0xa855f7;
        const archCol = isWest ? 0x67e8f9 : 0xd8b4fe;
        const plinth = new THREE.Mesh(new RoundedBoxGeometry(1.15, 0.14, 0.52, 2, 0.03), stoneMat(0x94a3b8));
        plinth.position.y = 0.07;
        const arch = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.1, 10, 22, Math.PI), stoneMat(0xcbd5e1));
        arch.position.y = 0.58;
        [-0.52, 0.52].forEach((px) => {
          const col = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.54, 8), stoneMat(0xcbd5e1));
          col.position.set(px, 0.32, 0);
          g.add(col);
        });
        const vortex = new THREE.Mesh(
          new THREE.CircleGeometry(0.42, 20),
          new THREE.MeshBasicMaterial({ color: vCol, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
        );
        vortex.position.set(0, 0.56, 0);
        vortex.userData.excludeFromRoofBox = true;
        const halo = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.04, 8, 20), pbrMat(archCol, { emissive: vCol, emissiveIntensity: 0.95 }));
        halo.position.set(0, 0.56, 0.02);
        animatedProps.push({ type: 'spin_z', mesh: halo, speed: isWest ? 1.4 : -1.4 });
        g.add(plinth, arch, vortex, halo);
      } else if (isl.tileType === 'tarot') {
        const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.48, 0.34, 8), astralDarkStone);
        pedestal.position.y = 0.17;
        const card = new THREE.Mesh(new RoundedBoxGeometry(0.38, 0.56, 0.06, 2, 0.02), glowMat);
        card.position.y = 0.78;
        card.rotation.z = 0.14;
        animatedProps.push({ type: 'spin_bob', mesh: card, baseY: 0.78 });
        g.add(pedestal, card);
      } else if (isl.tileType === 'mana_spring') {
        const basin = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.09, 8, 20), astralDarkStone);
        basin.rotation.x = Math.PI / 2;
        basin.position.y = 0.1;
        const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), pbrMat(0x38bdf8, { emissive: 0x0ea5e9, emissiveIntensity: 0.9, roughness: 0.16 }));
        crystal.scale.set(0.85, 1.45, 0.85);
        crystal.position.y = 0.62;
        animatedProps.push({ type: 'spin_bob', mesh: crystal, baseY: 0.62 });
        g.add(basin, crystal);
      } else if (isl.tileType === 'dream_sleep') {
        const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.64, 0.2, 16), pbrMat(0x6366f1, { roughness: 0.45 }));
        pad.position.y = 0.1;
        const moon = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.095, 10, 22, Math.PI * 1.35), pbrMat(0xfef08a, { emissive: 0xfacc15, emissiveIntensity: 0.75 }));
        moon.position.y = 0.72;
        moon.rotation.z = 0.6;
        animatedProps.push({ type: 'bob', mesh: moon, baseY: 0.72 });
        g.add(pad, moon);
      } else if (isl.tileType === 'meteor_pool') {
        const pool = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.62, 0.18, 16), pbrMat(0x312e81, { roughness: 0.3 }));
        pool.position.y = 0.09;
        const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), pbrMat(0xfde047, { emissive: 0xf59e0b, emissiveIntensity: 0.85 }));
        star.position.y = 0.62;
        animatedProps.push({ type: 'spin_bob', mesh: star, baseY: 0.62 });
        g.add(pool, star);
      } else if (isl.tileType === 'astral_vault') {
        const chest = new THREE.Mesh(new RoundedBoxGeometry(0.74, 0.44, 0.5, 2, 0.05), goldMat());
        chest.position.y = 0.22;
        chest.castShadow = true;
        const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), pbrMat(0xf43f5e, { emissive: 0xe11d48, emissiveIntensity: 0.8 }));
        gem.position.y = 0.72;
        animatedProps.push({ type: 'spin_bob', mesh: gem, baseY: 0.72 });
        g.add(chest, gem);
      } else {
        const outer = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.075, 8, 24), pbrMat(0xc084fc, { emissive: 0xa855f7, emissiveIntensity: 0.85 }));
        outer.rotation.x = Math.PI / 2;
        outer.position.y = 0.16;
        const swirl = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.055, 8, 20), pbrMat(0x38bdf8, { emissive: 0x0ea5e9, emissiveIntensity: 0.9 }));
        swirl.rotation.x = Math.PI / 2;
        swirl.position.y = 0.42;
        animatedProps.push({ type: 'spin_y', mesh: outer, speed: 1.5 });
        animatedProps.push({ type: 'spin_y', mesh: swirl, speed: -2.4 });
        g.add(outer, swirl);
      }
      return g;
    }

    function buildAstralHouseStages(isl, district) {
      const root = new THREE.Group();
      const dId = district?.id || 'aurora_crown';
      const dCol = district ? district.glowHex : new THREE.Color(isl.accentColor || '#c084fc').getHex();
      const glowMat = pbrMat(dCol, { emissive: dCol, emissiveIntensity: 0.72, roughness: 0.24 });

      const s1 = new THREE.Group();
      const s2 = new THREE.Group();
      const s3 = new THREE.Group();

      if (dId === 'aries_fire') {
        const b1 = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.46, 0.48, 8), stuccoMat(0xfef3c7));
        b1.position.y = 0.24;
        const r1 = new THREE.Mesh(new THREE.ConeGeometry(0.44, 0.36, 8), pbrMat(0xf59e0b, { emissive: 0xea580c, emissiveIntensity: 0.35 }));
        r1.position.y = 0.64;
        s1.add(b1, r1);

        const b2 = new THREE.Mesh(new RoundedBoxGeometry(0.4, 0.44, 0.36, 2, 0.03), stoneMat(0x7c2d12));
        b2.position.set(0.34, 0.22, 0);
        const brazier = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), pbrMat(0xfde047, { emissive: 0xff5400, emissiveIntensity: 1.0 }));
        brazier.position.set(0.34, 0.56, 0);
        s2.add(b2, brazier);

        const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.85, 8), astralStoneCream);
        spire.position.set(-0.22, 0.425, -0.05);
        const crown = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.38, 8), goldMat());
        crown.position.set(-0.22, 1.02, -0.05);
        const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), pbrMat(0xfde047, { emissive: 0xf97316, emissiveIntensity: 0.95 }));
        orb.position.set(-0.22, 1.38, -0.05);
        animatedProps.push({ type: 'spin_bob', mesh: orb, baseY: 1.38 });
        s3.add(spire, crown, orb);
      } else if (dId === 'taurus_jade') {
        const cottage = new THREE.Mesh(new RoundedBoxGeometry(0.62, 0.44, 0.5, 2, 0.04), stuccoMat(0xecfdf5));
        cottage.position.y = 0.22;
        const roof = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.36, 4), pbrMat(0x16a34a, { roughness: 0.55 }));
        roof.rotation.y = Math.PI / 4;
        roof.position.y = 0.6;
        s1.add(cottage, roof);

        const arch = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.07, 8, 14, Math.PI), stoneMat(0xcbd5e1));
        arch.position.set(-0.34, 0.28, 0.06);
        const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), pbrMat(0x34d399, { emissive: 0x10b981, emissiveIntensity: 0.85 }));
        gem.position.set(-0.34, 0.72, 0.06);
        s2.add(arch, gem);

        const tree = createStylizedTree('blossom', 0.85, mulberry32(41 + Number(isl.num || 1)));
        tree.position.set(0.42, 0, -0.04);
        const crown = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.045, 8, 18), goldMat());
        crown.rotation.x = Math.PI / 2;
        crown.position.set(0, 0.96, 0);
        s3.add(tree, crown);
      } else if (dId === 'scorpio_tide') {
        const base = new THREE.Mesh(new RoundedBoxGeometry(0.66, 0.14, 0.54, 2, 0.03), stoneMat(0xe0f2fe));
        base.position.y = 0.07;
        [-0.22, 0.22].forEach((px) => {
          const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.5, 8), stoneMat(0xf1f5f9));
          p.position.set(px, 0.36, 0.12);
          s1.add(p);
        });
        const roof = new THREE.Mesh(new RoundedBoxGeometry(0.64, 0.12, 0.5, 2, 0.03), pbrMat(0x0ea5e9, { emissive: 0x0284c7, emissiveIntensity: 0.45 }));
        roof.position.y = 0.66;
        s1.add(base, roof);

        const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.62, 10), stoneMat(0xe0f2fe));
        tower.position.set(0.34, 0.31, -0.04);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.28, 10), glowMat);
        cap.position.set(0.34, 0.76, -0.04);
        s2.add(tower, cap);

        const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), pbrMat(0x67e8f9, { emissive: 0x06b6d4, emissiveIntensity: 0.95 }));
        pearl.position.set(0, 1.08, 0);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.04, 8, 20), goldMat());
        ring.rotation.x = Math.PI / 2;
        ring.position.set(0, 1.08, 0);
        animatedProps.push({ type: 'bob', mesh: pearl, baseY: 1.08 });
        s3.add(pearl, ring);
      } else {
        const b1 = new THREE.Mesh(new RoundedBoxGeometry(0.64, 0.38, 0.52, 2, 0.05), astralDarkStone);
        b1.position.y = 0.19;
        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.36, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), glowMat);
        dome.position.y = 0.38;
        s1.add(b1, dome);

        const wing = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.56, 8), stuccoMat(0xe9d5ff));
        wing.position.set(-0.34, 0.28, 0);
        const wGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), pbrMat(0xe879f9, { emissive: 0xc026d3, emissiveIntensity: 0.9 }));
        wGem.position.set(-0.34, 0.74, 0);
        s2.add(wing, wGem);

        const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.68, 8), astralDarkStone);
        spire.position.set(0.24, 0.56, -0.04);
        const halo = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.045, 8, 18), goldMat());
        halo.rotation.x = Math.PI / 2;
        halo.position.set(0, 1.08, 0);
        animatedProps.push({ type: 'spin_y', mesh: halo, speed: 1.5 });
        s3.add(spire, halo);
      }

      [s1, s2, s3].forEach((st) => {
        st.visible = false;
        st.traverse((c) => {
          if (c.isMesh) c.castShadow = true;
        });
        root.add(st);
      });
      return { root, stages: [s1, s2, s3] };
    }

    mapIslands.forEach((isl, idx) => {
      const group = new THREE.Group();
      group.name = `Island_${isl.id}`;
      const pos = getIslandWorldPos(isl, 0);
      group.position.set(pos.x, 0, pos.z);

      const scale = isl.islandScale || 1.0;
      const district = isl.districtId ? districtById.get(isl.districtId) : null;
      const biome = getAstralBiome(isl, idx);
      const colAccent = district ? district.glowHex : new THREE.Color(isl.accentColor || '#a855f7').getHex();
      const surfaceY = getTileSurfaceY(isl);

      const biomePalette = {
        go: { deck: 0xfef3c7, rock: 0xd97706, rim: 0xfacc15, tex: texLib.getCobble() },
        aries_fire: { deck: 0x9a3412, rock: 0x451a03, rim: 0xf97316, tex: texLib.getStone() },
        taurus_jade: { deck: 0x22c55e, rock: 0x6b4423, rim: 0x4ade80, tex: texLib.getTurf() },
        scorpio_tide: { deck: 0x0284c7, rock: 0x1e3a5f, rim: 0x38bdf8, tex: texLib.getStone() },
        aurora_crown: { deck: 0x6d28d9, rock: 0x2e1065, rim: 0xc084fc, tex: texLib.getCobble() }
      };
      const pal = biomePalette[biome] || biomePalette.aurora_crown;

      // Floating diamond-square deck top at y = elev - 0.12 => top surface = elev + 0.26
      const deckMesh = new THREE.Mesh(
        createBeveledDiamondSquareGeo(1.46 * scale, 0.32, 0.06, 0.22),
        pbrMat(pal.deck, { map: pal.tex, roughness: biome === 'go' ? 0.5 : 0.72 })
      );
      deckMesh.position.y = isl.elevation - 0.12;
      deckMesh.receiveShadow = true;
      deckMesh.castShadow = true;

      // Faceted tapered floating rock stalactite underneath
      const rockStalactite = new THREE.Mesh(
        new THREE.CylinderGeometry(1.62 * scale, 0.42 * scale, 1.35 + isl.elevation * 0.45, 6),
        stoneMat(pal.rock, { roughness: 0.9 })
      );
      rockStalactite.rotation.y = Math.PI / 4 + idx * 0.4;
      rockStalactite.position.y = isl.elevation - 0.85;
      rockStalactite.castShadow = true;
      rockStalactite.receiveShadow = true;

      // Smaller suspended rock chunk underneath for carved floating-isle silhouette
      const subChunk = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.45 * scale, 0),
        stoneMat(pal.rock, { roughness: 0.92 })
      );
      subChunk.position.set(0.35 * scale, isl.elevation - 1.55, 0.22 * scale);
      subChunk.rotation.set(idx * 0.7, idx * 1.1, 0.4);

      // Glowing chamfered diamond rim highlight
      const rimGeo = new THREE.RingGeometry(1.76 * scale, 1.98 * scale, 4);
      const rimMat = new THREE.MeshBasicMaterial({
        color: biome === 'go' ? 0xfacc15 : (district ? district.glowHex : colAccent),
        transparent: true,
        opacity: biome === 'go' ? 0.92 : (district ? 0.82 : 0.62),
        side: THREE.DoubleSide
      });
      const rimMesh = new THREE.Mesh(rimGeo, rimMat);
      rimMesh.rotation.x = -Math.PI / 2;
      rimMesh.position.y = surfaceY + 0.004;
      rimMesh.userData.nonInteractive = true;

      group.add(rockStalactite, subChunk, deckMesh, rimMesh);

      // Biome-specific visual dressings seated cleanly off the player walkway
      if (biome === 'go') {
        const compass = new THREE.Mesh(
          new THREE.CircleGeometry(1.16 * scale, 28),
          new THREE.MeshBasicMaterial({ map: starCompassTex, transparent: true, opacity: 0.96, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 })
        );
        compass.rotation.x = -Math.PI / 2;
        compass.position.set(0, surfaceY + 0.008, 0.08);
        compass.userData.nonInteractive = true;
        group.add(compass);
      } else if (biome === 'aries_fire') {
        const lavaCrack = new THREE.Mesh(new THREE.BoxGeometry(1.1 * scale, 0.03, 0.14), matLavaGlow);
        lavaCrack.position.set(-0.3 * scale, surfaceY + 0.005, 0.18 * scale);
        lavaCrack.rotation.y = 0.65;
        lavaCrack.userData.nonInteractive = true;
        const drip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.95, 0.08), matLavaGlow);
        drip.position.set(-0.98 * scale, isl.elevation - 0.35, 0.72 * scale);
        drip.userData.nonInteractive = true;
        const brazier = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.26, 8), astralDarkStone);
        brazier.position.set(0.92 * scale, surfaceY + 0.13, -0.58 * scale);
        const flame = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), pbrMat(0xfde047, { emissive: 0xff5400, emissiveIntensity: 0.95 }));
        flame.position.set(0.92 * scale, surfaceY + 0.34, -0.58 * scale);
        group.add(lavaCrack, drip, brazier, flame);
      } else if (biome === 'taurus_jade') {
        const tree = createStylizedTree(idx % 2 === 0 ? 'broadleaf' : 'blossom', 0.68, mulberry32(700 + idx));
        tree.position.set(-0.96 * scale, surfaceY, -0.55 * scale);
        const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), pbrMat(0x34d399, { emissive: 0x10b981, emissiveIntensity: 0.72 }));
        gem.scale.set(0.8, 1.4, 0.8);
        gem.position.set(0.98 * scale, surfaceY + 0.18, -0.45 * scale);
        group.add(tree, gem);
      } else if (biome === 'scorpio_tide') {
        const pool = new THREE.Mesh(
          new THREE.CircleGeometry(0.92 * scale, 18),
          pbrMat(0x22d3ee, { emissive: 0x06b6d4, emissiveIntensity: 0.38, roughness: 0.15, transparent: true, opacity: 0.78 })
        );
        pool.rotation.x = -Math.PI / 2;
        pool.position.set(0, surfaceY + 0.006, 0.04);
        pool.userData.nonInteractive = true;
        const fallMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.68, side: THREE.DoubleSide });
        const waterfall = new THREE.Mesh(new THREE.PlaneGeometry(0.46 * scale, 1.15), fallMat);
        waterfall.position.set(-0.96 * scale, isl.elevation - 0.36, 0.78 * scale);
        waterfall.rotation.y = -Math.PI / 4;
        waterfall.userData.nonInteractive = true;
        const ice = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), pbrMat(0x67e8f9, { emissive: 0x0ea5e9, emissiveIntensity: 0.78 }));
        ice.scale.set(0.85, 1.45, 0.85);
        ice.position.set(0.96 * scale, surfaceY + 0.22, -0.52 * scale);
        group.add(pool, waterfall, ice);
      } else {
        const curtain = new THREE.Mesh(
          new THREE.PlaneGeometry(1.5 * scale, 0.75),
          new THREE.MeshBasicMaterial({ color: idx % 2 === 0 ? 0x34d399 : 0xe879f9, transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false })
        );
        curtain.position.set(0, surfaceY + 0.95, -0.95 * scale);
        curtain.userData.excludeFromRoofBox = true;
        curtain.userData.nonInteractive = true;
        group.add(curtain);
        if (idx === 29) {
          const saturn = new THREE.Group();
          const ball = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), pbrMat(0xfde047, { emissive: 0xc084fc, emissiveIntensity: 0.45 }));
          const ring = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.04, 8, 20), pbrMat(0xa5f3fc, { emissive: 0x38bdf8, emissiveIntensity: 0.6 }));
          ring.rotation.x = Math.PI * 0.42;
          saturn.add(ball, ring);
          saturn.position.set(1.0 * scale, surfaceY + 1.15, -0.75 * scale);
          animatedProps.push({ type: 'bob', mesh: saturn, baseY: surfaceY + 1.15 });
          group.add(saturn);
        }
      }

      if (!isl.isSpecial && district) {
        const emblemTex = getDistrictFloorEmblemTex(district);
        if (emblemTex) {
          const emGeo = new THREE.CircleGeometry(0.92 * scale, 24);
          const emMat = new THREE.MeshBasicMaterial({
            map: emblemTex,
            transparent: true,
            opacity: 0.96,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -1
          });
          const emMesh = new THREE.Mesh(emGeo, emMat);
          emMesh.rotation.x = -Math.PI / 2;
          emMesh.position.set(0, surfaceY + 0.01, 0.14);
          emMesh.userData.nonInteractive = true;
          group.add(emMesh);
        }
      }

      let lm;
      const lmScale = isl.isSpecial ? 0.92 * scale : 0.92 * scale;
      if (isl.isSpecial) {
        lm = buildAstralSpecialLandmark(isl, district);
        lm.position.set(0, surfaceY, -0.62 * scale);
        lm.scale.setScalar(lmScale);
        group.add(lm);
      } else {
        const houseBuild = buildAstralHouseStages(isl, district);
        lm = houseBuild.root;
        lm.position.set(0, surfaceY, -0.62 * scale);
        lm.scale.setScalar(lmScale);
        group.add(lm);
        propertyLandmarks.set(isl.id, {
          mesh: lm,
          stages: houseBuild.stages,
          baseY: surfaceY,
          targetScale: lmScale,
          level: 0,
          built: false
        });
      }

      tagIslandGroup(group, isl.id);
      worldGroup.add(group);
      islandGroups.set(isl.id, group);

      const box = new THREE.Box3();
      group.traverse((child) => {
        if (child.isMesh && !child.userData.excludeFromRoofBox && !child.userData.nonInteractive) {
          box.expandByObject(child);
        }
      });
      islandHeights.set(isl.id, box.max.y);

      const lmBox = new THREE.Box3();
      lm.traverse((child) => {
        if (child.isMesh && !child.userData.excludeFromRoofBox) {
          lmBox.expandByObject(child);
        }
      });
      landmarkSpots.set(isl.id, {
        roofWorld: new THREE.Vector3(pos.x, Math.max(surfaceY + 0.6, lmBox.max.y), pos.z + lm.position.z),
        plazaY: surfaceY
      });
    });

    // 32 Sequential Curved Biome Stone Arch Bridges
    for (let i = 0; i < mapIslands.length; i++) {
      const a = mapIslands[i];
      const b = mapIslands[(i + 1) % mapIslands.length];
      adjacency.get(a.id).push(b.id);
      adjacency.get(b.id).push(a.id);

      const pa = getIslandWorldPos(a, 0.14);
      const pb = getIslandWorldPos(b, 0.14);
      const dirH = new THREE.Vector3(pb.x - pa.x, 0, pb.z - pa.z).normalize();
      const edgeA = pa.clone().addScaledVector(dirH, 1.34 * (a.islandScale || 1.0));
      const edgeB = pb.clone().addScaledVector(dirH, -1.34 * (b.islandScale || 1.0));
      const mid = edgeA.clone().add(edgeB).multiplyScalar(0.5);
      const bridgeLen = Math.max(0.55, edgeA.distanceTo(edgeB));

      const bridge = new THREE.Group();
      bridge.position.copy(mid);
      bridge.lookAt(edgeB);

      const segs = 5;
      const segLen = bridgeLen / segs;
      for (let s = 0; s < segs; s++) {
        const u = (s + 0.5) / segs;
        const archY = Math.sin(u * Math.PI) * 0.16;
        const zPos = -bridgeLen / 2 + u * bridgeLen;
        const plank = new THREE.Mesh(
          new RoundedBoxGeometry(0.76, 0.12, segLen + 0.04, 2, 0.025),
          astralBridgeStone
        );
        plank.position.set(0, archY, zPos);
        plank.castShadow = true;
        plank.receiveShadow = true;
        bridge.add(plank);

        [-0.35, 0.35].forEach((rx) => {
          const wall = new THREE.Mesh(
            new RoundedBoxGeometry(0.08, 0.16, segLen + 0.02, 1, 0.015),
            stoneMat(0x94a3b8)
          );
          wall.position.set(rx, archY + 0.1, zPos);
          bridge.add(wall);
        });
      }
      worldGroup.add(bridge);
    }

    // Subtle floating Astral Resonance Crystals in center sky
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2;
      const rad = 6.5 + (i % 3) * 3.8;
      const crystal = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.24 + (i % 2) * 0.1, 0),
        pbrMat(i % 2 === 0 ? 0xc084fc : 0x38bdf8, { emissive: i % 2 === 0 ? 0xa855f7 : 0x0ea5e9, emissiveIntensity: 0.85 })
      );
      crystal.position.set(Math.cos(ang) * rad, 2.0 + (i % 4) * 0.75, Math.sin(ang) * rad);
      worldGroup.add(crystal);
      animatedProps.push({ type: 'spin_bob', mesh: crystal, baseY: crystal.position.y });
    }
  }

  // =========================================================
  // 7. Interactive FX, Bounce, Owner Flags & Animation Loop
  // =========================================================
  const activeParticles = [];
  const activeRings = [];
  const removingFlags = [];
  const plantingFlags = [];
  const coinAnimations = [];

  const coinGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.075, 16);
  coinGeo.rotateX(Math.PI / 2);

  function createGoldCoinMesh() {
    const mat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.62,
      metalness: 0.68,
      roughness: 0.2,
      transparent: true,
      opacity: 1
    });
    const m = new THREE.Mesh(coinGeo, mat);
    m.castShadow = true;
    m.renderOrder = 6;
    return m;
  }

  function spawnBurst(worldPos, colors = [0xffe600, 0xff2e4c, 0x00d4ff], count = 18) {
    for (let i = 0; i < count; i++) {
      const col = colors[i % colors.length];
      const mesh = new THREE.Mesh(
        i % 2 === 0 ? new THREE.OctahedronGeometry(0.13, 0) : new RoundedBoxGeometry(0.15, 0.15, 0.15, 2, 0.03),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.3, emissive: col, emissiveIntensity: 0.25 })
      );
      mesh.position.copy(worldPos);
      const angle = Math.random() * Math.PI * 2;
      const spd = 1.6 + Math.random() * 2.8;
      worldGroup.add(mesh);
      activeParticles.push({
        mesh,
        vel: new THREE.Vector3(Math.cos(angle) * spd, 2.8 + Math.random() * 3.2, Math.sin(angle) * spd),
        life: 0.9 + Math.random() * 0.4,
        maxLife: 1.3
      });
    }
  }

  function spawnShockwave(worldPos, colorHex = 0xffe600) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.25, 0.45, 24),
      new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(worldPos.x, worldPos.y + 0.04, worldPos.z);
    worldGroup.add(ring);
    activeRings.push({ mesh: ring, life: 0.55, maxLife: 0.55 });
  }

  function bounceIsland(islandId) {
    bounceTimers.set(islandId, 1.0);
  }

  function getFlagWorldPos(islandId) {
    const isl = islandById.get(islandId);
    const flagGrp = ownerFlags.get(islandId);
    if (flagGrp) {
      flagGrp.updateWorldMatrix(true, false);
      const pos = new THREE.Vector3();
      flagGrp.getWorldPosition(pos);
      return pos;
    }
    if (!isl) return new THREE.Vector3();
    const scale = isl.islandScale || 1.0;
    return getIslandWorldPos(isl, 0.18).add(
      new THREE.Vector3(-1.18 * scale, 0, 0.88 * scale)
    );
  }

  function animateRemoveIslandOwner(islandId, onComplete) {
    const grp = islandGroups.get(islandId);
    const isl = islandById.get(islandId);
    const flagGrp = ownerFlags.get(islandId);
    if (!grp || !isl || !flagGrp) {
      if (onComplete) onComplete();
      return;
    }

    ownerFlags.delete(islandId);
    const haloEntry = ownerHalos.get(islandId);
    if (haloEntry) {
      grp.remove(haloEntry.group);
      haloEntry.disposables.forEach((d) => d.dispose());
      ownerHalos.delete(islandId);
    }

    const ringGeo = new THREE.TorusGeometry(0.45, 0.045, 10, 28);
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0xa855f7,
      emissive: 0xfacc15,
      emissiveIntensity: 0.85,
      roughness: 0.25,
      transparent: true,
      opacity: 0.95
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(flagGrp.position.x, flagGrp.position.y + 0.15, flagGrp.position.z);
    ring.scale.setScalar(0.7);
    grp.add(ring);

    const worldPos = getFlagWorldPos(islandId);
    bounceIsland(islandId);
    spawnShockwave(worldPos, 0xa855f7);

    removingFlags.push({
      grp,
      islandId,
      flagGrp,
      ring,
      startY: flagGrp.position.y,
      elapsed: 0,
      duration: 1.45,
      lastBurst: 0,
      onComplete
    });
  }

  function animatePlantIslandOwner(islandId, colorHex, onComplete, ownerMeta = null) {
    setIslandOwner(islandId, colorHex, ownerMeta);
    const flagGrp = ownerFlags.get(islandId);
    const haloEntry = ownerHalos.get(islandId);
    if (haloEntry) {
      haloEntry.group.scale.setScalar(0.45);
    }
    if (!flagGrp) {
      if (onComplete) onComplete();
      return;
    }

    const targetY = flagGrp.position.y;
    flagGrp.position.y = targetY + 2.9;
    flagGrp.scale.setScalar(0.35);

    plantingFlags.push({
      islandId,
      flagGrp,
      haloEntry,
      targetY,
      startY: targetY + 2.9,
      elapsed: 0,
      duration: 1.05,
      impactFired: false,
      onComplete
    });
  }

  function spawnCoinShower(targetPos, { count = 40, duration = 1.85, onComplete } = {}) {
    const base = targetPos.clone();
    const coins = [];
    for (let i = 0; i < count; i++) {
      const mesh = createGoldCoinMesh();
      const angle = Math.random() * Math.PI * 2;
      const rad = Math.random() * 0.95;
      const sx = base.x + Math.cos(angle) * rad;
      const sz = base.z + Math.sin(angle) * rad;
      const sy = base.y + 3.4 + Math.random() * 2.0;
      mesh.position.set(sx, sy, sz);
      mesh.visible = false;
      worldGroup.add(mesh);
      coins.push({
        mesh,
        delay: (i / count) * 0.72,
        vx: (Math.random() - 0.5) * 1.4,
        vy: -1.8 - Math.random() * 2.2,
        vz: (Math.random() - 0.5) * 1.4,
        floorY: base.y + 0.24,
        spinX: 6 + Math.random() * 6,
        spinY: 8 + Math.random() * 8
      });
    }
    coinAnimations.push({
      type: 'shower',
      base,
      coins,
      elapsed: 0,
      duration,
      onComplete
    });
  }

  function spawnCoinTransfer(fromPos, toPos, { count = 24, duration = 1.55, onProgress, onComplete } = {}) {
    const start = fromPos.clone().add(new THREE.Vector3(0, 1.0, 0));
    const end = toPos.clone().add(new THREE.Vector3(0, 1.0, 0));
    const coins = [];
    for (let i = 0; i < count; i++) {
      const mesh = createGoldCoinMesh();
      mesh.position.copy(start);
      mesh.visible = false;
      worldGroup.add(mesh);
      coins.push({
        mesh,
        delay: (i / count) * 0.34,
        flightDur: Math.max(0.75, duration - 0.35),
        arcHeight: 2.8 + Math.random() * 1.1,
        lateralX: (Math.random() - 0.5) * 1.05,
        lateralZ: (Math.random() - 0.5) * 1.05,
        spinX: 8 + Math.random() * 6,
        spinY: 10 + Math.random() * 8
      });
    }
    spawnBurst(start, [0xfacc15, 0xf59e0b, 0xffffff], 14);
    coinAnimations.push({
      type: 'transfer',
      start,
      end,
      coins,
      elapsed: 0,
      duration,
      onProgress,
      onComplete
    });
  }

  function setIslandOwner(islandId, colorHex, ownerMeta = null) {
    const grp = islandGroups.get(islandId);
    const isl = islandById.get(islandId);
    if (!grp || !isl) return;

    const existing = ownerFlags.get(islandId);
    if (existing) {
      grp.remove(existing);
      ownerFlags.delete(islandId);
    }
    const existingHalo = ownerHalos.get(islandId);
    if (existingHalo) {
      grp.remove(existingHalo.group);
      existingHalo.disposables.forEach((d) => d.dispose());
      ownerHalos.delete(islandId);
    }
    if (!colorHex) return;

    const isMine = ownerMeta ? ownerMeta.isMine !== false : true;
    const scale = isl.islandScale || 1.0;
    const surfaceY = getTileSurfaceY(isl);

    // 1. Low-clutter territory perimeter halo matching island top silhouette
    const haloGrp = new THREE.Group();
    haloGrp.position.set(0, surfaceY + 0.015, 0);
    const disposables = [];

    const outerGeo = isAstral
      ? new THREE.RingGeometry(1.88 * scale, 2.08 * scale, 4)
      : new THREE.RingGeometry(HEX_R * 0.89 * scale, HEX_R * 1.01 * scale, 6);
    const outerMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: isMine ? 0.68 : 0.78,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const outerRing = new THREE.Mesh(outerGeo, outerMat);
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.rotation.z = isAstral ? 0 : Math.PI / 6;
    outerRing.userData.nonInteractive = true;
    haloGrp.add(outerRing);
    disposables.push(outerGeo, outerMat);

    // Opponent territories add a thin dark double-rim silhouette for quick visual contrast
    let innerMat = null;
    if (!isMine) {
      const innerGeo = isAstral
        ? new THREE.RingGeometry(1.74 * scale, 1.84 * scale, 4)
        : new THREE.RingGeometry(HEX_R * 0.82 * scale, HEX_R * 0.865 * scale, 6);
      innerMat = new THREE.MeshBasicMaterial({
        color: 0x0f172a,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const innerRing = new THREE.Mesh(innerGeo, innerMat);
      innerRing.rotation.x = -Math.PI / 2;
      innerRing.rotation.z = isAstral ? 0 : Math.PI / 6;
      innerRing.position.y = 0.002;
      innerRing.userData.nonInteractive = true;
      haloGrp.add(innerRing);
      disposables.push(innerGeo, innerMat);
    }

    haloGrp.userData.nonInteractive = true;
    grp.add(haloGrp);
    ownerHalos.set(islandId, {
      group: haloGrp,
      mat: outerMat,
      innerMat,
      isMine,
      phase: (isl.num || 1) * 0.55,
      disposables
    });

    // 2. Stylized crisp owner pennant flag (seated cleanly on back corner away from front players)
    const flagGrp = new THREE.Group();
    flagGrp.position.set(isAstral ? -0.98 * scale : -1.18 * scale, surfaceY, isAstral ? -0.15 * scale : 0.88 * scale);
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.19, 0.11, 10), stoneMat(0xe2e8f0));
    plinth.position.y = 0.055;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 1.42, 8), goldMat());
    pole.position.y = 0.74;
    pole.castShadow = true;
    const finial = new THREE.Mesh(
      new THREE.SphereGeometry(0.088, 10, 10),
      pbrMat(colorHex, { roughness: 0.25, emissive: colorHex, emissiveIntensity: 0.42 })
    );
    finial.position.y = 1.48;
    const banner = new THREE.Mesh(
      new RoundedBoxGeometry(0.72, 0.4, 0.06, 2, 0.02),
      pbrMat(colorHex, { roughness: 0.4, emissive: colorHex, emissiveIntensity: 0.22 })
    );
    banner.position.set(0.36, 1.2, 0);
    banner.castShadow = true;
    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.07, 0.07),
      pbrMat(isMine ? 0xffffff : 0x111111, { roughness: 0.35 })
    );
    trim.position.set(0.36, 1.05, 0);
    flagGrp.add(plinth, pole, finial, banner, trim);
    grp.add(flagGrp);
    ownerFlags.set(islandId, flagGrp);
  }

  function setIslandStatusEffect(islandId, effectType = null) {
    const grp = islandGroups.get(islandId);
    const isl = islandById.get(islandId);
    if (!grp || !isl) return;

    const existing = islandStatusEffects.get(islandId);
    if (existing) {
      grp.remove(existing.group);
      existing.disposables.forEach((d) => d.dispose());
      islandStatusEffects.delete(islandId);
    }
    if (!effectType) return;

    const scale = isl.islandScale || 1.0;
    const fxGrp = new THREE.Group();
    fxGrp.position.set(0, getTileSurfaceY(isl) + 0.035, 0);
    const disposables = [];

    const ringColor =
      effectType === 'starlight'
        ? 0xc084fc
        : effectType === 'storm'
          ? 0x0ea5e9
          : 0xfacc15;
    const innerColor =
      effectType === 'starlight'
        ? 0xfacc15
        : effectType === 'storm'
          ? 0x1e3a8a
          : 0xffffff;

    const outerGeo = isAstral
      ? new THREE.RingGeometry(1.52 * scale, 1.76 * scale, 4)
      : new THREE.RingGeometry(HEX_R * 0.72 * scale, HEX_R * 0.84 * scale, 6);
    const outerMat = new THREE.MeshBasicMaterial({
      color: ringColor,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const outerMesh = new THREE.Mesh(outerGeo, outerMat);
    outerMesh.rotation.x = -Math.PI / 2;
    outerMesh.rotation.z = isAstral ? 0 : Math.PI / 6;
    outerMesh.userData.nonInteractive = true;
    fxGrp.add(outerMesh);
    disposables.push(outerGeo, outerMat);

    let spinMesh = null;
    if (effectType === 'starlight' || effectType === 'storm') {
      const innerGeo = new THREE.TorusGeometry(HEX_R * 0.52 * scale, 0.042, 8, isAstral ? 4 : 6);
      const innerMat = new THREE.MeshBasicMaterial({
        color: innerColor,
        transparent: true,
        opacity: 0.8,
        depthWrite: false
      });
      spinMesh = new THREE.Mesh(innerGeo, innerMat);
      spinMesh.rotation.x = Math.PI / 2;
      spinMesh.position.y = 0.08;
      spinMesh.userData.nonInteractive = true;
      fxGrp.add(spinMesh);
      disposables.push(innerGeo, innerMat);
    }

    fxGrp.userData.nonInteractive = true;
    grp.add(fxGrp);
    islandStatusEffects.set(islandId, {
      group: fxGrp,
      mat: outerMat,
      spinMesh,
      effectType,
      phase: Number(isl.num || 1) * 0.7,
      disposables
    });
  }

  function setDistrictResonance(districtId, active, glowHex = null) {
    const existing = districtResonanceGroups.get(districtId);
    if (existing) {
      worldGroup.remove(existing.group);
      existing.disposables.forEach((d) => d.dispose());
      districtResonanceGroups.delete(districtId);
    }
    if (!active) return;
    const district = districtById.get(districtId);
    if (!district || !district.islandIds || district.islandIds.length === 0) return;

    const grp = new THREE.Group();
    const disposables = [];
    const col = glowHex || district.glowHex || 0xfacc15;
    const ringMat = new THREE.MeshBasicMaterial({
      color: col,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const beamMat = new THREE.LineBasicMaterial({
      color: district.beamHex || col,
      transparent: true,
      opacity: 0.88
    });
    disposables.push(ringMat, beamMat);

    const ringMeshes = [];
    const pts = [];
    district.islandIds.forEach((islId) => {
      const isl = islandById.get(islId);
      if (!isl) return;
      const wp = getIslandWorldPos(isl, 0);
      wp.y = getTileSurfaceY(isl) + 0.025;
      pts.push(wp);
      const scale = isl.islandScale || 1.0;
      const rg = isAstral
        ? new THREE.RingGeometry(1.86 * scale, 2.12 * scale, 4)
        : new THREE.RingGeometry(HEX_R * 0.94 * scale, HEX_R * 1.12 * scale, 6);
      const rm = new THREE.Mesh(rg, ringMat);
      rm.position.copy(wp);
      rm.rotation.x = -Math.PI / 2;
      rm.rotation.z = isAstral ? 0 : Math.PI / 6;
      rm.userData.nonInteractive = true;
      grp.add(rm);
      disposables.push(rg);
      ringMeshes.push(rm);
    });

    if (pts.length >= 2) {
      const linePts = [];
      for (let i = 0; i < pts.length - 1; i++) {
        linePts.push(pts[i].x, pts[i].y + 0.14, pts[i].z, pts[i + 1].x, pts[i + 1].y + 0.14, pts[i + 1].z);
      }
      const lineGeo = new THREE.BufferGeometry();
      lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePts, 3));
      const lineSegs = new THREE.LineSegments(lineGeo, beamMat);
      grp.add(lineSegs);
      disposables.push(lineGeo);
    }

    worldGroup.add(grp);
    districtResonanceGroups.set(districtId, { group: grp, ringMat, beamMat, ringMeshes, disposables });
  }

  function createPawRoadblockGroup(colorHex = 0xf472b6, { isPreview = false } = {}) {
    const g = new THREE.Group();
    const disposables = [];
    const padGeo = new THREE.CylinderGeometry(isPreview ? 0.56 : 0.46, isPreview ? 0.62 : 0.52, 0.16, 18);
    const padMat = new THREE.MeshStandardMaterial({
      color: isPreview ? 0xfef08a : 0xfce7f3,
      emissive: colorHex,
      emissiveIntensity: isPreview ? 0.82 : 0.55,
      roughness: 0.26,
      transparent: isPreview,
      opacity: isPreview ? 0.92 : 1.0
    });
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.position.y = 0.08;

    const beanMat = new THREE.MeshStandardMaterial({
      color: 0xf472b6,
      emissive: 0xec4899,
      emissiveIntensity: isPreview ? 0.95 : 0.74,
      roughness: 0.22
    });
    const palmGeo = new THREE.SphereGeometry(0.28, 12, 10);
    const palm = new THREE.Mesh(palmGeo, beanMat);
    palm.scale.set(1.18, 0.62, 0.96);
    palm.position.set(0, 0.28, 0.06);
    g.add(pad, palm);
    disposables.push(padGeo, padMat, palmGeo, beanMat);

    // 4 cat toe beans in crescent arc
    const toeCoords = [
      [-0.25, -0.14],
      [-0.09, -0.26],
      [0.09, -0.26],
      [0.25, -0.14]
    ];
    toeCoords.forEach(([tx, tz]) => {
      const toeGeo = new THREE.SphereGeometry(0.105, 8, 8);
      const toe = new THREE.Mesh(toeGeo, beanMat);
      toe.scale.set(1.0, 0.72, 1.12);
      toe.position.set(tx, 0.32, tz);
      g.add(toe);
      disposables.push(toeGeo);
    });
    return { group: g, disposables };
  }

  function setTileRoadblock(islandId, active, colorHex = 0xf472b6) {
    const prev = tileRoadblockMeshes.get(islandId);
    if (prev) {
      worldGroup.remove(prev.group);
      prev.disposables.forEach((d) => d.dispose());
      tileRoadblockMeshes.delete(islandId);
    }
    if (!active) return;
    const isl = islandById.get(islandId);
    if (!isl) return;

    const pos = getIslandWorldPos(isl, 0);
    pos.y = getTileSurfaceY(isl) + 0.02;
    const { group: g, disposables } = createPawRoadblockGroup(colorHex, { isPreview: false });
    g.position.set(pos.x, pos.y, pos.z + 0.42);
    worldGroup.add(g);
    tileRoadblockMeshes.set(islandId, { group: g, baseY: pos.y, disposables });
  }

  function setPreviewRoadblock(islandId = null, colorHex = 0xf472b6) {
    if (previewRoadblockEntry) {
      worldGroup.remove(previewRoadblockEntry.group);
      previewRoadblockEntry.disposables.forEach((d) => d.dispose());
      previewRoadblockEntry = null;
    }
    if (!islandId) return;
    const isl = islandById.get(islandId);
    if (!isl) return;
    const pos = getIslandWorldPos(isl, 0);
    pos.y = getTileSurfaceY(isl) + 0.16;
    const { group: g, disposables } = createPawRoadblockGroup(colorHex, { isPreview: true });
    g.position.set(pos.x, pos.y, pos.z + 0.24);
    g.userData.nonInteractive = true;
    worldGroup.add(g);
    previewRoadblockEntry = { group: g, baseY: pos.y, disposables };
  }

  function setPropertyHouseLevel(islandId, level = 0) {
    const entry = propertyLandmarks.get(islandId);
    if (!entry) return;
    const lv = Math.max(0, Math.min(3, Math.round(Number(level) || 0)));
    entry.level = lv;
    entry.built = lv > 0;
    entry.mesh.visible = lv > 0;
    entry.mesh.position.y = entry.baseY;
    entry.mesh.scale.setScalar(entry.targetScale);
    if (Array.isArray(entry.stages)) {
      entry.stages.forEach((st, idx) => {
        st.visible = idx < lv;
        st.position.y = 0;
        st.scale.setScalar(1);
      });
    }
  }

  function animateBuildPropertyHouse(islandId, level = 1, onComplete = null) {
    const entry = propertyLandmarks.get(islandId);
    if (!entry) {
      if (onComplete) onComplete();
      return;
    }
    const targetLv = Math.max(1, Math.min(3, Math.round(Number(level) || 1)));
    const isl = islandById.get(islandId);
    entry.level = targetLv;
    entry.built = true;
    entry.mesh.visible = true;
    entry.mesh.position.y = entry.baseY;
    entry.mesh.scale.setScalar(entry.targetScale);

    let stageMesh = null;
    if (Array.isArray(entry.stages) && entry.stages[targetLv - 1]) {
      entry.stages.forEach((st, idx) => {
        st.visible = idx < targetLv;
        st.position.y = 0;
        st.scale.setScalar(1);
      });
      stageMesh = entry.stages[targetLv - 1];
      stageMesh.position.y = -1.5;
      stageMesh.scale.setScalar(0.18);
    } else {
      entry.mesh.position.y = entry.baseY - 1.5;
      entry.mesh.scale.setScalar(entry.targetScale * 0.18);
    }
    if (isl) {
      const bPos = getIslandWorldPos(isl, 0);
      bPos.y = getTileSurfaceY(isl) + 0.35;
      spawnBurst(bPos, [0xfde047, 0x38bdf8, 0xffffff], 28);
    }
    activeLandmarkBuilds.push({
      entry,
      stageMesh,
      isl,
      t: 0,
      duration: 1.05,
      onComplete
    });
  }

  function setPropertyLandmarkBuilt(islandId, built = true) {
    setPropertyHouseLevel(islandId, built ? 1 : 0);
  }

  function animateBuildPropertyLandmark(islandId, onComplete = null) {
    animateBuildPropertyHouse(islandId, 1, onComplete);
  }

  function setHighlightTiles(islandIds = [], highlightColor = 0xf472b6) {
    for (const entry of highlightBeacons.values()) {
      worldGroup.remove(entry.mesh);
      entry.geo.dispose();
      entry.mat.dispose();
    }
    highlightBeacons.clear();
    (islandIds || []).forEach((id) => {
      const isl = islandById.get(id);
      if (!isl) return;
      const wp = getIslandWorldPos(isl, 0);
      wp.y = getTileSurfaceY(isl) + 0.03;
      const scale = isl.islandScale || 1.0;
      const geo = isAstral
        ? new THREE.RingGeometry(1.56 * scale, 1.92 * scale, 4)
        : new THREE.RingGeometry(HEX_R * 0.65 * scale, HEX_R * 0.92 * scale, 18);
      const mat = new THREE.MeshBasicMaterial({
        color: highlightColor,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const m = new THREE.Mesh(geo, mat);
      m.position.copy(wp);
      m.rotation.x = -Math.PI / 2;
      m.userData.nonInteractive = true;
      worldGroup.add(m);
      highlightBeacons.set(id, { mesh: m, geo, mat });
    });
  }

  function dispose() {
    scene.remove(worldGroup);
  }

  function resolveIslandId(obj) {
    let curr = obj;
    while (curr) {
      if (curr.userData && curr.userData.islandId) {
        return curr.userData.islandId;
      }
      curr = curr.parent;
    }
    return null;
  }

  function update(dt, elapsed) {
    // 3D particles
    for (let i = activeParticles.length - 1; i >= 0; i--) {
      const pt = activeParticles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        worldGroup.remove(pt.mesh);
        pt.mesh.geometry.dispose();
        pt.mesh.material.dispose();
        activeParticles.splice(i, 1);
        continue;
      }
      pt.vel.y -= 9.8 * dt;
      pt.mesh.position.addScaledVector(pt.vel, dt);
      pt.mesh.rotation.x += dt * 7;
      pt.mesh.rotation.y += dt * 6;
      pt.mesh.scale.setScalar(Math.max(0.01, pt.life / pt.maxLife));
    }

    // Shockwave rings
    for (let i = activeRings.length - 1; i >= 0; i--) {
      const r = activeRings[i];
      r.life -= dt;
      if (r.life <= 0) {
        worldGroup.remove(r.mesh);
        r.mesh.geometry.dispose();
        r.mesh.material.dispose();
        activeRings.splice(i, 1);
        continue;
      }
      const p = 1 - r.life / r.maxLife;
      r.mesh.scale.setScalar(1 + p * 3.8);
      r.mesh.material.opacity = (1 - p) * 0.9;
    }

    // Animated flag vanishing sequence
    for (let i = removingFlags.length - 1; i >= 0; i--) {
      const item = removingFlags[i];
      item.elapsed += dt;
      const p = Math.min(1, item.elapsed / item.duration);
      const { flagGrp, ring } = item;

      if (p < 0.3) {
        flagGrp.rotation.z = Math.sin(p * 85) * 0.22;
        ring.rotation.z += dt * 7;
        ring.scale.setScalar(0.7 + p * 2.2);
      } else {
        const k = (p - 0.3) / 0.7;
        flagGrp.rotation.z = 0;
        flagGrp.rotation.y += dt * 18;
        flagGrp.scale.set(1 - k * 0.88, Math.max(0.02, 1 - k * 0.96), 1 - k * 0.88);
        flagGrp.position.y = item.startY - k * 0.42;

        ring.position.y = item.startY + 0.15 + k * 0.9;
        ring.rotation.z += dt * 11;
        ring.material.opacity = Math.max(0, 1 - k * 0.85);

        if (item.elapsed - item.lastBurst >= 0.18) {
          item.lastBurst = item.elapsed;
          const burstPos = getFlagWorldPos(item.islandId).add(new THREE.Vector3(0, 0.45, 0));
          spawnBurst(burstPos, [0xa855f7, 0xfacc15, 0x38bdf8, 0xffffff], 8);
        }
      }

      if (p >= 1) {
        const finalPos = getFlagWorldPos(item.islandId).add(new THREE.Vector3(0, 0.3, 0));
        spawnBurst(finalPos, [0xa855f7, 0xfacc15, 0xffffff], 32);
        spawnShockwave(finalPos, 0xfacc15);
        item.grp.remove(ring);
        ring.geometry.dispose();
        ring.material.dispose();
        item.grp.remove(flagGrp);
        removingFlags.splice(i, 1);
        if (item.onComplete) item.onComplete();
      }
    }

    // Animated flag planting sequence (Rocky skill)
    for (let i = plantingFlags.length - 1; i >= 0; i--) {
      const item = plantingFlags[i];
      item.elapsed += dt;
      const p = Math.min(1, item.elapsed / item.duration);
      const { flagGrp, targetY, startY } = item;

      if (p < 0.62) {
        const k = p / 0.62;
        const drop = k * k;
        flagGrp.position.y = startY + (targetY - startY) * drop;
        flagGrp.rotation.y = (1 - drop) * Math.PI * 3;
        flagGrp.scale.setScalar(0.35 + drop * 0.75);
      } else {
        if (!item.impactFired) {
          item.impactFired = true;
          const flagWorld = getFlagWorldPos(item.islandId);
          bounceIsland(item.islandId);
          spawnBurst(flagWorld.clone().add(new THREE.Vector3(0, 0.55, 0)), [0x0ea5e9, 0xfacc15, 0xffffff], 30);
          spawnShockwave(flagWorld, 0x0ea5e9);
        }
        const k = (p - 0.62) / 0.38;
        const settle = Math.sin(k * Math.PI) * 0.14 * (1 - k);
        flagGrp.position.y = targetY + settle;
        flagGrp.rotation.y = 0;
        flagGrp.scale.setScalar(1.0 + Math.sin(k * Math.PI) * 0.08 * (1 - k));
        if (item.haloEntry) {
          item.haloEntry.group.scale.setScalar(0.55 + 0.45 * k);
        }
      }

      if (p >= 1) {
        flagGrp.position.y = targetY;
        flagGrp.rotation.y = 0;
        flagGrp.scale.set(1, 1, 1);
        if (item.haloEntry) item.haloEntry.group.scale.setScalar(1);
        plantingFlags.splice(i, 1);
        if (item.onComplete) item.onComplete();
      }
    }

    // 3D Gold Coin Animations (Shower + Camera-Tracked Transfer)
    for (let i = coinAnimations.length - 1; i >= 0; i--) {
      const anim = coinAnimations[i];
      anim.elapsed += dt;
      const progress = Math.min(1, anim.elapsed / anim.duration);

      if (anim.type === 'shower') {
        anim.coins.forEach((c) => {
          if (anim.elapsed < c.delay) return;
          c.mesh.visible = true;
          c.vy -= 14.5 * dt;
          c.mesh.position.x += c.vx * dt;
          c.mesh.position.y += c.vy * dt;
          c.mesh.position.z += c.vz * dt;
          if (c.mesh.position.y < c.floorY) {
            c.mesh.position.y = c.floorY;
            c.vy = Math.abs(c.vy) * 0.42;
            c.vx *= 0.65;
            c.vz *= 0.65;
          }
          c.mesh.rotation.x += c.spinX * dt;
          c.mesh.rotation.y += c.spinY * dt;
          if (progress > 0.78) {
            const fade = Math.max(0, 1 - (progress - 0.78) / 0.22);
            c.mesh.material.opacity = fade;
            c.mesh.scale.setScalar(Math.max(0.05, fade));
          }
        });
        if (anim.elapsed >= anim.duration) {
          anim.coins.forEach((c) => {
            worldGroup.remove(c.mesh);
            c.mesh.material.dispose();
          });
          coinAnimations.splice(i, 1);
          if (anim.onComplete) anim.onComplete();
        }
      } else if (anim.type === 'transfer') {
        const centroid = new THREE.Vector3();
        let visCount = 0;
        anim.coins.forEach((c) => {
          const localElapsed = anim.elapsed - c.delay;
          if (localElapsed < 0) return;
          const u = Math.min(1, localElapsed / c.flightDur);
          c.mesh.visible = u < 1;
          const arc = Math.sin(u * Math.PI);
          const pos = anim.start.clone().lerp(anim.end, u);
          pos.x += c.lateralX * arc;
          pos.z += c.lateralZ * arc;
          pos.y += arc * c.arcHeight;
          c.mesh.position.copy(pos);
          c.mesh.rotation.x += c.spinX * dt;
          c.mesh.rotation.y += c.spinY * dt;
          if (u < 1) {
            centroid.add(pos);
            visCount++;
          }
        });
        if (anim.onProgress) {
          if (visCount > 0) centroid.divideScalar(visCount);
          else centroid.copy(anim.start).lerp(anim.end, progress);
          anim.onProgress(centroid, progress);
        }
        if (anim.elapsed >= anim.duration) {
          spawnBurst(anim.end, [0xfacc15, 0xf59e0b, 0xffffff], 24);
          spawnShockwave(anim.end, 0xfacc15);
          anim.coins.forEach((c) => {
            worldGroup.remove(c.mesh);
            c.mesh.material.dispose();
          });
          coinAnimations.splice(i, 1);
          if (anim.onComplete) anim.onComplete();
        }
      }
    }

    // Island click bounce
    for (const [id, t] of bounceTimers.entries()) {
      const grp = islandGroups.get(id);
      if (!grp) continue;
      const nextT = Math.max(0, t - dt * 2.6);
      if (nextT <= 0) {
        grp.scale.set(1, 1, 1);
        bounceTimers.delete(id);
      } else {
        bounceTimers.set(id, nextT);
        const s = Math.sin(nextT * Math.PI * 3) * nextT * 0.22;
        grp.scale.set(1 - s * 0.5, 1 + s, 1 - s * 0.5);
      }
    }

    // Shoreline foam pulse
    for (const s of shorelineRings) {
      const p1 = 0.5 + 0.5 * Math.sin(elapsed * 2.1 + s.phase);
      const p2 = 0.5 + 0.5 * Math.sin(elapsed * 2.1 + s.phase - 1.2);
      s.r1.scale.setScalar(1 + p1 * 0.035);
      s.m1.opacity = 0.3 + p1 * 0.25;
      s.r2.scale.setScalar(1 + p2 * 0.045);
      s.m2.opacity = 0.14 + p2 * 0.16;
    }

    // Animated landmarks
    for (const p of animatedProps) {
      if (p.type === 'ferris') {
        p.mesh.rotation.z += dt * 0.85;
        for (const pod of p.pods) {
          pod.rotation.z = -p.mesh.rotation.z;
        }
      } else if (p.type === 'spin_z') {
        p.mesh.rotation.z += dt * p.speed;
      } else if (p.type === 'spin_y') {
        p.mesh.rotation.y += dt * p.speed;
      } else if (p.type === 'spin_bob') {
        p.mesh.rotation.y += dt * 1.9;
        p.mesh.position.y = p.baseY + Math.sin(elapsed * 3.2) * 0.14;
      } else if (p.type === 'bob') {
        p.mesh.position.y = p.baseY + Math.sin(elapsed * 4.0) * 0.15;
      } else if (p.type === 'sway') {
        p.mesh.rotation.z = Math.sin(elapsed * 2.0) * 0.06;
      } else if (p.type === 'lighthouse_beam') {
        p.mesh.rotation.y += dt * 1.3;
        p.beamMat.opacity = matBeamProxy.emissiveIntensity * 0.28;
      } else if (p.type === 'smoke') {
        const t = (elapsed * 0.52 + p.offset) % 1;
        p.mesh.position.y = p.baseY + t * 1.55;
        p.mesh.scale.setScalar(0.65 + t * 1.25);
        p.mesh.material.opacity = (1 - t) * 0.72;
      } else if (p.type === 'smoke_small') {
        const t = (elapsed * 0.58 + p.offset) % 1;
        p.mesh.position.y = p.baseY + t * 0.85;
        p.mesh.scale.setScalar(0.65 + t * 1.15);
        p.mesh.material.opacity = (1 - t) * 0.65;
      }
    }

    // Gentle owner flag flutter & territory rim pulse
    for (const flagGrp of ownerFlags.values()) {
      const banner = flagGrp.children[3];
      const trim = flagGrp.children[4];
      const flutter = Math.sin(elapsed * 4.5) * 0.14;
      if (banner) banner.rotation.y = flutter;
      if (trim) trim.rotation.y = flutter;
    }
    for (const halo of ownerHalos.values()) {
      const baseOp = halo.isMine ? 0.58 : 0.7;
      halo.mat.opacity = baseOp + Math.sin(elapsed * 3.0 + halo.phase) * 0.12;
    }
    for (const fx of islandStatusEffects.values()) {
      fx.mat.opacity = 0.58 + Math.sin(elapsed * 3.8 + fx.phase) * 0.22;
      if (fx.spinMesh) {
        fx.spinMesh.rotation.z += dt * (fx.effectType === 'storm' ? -1.8 : 1.3);
        fx.spinMesh.position.y = 0.08 + Math.sin(elapsed * 3.2 + fx.phase) * 0.04;
      }
    }

    // Sharks
    for (const s of oceanSharks) {
      s.angle += s.speed * dt;
      const x = Math.cos(s.angle) * s.rx + 1.5;
      const z = Math.sin(s.angle) * s.rz;
      const jump = Math.max(0, Math.sin(elapsed * 3.2 + s.angle)) * 0.22;
      s.mesh.position.set(x, -0.22 + jump, z);
      const vx = -s.rx * Math.sin(s.angle) * s.speed;
      const vz = s.rz * Math.cos(s.angle) * s.speed;
      s.mesh.rotation.y = Math.atan2(vx, vz);
      s.mesh.rotation.x = -Math.cos(elapsed * 3.2 + s.angle) * 0.14;
    }

    for (const dr of districtResonanceGroups.values()) {
      dr.ringMat.opacity = 0.62 + Math.sin(elapsed * 3.4) * 0.24;
      dr.beamMat.opacity = 0.65 + Math.sin(elapsed * 4.2 + 1.0) * 0.25;
    }
    for (const rb of tileRoadblockMeshes.values()) {
      rb.group.position.y = rb.baseY + Math.sin(elapsed * 3.5) * 0.08;
      rb.group.rotation.y = elapsed * 1.4;
    }
    if (previewRoadblockEntry) {
      previewRoadblockEntry.group.position.y = previewRoadblockEntry.baseY + Math.sin(elapsed * 5.2) * 0.16;
      previewRoadblockEntry.group.rotation.y = elapsed * 2.2;
    }
    for (let i = activeLandmarkBuilds.length - 1; i >= 0; i--) {
      const ab = activeLandmarkBuilds[i];
      ab.t = Math.min(1, ab.t + dt / ab.duration);
      const u = ab.t - 1;
      const overshoot = 1 + 2.2 * u * u * u + 1.2 * u * u;
      const easeY = 1 - Math.pow(1 - ab.t, 3);
      if (ab.stageMesh) {
        ab.stageMesh.position.y = -1.5 + 1.5 * easeY;
        ab.stageMesh.scale.setScalar(Math.max(0.18, Math.min(1.12, overshoot)));
      } else {
        ab.entry.mesh.position.y = (ab.entry.baseY - 1.5) + 1.5 * easeY;
        ab.entry.mesh.scale.setScalar(ab.entry.targetScale * Math.max(0.18, Math.min(1.12, overshoot)));
      }
      if (ab.t >= 1) {
        if (ab.stageMesh) {
          ab.stageMesh.position.y = 0;
          ab.stageMesh.scale.setScalar(1);
        } else {
          ab.entry.mesh.position.y = ab.entry.baseY;
          ab.entry.mesh.scale.setScalar(ab.entry.targetScale);
        }
        if (ab.isl) {
          const swPos = getIslandWorldPos(ab.isl, 0);
          swPos.y = getTileSurfaceY(ab.isl) + 0.05;
          spawnShockwave(swPos, 0xfde047);
        }
        activeLandmarkBuilds.splice(i, 1);
        if (ab.onComplete) ab.onComplete();
      }
    }
    for (const hb of highlightBeacons.values()) {
      const pulse = 0.94 + Math.sin(elapsed * 5.2) * 0.08;
      hb.mesh.scale.setScalar(pulse);
      hb.mat.opacity = 0.68 + Math.sin(elapsed * 5.2) * 0.22;
    }

    // Sailboat (classic only)
    if (boat) {
      const ba = elapsed * 0.16;
      const brx = 15.2;
      const brz = 13.0;
      boat.position.set(Math.cos(ba) * brx + 1.5, -0.14 + Math.sin(elapsed * 2.6) * 0.1, Math.sin(ba) * brz);
      boat.rotation.y = Math.atan2(-brx * Math.sin(ba), brz * Math.cos(ba));
      boat.rotation.z = Math.sin(elapsed * 2.2) * 0.1;
    }

    // Seagulls
    for (const b of seagulls) {
      b.angle += b.speed * dt;
      const bx = Math.cos(b.angle) * b.radius + 1.2;
      const bz = Math.sin(b.angle) * b.radius;
      b.mesh.position.set(bx, b.y + Math.sin(elapsed * 1.6 + b.angle) * 0.28, bz);
      b.mesh.rotation.y = -b.angle;
      const flap = Math.sin(elapsed * 9.5 + b.angle * 3) * 0.55;
      b.wingL.rotation.z = flap;
      b.wingR.rotation.z = -flap;
    }
  }

  if (onLoaded) {
    renderer.shadowMap.needsUpdate = true;
    setTimeout(() => onLoaded(islandHeights), 60);
  }

  return {
    islandById,
    islandGroups,
    landmarkSpots,
    adjacency,
    interactiveMeshes,
    resolveIslandId,
    bounceIsland,
    getFlagWorldPos,
    animateRemoveIslandOwner,
    animatePlantIslandOwner,
    spawnCoinShower,
    spawnCoinTransfer,
    setIslandOwner,
    setIslandStatusEffect,
    setDistrictResonance,
    setTileRoadblock,
    setPreviewRoadblock,
    setPropertyHouseLevel,
    animateBuildPropertyHouse,
    setPropertyLandmarkBuilt,
    animateBuildPropertyLandmark,
    getTileSurfaceY,
    setHighlightTiles,
    spawnBurst,
    spawnShockwave,
    dispose,
    update
  };
}
