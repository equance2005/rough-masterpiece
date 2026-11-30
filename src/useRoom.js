import { useCallback, useEffect, useRef, useState } from 'react';

const SESSION_KEY = 'rough-masterpiece-session';
export function useRoom(onError, serverUrl = location.origin) {
  const [room, setRoom] = useState(null);
  const [playerId, setPlayerId] = useState(null);
  const [status, setStatus] = useState('connecting');
  const [clockOffset, setClockOffset] = useState(0);
  const socket = useRef(null), identity = useRef(null), pendingPixels = useRef(new Map());
  const round = useRef(0), autoStart = useRef(false), errorRef = useRef(onError);
  errorRef.current = onError;
  const send = useCallback(message => {
    if (socket.current?.readyState !== WebSocket.OPEN) { errorRef.current('画室正在连接，请稍等一下。'); return false; }
    socket.current.send(JSON.stringify(message)); return true;
  }, []);
  const flush = useCallback(() => {
    if (!pendingPixels.current.size || socket.current?.readyState !== WebSocket.OPEN) return;
    send({ type: 'pixels', pixels: [...pendingPixels.current], round: round.current });
    pendingPixels.current.clear();
  }, [send]);
  useEffect(() => {
    let active = true, retryTimer;
    const connect = () => {
      if (!active) return;
      setStatus('connecting');
      const address = new URL('/ws', serverUrl); address.protocol = address.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(address);
      socket.current = ws;
      ws.onopen = () => {
        if (!active) return ws.close();
        setStatus('connected');
        let session;
        try { session = JSON.parse(sessionStorage.getItem(SESSION_KEY)); } catch { /* no saved session */ }
        const wantedRoom = new URLSearchParams(location.search).get('room');
        if (session && (!session.server || session.server === serverUrl) && (!wantedRoom || wantedRoom.toUpperCase() === session.code)) ws.send(JSON.stringify({ type: 'resume', ...session }));
      };
      ws.onmessage = event => {
        if (!active) return;
        const m = JSON.parse(event.data);
        if (m.room?.artwork?.custom) m.room.artwork.image = new URL(m.room.artwork.image, serverUrl).href;
        if (m.serverTime) setClockOffset(m.serverTime - Date.now());
        if (m.type === 'joined') {
          identity.current = m.playerId; setPlayerId(m.playerId);
          sessionStorage.setItem(SESSION_KEY, JSON.stringify({ code: m.room.code, token: m.token, server: serverUrl }));
          pendingPixels.current.clear(); round.current = m.room.round;
          setRoom(m.room);
          if (m.room.mode === 'multi') {
            const current = new URLSearchParams(location.search);
            const query = new URLSearchParams();
            const sharecode = current.get('sharecode');
            if (sharecode) query.set('sharecode', sharecode);
            query.set('room', m.room.code);
            history.replaceState(null, '', `${location.pathname}?${query.toString()}`);
          }
          if (autoStart.current) { autoStart.current = false; ws.send(JSON.stringify({ type: 'start' })); }
        }
        if (m.type === 'state') {
          if (m.room.round !== round.current || m.room.phase !== 'playing') pendingPixels.current.clear();
          round.current = m.room.round;
          setRoom(previous => {
            if (previous?.round === m.room.round && previous.phase === 'playing' && m.room.phase === 'playing') {
              const mine = previous.players.find(p => p.id === identity.current);
              if (mine) m.room.players = m.room.players.map(p => p.id === mine.id ? { ...p, canvas: mine.canvas } : p);
            }
            return m.room;
          });
        }
        if (m.type === 'pixels' && m.playerId !== identity.current && m.round === round.current) {
          setRoom(previous => previous && ({ ...previous, players: previous.players.map(p => {
            if (p.id !== m.playerId) return p;
            const canvas = p.canvas.slice(); m.pixels.forEach(([i, c]) => { canvas[i] = c; });
            return { ...p, canvas, revision: m.revision };
          }) }));
        }
        if (m.type === 'error') {
          autoStart.current = false;
          if (m.message.includes('重连') || m.message.includes('没有找到')) {
            sessionStorage.removeItem(SESSION_KEY); pendingPixels.current.clear();
            setRoom(null); setPlayerId(null); identity.current = null;
          }
          errorRef.current(m.message);
        }
        if (m.type === 'left') { setRoom(null); setPlayerId(null); identity.current = null; }
      };
      ws.onerror = () => ws.close();
      ws.onclose = event => {
        if (!active) return;
        pendingPixels.current.clear();
        setStatus('disconnected');
        if (event.code === 4001) { sessionStorage.removeItem(SESSION_KEY); errorRef.current('该画手已在另一个窗口连接。'); return; }
        retryTimer = setTimeout(connect, 2000);
      };
    };
    connect();
    const pixelTimer = setInterval(flush, 30);
    return () => { active = false; clearTimeout(retryTimer); clearInterval(pixelTimer); socket.current?.close(); };
  }, [flush, serverUrl]);
  const paint = useCallback(pixels => {
    pixels.forEach(([i, color]) => pendingPixels.current.set(i, color));
    setRoom(previous => previous && ({ ...previous, players: previous.players.map(p => {
      if (p.id !== identity.current) return p;
      const canvas = p.canvas.slice(); pixels.forEach(([i, color]) => { canvas[i] = color; });
      return { ...p, canvas };
    }) }));
  }, []);
  const create = (name, mode, artId, duration) => { autoStart.current = mode === 'practice'; return send({ type: 'create', name, mode, artId, duration }); };
  const finish = () => { flush(); send({ type: 'finish' }); };
  const leave = () => {
    flush(); send({ type: 'leave' }); sessionStorage.removeItem(SESSION_KEY);
    pendingPixels.current.clear();
    const current = new URLSearchParams(location.search);
    const sharecode = current.get('sharecode');
    history.replaceState(null, '', sharecode ? `${location.pathname}?sharecode=${encodeURIComponent(sharecode)}` : location.pathname);
    setRoom(null); setPlayerId(null); identity.current = null;
  };
  return { room, playerId, status, clockOffset, send, paint, flush, create, finish, leave };
}
