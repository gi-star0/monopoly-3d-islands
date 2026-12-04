import * as THREE from 'three';
import { ISLANDS } from './data.js';

export const HEX_R = 2.02;
export const HEX_SPACING = 2.34;

export function axialToWorld(q, r, elevation = 0) {
  const x = HEX_SPACING * Math.sqrt(3) * (q + r / 2);
  const z = HEX_SPACING * 1.5 * r;
  return new THREE.Vector3(x, elevation, z);
}

export function hexDistance(a, b) {
  const dq = a.q - b.q;
  const dr = a.r - b.r;
  return (Math.abs(dq) + Math.abs(dq + dr) + Math.abs(dr)) / 2;
}

// 3段式高對比賽璐璐漸層貼圖 (美式漫畫強明暗對比)
export function createToonGradient() {
  const colors = new Uint8Array([70, 170, 255]);
  const tex = new THREE.DataTexture(colors, 3, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}

export const TOON_GRADIENT = createToonGradient();
const INK_MAT = new THREE.MeshBasicMaterial({ color: 0x111111, side: THREE.BackSide });
const INK_LINE_MAT = new THREE.LineBasicMaterial({ color: 0x111111 });

export function addComicEdges(mesh, threshold = 22) {
  const edges = new THREE.EdgesGeometry(mesh.geometry, threshold);
  const line = new THREE.LineSegments(edges, INK_LINE_MAT);
  line.scale.setScalar(1.004);
  mesh.add(line);
  return mesh;
}

export function addInkHull(mesh, scale = 1.06) {
  const outline = new THREE.Mesh(mesh.geometry, INK_MAT);
  outline.scale.setScalar(scale);
  outline.castShadow = false;
  outline.receiveShadow = false;
  mesh.add(outline);
  return mesh;
}

function toonMat(color, extra = {}) {
  return new THREE.MeshToonMaterial({
    color,
    gradientMap: TOON_GRADIENT,
    ...extra
  });
}

export function createWorld(scene, env, renderer, { onLoaded } = {}) {
  const worldGroup = new THREE.Group();
  scene.add(worldGroup);

  const islandById = new Map();
  const islandGroups = new Map();
  const adjacency = new Map();
  const interactiveMeshes = [];
  const animatedProps = [];
  const bounceTimers = new Map();
  const ownerFlags = new Map();

  ISLANDS.forEach((isl) => {
    islandById.set(isl.id, isl);
    adjacency.set(isl.id, []);
  });

  // 共享發光材質
  const matWinWarm = new THREE.MeshStandardMaterial({
    color: 0xffe600,
    emissive: 0xffbe0b,
    emissiveIntensity: 0,
    roughness: 0.2
  });
  const matWinCool = new THREE.MeshStandardMaterial({
    color: 0x00d4ff,
    emissive: 0x00d4ff,
    emissiveIntensity: 0,
    roughness: 0.2
  });
  const matLampGlow = new THREE.MeshStandardMaterial({
    color: 0xffe600,
    emissive: 0xffd369,
    emissiveIntensity: 0,
    roughness: 0.15
  });
  const matLavaGlow = new THREE.MeshStandardMaterial({
    color: 0xff2e4c,
    emissive: 0xff4500,
    emissiveIntensity: 0.55,
    roughness: 0.35
  });

  env.registerEmissive(matWinWarm, 2.1);
  env.registerEmissive(matWinCool, 1.85);
  env.registerEmissive(matLampGlow, 2.5);
  env.registerEmissive(matLavaGlow, 2.4);

  function tagIslandGroup(group, islandId) {
    group.traverse((obj) => {
      obj.userData.islandId = islandId;
      if (obj.isMesh && obj.material !== INK_MAT) {
        interactiveMeshes.push(obj);
      }
    });
  }

  function buildHexIslandBase(isl) {
    const group = new THREE.Group();
    const elev = isl.elevation;
    const baseDepth = 1.45 + elev;

    const cliffColor = elev >= 1.2 ? 0x475569 : elev >= 0.7 ? 0xd97706 : 0xfacc15;
    const cliff = new THREE.Mesh(
      new THREE.CylinderGeometry(HEX_R, HEX_R * 1.06, baseDepth, 6),
      toonMat(cliffColor)
    );
    cliff.position.y = elev - baseDepth / 2;
    cliff.castShadow = true;
    cliff.receiveShadow = true;
    addComicEdges(cliff, 18);
    group.add(cliff);

    const deck = new THREE.Mesh(
      new THREE.CylinderGeometry(HEX_R * 0.96, HEX_R * 0.98, 0.24, 6),
      toonMat(isl.deckColor)
    );
    deck.position.y = elev + 0.08;
    deck.castShadow = true;
    deck.receiveShadow = true;
    addComicEdges(deck, 18);
    group.add(deck);

    // 鮮明大富翁色條
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(1.76, 0.14, 0.36),
      toonMat(isl.accentColor)
    );
    bar.position.set(0, elev + 0.2, HEX_R * 0.72);
    bar.castShadow = true;
    addComicEdges(bar);
    group.add(bar);

    const ripple = new THREE.Mesh(
      new THREE.RingGeometry(HEX_R * 1.08, HEX_R * 1.24, 6),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide
      })
    );
    ripple.rotation.x = -Math.PI / 2;
    ripple.rotation.z = Math.PI / 6;
    ripple.position.y = -0.22;
    group.add(ripple);

    return group;
  }

  function buildLandmark(isl) {
    const lm = new THREE.Group();
    lm.position.y = isl.elevation + 0.2;

    const addBox = (w, h, d, color, x = 0, y = 0, z = 0, matOverride = null) => {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        matOverride || toonMat(color)
      );
      m.position.set(x, y, z);
      m.castShadow = true;
      m.receiveShadow = true;
      addComicEdges(m);
      lm.add(m);
      return m;
    };

    switch (isl.landmarkType) {
      case 'go_arch': {
        addBox(0.3, 1.4, 0.3, 0xff2e4c, -0.78, 0.7, 0);
        addBox(0.3, 1.4, 0.3, 0xff2e4c, 0.78, 0.7, 0);
        addBox(2.1, 0.38, 0.38, 0xffe600, 0, 1.46, 0);
        const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.6, 4), matLampGlow);
        arrow.rotation.z = -Math.PI / 2;
        arrow.position.set(0, 1.92, 0);
        addComicEdges(arrow);
        lm.add(arrow);
        animatedProps.push({ type: 'bob', mesh: arrow, baseY: 1.92 });
        break;
      }

      case 'cartoon_house':
      case 'rainbow_house': {
        const roofCol = isl.landmarkType === 'rainbow_house' ? 0x00d4ff : 0xff2e4c;
        addBox(1.38, 0.98, 1.18, 0xfffdf5, 0, 0.49, 0);
        const roof = new THREE.Mesh(new THREE.ConeGeometry(1.16, 0.9, 4), toonMat(roofCol));
        roof.rotation.y = Math.PI / 4;
        roof.position.y = 1.4;
        roof.castShadow = true;
        addComicEdges(roof);
        lm.add(roof);
        addBox(0.3, 0.58, 0.3, 0xffe600, 0.38, 1.46, -0.25);
        addBox(0.38, 0.38, 0.08, 0, -0.32, 0.56, 0.6, matWinWarm);
        addBox(0.38, 0.38, 0.08, 0, 0.32, 0.56, 0.6, matWinWarm);
        break;
      }

      case 'chance_monument':
      case 'fate_monument': {
        const col = isl.landmarkType === 'chance_monument' ? 0xffe600 : 0xa855f7;
        addBox(1.15, 0.28, 1.15, 0xfffdf5, 0, 0.14, 0);
        const gem = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.6, 0),
          toonMat(col, { emissive: col, emissiveIntensity: 0.25 })
        );
        gem.position.y = 1.12;
        gem.castShadow = true;
        addComicEdges(gem);
        lm.add(gem);
        animatedProps.push({ type: 'spin_bob', mesh: gem, baseY: 1.12 });
        break;
      }

      case 'lighthouse': {
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.68, 1.55, 8), toonMat(0xffffff));
        base.position.y = 0.78;
        base.castShadow = true;
        addComicEdges(base);
        lm.add(base);
        const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.58, 0.46, 8), toonMat(0xff2e4c));
        stripe.position.y = 0.88;
        addComicEdges(stripe);
        lm.add(stripe);
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.38, 8), matLampGlow);
        lamp.position.y = 1.7;
        addComicEdges(lamp);
        lm.add(lamp);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.48, 0.46, 8), toonMat(0x00d4ff));
        cap.position.y = 2.08;
        addComicEdges(cap);
        lm.add(cap);
        break;
      }

      case 'windmill': {
        const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.64, 1.5, 8), toonMat(0xfffdf5));
        tower.position.y = 0.75;
        tower.castShadow = true;
        addComicEdges(tower);
        lm.add(tower);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.48, 8), toonMat(0x10b981));
        cap.position.y = 1.7;
        addComicEdges(cap);
        lm.add(cap);

        const blades = new THREE.Group();
        blades.position.set(0, 1.3, 0.48);
        for (let i = 0; i < 4; i++) {
          const b = new THREE.Mesh(
            new THREE.BoxGeometry(0.22, 0.94, 0.06),
            toonMat(i % 2 === 0 ? 0xffe600 : 0xff2e4c)
          );
          b.position.set(Math.cos((i * Math.PI) / 2) * 0.48, Math.sin((i * Math.PI) / 2) * 0.48, 0);
          b.rotation.z = (i * Math.PI) / 2 + Math.PI / 2;
          b.castShadow = false;
          addComicEdges(b);
          blades.add(b);
        }
        lm.add(blades);
        animatedProps.push({ type: 'spin_z', mesh: blades, speed: 2.3 });
        break;
      }

      case 'station': {
        addBox(1.75, 0.88, 1.08, 0x00d4ff, 0, 0.44, 0);
        addBox(1.92, 0.24, 1.24, 0xff2e4c, 0, 0.98, 0);
        addBox(0.58, 0.88, 0.58, 0xffe600, -0.48, 1.38, 0);
        const spire = new THREE.Mesh(new THREE.ConeGeometry(0.44, 0.65, 4), toonMat(0xff2e4c));
        spire.rotation.y = Math.PI / 4;
        spire.position.set(-0.48, 2.1, 0);
        addComicEdges(spire);
        lm.add(spire);
        addBox(0.44, 0.44, 0.08, 0, 0.35, 0.48, 0.55, matWinCool);
        break;
      }

      case 'bank': {
        addBox(1.68, 0.26, 1.32, 0xffe600, 0, 0.13, 0);
        addBox(1.38, 0.98, 1.08, 0xffffff, 0, 0.74, 0);
        addBox(1.58, 0.26, 1.24, 0xffbe0b, 0, 1.34, 0);
        [-0.52, -0.18, 0.18, 0.52].forEach((px) => {
          const col = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.96, 8), toonMat(0xffe600));
          col.position.set(px, 0.74, 0.56);
          addComicEdges(col);
          lm.add(col);
        });
        const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.12, 12), matLampGlow);
        coin.rotation.x = Math.PI / 2;
        coin.position.y = 1.92;
        addComicEdges(coin);
        lm.add(coin);
        animatedProps.push({ type: 'spin_y', mesh: coin, speed: 2.6 });
        break;
      }

      case 'volcano': {
        const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 1.38, 1.6, 7), toonMat(0x334155));
        cone.position.y = 0.8;
        cone.castShadow = true;
        addComicEdges(cone, 16);
        lm.add(cone);
        const lava = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.14, 7), matLavaGlow);
        lava.position.y = 1.56;
        lm.add(lava);
        for (let i = 0; i < 4; i++) {
          const puff = new THREE.Mesh(
            new THREE.SphereGeometry(0.24, 8, 8),
            toonMat(0xffffff, { transparent: true, opacity: 0.85 })
          );
          puff.position.set(0, 1.78 + i * 0.4, 0);
          addInkHull(puff, 1.12);
          lm.add(puff);
          animatedProps.push({ type: 'smoke', mesh: puff, baseY: 1.78, offset: i / 4 });
        }
        break;
      }

      case 'observatory': {
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.86, 0.92, 10), toonMat(0xffffff));
        cyl.position.y = 0.46;
        cyl.castShadow = true;
        addComicEdges(cyl);
        lm.add(cyl);
        const dome = new THREE.Mesh(
          new THREE.SphereGeometry(0.78, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
          toonMat(0x8b5cf6)
        );
        dome.position.y = 0.88;
        addInkHull(dome, 1.06);
        lm.add(dome);
        const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.9, 8), matWinCool);
        scope.position.set(0.36, 1.38, 0.36);
        scope.rotation.z = -0.65;
        scope.rotation.y = -0.65;
        addComicEdges(scope);
        lm.add(scope);
        break;
      }

      case 'villa':
      case 'hotel': {
        const col = isl.landmarkType === 'hotel' ? 0xff7b00 : 0xff2e93;
        addBox(1.48, 0.88, 1.22, 0xfffdf5, 0, 0.44, 0);
        addBox(1.18, 0.78, 0.98, col, 0, 1.24, 0);
        addBox(0.78, 0.56, 0.72, 0xffe600, 0, 1.9, 0);
        addBox(0.98, 0.26, 0.08, 0, 0, 0.48, 0.62, matWinWarm);
        addBox(0.78, 0.26, 0.08, 0, 0, 1.26, 0.5, matWinCool);
        break;
      }

      case 'fort': {
        addBox(1.38, 0.92, 1.28, 0x64748b, 0, 0.46, 0);
        [-0.56, 0.56].forEach((tx) => {
          addBox(0.46, 1.38, 0.46, 0x475569, tx, 0.69, -0.35);
          addBox(0.2, 0.2, 0.2, 0, tx, 1.48, -0.35, matLampGlow);
        });
        break;
      }

      case 'ferris_wheel': {
        addBox(1.22, 0.22, 0.92, 0xffe4e6, 0, 0.11, 0);
        const leg1 = addBox(0.14, 1.48, 0.14, 0x111111, -0.4, 0.76, 0);
        leg1.rotation.z = -0.22;
        const leg2 = addBox(0.14, 1.48, 0.14, 0x111111, 0.4, 0.76, 0);
        leg2.rotation.z = 0.22;

        const wheel = new THREE.Group();
        wheel.name = 'FerrisWheel';
        wheel.position.set(0, 1.42, 0);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.96, 0.08, 8, 20), toonMat(0xff2e4c));
        ring.castShadow = false;
        addInkHull(ring, 1.12);
        wheel.add(ring);

        const podColors = [0xffe600, 0x00d4ff, 0xa855f7, 0x22c55e, 0xff7b00, 0xf472b6];
        const pods = [];
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const pod = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), toonMat(podColors[i]));
          pod.name = `FerrisPod_${i}`;
          pod.position.set(Math.cos(a) * 0.96, Math.sin(a) * 0.96, 0);
          pod.castShadow = false;
          addComicEdges(pod);
          wheel.add(pod);
          pods.push(pod);
        }
        lm.add(wheel);
        animatedProps.push({ type: 'ferris', mesh: wheel, pods });
        break;
      }

      case 'treehouse':
      default: {
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.38, 1.38, 8), toonMat(0x78350f));
        trunk.position.set(-0.2, 0.69, 0);
        trunk.castShadow = true;
        addComicEdges(trunk);
        lm.add(trunk);

        const canopy = new THREE.Group();
        canopy.position.set(-0.2, 1.58, 0);
        [
          { p: [0, 0.2, 0], r: 0.84, c: 0x16a34a },
          { p: [-0.55, -0.05, 0.25], r: 0.6, c: 0x22c55e },
          { p: [0.55, 0, -0.2], r: 0.62, c: 0x4ade80 }
        ].forEach((f) => {
          const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(f.r, 1), toonMat(f.c));
          leaf.position.set(...f.p);
          leaf.castShadow = true;
          addInkHull(leaf, 1.07);
          canopy.add(leaf);
        });
        lm.add(canopy);
        animatedProps.push({ type: 'sway', mesh: canopy });

        addBox(0.76, 0.62, 0.76, 0xffe600, 0.56, 0.31, 0.35);
        addBox(0.88, 0.2, 0.88, 0xff2e4c, 0.56, 0.7, 0.35);
        break;
      }
    }

    return lm;
  }

  const islandHeights = new Map();
  const landmarkSpots = new Map();

  ISLANDS.forEach((isl) => {
    const group = new THREE.Group();
    group.name = `Island_${isl.id}`;
    const pos = axialToWorld(isl.q, isl.r, 0);
    group.position.set(pos.x, 0, pos.z);

    group.add(buildHexIslandBase(isl));
    const lm = buildLandmark(isl);
    lm.position.z = -0.36;
    lm.scale.setScalar(0.84);
    group.add(lm);

    tagIslandGroup(group, isl.id);
    worldGroup.add(group);
    islandGroups.set(isl.id, group);

    const box = new THREE.Box3().setFromObject(group);
    islandHeights.set(isl.id, box.max.y);

    const lmBox = new THREE.Box3().setFromObject(lm);
    landmarkSpots.set(isl.id, {
      roofWorld: new THREE.Vector3(pos.x, lmBox.max.y, pos.z - 0.36),
      plazaY: isl.elevation + 0.2
    });
  });

  // 漫畫粗框斜坡木橋
  const bridgeMat = toonMat(0xf59e0b);
  const railMat = toonMat(0xffffff);

  for (let i = 0; i < ISLANDS.length; i++) {
    for (let j = i + 1; j < ISLANDS.length; j++) {
      const a = ISLANDS[i];
      const b = ISLANDS[j];
      if (hexDistance(a, b) === 1) {
        adjacency.get(a.id).push(b.id);
        adjacency.get(b.id).push(a.id);

        const pa = axialToWorld(a.q, a.r, a.elevation + 0.14);
        const pb = axialToWorld(b.q, b.r, b.elevation + 0.14);
        const mid = pa.clone().add(pb).multiplyScalar(0.5);

        const dx = pb.x - pa.x;
        const dy = pb.y - pa.y;
        const dz = pb.z - pa.z;
        const horizDist = Math.hypot(dx, dz);
        const bridgeLen = Math.max(0.6, Math.hypot(horizDist, dy) - HEX_R * 1.45);

        const bridge = new THREE.Group();
        bridge.position.copy(mid);
        bridge.lookAt(pb);

        const plank = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.14, bridgeLen), bridgeMat);
        plank.castShadow = true;
        plank.receiveShadow = true;
        addComicEdges(plank);
        bridge.add(plank);

        const railL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.24, bridgeLen), railMat);
        railL.position.set(-0.34, 0.12, 0);
        addComicEdges(railL);
        const railR = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.24, bridgeLen), railMat);
        railR.position.set(0.34, 0.12, 0);
        addComicEdges(railR);
        bridge.add(railL, railR);

        worldGroup.add(bridge);
      }
    }
  }

  // 外海誇張動態鯊魚 (帶黑框描邊)
  function makeShark(colorHex) {
    const g = new THREE.Group();
    const mat = toonMat(colorHex);
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.48, 10, 8), mat);
    body.scale.set(0.72, 0.72, 2.05);
    addInkHull(body, 1.08);
    g.add(body);
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.62, 4), mat);
    fin.position.set(0, 0.38, -0.05);
    addComicEdges(fin);
    g.add(fin);
    return g;
  }

  const oceanSharks = [
    { mesh: makeShark(0x334155), rx: 14.2, rz: 12.2, speed: 0.36, angle: 0.4 },
    { mesh: makeShark(0x00d4ff), rx: 16.5, rz: 14.0, speed: -0.28, angle: 3.1 }
  ];
  oceanSharks.forEach((s) => worldGroup.add(s.mesh));

  // 誇張搖晃卡通帆船
  const boat = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.46, 1.8), toonMat(0xff2e4c));
  hull.position.y = 0.05;
  addComicEdges(hull);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.0, 6), toonMat(0x78350f));
  mast.position.y = 1.08;
  const sail = new THREE.Mesh(new THREE.ConeGeometry(0.7, 1.45, 3), toonMat(0xffe600));
  sail.position.set(0, 1.25, -0.15);
  addComicEdges(sail);
  const boatLantern = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), matLampGlow);
  boatLantern.position.set(0, 0.48, 0.88);
  addInkHull(boatLantern, 1.15);
  boat.add(hull, mast, sail, boatLantern);
  worldGroup.add(boat);

  // 3D 互動特效系統：粒子噴發 & 漫畫衝擊波環
  const activeParticles = [];
  const activeRings = [];

  function spawnBurst(worldPos, colors = [0xffe600, 0xff2e4c, 0x00d4ff], count = 18) {
    for (let i = 0; i < count; i++) {
      const col = colors[i % colors.length];
      const mesh = new THREE.Mesh(
        i % 2 === 0 ? new THREE.OctahedronGeometry(0.14, 0) : new THREE.BoxGeometry(0.16, 0.16, 0.16),
        new THREE.MeshBasicMaterial({ color: col })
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
      new THREE.RingGeometry(0.25, 0.45, 20),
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

  function setIslandOwner(islandId, colorHex) {
    const grp = islandGroups.get(islandId);
    const isl = islandById.get(islandId);
    if (!grp || !isl) return;

    const existing = ownerFlags.get(islandId);
    if (existing) {
      grp.remove(existing);
      ownerFlags.delete(islandId);
    }
    if (!colorHex) return;

    const flagGrp = new THREE.Group();
    flagGrp.position.set(-1.18, isl.elevation + 0.2, 0.88);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.25, 6), toonMat(0x111111));
    pole.position.y = 0.62;
    const banner = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.38, 0.06), toonMat(colorHex));
    banner.position.set(0.3, 1.02, 0);
    addComicEdges(banner);
    flagGrp.add(pole, banner);
    grp.add(flagGrp);
    ownerFlags.set(islandId, flagGrp);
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
    // 更新 3D 噴發粒子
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

    // 更新 3D 衝擊波環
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

    // 島嶼點擊 Q 彈動畫 (BOING!)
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

    for (const p of animatedProps) {
      if (p.type === 'ferris') {
        p.mesh.rotation.z += dt * 0.95;
        for (const pod of p.pods) {
          pod.rotation.z = -p.mesh.rotation.z;
        }
      } else if (p.type === 'spin_z') {
        p.mesh.rotation.z += dt * p.speed;
      } else if (p.type === 'spin_y') {
        p.mesh.rotation.y += dt * p.speed;
      } else if (p.type === 'spin_bob') {
        p.mesh.rotation.y += dt * 2.4;
        p.mesh.position.y = p.baseY + Math.sin(elapsed * 4.0) * 0.2;
      } else if (p.type === 'bob') {
        p.mesh.position.y = p.baseY + Math.sin(elapsed * 4.5) * 0.18;
      } else if (p.type === 'sway') {
        p.mesh.rotation.z = Math.sin(elapsed * 2.2) * 0.09;
      } else if (p.type === 'smoke') {
        const t = (elapsed * 0.55 + p.offset) % 1;
        p.mesh.position.y = p.baseY + t * 1.65;
        p.mesh.scale.setScalar(0.65 + t * 1.3);
        p.mesh.material.opacity = (1 - t) * 0.85;
      }
    }

    // 鯊魚躍動繞島
    for (const s of oceanSharks) {
      s.angle += s.speed * dt;
      const x = Math.cos(s.angle) * s.rx + 1.5;
      const z = Math.sin(s.angle) * s.rz;
      const jump = Math.max(0, Math.sin(elapsed * 3.5 + s.angle)) * 0.25;
      s.mesh.position.set(x, -0.22 + jump, z);
      const vx = -s.rx * Math.sin(s.angle) * s.speed;
      const vz = s.rz * Math.cos(s.angle) * s.speed;
      s.mesh.rotation.y = Math.atan2(vx, vz);
      s.mesh.rotation.x = -Math.cos(elapsed * 3.5 + s.angle) * 0.18;
    }

    // 帆船誇張搖晃
    const ba = elapsed * 0.18;
    const brx = 15.2;
    const brz = 13.0;
    boat.position.set(Math.cos(ba) * brx + 1.5, -0.15 + Math.sin(elapsed * 3.0) * 0.12, Math.sin(ba) * brz);
    boat.rotation.y = Math.atan2(-brx * Math.sin(ba), brz * Math.cos(ba));
    boat.rotation.z = Math.sin(elapsed * 2.6) * 0.14;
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
    setIslandOwner,
    spawnBurst,
    spawnShockwave,
    update
  };
}
