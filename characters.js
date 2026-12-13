import * as THREE from 'three';

const textureLoader = new THREE.TextureLoader();
const textureCache = new Map();

const MODEL_3D_BY_STYLE = {
  richie: './assets/char_3d_rich.png?v=20261213v37',
  rocky: './assets/char_3d_rocky.png?v=20261213v37',
  explorer: './assets/char_3d_rocky.png?v=20261213v37',
  zimilu: './assets/char_3d_zimilu.png?v=20261213v37',
  wizard: './assets/char_3d_zimilu.png?v=20261213v37',
  afu: './assets/char_3d_afu.png?v=20261213v37',
  magnate: './assets/char_3d_afu.png?v=20261213v37',
  noah: './assets/char_3d_noah.png?v=20261213v37',
  luna: './assets/char_3d_luna.png?v=20261213v37',
  momo: './assets/char_3d_momo.png?v=20261213v37',
  vivian: './assets/char_3d_vivian.png?v=20261213v37'
};

function loadFigurineTexture(url, onReady) {
  let entry = textureCache.get(url);
  if (!entry) {
    entry = { loaded: false, img: null, callbacks: [] };
    entry.tex = textureLoader.load(url, (loadedTex) => {
      loadedTex.colorSpace = THREE.SRGBColorSpace;
      loadedTex.anisotropy = 8;
      loadedTex.needsUpdate = true;
      entry.loaded = true;
      entry.img = loadedTex.image;
      const cbs = entry.callbacks.splice(0);
      cbs.forEach((fn) => fn(loadedTex));
    });
    entry.tex.colorSpace = THREE.SRGBColorSpace;
    textureCache.set(url, entry);
  }
  if (entry.loaded && entry.img) {
    onReady(entry.tex);
  } else {
    entry.callbacks.push(onReady);
  }
  return entry.tex;
}

function createShieldEmblemMesh() {
  const shield = new THREE.Group();
  const bodyGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.05, 6);
  bodyGeo.rotateX(Math.PI / 2);
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x059669,
    emissiveIntensity: 0.45,
    roughness: 0.25,
    metalness: 0.35,
    transparent: true,
    opacity: 0.94
  });
  const body = new THREE.Mesh(bodyGeo, bodyMat);

  const rimGeo = new THREE.TorusGeometry(0.145, 0.022, 8, 6);
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.35,
    roughness: 0.22,
    metalness: 0.72,
    transparent: true,
    opacity: 0.95
  });
  const rim = new THREE.Mesh(rimGeo, rimMat);
  rim.position.z = 0.015;

  shield.add(body, rim);
  shield.userData.mats = [bodyMat, rimMat];
  return shield;
}

export function createChibiWalker({
  shirtColor = 0xfcd034,
  colorHex,
  style = 'richie',
  model3dImage,
  name
}) {
  const group = new THREE.Group();
  group.userData.walkerName = name;

  const accentColor = colorHex ? new THREE.Color(colorHex).getHex() : shirtColor;

  // 軟陰影圓盤 (與腳底齊平)
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.36, 22),
    new THREE.MeshBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.28, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.006;
  group.add(shadow);

  // 實體 3D 金邊雙層棋子底座 (底部精準落於 y=0.000)
  const goldRim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.35, 0.07, 24),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.28, metalness: 0.55 })
  );
  goldRim.position.y = 0.035;
  goldRim.castShadow = true;
  goldRim.receiveShadow = true;

  const baseDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.31, 0.05, 24),
    new THREE.MeshStandardMaterial({
      color: accentColor,
      roughness: 0.42,
      metalness: 0.12,
      emissive: accentColor,
      emissiveIntensity: 0.12
    })
  );
  baseDisc.position.y = 0.075;
  baseDisc.castShadow = true;
  baseDisc.receiveShadow = true;
  group.add(goldRim, baseDisc);

  // 立體 Q 版正面公仔層 (八位角色統一 1.32 高度，腳底貼合底座)
  const figPivot = new THREE.Group();
  const basePivotY = 0.092;
  figPivot.position.y = basePivotY;

  const figHeight = 1.32;
  const imgUrl = model3dImage || MODEL_3D_BY_STYLE[style] || MODEL_3D_BY_STYLE.richie;

  const mat = new THREE.MeshBasicMaterial({
    transparent: true,
    alphaTest: 0.32,
    side: THREE.DoubleSide
  });

  const figMesh = new THREE.Mesh(new THREE.PlaneGeometry(figHeight * 0.85, figHeight), mat);
  figMesh.position.y = figHeight * 0.5;
  figMesh.castShadow = true;

  const tex = loadFigurineTexture(imgUrl, (loadedTex) => {
    const img = loadedTex.image;
    if (img && img.width && img.height) {
      const aspect = img.width / img.height;
      figMesh.geometry.dispose();
      figMesh.geometry = new THREE.PlaneGeometry(figHeight * aspect, figHeight);
      figMesh.position.y = figHeight * 0.5;
    }
  });
  mat.map = tex;
  mat.needsUpdate = true;

  figMesh.customDepthMaterial = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    map: tex,
    alphaTest: 0.45,
    side: THREE.DoubleSide
  });

  figPivot.add(figMesh);
  group.add(figPivot);

  // 3D 可視化防護盾系統（最多顯示 3 枚環繞翡翠金盾 + 發光護盾光環）
  const shieldGroup = new THREE.Group();
  shieldGroup.position.y = 0.72;
  shieldGroup.visible = false;

  const auraMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x34d399,
    emissiveIntensity: 0.75,
    transparent: true,
    opacity: 0.65,
    roughness: 0.25
  });
  const auraRing = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.032, 10, 32), auraMat);
  auraRing.rotation.x = Math.PI / 2;
  shieldGroup.add(auraRing);

  const shieldEmblems = [];
  for (let i = 0; i < 3; i++) {
    const emb = createShieldEmblemMesh();
    emb.visible = false;
    shieldGroup.add(emb);
    shieldEmblems.push(emb);
  }
  group.add(shieldGroup);

  // 薇薇安「星盾守護」藍色半透明星光防護罩＋星環
  const astralGuardGroup = new THREE.Group();
  astralGuardGroup.position.y = 0.68;
  astralGuardGroup.visible = false;
  const astralDomeMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.72,
    transparent: true,
    opacity: 0.24,
    roughness: 0.15,
    depthWrite: false
  });
  const astralDome = new THREE.Mesh(new THREE.SphereGeometry(0.76, 22, 16), astralDomeMat);
  const astralRingMat = new THREE.MeshStandardMaterial({
    color: 0xbae6fd,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.9,
    transparent: true,
    opacity: 0.85,
    roughness: 0.2
  });
  const astralRing = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.03, 10, 32), astralRingMat);
  astralRing.rotation.x = Math.PI / 2;
  astralGuardGroup.add(astralDome, astralRing);
  group.add(astralGuardGroup);

  // 夢境星雲園「沉睡狀態」紫星環
  const sleepGroup = new THREE.Group();
  sleepGroup.position.y = 1.48;
  sleepGroup.visible = false;
  const sleepRingMat = new THREE.MeshBasicMaterial({
    color: 0xc084fc,
    transparent: true,
    opacity: 0.82
  });
  const sleepRing = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.025, 8, 24), sleepRingMat);
  sleepRing.rotation.x = Math.PI / 2;
  sleepGroup.add(sleepRing);
  group.add(sleepGroup);

  let astralGuardActive = false;
  let sleepActive = false;

  function setAstralGuard(active) {
    astralGuardActive = !!active;
    astralGuardGroup.visible = astralGuardActive;
  }

  function setSleepState(active) {
    sleepActive = !!active;
    sleepGroup.visible = sleepActive;
  }

  let activeShieldCount = 0;
  let breakingShield = null;

  function setShieldCount(count) {
    activeShieldCount = Math.max(0, Math.min(3, count));
    shieldGroup.visible = activeShieldCount > 0 || !!breakingShield;
    auraRing.visible = activeShieldCount > 0;
    shieldEmblems.forEach((emb, idx) => {
      const show = idx < activeShieldCount;
      emb.visible = show;
      if (show) {
        emb.scale.setScalar(1);
        emb.userData.mats.forEach((m) => {
          m.opacity = 0.94;
        });
      }
    });
  }

  function animateBreakOneShield(newCount, onDone) {
    const clamped = Math.max(0, Math.min(3, newCount));
    const idxToBreak = Math.min(2, clamped);
    const emb = shieldEmblems[idxToBreak];
    setShieldCount(clamped);

    if (!emb) {
      if (onDone) onDone();
      return;
    }
    emb.visible = true;
    shieldGroup.visible = true;
    breakingShield = {
      emb,
      elapsed: 0,
      duration: 0.85,
      onDone
    };
  }

  function updateShields(dt, elapsed) {
    if (astralGuardActive && astralGuardGroup.visible) {
      astralRing.rotation.z = elapsed * 1.9;
      astralDomeMat.opacity = 0.2 + 0.08 * Math.sin(elapsed * 4.0);
      astralGuardGroup.position.y = 0.68 + Math.sin(elapsed * 3.0) * 0.04;
    }
    if (sleepActive && sleepGroup.visible) {
      sleepGroup.rotation.y = elapsed * 1.6;
      sleepGroup.position.y = 1.48 + Math.sin(elapsed * 2.5) * 0.06;
    }
    if (!shieldGroup.visible) return;
    auraRing.rotation.z = elapsed * 1.4;
    auraMat.opacity = 0.45 + 0.25 * Math.sin(elapsed * 4.5);

    const slotCount = Math.max(1, activeShieldCount);
    shieldEmblems.forEach((emb, idx) => {
      if (breakingShield && breakingShield.emb === emb) return;
      if (!emb.visible) return;
      const angle = elapsed * 2.1 + (idx * Math.PI * 2) / slotCount;
      const r = 0.64;
      emb.position.set(Math.cos(angle) * r, Math.sin(elapsed * 3.4 + idx) * 0.08, Math.sin(angle) * r);
      emb.lookAt(0, emb.position.y, 0);
      emb.rotateY(Math.PI);
    });

    if (breakingShield) {
      breakingShield.elapsed += dt;
      const p = Math.min(1, breakingShield.elapsed / breakingShield.duration);
      const emb = breakingShield.emb;
      emb.position.y += dt * 0.9;
      emb.rotation.y += dt * 15;
      emb.scale.setScalar(1 + p * 1.35);
      const fade = Math.max(0, 1 - p);
      emb.userData.mats.forEach((m) => {
        m.opacity = fade;
      });
      if (p >= 1) {
        emb.visible = false;
        emb.scale.setScalar(1);
        const cb = breakingShield.onDone;
        breakingShield = null;
        shieldGroup.visible = activeShieldCount > 0;
        if (cb) cb();
      }
    }
  }

  const worldPos = new THREE.Vector3();

  return {
    mesh: group,
    faceCamera(camera) {
      if (!camera) return;
      group.getWorldPosition(worldPos);
      const yawToCam = Math.atan2(camera.position.x - worldPos.x, camera.position.z - worldPos.z);
      figPivot.rotation.y = yawToCam - group.rotation.y;
    },
    setShieldCount,
    setAstralGuard,
    setSleepState,
    animateBreakOneShield,
    updateShields,
    animateIdle(time) {
      const breath = Math.sin(time * 2.8) * 0.024;
      figPivot.scale.set(1 - breath * 0.45, 1 + breath, 1);
      figPivot.position.y = basePivotY;
      figMesh.rotation.z = Math.sin(time * 2.1) * 0.025;
    },
    animateWalk(time, speed = 10.5) {
      const phase = time * speed;
      const hop = Math.abs(Math.sin(phase));
      const stretch = 1 + (hop - 0.45) * 0.14;
      const squash = 1 / Math.sqrt(stretch);
      figPivot.scale.set(squash, stretch, 1);
      figPivot.position.y = basePivotY + hop * 0.11;
      figMesh.rotation.z = Math.sin(phase) * 0.16;
    }
  };
}
