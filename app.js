import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { ISLANDS } from './data.js';
import { createEnvironment } from './environment.js';
import { axialToWorld, createWorld } from './world.js';
import { createChibiWalker } from './characters.js';
import { createAudioEngine } from './audio.js';
import { createMultiplayerClient } from './multiplayer.js';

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
let activeCamOrbit = null;
let isUserDragging = false;

function flyTo(pos, target) {
  if (isUserDragging) return;
  activeCamOrbit = null;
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
  activeCamOrbit = null;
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
    cardArt: './assets/char_card_rich.png',
    skillArt: './assets/rich_skill_cutin.png',
    sfTheme: { c1: '#b91c1c', c2: '#f59e0b', accent: '#fde047' },
    slotPos: { left: 4, top: 2, width: 39, height: 46 },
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
    cardArt: './assets/char_card_rocky.png',
    skillArt: './assets/rocky_skill_cutin.png',
    sfTheme: { c1: '#0369a1', c2: '#06b6d4', accent: '#67e8f9' },
    slotPos: { left: 57, top: 2, width: 39, height: 46 },
    skill: {
      name: '探險大佔地',
      condition: '付給同一位對手 5 次過路費後即可使用',
      desc: '隨機獲得 1 座無主空地並插上你的旗幟（若場上已無空地，則改獲 +$1,500 探險獎金）！'
    },
    shirtColor: 0x2ab3f3,
    pantsColor: 0x4d4f56,
    hatColor: 0xb5651d
  },
  {
    id: 'zimilu',
    name: '紫米露',
    enName: 'ZimiLu',
    role: '紫帽斗篷魔法師・好運抽卡 60%',
    style: 'zimilu',
    emoji: '🟣',
    colorHex: '#9333ea',
    bgTint: '#f3e8ff',
    badgeBg: 'linear-gradient(135deg, #7c3aed, #db2777)',
    portrait2d: './assets/zimilu_2d.png',
    model3dImage: './assets/char_3d_zimilu.png',
    cardArt: './assets/char_card_zimilu.png',
    skillArt: './assets/zimilu_skill_cutin.png',
    sfTheme: { c1: '#4c1d95', c2: '#db2777', accent: '#facc15' },
    slotPos: { left: 4, top: 50, width: 40, height: 47 },
    skill: {
      name: '星光逆轉咒',
      condition: '付給同一位對手 5 次過路費後即可使用',
      desc: '將對手隨機 1 座地產淨化變回空地並收除旗幟，同時從對手吸取 $1,200 魔力金幣！'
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
    cardArt: './assets/char_card_afu.png',
    skillArt: './assets/afu_skill_cutin.png',
    sfTheme: { c1: '#14532d', c2: '#10b981', accent: '#fde047' },
    slotPos: { left: 56, top: 50, width: 40, height: 47 },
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
let playMode = 'single'; // 'single' | 'local2p' | 'online'
let lastLocalSubMode = 'single'; // 'single' | 'local2p'
let localP1CharIdx = 0;
let localP2CharIdx = 1;
let localPickingSlot = 0; // 0 for P1, 1 for P2
let onlineConnected = false;
let onlineRole = null; // 'host' | 'guest' | null
let onlineRoomCode = '';
let hostCharIdx = 0;
let guestCharIdx = 1;
let localPlayerIdx = 0;
let remainingSeconds = 20 * 60;
let timerInterval = null;
let players = [];
const ownership = new Map();
let currentTurn = 0;
let isAnimatingMove = false;
let gameOver = false;
let gameStarted = false;
let inflationActive = false;
let pendingAfterInflation = null;

const titleScreenEl = document.getElementById('title-screen');
const titleFlashEl = document.getElementById('title-transition-flash');
const loadingScreenEl = document.getElementById('loading-screen');
const loadingPercentEl = document.getElementById('loading-percent');
const loadingBarFillEl = document.getElementById('loading-bar-fill');
const loadingBarStarEl = document.getElementById('loading-bar-star');
const loadingBarTrackEl = document.getElementById('loading-bar-track');
const loadingTipCardEl = document.getElementById('loading-tip-card');
const loadingTipAvatarEl = document.getElementById('loading-tip-avatar');
const loadingTipNameEl = document.getElementById('loading-tip-name');
const loadingTipTextEl = document.getElementById('loading-tip-text');
const introOverlayEl = document.getElementById('intro-overlay');
const resumeRoomCardEl = document.getElementById('resume-room-card');
const resumeRoomDescEl = document.getElementById('resume-room-desc');
const btnResumeRoomEl = document.getElementById('btn-resume-room');
const btnDiscardRoomEl = document.getElementById('btn-discard-room');
const reconnectOverlayEl = document.getElementById('reconnect-overlay');
const reconnectTitleEl = document.getElementById('reconnect-title');
const reconnectStatusTextEl = document.getElementById('reconnect-status-text');
const btnReconnectNowEl = document.getElementById('btn-reconnect-now');
const btnReconnectAiEl = document.getElementById('btn-reconnect-ai');
const btnReconnectLobbyEl = document.getElementById('btn-reconnect-lobby');
const charOverlayEl = document.getElementById('char-select-overlay');
const charEntitiesEl = document.getElementById('char-entities');
const charSelectedInfoEl = document.getElementById('char-selected-info');
const startGameBtn = document.getElementById('btn-start-game');
const gameTimerPillEl = document.getElementById('game-timer-pill');
const localSwitchCardEl = document.getElementById('local-switch-card');
const localSwitchHintEl = document.getElementById('local-switch-hint');
const playerSlideSwitchEl = document.getElementById('player-slide-switch');
const btnSlideSingleEl = document.getElementById('btn-slide-single');
const btnSlideLocal2pEl = document.getElementById('btn-slide-local2p');
const btnModeOnlineEl = document.getElementById('btn-mode-online');
const onlineLobbyPanelEl = document.getElementById('online-lobby-panel');
const hostRoomCodeEl = document.getElementById('host-room-code');
const btnCreateRoomEl = document.getElementById('btn-create-room');
const btnCopyRoomEl = document.getElementById('btn-copy-room');
const joinRoomInputEl = document.getElementById('join-room-input');
const btnJoinRoomEl = document.getElementById('btn-join-room');
const onlineStatusBarEl = document.getElementById('online-status-bar');
const onlineStatusTextEl = document.getElementById('online-status-text');
const btnDisconnectRoomEl = document.getElementById('btn-disconnect-room');
const btnGoCharSelectEl = document.getElementById('btn-go-char-select');
const onlineCharBannerEl = document.getElementById('online-char-banner');
const charRoomBadgeEl = document.getElementById('char-room-badge');
const onlineCharStatusTextEl = document.getElementById('online-char-status-text');
const local2pCharBarEl = document.getElementById('local2p-char-bar');
const btnPickP1El = document.getElementById('btn-pick-p1');
const btnPickP2El = document.getElementById('btn-pick-p2');
const onlineRoomPillEl = document.getElementById('online-room-pill');

function isLocal2P() {
  return playMode === 'local2p';
}

function getLocalPlayer() {
  return players[localPlayerIdx] || players[0];
}

function getActiveLocalController() {
  if (isLocal2P()) return players[currentTurn] || players[0];
  return getLocalPlayer();
}

function getOpponentPlayer() {
  return players[1 - localPlayerIdx] || players[1];
}

function isPlayerLocal(player) {
  if (!player) return false;
  if (isLocal2P()) return !player.isAI;
  return player.id === localPlayerIdx;
}

function isLocalTurn() {
  if (!gameStarted || isAnimatingMove || gameOver) return false;
  if (typeof gameModalEl !== 'undefined' && gameModalEl && !gameModalEl.classList.contains('hidden')) return false;
  if (isLocal2P()) return true;
  return currentTurn === localPlayerIdx;
}

function setOnlineStatusUI(text, state = 'idle') {
  if (onlineStatusTextEl) onlineStatusTextEl.textContent = text;
  if (onlineStatusBarEl) onlineStatusBarEl.dataset.state = state;
}

function syncModeCardsUI() {
  document.querySelectorAll('.mode-card').forEach((c) => {
    c.classList.toggle('selected', c.dataset.mode === selectedGameMode);
  });
}

function syncPlayModeUI() {
  const isOnline = playMode === 'online';
  const activeLocal = isOnline ? lastLocalSubMode : playMode;
  const is2pChecked = activeLocal === 'local2p';

  if (localSwitchCardEl) {
    localSwitchCardEl.classList.toggle('selected', !isOnline);
  }
  if (btnModeOnlineEl) {
    btnModeOnlineEl.classList.toggle('selected', isOnline);
  }
  if (playerSlideSwitchEl) {
    playerSlideSwitchEl.classList.toggle('is-2p', is2pChecked);
    playerSlideSwitchEl.setAttribute('aria-checked', is2pChecked ? 'true' : 'false');
  }
  if (btnSlideSingleEl) {
    btnSlideSingleEl.classList.toggle('active', !is2pChecked);
  }
  if (btnSlideLocal2pEl) {
    btnSlideLocal2pEl.classList.toggle('active', is2pChecked);
  }
  if (localSwitchHintEl) {
    localSwitchHintEl.textContent = is2pChecked
      ? '目前：雙人同機模式（玩家 1 vs 玩家 2，同畫面輪流）'
      : '目前：單人模式（你 vs 電腦 AI）';
  }
  if (onlineLobbyPanelEl) {
    onlineLobbyPanelEl.classList.toggle('hidden', !isOnline);
  }
  if (btnDisconnectRoomEl) {
    btnDisconnectRoomEl.classList.toggle('hidden', !(isOnline && (onlineConnected || onlineRoomCode)));
  }
  if (btnGoCharSelectEl) {
    btnGoCharSelectEl.textContent = isOnline
      ? onlineConnected
        ? '👉 已連線！進入選擇角色！'
        : '👉 下一步：請先建立或加入房間！'
      : isLocal2P()
        ? '👉 下一步：雙人選擇角色！'
        : '👉 下一步：選擇角色！';
  }
  if (onlineRoomPillEl) {
    if (isOnline && onlineConnected && onlineRoomCode) {
      onlineRoomPillEl.classList.remove('hidden', 'local-2p');
      onlineRoomPillEl.textContent = `🌐 房號 ${onlineRoomCode}`;
    } else if (isLocal2P() && gameStarted) {
      onlineRoomPillEl.classList.remove('hidden');
      onlineRoomPillEl.classList.add('local-2p');
      onlineRoomPillEl.textContent = '👥 同機雙人';
    } else {
      onlineRoomPillEl.classList.add('hidden');
      onlineRoomPillEl.classList.remove('local-2p');
    }
  }
}

let titleDismissed = false;

const LOADING_TIPS = [
  { charName: '里奇', avatar: './assets/richie_2d.png', tip: '💡 小提示：里奇的「黃金大撒幣」可強徵對手現金並降下黃金雨！' },
  { charName: '里奇', avatar: './assets/richie_2d.png', tip: '💡 小提示：每次經過或踩到「GO 起點」可領 +$2,000 與推進世界時間！' },
  { charName: '洛奇', avatar: './assets/rocky_2d.png', tip: '💡 小提示：洛奇的「探險大佔地」可直接搶下 1 座無主空地插旗收租！' },
  { charName: '洛奇', avatar: './assets/rocky_2d.png', tip: '💡 小提示：點擊右上角「👁️ 島名」與下方「收起」，可隨時隱藏名牌享受純淨 3D 風景！' },
  { charName: '紫米露', avatar: './assets/zimilu_2d.png', tip: '💡 小提示：點擊狀態欄的「😊 表情」，能發送喜怒哀樂互動氣泡給好友看喔！' },
  { charName: '紫米露', avatar: './assets/zimilu_2d.png', tip: '💡 小提示：紫米露擁有 60% 超高好運機率抽到正面「機會 / 命運」事件卡！' },
  { charName: '紫米露', avatar: './assets/zimilu_2d.png', tip: '💡 小提示：紫米露的「星光逆轉咒」可吸取對手金幣並淨化對方旗幟！' },
  { charName: '阿福', avatar: './assets/afu_2d.png', tip: '💡 小提示：阿福的「大亨免租盾」可展開 3 層防護盾，免付對手過路費！' },
  { charName: '阿福', avatar: './assets/afu_2d.png', tip: '💡 小提示：雙方現金皆達 $20,000 以上時，將爆發「通貨膨脹 ×2」大對決！' }
];

let loadingRafId = null;
let loadingTipTimer = null;
let loadingFadeTimer = null;
let loadingDoneTimer = null;

function hideLoadingImmediately() {
  if (loadingRafId) cancelAnimationFrame(loadingRafId);
  if (loadingTipTimer) clearInterval(loadingTipTimer);
  if (loadingFadeTimer) clearTimeout(loadingFadeTimer);
  if (loadingDoneTimer) clearTimeout(loadingDoneTimer);
  loadingRafId = null;
  loadingTipTimer = null;
  if (loadingScreenEl) {
    loadingScreenEl.classList.remove('leaving');
    loadingScreenEl.classList.add('hidden');
  }
}

function runLoadingSequence({ durationMs = 2100, onDone = null } = {}) {
  if (!loadingScreenEl) {
    if (onDone) onDone();
    return;
  }
  hideLoadingImmediately();
  loadingScreenEl.classList.remove('hidden', 'leaving');

  const shuffled = [...LOADING_TIPS].sort(() => Math.random() - 0.5);
  let tipCursor = 0;

  const applyTip = (item, animate = true) => {
    if (!item || !loadingTipNameEl || !loadingTipTextEl || !loadingTipAvatarEl) return;
    if (animate && loadingTipCardEl) {
      loadingTipCardEl.classList.add('swapping');
      setTimeout(() => {
        loadingTipAvatarEl.src = item.avatar;
        loadingTipNameEl.textContent = item.charName;
        loadingTipTextEl.textContent = item.tip;
        loadingTipCardEl.classList.remove('swapping');
      }, 150);
    } else {
      loadingTipAvatarEl.src = item.avatar;
      loadingTipNameEl.textContent = item.charName;
      loadingTipTextEl.textContent = item.tip;
    }
  };

  const setProgress = (pct) => {
    const clamped = Math.max(0, Math.min(100, Math.round(pct)));
    if (loadingPercentEl) loadingPercentEl.textContent = `${clamped}%`;
    if (loadingBarFillEl) loadingBarFillEl.style.width = `${clamped}%`;
    if (loadingBarStarEl) loadingBarStarEl.style.left = `${Math.min(97, Math.max(2, clamped))}%`;
    if (loadingBarTrackEl) loadingBarTrackEl.setAttribute('aria-valuenow', String(clamped));
  };

  setProgress(0);
  applyTip(shuffled[0], false);

  loadingTipTimer = setInterval(() => {
    tipCursor = (tipCursor + 1) % shuffled.length;
    applyTip(shuffled[tipCursor], true);
  }, 1050);

  const startAt = performance.now();
  const tick = (now) => {
    const t = Math.min(1, (now - startAt) / durationMs);
    const eased = 1 - Math.pow(1 - t, 2.2);
    setProgress(eased * 100);
    if (t < 1) {
      loadingRafId = requestAnimationFrame(tick);
      return;
    }
    loadingRafId = null;
    if (loadingTipTimer) {
      clearInterval(loadingTipTimer);
      loadingTipTimer = null;
    }
    loadingDoneTimer = setTimeout(() => {
      if (onDone) onDone();
      loadingScreenEl.classList.add('leaving');
      loadingFadeTimer = setTimeout(() => {
        loadingScreenEl.classList.add('hidden');
        loadingScreenEl.classList.remove('leaving');
      }, 420);
    }, 180);
  };
  loadingRafId = requestAnimationFrame(tick);
}

runLoadingSequence({ durationMs: 2100 });

function enterFromTitleScreen() {
  if (titleDismissed || !titleScreenEl) return;
  if (loadingScreenEl && !loadingScreenEl.classList.contains('hidden')) return;
  titleDismissed = true;
  audio.unlock();
  document.body.dataset.audioState = audio.getContextState();
  audio.playGameStart();

  titleScreenEl.classList.add('leaving');
  if (titleFlashEl) titleFlashEl.classList.add('active');
  flyTo(getOverviewPos(), OVERVIEW_TARGET);

  setTimeout(() => {
    renderResumeRoomCard();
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
    if (loadingScreenEl && !loadingScreenEl.classList.contains('hidden')) return;
    e.preventDefault();
    enterFromTitleScreen();
  }
});

const ONLINE_TAB_SESSION_KEY = 'monopoly3d_tab_session_v1';
const ONLINE_LOCAL_SESSION_KEY = 'monopoly3d_online_session_v1';
const ONLINE_SESSION_MAX_AGE_MS = 30 * 60 * 1000;
let pendingResumeSession = null;
let guestAutoRetryTimer = null;

function clearGuestAutoRetry() {
  if (guestAutoRetryTimer) {
    clearInterval(guestAutoRetryTimer);
    guestAutoRetryTimer = null;
  }
}

function buildGameSnapshot() {
  if (!players || players.length < 2) return null;
  return {
    savedAt: Date.now(),
    roomCode: onlineRoomCode,
    selectedGameMode,
    hostCharIdx,
    guestCharIdx,
    currentTurn,
    remainingSeconds,
    worldHour,
    inflationActive,
    ownership: Array.from(ownership.entries()),
    players: players.map((p) => ({
      id: p.id,
      charId: p.charId,
      money: p.money,
      tileIdx: p.tileIdx,
      skipTurn: !!p.skipTurn,
      isOnRoof: !!p.isOnRoof,
      onRoofIslandId: p.onRoofIslandId || null,
      tollPaidByTarget: { ...(p.tollPaidByTarget || {}) },
      skillReady: !!p.skillReady,
      skillTargetId: p.skillTargetId ?? null,
      skillHoldTurns: p.skillHoldTurns || 0,
      freeRentShields: p.freeRentShields || 0
    }))
  };
}

function saveOnlineSession() {
  if (playMode !== 'online' || !onlineRoomCode || !onlineRole || gameOver) return;
  const payload = {
    savedAt: Date.now(),
    roomCode: onlineRoomCode,
    role: onlineRole,
    selectedGameMode,
    hostCharIdx,
    guestCharIdx,
    gameStarted: !!gameStarted && !gameOver,
    snapshot: gameStarted && !gameOver ? buildGameSnapshot() : null
  };
  const json = JSON.stringify(payload);
  try {
    sessionStorage.setItem(ONLINE_TAB_SESSION_KEY, json);
  } catch { /* ignore */ }
  try {
    localStorage.setItem(ONLINE_LOCAL_SESSION_KEY, json);
  } catch { /* ignore */ }
}

function loadSavedOnlineSession() {
  const parseValid = (raw) => {
    if (!raw) return null;
    try {
      const data = JSON.parse(raw);
      if (!data || !/^\d{4}$/.test(String(data.roomCode || ''))) return null;
      if (!data.savedAt || Date.now() - data.savedAt > ONLINE_SESSION_MAX_AGE_MS) return null;
      return data;
    } catch {
      return null;
    }
  };
  try {
    const tabSaved = parseValid(sessionStorage.getItem(ONLINE_TAB_SESSION_KEY));
    if (tabSaved) return tabSaved;
  } catch { /* ignore */ }
  try {
    return parseValid(localStorage.getItem(ONLINE_LOCAL_SESSION_KEY));
  } catch {
    return null;
  }
}

function clearSavedOnlineSession() {
  pendingResumeSession = null;
  try { sessionStorage.removeItem(ONLINE_TAB_SESSION_KEY); } catch { /* ignore */ }
  try { localStorage.removeItem(ONLINE_LOCAL_SESSION_KEY); } catch { /* ignore */ }
  renderResumeRoomCard();
}

function renderResumeRoomCard() {
  if (!resumeRoomCardEl) return;
  const saved = loadSavedOnlineSession();
  const shouldShow = !!saved && !gameStarted && !onlineConnected;
  resumeRoomCardEl.classList.toggle('hidden', !shouldShow);
  if (shouldShow && resumeRoomDescEl) {
    const roleLabel = saved.role === 'host' ? '房主' : '受邀好友';
    const progressLabel = saved.gameStarted ? '對戰進行中進度' : '房間連線紀錄';
    resumeRoomDescEl.textContent = `偵測到未完成的房間 ${saved.roomCode}（${roleLabel}・${progressLabel}），可立即回去繼續！`;
  }
}

function showReconnectModal(reasonText) {
  if (!reconnectOverlayEl) return;
  if (reconnectTitleEl) reconnectTitleEl.textContent = `房間 ${onlineRoomCode || '----'} 連線中斷`;
  if (reconnectStatusTextEl) {
    reconnectStatusTextEl.textContent =
      reasonText ||
      (onlineRole === 'host'
        ? `已保留本局進度與房間 ${onlineRoomCode}，正等待好友重新連回房間繼續遊戲…`
        : `已保留本局進度，正在嘗試重新連回房間 ${onlineRoomCode}…`);
  }
  reconnectOverlayEl.classList.remove('hidden');
}

function hideReconnectModal() {
  if (reconnectOverlayEl) reconnectOverlayEl.classList.add('hidden');
}

function applyGameSnapshot(state) {
  if (!state || !Array.isArray(state.players) || state.players.length < 2) return;
  hideLoadingImmediately();
  clearInterval(timerInterval);
  clearGuestAutoRetry();
  hideReconnectModal();

  if (titleScreenEl && !titleDismissed) {
    titleDismissed = true;
    titleScreenEl.style.display = 'none';
  }
  introOverlayEl.classList.add('hidden');
  charOverlayEl.classList.add('hidden');
  settlementOverlayEl.classList.add('hidden');
  gameModalEl.classList.add('hidden');
  skillFxOverlayEl.classList.add('hidden');
  inflationOverlayEl.classList.add('hidden');

  playMode = 'online';
  if (state.roomCode) onlineRoomCode = state.roomCode;
  if (state.selectedGameMode === 'quick20' || state.selectedGameMode === 'endurance') {
    selectedGameMode = state.selectedGameMode;
    syncModeCardsUI();
  }
  if (typeof state.hostCharIdx === 'number') hostCharIdx = state.hostCharIdx;
  if (typeof state.guestCharIdx === 'number') guestCharIdx = state.guestCharIdx;

  gameStarted = true;
  gameOver = false;
  isAnimatingMove = false;
  pendingAfterInflation = null;
  pendingSkillAction = null;
  pendingAfterSkillComplete = null;
  activeCamOrbit = null;
  pendingRemoteCard = null;
  awaitingRemoteCardFor = null;
  pendingRemoteBuy = null;
  awaitingRemoteBuy = null;
  pendingRemoteTurnAck = false;
  awaitingRemoteTurnAck = false;
  inflationActive = !!state.inflationActive;
  currentTurn = Number(state.currentTurn) || 0;
  remainingSeconds = typeof state.remainingSeconds === 'number' ? state.remainingSeconds : 20 * 60;

  initPlayersWithSelection(hostCharIdx, guestCharIdx);

  ownership.clear();
  ISLANDS.forEach((isl) => world.setIslandOwner(isl.id, null));
  if (Array.isArray(state.ownership)) {
    for (const [islId, ownerId] of state.ownership) {
      if (players[ownerId]) {
        ownership.set(islId, ownerId);
        world.setIslandOwner(islId, players[ownerId].color);
      }
    }
  }

  state.players.forEach((sp, idx) => {
    const p = players[idx];
    if (!p || !sp) return;
    p.money = Number(sp.money) || 0;
    p.tileIdx = Math.max(0, Math.min(ISLANDS.length - 1, Number(sp.tileIdx) || 0));
    p.skipTurn = !!sp.skipTurn;
    p.isOnRoof = !!sp.isOnRoof;
    p.onRoofIslandId = sp.onRoofIslandId || null;
    p.tollPaidByTarget = { ...(sp.tollPaidByTarget || {}) };
    p.skillReady = !!sp.skillReady;
    p.skillTargetId = sp.skillTargetId ?? null;
    p.skillHoldTurns = sp.skillHoldTurns || 0;
    p.freeRentShields = sp.freeRentShields || 0;
    if (p.token.setShieldCount) p.token.setShieldCount(p.freeRentShields);

    const roofSpot = p.isOnRoof && p.onRoofIslandId ? world.landmarkSpots.get(p.onRoofIslandId) : null;
    if (roofSpot) {
      p.token.mesh.position.copy(roofSpot.roofWorld);
    } else {
      const isl = ISLANDS[p.tileIdx] || ISLANDS[0];
      p.token.mesh.position.copy(axialToWorld(isl.q, isl.r, isl.elevation + 0.2)).add(p.offset);
    }
  });

  applyWorldHour(typeof state.worldHour === 'number' ? state.worldHour : 8);
  syncPlayModeUI();
  updateGameHUD(isLocalTurn() ? '輪到你擲骰子！' : `⏳ 等待 ${getOpponentPlayer().name} 擲骰子…`);
  focusOnPlayer(players[currentTurn] || players[0]);

  if (selectedGameMode === 'quick20') {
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
  saveOnlineSession();
}

let pendingRemoteTurnAckTimer = null;

const mp = createMultiplayerClient({
  onStatus(text, state) {
    setOnlineStatusUI(text, state);
    if (reconnectOverlayEl && !reconnectOverlayEl.classList.contains('hidden') && reconnectStatusTextEl) {
      reconnectStatusTextEl.textContent = text;
    }
  },
  onConnected({ role, roomCode, isReconnect }) {
    clearGuestAutoRetry();
    onlineConnected = true;
    onlineRole = role;
    onlineRoomCode = roomCode;
    if (hostRoomCodeEl && role === 'host') hostRoomCodeEl.textContent = roomCode;
    if (btnCopyRoomEl) btnCopyRoomEl.disabled = false;

    const resumeSnap = pendingResumeSession?.snapshot || null;
    const isRejoining = isReconnect || !!pendingResumeSession || (gameStarted && !gameOver);

    if (!isRejoining) {
      hostCharIdx = 0;
      guestCharIdx = 1;
      selectedCharIdx = role === 'host' ? hostCharIdx : guestCharIdx;
      syncPlayModeUI();
      renderCharSelect();
      saveOnlineSession();
      showToast(`🌐 已與好友成功連線！（房號 ${roomCode}）`);
      if (role === 'host') {
        mp.send({ type: 'mode_sync', mode: selectedGameMode });
      }
      return;
    }

    syncPlayModeUI();
    hideReconnectModal();
    mp.send({
      type: 'reconnect_hello',
      role,
      hasActiveGame: gameStarted && !gameOver,
      savedAt: Date.now(),
      snapshot: gameStarted && !gameOver ? buildGameSnapshot() : resumeSnap
    });
    if (gameStarted && !gameOver) {
      updateGameHUD(isLocalTurn() ? '輪到你擲骰子！' : `⏳ 等待 ${getOpponentPlayer().name} 擲骰子…`);
      saveOnlineSession();
    }
  },
  onMessage(msg) {
    handleMultiplayerMessage(msg);
  },
  onDisconnected(reason) {
    const wasOnlineGame = playMode === 'online' && gameStarted && !gameOver;
    onlineConnected = false;
    syncPlayModeUI();
    if (wasOnlineGame && players.length === 2) {
      saveOnlineSession();
      showReconnectModal(
        onlineRole === 'host'
          ? `好友暫時斷線，房間 ${onlineRoomCode} 與本局進度仍為你保留，等待好友重連…`
          : `與房主連線中斷，已為你保留房間 ${onlineRoomCode} 進度並自動嘗試重連…`
      );
      showToast(`📡 ${reason || '連線暫時中斷'}・可隨時重連回到房間！`);
      if (onlineRole === 'guest' && onlineRoomCode) {
        clearGuestAutoRetry();
        guestAutoRetryTimer = setInterval(() => {
          if (!onlineConnected && playMode === 'online' && gameStarted && !gameOver && !reconnectOverlayEl.classList.contains('hidden')) {
            mp.joinRoom(onlineRoomCode);
          }
        }, 4000);
      }
    } else if (!gameStarted && !charOverlayEl.classList.contains('hidden')) {
      charOverlayEl.classList.add('hidden');
      introOverlayEl.classList.remove('hidden');
      setOnlineStatusUI(reason || '好友已離開房間', 'disconnected');
      showToast(`⚠️ ${reason || '好友已離開房間'}`);
      renderResumeRoomCard();
    } else {
      setOnlineStatusUI(reason || '好友已離線', 'disconnected');
      renderResumeRoomCard();
    }
  },
  onError(errMsg) {
    showToast(`⚠️ ${errMsg}`);
    if (reconnectOverlayEl && !reconnectOverlayEl.classList.contains('hidden') && reconnectStatusTextEl) {
      reconnectStatusTextEl.textContent = errMsg;
    }
  }
});

if (btnResumeRoomEl) {
  btnResumeRoomEl.addEventListener('click', () => {
    audio.unlock();
    audio.playUiClick();
    const saved = loadSavedOnlineSession();
    if (!saved) {
      renderResumeRoomCard();
      return;
    }
    pendingResumeSession = saved;
    playMode = 'online';
    onlineRole = saved.role === 'host' ? 'host' : 'guest';
    onlineRoomCode = saved.roomCode;
    onlineConnected = false;
    if (typeof saved.hostCharIdx === 'number') hostCharIdx = saved.hostCharIdx;
    if (typeof saved.guestCharIdx === 'number') guestCharIdx = saved.guestCharIdx;
    if (saved.selectedGameMode === 'quick20' || saved.selectedGameMode === 'endurance') {
      selectedGameMode = saved.selectedGameMode;
      syncModeCardsUI();
    }
    if (onlineRole === 'host' && hostRoomCodeEl) hostRoomCodeEl.textContent = onlineRoomCode;
    if (onlineRole === 'guest' && joinRoomInputEl) joinRoomInputEl.value = onlineRoomCode;
    syncPlayModeUI();
    showReconnectModal(`正在為你重新連回房間 ${onlineRoomCode}…`);
    if (onlineRole === 'host') {
      mp.hostRoom(onlineRoomCode);
    } else {
      mp.joinRoom(onlineRoomCode);
    }
  });
}

if (btnDiscardRoomEl) {
  btnDiscardRoomEl.addEventListener('click', () => {
    audio.playUiClick();
    clearSavedOnlineSession();
    showToast('已清除未完成房間紀錄');
  });
}

if (btnReconnectNowEl) {
  btnReconnectNowEl.addEventListener('click', () => {
    audio.unlock();
    audio.playUiClick();
    if (!onlineRoomCode) return;
    if (reconnectStatusTextEl) reconnectStatusTextEl.textContent = `正在嘗試重新連線至房間 ${onlineRoomCode}…`;
    if (onlineRole === 'host') {
      mp.hostRoom(onlineRoomCode);
    } else {
      mp.joinRoom(onlineRoomCode);
    }
  });
}

if (btnReconnectAiEl) {
  btnReconnectAiEl.addEventListener('click', () => {
    audio.playUiClick();
    clearGuestAutoRetry();
    hideReconnectModal();
    mp.disconnect(true);
    clearSavedOnlineSession();
    onlineConnected = false;
    playMode = 'single';
    syncPlayModeUI();
    if (players.length === 2) {
      const opp = getOpponentPlayer();
      if (opp) {
        opp.isAI = true;
        opp.name = `電腦 (${opp.charName})`;
        opp.shortName = '電腦';
        p2NameEl.textContent = opp.name;
      }
      updateGameHUD('🤖 已轉為電腦 AI 接手繼續對戰！');
      showToast('🤖 已由電腦接手繼續這場大富翁！');
      if (!gameModalEl.classList.contains('hidden')) gameModalEl.classList.add('hidden');
      if (!skillFxOverlayEl.classList.contains('hidden') && pendingSkillCasterIdx !== localPlayerIdx) {
        closeSkillFxBtn.disabled = false;
        closeSkillFxBtn.click();
      }
      if (!inflationOverlayEl.classList.contains('hidden') && currentTurn !== localPlayerIdx) {
        closeInflationFxBtn.disabled = false;
        closeInflationFxBtn.click();
      }
      if (!isAnimatingMove && currentTurn === opp?.id) {
        setTimeout(() => rollDiceAndMove(), 900);
      }
    }
  });
}

if (btnReconnectLobbyEl) {
  btnReconnectLobbyEl.addEventListener('click', () => {
    audio.playUiClick();
    clearGuestAutoRetry();
    hideReconnectModal();
    mp.disconnect();
    clearSavedOnlineSession();
    onlineConnected = false;
    onlineRole = null;
    onlineRoomCode = '';
    gameStarted = false;
    playMode = 'online';
    syncPlayModeUI();
    introOverlayEl.classList.remove('hidden');
    renderResumeRoomCard();
  });
}

function resetOnlineSessionIfActive() {
  if (onlineConnected || onlineRoomCode) {
    mp.disconnect();
    onlineConnected = false;
    onlineRole = null;
    onlineRoomCode = '';
    if (hostRoomCodeEl) hostRoomCodeEl.textContent = '----';
    if (btnCopyRoomEl) btnCopyRoomEl.disabled = true;
  }
}

function selectLocalPlayMode(subMode) {
  const nextLocal = subMode === 'local2p' ? 'local2p' : 'single';
  audio.unlock();
  audio.playUiClick();
  if (playMode === 'online') {
    resetOnlineSessionIfActive();
  }
  lastLocalSubMode = nextLocal;
  playMode = nextLocal;
  localPickingSlot = 0;
  syncPlayModeUI();
}

if (btnSlideSingleEl) {
  btnSlideSingleEl.addEventListener('click', (e) => {
    e.stopPropagation();
    selectLocalPlayMode('single');
  });
}

if (btnSlideLocal2pEl) {
  btnSlideLocal2pEl.addEventListener('click', (e) => {
    e.stopPropagation();
    selectLocalPlayMode('local2p');
  });
}

if (playerSlideSwitchEl) {
  let switchStartX = 0;
  let switchMoved = false;

  playerSlideSwitchEl.addEventListener('pointerdown', (e) => {
    switchStartX = e.clientX;
    switchMoved = false;
  });

  playerSlideSwitchEl.addEventListener('pointermove', (e) => {
    if (e.buttons !== 1) return;
    if (Math.abs(e.clientX - switchStartX) > 18) {
      switchMoved = true;
    }
  });

  playerSlideSwitchEl.addEventListener('pointerup', (e) => {
    const dx = e.clientX - switchStartX;
    if (switchMoved && Math.abs(dx) >= 18) {
      selectLocalPlayMode(dx > 0 ? 'local2p' : 'single');
      return;
    }
    if (e.target === playerSlideSwitchEl) {
      selectLocalPlayMode(lastLocalSubMode === 'local2p' ? 'single' : 'local2p');
    }
  });

  playerSlideSwitchEl.addEventListener('keydown', (e) => {
    if (e.code === 'ArrowLeft') {
      e.preventDefault();
      selectLocalPlayMode('single');
    } else if (e.code === 'ArrowRight') {
      e.preventDefault();
      selectLocalPlayMode('local2p');
    } else if (e.code === 'Space' || e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      selectLocalPlayMode(lastLocalSubMode === 'local2p' ? 'single' : 'local2p');
    }
  });
}

if (btnModeOnlineEl) {
  btnModeOnlineEl.addEventListener('click', () => {
    audio.unlock();
    audio.playUiClick();
    playMode = 'online';
    syncPlayModeUI();
  });
}

if (btnCreateRoomEl) {
  btnCreateRoomEl.addEventListener('click', () => {
    audio.unlock();
    audio.playUiClick();
    const code = mp.generateRoomCode();
    onlineRoomCode = code;
    onlineRole = 'host';
    onlineConnected = false;
    if (hostRoomCodeEl) hostRoomCodeEl.textContent = code;
    if (btnCopyRoomEl) btnCopyRoomEl.disabled = false;
    syncPlayModeUI();
    mp.hostRoom(code);
  });
}

if (btnCopyRoomEl) {
  btnCopyRoomEl.addEventListener('click', async () => {
    audio.playUiClick();
    if (!onlineRoomCode) return;
    const shareUrl = `${window.location.origin}${window.location.pathname}?room=${onlineRoomCode}`;
    const copyText = `來玩《奇幻群島 3D 大富翁》！房號：${onlineRoomCode}｜快速加入連結：${shareUrl}`;
    try {
      await navigator.clipboard.writeText(copyText);
      showToast(`📋 已複製房號 ${onlineRoomCode} 與邀請連結！`);
    } catch {
      showToast(`📋 請分享 4 位數房號：${onlineRoomCode}`);
    }
  });
}

if (joinRoomInputEl) {
  joinRoomInputEl.addEventListener('input', () => {
    joinRoomInputEl.value = joinRoomInputEl.value.replace(/\D/g, '').slice(0, 4);
  });
}

if (btnJoinRoomEl) {
  btnJoinRoomEl.addEventListener('click', () => {
    audio.unlock();
    audio.playUiClick();
    const code = (joinRoomInputEl?.value || '').replace(/\D/g, '').slice(0, 4);
    if (code.length !== 4) {
      showToast('⚠️ 請先輸入完整的 4 位數字房間代碼！');
      return;
    }
    onlineRoomCode = code;
    onlineRole = 'guest';
    onlineConnected = false;
    syncPlayModeUI();
    mp.joinRoom(code);
  });
}

if (btnDisconnectRoomEl) {
  btnDisconnectRoomEl.addEventListener('click', () => {
    audio.playUiClick();
    clearGuestAutoRetry();
    mp.disconnect();
    clearSavedOnlineSession();
    onlineConnected = false;
    onlineRole = null;
    onlineRoomCode = '';
    if (hostRoomCodeEl) hostRoomCodeEl.textContent = '----';
    if (btnCopyRoomEl) btnCopyRoomEl.disabled = true;
    syncPlayModeUI();
    renderCharSelect();
    renderResumeRoomCard();
  });
}

document.querySelectorAll('.mode-card').forEach((card) => {
  card.addEventListener('click', () => {
    audio.unlock();
    audio.playUiClick();
    selectedGameMode = card.dataset.mode;
    syncModeCardsUI();
    if (playMode === 'online' && onlineConnected) {
      mp.send({ type: 'mode_sync', mode: selectedGameMode });
    }
  });
});

document.getElementById('btn-go-char-select').addEventListener('click', () => {
  audio.unlock();
  audio.playUiClick();
  if (playMode === 'online' && !onlineConnected) {
    showToast('⚠️ 請先「產生房號」等待好友加入，或輸入 4 位數字「加入房間」！');
    return;
  }
  if (playMode === 'online' && onlineConnected) {
    mp.send({ type: 'enter_char_select', mode: selectedGameMode });
  }
  introOverlayEl.classList.add('hidden');
  charOverlayEl.classList.remove('hidden');
  renderCharSelect();
});

document.getElementById('btn-back-intro').addEventListener('click', () => {
  audio.playUiClick();
  charOverlayEl.classList.add('hidden');
  renderResumeRoomCard();
  introOverlayEl.classList.remove('hidden');
  if (playMode === 'online' && onlineConnected) {
    mp.send({ type: 'back_to_lobby' });
  }
});

// Check URL ?room=XXXX parameter & saved resume session on load
(() => {
  const roomParam = new URLSearchParams(window.location.search).get('room');
  if (roomParam && /^\d{4}$/.test(roomParam)) {
    playMode = 'online';
    if (joinRoomInputEl) joinRoomInputEl.value = roomParam;
    setOnlineStatusUI(`已自動填入邀請房號 ${roomParam}，請點擊「加入房間」即可連線`, 'idle');
  }
  syncPlayModeUI();
  renderResumeRoomCard();
})();

if (btnPickP1El) {
  btnPickP1El.addEventListener('click', () => {
    audio.playUiClick();
    localPickingSlot = 0;
    renderCharSelect();
  });
}

if (btnPickP2El) {
  btnPickP2El.addEventListener('click', () => {
    audio.playUiClick();
    localPickingSlot = 1;
    renderCharSelect();
  });
}

function renderCharSelect() {
  const isOnline = playMode === 'online' && onlineConnected;
  const isHotseat = isLocal2P();
  const activeIdx = isOnline
    ? (onlineRole === 'host' ? hostCharIdx : guestCharIdx)
    : isHotseat
      ? (localPickingSlot === 0 ? localP1CharIdx : localP2CharIdx)
      : selectedCharIdx;
  const peerIdx = isOnline ? (onlineRole === 'host' ? guestCharIdx : hostCharIdx) : -1;

  charEntitiesEl.innerHTML = CHARACTER_ROSTER.map((c, idx) => {
    const pos = c.slotPos;
    const isSel = isHotseat ? idx === activeIdx : idx === activeIdx;
    const isP1 = isHotseat && idx === localP1CharIdx;
    const isP2 = isHotseat && idx === localP2CharIdx;
    const isPeer = isOnline && idx === peerIdx;
    return `
      <button
        type="button"
        class="char-entity ${isSel ? 'active' : ''} ${isPeer || isP2 ? 'peer-picked' : ''}"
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
        ${isPeer ? '<span class="char-entity-peer-badge">好友已選</span>' : ''}
        ${isP1 ? '<span class="char-entity-p1-badge">1P</span>' : ''}
        ${isP2 ? '<span class="char-entity-peer-badge">2P</span>' : ''}
      </button>
    `;
  }).join('');

  if (onlineCharBannerEl) {
    onlineCharBannerEl.classList.toggle('hidden', !isOnline);
    if (isOnline) {
      if (charRoomBadgeEl) charRoomBadgeEl.textContent = `🌐 房號 ${onlineRoomCode}`;
      const myChar = CHARACTER_ROSTER[activeIdx];
      const peerChar = CHARACTER_ROSTER[peerIdx];
      if (onlineCharStatusTextEl) {
        onlineCharStatusTextEl.textContent =
          onlineRole === 'host'
            ? `你：${myChar.name}｜好友：${peerChar.name}・確認後點擊中間骰子開始！`
            : `你：${myChar.name}｜房主：${peerChar.name}・等待房主點擊中間骰子開始！`;
      }
    }
  }

  if (local2pCharBarEl) {
    local2pCharBarEl.classList.toggle('hidden', !isHotseat);
    if (isHotseat) {
      const p1Char = CHARACTER_ROSTER[localP1CharIdx];
      const p2Char = CHARACTER_ROSTER[localP2CharIdx];
      if (btnPickP1El) {
        btnPickP1El.classList.toggle('active', localPickingSlot === 0);
        btnPickP1El.textContent = `${localPickingSlot === 0 ? '🔴 正在選' : '🔴 切換選'}「玩家 1」：${p1Char.name}`;
      }
      if (btnPickP2El) {
        btnPickP2El.classList.toggle('active', localPickingSlot === 1);
        btnPickP2El.textContent = `${localPickingSlot === 1 ? '🔵 正在選' : '🔵 切換選'}「玩家 2」：${p2Char.name}`;
      }
    }
  }

  const startTagEl = startGameBtn.querySelector('.char-start-dice-tag');
  if (isOnline && onlineRole === 'guest') {
    startGameBtn.disabled = true;
    if (startTagEl) startTagEl.textContent = '等房主開始';
  } else {
    startGameBtn.disabled = false;
    if (startTagEl) startTagEl.textContent = '開始遊戲';
  }

  const sel = CHARACTER_ROSTER[activeIdx];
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
      const clickedIdx = Number(btn.dataset.cidx);
      if (isOnline) {
        if (clickedIdx === peerIdx) {
          showToast('⚠️ 好友已選擇此角色，請選另一位角色！');
          return;
        }
        if (onlineRole === 'host') hostCharIdx = clickedIdx;
        else guestCharIdx = clickedIdx;
        selectedCharIdx = clickedIdx;
        mp.send({ type: 'char_select', role: onlineRole, charIdx: clickedIdx });
      } else if (isHotseat) {
        const otherIdx = localPickingSlot === 0 ? localP2CharIdx : localP1CharIdx;
        if (clickedIdx === otherIdx) {
          showToast('⚠️ 另一位玩家已選擇此角色，請選擇其他夥伴！');
          return;
        }
        if (localPickingSlot === 0) localP1CharIdx = clickedIdx;
        else localP2CharIdx = clickedIdx;
      } else {
        selectedCharIdx = clickedIdx;
      }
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
const p1ShieldChipEl = document.getElementById('p1-shield-chip');
const p2ShieldChipEl = document.getElementById('p2-shield-chip');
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
const labelsContainerEl = document.getElementById('labels');
const monopolyBarEl = document.getElementById('monopoly-bar');
const toggleHudBtn = document.getElementById('btn-toggle-hud');
const hudToggleArrowEl = document.getElementById('hud-toggle-arrow');
const hudToggleTextEl = document.getElementById('hud-toggle-text');
const toggleLabelsBtn = document.getElementById('btn-toggle-labels');
const eyeOpenIconEl = document.getElementById('eye-icon-open');
const eyeOffIconEl = document.getElementById('eye-icon-off');
const emoteControlWrapEl = document.getElementById('emote-control-wrap');
const emoteToggleBtn = document.getElementById('btn-emote-toggle');
const emotePickerEl = document.getElementById('emote-picker');
const emoteChatInputEl = document.getElementById('emote-chat-input');
const sendChatBtn = document.getElementById('btn-send-chat');
const chatFeedEl = document.getElementById('chat-feed');
const p1AvatarEl = document.getElementById('p1-avatar');
const p2AvatarEl = document.getElementById('p2-avatar');
const gameStatusEl = document.getElementById('game-status');

const gameModalEl = document.getElementById('game-modal');
const modalBadgeEl = document.getElementById('modal-badge');
const modalEmoteWrapEl = document.getElementById('modal-emote-wrap');
const modalEmoteImgEl = document.getElementById('modal-emote-img');
const modalEmoteSpeakerEl = document.getElementById('modal-emote-speaker');
const modalTitleEl = document.getElementById('modal-title');
const modalDescEl = document.getElementById('modal-desc');
const modalActionsEl = document.getElementById('modal-actions');

const VALID_EMOTE_CHARS = new Set(['richie', 'rocky', 'zimilu', 'afu']);
const VALID_EMOTE_MOODS = new Set(['normal', 'happy', 'angry', 'sad', 'shock']);
const hudAvatarMoodTimers = new Map();

function getEmoteUrl(charId, mood = 'normal') {
  const safeChar = VALID_EMOTE_CHARS.has(charId) ? charId : 'richie';
  const safeMood = VALID_EMOTE_MOODS.has(mood) ? mood : 'normal';
  return `./assets/emote_${safeChar}_${safeMood}.png`;
}

function getHudAvatarElForPlayer(playerIdx) {
  if (!players.length) return null;
  const leftId = isLocal2P() ? players[0]?.id : getLocalPlayer()?.id;
  return playerIdx === leftId ? p1AvatarEl : p2AvatarEl;
}

function setPlayerHudMood(playerIdx, mood = 'normal', durationMs = 2600) {
  const player = players[playerIdx];
  const img = getHudAvatarElForPlayer(playerIdx);
  if (!player || !img) return;
  const safeMood = VALID_EMOTE_MOODS.has(mood) ? mood : 'normal';
  const nextUrl = getEmoteUrl(player.charId, safeMood);
  img.src = nextUrl;
  img.alt = `${player.charName} ${safeMood}`;
  img.classList.remove('react-pop');
  void img.offsetWidth;
  img.classList.add('react-pop');
  const prevTimer = hudAvatarMoodTimers.get(playerIdx);
  if (prevTimer) clearTimeout(prevTimer);
  if (durationMs > 0) {
    const timer = setTimeout(() => {
      hudAvatarMoodTimers.delete(playerIdx);
      if (gameOver || !players[playerIdx]) return;
      img.src = getEmoteUrl(players[playerIdx].charId, 'normal');
    }, durationMs);
    hudAvatarMoodTimers.set(playerIdx, timer);
  } else {
    hudAvatarMoodTimers.delete(playerIdx);
  }
}

function updateHudAvatars(resetMood = true) {
  if (!players.length) return;
  const leftP = isLocal2P() ? players[0] : getLocalPlayer();
  const rightP = isLocal2P() ? players[1] : getOpponentPlayer();
  if (resetMood) {
    for (const timer of hudAvatarMoodTimers.values()) clearTimeout(timer);
    hudAvatarMoodTimers.clear();
  }
  if (p1AvatarEl && leftP) {
    p1AvatarEl.src = getEmoteUrl(leftP.charId, 'normal');
    p1AvatarEl.alt = `${leftP.charName}頭像`;
  }
  if (p2AvatarEl && rightP) {
    p2AvatarEl.src = getEmoteUrl(rightP.charId, 'normal');
    p2AvatarEl.alt = `${rightP.charName}頭像`;
  }
}

function refreshEmotePickerStickers() {
  if (!emotePickerEl || !players.length) return;
  const ctrl = getActiveLocalController() || players[0];
  if (!ctrl) return;
  emotePickerEl.querySelectorAll('img[data-emote-img]').forEach((img) => {
    if (img.dataset.charId === ctrl.charId) return;
    img.dataset.charId = ctrl.charId;
    img.src = getEmoteUrl(ctrl.charId, img.dataset.emoteImg);
    img.alt = `${ctrl.charName} ${img.dataset.emoteImg}`;
  });
}

function getPriceMultiplier() {
  return inflationActive ? 2 : 1;
}

function getEffectiveCost(isl) {
  return (isl?.cost || 0) * getPriceMultiplier();
}

function getEffectiveToll(isl) {
  return Math.round(getEffectiveCost(isl) * 0.35);
}

function initPlayersWithSelection(forcedHostCharIdx = null, forcedGuestCharIdx = null) {
  clearAllEmotes();
  players.forEach((p) => scene.remove(p.token.mesh));

  const isOnline = playMode === 'online' && onlineConnected;
  const isHotseat = isLocal2P();
  localPlayerIdx = isOnline ? (onlineRole === 'host' ? 0 : 1) : 0;

  let c1Idx = 0;
  let c2Idx = 1;
  if (isOnline) {
    c1Idx = forcedHostCharIdx ?? hostCharIdx;
    c2Idx = forcedGuestCharIdx ?? guestCharIdx;
  } else if (isHotseat) {
    c1Idx = localP1CharIdx;
    c2Idx = localP2CharIdx;
  } else {
    c1Idx = selectedCharIdx;
    const aiCandidates = CHARACTER_ROSTER
      .map((c, idx) => ({ c, idx }))
      .filter((x) => x.idx !== c1Idx);
    const pickedAI = aiCandidates[Math.floor(Math.random() * aiCandidates.length)];
    c2Idx = pickedAI.idx;
  }

  const c1 = CHARACTER_ROSTER[c1Idx] || CHARACTER_ROSTER[0];
  const c2 = CHARACTER_ROSTER[c2Idx] || CHARACTER_ROSTER[1];

  const t1 = createChibiWalker({
    shirtColor: c1.shirtColor,
    colorHex: c1.colorHex,
    pantsColor: c1.pantsColor,
    hatColor: c1.hatColor,
    style: c1.style,
    model3dImage: c1.model3dImage,
    name: 'P1'
  });
  const t2 = createChibiWalker({
    shirtColor: c2.shirtColor,
    colorHex: c2.colorHex,
    pantsColor: c2.pantsColor,
    hatColor: c2.hatColor,
    style: c2.style,
    model3dImage: c2.model3dImage,
    name: 'P2'
  });

  const p0IsMe = !isOnline || localPlayerIdx === 0;
  const p1IsMe = isOnline && localPlayerIdx === 1;
  const p0Name = isHotseat ? `玩家1 (${c1.name})` : `${p0IsMe ? '你' : '好友'} (${c1.name})`;
  const p0Short = isHotseat ? '玩家1' : (p0IsMe ? '你' : '好友');
  const p1Name = isHotseat ? `玩家2 (${c2.name})` : `${isOnline ? (p1IsMe ? '你' : '好友') : '電腦'} (${c2.name})`;
  const p1Short = isHotseat ? '玩家2' : (isOnline ? (p1IsMe ? '你' : '好友') : '電腦');

  players = [
    {
      id: 0,
      charId: c1.id,
      charName: c1.name,
      charEnName: c1.enName,
      name: p0Name,
      shortName: p0Short,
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
      bubble: null,
      offset: new THREE.Vector3(-0.48, 0, 1.05)
    },
    {
      id: 1,
      charId: c2.id,
      charName: c2.name,
      charEnName: c2.enName,
      name: p1Name,
      shortName: p1Short,
      color: c2.colorHex,
      isAI: !isOnline && !isHotseat,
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
      bubble: null,
      offset: new THREE.Vector3(0.48, 0, 1.05)
    }
  ];

  const startIsl = ISLANDS[0];
  players.forEach((p) => {
    p.token.mesh.scale.setScalar(1.25);
    if (p.token.setShieldCount) p.token.setShieldCount(0);
    scene.add(p.token.mesh);
    p.token.mesh.position.copy(axialToWorld(startIsl.q, startIsl.r, startIsl.elevation + 0.2)).add(p.offset);
  });

  const me = getLocalPlayer();
  const opp = getOpponentPlayer();
  p1NameEl.textContent = me.name;
  p2NameEl.textContent = opp.name;
  p1DotEl.style.background = me.color;
  p2DotEl.style.background = opp.color;
  updateHudAvatars(true);
  refreshEmotePickerStickers();
}

function updateGameHUD(statusText) {
  if (!players.length) return;
  const leftP = isLocal2P() ? players[0] : getLocalPlayer();
  const rightP = isLocal2P() ? players[1] : getOpponentPlayer();
  const ctrlP = getActiveLocalController();
  p1MoneyEl.textContent = `$${leftP.money.toLocaleString()}`;
  p2MoneyEl.textContent = `$${rightP.money.toLocaleString()}`;
  p1PillEl.classList.toggle('active-turn', currentTurn === leftP.id && !gameOver);
  p2PillEl.classList.toggle('active-turn', currentTurn === rightP.id && !gameOver);
  if (statusText) gameStatusEl.textContent = statusText;
  const isMyTurn = isLocalTurn();
  rollDiceBtn.disabled = !isMyTurn;
  if (diceDockEl) diceDockEl.classList.toggle('player-turn', isMyTurn);
  if (emoteToggleBtn) {
    emoteToggleBtn.disabled = !(gameStarted && !gameOver);
  }
  if (ctrlP) {
    const maxTolls = Math.min(5, Math.max(0, ...Object.values(ctrlP.tollPaidByTarget || {})));
    const readyNow = ctrlP.skillReady;
    useSkillBtn.disabled = !(readyNow && isMyTurn);
    useSkillBtn.classList.toggle('ready', readyNow);
    useSkillBtn.classList.toggle('locked', !readyNow);
    skillBtnLabelEl.textContent = readyNow ? ctrlP.skill.name : (isLocal2P() ? `${ctrlP.shortName}技能` : '必殺技能');
    skillChargePillEl.textContent = readyNow ? 'MAX!' : `${maxTolls}/5`;
    useSkillBtn.title = `${ctrlP.skill.name}（${ctrlP.skill.condition}）：${ctrlP.skill.desc}`;
  }
  if (leftP && p1ShieldChipEl) {
    p1ShieldChipEl.classList.toggle('hidden', leftP.freeRentShields <= 0);
    p1ShieldChipEl.textContent = `🛡️×${leftP.freeRentShields}`;
  }
  if (rightP) {
    if (p2ShieldChipEl) {
      p2ShieldChipEl.classList.toggle('hidden', rightP.freeRentShields <= 0);
      p2ShieldChipEl.textContent = `🛡️×${rightP.freeRentShields}`;
    }
    if (p2SkillChipEl) {
      const oppTolls = Math.min(5, Math.max(0, ...Object.values(rightP.tollPaidByTarget || {})));
      p2SkillChipEl.textContent = rightP.skillReady ? '⚡MAX!' : `⚡${oppTolls}/5`;
      p2SkillChipEl.classList.toggle('ready', !!rightP.skillReady);
    }
  }
  if (inflationPillEl) {
    inflationPillEl.classList.toggle('hidden', !inflationActive);
  }
  refreshEmotePickerStickers();
}

function showModal({ badge, title, desc, themeClass = '', emoteCharId = null, emoteMood = 'normal', emoteSpeaker = '', buttons }) {
  gameModalEl.classList.remove('modal-chance', 'modal-fate');
  if (themeClass) gameModalEl.classList.add(themeClass);
  modalBadgeEl.textContent = badge;
  if (modalEmoteWrapEl && modalEmoteImgEl) {
    if (emoteCharId) {
      const safeMood = VALID_EMOTE_MOODS.has(emoteMood) ? emoteMood : 'normal';
      modalEmoteImgEl.src = getEmoteUrl(emoteCharId, safeMood);
      modalEmoteImgEl.className = `modal-emote-img mood-${safeMood}`;
      modalEmoteImgEl.alt = emoteSpeaker ? `${emoteSpeaker} 表情` : '角色表情';
      if (modalEmoteSpeakerEl) {
        modalEmoteSpeakerEl.textContent = emoteSpeaker || '';
        modalEmoteSpeakerEl.style.display = emoteSpeaker ? '' : 'none';
      }
      modalEmoteWrapEl.classList.remove('hidden');
    } else {
      modalEmoteWrapEl.classList.add('hidden');
    }
  }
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
  updateGameHUD();
}

const settlementOverlayEl = document.getElementById('settlement-overlay');
const settlementTitleEl = document.getElementById('settlement-title');
const settlementReasonEl = document.getElementById('settlement-reason');
const settlementEmoteStageEl = document.getElementById('settlement-emote-stage');
const settlementArtWrapEl = document.getElementById('settlement-art-wrap');
const settlementArtSpriteEl = document.getElementById('settlement-art-sprite');
const settlementGridEl = document.getElementById('settlement-grid');

document.getElementById('btn-settle-reselect').addEventListener('click', () => {
  audio.playUiClick();
  settlementOverlayEl.classList.add('hidden');
  renderResumeRoomCard();
  introOverlayEl.classList.remove('hidden');
  syncPlayModeUI();
});

document.getElementById('btn-settle-replay').addEventListener('click', () => {
  audio.playUiClick();
  settlementOverlayEl.classList.add('hidden');
  if (playMode === 'online' && onlineConnected) {
    mp.send({ type: 'rematch' });
  }
  startNewGame(hostCharIdx, guestCharIdx);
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
  clearGuestAutoRetry();
  hideReconnectModal();
  clearSavedOnlineSession();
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
  const soundOutcome = isLocal2P()
    ? (winnerId !== -1 ? 'win' : 'draw')
    : (winnerId === localPlayerIdx ? 'win' : winnerId !== -1 ? 'lose' : 'draw');
  audio.playGameOver(soundOutcome);
  settlementTitleEl.textContent = titleText;
  settlementReasonEl.textContent = reasonText;

  if (winnerId !== -1 && players[0] && players[1]) {
    const winner = players[winnerId];
    const loser = players[1 - winnerId];
    setPlayerHudMood(winner.id, 'happy', 0);
    setPlayerHudMood(loser.id, 'sad', 0);
    if (settlementEmoteStageEl) {
      settlementEmoteStageEl.classList.remove('hidden');
      settlementEmoteStageEl.innerHTML = `
        <div class="settle-emote-duo">
          <div class="settle-emote-fighter settle-emote-winner">
            <span class="settle-crown-badge" aria-hidden="true">👑</span>
            <img class="settle-emote-img" src="${getEmoteUrl(winner.charId, 'happy')}" alt="${winner.charName} 勝利" />
            <span class="settle-emote-tag">🏆 勝・${winner.shortName}</span>
          </div>
          <div class="settle-emote-fighter settle-emote-loser">
            <img class="settle-emote-img" src="${getEmoteUrl(loser.charId, 'sad')}" alt="${loser.charName} 落敗" />
            <span class="settle-emote-tag">💧 敗・${loser.shortName}</span>
          </div>
        </div>
      `;
    }
    const coords = WIN_LOSE_SPRITE_MAP[`${winner.charId}_${loser.charId}`];
    if (coords) {
      settlementArtWrapEl.style.display = 'block';
      settlementArtSpriteEl.style.backgroundPosition = `${(coords[0] / 3) * 100}% ${(coords[1] / 2) * 100}%`;
    } else {
      settlementArtWrapEl.style.display = 'none';
    }
  } else {
    if (settlementEmoteStageEl && players[0] && players[1]) {
      setPlayerHudMood(0, 'normal', 0);
      setPlayerHudMood(1, 'normal', 0);
      settlementEmoteStageEl.classList.remove('hidden');
      settlementEmoteStageEl.innerHTML = `
        <div class="settle-emote-duo">
          <div class="settle-emote-fighter">
            <img class="settle-emote-img" src="${getEmoteUrl(players[0].charId, 'normal')}" alt="${players[0].charName} 平手" />
            <span class="settle-emote-tag">🤝 平手・${players[0].shortName}</span>
          </div>
          <div class="settle-emote-fighter">
            <img class="settle-emote-img" src="${getEmoteUrl(players[1].charId, 'normal')}" alt="${players[1].charName} 平手" />
            <span class="settle-emote-tag">🤝 平手・${players[1].shortName}</span>
          </div>
        </div>
      `;
    } else if (settlementEmoteStageEl) {
      settlementEmoteStageEl.classList.add('hidden');
    }
    settlementArtWrapEl.style.display = 'none';
  }

  settlementGridEl.innerHTML = players
    .map((p) => {
      const owned = getOwnedIslands(p);
      const propVal = owned.reduce((s, isl) => s + getEffectiveCost(isl), 0);
      const total = p.money + propVal;
      const isWinner = p.id === winnerId;
      const avatarMood = isWinner ? 'happy' : winnerId === -1 ? 'normal' : 'sad';
      const avatarUrl = getEmoteUrl(p.charId, avatarMood);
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

let pendingRemoteCard = null;
let awaitingRemoteCardFor = null;
let pendingRemoteBuy = null;
let awaitingRemoteBuy = null;
let pendingRemoteTurnAck = false;
let awaitingRemoteTurnAck = false;

function startNewGame(forcedHostCharIdx = null, forcedGuestCharIdx = null) {
  gameStarted = true;
  gameOver = false;
  isAnimatingMove = false;
  inflationActive = false;
  pendingAfterInflation = null;
  pendingSkillAction = null;
  pendingAfterSkillComplete = null;
  activeCamOrbit = null;
  pendingRemoteCard = null;
  awaitingRemoteCardFor = null;
  pendingRemoteBuy = null;
  awaitingRemoteBuy = null;
  pendingRemoteTurnAck = false;
  awaitingRemoteTurnAck = false;
  skillFxOverlayEl.classList.add('hidden');
  inflationOverlayEl.classList.add('hidden');
  gameModalEl.classList.add('hidden');
  if (inflationPillEl) inflationPillEl.classList.add('hidden');
  if (chatFeedEl) chatFeedEl.innerHTML = '';
  if (settlementEmoteStageEl) settlementEmoteStageEl.classList.add('hidden');
  currentTurn = 0;
  ownership.clear();
  ISLANDS.forEach((isl) => world.setIslandOwner(isl.id, null));
  applyWorldHour(8);
  initPlayersWithSelection(forcedHostCharIdx, forcedGuestCharIdx);
  syncPlayModeUI();
  updateGameHUD(
    isLocal2P()
      ? `輪到 ${players[0].name} 擲骰子！`
      : isLocalTurn()
        ? '輪到你擲骰子！'
        : `⏳ 等待 ${getOpponentPlayer().name} 擲骰子…`
  );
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
  saveOnlineSession();
}

let isStartingSpin = false;
function triggerStartSpinAndLaunch(hIdx = hostCharIdx, gIdx = guestCharIdx) {
  if (isStartingSpin) return;
  isStartingSpin = true;
  audio.unlock();
  audio.playDiceRoll(520);
  startGameBtn.classList.add('spinning');
  setTimeout(() => {
    startGameBtn.classList.remove('spinning');
    isStartingSpin = false;
    audio.playGameStart();
    charOverlayEl.classList.add('hidden');
    runLoadingSequence({
      durationMs: 1200,
      onDone: () => startNewGame(hIdx, gIdx)
    });
  }, 560);
}

startGameBtn.addEventListener('click', () => {
  if (isStartingSpin) return;
  if (playMode === 'online' && onlineConnected) {
    if (onlineRole !== 'host') {
      showToast('⏳ 請等待房主點擊骰子開始遊戲！');
      return;
    }
    mp.send({ type: 'start_game', mode: selectedGameMode, hostCharIdx, guestCharIdx });
  }
  triggerStartSpinAndLaunch(hostCharIdx, guestCharIdx);
});

function checkInflationTrigger(onAfter) {
  if (inflationActive || gameOver || !players[0] || !players[1]) return false;
  if (players[0].money < 20000 || players[1].money < 20000) return false;

  inflationActive = true;
  isAnimatingMove = true;
  pendingAfterInflation = onAfter || null;

  const me = isLocal2P() ? players[0] : getLocalPlayer();
  const opp = isLocal2P() ? players[1] : getOpponentPlayer();
  if (inflationPillEl) inflationPillEl.classList.remove('hidden');
  inflationCashReadoutEl.textContent = `雙方現金皆已達 $20,000 以上（${me.shortName} $${me.money.toLocaleString()}｜${opp.shortName} $${opp.money.toLocaleString()}）！`;
  audio.playInflationAlert();
  setPlayerHudMood(0, 'shock', 3600);
  setPlayerHudMood(1, 'shock', 3600);
  showToast('📈 通貨膨脹爆發！全島地價與過路費全面上漲 2 倍！');

  if (playMode === 'online' && onlineConnected && currentTurn !== localPlayerIdx) {
    closeInflationFxBtn.disabled = true;
    closeInflationFxBtn.textContent = '⏳ 等待對方確認通膨通知…';
  } else {
    closeInflationFxBtn.disabled = false;
    closeInflationFxBtn.textContent = '💥 了解！開始瘋狂物價時代';
  }

  inflationOverlayEl.classList.add('hidden');
  void inflationOverlayEl.offsetWidth;
  inflationOverlayEl.classList.remove('hidden');
  updateGameHUD('📈 觸發通貨膨脹！所有物價與過路費 ×2！');
  return true;
}

function proceedCloseInflationFx() {
  audio.playUiClick();
  inflationOverlayEl.classList.add('hidden');
  const cb = pendingAfterInflation;
  pendingAfterInflation = null;
  isAnimatingMove = false;
  updateGameHUD();
  if (cb) cb();
}

closeInflationFxBtn.addEventListener('click', () => {
  if (playMode === 'online' && onlineConnected) {
    if (currentTurn !== localPlayerIdx) return;
    mp.send({ type: 'close_inflation_fx' });
  }
  proceedCloseInflationFx();
});

function hasOpponentPropertyAhead(player, opp, stepsAhead = 6) {
  for (let s = 1; s <= stepsAhead; s++) {
    const isl = ISLANDS[(player.tileIdx + s) % ISLANDS.length];
    if (isl && ownership.get(isl.id) === opp.id) return true;
  }
  return false;
}

function getEmptyPurchasableIslands() {
  return ISLANDS.filter((isl) => isl.cost > 0 && !ownership.has(isl.id));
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
    const emptyIslands = getEmptyPurchasableIslands();
    return emptyIslands.length > 0 || ai.money < 1500;
  }
  if (ai.charId === 'zimilu') {
    const humanOwned = getOwnedIslands(human);
    return (humanOwned.length >= 1 && human.money >= 800) || humanOwned.length >= 2 || ai.money < 1500;
  }
  return getOwnedIslands(human).length >= 2 || hasOpponentPropertyAhead(ai, human, 6) || ai.money < 1800;
}

function endTurn() {
  awaitingRemoteCardFor = null;
  awaitingRemoteBuy = null;
  awaitingRemoteTurnAck = false;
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
    if (nextP.skillReady && shouldAICastSkill(nextP, players[1 - nextP.id])) {
      updateGameHUD(`🚨 ${nextP.name} 判斷時機成熟・發動「${nextP.skill.name}」！`);
      showToast(`🚨 注意！${nextP.name} 準備釋放必殺技「${nextP.skill.name}」！`);
      setTimeout(() => {
        castCharacterSkill(nextP.id, () => {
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

  if (isLocal2P()) {
    updateGameHUD(`輪到 ${nextP.name} 擲骰子！`);
    showToast(`🎲 換 ${nextP.name} 的回合！`);
  } else if (isPlayerLocal(nextP)) {
    updateGameHUD('輪到你擲骰子！');
  } else {
    updateGameHUD(`⏳ 等待 ${nextP.name} 擲骰子…`);
  }
  saveOnlineSession();
}

let activeHop = null;

const moveStepBannerEl = document.getElementById('move-step-banner');
const moveStepAvatarEl = document.getElementById('move-step-avatar');
const moveStepNameEl = document.getElementById('move-step-name');
const moveStepTextEl = document.getElementById('move-step-text');

function setMovingBubble(player, visible, text = '') {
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
        audio.playCoinBurst(5, 0.35);
        setPlayerHudMood(player.id, 'happy', 2600);
        updateGameHUD(`${player.name} 通過起點 +$2,000！世界時間 ${newTimeLabel}`);
        showToast(`🎉 ${player.name} 踩到起點！+$2,000｜⏰ ${newTimeLabel}`);
        world.spawnBurst(pB.clone().add(new THREE.Vector3(0, 1.0, 0)), [0xffe600, 0xfacc15, 0xffffff], 24);
      }
      animateSteps(player, steps - 1, onFinish, stepCounter + 1);
    }
  };
}

// 角色喜怒哀樂互動表情與氣泡對話系統 (含音效、透明貼圖與聯機同步)
const EMOTE_PRESETS = {
  joy: { mood: 'happy', label: '喜', phrase: '超開心啦！', colors: [0xfacc15, 0xf97316, 0xffffff], cls: 'emote-joy' },
  angry: { mood: 'angry', label: '怒', phrase: '氣噗噗！', colors: [0xef4444, 0xf97316, 0x111111], cls: 'emote-angry' },
  sad: { mood: 'sad', label: '哀', phrase: '嗚嗚嗚…', colors: [0x38bdf8, 0x6366f1, 0xffffff], cls: 'emote-sad' },
  laugh: { mood: 'normal', label: '樂', phrase: '哈哈太爽啦！', colors: [0xec4899, 0xfacc15, 0x22d3ee], cls: 'emote-laugh' },
  shock: { mood: 'shock', label: '驚', phrase: '哇！嚇一大跳！', colors: [0xa855f7, 0xfacc15, 0xffffff], cls: 'emote-shock' }
};

const activeEmotes = new Map();

function pushChatBubble(player, emoteKey, text) {
  if (!chatFeedEl || !player) return;
  const preset = EMOTE_PRESETS[emoteKey] || EMOTE_PRESETS.joy;
  const msgText = String(text || preset.phrase).trim().slice(0, 32);
  if (!msgText) return;

  const item = document.createElement('div');
  item.className = `chat-bubble-item ${preset.cls}`;

  const stickerImg = document.createElement('img');
  stickerImg.className = 'chat-bubble-sticker';
  stickerImg.src = getEmoteUrl(player.charId, preset.mood);
  stickerImg.alt = `${player.charName} ${preset.label}`;

  const body = document.createElement('div');
  body.className = 'chat-bubble-body';

  const speaker = document.createElement('span');
  speaker.className = 'chat-bubble-speaker';
  speaker.textContent = player.name;

  const msg = document.createElement('span');
  msg.className = 'chat-bubble-msg';
  msg.textContent = msgText;

  body.appendChild(speaker);
  body.appendChild(msg);
  item.appendChild(stickerImg);
  item.appendChild(body);
  chatFeedEl.appendChild(item);

  while (chatFeedEl.children.length > 3) {
    chatFeedEl.removeChild(chatFeedEl.firstElementChild);
  }
  setTimeout(() => {
    if (item.parentNode === chatFeedEl) {
      chatFeedEl.removeChild(item);
    }
  }, 4500);
}

function clearPlayerEmote(playerIdx) {
  const entry = activeEmotes.get(playerIdx);
  if (!entry) return;
  if (entry.timer) clearTimeout(entry.timer);
  if (entry.obj) scene.remove(entry.obj);
  activeEmotes.delete(playerIdx);
}

function clearAllEmotes() {
  for (const idx of Array.from(activeEmotes.keys())) {
    clearPlayerEmote(idx);
  }
}

function triggerPlayerEmote(playerIdx, emoteKey, broadcast = false, customText = '') {
  const player = players[playerIdx];
  const preset = EMOTE_PRESETS[emoteKey];
  if (!gameStarted || gameOver || !player || !preset) return;

  const cleanText = typeof customText === 'string' ? customText.trim().slice(0, 24) : '';
  const displayText = cleanText || preset.phrase;

  if (broadcast && playMode === 'online' && onlineConnected) {
    mp.send({ type: 'player_emote', playerIdx, emoteKey, text: cleanText });
  }

  clearPlayerEmote(playerIdx);

  const wrapper = document.createElement('div');
  const bubbleEl = document.createElement('div');
  bubbleEl.className = `emote-3d-bubble ${preset.cls}`;

  const sticker = document.createElement('img');
  sticker.className = 'emote-3d-sticker';
  sticker.src = getEmoteUrl(player.charId, preset.mood);
  sticker.alt = `${player.charName} ${preset.label}`;

  const tagEl = document.createElement('span');
  tagEl.className = 'emote-3d-tag';
  tagEl.textContent = preset.label;

  const textEl = document.createElement('span');
  textEl.textContent = displayText;

  bubbleEl.appendChild(sticker);
  bubbleEl.appendChild(tagEl);
  bubbleEl.appendChild(textEl);
  wrapper.appendChild(bubbleEl);

  const obj = new CSS2DObject(wrapper);
  obj.position.copy(player.token.mesh.position).add(new THREE.Vector3(0, 2.35, 0));
  scene.add(obj);

  setPlayerHudMood(playerIdx, preset.mood, 2800);
  pushChatBubble(player, emoteKey, displayText);

  audio.playEmote(emoteKey);
  world.spawnBurst(
    player.token.mesh.position.clone().add(new THREE.Vector3(0, 1.35, 0)),
    preset.colors,
    18
  );

  const timer = setTimeout(() => {
    clearPlayerEmote(playerIdx);
  }, 2800);

  activeEmotes.set(playerIdx, { obj, timer });
}

const GOOD_EVENT_CARDS = [
  { title: '🌋 火山探險挖到寶藏！', desc: '獲得意外黃金橫財 +$1,200！', delta: 1200 },
  { title: '🎁 島主節慶紅包放送！', desc: '全島歡慶大發紅包，獲得 +$900！', delta: 900 },
  { title: '🏦 黃金銀行股息入帳！', desc: '投資大豐收，獲利 +$1,500！', delta: 1500 },
  { title: '🌟 流星許願成真！', desc: '魔法願望實現，獲得 +$1,100！', delta: 1100 },
  { title: '🎡 摩天輪VIP貴賓獎金！', desc: '樂園人氣爆棚，進帳 +$750！', delta: 750 },
  { title: '🚂 環島快車觀光分紅！', desc: '鐵路旅客滿滿，分紅 +$850！', delta: 850 },
  { title: '🏘️ 島嶼地產增值補助！', desc: '每擁有一座地產獲得 +$400（保底 +$600）！', bonusPerProp: 400, minDelta: 600 },
  { title: '🔭 星空天文台尋獲隕石！', desc: '稀有星石高價賣出，獲得 +$1,350！', delta: 1350 },
  { title: '🚤 直達起點碼頭便車！', desc: '搭乘海風快艇直返「GO 起點碼頭」並領取 +$2,000！', warpGo: true, delta: 2000 },
  { title: '💎 神秘水晶神諭賜福！', desc: '受到幸運神諭祝福，獲得 +$1,000！', delta: 1000 }
];

const BAD_EVENT_CARDS = [
  { title: '🛍️ 糖果小鎮狂買伴手禮！', desc: '不小心刷卡爆表，花費 -$650！', delta: -650 },
  { title: '🦈 被大白鯊嚇掉錢包！', desc: '荷包落海失血，損失 -$550！', delta: -550 },
  { title: '🌪️ 熱帶海風吹毀陽傘！', desc: '緊急修繕設施費用 -$700！', delta: -700 },
  { title: '🧾 島嶼環境維護稅單！', desc: '繳納全島美化規費 -$800！', delta: -800 },
  { title: '☕ 違規停船進要塞喝茶！', desc: '下回合暫停一次並繳交清潔費 -$300！', delta: -300, skipTurn: true },
  { title: '🧳 彩虹別墅行李超重罰金！', desc: '海運託運超重補費 -$500！', delta: -500 },
  { title: '🔧 地產屋頂漏水大修繕！', desc: '每座名下地產維修費 -$250（無地產改付檢修費 -$400）！', feePerProp: 250, minFee: 400 },
  { title: '🦀 黃金沙灘螃蟹剪破袋！', desc: '金幣沿路掉光光，損失 -$600！', delta: -600 },
  { title: '🌋 溫泉管線壓力過高搶修！', desc: '臨時分攤管線修理費 -$900！', delta: -900 },
  { title: '🎈 樂園熱氣球緊急迫降！', desc: '賠償園方救援費用 -$750！', delta: -750 }
];

function playCoinTransferSequence(payer, receiver, onDone) {
  if (!payer || !receiver || !payer.token || !receiver.token) {
    if (onDone) onDone();
    return;
  }
  isUserDragging = false;
  const fromPos = payer.token.mesh.position.clone();
  const toPos = receiver.token.mesh.position.clone();
  focusOnPlayer(payer);
  setTimeout(() => {
    isUserDragging = false;
    let midSfxPlayed = false;
    audio.playCoinBurst(5, 0.35);
    world.spawnCoinTransfer(fromPos, toPos, {
      count: 24,
      duration: 1.55,
      onProgress(centroid, progress) {
        if (!midSfxPlayed && progress >= 0.45) {
          midSfxPlayed = true;
          audio.playCoinBurst(4, 0.3);
        }
        if (!isUserDragging) {
          camGoalPos = null;
          camGoalTarget = null;
          activeCamOrbit = null;
          const desiredCam = centroid.clone().add(new THREE.Vector3(5.2, 5.6, 7.6));
          camera.position.lerp(desiredCam, 0.24);
          controls.target.lerp(centroid, 0.34);
        }
      },
      onComplete() {
        audio.playCoinBurst(6, 0.42);
        audio.playReceiveRent();
        focusOnPlayer(receiver);
        setTimeout(() => {
          if (onDone) onDone();
        }, 420);
      }
    });
  }, 480);
}

function applyChanceCardOutcome(player, isChance, isGood, pickedIdx, isLocalController) {
  const pool = isGood ? GOOD_EVENT_CARDS : BAD_EVENT_CARDS;
  const picked = pool[pickedIdx] || pool[0];

  let actualDelta = picked.delta || 0;
  if (picked.bonusPerProp) {
    const ownedCount = getOwnedIslands(player).length;
    actualDelta = Math.max(picked.minDelta || 0, ownedCount * picked.bonusPerProp);
  } else if (picked.feePerProp) {
    const ownedCount = getOwnedIslands(player).length;
    actualDelta = -(ownedCount > 0 ? ownedCount * picked.feePerProp : picked.minFee || 400);
  }

  player.money += actualDelta;
  if (picked.skipTurn) player.skipTurn = true;
  if (picked.warpGo) {
    player.tileIdx = 0;
    const startIsl = ISLANDS[0];
    player.token.mesh.position.copy(axialToWorld(startIsl.q, startIsl.r, startIsl.elevation + 0.2)).add(player.offset);
    advanceWorldHour();
    focusOnPlayer(player);
  }

  const luckTag = player.charId === 'zimilu' ? '（✨ 紫米露好運 60%）' : '';
  const outcomeBadge = `${isGood ? '🌟 好運事件' : '⚡ 突發考驗'}${luckTag}`;
  const fullDesc = `${picked.desc}${actualDelta !== 0 ? `（金額變動：${actualDelta >= 0 ? `+$${actualDelta.toLocaleString()}` : `-$${Math.abs(actualDelta).toLocaleString()}`}）` : ''}`;
  const cardMood = isGood ? 'happy' : (picked.skipTurn ? 'angry' : 'sad');
  const cardEmoteKey = isGood ? 'joy' : (picked.skipTurn ? 'angry' : 'sad');

  audio.playChanceCard(isGood);
  setPlayerHudMood(player.id, cardMood, 3200);
  pushChatBubble(player, cardEmoteKey, `${isGood ? '🌟' : '⚡'} ${picked.title}`);
  updateGameHUD(`${player.name}：${picked.title}`);

  if (player.isAI) {
    showToast(`${isChance ? '🎲' : '🔮'} ${player.name}：${picked.title}`);
    setTimeout(endTurn, 1100);
  } else if (isLocalController) {
    showModal({
      badge: `${isChance ? '🎲 機會卡片・CHANCE' : '🔮 命運卡片・FATE'}｜${outcomeBadge}`,
      themeClass: isChance ? 'modal-chance' : 'modal-fate',
      emoteCharId: player.charId,
      emoteMood: cardMood,
      emoteSpeaker: player.name,
      title: isLocal2P() ? `${player.name}：${picked.title}` : picked.title,
      desc: fullDesc,
      buttons: [
        {
          label: '確定',
          primary: true,
          onClick: () => {
            if (playMode === 'online' && onlineConnected) {
              mp.send({ type: 'turn_ack', playerIdx: player.id });
            }
            endTurn();
          }
        }
      ]
    });
  } else {
    showToast(`${isChance ? '🎲' : '🔮'} ${player.name}：${picked.title}`);
    if (pendingRemoteTurnAck) {
      pendingRemoteTurnAck = false;
      endTurn();
    } else {
      awaitingRemoteTurnAck = true;
      showModal({
        badge: `${isChance ? '🎲 機會卡片・CHANCE' : '🔮 命運卡片・FATE'}｜${outcomeBadge}`,
        themeClass: isChance ? 'modal-chance' : 'modal-fate',
        emoteCharId: player.charId,
        emoteMood: cardMood,
        emoteSpeaker: player.name,
        title: `${player.shortName}抽到：${picked.title}`,
        desc: `${fullDesc}（等待對方按確定繼續…）`,
        buttons: [{ label: '知道了', primary: true, onClick: () => {} }]
      });
    }
  }
}

function executeRemoteBuyDecision(player, isl, shouldBuy) {
  const effectiveCost = getEffectiveCost(isl);
  if (shouldBuy) {
    player.money -= effectiveCost;
    ownership.set(isl.id, player.id);
    world.setIslandOwner(isl.id, player.color);
    audio.playBuyProperty();
    setPlayerHudMood(player.id, 'happy', 2400);
    const spot = world.landmarkSpots.get(isl.id);
    if (spot) world.spawnBurst(spot.roofWorld, [0xff2e4c, 0xffe600, 0x00d4ff], 22);
    updateGameHUD(`${player.name} 買下 ${isl.name}（$${effectiveCost.toLocaleString()}）！`);
    showToast(`🏠 ${player.name} 買下「${isl.name}」！`);
  } else {
    audio.playUiClick();
    updateGameHUD(`${player.name} 略過購買 ${isl.name}`);
  }
  setTimeout(endTurn, 500);
}

function handleLanding(player) {
  const isl = ISLANDS[player.tileIdx];
  focusOnPlayer(player);

  if (isl.id === 'volcano_spa') {
    audio.playVolcanoBoom();
    setPlayerHudMood(player.id, 'shock', 3000);
    pushChatBubble(player, 'shock', '🌋 火山爆發噴回起點！');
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
    setPlayerHudMood(player.id, 'angry', 2800);
    pushChatBubble(player, 'angry', '🚔 暫停一回合，好氣喔！');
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

    if (player.isAI || isPlayerLocal(player)) {
      const goodRate = player.charId === 'zimilu' ? 0.6 : 0.5;
      const isGood = Math.random() < goodRate;
      const pool = isGood ? GOOD_EVENT_CARDS : BAD_EVENT_CARDS;
      const pickedIdx = Math.floor(Math.random() * pool.length);
      if (playMode === 'online' && onlineConnected && isPlayerLocal(player)) {
        mp.send({ type: 'chance_result', playerIdx: player.id, isChance, isGood, pickedIdx });
      }
      applyChanceCardOutcome(player, isChance, isGood, pickedIdx, !player.isAI);
    } else if (pendingRemoteCard && pendingRemoteCard.playerIdx === player.id) {
      const msg = pendingRemoteCard;
      pendingRemoteCard = null;
      applyChanceCardOutcome(player, msg.isChance, msg.isGood, msg.pickedIdx, false);
    } else {
      awaitingRemoteCardFor = player.id;
      updateGameHUD(`⏳ 等待 ${player.name} 抽取卡片…`);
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
          setPlayerHudMood(player.id, 'happy', 2400);
          updateGameHUD(`電腦買下 ${isl.name}（$${effectiveCost.toLocaleString()}）！`);
        } else {
          updateGameHUD(`電腦略過購買 ${isl.name}`);
        }
        setTimeout(endTurn, 900);
      } else if (!isPlayerLocal(player)) {
        if (pendingRemoteBuy && pendingRemoteBuy.playerIdx === player.id && pendingRemoteBuy.islandId === isl.id) {
          const buyMsg = pendingRemoteBuy;
          pendingRemoteBuy = null;
          executeRemoteBuyDecision(player, isl, buyMsg.buy);
        } else {
          awaitingRemoteBuy = { playerIdx: player.id, islandId: isl.id };
          updateGameHUD(`⏳ ${player.name} 正在考慮是否購買「${isl.name}」…`);
        }
      } else if (player.money >= effectiveCost) {
        showModal({
          badge: `🏝️ 空地・$${effectiveCost.toLocaleString()}${inflationActive ? ' (📈通膨×2)' : ''}`,
          emoteCharId: player.charId,
          emoteMood: 'normal',
          emoteSpeaker: player.name,
          title: isLocal2P() ? `${player.name} 要買下「${isl.name}」嗎？` : `要買下「${isl.name}」嗎？`,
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
                setPlayerHudMood(player.id, 'happy', 2400);
                const spot = world.landmarkSpots.get(isl.id);
                if (spot) world.spawnBurst(spot.roofWorld, [0xff2e4c, 0xffe600, 0x00d4ff], 22);
                updateGameHUD(`${isLocal2P() ? player.name : '成功'}買下 ${isl.name}！`);
                if (playMode === 'online' && onlineConnected) {
                  mp.send({ type: 'buy_decision', playerIdx: player.id, islandId: isl.id, buy: true });
                }
                endTurn();
              }
            },
            {
              label: '先不要',
              primary: false,
              onClick: () => {
                audio.playUiClick();
                if (playMode === 'online' && onlineConnected) {
                  mp.send({ type: 'buy_decision', playerIdx: player.id, islandId: isl.id, buy: false });
                }
                endTurn();
              }
            }
          ]
        });
      } else {
        audio.playPayRent();
        setPlayerHudMood(player.id, 'sad', 2800);
        const shortage = Math.max(0, effectiveCost - player.money);
        updateGameHUD(`資金不足購買 ${isl.name}`);
        showToast(`💸 資產不足！購買「${isl.name}」還差 $${shortage.toLocaleString()}`);
        showModal({
          badge: `💸 資產不足・$${effectiveCost.toLocaleString()}${inflationActive ? ' (📈通膨×2)' : ''}`,
          emoteCharId: player.charId,
          emoteMood: 'sad',
          emoteSpeaker: player.name,
          title: `${isLocal2P() ? player.name + ' ' : ''}資產不夠，無法購買「${isl.name}」！`,
          desc: `地產價格 $${effectiveCost.toLocaleString()}${inflationActive ? '（通膨 2 倍）' : ''}，目前僅有 $${player.money.toLocaleString()}，還差 $${shortage.toLocaleString()} 才能購買這座島嶼。`,
          buttons: [
            {
              label: '😅 知道了，下次再買',
              primary: true,
              onClick: () => {
                audio.playUiClick();
                if (playMode === 'online' && onlineConnected) {
                  mp.send({ type: 'buy_decision', playerIdx: player.id, islandId: isl.id, buy: false });
                }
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
        isAnimatingMove = true;
        const pPos = player.token.mesh.position.clone();
        flyTo(pPos.clone().add(new THREE.Vector3(4.0, 4.0, 5.8)), pPos.clone().add(new THREE.Vector3(0, 0.78, 0)));
        updateGameHUD(`🛡️ ${player.shortName} 大亨防護盾抵擋過路費！`);
        setTimeout(() => {
          player.freeRentShields -= 1;
          audio.playFlagVanish();
          setPlayerHudMood(player.id, 'happy', 2600);
          setPlayerHudMood(owner.id, 'shock', 2400);
          world.spawnBurst(pPos.clone().add(new THREE.Vector3(0, 0.85, 0)), [0x10b981, 0xfacc15, 0xffffff], 24);
          world.spawnShockwave(pPos, 0x10b981);
          const finishShieldBlock = () => {
            showToast(`🛡️ 大亨防護盾發動！免付 ${owner.shortName} 過路費（剩 ${player.freeRentShields} 次）`);
            updateGameHUD(`🛡️ ${player.name} 防護盾抵禦過路費！剩 ${player.freeRentShields} 層`);
            setTimeout(() => {
              isAnimatingMove = false;
              endTurn();
            }, 620);
          };
          if (player.token.animateBreakOneShield) {
            player.token.animateBreakOneShield(player.freeRentShields, finishShieldBlock);
          } else {
            finishShieldBlock();
          }
        }, 500);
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

      isAnimatingMove = true;
      updateGameHUD(`💰 ${player.shortName} 支付過路費 $${toll.toLocaleString()} 給 ${owner.shortName}…`);
      playCoinTransferSequence(player, owner, () => {
        isAnimatingMove = false;
        updateGameHUD(`${player.name} 付過路費 $${toll.toLocaleString()}！`);
        showToast(
          unlockedNow
            ? `⚡ ${player.shortName} 付滿 5 次過路費！必殺技「${player.skill.name}」已解鎖！`
            : `💸 ${player.shortName} 付給 ${owner.shortName} $${toll.toLocaleString()} 過路費！（${Math.min(5, paidCount)}/5）`
        );

        const isPlayerPaying = isPlayerLocal(player);
        setPlayerHudMood(player.id, 'sad', 3000);
        setPlayerHudMood(owner.id, 'happy', 3000);
        if (unlockedNow) audio.playSkillReady();
        else if (isPlayerPaying) audio.playPayRent();
        else audio.playReceiveRent();

        const isOnlinePassive = playMode === 'online' && onlineConnected && !isPlayerPaying;
        if (isOnlinePassive) {
          if (pendingRemoteTurnAck) {
            pendingRemoteTurnAck = false;
            endTurn();
            return;
          }
          awaitingRemoteTurnAck = true;
        }

        showModal({
          badge: isPlayerPaying
            ? `💸 支付過路費通知${inflationActive ? '・📈通膨×2' : ''}`
            : `💰 收取過路費通知${inflationActive ? '・📈通膨×2' : ''}`,
          emoteCharId: isPlayerPaying ? player.charId : owner.charId,
          emoteMood: isPlayerPaying ? 'sad' : 'happy',
          emoteSpeaker: isPlayerPaying ? player.name : owner.name,
          title: isPlayerPaying
            ? `${isLocal2P() ? player.name + ' ' : ''}踩到 ${owner.name} 的「${isl.name}」！`
            : `${player.name} 踩到你的「${isl.name}」！`,
          desc: isPlayerPaying
            ? `必須支付 35% 過路費 $${toll.toLocaleString()}${inflationActive ? '（通膨 2 倍）' : ''} 給 ${owner.name}！（目前餘額 $${player.money.toLocaleString()}｜累計繳納 ${paidCount}/5 次${unlockedNow ? '，⚡ 必殺技已就緒！' : ''}）`
            : `對方支付給你 $${toll.toLocaleString()}${inflationActive ? '（通膨 2 倍）' : ''} 過路費！（你目前餘額 $${owner.money.toLocaleString()}）`,
          buttons: [
            {
              label: isPlayerPaying ? '💸 忍痛付款' : '😎 太爽啦！收下現金',
              primary: true,
              onClick: () => {
                if (isOnlinePassive) return;
                if (playMode === 'online' && onlineConnected && isPlayerPaying) {
                  mp.send({ type: 'turn_ack', playerIdx: player.id });
                }
                endTurn();
              }
            }
          ]
        });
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

function rollDiceAndMove(forcedDice = null) {
  if (!gameStarted || isAnimatingMove || gameOver) return;
  const player = players[currentTurn];
  const dice = typeof forcedDice === 'number' ? forcedDice : Math.floor(Math.random() * 6) + 1;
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
  if (!isLocalTurn()) return;
  const dice = Math.floor(Math.random() * 6) + 1;
  if (playMode === 'online' && onlineConnected) {
    mp.send({ type: 'roll_dice', playerIdx: currentTurn, dice });
  }
  rollDiceAndMove(dice);
});

const closeSkillFxBtn = document.getElementById('btn-close-skill-fx');
let pendingSkillAction = null;
let pendingAfterSkillComplete = null;
let pendingSkillCasterIdx = 0;

function pickSkillTargetIslandId(caster, opp) {
  if (!caster || !opp) return null;
  if (caster.charId === 'rocky') {
    const emptyIslands = getEmptyPurchasableIslands();
    return emptyIslands.length > 0 ? emptyIslands[Math.floor(Math.random() * emptyIslands.length)].id : null;
  }
  if (caster.charId === 'zimilu') {
    const oppOwned = getOwnedIslands(opp);
    return oppOwned.length > 0 ? oppOwned[Math.floor(Math.random() * oppOwned.length)].id : null;
  }
  return null;
}

function castCharacterSkill(casterIdx = 0, onAfterSkillComplete = null, forcedTargetIslandId = null) {
  const caster = players[casterIdx];
  const opp = players[1 - casterIdx];
  if (!gameStarted || gameOver || !caster || !opp || !caster.skillReady) {
    return;
  }
  isUserDragging = false;
  const isEnemyCast = isLocal2P() ? false : !isPlayerLocal(caster);

  const targetId = caster.skillTargetId ?? opp.id;
  caster.tollPaidByTarget[targetId] = 0;
  caster.skillReady = false;
  caster.skillTargetId = null;
  caster.skillHoldTurns = 0;
  pendingSkillAction = null;
  pendingAfterSkillComplete = onAfterSkillComplete;
  pendingSkillCasterIdx = casterIdx;
  isAnimatingMove = true;

  let resultText = caster.skill.desc;
  if (caster.charId === 'richie') {
    const steal = Math.min(1500, Math.max(0, opp.money));
    opp.money -= steal;
    caster.money += steal + 500;
    pendingSkillAction = { type: 'rich_coins', caster, opp, steal };
    resultText = `${caster.shortName}強勢徵收${opp.shortName} $${steal.toLocaleString()} 並獲得 +$500 幸運紅包，天降黃金雨大豐收！`;
  } else if (caster.charId === 'rocky') {
    const emptyIslands = getEmptyPurchasableIslands();
    const pickedEmpty =
      (forcedTargetIslandId && world.islandById.get(forcedTargetIslandId)) ||
      (emptyIslands.length > 0 ? emptyIslands[Math.floor(Math.random() * emptyIslands.length)] : null);
    if (pickedEmpty && ownership.get(pickedEmpty.id) === undefined) {
      pendingSkillAction = { type: 'rocky_claim', island: pickedEmpty, caster };
      resultText = `${caster.shortName}探險發現無主空地「${pickedEmpty.name}」，即將飛奔過去插上專屬旗幟！`;
    } else {
      caster.money += 1500;
      pendingSkillAction = { type: 'rocky_cash', caster };
      resultText = `場上已無無主空地，${caster.shortName}發掘深海秘寶，直接獲得 +$1,500 探險獎金！`;
    }
  } else if (caster.charId === 'zimilu') {
    const oppOwned = getOwnedIslands(opp);
    const drain = Math.min(1200, Math.max(0, opp.money));
    opp.money -= drain;
    caster.money += drain;
    const targetIsl =
      (forcedTargetIslandId && world.islandById.get(forcedTargetIslandId)) ||
      (oppOwned.length > 0 ? oppOwned[Math.floor(Math.random() * oppOwned.length)] : null);
    pendingSkillAction = { type: 'zimilu', caster, opp, drain, purifyIsland: targetIsl };
    resultText = targetIsl
      ? `施展星光逆轉咒！吸取${opp.shortName} $${drain.toLocaleString()} 魔力金幣，並鎖定淨化「${targetIsl.name}」的旗幟！`
      : `吸取了${opp.shortName} $${drain.toLocaleString()} 魔力金幣！（對方目前尚無地產）`;
  } else {
    const prevCount = caster.freeRentShields;
    caster.money += 1000;
    caster.freeRentShields = Math.min(3, caster.freeRentShields + 3);
    pendingSkillAction = { type: 'afu_shield', caster, prevCount, nextCount: caster.freeRentShields };
    resultText = `立即獲得 +$1,000 補償金，並環身展開 ${caster.freeRentShields} 層大亨免租防護盾！`;
  }

  audio.playSkillActivate();
  const isl = ISLANDS[caster.tileIdx];
  const burstPos = axialToWorld(isl.q, isl.r, isl.elevation + 0.9);
  world.bounceIsland(isl.id);
  world.spawnBurst(burstPos, [0xffe600, 0xff2e93, 0x06b6d4], 32);
  world.spawnShockwave(axialToWorld(isl.q, isl.r, isl.elevation + 0.2), isEnemyCast ? 0xef4444 : 0xff2e93);

  const theme = caster.sfTheme || { c1: '#4c1d95', c2: '#db2777', accent: '#facc15' };
  skillFxOverlayEl.style.setProperty('--sf-c1', theme.c1);
  skillFxOverlayEl.style.setProperty('--sf-c2', theme.c2);
  skillFxOverlayEl.style.setProperty('--sf-accent', theme.accent);
  skillFxOverlayEl.classList.toggle('enemy-cast', isEnemyCast);
  if (skillFxBadgeEl) {
    skillFxBadgeEl.textContent = isEnemyCast
      ? '🚨 ENEMY SUPER ART !!・對手必殺技來襲！'
      : '⚡ SUPER ART !!・我方專屬必殺技發動';
  }

  skillFxAvatarEl.src = caster.skillArt || caster.cardArt || caster.portrait2d;
  skillFxCasterEl.textContent = `${caster.name}・${caster.charEnName}`;
  skillFxTitleEl.textContent = `⚡ ${caster.skill.name}`;
  skillFxDescEl.textContent = resultText;
  const isWaitingOnlinePeerSkill = playMode === 'online' && onlineConnected && isEnemyCast;
  closeSkillFxBtn.disabled = isWaitingOnlinePeerSkill;
  if (isWaitingOnlinePeerSkill) {
    closeSkillFxBtn.textContent = `⏳ 等待 ${caster.shortName} 繼續技能演出…`;
  } else if (pendingSkillAction?.type === 'rocky_claim') {
    closeSkillFxBtn.textContent = isEnemyCast ? '🏁 觀看對手佔地插旗！' : '🏴 前往空地插上旗幟！';
  } else if (pendingSkillAction?.type === 'rich_coins') {
    closeSkillFxBtn.textContent = isEnemyCast ? '💸 觀看黃金金幣雨！' : '🪙 召喚頭頂金幣雨！';
  } else if (pendingSkillAction?.type === 'afu_shield') {
    closeSkillFxBtn.textContent = isEnemyCast ? '🛡️ 觀看對手三層護盾！' : '🛡️ 環繞展開三重防護盾！';
  } else if (pendingSkillAction?.type === 'zimilu' && pendingSkillAction.purifyIsland) {
    closeSkillFxBtn.textContent = isEnemyCast ? '😱 觀看對手星光收旗！' : '🔮 觀看星光收旗！';
  } else {
    closeSkillFxBtn.textContent = isEnemyCast ? '⚡ 接招！繼續對決' : '✨ 太帥啦！繼續冒險';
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
  const me = getActiveLocalController();
  if (isLocalTurn() && me?.skillReady) {
    const opp = players[1 - me.id];
    const targetIslandId = pickSkillTargetIslandId(me, opp);
    if (playMode === 'online' && onlineConnected) {
      mp.send({ type: 'cast_skill', casterIdx: me.id, targetIslandId });
    }
    castCharacterSkill(me.id, () => updateGameHUD(isLocal2P() ? `輪到 ${me.name} 擲骰子！` : '輪到你擲骰子！'), targetIslandId);
  }
});

function executeCloseSkillFx() {
  audio.playUiClick();
  isUserDragging = false;
  skillFxOverlayEl.classList.add('hidden');
  const caster = players[pendingSkillCasterIdx] || players[0];
  const action = pendingSkillAction;
  pendingSkillAction = null;

  if (!action) {
    finishSkillFlow();
    return;
  }

  if (action.type === 'rocky_claim') {
    const targetIsl = action.island;
    const flagPos = world.getFlagWorldPos(targetIsl.id);
    flyTo(
      flagPos.clone().add(new THREE.Vector3(3.4, 3.6, 4.8)),
      flagPos.clone().add(new THREE.Vector3(0, 0.55, 0))
    );
    updateGameHUD(`🏴 鎖定無主空地「${targetIsl.name}」・插旗中…`);
    showToast(`🧭 ${caster.charName} 發現無主空地「${targetIsl.name}」！`);
    setTimeout(() => {
      ownership.set(targetIsl.id, caster.id);
      audio.playBuyProperty();
      world.animatePlantIslandOwner(targetIsl.id, caster.color, () => {
        updateGameHUD(`🏴 「${targetIsl.name}」已免費收入 ${caster.shortName} 旗幟下！`);
        showToast(`🚩 ${caster.charName} 成功佔領「${targetIsl.name}」！`);
        setTimeout(() => {
          focusOnPlayer(caster);
          finishSkillFlow();
        }, 700);
      });
    }, 620);
  } else if (action.type === 'rocky_cash') {
    const rPos = caster.token.mesh.position.clone();
    flyTo(
      rPos.clone().add(new THREE.Vector3(4.2, 4.4, 6.2)),
      rPos.clone().add(new THREE.Vector3(0, 1.05, 0))
    );
    updateGameHUD(`🪙 ${caster.shortName} 發現深海秘寶 +$1,500！`);
    showToast(`🪙 ${caster.charName} 獲得 +$1,500 探險金幣雨！`);
    setTimeout(() => {
      audio.playCoinBurst(9, 0.9);
      audio.playPassGo();
      world.spawnCoinShower(rPos, {
        count: 32,
        duration: 1.65,
        onComplete() {
          focusOnPlayer(caster);
          finishSkillFlow();
        }
      });
    }, 450);
  } else if (action.type === 'rich_coins') {
    const runCoinShower = () => {
      const rPos = caster.token.mesh.position.clone();
      flyTo(
        rPos.clone().add(new THREE.Vector3(4.2, 4.4, 6.2)),
        rPos.clone().add(new THREE.Vector3(0, 1.05, 0))
      );
      updateGameHUD(`🪙 ${caster.shortName}頭頂召喚黃金雨！`);
      showToast(`🪙 叮鈴鈴！${caster.charName} 頭上狂下黃金金幣雨！`);
      setTimeout(() => {
        audio.playCoinBurst(10, 1.1);
        audio.playPassGo();
        world.spawnCoinShower(rPos, {
          count: 40,
          duration: 1.85,
          onComplete() {
            focusOnPlayer(caster);
            finishSkillFlow();
          }
        });
      }, 450);
    };

    if (action.steal > 0 && action.opp) {
      updateGameHUD(`💰 從 ${action.opp.shortName} 收取 $${action.steal.toLocaleString()}…`);
      playCoinTransferSequence(action.opp, caster, runCoinShower);
    } else {
      runCoinShower();
    }
  } else if (action.type === 'afu_shield') {
    const pPos = caster.token.mesh.position.clone();
    const center = pPos.clone().add(new THREE.Vector3(0, 0.72, 0));
    if (caster.token.setShieldCount) caster.token.setShieldCount(0);
    let shownCount = 0;

    camGoalPos = null;
    camGoalTarget = null;
    audio.playCoinBurst(7, 0.65);
    world.spawnCoinShower(pPos, { count: 24, duration: 1.5 });

    activeCamOrbit = {
      center,
      radius: 5.6,
      height: 3.1,
      startYaw: Math.atan2(camera.position.x - center.x, camera.position.z - center.z),
      elapsed: 0,
      duration: 1.65,
      onProgress(p) {
        const targetShown = Math.min(action.nextCount, Math.floor(p * action.nextCount + 0.35));
        if (targetShown > shownCount) {
          shownCount = targetShown;
          if (caster.token.setShieldCount) caster.token.setShieldCount(shownCount);
          audio.playSkillReady();
          world.spawnBurst(center, [0x10b981, 0xfacc15, 0xffffff], 14);
        }
      },
      onComplete() {
        if (caster.token.setShieldCount) caster.token.setShieldCount(action.nextCount);
        world.spawnShockwave(pPos, 0x10b981);
        updateGameHUD(`🛡️ ${caster.shortName}展開 ${action.nextCount} 層防護盾！`);
        showToast(`🛡️ ${caster.charName} 獲得 ${action.nextCount} 次免付過路費防護盾！`);
        focusOnPlayer(caster);
        finishSkillFlow();
      }
    };
  } else if (action.type === 'zimilu') {
    const runPurify = () => {
      if (!action.purifyIsland) {
        finishSkillFlow();
        return;
      }
      const targetIsl = action.purifyIsland;
      const flagPos = world.getFlagWorldPos(targetIsl.id);
      flyTo(
        flagPos.clone().add(new THREE.Vector3(3.1, 3.4, 4.4)),
        flagPos.clone().add(new THREE.Vector3(0, 0.55, 0))
      );
      updateGameHUD(`🔮 「${targetIsl.name}」星光收旗中…`);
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
          }, 750);
        });
      }, 650);
    };

    if (action.drain > 0 && action.opp) {
      updateGameHUD(`💜 從 ${action.opp.shortName} 吸取 $${action.drain.toLocaleString()} 魔力金幣…`);
      playCoinTransferSequence(action.opp, caster, runPurify);
    } else {
      runPurify();
    }
  } else {
    finishSkillFlow();
  }
}

closeSkillFxBtn.addEventListener('click', () => {
  const caster = players[pendingSkillCasterIdx] || players[0];
  if (playMode === 'online' && onlineConnected) {
    if (!isPlayerLocal(caster)) return;
    mp.send({ type: 'close_skill_fx' });
  }
  executeCloseSkillFx();
});

function handleMultiplayerMessage(msg) {
  if (!msg || typeof msg !== 'object') return;
  switch (msg.type) {
    case 'mode_sync':
      if (msg.mode === 'quick20' || msg.mode === 'endurance') {
        selectedGameMode = msg.mode;
        syncModeCardsUI();
      }
      break;
    case 'enter_char_select':
      if (msg.mode === 'quick20' || msg.mode === 'endurance') {
        selectedGameMode = msg.mode;
        syncModeCardsUI();
      }
      if (titleScreenEl && !titleDismissed) enterFromTitleScreen();
      introOverlayEl.classList.add('hidden');
      charOverlayEl.classList.remove('hidden');
      renderCharSelect();
      break;
    case 'back_to_lobby':
      charOverlayEl.classList.add('hidden');
      introOverlayEl.classList.remove('hidden');
      break;
    case 'char_select':
      if (msg.role === 'host') hostCharIdx = Number(msg.charIdx);
      else if (msg.role === 'guest') guestCharIdx = Number(msg.charIdx);
      renderCharSelect();
      break;
    case 'start_game':
      if (msg.mode === 'quick20' || msg.mode === 'endurance') {
        selectedGameMode = msg.mode;
        syncModeCardsUI();
      }
      if (typeof msg.hostCharIdx === 'number') hostCharIdx = msg.hostCharIdx;
      if (typeof msg.guestCharIdx === 'number') guestCharIdx = msg.guestCharIdx;
      if (titleScreenEl && !titleDismissed) {
        titleDismissed = true;
        titleScreenEl.style.display = 'none';
      }
      introOverlayEl.classList.add('hidden');
      triggerStartSpinAndLaunch(hostCharIdx, guestCharIdx);
      break;
    case 'roll_dice':
      if (!gameStarted || gameOver) return;
      if (typeof msg.playerIdx === 'number') currentTurn = msg.playerIdx;
      rollDiceAndMove(msg.dice);
      break;
    case 'chance_result': {
      const p = players[msg.playerIdx];
      if (!p) return;
      if (awaitingRemoteCardFor === msg.playerIdx) {
        awaitingRemoteCardFor = null;
        applyChanceCardOutcome(p, msg.isChance, msg.isGood, msg.pickedIdx, false);
      } else {
        pendingRemoteCard = msg;
      }
      break;
    }
    case 'buy_decision': {
      const p = players[msg.playerIdx];
      const isl = world.islandById.get(msg.islandId);
      if (!p || !isl) return;
      if (awaitingRemoteBuy && awaitingRemoteBuy.playerIdx === msg.playerIdx && awaitingRemoteBuy.islandId === msg.islandId) {
        awaitingRemoteBuy = null;
        executeRemoteBuyDecision(p, isl, msg.buy);
      } else {
        pendingRemoteBuy = msg;
      }
      break;
    }
    case 'turn_ack':
      if (!gameModalEl.classList.contains('hidden')) {
        gameModalEl.classList.add('hidden');
      }
      if (awaitingRemoteTurnAck) {
        awaitingRemoteTurnAck = false;
        endTurn();
      } else {
        pendingRemoteTurnAck = true;
      }
      break;
    case 'cast_skill':
      castCharacterSkill(msg.casterIdx, () => updateGameHUD(`⏳ 等待 ${players[currentTurn]?.name} 擲骰子…`), msg.targetIslandId || null);
      break;
    case 'close_skill_fx':
      executeCloseSkillFx();
      break;
    case 'close_inflation_fx':
      proceedCloseInflationFx();
      break;
    case 'player_emote':
      if (typeof msg.playerIdx === 'number' && msg.emoteKey) {
        triggerPlayerEmote(msg.playerIdx, msg.emoteKey, false, msg.text || '');
      }
      break;
    case 'rematch':
      settlementOverlayEl.classList.add('hidden');
      startNewGame(hostCharIdx, guestCharIdx);
      break;
    case 'reconnect_hello': {
      clearGuestAutoRetry();
      hideReconnectModal();
      const myLiveSnap = gameStarted && !gameOver ? buildGameSnapshot() : null;
      if (myLiveSnap) {
        mp.send({ type: 'state_sync', state: myLiveSnap });
        updateGameHUD(isLocalTurn() ? '輪到你擲骰子！' : `⏳ 等待 ${getOpponentPlayer().name} 擲骰子…`);
        showToast(`🎉 好友已重新回到房間 ${onlineRoomCode}，繼續對戰！`);
        break;
      }
      if (msg.hasActiveGame && msg.snapshot) {
        pendingResumeSession = null;
        applyGameSnapshot(msg.snapshot);
        showToast(`🎉 已同步房間 ${onlineRoomCode} 最新進度，繼續對戰！`);
        break;
      }
      const localResumeSnap = pendingResumeSession?.snapshot || null;
      const incomingSnap = msg.snapshot || null;
      if (onlineRole === 'host' && (localResumeSnap || incomingSnap)) {
        const chosenSnap =
          !incomingSnap
            ? localResumeSnap
            : !localResumeSnap
              ? incomingSnap
              : (localResumeSnap.savedAt || 0) >= (incomingSnap.savedAt || 0)
                ? localResumeSnap
                : incomingSnap;
        pendingResumeSession = null;
        mp.send({ type: 'state_sync', state: chosenSnap });
        applyGameSnapshot(chosenSnap);
        showToast(`🎉 雙方已重連房間 ${onlineRoomCode}，繼續對戰！`);
      } else if (!incomingSnap && !localResumeSnap) {
        pendingResumeSession = null;
        if (titleScreenEl && !titleDismissed) {
          titleDismissed = true;
          titleScreenEl.style.display = 'none';
        }
        introOverlayEl.classList.add('hidden');
        charOverlayEl.classList.remove('hidden');
        renderCharSelect();
        showToast(`🌐 已重新連回房間 ${onlineRoomCode}！`);
      }
      break;
    }
    case 'state_sync':
      pendingResumeSession = null;
      applyGameSnapshot(msg.state);
      showToast(`🎉 已成功回到房間 ${onlineRoomCode} 繼續遊戲！`);
      break;
  }
}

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

window.__debugRotateTokens = () => {
  if (!players.length) return;
  const center = controls.target.clone();
  const offset = camera.position.clone().sub(center);
  const angle = Math.PI / 2;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const nx = offset.x * cos + offset.z * sin;
  const nz = -offset.x * sin + offset.z * cos;
  camGoalPos = null;
  camGoalTarget = null;
  activeCamOrbit = null;
  camera.position.set(center.x + nx, camera.position.y, center.z + nz);
  controls.update();
  players.forEach((p) => {
    if (p.token.faceCamera) p.token.faceCamera(camera);
  });
};

let debugDiceFaceToggle = 3;
window.__debugShowDiceFace3 = () => {
  debugDiceFaceToggle = debugDiceFaceToggle === 2 ? 3 : 2;
  diceCubeEl.classList.remove('rolling');
  diceCubeEl.style.transform = DICE_FACE_ROTATIONS[debugDiceFaceToggle];
  diceResultBadgeEl.textContent = `💥 測試骰出 ${debugDiceFaceToggle} 點！`;
  diceOverlayEl.classList.remove('hidden');
};

window.__debugTestSkillByChar = (charId) => {
  const idx = CHARACTER_ROSTER.findIndex((c) => c.id === charId);
  if (idx >= 0 && players[0]) {
    const c = CHARACTER_ROSTER[idx];
    selectedCharIdx = idx;
    initPlayersWithSelection();
    startNewGame();
  }
  if (!players[0]) return;
  players[0].tollPaidByTarget[1] = 5;
  players[0].skillReady = true;
  players[0].skillTargetId = 1;
  updateGameHUD(`⚡ ${players[0].skill.name} 已就緒！`);
};

window.__debugTestAfuShieldBlock = () => {
  if (!players[0] || !players[1] || isAnimatingMove) return;
  const targetIsl = ISLANDS[1];
  ownership.set(targetIsl.id, 1);
  world.setIslandOwner(targetIsl.id, players[1].color);
  players[0].freeRentShields = 2;
  if (players[0].token.setShieldCount) players[0].token.setShieldCount(2);
  players[0].tileIdx = 1;
  const pPos = axialToWorld(targetIsl.q, targetIsl.r, targetIsl.elevation + 0.2).add(players[0].offset);
  players[0].token.mesh.position.copy(pPos);
  currentTurn = 0;
  handleLanding(players[0]);
};

window.__debugTestTollCoinTransfer = () => {
  if (!players[0] || !players[1] || isAnimatingMove) return;
  const targetIsl = ISLANDS[1];
  ownership.set(targetIsl.id, 1);
  world.setIslandOwner(targetIsl.id, players[1].color);
  players[0].freeRentShields = 0;
  if (players[0].token.setShieldCount) players[0].token.setShieldCount(0);
  players[0].tileIdx = 1;
  const pPos = axialToWorld(targetIsl.q, targetIsl.r, targetIsl.elevation + 0.2).add(players[0].offset);
  players[0].token.mesh.position.copy(pPos);
  currentTurn = 0;
  handleLanding(players[0]);
};

window.__debugTestChanceCard = () => {
  if (!players[0] || isAnimatingMove) return;
  const chanceIdx = ISLANDS.findIndex((x) => x.id === 'chance_isle');
  if (chanceIdx < 0) return;
  const isl = ISLANDS[chanceIdx];
  players[0].tileIdx = chanceIdx;
  players[0].token.mesh.position.copy(axialToWorld(isl.q, isl.r, isl.elevation + 0.2)).add(players[0].offset);
  currentTurn = 0;
  handleLanding(players[0]);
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
    if (e.altKey && e.shiftKey && e.code === 'KeyD') window.__debugShowDiceFace3();
    if (e.altKey && e.shiftKey && e.code === 'Digit1') window.__debugTestSkillByChar('rocky');
    if (e.altKey && e.shiftKey && e.code === 'Digit2') window.__debugTestSkillByChar('richie');
    if (e.altKey && e.shiftKey && e.code === 'Digit3') window.__debugTestSkillByChar('afu');
    if (e.altKey && e.shiftKey && e.code === 'Digit4') window.__debugTestAfuShieldBlock();
    if (e.altKey && e.shiftKey && e.code === 'Digit5') window.__debugTestTollCoinTransfer();
    if (e.altKey && e.shiftKey && e.code === 'Digit6') window.__debugTestChanceCard();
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

let hudCollapsed = false;
if (toggleHudBtn && monopolyBarEl) {
  toggleHudBtn.addEventListener('click', () => {
    hudCollapsed = !hudCollapsed;
    monopolyBarEl.classList.toggle('collapsed', hudCollapsed);
    toggleHudBtn.setAttribute('aria-expanded', hudCollapsed ? 'false' : 'true');
    if (hudToggleArrowEl) hudToggleArrowEl.textContent = hudCollapsed ? '▴' : '▾';
    if (hudToggleTextEl) hudToggleTextEl.textContent = hudCollapsed ? '展開狀態欄' : '收起';
    if (hudCollapsed && emotePickerEl && emoteToggleBtn) {
      emotePickerEl.classList.add('hidden');
      emoteToggleBtn.setAttribute('aria-expanded', 'false');
    }
    audio.playUiToggle(!hudCollapsed);
  });
}

let islandNamesVisible = true;
if (toggleLabelsBtn && labelsContainerEl) {
  toggleLabelsBtn.addEventListener('click', () => {
    islandNamesVisible = !islandNamesVisible;
    labelsContainerEl.classList.toggle('hide-island-names', !islandNamesVisible);
    toggleLabelsBtn.classList.toggle('active', islandNamesVisible);
    toggleLabelsBtn.classList.toggle('muted', !islandNamesVisible);
    toggleLabelsBtn.setAttribute('aria-pressed', islandNamesVisible ? 'true' : 'false');
    if (eyeOpenIconEl) eyeOpenIconEl.classList.toggle('hidden', !islandNamesVisible);
    if (eyeOffIconEl) eyeOffIconEl.classList.toggle('hidden', islandNamesVisible);
    audio.playUiToggle(islandNamesVisible);
  });
}

if (emoteToggleBtn && emotePickerEl) {
  emoteToggleBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    audio.unlock();
    audio.playUiClick();
    if (!gameStarted || gameOver) {
      showToast('請先開始遊戲再發送角色表情！');
      return;
    }
    const willOpen = emotePickerEl.classList.contains('hidden');
    emotePickerEl.classList.toggle('hidden', !willOpen);
    emoteToggleBtn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
  });

  emotePickerEl.querySelectorAll('.emote-choice-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      audio.unlock();
      const emoteKey = btn.dataset.emote;
      const ctrl = getActiveLocalController();
      if (ctrl && emoteKey) {
        const typedText = emoteChatInputEl ? emoteChatInputEl.value.trim() : '';
        triggerPlayerEmote(ctrl.id, emoteKey, true, typedText);
        if (typedText && emoteChatInputEl) emoteChatInputEl.value = '';
      }
      emotePickerEl.classList.add('hidden');
      emoteToggleBtn.setAttribute('aria-expanded', 'false');
    });
  });

  const sendChatEmoteMessage = () => {
    if (!emoteChatInputEl) return;
    audio.unlock();
    const raw = emoteChatInputEl.value.trim();
    if (!raw) return;
    const ctrl = getActiveLocalController();
    if (!ctrl) return;
    let chosenEmote = 'joy';
    if (/[!！?？驚嚇哇]/.test(raw)) chosenEmote = 'shock';
    else if (/[氣怒煩討厭哼]/.test(raw)) chosenEmote = 'angry';
    else if (/[嗚哭慘救命輸]/.test(raw)) chosenEmote = 'sad';
    triggerPlayerEmote(ctrl.id, chosenEmote, true, raw);
    emoteChatInputEl.value = '';
    emotePickerEl.classList.add('hidden');
    emoteToggleBtn.setAttribute('aria-expanded', 'false');
  };

  if (emoteChatInputEl) {
    emoteChatInputEl.addEventListener('click', (e) => e.stopPropagation());
    emoteChatInputEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        sendChatEmoteMessage();
      }
    });
  }

  if (sendChatBtn) {
    sendChatBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      sendChatEmoteMessage();
    });
  }

  document.addEventListener('click', (e) => {
    if (emoteControlWrapEl && !emoteControlWrapEl.contains(e.target)) {
      emotePickerEl.classList.add('hidden');
      emoteToggleBtn.setAttribute('aria-expanded', 'false');
    }
  });
}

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

  if (activeCamOrbit && !isUserDragging) {
    activeCamOrbit.elapsed += dt;
    const p = Math.min(1, activeCamOrbit.elapsed / activeCamOrbit.duration);
    const angle = activeCamOrbit.startYaw + p * Math.PI * 2;
    const c = activeCamOrbit.center;
    camera.position.set(
      c.x + Math.sin(angle) * activeCamOrbit.radius,
      c.y + activeCamOrbit.height,
      c.z + Math.cos(angle) * activeCamOrbit.radius
    );
    controls.target.copy(c);
    if (activeCamOrbit.onProgress) activeCamOrbit.onProgress(p);
    if (p >= 1) {
      const done = activeCamOrbit.onComplete;
      activeCamOrbit = null;
      if (done) done();
    }
  } else if (camGoalPos && camGoalTarget && !isUserDragging) {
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
    if (p.token.updateShields) p.token.updateShields(dt, elapsed);
    if ((!activeHop || activeHop.player !== p) && p.token.animateIdle) {
      p.token.animateIdle(elapsed + idx * 1.4);
    }
    const activeEm = activeEmotes.get(p.id);
    if (activeEm?.obj) {
      activeEm.obj.position.copy(p.token.mesh.position).add(new THREE.Vector3(0, 2.35, 0));
    }
  });

  env.update(dt, elapsed);
  world.update(dt, elapsed);

  controls.update();
  renderer.render(scene, camera);
  labelRenderer.render(scene, camera);
}

animate();
