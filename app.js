import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { ISLANDS } from './data.js';
import { createEnvironment } from './environment.js';
import { axialToWorld, createWorld } from './world.js';
import { createChibiWalker } from './characters.js';
import { createAudioEngine } from './audio.js';

const audio = createAudioEngine();
window.__monopolyAudio = audio;

function unlockAudioOnce() {
  audio.unlock();
  document.body.dataset.audioState = audio.getContextState();
}
window.addEventListener('pointerdown', unlockAudioOnce, { once: true, capture: true });
window.addEventListener('keydown', unlockAudioOnce, { once: true, capture: true });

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

const OVERVIEW_TARGET = new THREE.Vector3(1.5, 0.7, 0.3);
const OVERVIEW_DIR = new THREE.Vector3(0.18, 0.62, 0.76).normalize();
function getOverviewPos() {
  const dist = Math.min(54, Math.max(28, 34.5 / Math.max(0.55, camera.aspect)));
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
camera.position.copy(getOverviewPos()).add(new THREE.Vector3(0, 8, 10));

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
  pos.z += 1.55 * (isl.islandScale || 1.0);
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

const worldClockIconEl = document.getElementById('world-clock-icon');
const worldClockTimeEl = document.getElementById('world-clock-time');
const worldClockPhaseEl = document.getElementById('world-clock-phase');

let worldHour = 8;

function applyWorldHour(hour, { playSound = false } = {}) {
  worldHour = ((hour % 24) + 24) % 24;
  env.setWorldHour(worldHour);
  const phase = env.getTimePhase(worldHour);
  const timeStr = `${String(worldHour).padStart(2, '0')}:00`;
  worldClockIconEl.textContent = phase.icon;
  worldClockTimeEl.textContent = timeStr;
  worldClockPhaseEl.textContent = phase.label;
  document.body.dataset.worldHour = String(worldHour);
  audio.setTimeOfDay(phase.key);
  if (playSound) audio.playTimeShift(phase.key);
  return `${phase.icon} ${timeStr}（${phase.label}）`;
}

function advanceWorldHour() {
  return applyWorldHour(worldHour + 1, { playSound: true });
}

window.__advanceWorldHour = advanceWorldHour;
applyWorldHour(8);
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
    id: 'richie',
    name: '里奇',
    enName: 'Rich',
    role: '紅髮黃帽T小富翁・活力衝刺型',
    style: 'richie',
    emoji: '🔴',
    colorHex: '#ef4444',
    bgTint: '#fef9c3',
    badgeBg: 'linear-gradient(135deg, #ef4444, #f97316)',
    portrait2d: './assets/richie_2d.png',
    model3dImage: './assets/char_3d_rich.png',
    model3dViews: {
      front: './assets/char_3d_rich.png',
      side: './assets/char_3d_rich_side.png',
      back: './assets/char_3d_rich_back.png'
    },
    cardArt: './assets/char_card_rich.png',
    skillArt: './assets/rich_skill_cutin.png',
    sfTheme: { c1: '#b91c1c', c2: '#f59e0b', accent: '#fde047' },
    slotPos: { left: 8, top: 3, width: 40, height: 47 },
    skill: {
      name: '黃金大撒幣',
      condition: '付給同一位對手 5 次過路費後即可使用',
      desc: '向對手強制徵收 $1,500 財富回補，並額外獲得 $500 幸運紅包（共 +$2,000）！'
    },
    shirtColor: 0xfcd034,
    pantsColor: 0x3b63b8,
    hatColor: 0xe63b52
  },
  {
    id: 'rocky',
    name: '洛奇',
    enName: 'Rocky',
    role: '藍衣背包探險家・冷靜投資型',
    style: 'rocky',
    emoji: '🔵',
    colorHex: '#0ea5e9',
    bgTint: '#e0f2fe',
    badgeBg: 'linear-gradient(135deg, #0284c7, #06b6d4)',
    portrait2d: './assets/rocky_2d.png',
    model3dImage: './assets/char_3d_rocky.png',
    model3dViews: {
      front: './assets/char_3d_rocky.png',
      side: './assets/char_3d_rocky_side.png',
      back: './assets/char_3d_rocky_back.png'
    },
    cardArt: './assets/char_card_rocky.png',
    skillArt: './assets/rocky_skill_cutin.png',
    sfTheme: { c1: '#0369a1', c2: '#06b6d4', accent: '#67e8f9' },
    slotPos: { left: 52, top: 3, width: 40, height: 47 },
    skill: {
      name: '探險大搶地',
      condition: '付給同一位對手 5 次過路費後即可使用',
      desc: '直接奪取對手最昂貴的 1 座地產改插你的旗幟（若對手無地產則改獲 +$1,800）！'
    },
    shirtColor: 0x2ab3f3,
    pantsColor: 0x4d4f56,
    hatColor: 0xb5651d
  },
  {
    id: 'zimilu',
    name: '紫米露',
    enName: 'ZimiLu',
    role: '紫帽斗篷魔法師・幸運抽卡型',
    style: 'zimilu',
    emoji: '🟣',
    colorHex: '#9333ea',
    bgTint: '#f3e8ff',
    badgeBg: 'linear-gradient(135deg, #7c3aed, #db2777)',
    portrait2d: './assets/zimilu_2d.png',
    model3dImage: './assets/char_3d_zimilu.png',
    model3dViews: {
      front: './assets/char_3d_zimilu.png',
      side: './assets/char_3d_zimilu_side.png',
      back: './assets/char_3d_zimilu_back.png'
    },
    cardArt: './assets/char_card_zimilu.png',
    skillArt: './assets/zimilu_skill_cutin.png',
    sfTheme: { c1: '#4c1d95', c2: '#db2777', accent: '#facc15' },
    slotPos: { left: 5, top: 48, width: 42, height: 49 },
    skill: {
      name: '星光逆轉咒',
      condition: '付給同一位對手 5 次過路費後即可使用',
      desc: '將對手隨機 1 座地產淨化變回空地（鏡頭追蹤收除旗幟！），並從對手吸取 $1,200 魔力金幣！'
    },
    shirtColor: 0x7d4ca8,
    pantsColor: 0x4e4c59,
    hatColor: 0x7b4ca8
  },
  {
    id: 'afu',
    name: '阿福',
    enName: 'Afu',
    role: '綠衣圓滾滾大亨・穩健收租型',
    style: 'afu',
    emoji: '🟢',
    colorHex: '#16a34a',
    bgTint: '#dcfce7',
    badgeBg: 'linear-gradient(135deg, #15803d, #10b981)',
    portrait2d: './assets/afu_2d.png',
    model3dImage: './assets/char_3d_afu.png',
    model3dViews: {
      front: './assets/char_3d_afu.png',
      side: './assets/char_3d_afu_side.png',
      back: './assets/char_3d_afu_back.png'
    },
    cardArt: './assets/char_card_afu.png',
    skillArt: './assets/afu_skill_cutin.png',
    sfTheme: { c1: '#14532d', c2: '#10b981', accent: '#fde047' },
    slotPos: { left: 53, top: 48, width: 42, height: 49 },
    skill: {
      name: '大亨免租盾',
      condition: '付給同一位對手 5 次過路費後即可使用',
      desc: '立即獲得 $1,000 補償金，並啟動「接下來 3 次踩到對手地產完全免付過路費」護盾！'
    },
    shirtColor: 0x47a45b,
    pantsColor: 0x7c5838,
    hatColor: 0x8c6244
  }
];

const WIN_LOSE_SPRITE_MAP = {
  richie_rocky: [0, 0],
  rocky_richie: [1, 0],
  richie_zimilu: [2, 0],
  zimilu_richie: [3, 0],
  richie_afu: [0, 1],
  afu_richie: [1, 1],
  rocky_zimilu: [2, 1],
  zimilu_rocky: [3, 1],
  rocky_afu: [0, 2],
  afu_rocky: [1, 2],
  zimilu_afu: [2, 2],
  afu_zimilu: [3, 2]
};

let selectedCharIdx = 0;
let selectedGameMode = 'quick20'; // 'quick20' | 'endurance'
let remainingSeconds = 20 * 60;
let timerInterval = null;

const titleScreenEl = document.getElementById('title-screen');
const titleFlashEl = document.getElementById('title-transition-flash');
const introOverlayEl = document.getElementById('intro-overlay');
const charOverlayEl = document.getElementById('char-select-overlay');
const charEntitiesEl = document.getElementById('char-entities');
const charSelectedInfoEl = document.getElementById('char-selected-info');
const startGameBtn = document.getElementById('btn-start-game');
const gameTimerPillEl = document.getElementById('game-timer-pill');

let titleDismissed = false;
function enterFromTitleScreen() {
  if (titleDismissed || !titleScreenEl) return;
  titleDismissed = true;
  audio.unlock();
  document.body.dataset.audioState = audio.getContextState();
  audio.playGameStart();

  titleScreenEl.classList.add('leaving');
  if (titleFlashEl) titleFlashEl.classList.add('active');
  flyTo(getOverviewPos(), OVERVIEW_TARGET);

  setTimeout(() => {
    introOverlayEl.classList.remove('hidden');
  }, 280);

  setTimeout(() => {
    titleScreenEl.style.display = 'none';
    if (titleFlashEl) titleFlashEl.classList.remove('active');
  }, 700);
}

if (titleScreenEl) {
  titleScreenEl.addEventListener('click', enterFromTitleScreen);
}

window.addEventListener('keydown', (e) => {
  if (!titleDismissed && (e.code === 'Space' || e.key === ' ' || e.key === 'Enter')) {
    e.preventDefault();
    enterFromTitleScreen();
  }
});

document.querySelectorAll('.mode-card').forEach((card) => {
  card.addEventListener('click', () => {
    audio.unlock();
    audio.playUiClick();
    selectedGameMode = card.dataset.mode;
    document.querySelectorAll('.mode-card').forEach((c) => c.classList.toggle('selected', c === card));
  });
});

document.getElementById('btn-go-char-select').addEventListener('click', () => {
  audio.unlock();
  audio.playUiClick();
  introOverlayEl.classList.add('hidden');
  charOverlayEl.classList.remove('hidden');
});

document.getElementById('btn-back-intro').addEventListener('click', () => {
  audio.playUiClick();
  charOverlayEl.classList.add('hidden');
  introOverlayEl.classList.remove('hidden');
});

function renderCharSelect() {
  charEntitiesEl.innerHTML = CHARACTER_ROSTER.map((c, idx) => {
    const pos = c.slotPos;
    const isSel = idx === selectedCharIdx;
    return `
      <button
        type="button"
        class="char-entity ${isSel ? 'active' : ''}"
        data-cidx="${idx}"
        aria-label="選擇 ${c.name} ${c.enName}"
        style="left:${pos.left}%; top:${pos.top}%; width:${pos.width}%; height:${pos.height}%; --char-glow:${c.colorHex};"
      >
        <span class="char-entity-aura" aria-hidden="true"></span>
        <img class="char-entity-sprite" src="${c.cardArt}" alt="${c.name}" />
        <span class="char-entity-nameplate" style="--badge-bg:${c.badgeBg}">
          <span>${c.name}</span>
          <small>${c.enName}</small>
        </span>
        <span class="char-entity-check" aria-hidden="true">✓</span>
      </button>
    `;
  }).join('');

  const sel = CHARACTER_ROSTER[selectedCharIdx];
  charSelectedInfoEl.innerHTML = `
    <div class="char-info-avatar" style="background:${sel.bgTint}">
      <img class="char-preview-img" src="${sel.portrait2d}" alt="${sel.name} 頭像" />
    </div>
    <div style="flex:1; min-width:0;">
      <div class="char-name-row">
        <span class="char-name">${sel.emoji} ${sel.name}</span>
        <span class="char-en-name">${sel.enName}</span>
        <span class="char-role">${sel.role}</span>
      </div>
      <div class="char-skill-box">
        <div class="char-skill-header">
          <span>⚡ 專屬技能：${sel.skill.name}</span>
          <span class="char-skill-cond">🔓 ${sel.skill.condition}</span>
        </div>
        <div>${sel.skill.desc}</div>
      </div>
    </div>
  `;

  charEntitiesEl.querySelectorAll('.char-entity').forEach((btn) => {
    btn.addEventListener('click', () => {
      audio.unlock();
      audio.playUiClick();
      selectedCharIdx = Number(btn.dataset.cidx);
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
const p2SkillChipEl = document.getElementById('p2-skill-chip');
const inflationPillEl = document.getElementById('inflation-pill');
const diceDockEl = document.getElementById('dice-dock');
const rollDiceBtn = document.getElementById('btn-roll-dice');
const useSkillBtn = document.getElementById('btn-use-skill');
const skillBtnLabelEl = document.getElementById('skill-btn-label');
const skillChargePillEl = document.getElementById('skill-charge-pill');
const skillFxOverlayEl = document.getElementById('skill-fx-overlay');
const skillFxBadgeEl = document.getElementById('skill-fx-badge');
const skillFxAvatarEl = document.getElementById('skill-fx-avatar');
const skillFxCasterEl = document.getElementById('skill-fx-caster');
const skillFxTitleEl = document.getElementById('skill-fx-title');
const skillFxDescEl = document.getElementById('skill-fx-desc');
const inflationOverlayEl = document.getElementById('inflation-fx-overlay');
const inflationCashReadoutEl = document.getElementById('inflation-cash-readout');
const closeInflationFxBtn = document.getElementById('btn-close-inflation-fx');
const jumpCurrentBtn = document.getElementById('btn-jump-current');
const jumpDownBtn = document.getElementById('btn-jump-down');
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
let inflationActive = false;
let pendingAfterInflation = null;

function getPriceMultiplier() {
  return inflationActive ? 2 : 1;
}

function getEffectiveCost(isl) {
  return (isl?.cost || 0) * getPriceMultiplier();
}

function getEffectiveToll(isl) {
  return Math.round(getEffectiveCost(isl) * 0.35);
}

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
    obj.position.set(0, 1.58, 0);
    obj.visible = false;
    tokenMesh.add(obj);
    return { wrapper, textEl: span, obj };
  }

  const t1 = createChibiWalker({
    shirtColor: c1.shirtColor,
    colorHex: c1.colorHex,
    pantsColor: c1.pantsColor,
    hatColor: c1.hatColor,
    style: c1.style,
    model3dImage: c1.model3dImage,
    model3dViews: c1.model3dViews,
    name: 'P1'
  });
  const t2 = createChibiWalker({
    shirtColor: c2.shirtColor,
    colorHex: c2.colorHex,
    pantsColor: c2.pantsColor,
    hatColor: c2.hatColor,
    style: c2.style,
    model3dImage: c2.model3dImage,
    model3dViews: c2.model3dViews,
    name: 'P2'
  });

  players = [
    {
      id: 0,
      charId: c1.id,
      charName: c1.name,
      charEnName: c1.enName,
      name: `你 (${c1.name})`,
      shortName: '你',
      color: c1.colorHex,
      isAI: false,
      money: 5000,
      tileIdx: 0,
      skipTurn: false,
      isOnRoof: false,
      onRoofIslandId: null,
      tollPaidByTarget: {},
      skillReady: false,
      skillTargetId: null,
      skillHoldTurns: 0,
      freeRentShields: 0,
      skill: c1.skill,
      portrait2d: c1.portrait2d,
      cardArt: c1.cardArt,
      skillArt: c1.skillArt,
      sfTheme: c1.sfTheme,
      token: t1,
      charPreviewUrl: c1.portrait2d,
      bubble: attachMovingBubble(t1.mesh, c1.portrait2d),
      offset: new THREE.Vector3(-0.48, 0, 1.05)
    },
    {
      id: 1,
      charId: c2.id,
      charName: c2.name,
      charEnName: c2.enName,
      name: `電腦 (${c2.name})`,
      shortName: '電腦',
      color: c2.colorHex,
      isAI: true,
      money: 5000,
      tileIdx: 0,
      skipTurn: false,
      tollPaidByTarget: {},
      skillReady: false,
      skillTargetId: null,
      skillHoldTurns: 0,
      freeRentShields: 0,
      skill: c2.skill,
      portrait2d: c2.portrait2d,
      cardArt: c2.cardArt,
      skillArt: c2.skillArt,
      sfTheme: c2.sfTheme,
      token: t2,
      charPreviewUrl: c2.portrait2d,
      bubble: attachMovingBubble(t2.mesh, c2.portrait2d),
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
  const isP1Turn = gameStarted && !isAnimatingMove && currentTurn === 0 && !gameOver;
  rollDiceBtn.disabled = !isP1Turn;
  if (diceDockEl) diceDockEl.classList.toggle('player-turn', isP1Turn);
  if (players[0]) {
    jumpCurrentBtn.textContent = players[0].isOnRoof ? '🦘 在屋頂跳跳！' : '🦘 跳上屋頂';
    jumpDownBtn.style.display = players[0].isOnRoof ? 'inline-flex' : 'none';

    const p1 = players[0];
    const maxTolls = Math.min(5, Math.max(0, ...Object.values(p1.tollPaidByTarget || {})));
    const readyNow = p1.skillReady;
    useSkillBtn.disabled = !(readyNow && isP1Turn);
    useSkillBtn.classList.toggle('ready', readyNow);
    useSkillBtn.classList.toggle('locked', !readyNow);
    skillBtnLabelEl.textContent = readyNow ? p1.skill.name : '必殺技能';
    skillChargePillEl.textContent = readyNow ? 'MAX!' : `${maxTolls}/5`;
    useSkillBtn.title = `${p1.skill.name}（${p1.skill.condition}）：${p1.skill.desc}`;
  }
  if (players[1] && p2SkillChipEl) {
    const p2 = players[1];
    const p2Tolls = Math.min(5, Math.max(0, ...Object.values(p2.tollPaidByTarget || {})));
    p2SkillChipEl.textContent = p2.skillReady ? '⚡MAX!' : `⚡${p2Tolls}/5`;
    p2SkillChipEl.classList.toggle('ready', !!p2.skillReady);
  }
  if (inflationPillEl) {
    inflationPillEl.classList.toggle('hidden', !inflationActive);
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
const settlementArtWrapEl = document.getElementById('settlement-art-wrap');
const settlementArtSpriteEl = document.getElementById('settlement-art-sprite');
const settlementGridEl = document.getElementById('settlement-grid');

document.getElementById('btn-settle-reselect').addEventListener('click', () => {
  audio.playUiClick();
  settlementOverlayEl.classList.add('hidden');
  introOverlayEl.classList.remove('hidden');
});

document.getElementById('btn-settle-replay').addEventListener('click', () => {
  audio.playUiClick();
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
  const propSum = getOwnedIslands(player).reduce((sum, isl) => sum + getEffectiveCost(isl), 0);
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
  audio.playGameOver(winnerId === 0 ? 'win' : winnerId === 1 ? 'lose' : 'draw');
  settlementTitleEl.textContent = titleText;
  settlementReasonEl.textContent = reasonText;

  if (winnerId !== -1 && players[0] && players[1]) {
    const winner = players[winnerId];
    const loser = players[1 - winnerId];
    const coords = WIN_LOSE_SPRITE_MAP[`${winner.charId}_${loser.charId}`];
    if (coords) {
      settlementArtWrapEl.style.display = 'block';
      settlementArtSpriteEl.style.backgroundPosition = `${(coords[0] / 3) * 100}% ${(coords[1] / 2) * 100}%`;
    } else {
      settlementArtWrapEl.style.display = 'none';
    }
  } else {
    settlementArtWrapEl.style.display = 'none';
  }

  settlementGridEl.innerHTML = players
    .map((p) => {
      const owned = getOwnedIslands(p);
      const propVal = owned.reduce((s, isl) => s + getEffectiveCost(isl), 0);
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
  isAnimatingMove = false;
  inflationActive = false;
  pendingAfterInflation = null;
  pendingPurifyIsland = null;
  pendingAfterSkillComplete = null;
  skillFxOverlayEl.classList.add('hidden');
  inflationOverlayEl.classList.add('hidden');
  if (inflationPillEl) inflationPillEl.classList.add('hidden');
  currentTurn = 0;
  ownership.clear();
  ISLANDS.forEach((isl) => world.setIslandOwner(isl.id, null));
  applyWorldHour(8);
  initPlayersWithSelection();
  updateGameHUD('輪到你擲骰子！');
  focusOnPlayer(players[0]);

  clearInterval(timerInterval);
  if (selectedGameMode === 'quick20') {
    remainingSeconds = 20 * 60;
    gameTimerPillEl.style.display = 'inline-block';
    gameTimerPillEl.textContent = `⏱️ ${formatMMSS(remainingSeconds)}`;
    timerInterval = setInterval(() => {
      if (!gameStarted || gameOver) return;
      remainingSeconds = Math.max(0, remainingSeconds - 1);
      gameTimerPillEl.textContent = `⏱️ ${formatMMSS(remainingSeconds)}`;
      if (remainingSeconds <= 0) {
        finishGameWithResult('⏱️ 快速賽 20 分鐘時間到！');
      }
    }, 1000);
  } else {
    gameTimerPillEl.style.display = 'none';
  }
}

startGameBtn.addEventListener('click', () => {
  audio.unlock();
  audio.playGameStart();
  charOverlayEl.classList.add('hidden');
  startNewGame();
});

function checkInflationTrigger(onAfter) {
  if (inflationActive || gameOver || !players[0] || !players[1]) return false;
  if (players[0].money < 20000 || players[1].money < 20000) return false;

  inflationActive = true;
  isAnimatingMove = true;
  pendingAfterInflation = onAfter || null;

  if (inflationPillEl) inflationPillEl.classList.remove('hidden');
  inflationCashReadoutEl.textContent = `雙方現金皆已達 $20,000 以上（你 $${players[0].money.toLocaleString()}｜對手 $${players[1].money.toLocaleString()}）！`;
  audio.playInflationAlert();
  showToast('📈 通貨膨脹爆發！全島地價與過路費全面上漲 2 倍！');

  inflationOverlayEl.classList.add('hidden');
  void inflationOverlayEl.offsetWidth;
  inflationOverlayEl.classList.remove('hidden');
  updateGameHUD('📈 觸發通貨膨脹！所有物價與過路費 ×2！');
  return true;
}

closeInflationFxBtn.addEventListener('click', () => {
  audio.playUiClick();
  inflationOverlayEl.classList.add('hidden');
  const cb = pendingAfterInflation;
  pendingAfterInflation = null;
  isAnimatingMove = false;
  updateGameHUD();
  if (cb) cb();
});

function hasOpponentPropertyAhead(player, opp, stepsAhead = 6) {
  for (let s = 1; s <= stepsAhead; s++) {
    const isl = ISLANDS[(player.tileIdx + s) % ISLANDS.length];
    if (isl && ownership.get(isl.id) === opp.id) return true;
  }
  return false;
}

function shouldAICastSkill(ai, human) {
  if (!ai || !ai.skillReady) return false;
  if (ai.money < 1400) return true;
  if (selectedGameMode === 'quick20' && remainingSeconds <= 180) return true;
  if (inflationActive) return true;
  if ((ai.skillHoldTurns || 0) >= 3) return true;

  if (ai.charId === 'richie') {
    return human.money >= 1200 || ai.money < 2000;
  }
  if (ai.charId === 'rocky') {
    const humanOwned = getOwnedIslands(human);
    const maxVal = humanOwned.reduce((mx, isl) => Math.max(mx, getEffectiveCost(isl)), 0);
    return (humanOwned.length >= 1 && (maxVal >= 1000 || humanOwned.length >= 2)) || ai.money < 1500;
  }
  if (ai.charId === 'zimilu') {
    const humanOwned = getOwnedIslands(human);
    return (humanOwned.length >= 1 && human.money >= 800) || humanOwned.length >= 2 || ai.money < 1500;
  }
  return getOwnedIslands(human).length >= 2 || hasOpponentPropertyAhead(ai, human, 6) || ai.money < 1800;
}

function endTurn() {
  if (players[0].money < 0 || players[1].money < 0) {
    finishGameWithResult(selectedGameMode === 'endurance' ? '💸 持久賽結束！有玩家破產啦！' : '💸 有玩家破產啦！');
    return;
  }

  if (checkInflationTrigger(() => endTurn())) {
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

  if (nextP.isAI) {
    if (nextP.skillReady && shouldAICastSkill(nextP, players[0])) {
      updateGameHUD(`🚨 ${nextP.name} 判斷時機成熟・發動「${nextP.skill.name}」！`);
      showToast(`🚨 注意！${nextP.name} 準備釋放必殺技「${nextP.skill.name}」！`);
      setTimeout(() => {
        castCharacterSkill(1, () => {
          setTimeout(() => rollDiceAndMove(), 650);
        });
      }, 700);
      return;
    }
    if (nextP.skillReady) {
      nextP.skillHoldTurns = (nextP.skillHoldTurns || 0) + 1;
    }
    updateGameHUD('🤖 電腦思考擲骰中…');
    setTimeout(() => rollDiceAndMove(), 950);
    return;
  }

  updateGameHUD('輪到你擲骰子！');
}

let activeHop = null;

const moveStepBannerEl = document.getElementById('move-step-banner');
const moveStepAvatarEl = document.getElementById('move-step-avatar');
const moveStepNameEl = document.getElementById('move-step-name');
const moveStepTextEl = document.getElementById('move-step-text');

function setMovingBubble(player, visible, text = '') {
  if (player && player.bubble) {
    player.bubble.obj.visible = visible;
    player.bubble.wrapper.style.display = visible ? 'block' : 'none';
    if (text) player.bubble.textEl.textContent = text;
  }
  if (visible && player) {
    moveStepAvatarEl.src = player.charPreviewUrl || '';
    moveStepNameEl.textContent = player.name;
    moveStepBannerEl.style.borderColor = player.color || '#111111';
    moveStepTextEl.textContent = text;
    moveStepBannerEl.classList.remove('hidden');
  } else {
    moveStepBannerEl.classList.add('hidden');
  }
}

function animateSteps(player, steps, onFinish, stepCounter = 0) {
  if (steps <= 0) {
    setMovingBubble(player, false);
    onFinish();
    return;
  }
  setMovingBubble(player, true, `剩 ${steps} 步 💨`);
  audio.playHop(stepCounter);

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
        const newTimeLabel = advanceWorldHour();
        audio.playPassGo();
        updateGameHUD(`${player.name} 通過起點 +$2,000！世界時間 ${newTimeLabel}`);
        showToast(`🎉 ${player.name} 踩到起點！+$2,000｜⏰ ${newTimeLabel}`);
        world.spawnBurst(pB.clone().add(new THREE.Vector3(0, 1.0, 0)), [0xffe600, 0xfacc15, 0xffffff], 24);
      }
      animateSteps(player, steps - 1, onFinish, stepCounter + 1);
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

  audio.playJumpRoof();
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
      audio.playRoofLand();
      updateGameHUD(`🦘 你跳上了「${isl.name}」屋頂！`);
      world.bounceIsland(isl.id);
      world.spawnBurst(pB, [0xffe600, 0xff2e4c, 0x00d4ff], 22);
      world.spawnShockwave(pB, 0xffe600);
      showToast(`🦘 BOING! 你跳上了「${isl.name}」建築物！`);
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

  audio.playJumpDown();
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
    }
  };
}

function handleLanding(player) {
  const isl = ISLANDS[player.tileIdx];
  focusOnPlayer(player);

  if (isl.id === 'volcano_spa') {
    audio.playVolcanoBoom();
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
      const newTimeLabel = advanceWorldHour();
      const startIsl = ISLANDS[0];
      player.token.mesh.position.copy(axialToWorld(startIsl.q, startIsl.r, startIsl.elevation + 0.2)).add(player.offset);
      world.bounceIsland(startIsl.id);
      world.spawnBurst(player.token.mesh.position.clone().add(new THREE.Vector3(0, 0.8, 0)), [0xffe600, 0xff7b00, 0xffffff], 24);
      updateGameHUD(`${player.name} 回到起點 +$2,000！世界時間 ${newTimeLabel}`);
      focusOnPlayer(player);
      setTimeout(endTurn, 850);
    }, 800);
    return;
  }

  if (isl.id === 'jail_fort') {
    audio.playJailBonk();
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
    audio.playChanceCard(card.delta >= 0);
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
    const effectiveCost = getEffectiveCost(isl);
    if (ownerId === undefined) {
      if (player.isAI) {
        if (player.money >= effectiveCost + 400) {
          player.money -= effectiveCost;
          ownership.set(isl.id, player.id);
          world.setIslandOwner(isl.id, player.color);
          audio.playBuyProperty();
          updateGameHUD(`電腦買下 ${isl.name}（$${effectiveCost.toLocaleString()}）！`);
        } else {
          updateGameHUD(`電腦略過購買 ${isl.name}`);
        }
        setTimeout(endTurn, 900);
      } else if (player.money >= effectiveCost) {
        showModal({
          badge: `🏝️ 空地・$${effectiveCost.toLocaleString()}${inflationActive ? ' (📈通膨×2)' : ''}`,
          title: `要買下「${isl.name}」嗎？`,
          desc: `${isl.summary}（過路費為地價 35%，目前餘額 $${player.money.toLocaleString()}${inflationActive ? '｜通膨 2 倍中' : ''}）`,
          buttons: [
            {
              label: `🏠 購買 ($${effectiveCost.toLocaleString()})`,
              primary: true,
              onClick: () => {
                player.money -= effectiveCost;
                ownership.set(isl.id, player.id);
                world.setIslandOwner(isl.id, player.color);
                audio.playBuyProperty();
                const spot = world.landmarkSpots.get(isl.id);
                if (spot) world.spawnBurst(spot.roofWorld, [0xff2e4c, 0xffe600, 0x00d4ff], 22);
                updateGameHUD(`成功買下 ${isl.name}！`);
                endTurn();
              }
            },
            { label: '先不要', primary: false, onClick: () => { audio.playUiClick(); endTurn(); } }
          ]
        });
      } else {
        audio.playPayRent();
        const shortage = Math.max(0, effectiveCost - player.money);
        updateGameHUD(`資金不足購買 ${isl.name}`);
        showToast(`💸 資產不足！購買「${isl.name}」還差 $${shortage.toLocaleString()}`);
        showModal({
          badge: `💸 資產不足・$${effectiveCost.toLocaleString()}${inflationActive ? ' (📈通膨×2)' : ''}`,
          title: `資產不夠，無法購買「${isl.name}」！`,
          desc: `地產價格 $${effectiveCost.toLocaleString()}${inflationActive ? '（通膨 2 倍）' : ''}，你目前僅有 $${player.money.toLocaleString()}，還差 $${shortage.toLocaleString()} 才能購買這座島嶼。`,
          buttons: [
            {
              label: '😅 知道了，下次再買',
              primary: true,
              onClick: () => {
                audio.playUiClick();
                endTurn();
              }
            }
          ]
        });
      }
      return;
    } else if (ownerId !== player.id) {
      const owner = players[ownerId];
      if (player.freeRentShields > 0) {
        player.freeRentShields -= 1;
        audio.playSkillReady();
        showToast(`🛡️ 大亨免租盾發動！免付 ${owner.shortName} 過路費（剩 ${player.freeRentShields} 次）`);
        updateGameHUD(`${player.name} 免疫過路費！`);
        setTimeout(endTurn, 900);
        return;
      }

      const toll = getEffectiveToll(isl);
      player.money -= toll;
      owner.money += toll;
      player.tollPaidByTarget[ownerId] = (player.tollPaidByTarget[ownerId] || 0) + 1;
      const paidCount = player.tollPaidByTarget[ownerId];
      let unlockedNow = false;
      if (paidCount >= 5 && !player.skillReady) {
        player.skillReady = true;
        player.skillTargetId = ownerId;
        unlockedNow = true;
      }

      updateGameHUD(`${player.name} 付過路費 $${toll.toLocaleString()}！`);
      showToast(
        unlockedNow
          ? `⚡ ${player.shortName} 付滿 5 次過路費！必殺技「${player.skill.name}」已解鎖！`
          : `💸 ${player.shortName} 付給 ${owner.shortName} $${toll.toLocaleString()} 過路費！（${Math.min(5, paidCount)}/5）`
      );

      const isPlayerPaying = player.id === 0;
      if (unlockedNow) audio.playSkillReady();
      else if (isPlayerPaying) audio.playPayRent();
      else audio.playReceiveRent();
      showModal({
        badge: isPlayerPaying
          ? `💸 支付過路費通知${inflationActive ? '・📈通膨×2' : ''}`
          : `💰 收取過路費通知${inflationActive ? '・📈通膨×2' : ''}`,
        title: isPlayerPaying
          ? `踩到 ${owner.name} 的「${isl.name}」！`
          : `${player.name} 踩到你的「${isl.name}」！`,
        desc: isPlayerPaying
          ? `必須支付 35% 過路費 $${toll.toLocaleString()}${inflationActive ? '（通膨 2 倍）' : ''} 給 ${owner.name}！（目前餘額 $${player.money.toLocaleString()}｜累計繳納 ${paidCount}/5 次${unlockedNow ? '，⚡ 必殺技已就緒！' : ''}）`
          : `對方支付給你 $${toll.toLocaleString()}${inflationActive ? '（通膨 2 倍）' : ''} 過路費！（你目前餘額 $${owner.money.toLocaleString()}）`,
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
  audio.playDiceRoll(800);

  // 旋轉 800ms 後停在擲出的點數
  setTimeout(() => {
    diceCubeEl.classList.remove('rolling');
    diceCubeEl.style.transform = DICE_FACE_ROTATIONS[dice];
    diceResultBadgeEl.textContent = `💥 ${player.shortName} 骰出 ${dice} 點！`;
    audio.playDiceResult(dice);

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

const closeSkillFxBtn = document.getElementById('btn-close-skill-fx');
let pendingPurifyIsland = null;
let pendingAfterSkillComplete = null;
let pendingSkillCasterIdx = 0;

function castCharacterSkill(casterIdx = 0, onAfterSkillComplete = null) {
  const caster = players[casterIdx];
  const opp = players[1 - casterIdx];
  if (!gameStarted || gameOver || !caster || !opp || !caster.skillReady) {
    return;
  }

  const targetId = caster.skillTargetId ?? opp.id;
  caster.tollPaidByTarget[targetId] = 0;
  caster.skillReady = false;
  caster.skillTargetId = null;
  caster.skillHoldTurns = 0;
  pendingPurifyIsland = null;
  pendingAfterSkillComplete = onAfterSkillComplete;
  pendingSkillCasterIdx = casterIdx;
  isAnimatingMove = true;

  let resultText = caster.skill.desc;
  if (caster.charId === 'richie') {
    const steal = Math.min(1500, Math.max(0, opp.money));
    opp.money -= steal;
    caster.money += steal + 500;
    resultText = `${caster.shortName}強勢徵收${opp.shortName} $${steal.toLocaleString()} 並獲得 +$500 幸運紅包（實得 +$${(steal + 500).toLocaleString()}）！`;
  } else if (caster.charId === 'rocky') {
    const oppOwned = getOwnedIslands(opp).sort((a, b) => getEffectiveCost(b) - getEffectiveCost(a));
    if (oppOwned.length > 0) {
      const seized = oppOwned[0];
      ownership.set(seized.id, caster.id);
      world.setIslandOwner(seized.id, caster.color);
      world.bounceIsland(seized.id);
      resultText = `${caster.shortName}成功搶下${opp.shortName}最昂貴的「${seized.name}」（現值 $${getEffectiveCost(seized).toLocaleString()}）並插上旗幟！`;
    } else {
      caster.money += 1800;
      resultText = `${opp.shortName}目前尚無地產，改為發現隱藏寶藏，直接獲得 +$1,800！`;
    }
  } else if (caster.charId === 'zimilu') {
    const oppOwned = getOwnedIslands(opp);
    const drain = Math.min(1200, Math.max(0, opp.money));
    opp.money -= drain;
    caster.money += drain;
    if (oppOwned.length > 0) {
      const targetIsl = oppOwned[Math.floor(Math.random() * oppOwned.length)];
      pendingPurifyIsland = targetIsl;
      resultText = `施展星光逆轉咒！吸取${opp.shortName} $${drain.toLocaleString()} 魔力金幣，並鎖定淨化「${targetIsl.name}」的旗幟！`;
    } else {
      resultText = `吸取了${opp.shortName} $${drain.toLocaleString()} 魔力金幣！（對方目前尚無地產）`;
    }
  } else {
    caster.money += 1000;
    caster.freeRentShields += 3;
    resultText = `立即獲得 +$1,000 補償金，並啟動 ${caster.freeRentShields} 次免付過路費護盾！`;
  }

  audio.playSkillActivate();
  const isl = ISLANDS[caster.tileIdx];
  const burstPos = axialToWorld(isl.q, isl.r, isl.elevation + 0.9);
  world.bounceIsland(isl.id);
  world.spawnBurst(burstPos, [0xffe600, 0xff2e93, 0x06b6d4], 32);
  world.spawnShockwave(axialToWorld(isl.q, isl.r, isl.elevation + 0.2), caster.isAI ? 0xef4444 : 0xff2e93);

  const theme = caster.sfTheme || { c1: '#4c1d95', c2: '#db2777', accent: '#facc15' };
  skillFxOverlayEl.style.setProperty('--sf-c1', theme.c1);
  skillFxOverlayEl.style.setProperty('--sf-c2', theme.c2);
  skillFxOverlayEl.style.setProperty('--sf-accent', theme.accent);
  skillFxOverlayEl.classList.toggle('enemy-cast', !!caster.isAI);
  if (skillFxBadgeEl) {
    skillFxBadgeEl.textContent = caster.isAI
      ? '🚨 ENEMY SUPER ART !!・對手必殺技來襲！'
      : '⚡ SUPER ART !!・我方專屬必殺技發動';
  }

  skillFxAvatarEl.src = caster.skillArt || caster.cardArt || caster.portrait2d;
  skillFxCasterEl.textContent = `${caster.name}・${caster.charEnName}`;
  skillFxTitleEl.textContent = `⚡ ${caster.skill.name}`;
  skillFxDescEl.textContent = resultText;
  if (pendingPurifyIsland) {
    closeSkillFxBtn.textContent = caster.isAI ? '😱 觀看對手星光收旗！' : '🔮 觀看星光收旗！';
  } else {
    closeSkillFxBtn.textContent = caster.isAI ? '⚡ 接招！繼續對決' : '✨ 太帥啦！繼續冒險';
  }

  skillFxOverlayEl.classList.add('hidden');
  void skillFxOverlayEl.offsetWidth;
  skillFxOverlayEl.classList.remove('hidden');
  updateGameHUD(`⚡ ${caster.name} 發動必殺技「${caster.skill.name}」！`);
}

function finishSkillFlow() {
  const afterCb = pendingAfterSkillComplete;
  pendingAfterSkillComplete = null;
  if (checkInflationTrigger(() => {
    if (afterCb) afterCb();
    else updateGameHUD();
  })) {
    return;
  }
  isAnimatingMove = false;
  updateGameHUD();
  if (afterCb) afterCb();
}

useSkillBtn.addEventListener('click', () => {
  if (!isAnimatingMove && currentTurn === 0 && players[0]?.skillReady) {
    castCharacterSkill(0, () => updateGameHUD('輪到你擲骰子！'));
  }
});

closeSkillFxBtn.addEventListener('click', () => {
  audio.playUiClick();
  skillFxOverlayEl.classList.add('hidden');
  const caster = players[pendingSkillCasterIdx] || players[0];

  if (pendingPurifyIsland) {
    const targetIsl = pendingPurifyIsland;
    pendingPurifyIsland = null;
    const flagPos = world.getFlagWorldPos(targetIsl.id);
    flyTo(
      flagPos.clone().add(new THREE.Vector3(3.1, 3.4, 4.4)),
      flagPos.clone().add(new THREE.Vector3(0, 0.55, 0))
    );
    updateGameHUD(`🔮 鏡頭鎖定「${targetIsl.name}」・星光收旗中…`);
    showToast(`🔮 ${caster.charName} 的星光逆轉咒命中！正在收掉「${targetIsl.name}」旗幟…`);

    setTimeout(() => {
      audio.playFlagVanish();
      world.animateRemoveIslandOwner(targetIsl.id, () => {
        ownership.delete(targetIsl.id);
        updateGameHUD(`✨ 「${targetIsl.name}」旗幟已收除！變回空地！`);
        showToast(`✨ 「${targetIsl.name}」已被 ${caster.charName} 淨化回空地！`);
        setTimeout(() => {
          if (caster) focusOnPlayer(caster);
          finishSkillFlow();
        }, 800);
      });
    }, 650);
  } else {
    finishSkillFlow();
  }
});

window.__debugFillSkill = () => {
  if (!players[0]) return;
  if (players[1] && getOwnedIslands(players[1]).length === 0) {
    ownership.set('candy_town', 1);
    world.setIslandOwner('candy_town', players[1].color);
  }
  players[0].tollPaidByTarget[1] = 5;
  players[0].skillReady = true;
  players[0].skillTargetId = 1;
  audio.playSkillReady();
  updateGameHUD(`⚡ 必殺技「${players[0].skill.name}」已就緒！`);
};

window.__debugTriggerAISkill = () => {
  if (!players[0] || !players[1] || isAnimatingMove) return;
  if (getOwnedIslands(players[0]).length === 0) {
    ownership.set('candy_town', 0);
    world.setIslandOwner('candy_town', players[0].color);
  }
  players[1].tollPaidByTarget[0] = 5;
  players[1].skillReady = true;
  players[1].skillTargetId = 0;
  players[1].skillHoldTurns = 3;
  currentTurn = 0;
  endTurn();
};

window.__debugTriggerInflation = () => {
  if (!players[0] || !players[1]) return;
  inflationActive = false;
  players[0].money = 22000;
  players[1].money = 5000;
  window.__lastSingleHighRejected = !checkInflationTrigger();
  players[0].money = 22000;
  players[1].money = 20500;
  checkInflationTrigger(() => updateGameHUD('📈 通貨膨脹生效中（所有價格 ×2）！'));
};

window.__debugTestInflatedBuy = () => {
  if (!players[0] || isAnimatingMove) return;
  const targetIsl = ISLANDS[1];
  ownership.delete(targetIsl.id);
  world.setIslandOwner(targetIsl.id, null);
  players[0].money = 15000;
  players[0].tileIdx = 1;
  const pPos = axialToWorld(targetIsl.q, targetIsl.r, targetIsl.elevation + 0.2).add(players[0].offset);
  players[0].token.mesh.position.copy(pPos);
  currentTurn = 0;
  handleLanding(players[0]);
};

window.__debugLowCashBuy = () => {
  if (!players[0] || isAnimatingMove) return;
  const targetIsl = ISLANDS[1];
  players[0].money = 200;
  ownership.delete(targetIsl.id);
  world.setIslandOwner(targetIsl.id, null);
  players[0].tileIdx = 1;
  const pPos = axialToWorld(targetIsl.q, targetIsl.r, targetIsl.elevation + 0.2).add(players[0].offset);
  players[0].token.mesh.position.copy(pPos);
  currentTurn = 0;
  handleLanding(players[0]);
};

window.__debugEndGame = (winnerIdx = 0) => {
  if (!players[0] || !players[1]) return;
  if (winnerIdx === 0) {
    players[0].money = 8800;
    players[1].money = 1200;
  } else {
    players[0].money = -200;
    players[1].money = 6400;
  }
  finishGameWithResult('🏆 測試結算畫面展示');
};

let debugViewStep = 0;
window.__debugRotateTokens = () => {
  if (!players.length) return;
  debugViewStep = (debugViewStep + 1) % 4;
  const offsets = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
  const worldPos = new THREE.Vector3();
  players.forEach((p) => {
    p.token.mesh.getWorldPosition(worldPos);
    const yawToCam = Math.atan2(camera.position.x - worldPos.x, camera.position.z - worldPos.z);
    p.token.mesh.rotation.y = yawToCam + offsets[debugViewStep];
    if (p.token.faceCamera) p.token.faceCamera(camera);
  });
};

if (location.hostname === '127.0.0.1' || location.hostname === 'localhost') {
  window.addEventListener('keydown', (e) => {
    if (e.altKey && e.shiftKey && e.code === 'KeyS') window.__debugFillSkill();
    if (e.altKey && e.shiftKey && e.code === 'KeyW') window.__debugEndGame(0);
    if (e.altKey && e.shiftKey && e.code === 'KeyB') window.__debugLowCashBuy();
    if (e.altKey && e.shiftKey && e.code === 'KeyE') window.__debugTriggerAISkill();
    if (e.altKey && e.shiftKey && e.code === 'KeyI') window.__debugTriggerInflation();
    if (e.altKey && e.shiftKey && e.code === 'KeyM') window.__debugTestInflatedBuy();
    if (e.altKey && e.shiftKey && e.code === 'KeyR') window.__debugRotateTokens();
  });
}

// =========================================================
// 島嶼點擊聚焦 & 屋頂跳躍互動 (無總覽/詳情面板)
// =========================================================
let selectedIslandId = null;

function selectIsland(islandId) {
  const isl = world.islandById.get(islandId);
  if (!isl) return;
  audio.unlock();
  audio.playIslandClick(isl.elevation);
  selectedIslandId = islandId;
  world.bounceIsland(islandId);
  const spot = world.landmarkSpots.get(islandId);
  if (spot) world.spawnShockwave(new THREE.Vector3(spot.roofWorld.x, spot.plazaY, spot.roofWorld.z + 0.36), isl.accentColor);

  for (const [id, lbl] of labelObjects.entries()) {
    lbl.btn.classList.toggle('active', id === islandId);
  }

  const center = axialToWorld(isl.q, isl.r, isl.elevation + 0.8);
  flyTo(center.clone().add(new THREE.Vector3(4.5, 5.2, 6.8)), center);
}

function clearSelectedIsland() {
  selectedIslandId = null;
  for (const lbl of labelObjects.values()) {
    lbl.btn.classList.remove('active');
  }
}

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

// 音樂 / 音效 / 音量控制
const toggleBgmBtn = document.getElementById('btn-toggle-bgm');
const toggleSfxBtn = document.getElementById('btn-toggle-sfx');
const bgmToggleText = document.getElementById('bgm-toggle-text');
const sfxToggleText = document.getElementById('sfx-toggle-text');
const audioVolumeInput = document.getElementById('audio-volume');

function syncAudioUI() {
  const bgmOn = audio.isBgmEnabled();
  const sfxOn = audio.isSfxEnabled();
  toggleBgmBtn.classList.toggle('muted', !bgmOn);
  toggleBgmBtn.classList.toggle('active', bgmOn);
  bgmToggleText.textContent = bgmOn ? '音樂' : '靜音';

  toggleSfxBtn.classList.toggle('muted', !sfxOn);
  toggleSfxBtn.classList.toggle('active', sfxOn);
  sfxToggleText.textContent = sfxOn ? '音效' : '靜音';

  audioVolumeInput.value = String(Math.round(audio.getVolume() * 100));
}
syncAudioUI();

toggleBgmBtn.addEventListener('click', () => {
  const next = !audio.isBgmEnabled();
  audio.setBgmEnabled(next);
  audio.playUiToggle(next);
  syncAudioUI();
});

toggleSfxBtn.addEventListener('click', () => {
  const next = !audio.isSfxEnabled();
  audio.setSfxEnabled(next);
  if (next) audio.playUiToggle(true);
  syncAudioUI();
});

audioVolumeInput.addEventListener('input', (e) => {
  audio.unlock();
  audio.setVolume(Number(e.target.value) / 100);
});

document.getElementById('btn-overview').addEventListener('click', () => {
  audio.playUiClick();
  clearSelectedIsland();
  flyTo(getOverviewPos(), OVERVIEW_TARGET);
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    clearSelectedIsland();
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

  players.forEach((p, idx) => {
    if (p.token.faceCamera) p.token.faceCamera(camera);
    if ((!activeHop || activeHop.player !== p) && p.token.animateIdle) {
      p.token.animateIdle(elapsed + idx * 1.4);
    }
  });

  env.update(dt, elapsed);
  world.update(dt, elapsed);

  controls.update();
  renderer.render(scene, camera);
  labelRenderer.render(scene, camera);
}

animate();
