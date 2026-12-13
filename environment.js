import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const PRESETS = {
  dawn: {
    zenith: new THREE.Color(0x3b82f6),
    horizon: new THREE.Color(0xfecdd3),
    ground: new THREE.Color(0xfde68a),
    fog: new THREE.Color(0xfce7f3),
    waterShallow: new THREE.Color(0x22d3ee),
    waterDeep: new THREE.Color(0x0369a1),
    sunColor: new THREE.Color(0xffe4c4),
    sunIntensity: 1.55,
    fillColor: new THREE.Color(0x93c5fd),
    fillIntensity: 0.42,
    hemiSky: new THREE.Color(0xfde2e4),
    hemiGround: new THREE.Color(0x38bdf8),
    hemiIntensity: 0.78,
    envIntensity: 0.52,
    cloudColor: new THREE.Color(0xfff1f2),
    starIntensity: 0.0,
    emissiveFactor: 0.28,
    exposure: 1.06
  },
  day: {
    zenith: new THREE.Color(0x2563eb),
    horizon: new THREE.Color(0xcffafe),
    ground: new THREE.Color(0x38bdf8),
    fog: new THREE.Color(0xc7ecfe),
    waterShallow: new THREE.Color(0x2dd4bf),
    waterDeep: new THREE.Color(0x0284c7),
    sunColor: new THREE.Color(0xfff7e6),
    sunIntensity: 1.85,
    fillColor: new THREE.Color(0xbae6fd),
    fillIntensity: 0.46,
    hemiSky: new THREE.Color(0xe0f2fe),
    hemiGround: new THREE.Color(0x0ea5e9),
    hemiIntensity: 0.85,
    envIntensity: 0.6,
    cloudColor: new THREE.Color(0xffffff),
    starIntensity: 0.0,
    emissiveFactor: 0.0,
    exposure: 1.08
  },
  dusk: {
    zenith: new THREE.Color(0x31105f),
    horizon: new THREE.Color(0xfb923c),
    ground: new THREE.Color(0xe11d48),
    fog: new THREE.Color(0xfda4af),
    waterShallow: new THREE.Color(0x0284c7),
    waterDeep: new THREE.Color(0x1e1b4b),
    sunColor: new THREE.Color(0xff8c5a),
    sunIntensity: 1.6,
    fillColor: new THREE.Color(0xa78bfa),
    fillIntensity: 0.38,
    hemiSky: new THREE.Color(0xf9a8d4),
    hemiGround: new THREE.Color(0x312e81),
    hemiIntensity: 0.68,
    envIntensity: 0.42,
    cloudColor: new THREE.Color(0xfecdd3),
    starIntensity: 0.35,
    emissiveFactor: 0.82,
    exposure: 1.04
  },
  night: {
    zenith: new THREE.Color(0x050816),
    horizon: new THREE.Color(0x1e1b4b),
    ground: new THREE.Color(0x0f172a),
    fog: new THREE.Color(0x0f172a),
    waterShallow: new THREE.Color(0x155e75),
    waterDeep: new THREE.Color(0x0c2d57),
    sunColor: new THREE.Color(0x93c5fd),
    sunIntensity: 0.82,
    fillColor: new THREE.Color(0x6366f1),
    fillIntensity: 0.32,
    hemiSky: new THREE.Color(0x4f46e5),
    hemiGround: new THREE.Color(0x081326),
    hemiIntensity: 0.56,
    envIntensity: 0.26,
    cloudColor: new THREE.Color(0x334155),
    starIntensity: 1.0,
    emissiveFactor: 1.0,
    exposure: 1.04
  },
  astral: {
    zenith: new THREE.Color(0x0a0824),
    horizon: new THREE.Color(0x1b1444),
    ground: new THREE.Color(0x0d0928),
    fog: new THREE.Color(0x150e38),
    waterShallow: new THREE.Color(0x4c1d95),
    waterDeep: new THREE.Color(0x170b3b),
    sunColor: new THREE.Color(0xf5f3ff),
    sunIntensity: 1.45,
    fillColor: new THREE.Color(0x60a5fa),
    fillIntensity: 0.72,
    hemiSky: new THREE.Color(0xc4b5fd),
    hemiGround: new THREE.Color(0x1e1b4b),
    hemiIntensity: 0.96,
    envIntensity: 0.52,
    cloudColor: new THREE.Color(0x4c1d95),
    starIntensity: 1.45,
    emissiveFactor: 1.05,
    exposure: 1.14
  }
};

// Continuous 24-hour keyframes so every single hour (0..23) produces a distinct sky & mood
const HOUR_KEYFRAMES = [
  { hour: 0, preset: 'night' },
  { hour: 4, preset: 'night' },
  { hour: 6, preset: 'dawn' },
  { hour: 8, preset: 'day' },
  { hour: 15, preset: 'day' },
  { hour: 17.5, preset: 'dusk' },
  { hour: 19.5, preset: 'night' },
  { hour: 24, preset: 'night' }
];

export function getTimePhase(hour) {
  const h = ((hour % 24) + 24) % 24;
  if (h >= 5 && h < 8) return { key: 'dawn', label: '凌晨', icon: '🌅' };
  if (h >= 8 && h < 17) return { key: 'day', label: '白天', icon: '☀️' };
  if (h >= 17 && h < 19) return { key: 'dusk', label: '黃昏', icon: '🌇' };
  return { key: 'night', label: '夜晚', icon: '🌙' };
}

function sampleStateForHour(hour) {
  const h = ((hour % 24) + 24) % 24;
  let k0 = HOUR_KEYFRAMES[0];
  let k1 = HOUR_KEYFRAMES[HOUR_KEYFRAMES.length - 1];
  for (let i = 0; i < HOUR_KEYFRAMES.length - 1; i++) {
    if (h >= HOUR_KEYFRAMES[i].hour && h <= HOUR_KEYFRAMES[i + 1].hour) {
      k0 = HOUR_KEYFRAMES[i];
      k1 = HOUR_KEYFRAMES[i + 1];
      break;
    }
  }
  const span = Math.max(0.001, k1.hour - k0.hour);
  const t = THREE.MathUtils.clamp((h - k0.hour) / span, 0, 1);
  const a = PRESETS[k0.preset];
  const b = PRESETS[k1.preset];

  // Diurnal 3D Sun / Moon arc
  let sunPos;
  if (h >= 6 && h <= 18) {
    // Daytime sun arc: rises East (+X), peaks Noon (high +Y), sets West (-X)
    const p = (h - 6) / 12;
    const ang = p * Math.PI;
    sunPos = new THREE.Vector3(Math.cos(ang) * 38, 12 + Math.sin(ang) * 32, 16 - p * 34);
  } else {
    // Nighttime moon arc
    const nh = h > 18 ? h - 18 : h + 6;
    const p = nh / 12;
    const ang = p * Math.PI;
    sunPos = new THREE.Vector3(-Math.cos(ang) * 30, 16 + Math.sin(ang) * 24, -18);
  }

  return {
    zenith: a.zenith.clone().lerp(b.zenith, t),
    horizon: a.horizon.clone().lerp(b.horizon, t),
    ground: a.ground.clone().lerp(b.ground, t),
    fog: a.fog.clone().lerp(b.fog, t),
    waterShallow: a.waterShallow.clone().lerp(b.waterShallow, t),
    waterDeep: a.waterDeep.clone().lerp(b.waterDeep, t),
    sunPos,
    sunColor: a.sunColor.clone().lerp(b.sunColor, t),
    sunIntensity: THREE.MathUtils.lerp(a.sunIntensity, b.sunIntensity, t),
    fillColor: a.fillColor.clone().lerp(b.fillColor, t),
    fillIntensity: THREE.MathUtils.lerp(a.fillIntensity, b.fillIntensity, t),
    hemiSky: a.hemiSky.clone().lerp(b.hemiSky, t),
    hemiGround: a.hemiGround.clone().lerp(b.hemiGround, t),
    hemiIntensity: THREE.MathUtils.lerp(a.hemiIntensity, b.hemiIntensity, t),
    envIntensity: THREE.MathUtils.lerp(a.envIntensity, b.envIntensity, t),
    cloudColor: a.cloudColor.clone().lerp(b.cloudColor, t),
    starIntensity: THREE.MathUtils.lerp(a.starIntensity, b.starIntensity, t),
    emissiveFactor: THREE.MathUtils.lerp(a.emissiveFactor, b.emissiveFactor, t),
    exposure: THREE.MathUtils.lerp(a.exposure, b.exposure, t),
    isNight: h >= 19 || h < 5,
    phaseKey: getTimePhase(h).key
  };
}

function createWaterNormalMap() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;

  const heightAt = (u, v) => {
    const a = u * Math.PI * 2;
    const b = v * Math.PI * 2;
    return (
      Math.sin(a * 2 + Math.cos(b * 2)) * 0.45 +
      Math.cos(b * 3 - Math.sin(a * 3)) * 0.32 +
      Math.sin((a + b) * 5) * 0.14 +
      Math.cos((a - b) * 7) * 0.09
    );
  };

  const eps = 1 / size;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const dx = (heightAt(u + eps, v) - heightAt(u - eps, v)) * 1.3;
      const dy = (heightAt(u, v + eps) - heightAt(u, v - eps)) * 1.3;
      const len = Math.hypot(dx, dy, 1);
      const idx = (y * size + x) * 4;
      d[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
  return tex;
}

function createWaterCausticColorMap(shallowCol, deepCol) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createRadialGradient(size * 0.52, size * 0.5, 16, size * 0.5, size * 0.5, size * 0.48);
  grad.addColorStop(0, '#' + shallowCol.getHexString());
  grad.addColorStop(0.45, '#' + shallowCol.clone().lerp(deepCol, 0.48).getHexString());
  grad.addColorStop(1, '#' + deepCol.getHexString());
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createEnvironment(scene, renderer) {
  let currentHour = 8;
  let target = sampleStateForHour(currentHour);

  scene.fog = new THREE.FogExp2(target.fog.getHex(), 0.0062);

  // Soft Global Illumination / Studio Diorama IBL
  const pmrem = new THREE.PMREMGenerator(renderer);
  const roomEnv = new RoomEnvironment();
  const envRT = pmrem.fromScene(roomEnv, 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = target.envIntensity;
  roomEnv.dispose();
  pmrem.dispose();

  const skyUniforms = {
    uZenith: { value: target.zenith.clone() },
    uHorizon: { value: target.horizon.clone() },
    uGround: { value: target.ground.clone() },
    uStarIntensity: { value: target.starIntensity },
    uTime: { value: 0.0 }
  };

  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(170, 36, 24),
    new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uZenith;
        uniform vec3 uHorizon;
        uniform vec3 uGround;
        uniform float uStarIntensity;
        uniform float uTime;
        varying vec3 vWorldPos;

        float hash(vec3 p) {
          p = fract(p * 0.3183099 + 0.1);
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }

        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = dir.y;
          vec3 col = h >= 0.0
            ? mix(uHorizon, uZenith, pow(h, 0.55))
            : mix(uHorizon, uGround, pow(-h, 0.5));

          if (uStarIntensity > 0.01 && h > 0.04) {
            vec3 grid = floor(dir * 185.0);
            float n = hash(grid);
            if (n > 0.9905) {
              float twinkle = 0.58 + 0.42 * sin(uTime * 3.0 + n * 100.0);
              col += vec3(1.0, 0.97, 0.88) * uStarIntensity * twinkle * smoothstep(0.04, 0.25, h);
            }
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `
    })
  );
  scene.add(skyDome);

  const celestialGroup = new THREE.Group();
  const celestialSphere = new THREE.Mesh(
    new THREE.SphereGeometry(2.7, 24, 24),
    new THREE.MeshBasicMaterial({ color: 0xfffbeb, fog: false })
  );
  const celestialHalo = new THREE.Mesh(
    new THREE.SphereGeometry(4.2, 20, 20),
    new THREE.MeshBasicMaterial({
      color: 0xfffbeb,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      fog: false
    })
  );
  celestialGroup.add(celestialSphere, celestialHalo);
  celestialGroup.position.copy(target.sunPos).multiplyScalar(2.4);
  scene.add(celestialGroup);

  const cloudGroup = new THREE.Group();
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.92,
    metalness: 0.0,
    transparent: true,
    opacity: 0.88
  });
  const clouds = [];
  const cloudSpecs = [
    { angle: 0.3, radius: 46, y: 14, scale: 1.25, speed: 0.014 },
    { angle: 1.15, radius: 54, y: 17, scale: 1.45, speed: 0.011 },
    { angle: 2.05, radius: 48, y: 13, scale: 1.1, speed: 0.016 },
    { angle: 2.95, radius: 58, y: 18, scale: 1.55, speed: 0.01 },
    { angle: 3.85, radius: 50, y: 15, scale: 1.2, speed: 0.015 },
    { angle: 4.75, radius: 56, y: 16, scale: 1.35, speed: 0.012 },
    { angle: 5.55, radius: 47, y: 14, scale: 1.15, speed: 0.014 }
  ];
  cloudSpecs.forEach((spec) => {
    const cg = new THREE.Group();
    const puffs = [
      [0, 0, 0, 1.35],
      [-1.25, -0.18, 0.15, 0.98],
      [1.25, -0.15, -0.12, 1.02],
      [0.45, 0.42, 0.25, 0.88],
      [-0.52, 0.35, -0.2, 0.84]
    ];
    puffs.forEach(([px, py, pz, r]) => {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 2), cloudMat);
      m.position.set(px, py, pz);
      m.scale.set(1.2, 0.72, 1.0);
      cg.add(m);
    });
    cg.scale.setScalar(spec.scale);
    cloudGroup.add(cg);
    clouds.push({ mesh: cg, ...spec });
  });
  scene.add(cloudGroup);

  const waterGeo = new THREE.PlaneGeometry(260, 260, 80, 80);
  waterGeo.rotateX(-Math.PI / 2);
  const waterBase = waterGeo.attributes.position.array.slice();
  const waterNormalMap = createWaterNormalMap();
  const waterColorMap = createWaterCausticColorMap(PRESETS.day.waterShallow, PRESETS.day.waterDeep);

  const waterMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: waterColorMap,
    normalMap: waterNormalMap,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughness: 0.18,
    metalness: 0.08,
    envMapIntensity: 1.05
  });
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.y = -0.26;
  waterMesh.receiveShadow = true;
  scene.add(waterMesh);

  const fireflyCount = 36;
  const fireflyGeo = new THREE.BufferGeometry();
  const fireflyPos = new Float32Array(fireflyCount * 3);
  const fireflySeeds = [];
  for (let i = 0; i < fireflyCount; i++) {
    const a = (i / fireflyCount) * Math.PI * 2;
    const rad = 2.5 + ((i * 7) % 13);
    fireflyPos[i * 3] = Math.cos(a) * rad + 1.4;
    fireflyPos[i * 3 + 1] = 1.2 + ((i * 5) % 4) * 0.55;
    fireflyPos[i * 3 + 2] = Math.sin(a) * rad;
    fireflySeeds.push({ baseX: fireflyPos[i * 3], baseY: fireflyPos[i * 3 + 1], baseZ: fireflyPos[i * 3 + 2], phase: i * 0.9 });
  }
  fireflyGeo.setAttribute('position', new THREE.BufferAttribute(fireflyPos, 3));
  const fireflyMat = new THREE.PointsMaterial({
    color: 0xfef08a,
    size: 0.22,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const fireflies = new THREE.Points(fireflyGeo, fireflyMat);
  scene.add(fireflies);

  // Astral map dedicated deep-space Milky Way nebula, constellations & floating cosmic accents
  const astralSkyGroup = new THREE.Group();
  astralSkyGroup.visible = false;

  const nebCanvas = document.createElement('canvas');
  nebCanvas.width = 512;
  nebCanvas.height = 512;
  const nCtx = nebCanvas.getContext('2d');
  nCtx.fillStyle = '#070518';
  nCtx.fillRect(0, 0, 512, 512);
  const drawNebulaBlob = (cx, cy, r, c0, c1) => {
    const grad = nCtx.createRadialGradient(cx, cy, r * 0.08, cx, cy, r);
    grad.addColorStop(0, c0);
    grad.addColorStop(0.55, c1);
    grad.addColorStop(1, 'rgba(7,5,24,0)');
    nCtx.fillStyle = grad;
    nCtx.fillRect(0, 0, 512, 512);
  };
  drawNebulaBlob(256, 256, 220, 'rgba(99, 102, 241, 0.34)', 'rgba(139, 92, 246, 0.14)');
  drawNebulaBlob(195, 290, 145, 'rgba(56, 189, 248, 0.28)', 'rgba(30, 58, 138, 0.08)');
  drawNebulaBlob(320, 215, 155, 'rgba(217, 70, 239, 0.24)', 'rgba(76, 29, 149, 0.08)');
  for (let i = 0; i < 380; i++) {
    const sx = (Math.sin(i * 12.9898) * 43758.5453 % 1 + 1) % 1 * 512;
    const sy = (Math.sin(i * 78.233) * 28471.135 % 1 + 1) % 1 * 512;
    const sr = 0.6 + (i % 3) * 0.65;
    nCtx.fillStyle = i % 5 === 0 ? 'rgba(186,230,253,0.85)' : 'rgba(255,255,255,0.68)';
    nCtx.beginPath();
    nCtx.arc(sx, sy, sr, 0, Math.PI * 2);
    nCtx.fill();
  }
  const nebPlaneTex = new THREE.CanvasTexture(nebCanvas);
  nebPlaneTex.colorSpace = THREE.SRGBColorSpace;
  const nebFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(180, 180),
    new THREE.MeshBasicMaterial({ map: nebPlaneTex, transparent: true, opacity: 0.94, depthWrite: false })
  );
  nebFloor.rotation.x = -Math.PI / 2;
  nebFloor.position.y = -13;
  astralSkyGroup.add(nebFloor);

  const nebulaCount = 190;
  const nebGeo = new THREE.BufferGeometry();
  const nebPos = new Float32Array(nebulaCount * 3);
  const nebCol = new Float32Array(nebulaCount * 3);
  const nebPalette = [
    new THREE.Color(0xc084fc),
    new THREE.Color(0x38bdf8),
    new THREE.Color(0xf472b6),
    new THREE.Color(0xfef08a)
  ];
  for (let i = 0; i < nebulaCount; i++) {
    const theta = (i * 2.39996) % (Math.PI * 2);
    const rad = 26 + (i % 8) * 8.0;
    nebPos[i * 3] = Math.cos(theta) * rad;
    nebPos[i * 3 + 1] = 8 + (i % 6) * 5.2;
    nebPos[i * 3 + 2] = Math.sin(theta) * rad;
    const c = nebPalette[i % nebPalette.length];
    nebCol[i * 3] = c.r;
    nebCol[i * 3 + 1] = c.g;
    nebCol[i * 3 + 2] = c.b;
  }
  nebGeo.setAttribute('position', new THREE.BufferAttribute(nebPos, 3));
  nebGeo.setAttribute('color', new THREE.BufferAttribute(nebCol, 3));
  const nebMat = new THREE.PointsMaterial({
    size: 0.72,
    vertexColors: true,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  astralSkyGroup.add(new THREE.Points(nebGeo, nebMat));

  // 4 subtle constellation line clusters around outer sky corners
  const constellationChains = [
    [[-36, 22, -44], [-26, 27, -40], [-16, 23, -43], [-7, 30, -38], [3, 25, -42]],
    [[26, 21, -36], [35, 27, -28], [42, 22, -18], [37, 29, -8]],
    [[-40, 21, 16], [-34, 28, 24], [-24, 24, 34], [-17, 30, 39]],
    [[20, 21, 35], [29, 26, 29], [36, 22, 20], [41, 28, 12]]
  ];
  const linePts = [];
  const starDotPts = [];
  constellationChains.forEach((chain) => {
    for (let i = 0; i < chain.length; i++) {
      starDotPts.push(...chain[i]);
      if (i < chain.length - 1) {
        linePts.push(...chain[i], ...chain[i + 1]);
      }
    }
  });
  const conLineGeo = new THREE.BufferGeometry();
  conLineGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePts, 3));
  astralSkyGroup.add(
    new THREE.LineSegments(
      conLineGeo,
      new THREE.LineBasicMaterial({ color: 0xa5f3fc, transparent: true, opacity: 0.45, depthWrite: false })
    )
  );
  const conStarGeo = new THREE.BufferGeometry();
  conStarGeo.setAttribute('position', new THREE.Float32BufferAttribute(starDotPts, 3));
  astralSkyGroup.add(
    new THREE.Points(
      conStarGeo,
      new THREE.PointsMaterial({ color: 0xfef9c3, size: 1.05, transparent: true, opacity: 0.92, depthWrite: false })
    )
  );

  // Perimeter ring of stylized small clouds & floating mini crystal rocks
  const astralCloudMat = new THREE.MeshStandardMaterial({
    color: 0xe0e7ff,
    emissive: 0x312e81,
    emissiveIntensity: 0.35,
    roughness: 0.85,
    transparent: true,
    opacity: 0.72
  });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.35;
    const r = 30.5 + (i % 2) * 3.5;
    const cg = new THREE.Group();
    [[0, 0, 0, 0.9], [-0.8, -0.1, 0.1, 0.65], [0.8, -0.08, -0.1, 0.68]].forEach(([px, py, pz, pr]) => {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(pr, 1), astralCloudMat);
      m.position.set(px, py, pz);
      m.scale.set(1.25, 0.68, 1.0);
      cg.add(m);
    });
    cg.position.set(Math.cos(a) * r, 2.6 + (i % 3) * 1.4, Math.sin(a) * r);
    astralSkyGroup.add(cg);

    const rk = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.42 + (i % 2) * 0.18, 0),
      new THREE.MeshStandardMaterial({
        color: i % 2 === 0 ? 0x67e8f9 : 0xc084fc,
        emissive: i % 2 === 0 ? 0x06b6d4 : 0x9333ea,
        emissiveIntensity: 0.65,
        roughness: 0.25
      })
    );
    rk.position.set(Math.cos(a + 0.22) * (r - 2.2), -0.6 + (i % 3) * 0.9, Math.sin(a + 0.22) * (r - 2.2));
    astralSkyGroup.add(rk);
  }
  scene.add(astralSkyGroup);

  const hemiLight = new THREE.HemisphereLight(
    target.hemiSky.clone(),
    target.hemiGround.clone(),
    target.hemiIntensity
  );
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(target.sunColor.clone(), target.sunIntensity);
  sunLight.position.copy(target.sunPos);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 2;
  sunLight.shadow.camera.far = 115;
  const b = 25;
  sunLight.shadow.camera.left = -b;
  sunLight.shadow.camera.right = b;
  sunLight.shadow.camera.top = b;
  sunLight.shadow.camera.bottom = -b;
  sunLight.shadow.bias = -0.0004;
  sunLight.shadow.normalBias = 0.032;
  sunLight.shadow.radius = 3.2;
  scene.add(sunLight);

  const fillLight = new THREE.DirectionalLight(target.fillColor.clone(), target.fillIntensity);
  fillLight.position.set(-24, 18, -20);
  scene.add(fillLight);

  const emissiveRegistry = [];
  let currentEmissiveFactor = target.emissiveFactor;
  const currentWaterShallow = target.waterShallow.clone();
  const currentWaterDeep = target.waterDeep.clone();
  let shadowLerpTimer = 0;
  let activeMapTheme = 'classic';

  function registerEmissive(mat, maxIntensity = 1.6) {
    emissiveRegistry.push({ mat, maxIntensity });
  }

  function applyAstralPalette() {
    const a = PRESETS.astral;
    target = {
      zenith: a.zenith.clone(),
      horizon: a.horizon.clone(),
      ground: a.ground.clone(),
      fog: a.fog.clone(),
      waterShallow: a.waterShallow.clone(),
      waterDeep: a.waterDeep.clone(),
      sunPos: new THREE.Vector3(-18, 30, 20),
      sunColor: a.sunColor.clone(),
      sunIntensity: a.sunIntensity,
      fillColor: a.fillColor.clone(),
      fillIntensity: a.fillIntensity,
      hemiSky: a.hemiSky.clone(),
      hemiGround: a.hemiGround.clone(),
      hemiIntensity: a.hemiIntensity,
      envIntensity: a.envIntensity,
      cloudColor: a.cloudColor.clone(),
      starIntensity: a.starIntensity,
      emissiveFactor: a.emissiveFactor,
      exposure: a.exposure,
      isNight: true,
      phaseKey: 'night'
    };
  }

  function setMapTheme(themeKey = 'classic') {
    activeMapTheme = themeKey === 'astral' ? 'astral' : 'classic';
    const isAstral = activeMapTheme === 'astral';
    astralSkyGroup.visible = isAstral;
    cloudGroup.visible = !isAstral;
    waterMesh.visible = !isAstral;
    if (isAstral) {
      applyAstralPalette();
      document.body.dataset.theme = 'night';
      sunLight.shadow.camera.left = -38;
      sunLight.shadow.camera.right = 38;
      sunLight.shadow.camera.top = 38;
      sunLight.shadow.camera.bottom = -38;
      sunLight.shadow.camera.updateProjectionMatrix();
      shadowLerpTimer = 1.6;
      renderer.shadowMap.needsUpdate = true;
    } else {
      sunLight.shadow.camera.left = -25;
      sunLight.shadow.camera.right = 25;
      sunLight.shadow.camera.top = 25;
      sunLight.shadow.camera.bottom = -25;
      sunLight.shadow.camera.updateProjectionMatrix();
      setWorldHour(currentHour);
    }
  }

  function setWorldHour(hour) {
    currentHour = ((hour % 24) + 24) % 24;
    if (activeMapTheme === 'astral') {
      applyAstralPalette();
      document.body.dataset.theme = 'night';
      return;
    }
    target = sampleStateForHour(currentHour);
    document.body.dataset.theme = target.isNight ? 'night' : 'day';
    shadowLerpTimer = 1.6;
    renderer.shadowMap.needsUpdate = true;
  }

  function setTimeOfDay(presetKey) {
    const map = { dawn: 6, day: 10, dusk: 17.5, night: 22 };
    if (map[presetKey] !== undefined) setWorldHour(map[presetKey]);
  }

  function update(dt, elapsed) {
    skyUniforms.uTime.value = elapsed;
    const f = Math.min(1, dt * 3.0);

    skyUniforms.uZenith.value.lerp(target.zenith, f);
    skyUniforms.uHorizon.value.lerp(target.horizon, f);
    skyUniforms.uGround.value.lerp(target.ground, f);
    skyUniforms.uStarIntensity.value = THREE.MathUtils.lerp(
      skyUniforms.uStarIntensity.value,
      target.starIntensity,
      f
    );

    scene.fog.color.lerp(target.fog, f);
    scene.environmentIntensity = THREE.MathUtils.lerp(scene.environmentIntensity, target.envIntensity, f);

    currentWaterShallow.lerp(target.waterShallow, f);
    currentWaterDeep.lerp(target.waterDeep, f);
    if (target.phaseKey === 'day') {
      waterMat.color.setHex(0xffffff);
      waterMat.envMapIntensity = 1.05;
    } else if (target.phaseKey === 'dawn') {
      waterMat.color.copy(currentWaterShallow).lerp(new THREE.Color(0x93c5fd), 0.35);
      waterMat.envMapIntensity = 0.85;
    } else if (target.phaseKey === 'dusk') {
      waterMat.color.copy(currentWaterDeep).lerp(currentWaterShallow, 0.38);
      waterMat.envMapIntensity = 0.58;
    } else {
      waterMat.color.copy(currentWaterDeep).lerp(currentWaterShallow, 0.22);
      waterMat.envMapIntensity = 0.38;
    }

    cloudMat.color.lerp(target.cloudColor, f);
    cloudMat.opacity = target.isNight ? 0.48 : 0.88;

    sunLight.position.lerp(target.sunPos, f);
    sunLight.color.lerp(target.sunColor, f);
    sunLight.intensity = THREE.MathUtils.lerp(sunLight.intensity, target.sunIntensity, f);

    fillLight.color.lerp(target.fillColor, f);
    fillLight.intensity = THREE.MathUtils.lerp(fillLight.intensity, target.fillIntensity, f);

    if (shadowLerpTimer > 0) {
      shadowLerpTimer -= dt;
      renderer.shadowMap.needsUpdate = true;
    }

    celestialGroup.position.copy(sunLight.position).multiplyScalar(2.4);
    const celCol = target.isNight ? new THREE.Color(0xe2e8f0) : target.sunColor;
    celestialSphere.material.color.lerp(celCol, f);
    celestialHalo.material.color.lerp(celCol, f);

    hemiLight.color.lerp(target.hemiSky, f);
    hemiLight.groundColor.lerp(target.hemiGround, f);
    hemiLight.intensity = THREE.MathUtils.lerp(hemiLight.intensity, target.hemiIntensity, f);

    renderer.toneMappingExposure = THREE.MathUtils.lerp(
      renderer.toneMappingExposure,
      target.exposure,
      f
    );

    currentEmissiveFactor = THREE.MathUtils.lerp(
      currentEmissiveFactor,
      target.emissiveFactor,
      f
    );
    for (const entry of emissiveRegistry) {
      entry.mat.emissiveIntensity = entry.maxIntensity * currentEmissiveFactor;
    }

    for (const c of clouds) {
      const a = c.angle + elapsed * c.speed;
      c.mesh.position.set(
        Math.cos(a) * c.radius + 1.4,
        c.y + Math.sin(elapsed * 0.45 + c.angle) * 0.4,
        Math.sin(a) * c.radius
      );
      c.mesh.lookAt(1.4, c.y, 0.2);
    }

    const ffOpacity = Math.max(0, (currentEmissiveFactor - 0.25) * 1.15);
    fireflyMat.opacity = ffOpacity;
    fireflies.visible = ffOpacity > 0.02;
    if (fireflies.visible) {
      const fp = fireflyGeo.attributes.position;
      for (let i = 0; i < fireflyCount; i++) {
        const s = fireflySeeds[i];
        fp.array[i * 3] = s.baseX + Math.sin(elapsed * 0.9 + s.phase) * 0.55;
        fp.array[i * 3 + 1] = s.baseY + Math.sin(elapsed * 1.4 + s.phase * 1.7) * 0.35;
        fp.array[i * 3 + 2] = s.baseZ + Math.cos(elapsed * 0.8 + s.phase) * 0.55;
      }
      fp.needsUpdate = true;
    }

    astralSkyGroup.rotation.y = elapsed * 0.008;

    waterNormalMap.offset.x = (elapsed * 0.018) % 1;
    waterNormalMap.offset.y = (elapsed * 0.012) % 1;

    const pos = waterGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const ix = i * 3;
      const x = waterBase[ix];
      const z = waterBase[ix + 2];
      pos.array[ix + 1] =
        Math.sin(x * 0.18 + elapsed * 1.15) * 0.065 +
        Math.cos(z * 0.21 + elapsed * 0.95) * 0.055;
    }
    pos.needsUpdate = true;
    waterGeo.computeVertexNormals();
  }

  return {
    registerEmissive,
    setWorldHour,
    setMapTheme,
    getMapTheme: () => activeMapTheme,
    getWorldHour: () => currentHour,
    getTimePhase: (h = currentHour) => getTimePhase(h),
    setTimeOfDay,
    update,
    getPresetKey: () => target.phaseKey
  };
}
