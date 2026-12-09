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
  const aspect = Math.max(0.42, camera.aspect || 1);
  const dist = aspect < 1
    ? Math.min(62, Math.max(38, 30 / aspect))
    : Math.min(48, Math.max(27, 36 / Math.min(aspect, 1.55)));
  return OVERVIEW_TARGET.clone().addScaledVector(OVERVIEW_DIR, dist);
}

const controls = new OrbitControls(camera, canvasEl);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.maxPolarAngle = Math.PI * 0.46;
controls.minDistance = 4.5;
controls.maxDistance = 76;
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

function syncViewportLayout() {
  const vv = window.visualViewport;
  const vw = Math.max(300, Math.round(vv ? vv.width : window.innerWidth));
  const vh = Math.max(300, Math.round(vv ? vv.height : window.innerHeight));
  document.documentElement.style.setProperty('--app-w', `${vw}px`);
  document.documentElement.style.setProperty('--app-h', `${vh}px`);
  let layout = 'desktop';
  if (vh <= 520 && vw > vh) layout = 'mobile-landscape';
  else if (vw <= 600) layout = 'mobile-portrait';
  else if (vw <= 1024) layout = 'tablet';
  document.body.dataset.layout = layout;
  resize();
}

window.addEventListener('resize', syncViewportLayout);
window.addEventListener('orientationchange', () => {
  syncViewportLayout();
  setTimeout(syncViewportLayout, 140);
});
window.addEventListener('pageshow', syncViewportLayout);
window.addEventListener('load', syncViewportLayout);
if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', syncViewportLayout);
  window.visualViewport.addEventListener('scroll', syncViewportLayout);
}
new ResizeObserver(resize).observe(stageEl);
syncViewportLayout();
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
    <span class="island-owner-tag"></span>
    <span class="island-status-badge"></span>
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

// 場上島嶼保持簡潔，不顯示浮動文字狀態泡泡

const env = createEnvironment(scene, renderer);
const world = createWorld(scene, env, renderer, {
  onLoaded() {
    renderer.shadowMap.needsUpdate = true;
  }
});

const worldClockIconEl = document.getElementById('world-clock-icon');
const worldClockPhaseEl = document.getElementById('world-clock-phase');

let worldHour = 8;

function applyWorldHour(hour, { playSound = false } = {}) {
  worldHour = ((hour % 24) + 24) % 24;
  env.setWorldHour(worldHour);
  const phase = env.getTimePhase(worldHour);
  worldClockIconEl.textContent = phase.icon;
  worldClockPhaseEl.textContent = phase.label;
  document.body.dataset.worldHour = String(worldHour);
  audio.setTimeOfDay(phase.key);
  if (playSound) audio.playTimeShift(phase.key);
  return `${phase.icon} ${phase.label}`;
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
  document.body.classList.remove('is-overview');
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
    skillArt: './assets/rich_skill_cutin.png?v=2',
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
    skillArt: './assets/rocky_skill_cutin.png?v=2',
    sfTheme: { c1: '#0369a1', c2: '#06b6d4', accent: '#67e8f9' },
    slotPos: { left: 57, top: 2, width: 39, height: 46 },
    skill: {
      name: '探險大佔地',
      condition: '付給同一位對手 5 次過路費後即可使用',
      desc: '隨機獲得 1 座無主空地並插旗；若場上已無空地，改為支付 50% 半價強制徵收對手最便宜的 1 座地產（現金不足半價時改獲 +$1,000）！'
    },
    shirtColor: 0x2ab3f3,
    pantsColor: 0x4d4f56,
    hatColor: 0xb5651d
  },
  {
    id: 'zimilu',
    name: '紫米露',
    enName: 'ZimiLu',
    role: '紫帽斗篷魔法師・星光結界型',
    style: 'zimilu',
    emoji: '🟣',
    colorHex: '#9333ea',
    bgTint: '#f3e8ff',
    badgeBg: 'linear-gradient(135deg, #7c3aed, #db2777)',
    portrait2d: './assets/zimilu_2d.png',
    model3dImage: './assets/char_3d_zimilu.png',
    cardArt: './assets/char_card_zimilu.png',
    skillArt: './assets/zimilu_skill_cutin.png?v=2',
    sfTheme: { c1: '#4c1d95', c2: '#db2777', accent: '#facc15' },
    slotPos: { left: 4, top: 50, width: 40, height: 47 },
    skill: {
      name: '星光逆轉咒',
      condition: '付給同一位對手 5 次過路費後即可使用',
      desc: '從對手吸取 $1,000 魔力金幣，並對前方 6 步（含）內對手隨機 1 座地產施放 1 回合「星光逆轉結界」（無法收租或收購；紫米露踩上反獲原過路費 50% 回饋）！'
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
    skillArt: './assets/afu_skill_cutin.png?v=2',
    sfTheme: { c1: '#14532d', c2: '#10b981', accent: '#fde047' },
    slotPos: { left: 56, top: 50, width: 40, height: 47 },
    skill: {
      name: '大亨免租盾',
      condition: '付給同一位對手 5 次過路費後即可使用',
      desc: '立即獲得 $1,000 補償金，並啟動 3 次「踩到對手地產免付過路費」護盾；每次觸發免租時額外向該地主收取地價 20% 的大亨回饋金！'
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
let turnCountdownSeconds = 30;
let turnTimerInterval = null;
let isSkippingTurn = false;
let lastRoundOpponentDice = null;
let lastDicePlayerId = null;
const zimiluPurifiedHistory = new Set();
let currentPage = 'title';
let players = [];
const ownership = new Map();
let currentTurn = 0;
let isAnimatingMove = false;
let gameOver = false;
let gameStarted = false;
let inflationActive = false;
let pendingAfterInflation = null;
let acquiredThisTurn = false;
let completedHalfTurns = 0;
let nextNewsTriggerRound = 4;
let lastNewsId = null;
let activeNewsBuff = null; // { id, shortLabel, remainingRounds }
let treasureFestivalActive = false;
let pendingAfterNews = null;
const acquireProtectedIslands = new Map();
const starlightBarriers = new Map();
const stormBlockedIslands = new Map();

let pendingRemoteCard = null;
let awaitingRemoteCardFor = null;
let pendingRemoteBuy = null;
let awaitingRemoteBuy = null;
let pendingRemoteTurnAck = false;
let awaitingRemoteTurnAck = false;
let pendingRemoteAcquire = null;
let awaitingRemoteAcquire = null;
let pendingRemoteRoll = null;
let pendingRemoteNews = null;
let pendingRemoteCloseNews = false;
let pendingRemoteCloseInflation = false;
let pendingRemoteSkill = null;
let pendingRemoteCloseSkill = false;
let skipTurnTimer = null;
let scheduledEndTurnTimer = null;
let pendingTurnReadyTimer = null;
let onlineSyncWatchdogInterval = null;
let lastOnlineSyncAt = 0;

const titleScreenEl = document.getElementById('title-screen');
const titleBgmBtn = document.getElementById('btn-title-bgm');
const titleFlashEl = document.getElementById('title-transition-flash');
const btnBackTitleEl = document.getElementById('btn-back-title');
const btnSettleHomeEl = document.getElementById('btn-settle-home');
const turnCountdownPillEl = document.getElementById('turn-countdown-pill');
const mortgageBannerEl = document.getElementById('mortgage-banner');
const audioMenuWrapEl = document.getElementById('audio-menu-wrap');
const audioMenuBtn = document.getElementById('btn-audio-menu');
const audioPopoverEl = document.getElementById('audio-popover');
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
const settlementOverlayEl = document.getElementById('settlement-overlay');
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
  if (!gameStarted || isAnimatingMove || isSkippingTurn || gameOver) return false;
  if (players[currentTurn]?.skipTurn) return false;
  if (typeof gameModalEl !== 'undefined' && gameModalEl && !gameModalEl.classList.contains('hidden')) return false;
  if (typeof skillFxOverlayEl !== 'undefined' && skillFxOverlayEl && !skillFxOverlayEl.classList.contains('hidden')) return false;
  if (typeof inflationOverlayEl !== 'undefined' && inflationOverlayEl && !inflationOverlayEl.classList.contains('hidden')) return false;
  if (typeof newsOverlayEl !== 'undefined' && newsOverlayEl && !newsOverlayEl.classList.contains('hidden')) return false;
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
  { charName: '里奇', avatar: './assets/richie_2d.png', tip: '💡 小提示：每次經過或踩到「GO 起點」皆可領取 +$2,000 獎勵！' },
  { charName: '洛奇', avatar: './assets/rocky_2d.png', tip: '💡 小提示：洛奇的「探險大佔地」可直接搶下 1 座無主空地插旗收租！' },
  { charName: '洛奇', avatar: './assets/rocky_2d.png', tip: '💡 小提示：點擊右上角「⚙️ 設定」與下方「收起」，可隨時調整顯示享受純淨 3D 風景！' },
  { charName: '紫米露', avatar: './assets/zimilu_2d.png', tip: '💡 小提示：點擊狀態欄的「😊 表情」，能發送喜怒哀樂互動氣泡給好友看喔！' },
  { charName: '紫米露', avatar: './assets/zimilu_2d.png', tip: '💡 小提示：善用各角色專屬必殺技，在逆風時扭轉浮島戰局！' },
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

function setActivePage(pageName, { settlementOutcome = 'win' } = {}) {
  currentPage = pageName;
  document.body.dataset.page = pageName;

  if (titleScreenEl) {
    if (pageName === 'title') {
      titleDismissed = false;
      titleScreenEl.style.display = 'block';
      titleScreenEl.classList.remove('leaving');
    } else {
      titleDismissed = true;
      titleScreenEl.style.display = 'none';
    }
  }
  if (introOverlayEl) introOverlayEl.classList.toggle('hidden', pageName !== 'mode');
  if (charOverlayEl) charOverlayEl.classList.toggle('hidden', pageName !== 'character');
  if (settlementOverlayEl) settlementOverlayEl.classList.toggle('hidden', pageName !== 'settlement');
  if (stageEl) stageEl.classList.toggle('stage-hidden', pageName !== 'game');

  if (pageName !== 'game') {
    audio.setUrgentMode(false);
  }
  if (pageName === 'title') {
    audio.setBgmTrack('title');
  } else if (pageName === 'mode' || pageName === 'character') {
    audio.setBgmTrack('lobby');
  } else if (pageName === 'game') {
    audio.setBgmTrack('game');
  } else if (pageName === 'settlement') {
    audio.setBgmTrack(settlementOutcome === 'lose' ? 'settlement_lose' : 'settlement_win');
  }
  requestAnimationFrame(syncViewportLayout);
}

setActivePage('title');

const unlockTitleBgmOnFirstGesture = () => {
  audio.unlock();
  document.body.dataset.audioState = audio.getContextState();
  window.removeEventListener('pointerdown', unlockTitleBgmOnFirstGesture);
  window.removeEventListener('keydown', unlockTitleBgmOnFirstGesture);
};
window.addEventListener('pointerdown', unlockTitleBgmOnFirstGesture, { passive: true });
window.addEventListener('keydown', unlockTitleBgmOnFirstGesture, { passive: true });

if (titleBgmBtn) {
  titleBgmBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const next = !audio.isBgmEnabled();
    audio.setBgmEnabled(next);
    audio.setBgmTrack('title');
    if (next) audio.playUiToggle(true);
    syncAudioUI();
  });
}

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
    setActivePage('mode');
  }, 280);

  setTimeout(() => {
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
    completedHalfTurns,
    nextNewsTriggerRound,
    lastNewsId,
    activeNewsBuff: activeNewsBuff ? { ...activeNewsBuff } : null,
    treasureFestivalActive,
    acquiredThisTurn,
    acquireProtectedIslands: Array.from(acquireProtectedIslands.entries()),
    starlightBarriers: Array.from(starlightBarriers.entries()),
    stormBlockedIslands: Array.from(stormBlockedIslands.entries()),
    lastRoundOpponentDice,
    lastDicePlayerId,
    zimiluPurifiedHistory: Array.from(zimiluPurifiedHistory),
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

function clearTransientOnlineTimers() {
  if (skipTurnTimer) {
    clearTimeout(skipTurnTimer);
    skipTurnTimer = null;
  }
  if (scheduledEndTurnTimer) {
    clearTimeout(scheduledEndTurnTimer);
    scheduledEndTurnTimer = null;
  }
  if (pendingTurnReadyTimer) {
    clearTimeout(pendingTurnReadyTimer);
    pendingTurnReadyTimer = null;
  }
}

function resetOnlinePendingQueues() {
  pendingRemoteCard = null;
  awaitingRemoteCardFor = null;
  pendingRemoteBuy = null;
  awaitingRemoteBuy = null;
  pendingRemoteAcquire = null;
  awaitingRemoteAcquire = null;
  pendingRemoteTurnAck = false;
  awaitingRemoteTurnAck = false;
  pendingRemoteRoll = null;
  pendingRemoteNews = null;
  pendingRemoteCloseNews = false;
  pendingRemoteCloseInflation = false;
  pendingRemoteSkill = null;
  pendingRemoteCloseSkill = false;
}

function scheduleEndTurn(delayMs) {
  if (scheduledEndTurnTimer) clearTimeout(scheduledEndTurnTimer);
  scheduledEndTurnTimer = setTimeout(() => {
    scheduledEndTurnTimer = null;
    endTurn();
  }, delayMs);
}

function stopOnlineSyncWatchdog() {
  if (onlineSyncWatchdogInterval) {
    clearInterval(onlineSyncWatchdogInterval);
    onlineSyncWatchdogInterval = null;
  }
}

function startOnlineSyncWatchdog() {
  stopOnlineSyncWatchdog();
  if (playMode !== 'online' || !onlineConnected) return;
  onlineSyncWatchdogInterval = setInterval(() => {
    if (playMode !== 'online' || !onlineConnected || !gameStarted || gameOver) return;
    if (isAnimatingMove || isSkippingTurn) return;
    if (currentTurn !== localPlayerIdx) {
      mp.send({
        type: 'turn_status_check',
        fromRole: onlineRole,
        fromPlayerIdx: localPlayerIdx,
        believedTurn: currentTurn,
        completedHalfTurns,
        hasOpenModal: !gameModalEl.classList.contains('hidden')
      });
    }
  }, 2500);
}

function isReadyForRemoteTurnAction() {
  return (
    gameStarted &&
    !gameOver &&
    !isAnimatingMove &&
    !isSkippingTurn &&
    gameModalEl.classList.contains('hidden') &&
    skillFxOverlayEl.classList.contains('hidden') &&
    inflationOverlayEl.classList.contains('hidden') &&
    (!newsOverlayEl || newsOverlayEl.classList.contains('hidden')) &&
    awaitingRemoteCardFor === null &&
    !awaitingRemoteBuy &&
    !awaitingRemoteAcquire &&
    !awaitingRemoteTurnAck
  );
}

function flushPendingRemoteActions() {
  if (!isReadyForRemoteTurnAction()) return;
  if (pendingRemoteSkill) {
    const req = pendingRemoteSkill;
    pendingRemoteSkill = null;
    castCharacterSkill(
      req.casterIdx,
      () => {
        updateGameHUD(`⏳ 等待 ${players[currentTurn]?.name} 擲骰子…`);
        flushPendingRemoteActions();
      },
      req.targetIslandId || null
    );
    return;
  }
  if (pendingRemoteRoll) {
    const req = pendingRemoteRoll;
    pendingRemoteRoll = null;
    if (typeof req.playerIdx === 'number') currentTurn = req.playerIdx;
    rollDiceAndMove(req.dice);
  }
}

function applyGameSnapshot(state) {
  if (!state || !Array.isArray(state.players) || state.players.length < 2) return;
  hideLoadingImmediately();
  stopAllCountdowns();
  clearTransientOnlineTimers();
  resetOnlinePendingQueues();
  clearGuestAutoRetry();
  hideReconnectModal();

  setActivePage('game');
  setCinematicMoving(false);
  gameModalEl.classList.add('hidden');
  skillFxOverlayEl.classList.add('hidden');
  inflationOverlayEl.classList.add('hidden');
  if (newsOverlayEl) newsOverlayEl.classList.add('hidden');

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
  isSkippingTurn = false;
  pendingAfterInflation = null;
  pendingAfterNews = null;
  pendingSkillAction = null;
  pendingAfterSkillComplete = null;
  activeCamOrbit = null;
  pendingRemoteCard = null;
  awaitingRemoteCardFor = null;
  pendingRemoteBuy = null;
  awaitingRemoteBuy = null;
  pendingRemoteAcquire = null;
  awaitingRemoteAcquire = null;
  pendingRemoteTurnAck = false;
  awaitingRemoteTurnAck = false;
  inflationActive = !!state.inflationActive;
  completedHalfTurns = Number(state.completedHalfTurns) || 0;
  nextNewsTriggerRound = typeof state.nextNewsTriggerRound === 'number' ? state.nextNewsTriggerRound : 4;
  lastNewsId = state.lastNewsId || null;
  activeNewsBuff = state.activeNewsBuff ? { ...state.activeNewsBuff } : null;
  treasureFestivalActive = !!state.treasureFestivalActive;
  acquiredThisTurn = !!state.acquiredThisTurn;
  acquireProtectedIslands.clear();
  if (Array.isArray(state.acquireProtectedIslands)) {
    state.acquireProtectedIslands.forEach(([k, v]) => acquireProtectedIslands.set(k, v));
  }
  starlightBarriers.clear();
  if (Array.isArray(state.starlightBarriers)) {
    state.starlightBarriers.forEach(([k, v]) => starlightBarriers.set(k, v));
  }
  stormBlockedIslands.clear();
  if (Array.isArray(state.stormBlockedIslands)) {
    state.stormBlockedIslands.forEach(([k, v]) => stormBlockedIslands.set(k, v));
  }
  currentTurn = Number(state.currentTurn) || 0;
  remainingSeconds = typeof state.remainingSeconds === 'number' ? state.remainingSeconds : 20 * 60;
  lastRoundOpponentDice = typeof state.lastRoundOpponentDice === 'number' ? state.lastRoundOpponentDice : null;
  lastDicePlayerId = typeof state.lastDicePlayerId === 'number' ? state.lastDicePlayerId : null;
  zimiluPurifiedHistory.clear();
  if (Array.isArray(state.zimiluPurifiedHistory)) {
    state.zimiluPurifiedHistory.forEach((id) => zimiluPurifiedHistory.add(id));
  }

  initPlayersWithSelection(hostCharIdx, guestCharIdx);

  ownership.clear();
  if (Array.isArray(state.ownership)) {
    for (const [islId, ownerId] of state.ownership) {
      if (players[ownerId]) {
        ownership.set(islId, ownerId);
      }
    }
  }
  syncAllIslandOwnershipVisuals();
  syncNewsStatusPills();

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

  startMatchTimer();
  startTurnCountdown();
  startOnlineSyncWatchdog();
  saveOnlineSession();
  flushPendingRemoteActions();
  requestAnimationFrame(syncViewportLayout);
}

function reconcileOnlineSnapshot(state, { silent = true } = {}) {
  if (!state || !Array.isArray(state.players) || state.players.length < 2) return;
  const hostChar = CHARACTER_ROSTER[state.hostCharIdx]?.id;
  const guestChar = CHARACTER_ROSTER[state.guestCharIdx]?.id;
  if (
    !gameStarted ||
    gameOver ||
    players.length < 2 ||
    players[0]?.charId !== hostChar ||
    players[1]?.charId !== guestChar
  ) {
    applyGameSnapshot(state);
    return;
  }

  const prevTurn = currentTurn;
  const prevHalfTurns = completedHalfTurns;

  clearTransientOnlineTimers();
  resetOnlinePendingQueues();
  gameModalEl.classList.add('hidden');
  skillFxOverlayEl.classList.add('hidden');
  inflationOverlayEl.classList.add('hidden');
  if (newsOverlayEl) newsOverlayEl.classList.add('hidden');

  isAnimatingMove = false;
  isSkippingTurn = false;
  pendingAfterInflation = null;
  pendingAfterNews = null;
  pendingSkillAction = null;
  pendingAfterSkillComplete = null;
  activeCamOrbit = null;
  setCinematicMoving(false);

  inflationActive = !!state.inflationActive;
  if (inflationPillEl) inflationPillEl.classList.toggle('hidden', !inflationActive);
  completedHalfTurns = Number(state.completedHalfTurns) || 0;
  nextNewsTriggerRound = typeof state.nextNewsTriggerRound === 'number' ? state.nextNewsTriggerRound : 4;
  lastNewsId = state.lastNewsId || null;
  activeNewsBuff = state.activeNewsBuff ? { ...state.activeNewsBuff } : null;
  treasureFestivalActive = !!state.treasureFestivalActive;
  acquiredThisTurn = !!state.acquiredThisTurn;

  acquireProtectedIslands.clear();
  if (Array.isArray(state.acquireProtectedIslands)) {
    state.acquireProtectedIslands.forEach(([k, v]) => acquireProtectedIslands.set(k, v));
  }
  starlightBarriers.clear();
  if (Array.isArray(state.starlightBarriers)) {
    state.starlightBarriers.forEach(([k, v]) => starlightBarriers.set(k, v));
  }
  stormBlockedIslands.clear();
  if (Array.isArray(state.stormBlockedIslands)) {
    state.stormBlockedIslands.forEach(([k, v]) => stormBlockedIslands.set(k, v));
  }

  currentTurn = Number(state.currentTurn) || 0;
  remainingSeconds = typeof state.remainingSeconds === 'number' ? state.remainingSeconds : remainingSeconds;
  lastRoundOpponentDice = typeof state.lastRoundOpponentDice === 'number' ? state.lastRoundOpponentDice : null;
  lastDicePlayerId = typeof state.lastDicePlayerId === 'number' ? state.lastDicePlayerId : null;
  zimiluPurifiedHistory.clear();
  if (Array.isArray(state.zimiluPurifiedHistory)) {
    state.zimiluPurifiedHistory.forEach((id) => zimiluPurifiedHistory.add(id));
  }

  ownership.clear();
  if (Array.isArray(state.ownership)) {
    for (const [islId, ownerId] of state.ownership) {
      if (players[ownerId]) {
        ownership.set(islId, ownerId);
      }
    }
  }
  syncAllIslandOwnershipVisuals();
  syncNewsStatusPills();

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

  applyWorldHour(typeof state.worldHour === 'number' ? state.worldHour : worldHour);
  syncPlayModeUI();
  resetTurnCountdown(true);
  startOnlineSyncWatchdog();
  focusOnPlayer(players[currentTurn] || players[0]);
  updateGameHUD(isLocalTurn() ? '輪到你擲骰子！' : `⏳ 等待 ${getOpponentPlayer().name} 擲骰子…`);
  saveOnlineSession();
  if (!silent || prevTurn !== currentTurn || prevHalfTurns !== completedHalfTurns) {
    showToast('🔄 已自動同步當前回合狀態');
  }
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
    stopOnlineSyncWatchdog();
    clearTransientOnlineTimers();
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
    } else if (!gameStarted && currentPage === 'character') {
      setActivePage('mode');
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
    setActivePage('mode');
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
  setActivePage('character');
  renderCharSelect();
});

document.getElementById('btn-back-intro').addEventListener('click', () => {
  audio.playUiClick();
  renderResumeRoomCard();
  setActivePage('mode');
  if (playMode === 'online' && onlineConnected) {
    mp.send({ type: 'back_to_lobby' });
  }
});

if (btnBackTitleEl) {
  btnBackTitleEl.addEventListener('click', () => {
    audio.playUiClick();
    resetOnlineSessionIfActive();
    setActivePage('title');
  });
}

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

const VALID_EMOTE_CHARS = new Set(['richie', 'rocky', 'zimilu', 'afu']);
const VALID_EMOTE_MOODS = new Set(['normal', 'happy', 'angry', 'sad', 'shock']);
const hudAvatarMoodTimers = new Map();
const playerCurrentMood = ['normal', 'normal'];

function getEmoteUrl(charId, mood = 'normal') {
  const safeChar = VALID_EMOTE_CHARS.has(charId) ? charId : 'richie';
  const safeMood = VALID_EMOTE_MOODS.has(mood) ? mood : 'normal';
  return `./assets/emote_${safeChar}_${safeMood}.png`;
}

const charStageEl = document.getElementById('char-stage');
const charPrevBtn = document.getElementById('btn-char-prev');
const charNextBtn = document.getElementById('btn-char-next');
const charCarouselDotsEl = document.getElementById('char-carousel-dots');
const charNoDupHintEl = document.getElementById('char-no-dup-hint');

let charCarouselBuilt = false;
let prevCarouselActiveIdx = -1;
let charInfoAnimTimer = null;

function notifyDuplicateCharBlocked(customMsg) {
  showToast(customMsg || '⚠️ 雙方不可選擇相同角色，請選其他角色！');
  if (charNoDupHintEl) {
    charNoDupHintEl.classList.remove('shake');
    void charNoDupHintEl.offsetWidth;
    charNoDupHintEl.classList.add('shake');
  }
}

function getRelSlot(idx, activeIdx, total) {
  let rel = (idx - activeIdx + total) % total;
  if (rel === total - 1) rel = -1;
  else if (rel > 1) rel = 2;
  return rel;
}

function getCharSlideDirection(oldIdx, newIdx, explicitDir, total) {
  if (explicitDir === 1 || explicitDir === -1) return explicitDir;
  if (oldIdx < 0 || oldIdx === newIdx) return 0;
  const forward = (newIdx - oldIdx + total) % total;
  const backward = (oldIdx - newIdx + total) % total;
  return forward <= backward ? 1 : -1;
}

function selectCharacterByIndex(clickedIdx, { isManualStep = false, slideDir = 0 } = {}) {
  const isOnline = playMode === 'online' && onlineConnected;
  const isHotseat = isLocal2P();
  const peerIdx = isOnline ? (onlineRole === 'host' ? guestCharIdx : hostCharIdx) : -1;
  const total = CHARACTER_ROSTER.length;
  const safeIdx = ((clickedIdx % total) + total) % total;

  if (isOnline) {
    if (safeIdx === peerIdx) {
      if (!isManualStep) notifyDuplicateCharBlocked('⚠️ 雙方不可選擇相同角色，請選另一位角色！');
      return false;
    }
    const prevIdx = onlineRole === 'host' ? hostCharIdx : guestCharIdx;
    const resolvedDir = getCharSlideDirection(prevIdx, safeIdx, slideDir, total);
    if (onlineRole === 'host') hostCharIdx = safeIdx;
    else guestCharIdx = safeIdx;
    selectedCharIdx = safeIdx;
    mp.send({ type: 'char_select', role: onlineRole, charIdx: safeIdx });
    renderCharSelect(resolvedDir);
    return true;
  } else if (isHotseat) {
    const otherIdx = localPickingSlot === 0 ? localP2CharIdx : localP1CharIdx;
    if (safeIdx === otherIdx) {
      if (!isManualStep) notifyDuplicateCharBlocked('⚠️ 雙方不可選擇相同角色，請選擇其他夥伴！');
      return false;
    }
    const prevIdx = localPickingSlot === 0 ? localP1CharIdx : localP2CharIdx;
    const resolvedDir = getCharSlideDirection(prevIdx, safeIdx, slideDir, total);
    if (localPickingSlot === 0) localP1CharIdx = safeIdx;
    else localP2CharIdx = safeIdx;
    renderCharSelect(resolvedDir);
    return true;
  } else {
    const prevIdx = selectedCharIdx;
    const resolvedDir = getCharSlideDirection(prevIdx, safeIdx, slideDir, total);
    selectedCharIdx = safeIdx;
    renderCharSelect(resolvedDir);
    return true;
  }
}

function stepCharSelection(delta) {
  const isOnline = playMode === 'online' && onlineConnected;
  const isHotseat = isLocal2P();
  const currentIdx = isOnline
    ? (onlineRole === 'host' ? hostCharIdx : guestCharIdx)
    : isHotseat
      ? (localPickingSlot === 0 ? localP1CharIdx : localP2CharIdx)
      : selectedCharIdx;
  const total = CHARACTER_ROSTER.length;
  const dir = delta >= 0 ? 1 : -1;
  for (let step = 1; step <= total; step++) {
    const candidate = (currentIdx + dir * step + total) % total;
    if (selectCharacterByIndex(candidate, { isManualStep: true, slideDir: dir })) {
      audio.unlock();
      audio.playUiClick();
      return;
    }
  }
}

if (charPrevBtn) {
  charPrevBtn.addEventListener('click', () => stepCharSelection(-1));
}
if (charNextBtn) {
  charNextBtn.addEventListener('click', () => stepCharSelection(1));
}
if (charStageEl) {
  let touchStartX = null;
  charStageEl.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    touchStartX = e.clientX;
  });
  charStageEl.addEventListener('pointerup', (e) => {
    if (touchStartX === null) return;
    const dx = e.clientX - touchStartX;
    touchStartX = null;
    if (Math.abs(dx) >= 40) {
      stepCharSelection(dx < 0 ? 1 : -1);
    }
  });
  charStageEl.addEventListener('pointercancel', () => {
    touchStartX = null;
  });
}

function ensureCharCarouselDOM() {
  if (charCarouselBuilt) return;
  charEntitiesEl.innerHTML = CHARACTER_ROSTER.map((c, idx) => `
    <button
      type="button"
      class="char-entity"
      data-cidx="${idx}"
      data-rel="2"
      aria-label="選擇 ${c.name} ${c.enName}"
      style="--char-glow:${c.colorHex};"
    >
      <span class="char-entity-aura" aria-hidden="true"></span>
      <img class="char-entity-sprite" src="${c.cardArt}" alt="${c.name}" />
      <span class="char-entity-nameplate" style="--badge-bg:${c.badgeBg}">
        <span>${c.name}</span>
        <small>${c.enName}</small>
      </span>
      <span class="char-entity-check" aria-hidden="true">✓</span>
      <span class="char-entity-p1-badge" hidden>1P</span>
      <span class="char-entity-peer-badge" hidden>好友已選</span>
    </button>
  `).join('');

  charEntitiesEl.querySelectorAll('.char-entity').forEach((btn) => {
    btn.addEventListener('click', () => {
      audio.unlock();
      audio.playUiClick();
      selectCharacterByIndex(Number(btn.dataset.cidx));
    });
  });

  if (charCarouselDotsEl) {
    charCarouselDotsEl.innerHTML = CHARACTER_ROSTER.map((c, idx) => `
      <button
        type="button"
        class="char-carousel-dot"
        data-dot-cidx="${idx}"
        aria-label="切換至 ${c.name}"
        style="--char-dot-color:${c.colorHex};"
      ></button>
    `).join('');
    charCarouselDotsEl.querySelectorAll('.char-carousel-dot').forEach((dot) => {
      dot.addEventListener('click', () => {
        audio.unlock();
        audio.playUiClick();
        selectCharacterByIndex(Number(dot.dataset.dotCidx));
      });
    });
  }

  charCarouselBuilt = true;
}

function renderCharSelect(slideDir = 0) {
  ensureCharCarouselDOM();
  const isOnline = playMode === 'online' && onlineConnected;
  const isHotseat = isLocal2P();
  const activeIdx = isOnline
    ? (onlineRole === 'host' ? hostCharIdx : guestCharIdx)
    : isHotseat
      ? (localPickingSlot === 0 ? localP1CharIdx : localP2CharIdx)
      : selectedCharIdx;
  const peerIdx = isOnline ? (onlineRole === 'host' ? guestCharIdx : hostCharIdx) : -1;
  const total = CHARACTER_ROSTER.length;
  const resolvedDir = getCharSlideDirection(prevCarouselActiveIdx, activeIdx, slideDir, total);
  const entityButtons = Array.from(charEntitiesEl.querySelectorAll('.char-entity'));

  // Position incoming off-screen cards on the matching side before animating so wrap-around slides horizontally
  const snappedOffscreen = [];
  if (prevCarouselActiveIdx !== -1 && prevCarouselActiveIdx !== activeIdx && resolvedDir !== 0) {
    entityButtons.forEach((btn) => {
      const idx = Number(btn.dataset.cidx);
      const oldRel = getRelSlot(idx, prevCarouselActiveIdx, total);
      const newRel = getRelSlot(idx, activeIdx, total);
      if (resolvedDir > 0 && newRel === 1 && oldRel === 2) {
        btn.classList.add('no-transition');
        btn.dataset.rel = '2';
        snappedOffscreen.push(btn);
      } else if (resolvedDir < 0 && newRel === -1 && oldRel === 2) {
        btn.classList.add('no-transition');
        btn.dataset.rel = '-2';
        snappedOffscreen.push(btn);
      }
    });
    if (snappedOffscreen.length) void charEntitiesEl.offsetWidth;
  }

  entityButtons.forEach((btn) => {
    const idx = Number(btn.dataset.cidx);
    const isSel = idx === activeIdx;
    const isP1 = isHotseat && idx === localP1CharIdx;
    const isP2 = isHotseat && idx === localP2CharIdx;
    const isPeer = isOnline && idx === peerIdx;
    let rel = getRelSlot(idx, activeIdx, total);

    // Slide the outgoing card cleanly off the opposite edge instead of teleporting across
    if (resolvedDir > 0 && rel === 2 && prevCarouselActiveIdx !== -1 && getRelSlot(idx, prevCarouselActiveIdx, total) === -1) {
      rel = -2;
    } else if (resolvedDir < 0 && rel === 2 && prevCarouselActiveIdx !== -1 && getRelSlot(idx, prevCarouselActiveIdx, total) === 1) {
      rel = 2;
    }

    if (snappedOffscreen.includes(btn)) {
      btn.classList.remove('no-transition');
    }

    btn.classList.toggle('active', isSel);
    btn.classList.toggle('peer-picked', isPeer || isP2);
    btn.dataset.rel = String(rel);

    const p1Badge = btn.querySelector('.char-entity-p1-badge');
    const peerBadge = btn.querySelector('.char-entity-peer-badge');
    if (p1Badge) p1Badge.hidden = !isP1;
    if (peerBadge) {
      peerBadge.hidden = !(isPeer || isP2);
      if (isPeer) peerBadge.textContent = '好友已選';
      else if (isP2) peerBadge.textContent = '2P';
    }
  });

  if (charCarouselDotsEl) {
    charCarouselDotsEl.querySelectorAll('.char-carousel-dot').forEach((dot) => {
      dot.classList.toggle('active', Number(dot.dataset.dotCidx) === activeIdx);
    });
  }

  if (charNoDupHintEl) {
    charNoDupHintEl.textContent = isOnline
      ? '⚠️ 雙方不可選擇相同角色（連線對戰會各自選取不同夥伴）'
      : '⚠️ 雙方不可選擇相同角色';
  }

  if (onlineCharBannerEl) {
    onlineCharBannerEl.classList.toggle('hidden', !isOnline);
    if (isOnline) {
      if (charRoomBadgeEl) charRoomBadgeEl.textContent = `🌐 房號 ${onlineRoomCode}`;
      const myChar = CHARACTER_ROSTER[activeIdx];
      const peerChar = CHARACTER_ROSTER[peerIdx];
      if (onlineCharStatusTextEl) {
        onlineCharStatusTextEl.textContent =
          onlineRole === 'host'
            ? `你：${myChar.name}｜好友：${peerChar.name}・確認後點擊開始遊戲！`
            : `你：${myChar.name}｜房主：${peerChar.name}・等待房主點擊開始遊戲！`;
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
      <img class="char-preview-img" src="${getEmoteUrl(sel.id, 'happy')}" alt="${sel.name} 表情大頭貼" />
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

  if (prevCarouselActiveIdx !== -1 && prevCarouselActiveIdx !== activeIdx && resolvedDir !== 0) {
    charSelectedInfoEl.classList.remove('slide-next', 'slide-prev');
    void charSelectedInfoEl.offsetWidth;
    charSelectedInfoEl.classList.add(resolvedDir > 0 ? 'slide-next' : 'slide-prev');
    if (charInfoAnimTimer) clearTimeout(charInfoAnimTimer);
    charInfoAnimTimer = setTimeout(() => {
      charSelectedInfoEl.classList.remove('slide-next', 'slide-prev');
    }, 420);
  }

  prevCarouselActiveIdx = activeIdx;
}
renderCharSelect();

const activePlayerPillEl = document.getElementById('active-player-pill');
const activePlayerAvatarEl = document.getElementById('active-player-avatar');
const activePlayerNameEl = document.getElementById('active-player-name');
const activePlayerMoneyEl = document.getElementById('active-player-money');
const activePlayerShieldChipEl = document.getElementById('active-player-shield-chip');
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
const newsOverlayEl = document.getElementById('news-fx-overlay');
const newsFxRoundEl = document.getElementById('news-fx-round');
const newsFxTitleEl = document.getElementById('news-fx-title');
const newsFxDescEl = document.getElementById('news-fx-desc');
const closeNewsFxBtn = document.getElementById('btn-close-news-fx');
const topNewsPillEl = document.getElementById('top-news-pill');
const labelsContainerEl = document.getElementById('labels');
const monopolyBarEl = document.getElementById('monopoly-bar');
const toggleHudBtn = document.getElementById('btn-toggle-hud');
const hudToggleArrowEl = document.getElementById('hud-toggle-arrow');
const hudToggleTextEl = document.getElementById('hud-toggle-text');
const miniP1DotEl = document.getElementById('mini-p1-dot');
const miniP1NameEl = document.getElementById('mini-p1-name');
const miniP1MoneyEl = document.getElementById('mini-p1-money');
const miniP2DotEl = document.getElementById('mini-p2-dot');
const miniP2NameEl = document.getElementById('mini-p2-name');
const miniP2MoneyEl = document.getElementById('mini-p2-money');
const toggleLabelsBtn = document.getElementById('btn-toggle-labels');
const eyeOpenIconEl = document.getElementById('eye-icon-open');
const eyeOffIconEl = document.getElementById('eye-icon-off');
const emoteControlWrapEl = document.getElementById('emote-control-wrap');
const emoteToggleBtn = document.getElementById('btn-emote-toggle');
const emotePickerEl = document.getElementById('emote-picker');
const emoteChatInputEl = document.getElementById('emote-chat-input');
const sendChatBtn = document.getElementById('btn-send-chat');
const chatFeedEl = document.getElementById('chat-feed');
const gameStatusEl = document.getElementById('game-status');

const gameModalEl = document.getElementById('game-modal');
const modalBadgeEl = document.getElementById('modal-badge');
const modalEmoteWrapEl = document.getElementById('modal-emote-wrap');
const modalEmoteImgEl = document.getElementById('modal-emote-img');
const modalEmoteSpeakerEl = document.getElementById('modal-emote-speaker');
const modalTitleEl = document.getElementById('modal-title');
const modalDescEl = document.getElementById('modal-desc');
const modalActionsEl = document.getElementById('modal-actions');

function setPlayerHudMood(playerIdx, mood = 'normal', durationMs = 2600) {
  const player = players[playerIdx];
  if (!player) return;
  const safeMood = VALID_EMOTE_MOODS.has(mood) ? mood : 'normal';
  playerCurrentMood[playerIdx] = safeMood;
  if (activePlayerAvatarEl && playerIdx === currentTurn) {
    activePlayerAvatarEl.src = getEmoteUrl(player.charId, safeMood);
    activePlayerAvatarEl.alt = `${player.charName} ${safeMood}`;
    activePlayerAvatarEl.classList.remove('react-pop');
    void activePlayerAvatarEl.offsetWidth;
    activePlayerAvatarEl.classList.add('react-pop');
  }
  const prevTimer = hudAvatarMoodTimers.get(playerIdx);
  if (prevTimer) clearTimeout(prevTimer);
  if (durationMs > 0) {
    const timer = setTimeout(() => {
      hudAvatarMoodTimers.delete(playerIdx);
      playerCurrentMood[playerIdx] = 'normal';
      if (gameOver || !players[playerIdx] || !activePlayerAvatarEl) return;
      if (playerIdx === currentTurn) {
        activePlayerAvatarEl.src = getEmoteUrl(players[playerIdx].charId, 'normal');
        activePlayerAvatarEl.alt = `${players[playerIdx].charName}頭像`;
      }
    }, durationMs);
    hudAvatarMoodTimers.set(playerIdx, timer);
  } else {
    hudAvatarMoodTimers.delete(playerIdx);
  }
}

function updateHudAvatars(resetMood = true) {
  if (!players.length) return;
  if (resetMood) {
    for (const timer of hudAvatarMoodTimers.values()) clearTimeout(timer);
    hudAvatarMoodTimers.clear();
    playerCurrentMood[0] = 'normal';
    playerCurrentMood[1] = 'normal';
  }
  const activeP = players[currentTurn] || players[0];
  if (activePlayerAvatarEl && activeP) {
    const mood = playerCurrentMood[activeP.id] || 'normal';
    activePlayerAvatarEl.src = getEmoteUrl(activeP.charId, mood);
    activePlayerAvatarEl.alt = `${activeP.charName}頭像`;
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

function getCurrentTollRate() {
  return activeNewsBuff?.id === 'tourism_boom' ? 0.5 : 0.35;
}

function getEffectiveToll(isl) {
  return Math.round(getEffectiveCost(isl) * getCurrentTollRate());
}

function getAcquireMultiplier() {
  return activeNewsBuff?.id === 'housing_easing' ? 1.2 : 1.5;
}

function getAcquireCost(isl) {
  return Math.round(getEffectiveCost(isl) * getAcquireMultiplier());
}

function setCinematicMoving(active) {
  if (!stageEl) return;
  const on = !!active;
  stageEl.classList.toggle('moving-cinematic', on);
  if (on) {
    if (emotePickerEl && emoteToggleBtn) {
      emotePickerEl.classList.add('hidden');
      emoteToggleBtn.setAttribute('aria-expanded', 'false');
    }
    if (audioPopoverEl && audioMenuBtn) {
      audioPopoverEl.classList.add('hidden');
      audioMenuBtn.setAttribute('aria-expanded', 'false');
    }
  }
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
    VALID_EMOTE_MOODS.forEach((mood) => {
      const preloadImg = new Image();
      preloadImg.src = getEmoteUrl(p.charId, mood);
    });
  });

  const initActive = players[currentTurn] || players[0];
  if (initActive) {
    if (activePlayerNameEl) activePlayerNameEl.textContent = initActive.name;
    if (activePlayerMoneyEl) activePlayerMoneyEl.textContent = `$${initActive.money.toLocaleString()}`;
  }
  updateHudAvatars(true);
  refreshEmotePickerStickers();
}

function updateGameHUD(statusText) {
  if (!players.length) return;
  const leftP = isLocal2P() ? players[0] : getLocalPlayer();
  const rightP = isLocal2P() ? players[1] : getOpponentPlayer();
  const activeP = players[currentTurn] || players[0];
  const isMyTurn = isLocalTurn();
  if (miniP1NameEl && leftP) miniP1NameEl.textContent = leftP.shortName;
  if (miniP1MoneyEl && leftP) miniP1MoneyEl.textContent = `$${leftP.money.toLocaleString()}`;
  if (miniP1DotEl && leftP) miniP1DotEl.style.background = leftP.color;
  if (miniP2NameEl && rightP) miniP2NameEl.textContent = rightP.shortName;
  if (miniP2MoneyEl && rightP) miniP2MoneyEl.textContent = `$${rightP.money.toLocaleString()}`;
  if (miniP2DotEl && rightP) miniP2DotEl.style.background = rightP.color;
  if (activeP) {
    if (activePlayerNameEl) activePlayerNameEl.textContent = activeP.name;
    if (activePlayerMoneyEl) activePlayerMoneyEl.textContent = `$${activeP.money.toLocaleString()}`;
    if (activePlayerAvatarEl) {
      const mood = playerCurrentMood[activeP.id] || 'normal';
      const targetUrl = getEmoteUrl(activeP.charId, mood);
      if (activePlayerAvatarEl.getAttribute('src') !== targetUrl) {
        activePlayerAvatarEl.src = targetUrl;
      }
      activePlayerAvatarEl.alt = `${activeP.charName}頭像`;
    }
    if (activePlayerPillEl) {
      activePlayerPillEl.classList.toggle('active-turn', !gameOver);
      activePlayerPillEl.classList.toggle('is-opponent', !isMyTurn && !gameOver);
    }
    if (activePlayerShieldChipEl) {
      activePlayerShieldChipEl.classList.toggle('hidden', activeP.freeRentShields <= 0);
      activePlayerShieldChipEl.textContent = `🛡️×${activeP.freeRentShields}`;
    }
  }
  if (statusText) gameStatusEl.textContent = statusText;
  const activeSkip = !!players[currentTurn]?.skipTurn || isSkippingTurn;
  rollDiceBtn.disabled = !isMyTurn;
  rollDiceBtn.setAttribute('aria-disabled', isMyTurn ? 'false' : 'true');
  if (diceDockEl) {
    diceDockEl.classList.toggle('player-turn', isMyTurn);
    diceDockEl.classList.toggle('dice-locked', !isMyTurn);
    const labelEl = diceDockEl.querySelector('.dice-dock-label');
    if (labelEl) {
      labelEl.textContent = activeSkip ? '休息中' : isMyTurn ? '擲骰子' : '等待中';
    }
  }
  if (emoteToggleBtn) {
    emoteToggleBtn.disabled = !(gameStarted && !gameOver);
  }
  if (activeP) {
    const maxTolls = Math.min(5, Math.max(0, ...Object.values(activeP.tollPaidByTarget || {})));
    const readyNow = !!activeP.skillReady;
    useSkillBtn.disabled = !(readyNow && isMyTurn);
    useSkillBtn.classList.toggle('ready', readyNow && isMyTurn);
    useSkillBtn.classList.toggle('locked', !readyNow);
    skillBtnLabelEl.textContent = readyNow ? activeP.skill.name : '必殺技能';
    skillChargePillEl.textContent = readyNow ? 'MAX!' : `${maxTolls}/5`;
    useSkillBtn.title = `${activeP.skill.name}（${activeP.skill.condition}）：${activeP.skill.desc}`;
  }
  if (inflationPillEl) {
    inflationPillEl.classList.toggle('hidden', !inflationActive);
  }
  refreshEmotePickerStickers();
}

function showModal({ badge = '', title, desc = '', descBullets = null, themeClass = '', emoteCharId = null, emoteMood = 'normal', emoteSpeaker = '', buttons }) {
  gameModalEl.classList.remove('modal-chance', 'modal-fate');
  if (themeClass) gameModalEl.classList.add(themeClass);
  if (badge) {
    modalBadgeEl.textContent = badge;
    modalBadgeEl.classList.remove('hidden');
  } else {
    modalBadgeEl.textContent = '';
    modalBadgeEl.classList.add('hidden');
  }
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
  if (Array.isArray(descBullets) && descBullets.length) {
    modalDescEl.textContent = '';
    const ul = document.createElement('ul');
    ul.className = 'modal-price-list';
    descBullets.forEach((item) => {
      const li = document.createElement('li');
      const labelSpan = document.createElement('span');
      labelSpan.className = 'modal-price-label';
      labelSpan.textContent = item.label;
      const valSpan = document.createElement('span');
      valSpan.className = 'modal-price-val';
      valSpan.textContent = item.value;
      li.appendChild(labelSpan);
      li.appendChild(valSpan);
      ul.appendChild(li);
    });
    modalDescEl.appendChild(ul);
  } else {
    modalDescEl.textContent = desc;
  }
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

const settlementTitleEl = document.getElementById('settlement-title');
const settlementReasonEl = document.getElementById('settlement-reason');
const settlementEmoteStageEl = document.getElementById('settlement-emote-stage');
const settlementArtWrapEl = document.getElementById('settlement-art-wrap');
const settlementArtSpriteEl = document.getElementById('settlement-art-sprite');
const settlementGridEl = document.getElementById('settlement-grid');

document.getElementById('btn-settle-reselect').addEventListener('click', () => {
  audio.playUiClick();
  stopAllCountdowns();
  renderResumeRoomCard();
  setActivePage('mode');
  syncPlayModeUI();
});

document.getElementById('btn-settle-replay').addEventListener('click', () => {
  audio.playUiClick();
  if (playMode === 'online' && onlineConnected) {
    mp.send({ type: 'rematch' });
  }
  startNewGame(hostCharIdx, guestCharIdx);
});

if (btnSettleHomeEl) {
  btnSettleHomeEl.addEventListener('click', () => {
    audio.playUiClick();
    stopAllCountdowns();
    resetOnlineSessionIfActive();
    clearSavedOnlineSession();
    gameStarted = false;
    gameOver = false;
    setActivePage('title');
  });
}

let mortgageBannerTimer = null;
function showMortgageBanner(msg) {
  if (!mortgageBannerEl) return;
  mortgageBannerEl.textContent = msg;
  mortgageBannerEl.classList.remove('hidden');
  clearTimeout(mortgageBannerTimer);
  mortgageBannerTimer = setTimeout(() => {
    mortgageBannerEl.classList.add('hidden');
  }, 4600);
}

function applyIslandOwnershipVisual(islandId, ownerId) {
  const owner = ownerId !== null && ownerId !== undefined ? players[ownerId] : null;
  const isMine = owner ? (isLocal2P() ? owner.id === 0 : isPlayerLocal(owner)) : false;
  world.setIslandOwner(islandId, owner ? owner.color : null, owner ? { isMine } : null);
  const lbl = labelObjects.get(islandId);
  if (lbl && lbl.btn) {
    lbl.btn.dataset.owner = owner ? (isMine ? 'mine' : 'opp') : 'none';
    if (owner) {
      lbl.btn.style.setProperty('--owner-color', owner.color);
    } else {
      lbl.btn.style.removeProperty('--owner-color');
    }
    const tagEl = lbl.btn.querySelector('.island-owner-tag');
    if (tagEl) {
      tagEl.textContent = owner ? (isLocal2P() ? (owner.id === 0 ? 'P1' : 'P2') : (isMine ? '我' : '敵')) : '';
    }
  }
  syncIslandStatusVisual(islandId);
}

function syncIslandStatusVisual(islandId) {
  let effectType = null;
  let badgeText = '';
  if (starlightBarriers.has(islandId)) {
    effectType = 'starlight';
    badgeText = '🔮結界';
  } else if (stormBlockedIslands.has(islandId)) {
    effectType = 'storm';
    badgeText = '⛈️暴雨';
  } else if (acquireProtectedIslands.has(islandId)) {
    effectType = 'shield';
    badgeText = '🛡️護';
  }
  world.setIslandStatusEffect(islandId, effectType);
  const lbl = labelObjects.get(islandId);
  if (lbl && lbl.btn) {
    if (effectType) {
      lbl.btn.dataset.status = effectType;
    } else {
      delete lbl.btn.dataset.status;
    }
    const badgeEl = lbl.btn.querySelector('.island-status-badge');
    if (badgeEl) badgeEl.textContent = badgeText;
  }
}

function syncAllIslandOwnershipVisuals() {
  ISLANDS.forEach((isl) => {
    const oid = ownership.has(isl.id) ? ownership.get(isl.id) : null;
    applyIslandOwnershipVisual(isl.id, oid);
  });
}

function isPlayerBankrupt(player) {
  return !!player && player.money <= 0 && getOwnedIslands(player).length === 0;
}

function chargePlayerMoney(player, amount, reasonLabel = '扣款', { beneficiary = null } = {}) {
  if (!player) return { paid: 0, unpaid: 0, mortgaged: [], bankrupt: false };
  const targetAmount = Math.max(0, Math.round(Number(amount) || 0));
  if (targetAmount === 0) {
    return { paid: 0, unpaid: 0, mortgaged: [], bankrupt: isPlayerBankrupt(player) };
  }

  let paid = 0;
  let owed = targetAmount;
  const cashBefore = Math.max(0, Math.round(player.money));
  const cashUsed = Math.min(cashBefore, owed);
  player.money = cashBefore - cashUsed;
  owed -= cashUsed;
  paid += cashUsed;

  const mortgaged = [];
  if (owed > 0) {
    // 現金歸零且仍須扣款：依地價由低至高自動抵押名下島嶼變現（70%）
    const sortedOwned = getOwnedIslands(player).sort(
      (a, b) => getEffectiveCost(a) - getEffectiveCost(b) || a.id.localeCompare(b.id)
    );
    for (const isl of sortedOwned) {
      if (owed <= 0) break;
      const mortgageValue = Math.max(100, Math.round(getEffectiveCost(isl) * 0.7));
      ownership.delete(isl.id);
      applyIslandOwnershipVisual(isl.id, null);
      mortgaged.push({ island: isl, value: mortgageValue });

      const afterVal = mortgageValue - owed;
      if (afterVal >= 0) {
        paid += owed;
        player.money += afterVal;
        owed = 0;
      } else {
        paid += mortgageValue;
        owed -= mortgageValue;
      }
    }
  }

  player.money = Math.max(0, Math.round(player.money));
  if (beneficiary) {
    beneficiary.money += paid;
  }

  if (mortgaged.length > 0) {
    const names = mortgaged.map((m) => `${m.island.name}(+$${m.value.toLocaleString()})`).join('、');
    const notice = `🏦 資產自動抵押提醒：${player.name} 因「${reasonLabel}」現金歸零，系統已自動抵押 ${names} 折現抵扣！`;
    showMortgageBanner(notice);
    showToast(notice);
    pushChatBubble(player, 'sad', `🏦 自動抵押了 ${mortgaged.map((m) => m.island.name).join('、')}！`);
    setPlayerHudMood(player.id, 'sad', 3200);
    audio.playPayRent();
  }

  return { paid, unpaid: owed, mortgaged, bankrupt: isPlayerBankrupt(player) };
}

function syncUrgencyAudioAndUI() {
  const matchUrgent =
    gameStarted &&
    !gameOver &&
    selectedGameMode === 'quick20' &&
    remainingSeconds > 0 &&
    remainingSeconds <= 10;
  const turnUrgent =
    gameStarted &&
    !gameOver &&
    isLocalTurn() &&
    turnCountdownSeconds > 0 &&
    turnCountdownSeconds <= 10;

  if (gameTimerPillEl) {
    gameTimerPillEl.classList.toggle('urgent-10s', matchUrgent);
  }
  if (turnCountdownPillEl) {
    turnCountdownPillEl.classList.toggle('hidden', !turnUrgent);
    turnCountdownPillEl.classList.toggle('urgent-10s', turnUrgent);
    if (turnUrgent) {
      turnCountdownPillEl.textContent = `⏰ ${turnCountdownSeconds}s`;
    }
  }
  audio.setUrgentMode(matchUrgent || turnUrgent);
}

function stopAllCountdowns() {
  clearInterval(timerInterval);
  clearInterval(turnTimerInterval);
  stopOnlineSyncWatchdog();
  timerInterval = null;
  turnTimerInterval = null;
  audio.setUrgentMode(false);
  if (gameTimerPillEl) gameTimerPillEl.classList.remove('urgent-10s');
  if (turnCountdownPillEl) {
    turnCountdownPillEl.classList.add('hidden');
    turnCountdownPillEl.classList.remove('urgent-10s');
  }
}

function resetTurnCountdown(shouldBeActive = true) {
  turnCountdownSeconds = shouldBeActive ? 30 : 30;
  syncUrgencyAudioAndUI();
}

function startTurnCountdown() {
  clearInterval(turnTimerInterval);
  turnCountdownSeconds = 30;
  syncUrgencyAudioAndUI();
  turnTimerInterval = setInterval(() => {
    if (!gameStarted || gameOver) return;
    const modalClosed =
      gameModalEl.classList.contains('hidden') &&
      skillFxOverlayEl.classList.contains('hidden') &&
      inflationOverlayEl.classList.contains('hidden') &&
      (!newsOverlayEl || newsOverlayEl.classList.contains('hidden'));
    if (!isLocalTurn() || !modalClosed) {
      syncUrgencyAudioAndUI();
      return;
    }
    if (emoteChatInputEl && document.activeElement === emoteChatInputEl) {
      return;
    }
    turnCountdownSeconds = Math.max(0, turnCountdownSeconds - 1);
    syncUrgencyAudioAndUI();
    if (turnCountdownSeconds > 0 && turnCountdownSeconds <= 10) {
      audio.playClockTick(turnCountdownSeconds);
      if (turnCountdownSeconds === 10) {
        showToast('⏰ 回合倒數最後 10 秒！請盡快擲骰！');
      }
    }
    if (turnCountdownSeconds === 0) {
      const dice = rollWeightedDice(currentTurn);
      if (playMode === 'online' && onlineConnected) {
        mp.send({ type: 'roll_dice', playerIdx: currentTurn, dice });
      }
      rollDiceAndMove(dice);
    }
  }, 1000);
}

function startMatchTimer() {
  clearInterval(timerInterval);
  timerInterval = null;
  if (selectedGameMode === 'quick20') {
    gameTimerPillEl.style.display = 'inline-block';
    gameTimerPillEl.textContent = `⏱️ ${formatMMSS(remainingSeconds)}`;
    syncUrgencyAudioAndUI();
    timerInterval = setInterval(() => {
      if (!gameStarted || gameOver) return;
      remainingSeconds = Math.max(0, remainingSeconds - 1);
      gameTimerPillEl.textContent = `⏱️ ${formatMMSS(remainingSeconds)}`;
      syncUrgencyAudioAndUI();
      if (remainingSeconds > 0 && remainingSeconds <= 10) {
        audio.playClockTick(remainingSeconds);
        if (remainingSeconds === 10) {
          showToast('🚨 快速賽倒數最後 10 秒！衝刺最終總資產！');
        }
      }
      if (remainingSeconds <= 0) {
        finishGameWithResult('⏱️ 快速賽 20 分鐘時間到！');
      }
    }, 1000);
  } else {
    gameTimerPillEl.style.display = 'none';
    syncUrgencyAudioAndUI();
  }
}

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

const ENDURANCE_TARGET_ASSETS = 100000;

function calcTotalAssets(player) {
  const propSum = getOwnedIslands(player).reduce((sum, isl) => sum + getEffectiveCost(isl), 0);
  return player.money + propSum;
}

function getEnduranceAssetVictoryReason() {
  if (selectedGameMode !== 'endurance' || !players[0] || !players[1]) return null;
  const a0 = calcTotalAssets(players[0]);
  const a1 = calcTotalAssets(players[1]);
  const hit0 = a0 >= ENDURANCE_TARGET_ASSETS;
  const hit1 = a1 >= ENDURANCE_TARGET_ASSETS;
  if (!hit0 && !hit1) return null;
  if (hit0 && hit1) {
    if (a0 === a1) {
      return `👑 經典模式結束！雙方總資產皆已突破 $${ENDURANCE_TARGET_ASSETS.toLocaleString()}，由資產最高者奪冠！`;
    }
    const leader = a0 > a1 ? players[0] : players[1];
    return `👑 經典模式勝利！${leader.name} 現金＋地產總資產率先突破 $${ENDURANCE_TARGET_ASSETS.toLocaleString()}！`;
  }
  const winner = hit0 ? players[0] : players[1];
  return `👑 經典模式勝利！${winner.name} 現金＋地產總資產達到 $${calcTotalAssets(winner).toLocaleString()}（目標 $${ENDURANCE_TARGET_ASSETS.toLocaleString()}）！`;
}

function formatMMSS(sec) {
  const m = String(Math.floor(sec / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

function finishGameWithResult(reasonText) {
  gameOver = true;
  setCinematicMoving(false);
  stopAllCountdowns();
  clearGuestAutoRetry();
  hideReconnectModal();
  clearSavedOnlineSession();
  rollDiceBtn.disabled = true;

  const a0 = calcTotalAssets(players[0]);
  const a1 = calcTotalAssets(players[1]);
  const p0Bankrupt = isPlayerBankrupt(players[0]);
  const p1Bankrupt = isPlayerBankrupt(players[1]);
  let winnerId = -1;
  let titleText = '';

  if (p0Bankrupt && !p1Bankrupt) {
    winnerId = 1;
    titleText = `🏆 ${players[1].name} 稱霸群島！`;
  } else if (p1Bankrupt && !p0Bankrupt) {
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
              <span class="settle-rank">${isWinner ? '👑 冠軍' : isPlayerBankrupt(p) ? '💸 破產' : '🥈 亞軍'}</span>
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

  if (settlementOverlayEl) {
    settlementOverlayEl.dataset.winnerChar = winnerId !== -1 && players[winnerId] ? players[winnerId].charId : 'draw';
  }
  setActivePage('settlement', { settlementOutcome: soundOutcome });
}

function startNewGame(forcedHostCharIdx = null, forcedGuestCharIdx = null) {
  stopAllCountdowns();
  clearTransientOnlineTimers();
  resetOnlinePendingQueues();
  setActivePage('game');
  setCinematicMoving(false);
  gameStarted = true;
  gameOver = false;
  isAnimatingMove = false;
  isSkippingTurn = false;
  inflationActive = false;
  acquiredThisTurn = false;
  completedHalfTurns = 0;
  nextNewsTriggerRound = 4;
  lastNewsId = null;
  activeNewsBuff = null;
  treasureFestivalActive = false;
  pendingAfterNews = null;
  acquireProtectedIslands.clear();
  starlightBarriers.clear();
  stormBlockedIslands.clear();
  lastRoundOpponentDice = null;
  lastDicePlayerId = null;
  zimiluPurifiedHistory.clear();
  pendingAfterInflation = null;
  pendingSkillAction = null;
  pendingAfterSkillComplete = null;
  activeCamOrbit = null;
  pendingRemoteCard = null;
  awaitingRemoteCardFor = null;
  pendingRemoteBuy = null;
  awaitingRemoteBuy = null;
  pendingRemoteAcquire = null;
  awaitingRemoteAcquire = null;
  pendingRemoteTurnAck = false;
  awaitingRemoteTurnAck = false;
  skillFxOverlayEl.classList.add('hidden');
  inflationOverlayEl.classList.add('hidden');
  if (newsOverlayEl) newsOverlayEl.classList.add('hidden');
  gameModalEl.classList.add('hidden');
  if (inflationPillEl) inflationPillEl.classList.add('hidden');
  if (mortgageBannerEl) mortgageBannerEl.classList.add('hidden');
  if (chatFeedEl) chatFeedEl.innerHTML = '';
  if (settlementEmoteStageEl) settlementEmoteStageEl.classList.add('hidden');
  currentTurn = 0;
  ownership.clear();
  initPlayersWithSelection(forcedHostCharIdx, forcedGuestCharIdx);
  syncAllIslandOwnershipVisuals();
  syncNewsStatusPills();
  applyWorldHour(8);
  syncPlayModeUI();
  updateGameHUD(
    isLocal2P()
      ? `輪到 ${players[0].name} 擲骰子！`
      : isLocalTurn()
        ? '輪到你擲骰子！'
        : `⏳ 等待 ${getOpponentPlayer().name} 擲骰子…`
  );
  focusOnPlayer(players[0]);

  remainingSeconds = 20 * 60;
  startMatchTimer();
  startTurnCountdown();
  startOnlineSyncWatchdog();
  saveOnlineSession();
  flushPendingRemoteActions();
  requestAnimationFrame(syncViewportLayout);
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
  if (playMode === 'online' && onlineConnected && pendingRemoteCloseInflation) {
    pendingRemoteCloseInflation = false;
    setTimeout(proceedCloseInflationFx, 120);
  }
  return true;
}

function proceedCloseInflationFx() {
  audio.playUiClick();
  pendingRemoteCloseInflation = false;
  inflationOverlayEl.classList.add('hidden');
  const cb = pendingAfterInflation;
  pendingAfterInflation = null;
  isAnimatingMove = false;
  updateGameHUD();
  if (cb) cb();
  flushPendingRemoteActions();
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
    if (emptyIslands.length > 0) return true;
    const oppOwned = getOwnedIslands(human).sort((a, b) => getEffectiveCost(a) - getEffectiveCost(b));
    if (oppOwned.length > 0 && ai.money >= Math.round(getEffectiveCost(oppOwned[0]) * 0.5)) return true;
    return ai.money < 1500;
  }
  if (ai.charId === 'zimilu') {
    const inRangeOwned = getOwnedIslands(human).filter((isl) =>
      isIslandWithinForwardSteps(ai.tileIdx, isl.id, ZIMILU_BARRIER_MAX_STEPS)
    );
    return (inRangeOwned.length >= 1 && human.money >= 600) || (getOwnedIslands(human).length >= 1 && ai.money < 1500);
  }
  return getOwnedIslands(human).length >= 2 || hasOpponentPropertyAhead(ai, human, 6) || ai.money < 1800;
}

const HEADLINE_NEWS_POOL = [
  {
    id: 'high_tide_rebate',
    emoji: '🌊',
    tag: 'SUBSIDY',
    title: '🌊 漲潮退稅日！',
    desc: '島嶼管理處發放普惠退稅：目前現金較少的一方獲得 +$1,500 補助金（雙方現金相同則各得 +$800）！',
    durationRounds: 0
  },
  {
    id: 'housing_easing',
    emoji: '🏠',
    tag: '1.2× 收購',
    title: '🏠 房市寬鬆政策！',
    desc: '接下來 2 回合內，踩到對手土地發動「收購土地」的價格倍率由 1.5 倍優惠降為 1.2 倍！',
    shortLabel: '🏠 收購 1.2×',
    durationRounds: 2
  },
  {
    id: 'landlord_shield',
    emoji: '🛡️',
    tag: '禁收購',
    title: '🛡️ 地主保障條例！',
    desc: '接下來 2 回合內，全島暫停「收購土地」功能（踩到對手土地仍須正常支付過路費）！',
    shortLabel: '🛡️ 暫停收購',
    durationRounds: 2
  },
  {
    id: 'tourism_boom',
    emoji: '🔥',
    tag: '過路費50%',
    title: '🔥 奇幻觀光熱潮！',
    desc: '接下來 2 回合內，旅客大量湧入浮島，所有地產的過路費比例額外 +15%（由 35% 提升為 50%）！',
    shortLabel: '🔥 過路費 50%',
    durationRounds: 2
  },
  {
    id: 'seasonal_storm',
    emoji: '⛈️',
    tag: '暴雨封鎖',
    title: '⛈️ 季節性暴風雨！',
    desc: '突發海風暴雨襲擊！隨機最多 2 座已插旗的地產進入「暴雨封鎖狀態」，1 回合內無法收取過路費！',
    durationRounds: 0
  },
  {
    id: 'treasure_festival',
    emoji: '💎',
    tag: '起點×2',
    title: '💎 浮島尋寶祭！',
    desc: '下一位經過或停留在「GO 起點碼頭」的玩家，領取的起點獎金翻倍（由 +$2,000 變為 +$4,000）！',
    shortLabel: '💎 下次起點×2',
    durationRounds: 0
  },
  {
    id: 'wealth_property_tax',
    emoji: '🏦',
    tag: '資產稅',
    title: '🏦 富豪資產稅！',
    desc: '全島稅務稽查啟動：持有最多地產的一方須按「持有地產數 × $250」繳納維護稅（相同則免稅）！',
    durationRounds: 0
  },
  {
    id: 'mana_surge',
    emoji: '⚡',
    tag: '充能 +1',
    title: '⚡ 魔力充能潮汐！',
    desc: '天地星辰共鳴！雙方玩家的專屬必殺技充能進度同時 +1（最高充至 5/5 解鎖）！',
    durationRounds: 0
  }
];

function syncNewsStatusPills() {
  const parts = [];
  if (activeNewsBuff && activeNewsBuff.remainingRounds > 0) {
    parts.push(`${activeNewsBuff.shortLabel}（剩 ${activeNewsBuff.remainingRounds} 回合）`);
  }
  if (treasureFestivalActive) {
    parts.push('💎 下次起點 +$4,000');
  }
  const hasActive = parts.length > 0;
  const text = hasActive ? `📰 ${parts.join('｜')}` : '';
  if (topNewsPillEl) {
    topNewsPillEl.textContent = text;
    topNewsPillEl.classList.toggle('hidden', !hasActive);
  }
}

function consumeGoBonus(player) {
  if (treasureFestivalActive) {
    treasureFestivalActive = false;
    syncNewsStatusPills();
    return { amount: 4000, doubled: true };
  }
  return { amount: 2000, doubled: false };
}

function pickHeadlineNewsSpec() {
  const ownedIds = Array.from(ownership.keys());
  let candidates = HEADLINE_NEWS_POOL.filter((item) => {
    if (item.id === lastNewsId) return false;
    if (item.id === 'seasonal_storm' && ownedIds.length < 2) return false;
    return true;
  });
  if (candidates.length === 0) {
    candidates = HEADLINE_NEWS_POOL.filter((x) => x.id !== 'seasonal_storm' || ownedIds.length >= 2);
  }
  const picked = candidates[Math.floor(Math.random() * candidates.length)];
  let stormTargets = [];
  if (picked.id === 'seasonal_storm') {
    const shuffled = [...ownedIds].sort(() => Math.random() - 0.5);
    stormTargets = shuffled.slice(0, 2);
  }
  return { newsId: picked.id, stormTargets };
}

function applyHeadlineNewsSpec(spec, onAfter, { localControlsModal = true } = {}) {
  const news = HEADLINE_NEWS_POOL.find((n) => n.id === spec.newsId) || HEADLINE_NEWS_POOL[0];
  lastNewsId = news.id;
  isAnimatingMove = true;
  pendingAfterNews = onAfter || null;

  let detailLine = news.desc;
  const p0 = players[0];
  const p1 = players[1];

  if (news.id === 'high_tide_rebate' && p0 && p1) {
    if (p0.money === p1.money) {
      p0.money += 800;
      p1.money += 800;
      detailLine = `雙方現金相同，各自獲得 +$800 退稅補助！`;
    } else {
      const poor = p0.money < p1.money ? p0 : p1;
      poor.money += 1500;
      detailLine = `${poor.name} 目前現金較少，獲得 +$1,500 漲潮補助金！`;
    }
  } else if (news.id === 'housing_easing' || news.id === 'landlord_shield' || news.id === 'tourism_boom') {
    activeNewsBuff = {
      id: news.id,
      shortLabel: news.shortLabel,
      remainingRounds: news.durationRounds
    };
  } else if (news.id === 'seasonal_storm') {
    const targets = (spec.stormTargets || []).filter((id) => ownership.has(id));
    targets.forEach((id) => {
      stormBlockedIslands.set(id, { turnsLeft: 2, appliedOnHalfTurn: completedHalfTurns });
      syncIslandStatusVisual(id);
    });
    const names = targets.map((id) => world.islandById.get(id)?.name || id).join('、');
    detailLine = targets.length
      ? `暴雨襲擊「${names}」，這 ${targets.length} 座地產 1 回合內暫停收租！`
      : news.desc;
  } else if (news.id === 'treasure_festival') {
    treasureFestivalActive = true;
  } else if (news.id === 'wealth_property_tax' && p0 && p1) {
    const c0 = getOwnedIslands(p0).length;
    const c1 = getOwnedIslands(p1).length;
    if (c0 === c1) {
      detailLine = `雙方持有地產數量皆為 ${c0} 座，本次平手免徵維護稅！`;
    } else {
      const rich = c0 > c1 ? p0 : p1;
      const cnt = Math.max(c0, c1);
      const tax = cnt * 250;
      chargePlayerMoney(rich, tax, '富豪資產稅');
      detailLine = `${rich.name} 持有最多 ${cnt} 座地產，須繳納維護稅 -$${tax.toLocaleString()}！`;
    }
  } else if (news.id === 'mana_surge') {
    [p0, p1].forEach((pl) => {
      if (!pl) return;
      const oppId = 1 - pl.id;
      const prev = Math.min(5, pl.tollPaidByTarget[oppId] || 0);
      const next = Math.min(5, prev + 1);
      pl.tollPaidByTarget[oppId] = next;
      if (next >= 5 && !pl.skillReady) {
        pl.skillReady = true;
        pl.skillTargetId = oppId;
      }
    });
    detailLine = '雙方玩家的專屬必殺技充能進度同時 +1！';
  }

  syncNewsStatusPills();
  audio.playInflationAlert();
  showToast(`📰 浮島頭條新聞：${news.title}`);

  if (newsFxRoundEl) newsFxRoundEl.textContent = `第 ${Math.max(4, Math.floor(completedHalfTurns / 2))} 回合・全域頭條事件`;
  if (newsFxTitleEl) newsFxTitleEl.textContent = news.title;
  if (newsFxDescEl) newsFxDescEl.textContent = detailLine;

  if (playMode === 'online' && onlineConnected && !localControlsModal) {
    closeNewsFxBtn.disabled = true;
    closeNewsFxBtn.textContent = '⏳ 等待當前操作玩家確認頭條新聞…';
  } else {
    closeNewsFxBtn.disabled = false;
    closeNewsFxBtn.textContent = '📰 知道了！繼續冒險';
  }

  if (newsOverlayEl) {
    newsOverlayEl.classList.add('hidden');
    void newsOverlayEl.offsetWidth;
    newsOverlayEl.classList.remove('hidden');
  }
  updateGameHUD(`📰 頭條新聞：${news.title}`);
  if (playMode === 'online' && onlineConnected && !localControlsModal && pendingRemoteCloseNews) {
    pendingRemoteCloseNews = false;
    setTimeout(proceedCloseNewsFx, 120);
  }
}

function proceedCloseNewsFx() {
  audio.playUiClick();
  pendingRemoteCloseNews = false;
  if (newsOverlayEl) newsOverlayEl.classList.add('hidden');
  const cb = pendingAfterNews;
  pendingAfterNews = null;
  isAnimatingMove = false;
  updateGameHUD();
  if (cb) cb();
  flushPendingRemoteActions();
}

if (closeNewsFxBtn) {
  closeNewsFxBtn.addEventListener('click', () => {
    if (playMode === 'online' && onlineConnected) {
      if (currentTurn !== localPlayerIdx) return;
      mp.send({ type: 'close_news_fx' });
    }
    proceedCloseNewsFx();
  });
}

function triggerHeadlineNews(onAfter) {
  if (playMode === 'online' && onlineConnected) {
    const controllerIdx = currentTurn;
    if (controllerIdx !== localPlayerIdx) {
      if (pendingRemoteNews) {
        const spec = pendingRemoteNews;
        pendingRemoteNews = null;
        applyHeadlineNewsSpec(spec, onAfter, { localControlsModal: false });
        return true;
      }
      updateGameHUD('⏳ 等待頭條新聞開獎同步…');
      pendingAfterNews = onAfter || null;
      return true;
    }
    const spec = pickHeadlineNewsSpec();
    mp.send({ type: 'headline_news', spec });
    applyHeadlineNewsSpec(spec, onAfter, { localControlsModal: true });
    return true;
  }
  const spec = pickHeadlineNewsSpec();
  applyHeadlineNewsSpec(spec, onAfter, { localControlsModal: true });
  return true;
}

function tickTurnDurationMap(mapObj) {
  for (const [id, entry] of Array.from(mapObj.entries())) {
    if (!entry || entry.appliedOnHalfTurn === completedHalfTurns) continue;
    entry.turnsLeft -= 1;
    if (entry.turnsLeft <= 0) {
      mapObj.delete(id);
      syncIslandStatusVisual(id);
    }
  }
}

function advanceTurnAfterChecks() {
  if (isPlayerBankrupt(players[0]) || isPlayerBankrupt(players[1])) {
    finishGameWithResult(selectedGameMode === 'endurance' ? '💸 經典模式結束！有玩家資產歸零破產啦！' : '💸 有玩家資產歸零破產啦！');
    return;
  }
  const enduranceWinReason = getEnduranceAssetVictoryReason();
  if (enduranceWinReason) {
    finishGameWithResult(enduranceWinReason);
    return;
  }

  currentTurn = (currentTurn + 1) % 2;
  const nextP = players[currentTurn];

  // 輪到誰鏡頭就移動到誰身上
  focusOnPlayer(nextP);

  if (nextP.skipTurn) {
    isSkippingTurn = true;
    nextP.skipTurn = false;
    resetTurnCountdown(false);
    updateGameHUD(`${nextP.name} 休息一回合 ☕`);
    showToast(`☕ ${nextP.name} 本回合休息一次！`);
    clearTimeout(skipTurnTimer);
    skipTurnTimer = setTimeout(() => {
      skipTurnTimer = null;
      isSkippingTurn = false;
      endTurn();
    }, 1100);
    return;
  }

  isSkippingTurn = false;
  resetTurnCountdown(true);

  if (nextP.isAI) {
    updateGameHUD('🤖 電腦思考擲骰中…');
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
  if (playMode === 'online' && onlineConnected && (1 - currentTurn) === localPlayerIdx) {
    mp.send({
      type: 'turn_ready',
      expectedTurn: currentTurn,
      completedHalfTurns,
      snapshot: buildGameSnapshot()
    });
  }
  saveOnlineSession();
  flushPendingRemoteActions();
}

function endTurn() {
  awaitingRemoteCardFor = null;
  awaitingRemoteBuy = null;
  awaitingRemoteAcquire = null;
  awaitingRemoteTurnAck = false;
  acquiredThisTurn = false;
  setCinematicMoving(false);

  tickTurnDurationMap(acquireProtectedIslands);
  tickTurnDurationMap(starlightBarriers);
  tickTurnDurationMap(stormBlockedIslands);

  completedHalfTurns += 1;
  const completedRounds = Math.floor(completedHalfTurns / 2);

  if (completedHalfTurns % 2 === 0 && activeNewsBuff) {
    activeNewsBuff.remainingRounds -= 1;
    if (activeNewsBuff.remainingRounds <= 0) {
      showToast(`📰 頭條新聞「${activeNewsBuff.shortLabel}」效期已結束`);
      activeNewsBuff = null;
    }
    syncNewsStatusPills();
  }

  if (isPlayerBankrupt(players[0]) || isPlayerBankrupt(players[1])) {
    finishGameWithResult(selectedGameMode === 'endurance' ? '💸 經典模式結束！有玩家資產歸零破產啦！' : '💸 有玩家資產歸零破產啦！');
    return;
  }
  const enduranceWinReason = getEnduranceAssetVictoryReason();
  if (enduranceWinReason) {
    finishGameWithResult(enduranceWinReason);
    return;
  }

  if (checkInflationTrigger(() => advanceTurnAfterChecks())) {
    if (completedHalfTurns % 2 === 0 && completedRounds >= nextNewsTriggerRound) {
      nextNewsTriggerRound += 4; // 防重疊：與通膨撞期時順延至下一週期
    }
    return;
  }

  if (completedHalfTurns % 2 === 0 && completedRounds >= nextNewsTriggerRound) {
    nextNewsTriggerRound += 4;
    triggerHeadlineNews(() => advanceTurnAfterChecks());
    return;
  }

  advanceTurnAfterChecks();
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
        const goBonus = consumeGoBonus(player);
        player.money += goBonus.amount;
        advanceWorldHour();
        audio.playPassGo();
        audio.playCoinBurst(goBonus.doubled ? 8 : 5, 0.35);
        setPlayerHudMood(player.id, 'happy', 2600);
        updateGameHUD(`${player.name} 通過起點 +$${goBonus.amount.toLocaleString()}${goBonus.doubled ? '（💎尋寶祭×2！）' : ''}！`);
        showToast(`🎉 ${player.name} 踩到起點！+$${goBonus.amount.toLocaleString()}${goBonus.doubled ? '（💎尋寶祭翻倍）' : ''}`);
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
  { title: '🎁 島主節慶紅包放送！', desc: '全島歡慶大發紅包，獲得 +$1,000！', delta: 1000 },
  { title: '🏦 黃金銀行股息入帳！', desc: '投資大豐收，獲利 +$1,500！', delta: 1500 },
  { title: '🌟 流星許願成真！', desc: '魔法願望實現，獲得 +$1,100！', delta: 1100 },
  { title: '🎡 摩天輪VIP貴賓獎金！', desc: '樂園人氣爆棚，進帳 +$900！', delta: 900 },
  { title: '🚂 環島快車觀光分紅！', desc: '鐵路旅客滿滿，分紅 +$950！', delta: 950 },
  { title: '🏘️ 島嶼地產增值補助！', desc: '每擁有一座地產獲得 +$400（保底 +$750）！', bonusPerProp: 400, minDelta: 750 },
  { title: '🔭 星空天文台尋獲隕石！', desc: '稀有星石高價賣出，獲得 +$1,350！', delta: 1350 },
  { title: '🚤 直達起點碼頭便車！', desc: '搭乘海風快艇直返「GO 起點碼頭」並領取 +$2,000！', warpGo: true, delta: 2000 },
  { title: '💎 神秘水晶神諭賜福！', desc: '受到幸運神諭祝福，獲得 +$1,050！', delta: 1050 },
  { title: '📈 群島觀光振興基金！', desc: '觀光收益倍增，若現金落後對手再加碼補助（最高 +$1,800）！', delta: 1000, catchUpBonus: 800 },
  { title: '🪙 沙灘尋寶金幣箱！', desc: '退潮時挖出閃亮寶箱，獲利 +$1,400！', delta: 1400 },
  { title: '🎪 嘉年華冠軍分紅券！', desc: '群島嘉年華業績破表，分紅 +$1,150！', delta: 1150 },
  { title: '🌈 彩虹貿易航線紅利！', desc: '海上商船滿載歸港，收益 +$1,600！', delta: 1600 }
];

const BAD_EVENT_CARDS = [
  { title: '🛍️ 糖果小鎮狂買伴手禮！', desc: '不小心刷卡爆表，花費 -$450！', delta: -450 },
  { title: '🦈 被大白鯊嚇掉錢包！', desc: '荷包落海失血，損失 -$400！', delta: -400 },
  { title: '🌪️ 熱帶海風吹毀陽傘！', desc: '緊急修繕設施費用 -$500！', delta: -500 },
  { title: '🧾 島嶼環境維護稅單！', desc: '依總資產累進課徵 12% 維護稅（上限 $1,600，現金低於 $800 免稅）！', wealthTaxRate: 0.12, maxTax: 1600, exemptBelow: 800 },
  { title: '☕ 違規停船進要塞喝茶！', desc: '下回合暫停一次並繳交清潔費 -$250！', delta: -250, skipTurn: true },
  { title: '🧳 彩虹別墅行李超重罰金！', desc: '海運託運超重補費 -$380！', delta: -380 },
  { title: '🔧 地產屋頂漏水大修繕！', desc: '每座名下地產維修費 -$220（無地產改領補貼 +$200）！', feePerProp: 220, zeroPropBonus: 200 },
  { title: '🦀 黃金沙灘螃蟹剪破袋！', desc: '金幣沿路掉光光，損失 -$480！', delta: -480 },
  { title: '🌋 溫泉管線壓力過高搶修！', desc: '臨時分攤管線修理費 -$600！', delta: -600 },
  { title: '🎈 樂園熱氣球緊急迫降！', desc: '賠償園方救援費用 -$520！', delta: -520 },
  { title: '⚓ 港口停泊超時管理費！', desc: '依持島數量小額分攤管理費（每島 -$180，無地產免繳）！', feePerProp: 180, zeroPropBonus: 0 },
  { title: '🏛️ 大富翁豪門公益捐獻！', desc: '資產領先者需回饋群島 -$900（若未領先僅付 -$250）！', delta: -250, leadPenalty: -900 }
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
  const opp = players[1 - player.id];

  let actualDelta = picked.delta || 0;
  if (picked.catchUpBonus && opp && player.money < opp.money) {
    actualDelta += picked.catchUpBonus;
  } else if (picked.bonusPerProp) {
    const ownedCount = getOwnedIslands(player).length;
    actualDelta = Math.max(picked.minDelta || 0, ownedCount * picked.bonusPerProp);
  } else if (picked.wealthTaxRate) {
    if (player.money < (picked.exemptBelow || 0)) {
      actualDelta = 0;
    } else {
      actualDelta = -Math.min(picked.maxTax || 1600, Math.round(calcTotalAssets(player) * picked.wealthTaxRate));
    }
  } else if (picked.leadPenalty && opp && calcTotalAssets(player) > calcTotalAssets(opp)) {
    actualDelta = picked.leadPenalty;
  } else if (picked.feePerProp) {
    const ownedCount = getOwnedIslands(player).length;
    actualDelta = ownedCount > 0 ? -(ownedCount * picked.feePerProp) : (picked.zeroPropBonus || 0);
  }

  let goDoubledNote = '';
  if (picked.warpGo) {
    const goBonus = consumeGoBonus(player);
    actualDelta = goBonus.amount;
    if (goBonus.doubled) goDoubledNote = '（💎浮島尋寶祭翻倍！）';
  }

  if (actualDelta >= 0) {
    player.money += actualDelta;
  } else {
    chargePlayerMoney(player, Math.abs(actualDelta), picked.title);
  }
  if (picked.skipTurn) player.skipTurn = true;
  if (picked.warpGo) {
    player.tileIdx = 0;
    const startIsl = ISLANDS[0];
    player.token.mesh.position.copy(axialToWorld(startIsl.q, startIsl.r, startIsl.elevation + 0.2)).add(player.offset);
    advanceWorldHour();
    focusOnPlayer(player);
  }

  const outcomeBadge = isGood ? '🌟 好運事件' : '⚡ 突發考驗';
  const fullDesc = `${picked.desc}${goDoubledNote}${actualDelta !== 0 ? `（金額變動：${actualDelta >= 0 ? `+$${actualDelta.toLocaleString()}` : `-$${Math.abs(actualDelta).toLocaleString()}`}）` : ''}`;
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
              mp.send({ type: 'turn_ack', playerIdx: player.id, reason: 'chance' });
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
    applyIslandOwnershipVisual(isl.id, player.id);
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
  scheduleEndTurn(playMode === 'online' ? 150 : 500);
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
      const goBonus = consumeGoBonus(player);
      player.tileIdx = 0;
      player.money += goBonus.amount;
      advanceWorldHour();
      const startIsl = ISLANDS[0];
      player.token.mesh.position.copy(axialToWorld(startIsl.q, startIsl.r, startIsl.elevation + 0.2)).add(player.offset);
      world.bounceIsland(startIsl.id);
      world.spawnBurst(player.token.mesh.position.clone().add(new THREE.Vector3(0, 0.8, 0)), [0xffe600, 0xff7b00, 0xffffff], 24);
      updateGameHUD(`${player.name} 回到起點 +$${goBonus.amount.toLocaleString()}${goBonus.doubled ? '（💎尋寶祭×2）' : ''}！`);
      focusOnPlayer(player);
      scheduleEndTurn(850);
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
    scheduleEndTurn(900);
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
      const goodRate = player.charId === 'zimilu' ? 0.65 : 0.58;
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
          applyIslandOwnershipVisual(isl.id, player.id);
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
        const effectiveToll = getEffectiveToll(isl);
        const acquirePrice = getAcquireCost(isl);
        showModal({
          badge: '',
          emoteCharId: null,
          emoteSpeaker: '',
          title: isLocal2P() ? `${player.name} 要買下「${isl.name}」嗎？` : `要買下「${isl.name}」嗎？`,
          descBullets: [
            { label: '過路費', value: `$${effectiveToll.toLocaleString()}` },
            { label: '購買價格', value: `$${effectiveCost.toLocaleString()}` },
            { label: '收購價', value: `$${acquirePrice.toLocaleString()}` }
          ],
          buttons: [
            {
              label: `🏠 購買 ($${effectiveCost.toLocaleString()})`,
              primary: true,
              onClick: () => {
                player.money -= effectiveCost;
                ownership.set(isl.id, player.id);
                applyIslandOwnershipVisual(isl.id, player.id);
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
          desc: `地產價格 $${effectiveCost.toLocaleString()}${inflationActive ? '（通膨 2 倍）' : ''}，還差 $${shortage.toLocaleString()} 才能購買這座島嶼。`,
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

      // 1. 紫米露「星光逆轉結界」：1回合內無法收租也無法收購；紫米露踩上反獲原過路費 50% 回饋
      const barrier = starlightBarriers.get(isl.id);
      if (barrier) {
        const isCaster = player.id === barrier.casterId || player.charId === 'zimilu';
        if (isCaster) {
          const refund = Math.round(getEffectiveToll(isl) * 0.5);
          player.money += refund;
          audio.playCoinBurst(5, 0.4);
          audio.playReceiveRent();
          setPlayerHudMood(player.id, 'happy', 2800);
          pushChatBubble(player, 'joy', `🔮 星光逆轉回饋 +$${refund.toLocaleString()}！`);
          updateGameHUD(`🔮 ${player.name} 踩上星光結界「${isl.name}」，反獲 +$${refund.toLocaleString()} 魔力回饋！`);
          if (player.isAI) {
            showToast(`🔮 ${player.name} 踩上星光結界「${isl.name}」反獲 +$${refund.toLocaleString()}！`);
            scheduleEndTurn(950);
          } else if (!isPlayerLocal(player)) {
            showToast(`🔮 ${player.name} 踩上星光結界「${isl.name}」反獲 +$${refund.toLocaleString()}！`);
            if (pendingRemoteTurnAck) {
              pendingRemoteTurnAck = false;
              endTurn();
            } else {
              awaitingRemoteTurnAck = true;
              updateGameHUD(`⏳ 等待 ${player.name} 確認星光結界回饋…`);
            }
          } else {
            showModal({
              badge: '🔮 星光逆轉結界發動・免租反彈',
              emoteCharId: player.charId,
              emoteMood: 'happy',
              emoteSpeaker: player.name,
              title: `星光結界逆轉「${isl.name}」！`,
              desc: `本回合「${isl.name}」處於星光逆轉結界中，不僅免付過路費，還為你返還原過路費 50% 共 +$${refund.toLocaleString()} 魔力金幣！`,
              buttons: [{
                label: '✨ 太神奇啦！',
                primary: true,
                onClick: () => {
                  if (playMode === 'online' && onlineConnected) {
                    mp.send({ type: 'turn_ack', playerIdx: player.id, reason: 'starlight' });
                  }
                  endTurn();
                }
              }]
            });
          }
        } else {
          updateGameHUD(`🔮 「${isl.name}」處於星光結界中，本回合免租且無法收購！`);
          showToast(`🔮 「${isl.name}」正處於星光逆轉結界，免收過路費！`);
          setTimeout(endTurn, 900);
        }
        return;
      }

      // 2. 頭條新聞「季節性暴風雨」：無法收租（仍可評估是否收購）
      if (stormBlockedIslands.has(isl.id)) {
        updateGameHUD(`⛈️ 「${isl.name}」遭受暴雨封鎖，本回合免收過路費！`);
        showToast(`⛈️ 暴風雨封鎖了「${isl.name}」的收租業務！`);
        setTimeout(() => {
          maybeOfferAcquisition(player, owner, isl, endTurn);
        }, 700);
        return;
      }

      // 3. 阿福「大亨免租盾」：免付過路費 + 額外向該地主收取地價 20% 回饋金
      if (player.freeRentShields > 0) {
        isAnimatingMove = true;
        const pPos = player.token.mesh.position.clone();
        flyTo(pPos.clone().add(new THREE.Vector3(4.0, 4.0, 5.8)), pPos.clone().add(new THREE.Vector3(0, 0.78, 0)));
        updateGameHUD(`🛡️ ${player.shortName} 大亨防護盾抵擋過路費！`);
        setTimeout(() => {
          player.freeRentShields -= 1;
          const rebateTarget = Math.round(getEffectiveCost(isl) * 0.2);
          const rebateOutcome = chargePlayerMoney(owner, rebateTarget, `阿福免租盾回饋金`, { beneficiary: player });
          audio.playFlagVanish();
          if (rebateOutcome.paid > 0) audio.playCoinBurst(5, 0.4);
          setPlayerHudMood(player.id, 'happy', 2800);
          setPlayerHudMood(owner.id, 'shock', 2600);
          world.spawnBurst(pPos.clone().add(new THREE.Vector3(0, 0.85, 0)), [0x10b981, 0xfacc15, 0xffffff], 24);
          world.spawnShockwave(pPos, 0x10b981);
          const finishShieldBlock = () => {
            const rebateNote =
              rebateOutcome.paid > 0
                ? `並反收 ${owner.shortName} $${rebateOutcome.paid.toLocaleString()} 大亨回饋金（地價 20%）！`
                : '！';
            showToast(`🛡️ 大亨防護盾發動！免付過路費${rebateNote}（剩 ${player.freeRentShields} 次）`);
            updateGameHUD(`🛡️ ${player.name} 免租並獲得 +$${rebateOutcome.paid.toLocaleString()} 回饋金！`);
            setTimeout(() => {
              isAnimatingMove = false;
              if (isPlayerBankrupt(owner)) {
                endTurn();
                return;
              }
              maybeOfferAcquisition(player, owner, isl, endTurn);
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
      const tollOutcome = chargePlayerMoney(player, toll, `支付「${isl.name}」過路費`, { beneficiary: owner });
      player.tollPaidByTarget[ownerId] = (player.tollPaidByTarget[ownerId] || 0) + 1;
      const paidCount = player.tollPaidByTarget[ownerId];
      let unlockedNow = false;
      if (paidCount >= 5 && !player.skillReady) {
        player.skillReady = true;
        player.skillTargetId = ownerId;
        unlockedNow = true;
      }

      isAnimatingMove = true;
      updateGameHUD(`💰 ${player.shortName} 支付過路費 $${tollOutcome.paid.toLocaleString()} 給 ${owner.shortName}…`);
      playCoinTransferSequence(player, owner, () => {
        isAnimatingMove = false;
        updateGameHUD(`${player.name} 付過路費 $${tollOutcome.paid.toLocaleString()}！`);
        showToast(
          unlockedNow
            ? `⚡ ${player.shortName} 付滿 5 次過路費！必殺技「${player.skill.name}」已解鎖！`
            : `💸 ${player.shortName} 付給 ${owner.shortName} $${tollOutcome.paid.toLocaleString()} 過路費！（${Math.min(5, paidCount)}/5）`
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
            if (isPlayerBankrupt(player)) {
              endTurn();
            } else {
              maybeOfferAcquisition(player, owner, isl, endTurn);
            }
            return;
          }
          awaitingRemoteTurnAck = true;
        }

        const mortgageNote =
          tollOutcome.mortgaged.length > 0
            ? `（已自動抵押 ${tollOutcome.mortgaged.map((m) => m.island.name).join('、')} 抵扣）`
            : '';

        const tollRatePct = Math.round(getCurrentTollRate() * 100);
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
            ? `必須支付 ${tollRatePct}% 過路費 $${toll.toLocaleString()}${inflationActive ? '（通膨 2 倍）' : ''} 給 ${owner.name}！${mortgageNote}（累計繳納 ${paidCount}/5 次${unlockedNow ? '，⚡ 必殺技已就緒！' : ''}）`
            : `對方支付給你 $${tollOutcome.paid.toLocaleString()}${inflationActive ? '（通膨 2 倍）' : ''} 過路費！${mortgageNote}`,
          buttons: [
            {
              label: isPlayerPaying ? '💸 忍痛付款' : '😎 太爽啦！收下現金',
              primary: true,
              onClick: () => {
                if (isOnlinePassive) return;
                if (playMode === 'online' && onlineConnected && isPlayerPaying) {
                  mp.send({ type: 'turn_ack', playerIdx: player.id, reason: 'rent' });
                }
                if (isPlayerBankrupt(player)) {
                  endTurn();
                } else {
                  maybeOfferAcquisition(player, owner, isl, endTurn);
                }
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

function canAcquireOpponentIsland(player, isl) {
  if (!player || !isl || acquiredThisTurn) return false;
  if (activeNewsBuff?.id === 'landlord_shield') return false;
  if (starlightBarriers.has(isl.id) || acquireProtectedIslands.has(isl.id)) return false;
  if (ownership.get(isl.id) === undefined || ownership.get(isl.id) === player.id) return false;
  const acqCost = getAcquireCost(isl);
  // 付完收購金後現金必須嚴格大於 $0，不可透過抵押硬湊
  return player.money - acqCost > 0;
}

function executeLandAcquisition(player, owner, isl, onComplete = null) {
  if (!player || !owner || !isl) {
    if (onComplete) onComplete();
    return false;
  }
  const cost = getAcquireCost(isl);
  if (player.money - cost <= 0) {
    if (onComplete) onComplete();
    return false;
  }
  resetTurnCountdown(false);
  player.money -= cost;
  owner.money += cost;
  ownership.set(isl.id, player.id);
  acquiredThisTurn = true;
  acquireProtectedIslands.set(isl.id, { turnsLeft: 2, appliedOnHalfTurn: completedHalfTurns });
  audio.playCoinBurst(6, 0.42);
  setPlayerHudMood(player.id, 'happy', 2800);
  setPlayerHudMood(owner.id, 'shock', 2800);
  const multStr = `${getAcquireMultiplier()}×`;
  updateGameHUD(`🏴 ${player.name} 正在接管並更換「${isl.name}」旗幟…`);

  isUserDragging = false;
  const flagPos = world.getFlagWorldPos ? world.getFlagWorldPos(isl.id) : null;
  if (flagPos) {
    flyTo(
      flagPos.clone().add(new THREE.Vector3(3.1, 3.2, 4.4)),
      flagPos.clone().add(new THREE.Vector3(0, 0.5, 0))
    );
  }

  setTimeout(() => {
    const isMine = isLocal2P() ? player.id === 0 : isPlayerLocal(player);
    audio.playBuyProperty();
    const finishSwap = () => {
      applyIslandOwnershipVisual(isl.id, player.id);
      world.bounceIsland(isl.id);
      const spot = world.landmarkSpots.get(isl.id);
      if (spot) world.spawnBurst(spot.roofWorld, [0xfacc15, 0x0ea5e9, 0xffffff], 28);
      showToast(`🏴 ${player.name} 以 $${cost.toLocaleString()}（${multStr}）收購了「${isl.name}」！獲得 1 回合保護盾！`);
      pushChatBubble(player, 'joy', `🏴 成功收購「${isl.name}」！`);
      updateGameHUD(`🏴 ${player.name} 收購了「${isl.name}」！`);
      setTimeout(() => {
        focusOnPlayer(player);
        if (onComplete) onComplete();
      }, 850);
    };
    if (world.animatePlantIslandOwner) {
      world.animatePlantIslandOwner(isl.id, player.color, finishSwap, { isMine });
    } else {
      finishSwap();
    }
  }, 520);
  return true;
}

function maybeOfferAcquisition(player, owner, isl, onDone) {
  if (!canAcquireOpponentIsland(player, isl)) {
    if (onDone) onDone();
    return;
  }
  const acqCost = getAcquireCost(isl);
  const multStr = `${getAcquireMultiplier()}×`;

  if (player.isAI) {
    if (player.money - acqCost >= 1200) {
      executeLandAcquisition(player, owner, isl, () => {
        if (onDone) onDone();
      });
    } else if (onDone) {
      onDone();
    }
    return;
  }

  if (!isPlayerLocal(player)) {
    if (pendingRemoteAcquire && pendingRemoteAcquire.playerIdx === player.id && pendingRemoteAcquire.islandId === isl.id) {
      const msg = pendingRemoteAcquire;
      pendingRemoteAcquire = null;
      if (msg.acquire) {
        executeLandAcquisition(player, owner, isl, () => {
          if (onDone) onDone();
        });
      } else {
        if (onDone) onDone();
      }
    } else {
      awaitingRemoteAcquire = { playerIdx: player.id, islandId: isl.id, ownerId: owner.id, onDone };
      updateGameHUD(`⏳ ${player.name} 正在決定是否收購「${isl.name}」…`);
    }
    return;
  }

  showModal({
    badge: `🏴 收購對手地產・${multStr} 價格 ($${acqCost.toLocaleString()})`,
    emoteCharId: player.charId,
    emoteMood: 'normal',
    emoteSpeaker: player.name,
    title: `${isLocal2P() ? player.name + ' ' : ''}要收購 ${owner.shortName} 的「${isl.name}」嗎？`,
    desc: `可以當前地價 ${multStr} 共 $${acqCost.toLocaleString()} 直接買下這座島嶼（資金直接轉入 ${owner.shortName} 帳戶，並獲得 1 回合保護盾不可被反收購）。`,
    buttons: [
      {
        label: `🏴 立即收購 ($${acqCost.toLocaleString()})`,
        primary: true,
        onClick: () => {
          if (playMode === 'online' && onlineConnected) {
            mp.send({ type: 'acquire_decision', playerIdx: player.id, islandId: isl.id, acquire: true });
          }
          executeLandAcquisition(player, owner, isl, () => {
            if (onDone) onDone();
          });
        }
      },
      {
        label: '先保留現金',
        primary: false,
        onClick: () => {
          audio.playUiClick();
          if (playMode === 'online' && onlineConnected) {
            mp.send({ type: 'acquire_decision', playerIdx: player.id, islandId: isl.id, acquire: false });
          }
          if (onDone) onDone();
        }
      }
    ]
  });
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

function rollWeightedDice(playerId) {
  const weights = [1, 1, 1, 1, 1, 1];
  if (
    lastDicePlayerId !== null &&
    lastDicePlayerId !== playerId &&
    typeof lastRoundOpponentDice === 'number' &&
    lastRoundOpponentDice >= 1 &&
    lastRoundOpponentDice <= 6
  ) {
    // 降低同一回合與對手擲出相同點數的機率 (~4.2% vs 16.7%)
    weights[lastRoundOpponentDice - 1] = 0.22;
  }
  const total = weights.reduce((s, w) => s + w, 0);
  let r = Math.random() * total;
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i];
    if (r <= 0) return i + 1;
  }
  return 6;
}

function rollDiceAndMove(forcedDice = null) {
  if (!gameStarted || isAnimatingMove || gameOver) return;
  const player = players[currentTurn];
  if (!player || player.skipTurn) return;
  const dice = typeof forcedDice === 'number' ? forcedDice : rollWeightedDice(player.id);
  lastRoundOpponentDice = dice;
  lastDicePlayerId = player.id;
  resetTurnCountdown(false);
  isAnimatingMove = true;
  updateGameHUD(`🎲 ${player.name} 擲骰中…`);

  playDiceAnimation(player, dice, () => {
    setCinematicMoving(true);
    updateGameHUD(`🎲 ${player.name} 骰出 ${dice} 點！前進中…`);
    animateSteps(player, dice, () => {
      setCinematicMoving(false);
      isAnimatingMove = false;
      handleLanding(player);
    });
  });
}

rollDiceBtn.addEventListener('click', () => {
  if (!isLocalTurn()) return;
  const dice = rollWeightedDice(currentTurn);
  if (playMode === 'online' && onlineConnected) {
    mp.send({ type: 'roll_dice', playerIdx: currentTurn, dice });
  }
  rollDiceAndMove(dice);
});

const closeSkillFxBtn = document.getElementById('btn-close-skill-fx');
let pendingSkillAction = null;
let pendingAfterSkillComplete = null;
let pendingSkillCasterIdx = 0;

const ZIMILU_BARRIER_MAX_STEPS = 6;

function getIslandBoardIndex(islandId) {
  return ISLANDS.findIndex((x) => x.id === islandId);
}

function isIslandWithinForwardSteps(fromTileIdx, islandId, maxSteps = ZIMILU_BARRIER_MAX_STEPS) {
  const n = ISLANDS.length;
  const targetIdx = getIslandBoardIndex(islandId);
  if (targetIdx < 0 || n <= 0) return false;
  const forwardDist = (targetIdx - fromTileIdx + n) % n;
  return forwardDist >= 1 && forwardDist <= maxSteps;
}

function pickZimiluTargetIsland(caster, opp) {
  const fromIdx = typeof caster === 'number' ? caster : (caster?.tileIdx ?? 0);
  const oppOwned = getOwnedIslands(opp);
  const inRangeOwned = oppOwned.filter((isl) => isIslandWithinForwardSteps(fromIdx, isl.id, ZIMILU_BARRIER_MAX_STEPS));
  if (inRangeOwned.length === 0) {
    return { island: null, resetHistory: false, noTargetInRange: oppOwned.length > 0 };
  }
  let candidates = inRangeOwned.filter((isl) => !zimiluPurifiedHistory.has(isl.id));
  let resetHistory = false;
  if (candidates.length === 0) {
    inRangeOwned.forEach((isl) => zimiluPurifiedHistory.delete(isl.id));
    candidates = inRangeOwned;
    resetHistory = true;
  }
  const picked = candidates[Math.floor(Math.random() * candidates.length)];
  return { island: picked, resetHistory, noTargetInRange: false };
}

function pickSkillTargetIslandId(caster, opp) {
  if (!caster || !opp) return null;
  if (caster.charId === 'rocky') {
    const emptyIslands = getEmptyPurchasableIslands();
    if (emptyIslands.length > 0) {
      return emptyIslands[Math.floor(Math.random() * emptyIslands.length)].id;
    }
    const oppOwned = getOwnedIslands(opp).sort((a, b) => getEffectiveCost(a) - getEffectiveCost(b) || a.id.localeCompare(b.id));
    return oppOwned.length > 0 ? oppOwned[0].id : null;
  }
  if (caster.charId === 'zimilu') {
    return pickZimiluTargetIsland(caster, opp).island?.id || null;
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
  resetTurnCountdown(false);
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
    const charge = chargePlayerMoney(opp, 1500, '里奇必殺技徵收', { beneficiary: caster });
    caster.money += 500;
    pendingSkillAction = { type: 'rich_coins', caster, opp, steal: charge.paid };
    resultText = `${caster.shortName}強勢徵收${opp.shortName} $${charge.paid.toLocaleString()} 並獲得 +$500 幸運紅包，天降黃金雨大豐收！`;
  } else if (caster.charId === 'rocky') {
    const emptyIslands = getEmptyPurchasableIslands();
    const forcedIsl = forcedTargetIslandId ? world.islandById.get(forcedTargetIslandId) : null;
    if (emptyIslands.length > 0) {
      const pickedEmpty =
        (forcedIsl && ownership.get(forcedIsl.id) === undefined ? forcedIsl : null) ||
        emptyIslands[Math.floor(Math.random() * emptyIslands.length)];
      pendingSkillAction = { type: 'rocky_claim', island: pickedEmpty, caster };
      resultText = `${caster.shortName}探險發現無主空地「${pickedEmpty.name}」，即將飛奔過去插上專屬旗幟！`;
    } else {
      const oppOwned = getOwnedIslands(opp).sort(
        (a, b) => getEffectiveCost(a) - getEffectiveCost(b) || a.id.localeCompare(b.id)
      );
      const cheapest =
        (forcedIsl && ownership.get(forcedIsl.id) === opp.id ? forcedIsl : null) || oppOwned[0] || null;
      const halfPrice = cheapest ? Math.round(getEffectiveCost(cheapest) * 0.5) : Infinity;
      if (cheapest && caster.money >= halfPrice) {
        caster.money -= halfPrice;
        opp.money += halfPrice;
        pendingSkillAction = { type: 'rocky_seize', island: cheapest, caster, opp, halfPrice };
        resultText = `場上已無空地！${caster.shortName}發動 50% 半價（$${halfPrice.toLocaleString()}）強制徵收對手最便宜地產「${cheapest.name}」！`;
      } else {
        caster.money += 1000;
        pendingSkillAction = { type: 'rocky_cash', caster, amount: 1000 };
        resultText = `場上已無空地且現金不足半價徵收，${caster.shortName}挖掘寶箱改獲 +$1,000 探險獎金！`;
      }
    }
  } else if (caster.charId === 'zimilu') {
    const forcedIsl = forcedTargetIslandId ? world.islandById.get(forcedTargetIslandId) : null;
    const oppOwned = getOwnedIslands(opp);
    let targetIsl = null;
    let resetHistory = false;
    if (forcedIsl && ownership.get(forcedIsl.id) === opp.id && isIslandWithinForwardSteps(caster.tileIdx, forcedIsl.id, ZIMILU_BARRIER_MAX_STEPS)) {
      targetIsl = forcedIsl;
      const inRangeOwned = oppOwned.filter((x) => isIslandWithinForwardSteps(caster.tileIdx, x.id, ZIMILU_BARRIER_MAX_STEPS));
      if (zimiluPurifiedHistory.has(forcedIsl.id) && inRangeOwned.every((x) => zimiluPurifiedHistory.has(x.id))) {
        inRangeOwned.forEach((x) => zimiluPurifiedHistory.delete(x.id));
        resetHistory = true;
      }
    } else {
      const res = pickZimiluTargetIsland(caster, opp);
      targetIsl = res.island;
      resetHistory = res.resetHistory;
    }
    if (targetIsl) {
      zimiluPurifiedHistory.add(targetIsl.id);
    }
    const drainCharge = chargePlayerMoney(opp, 1000, '紫米露星光吸金', { beneficiary: caster });
    pendingSkillAction = { type: 'zimilu', caster, opp, drain: drainCharge.paid, purifyIsland: targetIsl, resetHistory };
    resultText = targetIsl
      ? `${resetHistory ? '🔮 前方 6 步內土地皆曾施咒・名單已重置！' : ''}施展星光逆轉咒！吸取${opp.shortName} $${drainCharge.paid.toLocaleString()} 魔力金幣，並為前方 6 步內的「${targetIsl.name}」張開 1 回合星光逆轉結界（禁收租與收購，紫米露踩上反獲 50% 回饋）！`
      : oppOwned.length === 0
        ? `吸取了${opp.shortName} $${drainCharge.paid.toLocaleString()} 魔力金幣！（對方目前尚無地產）`
        : `吸取了${opp.shortName} $${drainCharge.paid.toLocaleString()} 魔力金幣！（前方 6 步（含）內無對手地產可設立星光結界）`;
    if (resetHistory) {
      showToast('🔮 紫米露：前方 6 步內對手地產皆已施放過一輪，已重置名單！');
    }
  } else {
    const prevCount = caster.freeRentShields;
    caster.money += 1000;
    caster.freeRentShields = Math.min(3, caster.freeRentShields + 3);
    pendingSkillAction = { type: 'afu_shield', caster, prevCount, nextCount: caster.freeRentShields };
    resultText = `立即獲得 +$1,000 補償金，並展開 ${caster.freeRentShields} 層大亨免租盾（每次免租還會向地主收取地價 20% 回饋金）！`;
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
  } else if (pendingSkillAction?.type === 'rocky_seize') {
    closeSkillFxBtn.textContent = isEnemyCast ? '😱 觀看對手半價強制徵收！' : '🏴 半價強徵對手地產！';
  } else if (pendingSkillAction?.type === 'rich_coins') {
    closeSkillFxBtn.textContent = isEnemyCast ? '💸 觀看黃金金幣雨！' : '🪙 召喚頭頂金幣雨！';
  } else if (pendingSkillAction?.type === 'afu_shield') {
    closeSkillFxBtn.textContent = isEnemyCast ? '🛡️ 觀看對手三層護盾！' : '🛡️ 環繞展開三重防護盾！';
  } else if (pendingSkillAction?.type === 'zimilu' && pendingSkillAction.purifyIsland) {
    closeSkillFxBtn.textContent = isEnemyCast ? '😱 觀看星光逆轉結界！' : '🔮 施放星光逆轉結界！';
  } else {
    closeSkillFxBtn.textContent = isEnemyCast ? '⚡ 接招！繼續對決' : '✨ 太帥啦！繼續冒險';
  }

  skillFxOverlayEl.classList.add('hidden');
  void skillFxOverlayEl.offsetWidth;
  skillFxOverlayEl.classList.remove('hidden');
  updateGameHUD(`⚡ ${caster.name} 發動必殺技「${caster.skill.name}」！`);
  if (playMode === 'online' && onlineConnected && !isPlayerLocal(caster) && pendingRemoteCloseSkill) {
    pendingRemoteCloseSkill = false;
    setTimeout(executeCloseSkillFx, 120);
  }
}

function finishSkillFlow() {
  const afterCb = pendingAfterSkillComplete;
  pendingAfterSkillComplete = null;
  if (checkInflationTrigger(() => {
    if (afterCb) afterCb();
    else updateGameHUD();
    flushPendingRemoteActions();
  })) {
    return;
  }
  isAnimatingMove = false;
  updateGameHUD();
  if (afterCb) afterCb();
  flushPendingRemoteActions();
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
      const isMine = isLocal2P() ? caster.id === 0 : isPlayerLocal(caster);
      world.animatePlantIslandOwner(targetIsl.id, caster.color, () => {
        applyIslandOwnershipVisual(targetIsl.id, caster.id);
        updateGameHUD(`🏴 「${targetIsl.name}」已免費收入 ${caster.shortName} 旗幟下！`);
        showToast(`🚩 ${caster.charName} 成功佔領「${targetIsl.name}」！`);
        setTimeout(() => {
          focusOnPlayer(caster);
          finishSkillFlow();
        }, 700);
      }, { isMine });
    }, 620);
  } else if (action.type === 'rocky_seize') {
    const targetIsl = action.island;
    const runSeize = () => {
      const flagPos = world.getFlagWorldPos(targetIsl.id);
      flyTo(
        flagPos.clone().add(new THREE.Vector3(3.4, 3.6, 4.8)),
        flagPos.clone().add(new THREE.Vector3(0, 0.55, 0))
      );
      updateGameHUD(`🏴 支付 50% 半價徵收「${targetIsl.name}」…`);
      setTimeout(() => {
        ownership.set(targetIsl.id, caster.id);
        audio.playBuyProperty();
        const isMine = isLocal2P() ? caster.id === 0 : isPlayerLocal(caster);
        world.animatePlantIslandOwner(targetIsl.id, caster.color, () => {
          applyIslandOwnershipVisual(targetIsl.id, caster.id);
          updateGameHUD(`🏴 「${targetIsl.name}」已改插 ${caster.shortName} 旗幟！`);
          showToast(`🏴 ${caster.charName} 以半價 $${action.halfPrice.toLocaleString()} 成功徵收「${targetIsl.name}」！`);
          setTimeout(() => {
            focusOnPlayer(caster);
            finishSkillFlow();
          }, 700);
        }, { isMine });
      }, 620);
    };
    playCoinTransferSequence(caster, action.opp, runSeize);
  } else if (action.type === 'rocky_cash') {
    const cashGain = action.amount || 1000;
    const rPos = caster.token.mesh.position.clone();
    flyTo(
      rPos.clone().add(new THREE.Vector3(4.2, 4.4, 6.2)),
      rPos.clone().add(new THREE.Vector3(0, 1.05, 0))
    );
    updateGameHUD(`🪙 ${caster.shortName} 獲得 +$${cashGain.toLocaleString()} 探險獎金！`);
    showToast(`🪙 ${caster.charName} 獲得 +$${cashGain.toLocaleString()} 探險金幣雨！`);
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
    const runBarrier = () => {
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
      updateGameHUD(`🔮 「${targetIsl.name}」施放星光逆轉結界…`);
      showToast(`🔮 ${caster.charName} 的星光逆轉結界鎖定「${targetIsl.name}」！`);

      setTimeout(() => {
        audio.playFlagVanish();
        starlightBarriers.set(targetIsl.id, {
          casterId: caster.id,
          ownerId: action.opp.id,
          turnsLeft: 2,
          appliedOnHalfTurn: completedHalfTurns
        });
        syncIslandStatusVisual(targetIsl.id);
        const spot = world.landmarkSpots.get(targetIsl.id);
        if (spot) {
          world.spawnBurst(spot.roofWorld, [0xc084fc, 0xfacc15, 0xffffff], 28);
          world.spawnShockwave(flagPos, 0xc084fc);
        }
        updateGameHUD(`🔮 「${targetIsl.name}」星光逆轉結界生效中（1 回合）！`);
        showToast(`🔮 「${targetIsl.name}」進入 1 回合星光逆轉結界！`);
        setTimeout(() => {
          if (caster) focusOnPlayer(caster);
          finishSkillFlow();
        }, 800);
      }, 650);
    };

    if (action.drain > 0 && action.opp) {
      updateGameHUD(`💜 從 ${action.opp.shortName} 吸取 $${action.drain.toLocaleString()} 魔力金幣…`);
      playCoinTransferSequence(action.opp, caster, runBarrier);
    } else {
      runBarrier();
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
      setActivePage('character');
      renderCharSelect();
      break;
    case 'back_to_lobby':
      setActivePage('mode');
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
      setActivePage('character');
      triggerStartSpinAndLaunch(hostCharIdx, guestCharIdx);
      break;
    case 'roll_dice':
      if (gameOver) return;
      if (isSkippingTurn && skipTurnTimer && msg.playerIdx !== currentTurn) {
        pendingRemoteRoll = { playerIdx: msg.playerIdx, dice: msg.dice };
        clearTimeout(skipTurnTimer);
        skipTurnTimer = null;
        isSkippingTurn = false;
        endTurn();
        break;
      }
      if (!isReadyForRemoteTurnAction()) {
        pendingRemoteRoll = { playerIdx: msg.playerIdx, dice: msg.dice };
        break;
      }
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
        const p = players[msg.playerIdx];
        const isl = p ? ISLANDS[p.tileIdx] : null;
        const oid = isl ? ownership.get(isl.id) : undefined;
        if (msg.reason === 'rent' && p && isl && oid !== undefined && oid !== p.id && !isPlayerBankrupt(p)) {
          maybeOfferAcquisition(p, players[oid], isl, endTurn);
        } else {
          endTurn();
        }
      } else {
        pendingRemoteTurnAck = msg.reason || 'generic';
      }
      break;
    case 'acquire_decision': {
      const p = players[msg.playerIdx];
      const isl = world.islandById.get(msg.islandId);
      if (!p || !isl) return;
      if (awaitingRemoteAcquire && awaitingRemoteAcquire.playerIdx === msg.playerIdx && awaitingRemoteAcquire.islandId === msg.islandId) {
        const { ownerId, onDone } = awaitingRemoteAcquire;
        awaitingRemoteAcquire = null;
        if (msg.acquire && players[ownerId]) {
          executeLandAcquisition(p, players[ownerId], isl, () => {
            if (onDone) onDone();
          });
        } else {
          if (onDone) onDone();
        }
      } else {
        pendingRemoteAcquire = msg;
      }
      break;
    }
    case 'headline_news':
      if (msg.spec) {
        if (pendingAfterNews) {
          const cb = pendingAfterNews;
          pendingAfterNews = null;
          applyHeadlineNewsSpec(msg.spec, cb, { localControlsModal: false });
        } else {
          pendingRemoteNews = msg.spec;
        }
      }
      break;
    case 'close_news_fx':
      if (!newsOverlayEl || newsOverlayEl.classList.contains('hidden')) {
        pendingRemoteCloseNews = true;
      } else {
        proceedCloseNewsFx();
      }
      break;
    case 'cast_skill': {
      const skillReq = { casterIdx: msg.casterIdx, targetIslandId: msg.targetIslandId || null };
      if (!isReadyForRemoteTurnAction()) {
        pendingRemoteSkill = skillReq;
      } else {
        castCharacterSkill(
          skillReq.casterIdx,
          () => {
            updateGameHUD(`⏳ 等待 ${players[currentTurn]?.name} 擲骰子…`);
            flushPendingRemoteActions();
          },
          skillReq.targetIslandId
        );
      }
      break;
    }
    case 'close_skill_fx':
      if (skillFxOverlayEl.classList.contains('hidden')) {
        pendingRemoteCloseSkill = true;
      } else {
        executeCloseSkillFx();
      }
      break;
    case 'close_inflation_fx':
      if (inflationOverlayEl.classList.contains('hidden')) {
        pendingRemoteCloseInflation = true;
      } else {
        proceedCloseInflationFx();
      }
      break;
    case 'turn_ready':
      if (pendingTurnReadyTimer) {
        clearTimeout(pendingTurnReadyTimer);
        pendingTurnReadyTimer = null;
      }
      if (!gameStarted || gameOver) break;
      if (currentTurn === msg.expectedTurn && completedHalfTurns >= msg.completedHalfTurns && isReadyForRemoteTurnAction()) {
        break;
      }
      pendingTurnReadyTimer = setTimeout(() => {
        pendingTurnReadyTimer = null;
        if (!gameStarted || gameOver || isAnimatingMove) return;
        if (completedHalfTurns < msg.completedHalfTurns || currentTurn !== msg.expectedTurn) {
          if (msg.snapshot) reconcileOnlineSnapshot(msg.snapshot, { silent: true });
        }
      }, 1200);
      break;
    case 'turn_status_check': {
      if (!gameStarted || gameOver || isAnimatingMove || isSkippingTurn) break;
      const now = Date.now();
      const peerBehind = completedHalfTurns > Number(msg.completedHalfTurns || 0);
      const peerAhead = completedHalfTurns < Number(msg.completedHalfTurns || 0);
      const mutualDeadlock = currentTurn !== localPlayerIdx && msg.believedTurn !== msg.fromPlayerIdx;
      if (!peerBehind && !peerAhead && !mutualDeadlock) break;
      if (now - lastOnlineSyncAt < 2000) break;
      if (peerBehind) {
        lastOnlineSyncAt = now;
        mp.send({ type: 'state_sync', silent: true, state: buildGameSnapshot() });
      } else if (peerAhead) {
        lastOnlineSyncAt = now;
        mp.send({ type: 'request_state_sync' });
      } else if (mutualDeadlock) {
        if (onlineRole === 'host') {
          lastOnlineSyncAt = now;
          mp.send({ type: 'state_sync', silent: true, state: buildGameSnapshot() });
        } else {
          lastOnlineSyncAt = now;
          mp.send({ type: 'request_state_sync' });
        }
      }
      break;
    }
    case 'request_state_sync':
      if (gameStarted && !gameOver) {
        mp.send({ type: 'state_sync', silent: true, state: buildGameSnapshot() });
      }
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
        setActivePage('character');
        renderCharSelect();
        showToast(`🌐 已重新連回房間 ${onlineRoomCode}！`);
      }
      break;
    }
    case 'state_sync':
      pendingResumeSession = null;
      if (msg.silent) {
        reconcileOnlineSnapshot(msg.state, { silent: true });
      } else {
        applyGameSnapshot(msg.state);
        showToast(`🎉 已成功回到房間 ${onlineRoomCode} 繼續遊戲！`);
      }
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
    players[0].money = 0;
    getOwnedIslands(players[0]).forEach((isl) => {
      ownership.delete(isl.id);
      applyIslandOwnershipVisual(isl.id, null);
    });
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

window.__debugTestZimiluNoRepeat = () => {
  if (!players[0] || !players[1]) return { ok: false, reason: 'no_players' };
  zimiluPurifiedHistory.clear();
  players[0].tileIdx = 0;
  ownership.clear();
  ownership.set('candy_town', 1); // idx 1 (1 step ahead)
  ownership.set('harbor_lighthouse', 1); // idx 3 (3 steps ahead)
  ownership.set('crystal_villa', 1); // idx 9 (9 steps ahead - OUT of 6-step range!)
  syncAllIslandOwnershipVisuals();
  const r1 = pickZimiluTargetIsland(players[0], players[1]);
  if (r1.island) zimiluPurifiedHistory.add(r1.island.id);
  const r2 = pickZimiluTargetIsland(players[0], players[1]);
  if (r2.island) zimiluPurifiedHistory.add(r2.island.id);
  const r3 = pickZimiluTargetIsland(players[0], players[1]);
  const inRangeIds = new Set(['candy_town', 'harbor_lighthouse']);
  const allWithin6 = !!(
    r1.island && inRangeIds.has(r1.island.id) &&
    r2.island && inRangeIds.has(r2.island.id) &&
    r3.island && inRangeIds.has(r3.island.id)
  );
  // Check out-of-range-only returns null
  ownership.clear();
  ownership.set('crystal_villa', 1); // 9 steps ahead
  const rOut = pickZimiluTargetIsland(players[0], players[1]);
  return {
    first: r1.island?.id || null,
    second: r2.island?.id || null,
    distinct: !!(r1.island && r2.island && r1.island.id !== r2.island.id),
    allWithin6,
    thirdReset: !!r3.resetHistory,
    outOfRangeIgnored: rOut.island === null && !!rOut.noTargetInRange
  };
};

window.__debugTestCountdown10s = () => {
  if (!players[0]) return { ok: false };
  selectedGameMode = 'quick20';
  remainingSeconds = 9;
  gameTimerPillEl.style.display = 'inline-block';
  gameTimerPillEl.textContent = `⏱️ ${formatMMSS(remainingSeconds)}`;
  syncUrgencyAudioAndUI();
  audio.playClockTick(remainingSeconds);
  return { urgent: audio.isUrgentMode(), track: audio.getBgmTrack(), text: gameTimerPillEl.textContent };
};

window.__debugTestAutoMortgage = () => {
  if (!players[0] || !players[1]) return { ok: false };
  ownership.clear();
  ownership.set('harbor_lighthouse', 0);
  ownership.set('candy_town', 1);
  syncAllIslandOwnershipVisuals();
  players[0].money = 0;
  const outcome = chargePlayerMoney(players[0], 500, '測試自動抵押過路費', { beneficiary: players[1] });
  updateGameHUD();
  return {
    paid: outcome.paid,
    mortgagedIds: outcome.mortgaged.map((m) => m.island.id),
    p0MoneyAfter: players[0].money,
    p0Bankrupt: isPlayerBankrupt(players[0]),
    bannerVisible: !mortgageBannerEl.classList.contains('hidden')
  };
};

window.__debugTestRestLock = () => {
  if (!players[0]) return { ok: false };
  players[0].skipTurn = true;
  currentTurn = 0;
  updateGameHUD(`${players[0].name} 休息一回合 ☕`);
  return {
    disabled: rollDiceBtn.disabled,
    lockedClass: diceDockEl.classList.contains('dice-locked'),
    label: diceDockEl.querySelector('.dice-dock-label')?.textContent || '',
    canTurn: isLocalTurn()
  };
};

window.__debugTestDiceDistribution = (samples = 1000) => {
  let dupes = 0;
  lastDicePlayerId = 1;
  lastRoundOpponentDice = 4;
  for (let i = 0; i < samples; i++) {
    const val = rollWeightedDice(0);
    if (val === 4) dupes++;
  }
  return { samples, dupes, rate: dupes / samples };
};

if (location.hostname === '127.0.0.1' || location.hostname === 'localhost') {
  window.__debugSimulateTurnDeadlock = () => {
    if (!gameStarted || gameOver || playMode !== 'online' || !players[0] || !players[1]) return null;
    currentTurn = 1 - localPlayerIdx;
    isAnimatingMove = false;
    isSkippingTurn = false;
    updateGameHUD(`⏳ 等待 ${getOpponentPlayer().name} 擲骰子…`);
    return { onlineRole, localPlayerIdx, currentTurn, completedHalfTurns };
  };
  window.addEventListener('keydown', (e) => {
    if (e.altKey && e.shiftKey && e.code === 'KeyS') window.__debugFillSkill();
    if (e.altKey && e.shiftKey && e.code === 'KeyW') window.__debugEndGame(0);
    if (e.altKey && e.shiftKey && e.code === 'KeyB') window.__debugLowCashBuy();
    if (e.altKey && e.shiftKey && e.code === 'KeyC') {
      if (!players[0] || !players[1] || gameOver) return;
      selectedGameMode = 'endurance';
      const needed = Math.max(0, ENDURANCE_TARGET_ASSETS - calcTotalAssets(players[0]));
      players[0].money += needed;
      updateGameHUD(`${players[0].name} 測試達成 $${ENDURANCE_TARGET_ASSETS.toLocaleString()} 總資產！`);
      advanceTurnAfterChecks();
    }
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
    if (e.altKey && e.shiftKey && e.code === 'KeyZ') {
      const res = window.__debugTestZimiluNoRepeat();
      document.body.dataset.debugResult = JSON.stringify(res);
      updateGameHUD(`ZimiLuCheck:${JSON.stringify(res)}`);
    }
    if (e.altKey && e.shiftKey && e.code === 'KeyT') {
      const res = window.__debugTestCountdown10s();
      document.body.dataset.debugResult = JSON.stringify(res);
    }
    if (e.altKey && e.shiftKey && e.code === 'KeyA') {
      const res = window.__debugTestAutoMortgage();
      document.body.dataset.debugResult = JSON.stringify(res);
      updateGameHUD(`AutoMortgageCheck:${JSON.stringify(res)}`);
    }
    if (e.altKey && e.shiftKey && e.code === 'KeyL') {
      const res = window.__debugTestRestLock();
      document.body.dataset.debugResult = JSON.stringify(res);
    }
    if (e.altKey && e.shiftKey && e.code === 'KeyU') {
      if (players[0]) {
        players[0].skipTurn = false;
        isSkippingTurn = false;
        updateGameHUD('解除休息測試狀態');
      }
    }
    if (e.altKey && e.shiftKey && e.code === 'KeyX') {
      const res = window.__debugSimulateTurnDeadlock?.();
      document.body.dataset.debugResult = JSON.stringify(res || null);
    }
    if (e.altKey && e.shiftKey && e.code === 'KeyQ') {
      const res = window.__debugTestDiceDistribution(1000);
      document.body.dataset.debugResult = JSON.stringify(res);
      updateGameHUD(`DiceDistCheck:${JSON.stringify(res)}`);
    }
    if (e.altKey && e.shiftKey && e.code === 'KeyN') {
      const spec = pickHeadlineNewsSpec();
      applyHeadlineNewsSpec(spec, () => advanceTurnAfterChecks(), { localControlsModal: true });
      document.body.dataset.debugResult = JSON.stringify({
        newsId: spec.newsId,
        activeNewsBuff,
        treasureFestivalActive,
        overlayVisible: !newsOverlayEl.classList.contains('hidden')
      });
    }
    if (e.altKey && e.shiftKey && e.code === 'KeyK') {
      if (players[0] && players[1]) {
        const islIdx = ISLANDS.findIndex((x) => x.id === 'candy_town');
        const targetIsl = ISLANDS[islIdx];
        ownership.set('candy_town', 1);
        acquireProtectedIslands.delete('candy_town');
        starlightBarriers.delete('candy_town');
        stormBlockedIslands.delete('candy_town');
        acquiredThisTurn = false;
        syncAllIslandOwnershipVisuals();
        players[0].money = 5000;
        players[0].freeRentShields = 0;
        players[0].tileIdx = islIdx;
        players[0].token.mesh.position.copy(axialToWorld(targetIsl.q, targetIsl.r, targetIsl.elevation + 0.2)).add(players[0].offset);
        currentTurn = 0;
        maybeOfferAcquisition(players[0], players[1], targetIsl, () => updateGameHUD('收購測試完成'));
      }
    }
    if (e.altKey && e.shiftKey && e.code === 'KeyV') {
      window.__debugTestSkillByChar('rocky');
      ISLANDS.filter((x) => x.cost > 0).forEach((x, idx) => {
        ownership.set(x.id, idx === 0 ? 1 : 0);
      });
      syncAllIslandOwnershipVisuals();
      players[0].money = 5000;
    }
    if (e.altKey && e.shiftKey && e.code === 'KeyJ') {
      window.__debugTestSkillByChar('zimilu');
      ownership.set('candy_town', 1);
      syncAllIslandOwnershipVisuals();
    }
    if (e.altKey && e.shiftKey && e.code === 'KeyO') {
      if (players[0] && players[1]) {
        ownership.clear();
        ownership.set('harbor_lighthouse', 0);
        ownership.set('windmill_meadow', 0);
        ownership.set('candy_town', 1);
        ownership.set('crystal_villa', 1);
        syncAllIslandOwnershipVisuals();
        clearSelectedIsland();
        document.body.classList.add('is-overview');
        flyTo(getOverviewPos(), OVERVIEW_TARGET);
      }
    }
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
  document.body.classList.remove('is-overview');
  world.bounceIsland(islandId);
  const spot = world.landmarkSpots.get(islandId);
  if (spot) world.spawnShockwave(new THREE.Vector3(spot.roofWorld.x, spot.plazaY, spot.roofWorld.z + 0.36), isl.accentColor);

  for (const [id, lbl] of labelObjects.entries()) {
    lbl.btn.classList.toggle('active', id === islandId);
  }

  const oid = ownership.get(islandId);
  if (oid !== undefined && players[oid]) {
    const owner = players[oid];
    showToast(`🏠 ${isl.name}｜歸屬：${owner.name}｜過路費 $${getEffectiveToll(isl).toLocaleString()}`);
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
    if (stageEl) stageEl.classList.toggle('hud-collapsed', hudCollapsed);
    toggleHudBtn.setAttribute('aria-expanded', hudCollapsed ? 'false' : 'true');
    if (hudToggleArrowEl) hudToggleArrowEl.textContent = hudCollapsed ? '▴' : '▾';
    if (hudToggleTextEl) hudToggleTextEl.textContent = hudCollapsed ? '展開控制列' : '收起';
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
  if (titleBgmBtn) {
    titleBgmBtn.classList.toggle('muted', !bgmOn);
    titleBgmBtn.textContent = bgmOn ? '🎵 音樂：開' : '🔇 音樂：關';
  }
}
syncAudioUI();

if (audioMenuBtn && audioPopoverEl) {
  audioMenuBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    audio.unlock();
    audio.playUiClick();
    const willOpen = audioPopoverEl.classList.contains('hidden');
    audioPopoverEl.classList.toggle('hidden', !willOpen);
    audioMenuBtn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
  });

  document.addEventListener('click', (e) => {
    if (audioMenuWrapEl && !audioMenuWrapEl.contains(e.target)) {
      audioPopoverEl.classList.add('hidden');
      audioMenuBtn.setAttribute('aria-expanded', 'false');
    }
  });
}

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
  document.body.classList.add('is-overview');
  flyTo(getOverviewPos(), OVERVIEW_TARGET);
});

const MANUAL_STEPS = [
  {
    tag: 'STEP 1・對戰與賽制',
    title: '選擇遊玩方式與勝利模式',
    lead: '支援單人挑戰電腦 AI、雙人同機輪流，以及 4 位數字房號的好友即時連線對戰。',
    heroImg: './assets/brand_logo_title.png',
    heroAlt: '奇幻浮島標誌',
    cards: [
      { icon: '🤖', title: '單人模式 / 雙人同機', desc: '滑動切換即可選擇跟電腦 AI 對決，或在同一個畫面雙人輪流擲骰。' },
      { icon: '🌐', title: '4 位數房號連線', desc: '產生 4 位數字邀請碼分享給好友，斷線重連後也能直接回到原房間。' },
      { icon: '⚡', title: '快速賽（20 分鐘）', desc: '倒數結束時比較「現金 ＋ 持有地產基礎現價」，總資產最高者獲勝。' },
      { icon: '👑', title: '經典模式（持久賽）', desc: '全力囤地擴張！當任一方「總資產（現金＋地產）」達到 $100,000，或對手破產時即刻獲勝！' }
    ],
    tip: '💡 小秘訣：挑選角色後點擊「開始遊戲」即可立即進入 3D 奇幻浮島！'
  },
  {
    tag: 'STEP 2・起點與買地',
    title: '擲骰前進・買下無主浮島',
    lead: '每人初始現金 $5,000，輪流擲骰沿浮島航道前進。',
    heroImg: './assets/emote_richie_happy.png',
    heroAlt: '里奇開心插畫',
    cards: [
      { icon: '🏁', title: 'GO 起點獎勵 ＋$2,000', desc: '每次經過或踩上起點皆可領 +$2,000 獎勵金。' },
      { icon: '🏝️', title: '購買空地插旗', desc: '踩到無主島嶼可決定是否購地插旗成為地主。' },
      { icon: '🌋', title: '火山噴發傳送', desc: '踩中火山溫泉將爆飛返回起點並補領起點獎金，順勢快速繞場一圈。' },
      { icon: '🏰', title: '探監休息 1 回合', desc: '踏入積木要塞將休息 1 回合。' }
    ],
    tip: '💡 操作小撇步：遊戲中隨時可按「▾ 收起」收合操作列，或開啟「⚙️ 設定」切換顯示！'
  },
  {
    tag: 'STEP 3・收租與收購',
    title: '支付過路費・1.5 倍強制收購',
    lead: '踩到對手已插旗的島嶼需付 35% 過路費，結算後符合條件即可發動土地收購！',
    heroImg: './assets/emote_rocky_normal.png',
    heroAlt: '洛奇插畫',
    cards: [
      { icon: '💰', title: '35% 過路費計價', desc: '過路費依島嶼基礎地價計算（觀光熱潮或通膨期間會依倍率提高）。' },
      { icon: '🏴', title: '1.5 倍直接收購', desc: '付完過路費後可用當前地價 × 1.5 倍買下該島，收購金全額轉給原島主。' },
      { icon: '💵', title: '嚴格現金條件', desc: '每回合最多收購 1 次，且不可透過抵押硬湊收購金。' },
      { icon: '🛡️', title: '1 回合保護盾', desc: '剛被收購的島嶼會顯示 🛡️護 標記，下回合內對手無法立即反收購。' }
    ],
    tip: '💡 小心搶地節奏：把握關鍵高價島嶼，避免被對手趁虛收購翻盤！'
  },
  {
    tag: 'STEP 4・專屬必殺技',
    title: '付滿 5 次過路費解鎖大招',
    lead: '向同一位對手累積支付 5 次過路費即可充能至 MAX!，在自己回合發動角色專屬必殺技！',
    heroImg: './assets/zimilu_skill_cutin.png',
    heroAlt: '角色必殺技插畫',
    cards: [
      { img: './assets/richie_2d.png', title: '里奇｜黃金大撒幣', desc: '強制徵收對手 $1,500 財富回補，並額外獲得 +$500 幸運紅包（共 +$2,000）。' },
      { img: './assets/rocky_2d.png', title: '洛奇｜探險大佔地', desc: '免費佔領 1 座空地；若無空地改以 50% 半價徵收對手最便宜地產（現金不足改得 +$1,000）。' },
      { img: './assets/zimilu_2d.png', title: '紫米露｜星光逆轉咒', desc: '吸取對手 $1,000，並對前方 6 步（含）內對手 1 座地產施放 1 回合「🔮結界」（禁收租／收購，自踩反賺 50%）。' },
      { img: './assets/afu_2d.png', title: '阿福｜大亨免租盾', desc: '立即獲得 $1,000 ＋ 3 次免付過路費護盾；每次觸發免租再向地主倒賺地價 20% 回饋！' }
    ],
    tip: '💡 充能技巧：踩到對手高價地時別氣餒，累計付滿 5 次過路費即可發動專屬必殺技反擊！'
  },
  {
    tag: 'STEP 5・全域事件與新聞',
    title: '機會命運・頭條新聞與通膨 ×2',
    lead: '除了機會／命運卡片，第 4 回合起每 4 回合還會播報浮島頭條新聞，改變全場規則！',
    heroImg: './assets/news_anchor.png',
    heroAlt: '浮島新聞主播插畫',
    cards: [
      { icon: '📰', title: '8 大浮島頭條新聞', desc: '包含漲潮退稅、房市寬鬆（1.2× 收購）、暫停收購、觀光熱潮（50% 租）、暴風雨、起點雙倍、資產稅與充能潮汐。' },
      { icon: '🃏', title: '機會與命運之島', desc: '踩到神殿或機會島將觸發隨機正負收益事件，考驗臨場應變與抗風險能力。' },
      { icon: '📈', title: '超級通膨 ×2 時代', desc: '當雙方現金皆達 $20,000 以上立即引爆通膨，全島地價與過路費全面翻倍！' },
      { icon: '💬', title: '表情貼圖氣泡聊天', desc: '點擊底部「😊 表情 / 聊天」發送喜怒哀樂大頭貼與快捷對話，3D 角色頭頂同步彈出氣泡！' }
    ],
    tip: '💡 生效中的頭條新聞與倒數時間都會集中顯示在左上角狀態標籤。'
  },
  {
    tag: 'STEP 6・抵押與勝負',
    title: '自動抵押抵扣與最終結算',
    lead: '了解資金防護機制，才能精準規劃最後衝刺或避開破產危機！',
    heroImg: './assets/emote_afu_happy.png',
    heroAlt: '阿福開心插畫',
    cards: [
      { icon: '🏦', title: '自動變賣抵押資產', desc: '現金歸零且仍須扣款時，系統會自動變賣最便宜的地產抵扣並跳出橫幅提醒。' },
      { icon: '💥', title: '破產判定條件', desc: '必須同時符合「所有地產資產全無」且「現金 = $0」時，才正式判定破產淘汰。' },
      { icon: '⏰', title: '回合最後 10 秒催促', desc: '當回合進入倒數 10 秒將播放滴答緊張音效與急促配樂，超時將自動結束回合。' },
      { icon: '🏆', title: '總資產公平結算', desc: '快速賽結束時比較總資產；經典模式達 $100,000 總資產或對手破產即獲勝，地產一律依「當前基礎地價」計價！' }
    ],
    tip: '✅ 閱讀完畢！請點擊右上角「✕」關閉說明書即可返回原畫面。'
  }
];

const manualOverlayEl = document.getElementById('manual-overlay');
const manualTabsEl = document.getElementById('manual-tabs');
const manualStageEl = document.getElementById('manual-stage');
const manualCounterEl = document.getElementById('manual-step-counter');
const manualPrevBtn = document.getElementById('btn-manual-prev');
const manualNextBtn = document.getElementById('btn-manual-next');
const closeManualBtn = document.getElementById('btn-close-manual');
let manualStepIdx = 0;

function renderManualStep(idx) {
  const safeIdx = Math.max(0, Math.min(MANUAL_STEPS.length - 1, idx));
  manualStepIdx = safeIdx;
  const step = MANUAL_STEPS[safeIdx];
  if (manualTabsEl) {
    manualTabsEl.querySelectorAll('.manual-tab-btn').forEach((tab) => {
      const active = Number(tab.dataset.manualStep) === safeIdx;
      tab.classList.toggle('active', active);
      tab.setAttribute('aria-selected', active ? 'true' : 'false');
    });
  }
  if (manualStageEl && step) {
    manualStageEl.textContent = '';

    const hero = document.createElement('div');
    hero.className = 'manual-hero';
    const artBox = document.createElement('div');
    artBox.className = 'manual-hero-art-box';
    const heroImg = document.createElement('img');
    heroImg.className = 'manual-hero-art';
    heroImg.src = step.heroImg;
    heroImg.alt = step.heroAlt;
    artBox.appendChild(heroImg);

    const copy = document.createElement('div');
    copy.className = 'manual-hero-copy';
    const tagEl = document.createElement('span');
    tagEl.className = 'manual-step-tag';
    tagEl.textContent = step.tag;
    const h3 = document.createElement('h3');
    h3.className = 'manual-step-heading';
    h3.textContent = step.title;
    const leadP = document.createElement('p');
    leadP.className = 'manual-step-lead';
    leadP.textContent = step.lead;
    copy.appendChild(tagEl);
    copy.appendChild(h3);
    copy.appendChild(leadP);
    hero.appendChild(artBox);
    hero.appendChild(copy);
    manualStageEl.appendChild(hero);

    const grid = document.createElement('div');
    grid.className = 'manual-cards-grid';
    step.cards.forEach((card) => {
      const item = document.createElement('div');
      item.className = 'manual-card';
      const iconWrap = document.createElement('div');
      iconWrap.className = 'manual-card-icon';
      if (card.img) {
        const img = document.createElement('img');
        img.src = card.img;
        img.alt = card.title;
        iconWrap.appendChild(img);
      } else {
        iconWrap.textContent = card.icon || '📘';
      }
      const textWrap = document.createElement('div');
      const cardTitle = document.createElement('h4');
      cardTitle.className = 'manual-card-title';
      cardTitle.textContent = card.title;
      const cardDesc = document.createElement('p');
      cardDesc.className = 'manual-card-desc';
      cardDesc.textContent = card.desc;
      textWrap.appendChild(cardTitle);
      textWrap.appendChild(cardDesc);
      item.appendChild(iconWrap);
      item.appendChild(textWrap);
      grid.appendChild(item);
    });
    manualStageEl.appendChild(grid);

    if (step.tip) {
      const tipBox = document.createElement('div');
      tipBox.className = 'manual-tip-banner';
      tipBox.textContent = step.tip;
      manualStageEl.appendChild(tipBox);
    }
    manualStageEl.scrollTop = 0;
  }
  if (manualCounterEl) {
    manualCounterEl.textContent = `第 ${safeIdx + 1} / ${MANUAL_STEPS.length} 步`;
  }
  if (manualPrevBtn) {
    manualPrevBtn.disabled = safeIdx === 0;
  }
  if (manualNextBtn) {
    manualNextBtn.textContent = '下一步 →';
    manualNextBtn.disabled = safeIdx >= MANUAL_STEPS.length - 1;
  }
}

function openManual(startIdx = 0) {
  if (!manualOverlayEl) return;
  audio.playUiClick();
  if (audioPopoverEl && audioMenuBtn) {
    audioPopoverEl.classList.add('hidden');
    audioMenuBtn.setAttribute('aria-expanded', 'false');
  }
  if (typeof emotePickerEl !== 'undefined' && emotePickerEl && typeof toggleEmoteBtn !== 'undefined' && toggleEmoteBtn) {
    emotePickerEl.classList.add('hidden');
    toggleEmoteBtn.setAttribute('aria-expanded', 'false');
  }
  renderManualStep(startIdx);
  manualOverlayEl.classList.remove('hidden');
  manualOverlayEl.scrollTop = 0;
}

function closeManual() {
  if (!manualOverlayEl) return;
  audio.playUiClick();
  manualOverlayEl.classList.add('hidden');
  if (manualStageEl) manualStageEl.textContent = '';
}

document.querySelectorAll('[data-open-manual]').forEach((btn) => {
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    openManual(0);
  });
});
if (closeManualBtn) closeManualBtn.addEventListener('click', closeManual);
if (manualOverlayEl) {
  manualOverlayEl.addEventListener('click', (e) => {
    if (e.target === manualOverlayEl) closeManual();
  });
}
if (manualTabsEl) {
  manualTabsEl.querySelectorAll('.manual-tab-btn').forEach((tab) => {
    tab.addEventListener('click', () => {
      audio.playUiClick();
      renderManualStep(Number(tab.dataset.manualStep) || 0);
    });
  });
}
if (manualPrevBtn) {
  manualPrevBtn.addEventListener('click', () => {
    if (manualStepIdx > 0) {
      audio.playUiClick();
      renderManualStep(manualStepIdx - 1);
    }
  });
}
if (manualNextBtn) {
  manualNextBtn.addEventListener('click', () => {
    if (manualStepIdx < MANUAL_STEPS.length - 1) {
      audio.playUiClick();
      renderManualStep(manualStepIdx + 1);
    }
  });
}

window.addEventListener('keydown', (e) => {
  if (manualOverlayEl && !manualOverlayEl.classList.contains('hidden')) {
    if (e.key === 'Escape') {
      closeManual();
    } else if (e.key === 'ArrowRight') {
      renderManualStep(Math.min(MANUAL_STEPS.length - 1, manualStepIdx + 1));
    } else if (e.key === 'ArrowLeft') {
      renderManualStep(Math.max(0, manualStepIdx - 1));
    }
    return;
  }
  if (currentPage === 'character') {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      stepCharSelection(1);
      return;
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      stepCharSelection(-1);
      return;
    }
  }
  if (e.key === 'Escape') {
    clearSelectedIsland();
    document.body.classList.add('is-overview');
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
