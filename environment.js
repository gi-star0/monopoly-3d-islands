import * as THREE from 'three';

const PRESETS = {
  dawn: {
    zenith: new THREE.Color(0x3b82f6),
    horizon: new THREE.Color(0xfda4af),
    ground: new THREE.Color(0xfde68a),
    fog: new THREE.Color(0xfecdd3),
    water: new THREE.Color(0x0284c7),
    sunPos: new THREE.Vector3(36, 16, -28),
    sunColor: new THREE.Color(0xffedd5),
    sunIntensity: 1.55,
    hemiSky: new THREE.Color(0xfecdd3),
    hemiGround: new THREE.Color(0x38bdf8),
    hemiIntensity: 0.85,
    starIntensity: 0.0,
    emissiveFactor: 0.25,
    exposure: 1.12
  },
  day: {
    zenith: new THREE.Color(0x1d4ed8),
    horizon: new THREE.Color(0xbae6fd),
    ground: new THREE.Color(0x38bdf8),
    fog: new THREE.Color(0xbae6fd),
    water: new THREE.Color(0x0ea5e9),
    sunPos: new THREE.Vector3(20, 42, 18),
    sunColor: new THREE.Color(0xfffbeb),
    sunIntensity: 1.95,
    hemiSky: new THREE.Color(0xe0f2fe),
    hemiGround: new THREE.Color(0x06b6d4),
    hemiIntensity: 0.92,
    starIntensity: 0.0,
    emissiveFactor: 0.0,
    exposure: 1.1
  },
  dusk: {
    zenith: new THREE.Color(0x3b0764),
    horizon: new THREE.Color(0xf97316),
    ground: new THREE.Color(0xf43f5e),
    fog: new THREE.Color(0xfb7185),
    water: new THREE.Color(0x1e3a8a),
    sunPos: new THREE.Vector3(-40, 10, -24),
    sunColor: new THREE.Color(0xff7b54),
    sunIntensity: 1.65,
    hemiSky: new THREE.Color(0xf472b6),
    hemiGround: new THREE.Color(0x312e81),
    hemiIntensity: 0.72,
    starIntensity: 0.35,
    emissiveFactor: 0.78,
    exposure: 1.08
  },
  night: {
    zenith: new THREE.Color(0x050816),
    horizon: new THREE.Color(0x1e1b4b),
    ground: new THREE.Color(0x0f172a),
    fog: new THREE.Color(0x0f172a),
    water: new THREE.Color(0x082f49),
    sunPos: new THREE.Vector3(24, 34, -22),
    sunColor: new THREE.Color(0x93c5fd),
    sunIntensity: 0.75,
    hemiSky: new THREE.Color(0x4f46e5),
    hemiGround: new THREE.Color(0x050816),
    hemiIntensity: 0.55,
    starIntensity: 1.0,
    emissiveFactor: 1.0,
    exposure: 1.02
  }
};

export function createEnvironment(scene, renderer) {
  scene.fog = new THREE.FogExp2(PRESETS.day.fog.getHex(), 0.0085);

  const skyUniforms = {
    uZenith: { value: PRESETS.day.zenith.clone() },
    uHorizon: { value: PRESETS.day.horizon.clone() },
    uGround: { value: PRESETS.day.ground.clone() },
    uStarIntensity: { value: 0.0 },
    uTime: { value: 0.0 }
  };

  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(160, 32, 24),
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
            vec3 grid = floor(dir * 180.0);
            float n = hash(grid);
            if (n > 0.991) {
              float twinkle = 0.6 + 0.4 * sin(uTime * 3.2 + n * 100.0);
              col += vec3(1.0, 0.96, 0.85) * uStarIntensity * twinkle * smoothstep(0.04, 0.25, h);
            }
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `
    })
  );
  scene.add(skyDome);

  // 太陽/月亮球體
  const celestialSphere = new THREE.Mesh(
    new THREE.SphereGeometry(2.6, 20, 20),
    new THREE.MeshBasicMaterial({ color: 0xfffbeb })
  );
  celestialSphere.position.copy(PRESETS.day.sunPos).multiplyScalar(2.4);
  scene.add(celestialSphere);

  // 海洋水面
  const waterGeo = new THREE.PlaneGeometry(240, 240, 64, 64);
  waterGeo.rotateX(-Math.PI / 2);
  const waterBase = waterGeo.attributes.position.array.slice();
  const waterMat = new THREE.MeshStandardMaterial({
    color: PRESETS.day.water.clone(),
    roughness: 0.22,
    metalness: 0.16,
    flatShading: true
  });
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.y = -0.25;
  waterMesh.receiveShadow = true;
  scene.add(waterMesh);

  // 燈光
  const hemiLight = new THREE.HemisphereLight(
    PRESETS.day.hemiSky.clone(),
    PRESETS.day.hemiGround.clone(),
    PRESETS.day.hemiIntensity
  );
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(PRESETS.day.sunColor.clone(), PRESETS.day.sunIntensity);
  sunLight.position.copy(PRESETS.day.sunPos);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 2;
  sunLight.shadow.camera.far = 110;
  const b = 22;
  sunLight.shadow.camera.left = -b;
  sunLight.shadow.camera.right = b;
  sunLight.shadow.camera.top = b;
  sunLight.shadow.camera.bottom = -b;
  sunLight.shadow.bias = -0.0005;
  scene.add(sunLight);

  const emissiveRegistry = [];
  let currentKey = 'day';
  let target = PRESETS.day;
  let currentEmissiveFactor = 0.0;

  function registerEmissive(mat, maxIntensity = 1.6) {
    emissiveRegistry.push({ mat, maxIntensity });
  }

  function setTimeOfDay(presetKey) {
    if (!PRESETS[presetKey]) return;
    currentKey = presetKey;
    target = PRESETS[presetKey];
    document.body.dataset.theme = presetKey === 'night' ? 'night' : 'day';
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
    waterMat.color.lerp(target.water, f);

    sunLight.position.lerp(target.sunPos, f);
    sunLight.color.lerp(target.sunColor, f);
    sunLight.intensity = THREE.MathUtils.lerp(sunLight.intensity, target.sunIntensity, f);

    celestialSphere.position.copy(sunLight.position).multiplyScalar(2.4);
    celestialSphere.material.color.lerp(
      currentKey === 'night' ? new THREE.Color(0xe2e8f0) : target.sunColor,
      f
    );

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

    // 海浪起伏
    const pos = waterGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const ix = i * 3;
      const x = waterBase[ix];
      const z = waterBase[ix + 2];
      pos.array[ix + 1] =
        Math.sin(x * 0.22 + elapsed * 1.3) * 0.08 +
        Math.cos(z * 0.24 + elapsed * 1.05) * 0.07;
    }
    pos.needsUpdate = true;
    waterGeo.computeVertexNormals();
  }

  return {
    registerEmissive,
    setTimeOfDay,
    update,
    getPresetKey: () => currentKey
  };
}
