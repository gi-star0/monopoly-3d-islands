import * as THREE from 'three';

const textureLoader = new THREE.TextureLoader();
const textureCache = new Map();

// 預設鏡頭與總覽鏡頭的基準水平方位角 (~27.5 deg)
// 只要在預設遊戲畫面角度附近 (±0.72 rad) 一律固定顯示正面公仔，使用者手動旋轉視角時自動切換側面 / 背面立體圖
const DEFAULT_FRONT_CAM_YAW = 0.48;

const MODEL_3D_VIEWS_BY_STYLE = {
  richie: {
    front: './assets/char_3d_rich.png',
    side: './assets/char_3d_rich_side.png',
    back: './assets/char_3d_rich_back.png'
  },
  rocky: {
    front: './assets/char_3d_rocky.png',
    side: './assets/char_3d_rocky_side.png',
    back: './assets/char_3d_rocky_back.png'
  },
  explorer: {
    front: './assets/char_3d_rocky.png',
    side: './assets/char_3d_rocky_side.png',
    back: './assets/char_3d_rocky_back.png'
  },
  zimilu: {
    front: './assets/char_3d_zimilu.png',
    side: './assets/char_3d_zimilu_side.png',
    back: './assets/char_3d_zimilu_back.png'
  },
  wizard: {
    front: './assets/char_3d_zimilu.png',
    side: './assets/char_3d_zimilu_side.png',
    back: './assets/char_3d_zimilu_back.png'
  },
  afu: {
    front: './assets/char_3d_afu.png',
    side: './assets/char_3d_afu_side.png',
    back: './assets/char_3d_afu_back.png'
  },
  magnate: {
    front: './assets/char_3d_afu.png',
    side: './assets/char_3d_afu_side.png',
    back: './assets/char_3d_afu_back.png'
  }
};

function normalizeAngle(rad) {
  let a = rad % (Math.PI * 2);
  if (a <= -Math.PI) a += Math.PI * 2;
  if (a > Math.PI) a -= Math.PI * 2;
  return a;
}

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
  model3dViews,
  name
}) {
  const group = new THREE.Group();
  group.userData.walkerName = name;

  const isAfu = style === 'afu' || style === 'magnate';
  const accentColor = colorHex ? new THREE.Color(colorHex).getHex() : shirtColor;

  // 軟陰影圓盤
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(isAfu ? 0.4 : 0.36, 22),
    new THREE.MeshBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.28, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.015;
  group.add(shadow);

  // 實體 3D 金邊雙層棋子底座
  const goldRim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.35, 0.075, 24),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.28, metalness: 0.55 })
  );
  goldRim.position.y = 0.038;
  goldRim.castShadow = true;
  goldRim.receiveShadow = true;

  const baseDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.31, 0.055, 24),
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

  // 立體 Q 版多視角公仔層 (預設視角一律顯示正面；轉動鏡頭視角時自動切換側面 / 背面立體圖)
  const figPivot = new THREE.Group();
  const basePivotY = 0.085;
  figPivot.position.y = basePivotY;

  const figHeight = isAfu ? 1.24 : 1.32;
  const fallbackViews = MODEL_3D_VIEWS_BY_STYLE[style] || MODEL_3D_VIEWS_BY_STYLE.richie;
  const views = {
    front: model3dViews?.front || model3dImage || fallbackViews.front,
    side: model3dViews?.side || fallbackViews.side,
    back: model3dViews?.back || fallbackViews.back
  };

  let baseAspect = 0.85;
  let activeViewKey = 'front';
  let activeFlipSign = 1;
  let lastAppliedToken = '';

  const mat = new THREE.MeshBasicMaterial({
    transparent: true,
    alphaTest: 0.32,
    side: THREE.DoubleSide
  });

  const figMesh = new THREE.Mesh(new THREE.PlaneGeometry(figHeight * baseAspect, figHeight), mat);
  figMesh.position.y = figHeight * 0.5;
  figMesh.castShadow = true;

  figMesh.customDepthMaterial = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    alphaTest: 0.45,
    side: THREE.DoubleSide
  });

  const viewStates = {};
  ['front', 'side', 'back'].forEach((key) => {
    const state = { loaded: false, tex: null, aspect: baseAspect };
    viewStates[key] = state;
    state.tex = loadFigurineTexture(views[key], (loadedTex) => {
      const img = loadedTex.image;
      if (img && img.width && img.height) {
        state.aspect = img.width / img.height;
      }
      state.loaded = true;
      if (key === 'front') {
        baseAspect = state.aspect;
        figMesh.geometry.dispose();
        figMesh.geometry = new THREE.PlaneGeometry(figHeight * baseAspect, figHeight);
        figMesh.position.y = figHeight * 0.5;
      }
      applyView(activeViewKey, activeFlipSign, true);
    });
  });

  function applyView(viewKey, flipSign, force = false) {
    activeViewKey = viewKey;
    activeFlipSign = flipSign;

    const requested = viewStates[viewKey] || viewStates.front;
    if (!requested) return;
    const resolved = requested.loaded ? requested : (viewStates.front || requested);
    if (!resolved || !resolved.tex) return;
    const token = `${resolved === requested ? viewKey : 'front'}|${flipSign}|${resolved.aspect.toFixed(4)}|${baseAspect.toFixed(4)}`;
    if (!force && token === lastAppliedToken) return;
    lastAppliedToken = token;

    if (mat.map !== resolved.tex) {
      mat.map = resolved.tex;
      mat.needsUpdate = true;
      figMesh.customDepthMaterial.map = resolved.tex;
      figMesh.customDepthMaterial.needsUpdate = true;
    }

    const ratioX = (resolved.aspect || baseAspect) / (baseAspect || 0.85);
    figMesh.scale.x = flipSign * ratioX;
  }

  applyView('front', 1, true);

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
    faceCamera(camera, camTarget) {
      if (!camera) return;
      group.getWorldPosition(worldPos);
      const yawToCam = Math.atan2(camera.position.x - worldPos.x, camera.position.z - worldPos.z);
      figPivot.rotation.y = yawToCam - group.rotation.y;

      const viewYaw = camTarget
        ? Math.atan2(camera.position.x - camTarget.x, camera.position.z - camTarget.z)
        : yawToCam;
      const camDelta = normalizeAngle(viewYaw - DEFAULT_FRONT_CAM_YAW);

      if (Math.abs(camDelta) < 0.72) {
        applyView('front', 1);
      } else if (Math.abs(camDelta) > 2.38) {
        applyView('back', 1);
      } else if (camDelta > 0) {
        applyView('side', 1);
      } else {
        applyView('side', -1);
      }
    },
    setShieldCount,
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
