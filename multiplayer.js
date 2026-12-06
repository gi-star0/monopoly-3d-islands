/**
 * Zero-server Hybrid Multiplayer Transport for Monopoly 3D Islands
 * Combines PeerJS (WebRTC DataChannel for cross-device / cross-network play)
 * and BroadcastChannel (instant same-browser multi-tab sync) with message deduplication.
 */

const PEERJS_CDN = 'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js';
const ROOM_PREFIX = 'monopoly3d-room-';

let peerJsLoadPromise = null;

function ensurePeerJsLoaded(timeoutMs = 4500) {
  if (typeof window !== 'undefined' && typeof window.Peer === 'function') {
    return Promise.resolve(window.Peer);
  }
  if (peerJsLoadPromise) return peerJsLoadPromise;

  peerJsLoadPromise = new Promise((resolve) => {
    const existing = document.querySelector(`script[data-peerjs-cdn="1"]`);
    let settled = false;
    const finish = (val) => {
      if (settled) return;
      settled = true;
      resolve(val);
    };

    const timer = setTimeout(() => finish(null), timeoutMs);

    const script = existing || document.createElement('script');
    if (!existing) {
      script.src = PEERJS_CDN;
      script.async = true;
      script.dataset.peerjsCdn = '1';
      document.head.appendChild(script);
    }
    script.addEventListener('load', () => {
      clearTimeout(timer);
      finish(typeof window.Peer === 'function' ? window.Peer : null);
    });
    script.addEventListener('error', () => {
      clearTimeout(timer);
      finish(null);
    });
  });

  return peerJsLoadPromise;
}

export function createMultiplayerClient(callbacks = {}) {
  const {
    onStatus = () => {},
    onConnected = () => {},
    onMessage = () => {},
    onDisconnected = () => {},
    onError = () => {},
  } = callbacks;

  let role = null; // 'host' | 'guest' | null
  let roomCode = '';
  let peerToken = '';
  let outSeq = 0;
  let connected = false;
  let hasConnectedOnce = false;
  let destroyed = false;

  let bc = null;
  let peer = null;
  let dataConn = null;
  let joinTimer = null;
  let bcRetryTimer = null;
  let rtcCloseCheckTimer = null;
  let lastBcPongAt = 0;

  const seenMsgKeys = new Set();

  function rememberSeen(key) {
    if (seenMsgKeys.has(key)) return false;
    seenMsgKeys.add(key);
    if (seenMsgKeys.size > 500) {
      const first = seenMsgKeys.values().next().value;
      if (first !== undefined) seenMsgKeys.delete(first);
    }
    return true;
  }

  function clearTimers() {
    if (joinTimer) {
      clearTimeout(joinTimer);
      joinTimer = null;
    }
    if (bcRetryTimer) {
      clearInterval(bcRetryTimer);
      bcRetryTimer = null;
    }
    if (rtcCloseCheckTimer) {
      clearTimeout(rtcCloseCheckTimer);
      rtcCloseCheckTimer = null;
    }
  }

  function rawPost(envelope) {
    if (bc) {
      try {
        bc.postMessage(envelope);
      } catch {
        // Ignore closed channel
      }
    }
    if (dataConn && dataConn.open) {
      try {
        dataConn.send(envelope);
      } catch {
        // Ignore send errors on closing channel
      }
    }
  }

  function send(payload) {
    if (!roomCode || !payload || typeof payload !== 'object') return false;
    const envelope = {
      ...payload,
      _from: peerToken,
      _seq: ++outSeq,
    };
    rawPost(envelope);
    return true;
  }

  function markConnected() {
    if (connected) return;
    connected = true;
    const isReconnect = hasConnectedOnce;
    hasConnectedOnce = true;
    clearTimers();
    onStatus('已成功連線好友！可開始選角與對戰', 'connected');
    onConnected({ role, roomCode, isReconnect });
  }

  function triggerDisconnected(reason) {
    if (!role && !roomCode) return;
    const wasConnected = connected;
    if (role === 'host') {
      clearTimers();
      connected = false;
      if (dataConn) {
        try { dataConn.close(); } catch { /* ignore */ }
        dataConn = null;
      }
      seenMsgKeys.clear();
      if (wasConnected) {
        onStatus(`好友暫時斷線，房間 ${roomCode} 仍保持開啟等待重連…`, 'disconnected');
        onDisconnected(reason || '好友已離線，房間持續保留中');
      }
      return;
    }
    cleanupTransportOnly();
    if (wasConnected) {
      onStatus(reason || '連線已中斷', 'disconnected');
      onDisconnected(reason || '與房間連線中斷');
    }
  }

  function handleIncomingEnvelope(envelope) {
    if (!envelope || typeof envelope !== 'object') return;
    if (!envelope._from || envelope._from === peerToken) return;

    const msgKey = `${envelope._from}:${envelope._seq}`;
    if (!rememberSeen(msgKey)) return;

    const type = envelope.type;
    if (type === '__sys_join') {
      if (role === 'host') {
        send({ type: '__sys_welcome' });
        markConnected();
      }
      return;
    }
    if (type === '__sys_welcome') {
      if (role === 'guest') {
        markConnected();
      }
      return;
    }
    if (type === '__sys_ping') {
      send({ type: '__sys_pong' });
      return;
    }
    if (type === '__sys_pong') {
      lastBcPongAt = Date.now();
      return;
    }
    if (type === '__sys_leave') {
      triggerDisconnected('好友已離開房間');
      return;
    }

    onMessage(envelope);
  }

  function attachDataConn(conn) {
    if (!conn) return;
    if (dataConn && dataConn !== conn) {
      try { dataConn.close(); } catch { /* ignore */ }
    }
    dataConn = conn;

    conn.on('open', () => {
      if (role === 'guest') {
        send({ type: '__sys_join' });
      }
    });

    conn.on('data', (data) => {
      handleIncomingEnvelope(data);
    });

    conn.on('close', () => {
      if (dataConn === conn) dataConn = null;
      if (!connected) return;
      // Verify via BroadcastChannel ping before declaring disconnect in case tabs are same-browser
      const checkStart = Date.now();
      send({ type: '__sys_ping' });
      clearTimeout(rtcCloseCheckTimer);
      rtcCloseCheckTimer = setTimeout(() => {
        if (lastBcPongAt < checkStart && connected) {
          triggerDisconnected('好友連線已中斷');
        }
      }, 1400);
    });

    conn.on('error', () => {
      // Handled via close / join timeout
    });
  }

  function cleanupTransportOnly() {
    clearTimers();
    connected = false;
    role = null;
    roomCode = '';
    if (dataConn) {
      try { dataConn.close(); } catch { /* ignore */ }
      dataConn = null;
    }
    if (peer) {
      try { peer.destroy(); } catch { /* ignore */ }
      peer = null;
    }
    if (bc) {
      try { bc.close(); } catch { /* ignore */ }
      bc = null;
    }
    seenMsgKeys.clear();
  }

  function handleBeforeUnload() {
    if (roomCode && connected) {
      send({ type: '__sys_leave' });
    }
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', handleBeforeUnload);
    window.addEventListener('beforeunload', handleBeforeUnload);
  }

  function openBroadcastChannel(code) {
    if (typeof BroadcastChannel !== 'function') return;
    bc = new BroadcastChannel(ROOM_PREFIX + code);
    bc.onmessage = (event) => {
      handleIncomingEnvelope(event.data);
    };
  }

  function generateRoomCode() {
    return String(Math.floor(1000 + Math.random() * 9000));
  }

  async function hostRoom(code) {
    const cleanCode = String(code || '').replace(/\D/g, '').slice(0, 4);
    if (cleanCode.length !== 4) {
      onError('房號必須是 4 位數字！');
      return;
    }

    cleanupTransportOnly();
    destroyed = false;
    hasConnectedOnce = false;
    role = 'host';
    roomCode = cleanCode;
    peerToken = `host-${Math.random().toString(36).slice(2, 9)}`;
    outSeq = 0;

    onStatus(`正在建立房間 ${cleanCode}…`, 'connecting');
    openBroadcastChannel(cleanCode);

    const PeerCtor = await ensurePeerJsLoaded();
    if (destroyed || role !== 'host' || roomCode !== cleanCode) return;

    if (!PeerCtor) {
      onStatus(`房間 ${cleanCode} 已就緒（同瀏覽器可即時加入），等待好友中…`, 'waiting');
      return;
    }

    try {
      peer = new PeerCtor(ROOM_PREFIX + cleanCode, {
        debug: 0,
        config: {
          iceServers: [
            { urls: 'stun:stun.l.google.com:19302' },
            { urls: 'stun:stun1.l.google.com:19302' },
          ],
        },
      });

      peer.on('open', () => {
        if (role !== 'host' || roomCode !== cleanCode) return;
        if (!connected) {
          onStatus(`房間 ${cleanCode} 已建立！等待好友輸入代碼加入…`, 'waiting');
        }
      });

      peer.on('connection', (conn) => {
        attachDataConn(conn);
      });

      peer.on('error', (err) => {
        if (role !== 'host' || roomCode !== cleanCode) return;
        if (err && err.type === 'unavailable-id') {
          onStatus(`房號 ${cleanCode} 正被使用中，請重新產生房號或換一組代碼`, 'error');
          onError(`房號 ${cleanCode} 已被占用，請按「重新產生」換一組 4 位數代碼。`);
          cleanupTransportOnly();
        } else if (!connected) {
          onStatus(`房間 ${cleanCode} 本地通道已就緒（遠端信令受限，同裝置視窗可加入）`, 'waiting');
        }
      });
    } catch {
      onStatus(`房間 ${cleanCode} 已就緒（同裝置視窗可加入），等待好友中…`, 'waiting');
    }
  }

  async function joinRoom(code) {
    const cleanCode = String(code || '').replace(/\D/g, '').slice(0, 4);
    if (cleanCode.length !== 4) {
      onError('請輸入完整的 4 位數字房間代碼！');
      return;
    }

    cleanupTransportOnly();
    destroyed = false;
    hasConnectedOnce = false;
    role = 'guest';
    roomCode = cleanCode;
    peerToken = `guest-${Math.random().toString(36).slice(2, 9)}`;
    outSeq = 0;

    onStatus(`正在連線至房間 ${cleanCode}…`, 'connecting');
    openBroadcastChannel(cleanCode);

    // Send join immediately over BroadcastChannel and retry every 600ms until connected
    send({ type: '__sys_join' });
    bcRetryTimer = setInterval(() => {
      if (!connected && role === 'guest') {
        send({ type: '__sys_join' });
      }
    }, 600);

    joinTimer = setTimeout(() => {
      if (!connected && role === 'guest') {
        const failedCode = roomCode;
        cleanupTransportOnly();
        onStatus(`連線逾時：找不到房間 ${failedCode}`, 'error');
        onError(`找不到房間 ${failedCode} 或對方尚未建立房間，請確認 4 位數字代碼！`);
      }
    }, 12000);

    const PeerCtor = await ensurePeerJsLoaded();
    if (destroyed || connected || role !== 'guest' || roomCode !== cleanCode) return;
    if (!PeerCtor) return;

    try {
      peer = new PeerCtor({
        debug: 0,
        config: {
          iceServers: [
            { urls: 'stun:stun.l.google.com:19302' },
            { urls: 'stun:stun1.l.google.com:19302' },
          ],
        },
      });

      peer.on('open', () => {
        if (destroyed || connected || role !== 'guest' || roomCode !== cleanCode) return;
        const conn = peer.connect(ROOM_PREFIX + cleanCode, { reliable: true });
        attachDataConn(conn);
      });

      peer.on('error', () => {
        // Wait for BroadcastChannel or joinTimer timeout
      });
    } catch {
      // Fallback remains BroadcastChannel
    }
  }

  function disconnect(silent = false) {
    destroyed = true;
    if (!silent && roomCode && connected) {
      send({ type: '__sys_leave' });
    }
    cleanupTransportOnly();
    onStatus('尚未連線', 'idle');
  }

  return {
    generateRoomCode,
    hostRoom,
    joinRoom,
    send,
    disconnect,
    isConnected: () => connected,
    getRole: () => role,
    getRoomCode: () => roomCode,
  };
}
