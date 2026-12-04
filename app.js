import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { CATEGORIES, FLOWS, ISLANDS } from './data.js';
import { createEnvironment } from './environment.js';
import { axialToWorld, createWorld } from './world.js';
import { createChibiWalker } from './characters.js';

const stageEl = document.getElementById('stage');
const canvasEl = document.getElementById('webgl-canvas');
const labelsEl = document.getElementById('labels');

const renderer = new THREE.WebGLRenderer({
  canvas: canvasEl,
  antialias: true,
  alpha: true,
  powerPreference: 'high-performance'
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = true;

const labelRenderer = new CSS2DRenderer();
labelRenderer.domElement.style.position = 'absolute';
labelRenderer.domElement.style.inset = '0';
labelRenderer.domElement.style.pointerEvents = 'none';
labelsEl.appendChild(labelRenderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, 0.2, 320);

const OVERVIEW_TARGET = new THREE.Vector3(1.2, 0.6, 0.2);
const OVERVIEW_DIR = new THREE.Vector3(0.18, 0.62, 0.76).normalize();
function getOverviewPos() {
  const dist = Math.min(48, Math.max(24, 30.0 / Math.max(0.55, camera.aspect)));
  return OVERVIEW_TARGET.clone().addScaledVector(OVERVIEW_DIR, dist);
}

const controls = new OrbitControls(camera, canvasEl);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.maxPolarAngle = Math.PI * 0.46;
controls.minDistance = 4.5;
controls.maxDistance = 68;
controls.target.copy(OVERVIEW_TARGET);

function resize() {
  const rect = stageEl.getBoundingClientRect();
  const w = Math.max(1, Math.floor(rect.width));
  const h = Math.max(1, Math.floor(rect.height));
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
  labelRenderer.setSize(w, h);
}
window.addEventListener('resize', resize);
new ResizeObserver(resize).observe(stageEl);
resize();
camera.position.copy(getOverviewPos());

// CSS2D 島嶼名牌：置於島嶼下方前緣，不遮擋 3D 地標
const labelObjects = new Map();
ISLANDS.forEach((isl) => {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'island-label';
  btn.innerHTML = `
    <span class="island-label-num">${isl.num}</span>
    <span>${isl.name}</span>
    <span class="island-label-elev">${Math.round(isl.elevation * 100)}m</span>
  `;
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    selectIsland(isl.id);
  });

  const labelObj = new CSS2DObject(btn);
  const pos = axialToWorld(isl.q, isl.r, isl.elevation - 0.15);
  pos.z += 1.55;
  labelObj.position.copy(pos);
  scene.add(labelObj);
  labelObjects.set(isl.id, { btn, obj: labelObj });
});

// 美式漫畫狀聲詞 & 幽默對話氣泡
const comicBubbleSpecs = [
  { id: 'volcano_spa', text: 'BOOM! 溫泉大爆發! 💥', sfx: true, offsetY: 2.5 },
  { id: 'gold_bank', text: 'KA-CHING! 💸', sfx: true, offsetY: 2.6 },
  { id: 'jail_fort', text: 'BONK! 免費喝茶中 ☕', sfx: false, offsetY: 2.0 },
  { id: 'chance_isle', text: 'OMG?! 🎲', sfx: true, offsetY: 2.2 },
  { id: 'ferris_park', text: 'WEEE!! 🎡', sfx: true, offsetY: 2.7 }
];

comicBubbleSpecs.forEach((spec) => {
  const isl = ISLANDS.find((x) => x.id === spec.id);
  if (!isl) return;
  const wrapper = document.createElement('div');
  const inner = document.createElement('div');
  inner.className = `comic-bubble ${spec.sfx ? 'sfx' : ''}`;
  inner.textContent = spec.text;
  wrapper.appendChild(inner);
  const obj = new CSS2DObject(wrapper);
  obj.position.copy(axialToWorld(isl.q, isl.r, isl.elevation + spec.offsetY));
  scene.add(obj);
});

const env = createEnvironment(scene, renderer);
const world = createWorld(scene, env, renderer, {
  onLoaded() {
    renderer.shadowMap.needsUpdate = true;
  }
});

// 相機飛行動畫與玩家跟隨 (使用者隨時可拖曳/縮放覆蓋)
let camGoalPos = null;
let camGoalTarget = null;
let isUserDragging = false;

function flyTo(pos, target) {
  if (isUserDragging) return;
  camGoalPos = pos.clone();
  camGoalTarget = target.clone();
}

function focusOnPlayer(player) {
  if (!player || !player.token || isUserDragging) return;
  const p = player.token.mesh.position.clone();
  p.y += 0.6;
  const camOffset = new THREE.Vector3(5.6, 6.2, 8.2);
  flyTo(p.clone().add(camOffset), p);
}

controls.addEventListener('start', () => {
  isUserDragging = true;
  camGoalPos = null;
  camGoalTarget = null;
});

controls.addEventListener('end', () => {
  isUserDragging = false;
});

// 漫畫橫幅提示 (例如通過起點 +$2,000)
const toastEl = document.getElementById('comic-toast');
let toastTimer = null;
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.add('hidden');
  }, 2400);
}

// =========================================================
// 角色選擇與真實大富翁遊戲引擎
// =========================================================
const CHARACTER_ROSTER = [
  {
    id: 'red_tycoon',
    name: '紅帽小富翁',
    role: '熱血衝刺型・戴著招牌紅色鴨舌帽',
    style: 'cap',
    emoji: '🧢',
    colorHex: '#ff2e4c',
    shirtColor: 0xfacc15,
    pantsColor: 0x1d4ed8,
    hatColor: 0xff2e4c
  },
  {
    id: 'blue_explorer',
    name: '藍衣探險家',
    role: '冷靜投資型・棕髮搭配探險護目鏡',
    style: 'explorer',
    emoji: '🧭',
    colorHex: '#00d4ff',
    shirtColor: 0x00d4ff,
    pantsColor: 0x1e293b,
    hatColor: 0x92400e
  },
  {
    id: 'purple_wizard',
    name: '紫星魔法師',
    role: '幸運抽卡型・戴著高尖巫師魔法帽',
    style: 'wizard',
    emoji: '🪄',
    colorHex: '#a855f7',
    shirtColor: 0xa855f7,
    pantsColor: 0x312e81,
    hatColor: 0x7e22ce
  },
  {
    id: 'green_magnate',
    name: '綠野大亨',
    role: '穩健收租型・紳士高禮帽與小鬍子',
    style: 'magnate',
    emoji: '🍀',
    colorHex: '#10b981',
    shirtColor: 0x10b981,
    pantsColor: 0x78350f,
    hatColor: 0xfb923c
  }
];

let selectedCharIdx = 0;
let selectedGameMode = 'timed30'; // 'timed30' | 'bankrupt'
let remainingSeconds = 30 * 60;
let timerInterval = null;

const introOverlayEl = document.getElementById('intro-overlay');
const charOverlayEl = document.getElementById('char-select-overlay');
const charGridEl = document.getElementById('char-grid');
const startGameBtn = document.getElementById('btn-start-game');
const gameTimerPillEl = document.getElementById('game-timer-pill');

document.querySelectorAll('.mode-card').forEach((card) => {
  card.addEventListener('click', () => {
    selectedGameMode = card.dataset.mode;
    document.querySelectorAll('.mode-card').forEach((c) => c.classList.toggle('selected', c === card));
  });
});

document.getElementById('btn-go-char-select').addEventListener('click', () => {
  introOverlayEl.classList.add('hidden');
  charOverlayEl.classList.remove('hidden');
});

document.getElementById('btn-back-intro').addEventListener('click', () => {
  charOverlayEl.classList.add('hidden');
  introOverlayEl.classList.remove('hidden');
});

// 使用離屏 WebGL 渲染器為每位 3D 角色拍攝專屬大頭照預覽
function generateCharacterPreviews() {
  const previewRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  previewRenderer.setSize(160, 160);
  previewRenderer.outputColorSpace = THREE.SRGBColorSpace;

  const previewScene = new THREE.Scene();
  const previewCam = new THREE.PerspectiveCamera(34, 1, 0.1, 20);
  previewCam.position.set(0.75, 0.88, 1.55);
  previewCam.lookAt(0, 0.48, 0);

  const dirLight = new THREE.DirectionalLight(0xffffff, 1.7);
  dirLight.position.set(2, 3, 2);
  previewScene.add(dirLight, new THREE.AmbientLight(0xffffff, 0.65));

  const urls = CHARACTER_ROSTER.map((c) => {
    const walker = createChibiWalker(c);
    walker.mesh.rotation.y = 0.25;
    previewScene.add(walker.mesh);
    previewRenderer.render(previewScene, previewCam);
    const dataUrl = previewRenderer.domElement.toDataURL('image/png');
    previewScene.remove(walker.mesh);
    return dataUrl;
  });

  previewRenderer.dispose();
  return urls;
}

const charPreviewUrls = generateCharacterPreviews();

function renderCharSelect() {
  charGridEl.innerHTML = CHARACTER_ROSTER.map(
    (c, idx) => `
    <button type="button" class="char-card ${idx === selectedCharIdx ? 'selected' : ''}" data-cidx="${idx}">
      <div class="char-avatar" style="background:${c.colorHex}22">
        <img class="char-preview-img" src="${charPreviewUrls[idx]}" alt="${c.name}" />
      </div>
      <div>
        <div class="char-name">${c.name}</div>
        <div class="char-role">${c.role}</div>
      </div>
    </button>
  `
  ).join('');

  charGridEl.querySelectorAll('.char-card').forEach((card) => {
    card.addEventListener('click', () => {
      selectedCharIdx = Number(card.dataset.cidx);
      renderCharSelect();
    });
  });
}
renderCharSelect();

const p1NameEl = document.getElementById('p1-name');
const p2NameEl = document.getElementById('p2-name');
const p1DotEl = document.getElementById('p1-dot');
const p2DotEl = document.getElementById('p2-dot');
const p1MoneyEl = document.getElementById('p1-money');
const p2MoneyEl = document.getElementById('p2-money');
const p1PillEl = document.getElementById('p1-pill');
const p2PillEl = document.getElementById('p2-pill');
const rollDiceBtn = document.getElementById('btn-roll-dice');
const jumpCurrentBtn = document.getElementById('btn-jump-current');
const jumpDownBtn = document.getElementById('btn-jump-down');
const jumpRoofBtn = document.getElementById('btn-jump-roof');
const gameStatusEl = document.getElementById('game-status');

const gameModalEl = document.getElementById('game-modal');
const modalBadgeEl = document.getElementById('modal-badge');
const modalTitleEl = document.getElementById('modal-title');
const modalDescEl = document.getElementById('modal-desc');
const modalActionsEl = document.getElementById('modal-actions');

let players = [];
const ownership = new Map();
let currentTurn = 0;
let isAnimatingMove = false;
let gameOver = false;
let gameStarted = false;

function initPlayersWithSelection() {
  players.forEach((p) => scene.remove(p.token.mesh));

  const c1Idx = selectedCharIdx;
  const c1 = CHARACTER_ROSTER[c1Idx];
  const aiCandidates = CHARACTER_ROSTER
    .map((c, idx) => ({ c, idx }))
    .filter((x) => x.idx !== c1Idx);
  const pickedAI = aiCandidates[Math.floor(Math.random() * aiCandidates.length)];
  const c2 = pickedAI.c;
  const c2Idx = pickedAI.idx;

  function attachMovingBubble(tokenMesh, avatarUrl) {
    const wrapper = document.createElement('div');
    wrapper.style.display = 'none';
    const bubble = document.createElement('div');
    bubble.className = 'moving-bubble';
    const img = document.createElement('img');
    img.className = 'moving-bubble-avatar';
    img.src = avatarUrl;
    const span = document.createElement('span');
    span.textContent = '衝啊！💨';
    bubble.append(img, span);
    wrapper.appendChild(bubble);

    const obj = new CSS2DObject(wrapper);
    obj.position.set(0, 1.35, 0);
    tokenMesh.add(obj);
    return { wrapper, textEl: span };
  }

  const t1 = createChibiWalker({
    shirtColor: c1.shirtColor,
    pantsColor: c1.pantsColor,
    hatColor: c1.hatColor,
    style: c1.style,
    name: 'P1'
  });
  const t2 = createChibiWalker({
    shirtColor: c2.shirtColor,
    pantsColor: c2.pantsColor,
    hatColor: c2.hatColor,
    style: c2.style,
    name: 'P2'
  });

  players = [
    {
      id: 0,
      name: `你 (${c1.name})`,
      shortName: '你',
      color: c1.colorHex,
      isAI: false,
      money: 5000,
      tileIdx: 0,
      skipTurn: false,
      isOnRoof: false,
      onRoofIslandId: null,
      token: t1,
      charPreviewUrl: charPreviewUrls[c1Idx],
      bubble: attachMovingBubble(t1.mesh, charPreviewUrls[c1Idx]),
      offset: new THREE.Vector3(-0.48, 0, 1.05)
    },
    {
      id: 1,
      name: `電腦 (${c2.name})`,
      shortName: '電腦',
      color: c2.colorHex,
      isAI: true,
      money: 5000,
      tileIdx: 0,
      skipTurn: false,
      token: t2,
      charPreviewUrl: charPreviewUrls[c2Idx],
      bubble: attachMovingBubble(t2.mesh, charPreviewUrls[c2Idx]),
      offset: new THREE.Vector3(0.48, 0, 1.05)
    }
  ];

  const startIsl = ISLANDS[0];
  players.forEach((p) => {
    p.token.mesh.scale.setScalar(1.25);
    scene.add(p.token.mesh);
    p.token.mesh.position.copy(axialToWorld(startIsl.q, startIsl.r, startIsl.elevation + 0.2)).add(p.offset);
  });

  p1NameEl.textContent = players[0].name;
  p2NameEl.textContent = players[1].name;
  p1DotEl.style.background = players[0].color;
  p2DotEl.style.background = players[1].color;
}

function updateGameHUD(statusText) {
  if (!players.length) return;
  p1MoneyEl.textContent = `$${players[0].money.toLocaleString()}`;
  p2MoneyEl.textContent = `$${players[1].money.toLocaleString()}`;
  p1PillEl.classList.toggle('active-turn', currentTurn === 0 && !gameOver);
  p2PillEl.classList.toggle('active-turn', currentTurn === 1 && !gameOver);
  if (statusText) gameStatusEl.textContent = statusText;
  rollDiceBtn.disabled = !gameStarted || isAnimatingMove || currentTurn === 1 || gameOver;
  if (players[0]) {
    jumpCurrentBtn.textContent = players[0].isOnRoof ? '🦘 在屋頂跳跳！' : '🦘 跳上屋頂';
    jumpDownBtn.style.display = players[0].isOnRoof ? 'inline-flex' : 'none';
  }
}

function showModal({ badge, title, desc, themeClass = '', buttons }) {
  gameModalEl.classList.remove('modal-chance', 'modal-fate');
  if (themeClass) gameModalEl.classList.add(themeClass);
  modalBadgeEl.textContent = badge;
  modalTitleEl.textContent = title;
  modalDescEl.textContent = desc;
  modalActionsEl.innerHTML = '';
  buttons.forEach((b) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `modal-btn ${b.primary ? 'primary' : 'secondary'}`;
    btn.textContent = b.label;
    btn.addEventListener('click', () => {
      gameModalEl.classList.add('hidden');
      if (b.onClick) b.onClick();
    });
    modalActionsEl.appendChild(btn);
  });
  gameModalEl.classList.remove('hidden');
}

const settlementOverlayEl = document.getElementById('settlement-overlay');
const settlementTitleEl = document.getElementById('settlement-title');
const settlementReasonEl = document.getElementById('settlement-reason');
const settlementGridEl = document.getElementById('settlement-grid');

document.getElementById('btn-settle-reselect').addEventListener('click', () => {
  settlementOverlayEl.classList.add('hidden');
  introOverlayEl.classList.remove('hidden');
});

document.getElementById('btn-settle-replay').addEventListener('click', () => {
  settlementOverlayEl.classList.add('hidden');
  startNewGame();
});

function getOwnedIslands(player) {
  const list = [];
  for (const [islId, ownerId] of ownership.entries()) {
    if (ownerId === player.id) {
      const isl = world.islandById.get(islId);
      if (isl) list.push(isl);
    }
  }
  return list;
}

function calcTotalAssets(player) {
  const propSum = getOwnedIslands(player).reduce((sum, isl) => sum + isl.cost, 0);
  return player.money + propSum;
}

function formatMMSS(sec) {
  const m = String(Math.floor(sec / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

function finishGameWithResult(reasonText) {
  gameOver = true;
  clearInterval(timerInterval);
  rollDiceBtn.disabled = true;

  const a0 = calcTotalAssets(players[0]);
  const a1 = calcTotalAssets(players[1]);
  let winnerId = -1;
  let titleText = '';

  if (players[0].money < 0) {
    winnerId = 1;
    titleText = `🏆 ${players[1].name} 稱霸群島！`;
  } else if (players[1].money < 0) {
    winnerId = 0;
    titleText = `🏆 ${players[0].name} 稱霸群島！`;
  } else if (a0 > a1) {
    winnerId = 0;
    titleText = `🏆 ${players[0].name} 總資產稱王！`;
  } else if (a1 > a0) {
    winnerId = 1;
    titleText = `🏆 ${players[1].name} 總資產稱王！`;
  } else {
    titleText = '🤝 平手！雙方勢均力敵！';
  }

  updateGameHUD(titleText);
  settlementTitleEl.textContent = titleText;
  settlementReasonEl.textContent = reasonText;

  settlementGridEl.innerHTML = players
    .map((p) => {
      const owned = getOwnedIslands(p);
      const propVal = owned.reduce((s, isl) => s + isl.cost, 0);
      const total = p.money + propVal;
      const isWinner = p.id === winnerId;
      const avatarUrl = p.charPreviewUrl || '';
      const propTags =
        owned.length > 0
          ? owned.map((isl) => `<span class="settle-prop-tag">${isl.name}</span>`).join('')
          : `<span class="settle-prop-tag">尚無地產</span>`;

      return `
        <div class="settle-card ${isWinner ? 'winner' : ''}">
          <div class="settle-header">
            <img class="moving-bubble-avatar" style="width:44px;height:44px;" src="${avatarUrl}" alt="${p.name}" />
            <div>
              <span class="settle-rank">${isWinner ? '👑 冠軍' : p.money < 0 ? '💸 破產' : '🥈 亞軍'}</span>
              <div class="char-name" style="margin-top:3px;">${p.name}</div>
            </div>
          </div>
          <div class="settle-stats">
            <div>💵 剩餘現金：$${p.money.toLocaleString()}</div>
            <div>🏝️ 地產價值：$${propVal.toLocaleString()}（${owned.length} 塊）</div>
            <div class="settle-total">💰 最終總資產：$${total.toLocaleString()}</div>
          </div>
          <div class="settle-props">${propTags}</div>
        </div>
      `;
    })
    .join('');

  settlementOverlayEl.classList.remove('hidden');
}

function startNewGame() {
  gameStarted = true;
  gameOver = false;
  currentTurn = 0;
  ownership.clear();
  ISLANDS.forEach((isl) => world.setIslandOwner(isl.id, null));
  initPlayersWithSelection();
  renderSidebar();
  updateGameHUD('輪到你擲骰子！');
  focusOnPlayer(players[0]);

  clearInterval(timerInterval);
  if (selectedGameMode === 'timed30') {
    remainingSeconds = 30 * 60;
    gameTimerPillEl.style.display = 'inline-block';
    gameTimerPillEl.textContent = `⏱️ ${formatMMSS(remainingSeconds)}`;
    timerInterval = setInterval(() => {
      if (!gameStarted || gameOver) return;
      remainingSeconds = Math.max(0, remainingSeconds - 1);
      gameTimerPillEl.textContent = `⏱️ ${formatMMSS(remainingSeconds)}`;
      if (remainingSeconds <= 0) {
        finishGameWithResult('⏱️ 30 分鐘時間到！');
      }
    }, 1000);
  } else {
    gameTimerPillEl.style.display = 'none';
  }
}

startGameBtn.addEventListener('click', () => {
  charOverlayEl.classList.add('hidden');
  startNewGame();
});

function endTurn() {
  if (players[0].money < 0 || players[1].money < 0) {
    finishGameWithResult('💸 有玩家破產啦！');
    return;
  }

  currentTurn = (currentTurn + 1) % 2;
  const nextP = players[currentTurn];

  // 輪到誰鏡頭就移動到誰身上
  focusOnPlayer(nextP);

  if (nextP.skipTurn) {
    nextP.skipTurn = false;
    updateGameHUD(`${nextP.name} 休息一回合 ☕`);
    setTimeout(() => endTurn(), 950);
    return;
  }

  updateGameHUD(nextP.isAI ? '🤖 電腦思考擲骰中…' : '輪到你擲骰子！');
  if (nextP.isAI) {
    setTimeout(() => rollDiceAndMove(), 950);
  }
}

let activeHop = null;

function setMovingBubble(player, visible, text = '') {
  if (!player || !player.bubble) return;
  player.bubble.wrapper.style.display = visible ? 'block' : 'none';
  if (text) player.bubble.textEl.textContent = text;
}

function animateSteps(player, steps, onFinish) {
  if (steps <= 0) {
    setMovingBubble(player, false);
    onFinish();
    return;
  }
  setMovingBubble(player, true, `衝啊！剩 ${steps} 步 💨`);

  const fromIdx = player.tileIdx;
  const toIdx = (fromIdx + 1) % ISLANDS.length;
  const fromIsl = ISLANDS[fromIdx];
  const toIsl = ISLANDS[toIdx];

  // 從目前實際位置起跳（若剛才站在屋頂上也能順暢跳回空地）
  const pA = player.token.mesh.position.clone();
  const pB = axialToWorld(toIsl.q, toIsl.r, toIsl.elevation + 0.2).add(player.offset);

  const dir = pB.clone().sub(pA);
  dir.y = 0;
  if (dir.lengthSq() > 0.001) {
    player.token.mesh.rotation.y = Math.atan2(dir.x, dir.z);
  }

  // 跟隨目標島嶼
  if (!isUserDragging) {
    const lookPt = pB.clone();
    lookPt.y += 0.6;
    flyTo(lookPt.clone().add(new THREE.Vector3(5.6, 6.2, 8.2)), lookPt);
  }

  activeHop = {
    player,
    pA,
    pB,
    arcHeight: 1.05,
    speed: 2.8,
    t: 0,
    onDone() {
      player.tileIdx = toIdx;
      player.isOnRoof = false;
      player.onRoofIslandId = null;
      world.bounceIsland(toIsl.id);
      world.spawnShockwave(pB, new THREE.Color(player.color).getHex());
      if (toIdx === 0) {
        player.money += 2000;
        updateGameHUD(`${player.name} 通過起點 +$2,000！`);
        showToast(`🎉 ${player.name} 通過起點！領取 +$2,000！`);
        world.spawnBurst(pB.clone().add(new THREE.Vector3(0, 1.0, 0)), [0xffe600, 0xfacc15, 0xffffff], 24);
      }
      animateSteps(player, steps - 1, onFinish);
    }
  };
}

// 本人跳上建築物屋頂（或跳回地面空地）雙向切換互動
function jumpPlayerToRoof(islandId) {
  if (!gameStarted || isAnimatingMove || activeHop || !players[0]) return;
  const player = players[0];
  const isl = world.islandById.get(islandId);
  const spot = world.landmarkSpots.get(islandId);
  if (!isl || !spot) return;

  const pA = player.token.mesh.position.clone();
  const pB = spot.roofWorld.clone();

  setMovingBubble(player, true, `BOING! 跳上${isl.name}屋頂！🦘`);
  isAnimatingMove = true;
  rollDiceBtn.disabled = true;

  const dir = pB.clone().sub(pA);
  dir.y = 0;
  if (dir.lengthSq() > 0.001) {
    player.token.mesh.rotation.y = Math.atan2(dir.x, dir.z);
  }
  flyTo(pB.clone().add(new THREE.Vector3(4.8, 5.2, 7.2)), pB);

  activeHop = {
    player,
    pA,
    pB,
    arcHeight: 2.35,
    speed: 1.85,
    t: 0,
    onDone() {
      isAnimatingMove = false;
      player.isOnRoof = true;
      player.onRoofIslandId = isl.id;
      updateGameHUD(`🦘 你跳上了「${isl.name}」屋頂！`);
      world.bounceIsland(isl.id);
      world.spawnBurst(pB, [0xffe600, 0xff2e4c, 0x00d4ff], 22);
      world.spawnShockwave(pB, 0xffe600);
      showToast(`🦘 BOING! 你跳上了「${isl.name}」建築物！`);
      setTimeout(() => setMovingBubble(player, false), 1400);
    }
  };
}

function jumpPlayerToPlaza() {
  if (!gameStarted || isAnimatingMove || activeHop || !players[0]) return;
  const player = players[0];
  const currIsl = ISLANDS[player.tileIdx];
  if (!currIsl) return;

  const pA = player.token.mesh.position.clone();
  const pB = axialToWorld(currIsl.q, currIsl.r, currIsl.elevation + 0.2).add(player.offset);

  setMovingBubble(player, true, `WHOOSH! 跳回地面空地！⬇️`);
  isAnimatingMove = true;
  rollDiceBtn.disabled = true;

  const dir = pB.clone().sub(pA);
  dir.y = 0;
  if (dir.lengthSq() > 0.001) {
    player.token.mesh.rotation.y = Math.atan2(dir.x, dir.z);
  }
  flyTo(pB.clone().add(new THREE.Vector3(4.8, 5.2, 7.2)), pB);

  activeHop = {
    player,
    pA,
    pB,
    arcHeight: 1.9,
    speed: 2.0,
    t: 0,
    onDone() {
      isAnimatingMove = false;
      player.isOnRoof = false;
      player.onRoofIslandId = null;
      updateGameHUD(`⬇️ 你跳回了「${currIsl.name}」地面空地！`);
      world.bounceIsland(currIsl.id);
      world.spawnShockwave(pB, 0x00d4ff);
      showToast(`⬇️ 順利跳回「${currIsl.name}」地面空地！`);
      setTimeout(() => setMovingBubble(player, false), 1200);
    }
  };
}

function handleLanding(player) {
  const isl = ISLANDS[player.tileIdx];
  focusOnPlayer(player);

  if (isl.id === 'volcano_spa') {
    world.bounceIsland('volcano_spa');
    const spot = world.landmarkSpots.get('volcano_spa');
    if (spot) {
      world.spawnBurst(spot.roofWorld, [0xff2e4c, 0xff7b00, 0xffe600], 30);
      world.spawnShockwave(spot.roofWorld, 0xff2e4c);
    }
    updateGameHUD(`🌋 ${player.name} 踩到火山！噴回起點 +$2,000！`);
    showToast(`🌋 BOOM! 火山爆發！${player.name} 噴飛回起點並獲得 +$2,000！`);
    setTimeout(() => {
      player.tileIdx = 0;
      player.money += 2000;
      const startIsl = ISLANDS[0];
      player.token.mesh.position.copy(axialToWorld(startIsl.q, startIsl.r, startIsl.elevation + 0.2)).add(player.offset);
      world.bounceIsland(startIsl.id);
      world.spawnBurst(player.token.mesh.position.clone().add(new THREE.Vector3(0, 0.8, 0)), [0xffe600, 0xff7b00, 0xffffff], 24);
      updateGameHUD(`${player.name} 回到起點領取 +$2,000！`);
      focusOnPlayer(player);
      setTimeout(endTurn, 850);
    }, 800);
    return;
  }

  if (isl.id === 'jail_fort') {
    player.skipTurn = true;
    updateGameHUD(`${player.name} 暫停一回合 ☕`);
    showToast(`🚔 BONK! ${player.name} 在積木要塞休息一回合！`);
    setTimeout(endTurn, 900);
    return;
  }

  if (isl.id === 'chance_isle' || isl.id === 'fate_shrine') {
    const isChance = isl.id === 'chance_isle';
    const spot = world.landmarkSpots.get(isl.id);
    world.bounceIsland(isl.id);
    if (spot) {
      world.spawnBurst(
        spot.roofWorld,
        isChance ? [0xffe600, 0xf59e0b, 0xffffff] : [0xa855f7, 0xec4899, 0x00d4ff],
        28
      );
      world.spawnShockwave(
        new THREE.Vector3(spot.roofWorld.x, spot.plazaY, spot.roofWorld.z + 0.36),
        isChance ? 0xf59e0b : 0xa855f7
      );
    }

    const cards = [
      { title: '🌋 火山挖到寶藏！', desc: '獲得意外橫財 +$1,200！', delta: 1200 },
      { title: '🛍️ 糖果小鎮大採購！', desc: '買了太多伴手禮，花費 -$600！', delta: -600 },
      { title: '🎁 島主紅包大放送！', desc: '全島歡慶，獲得 +$800！', delta: 800 },
      { title: '🦈 被鯊魚嚇到掉錢包！', desc: '損失 -$500！', delta: -500 }
    ];
    const card = cards[Math.floor(Math.random() * cards.length)];
    player.money += card.delta;
    updateGameHUD(`${player.name}：${card.title}`);

    if (player.isAI) {
      showToast(`${isChance ? '🎲' : '🔮'} ${player.name}：${card.title}`);
      setTimeout(endTurn, 1100);
    } else {
      showModal({
        badge: isChance ? '🎲 機會卡片・CHANCE' : '🔮 命運卡片・FATE',
        themeClass: isChance ? 'modal-chance' : 'modal-fate',
        title: card.title,
        desc: card.desc,
        buttons: [{ label: '確定', primary: true, onClick: endTurn }]
      });
    }
    return;
  }

  if (isl.cost > 0) {
    const ownerId = ownership.get(isl.id);
    if (ownerId === undefined) {
      if (player.isAI) {
        if (player.money >= isl.cost + 400) {
          player.money -= isl.cost;
          ownership.set(isl.id, player.id);
          world.setIslandOwner(isl.id, player.color);
          renderSidebar();
          updateGameHUD(`電腦買下 ${isl.name}！`);
        } else {
          updateGameHUD(`電腦略過購買 ${isl.name}`);
        }
        setTimeout(endTurn, 900);
      } else if (player.money >= isl.cost) {
        showModal({
          badge: `🏝️ 空地・${isl.price}`,
          title: `要買下「${isl.name}」嗎？`,
          desc: `${isl.summary}（過路費為地價 35%，餘額 $${player.money.toLocaleString()}）`,
          buttons: [
            {
              label: `🏠 購買 ($${isl.cost.toLocaleString()})`,
              primary: true,
              onClick: () => {
                player.money -= isl.cost;
                ownership.set(isl.id, player.id);
                world.setIslandOwner(isl.id, player.color);
                const spot = world.landmarkSpots.get(isl.id);
                if (spot) world.spawnBurst(spot.roofWorld, [0xff2e4c, 0xffe600, 0x00d4ff], 22);
                renderSidebar();
                updateGameHUD(`成功買下 ${isl.name}！`);
                endTurn();
              }
            },
            { label: '先不要', primary: false, onClick: endTurn }
          ]
        });
      } else {
        updateGameHUD(`資金不足購買 ${isl.name}`);
        setTimeout(endTurn, 850);
      }
      return;
    } else if (ownerId !== player.id) {
      const owner = players[ownerId];
      const toll = Math.round(isl.cost * 0.35);
      player.money -= toll;
      owner.money += toll;
      updateGameHUD(`${player.name} 付過路費 $${toll.toLocaleString()}！`);
      showToast(`💸 ${player.shortName} 付給 ${owner.shortName} $${toll.toLocaleString()} 過路費！`);

      const isPlayerPaying = player.id === 0;
      showModal({
        badge: isPlayerPaying ? '💸 支付過路費通知' : '💰 收取過路費通知',
        title: isPlayerPaying
          ? `踩到 ${owner.name} 的「${isl.name}」！`
          : `${player.name} 踩到你的「${isl.name}」！`,
        desc: isPlayerPaying
          ? `必須支付 35% 過路費 $${toll.toLocaleString()} 給 ${owner.name}！（目前餘額 $${player.money.toLocaleString()}）`
          : `對方支付給你 $${toll.toLocaleString()} 過路費！（你目前餘額 $${owner.money.toLocaleString()}）`,
        buttons: [
          {
            label: isPlayerPaying ? '💸 忍痛付款' : '😎 太爽啦！收下現金',
            primary: true,
            onClick: endTurn
          }
        ]
      });
      return;
    }
  }

  setTimeout(endTurn, 750);
}

const diceOverlayEl = document.getElementById('dice-overlay');
const diceCubeEl = document.getElementById('dice-cube');
const diceResultBadgeEl = document.getElementById('dice-result-badge');

const DICE_FACE_ROTATIONS = {
  1: 'rotateX(0deg) rotateY(0deg)',
  2: 'rotateX(0deg) rotateY(-90deg)',
  3: 'rotateX(-90deg) rotateY(0deg)',
  4: 'rotateX(90deg) rotateY(0deg)',
  5: 'rotateX(0deg) rotateY(90deg)',
  6: 'rotateX(0deg) rotateY(180deg)'
};

function playDiceAnimation(player, dice, onDone) {
  diceResultBadgeEl.textContent = `🎲 ${player.shortName} 擲骰中…`;
  diceCubeEl.style.transform = '';
  diceCubeEl.classList.add('rolling');
  diceOverlayEl.classList.remove('hidden');

  // 旋轉 800ms 後停在擲出的點數
  setTimeout(() => {
    diceCubeEl.classList.remove('rolling');
    diceCubeEl.style.transform = DICE_FACE_ROTATIONS[dice];
    diceResultBadgeEl.textContent = `💥 ${player.shortName} 骰出 ${dice} 點！`;

    // 停頓 550ms 讓玩家看清楚點數後再開始走
    setTimeout(() => {
      diceOverlayEl.classList.add('hidden');
      onDone();
    }, 550);
  }, 800);
}

function rollDiceAndMove() {
  if (!gameStarted || isAnimatingMove || gameOver) return;
  const player = players[currentTurn];
  const dice = Math.floor(Math.random() * 6) + 1;
  isAnimatingMove = true;
  updateGameHUD(`🎲 ${player.name} 擲骰中…`);

  playDiceAnimation(player, dice, () => {
    updateGameHUD(`🎲 ${player.name} 骰出 ${dice} 點！前進中…`);
    animateSteps(player, dice, () => {
      isAnimatingMove = false;
      handleLanding(player);
    });
  });
}

rollDiceBtn.addEventListener('click', () => {
  if (currentTurn === 0) rollDiceAndMove();
});

// =========================================================
// 左側詳情抽屜 & 右側可收合總覽欄
// =========================================================
const detailCardEl = document.getElementById('detail-card');
const detailEyebrowEl = document.getElementById('detail-eyebrow');
const detailTitleEl = document.getElementById('detail-title');
const detailSubtitleEl = document.getElementById('detail-subtitle');
const detailSummaryEl = document.getElementById('detail-summary');
const detailTransitEl = document.getElementById('detail-transit');
const detailItemsEl = document.getElementById('detail-items');
const detailChipsEl = document.getElementById('detail-chips');

let selectedIslandId = null;
let activeCategory = '全部';
let searchQuery = '';

function selectIsland(islandId) {
  const isl = world.islandById.get(islandId);
  if (!isl) return;
  selectedIslandId = islandId;
  world.bounceIsland(islandId);
  const spot = world.landmarkSpots.get(islandId);
  if (spot) world.spawnShockwave(new THREE.Vector3(spot.roofWorld.x, spot.plazaY, spot.roofWorld.z + 0.36), isl.accentColor);

  for (const [id, lbl] of labelObjects.entries()) {
    lbl.btn.classList.toggle('active', id === islandId);
  }

  detailEyebrowEl.textContent = `TILE ${isl.num}・${isl.price}`;
  detailTitleEl.textContent = isl.name;
  detailSubtitleEl.textContent = `${isl.district}｜${isl.subtitle}`;
  detailSummaryEl.textContent = isl.summary;
  detailTransitEl.textContent = `🌉 ${isl.transit}`;

  detailItemsEl.innerHTML = isl.items
    .map(
      (item) => `
      <li>
        <div class="item-top">
          <span class="item-title">${item.title}</span>
          <span class="item-tag">${item.tag}</span>
        </div>
        <div class="item-desc">${item.desc}</div>
      </li>
    `
    )
    .join('');

  const relatedFlows = FLOWS.filter((f) => f.from === islandId || f.to === islandId);
  detailChipsEl.innerHTML =
    relatedFlows.length > 0
      ? relatedFlows.map((f) => `<span class="flow-chip">${f.title}</span>`).join('')
      : `<span class="item-desc">可經由相鄰木橋前往其他島嶼</span>`;

  detailCardEl.classList.remove('hidden');
  detailCardEl.removeAttribute('inert');

  const center = axialToWorld(isl.q, isl.r, isl.elevation + 0.8);
  flyTo(center.clone().add(new THREE.Vector3(4.5, 5.2, 6.8)), center);

  renderSidebar();
}

function closeDetail() {
  selectedIslandId = null;
  detailCardEl.classList.add('hidden');
  detailCardEl.setAttribute('inert', '');
  for (const lbl of labelObjects.values()) {
    lbl.btn.classList.remove('active');
  }
  renderSidebar();
}

document.getElementById('btn-close-detail').addEventListener('click', closeDetail);

document.getElementById('btn-jump-roof').addEventListener('click', () => {
  if (!selectedIslandId || !players[0]) return;
  jumpPlayerToRoof(selectedIslandId);
});

document.getElementById('btn-jump-roof-down').addEventListener('click', () => {
  if (!players[0]) return;
  jumpPlayerToPlaza();
});

document.getElementById('btn-jump-current').addEventListener('click', () => {
  if (!players[0]) return;
  const targetId = players[0].isOnRoof && players[0].onRoofIslandId
    ? players[0].onRoofIslandId
    : ISLANDS[players[0].tileIdx]?.id;
  if (targetId) jumpPlayerToRoof(targetId);
});

jumpDownBtn.addEventListener('click', () => {
  if (!players[0]) return;
  jumpPlayerToPlaza();
});

// 3D 點擊選取 (Raycasting)
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let downX = 0;
let downY = 0;

canvasEl.addEventListener('pointerdown', (e) => {
  downX = e.clientX;
  downY = e.clientY;
});

canvasEl.addEventListener('pointerup', (e) => {
  if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
  const rect = canvasEl.getBoundingClientRect();
  pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(world.interactiveMeshes, false);
  if (hits.length > 0) {
    const islandId = world.resolveIslandId(hits[0].object);
    if (islandId) selectIsland(islandId);
  }
});

// 右側欄渲染
const catPillsEl = document.getElementById('cat-pills');
const sidebarListEl = document.getElementById('sidebar-list');
const searchInputEl = document.getElementById('search-input');

function renderCategoryPills() {
  catPillsEl.innerHTML = CATEGORIES.map(
    (c) => `<button type="button" class="cat-pill ${c === activeCategory ? 'active' : ''}" data-cat="${c}">${c}</button>`
  ).join('');

  catPillsEl.querySelectorAll('.cat-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeCategory = btn.dataset.cat;
      renderCategoryPills();
      renderSidebar();
    });
  });
}

function renderSidebar() {
  const q = searchQuery.trim().toLowerCase();
  const filtered = ISLANDS.filter((isl) => {
    const catOk = activeCategory === '全部' || isl.category === activeCategory;
    const qOk =
      !q ||
      isl.name.toLowerCase().includes(q) ||
      isl.subtitle.toLowerCase().includes(q) ||
      isl.district.toLowerCase().includes(q);
    return catOk && qOk;
  });

  sidebarListEl.innerHTML = filtered
    .map((isl) => {
      const ownerId = ownership.get(isl.id);
      const ownerTag =
        ownerId !== undefined && players[ownerId]
          ? `<span class="owner-badge" style="background:${players[ownerId].color}">${players[ownerId].shortName}</span>`
          : '';
      return `
      <div class="index-card ${isl.id === selectedIslandId ? 'active' : ''}" data-id="${isl.id}">
        <div class="card-top">
          <span class="card-num" style="background:${isl.accentColor}">${isl.num}</span>
          <span class="card-price">${isl.price}・${Math.round(isl.elevation * 100)}m</span>
        </div>
        <div class="card-title">${isl.name}${ownerTag}</div>
        <div class="card-sub">${isl.district}</div>
      </div>
    `;
    })
    .join('');

  sidebarListEl.querySelectorAll('.index-card').forEach((card) => {
    card.addEventListener('click', () => selectIsland(card.dataset.id));
  });
}

searchInputEl.addEventListener('input', (e) => {
  searchQuery = e.target.value;
  renderSidebar();
});

renderCategoryPills();
renderSidebar();

// 收起/展開格子總覽按鈕
const toggleSidebarBtn = document.getElementById('btn-toggle-sidebar');
const sidebarToggleText = document.getElementById('sidebar-toggle-text');
toggleSidebarBtn.addEventListener('click', () => {
  const collapsed = document.body.classList.toggle('sidebar-collapsed');
  sidebarToggleText.textContent = collapsed ? '展開總覽' : '收起總覽';
});

// 日夜時段切換
document.querySelectorAll('[data-time]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-time]').forEach((b) => b.classList.toggle('active', b === btn));
    env.setTimeOfDay(btn.dataset.time);
  });
});

document.getElementById('btn-overview').addEventListener('click', () => {
  closeDetail();
  flyTo(getOverviewPos(), OVERVIEW_TARGET);
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closeDetail();
    flyTo(getOverviewPos(), OVERVIEW_TARGET);
  }
});

// 動畫主迴圈
const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.getElapsedTime();

  if (camGoalPos && camGoalTarget && !isUserDragging) {
    camera.position.lerp(camGoalPos, Math.min(1, dt * 5.0));
    controls.target.lerp(camGoalTarget, Math.min(1, dt * 5.0));
    if (camera.position.distanceTo(camGoalPos) < 0.08) {
      camGoalPos = null;
      camGoalTarget = null;
    }
  }

  if (activeHop) {
    activeHop.t += dt * (activeHop.speed || 2.8);
    const t = Math.min(1, activeHop.t);
    const pos = activeHop.pA.clone().lerp(activeHop.pB, t);
    pos.y += Math.sin(t * Math.PI) * (activeHop.arcHeight || 1.05);
    activeHop.player.token.mesh.position.copy(pos);
    activeHop.player.token.animateWalk(elapsed, 14);
    if (t >= 1) {
      const done = activeHop.onDone;
      activeHop = null;
      done();
    }
  }

  env.update(dt, elapsed);
  world.update(dt, elapsed);

  controls.update();
  renderer.render(scene, camera);
  labelRenderer.render(scene, camera);
}

animate();
