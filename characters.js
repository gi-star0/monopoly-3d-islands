import * as THREE from 'three';

const textureLoader = new THREE.TextureLoader();
const textureCache = new Map();

const MODEL_3D_BY_STYLE = {
  richie: './assets/char_3d_rich.png',
  rocky: './assets/char_3d_rocky.png',
  explorer: './assets/char_3d_rocky.png',
  zimilu: './assets/char_3d_zimilu.png',
  wizard: './assets/char_3d_zimilu.png',
  afu: './assets/char_3d_afu.png',
  magnate: './assets/char_3d_afu.png'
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

export function createChibiWalker({ shirtColor = 0xfcd034, colorHex, style = 'richie', model3dImage, name }) {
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

  // 立體 Q 版公仔層 (自動保持直立並永遠面向攝影機)
  const figPivot = new THREE.Group();
  const basePivotY = 0.085;
  figPivot.position.y = basePivotY;

  const figHeight = isAfu ? 1.24 : 1.32;
  const imgUrl = model3dImage || MODEL_3D_BY_STYLE[style] || './assets/char_3d_rich.png';

  const mat = new THREE.MeshBasicMaterial({
    transparent: true,
    alphaTest: 0.32,
    side: THREE.DoubleSide
  });

  const figMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.12, figHeight), mat);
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
    alphaTest: 0.45
  });

  figPivot.add(figMesh);
  group.add(figPivot);

  const worldPos = new THREE.Vector3();

  return {
    mesh: group,
    faceCamera(camera) {
      if (!camera) return;
      group.getWorldPosition(worldPos);
      const yawToCam = Math.atan2(camera.position.x - worldPos.x, camera.position.z - worldPos.z);
      figPivot.rotation.y = yawToCam - group.rotation.y;
    },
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
