import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowDownToLine, ArrowRight, ArrowUpRight, Check, Copy, Crown, Link, LogOut, Pencil, RotateCcw, Sparkles, Trophy, Users, X } from 'lucide-react';
import { ARTWORKS, PIXELS, PALETTE, MIN_BRUSH_SIZE, MAX_BRUSH_SIZE, artDimensions, DEFAULT_DURATION, validDuration, SCAN_DURATION } from '../shared/game.js';
import { PixelCanvas } from './PixelCanvas';
import { ReferenceViewer } from './ReferenceViewer';
import { Lobby } from './Lobby';
import { GameStage } from './GameStage';
import { useRoom } from './useRoom';
import { UploadArt } from './UploadArt';
import { ConnectionSettings } from './ConnectionSettings';
import { configuredServer, localAddress } from './connection';
import './style.css';

function buildInviteLink(code, serverUrl) {
  const current = new URLSearchParams(location.search);
  const query = new URLSearchParams();
  const sharecode = current.get('sharecode');
  if (sharecode) query.set('sharecode', sharecode);
  query.set('room', code);
  return `${serverUrl}/?${query.toString()}`;
}
function Modal({ title, eyebrow, children, onClose, className = '' }) {
  const box = useRef(null);
  useEffect(() => {
    const before = document.activeElement, previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden'; box.current?.focus();
    const handler = e => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Tab') {
        const items = box.current.querySelectorAll('button:not(:disabled), input, select, a[href]');
        if (!items.length) return;
        if (e.shiftKey && document.activeElement === items[0]) { e.preventDefault(); items[items.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === items[items.length - 1]) { e.preventDefault(); items[0].focus(); }
      }
    };
    window.addEventListener('keydown', handler);
    return () => { window.removeEventListener('keydown', handler); document.body.style.overflow = previousOverflow; before?.focus?.(); };
  }, [onClose]);
  return <div className="modal-backdrop" onMouseDown={e => e.target === e.currentTarget && onClose()}><section className={`modal ${className}`} role="dialog" aria-modal="true" aria-label={title} ref={box} tabIndex={-1}><button className="icon-button modal-close" onClick={onClose} aria-label="关闭"><X size={20} /></button><span className="eyebrow">{eyebrow}</span><h2>{title}</h2>{children}</section></div>;
}
function App() {
  const [toast, setToast] = useState('');
  const notify = useCallback(message => setToast(message), []);
  const [serverUrl, setServerUrl] = useState(configuredServer);
  const [customArt, setCustomArt] = useState(null);
  const game = useRoom(notify, serverUrl);
  const { room, playerId, status, clockOffset } = game;
  const [artId, setArtId] = useState('pearl-earring'), [duration, setDuration] = useState(DEFAULT_DURATION);
  const [name, setName] = useState(() => localStorage.getItem('rough-name') || '灵魂画手');
  const [modal, setModal] = useState(() => new URLSearchParams(location.search).has('room') ? 'join' : null);
  const [joinCode, setJoinCode] = useState(() => new URLSearchParams(location.search).get('room') || '');
  const [tool, setTool] = useState('pencil'), [color, setColor] = useState(PALETTE[1]);
  const [pencilSize, setPencilSize] = useState(1), [brushSize, setBrushSize] = useState(9);
  const size = tool === 'brush' ? brushSize : pencilSize;
  const setSize = tool === 'brush' ? setBrushSize : setPencilSize;
  const [grid, setGrid] = useState(false), [muted, setMuted] = useState(true), [now, setNow] = useState(Date.now());
  const [historyCount, setHistoryCount] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const undo = useRef([]), strokeBefore = useRef(null), ownRef = useRef(null), previousPhase = useRef(null);
  const mine = room?.players.find(p => p.id === playerId);
  ownRef.current = mine?.canvas;
  const others = room?.players.filter(p => p.id !== playerId) || [];
  const art = room?.artwork || (customArt?.id === artId ? customArt : ARTWORKS.find(a => a.id === artId)) || ARTWORKS[0];
  const dimensions = artDimensions(art);
  const inRound = !!room && ['playing', 'results'].includes(room.phase);
  const isHost = room?.hostId === playerId;
  const playing = room?.phase === 'playing';
  const canDraw = playing && !mine?.finished && status === 'connected' && now + clockOffset < room.endAt;
  const sound = useCallback(() => {
    if (muted) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext; const ctx = new Ctx();
      const oscillator = ctx.createOscillator(), gain = ctx.createGain();
      oscillator.connect(gain); gain.connect(ctx.destination); oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(660, ctx.currentTime); oscillator.frequency.setValueAtTime(880, ctx.currentTime + .12);
      gain.gain.setValueAtTime(.07, ctx.currentTime); gain.gain.exponentialRampToValueAtTime(.001, ctx.currentTime + .4);
      oscillator.start(); oscillator.stop(ctx.currentTime + .4); oscillator.onended = () => ctx.close();
    } catch { /* Audio unavailable */ }
  }, [muted]);
  useEffect(() => { const tick = setInterval(() => setNow(Date.now()), 50); return () => clearInterval(tick); }, []);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 4000); return () => clearTimeout(t); }, [toast]);
  useEffect(() => {
    if (room) { if (room.artwork?.custom) setCustomArt(room.artwork); setArtId(room.artId); setDuration(room.duration); if (modal === 'join') setModal(null); if (modal === 'create') setModal('invite'); }
    if (room?.phase !== previousPhase.current) {
      if (room?.phase === 'lobby' && previousPhase.current === 'results') setModal(null);
      if (room?.phase === 'playing') { undo.current = []; setHistoryCount(0); setModal(null); sound(); }
      if (room?.phase === 'results') { setModal(null); sound(); }
      previousPhase.current = room?.phase;
    }
  }, [room, modal, sound]);
  useEffect(() => {
    if (room?.phase !== 'results') return;
    const revealAt = (room.scanStartedAt || Date.now() + clockOffset) + (room.scanDuration || SCAN_DURATION) + 350;
    const timer = setTimeout(() => setModal('results'), Math.max(0, revealAt - Date.now() - clockOffset));
    return () => clearTimeout(timer);
  }, [room?.phase, room?.round, room?.scanStartedAt, room?.scanDuration, clockOffset]);
  const startStroke = () => { strokeBefore.current = ownRef.current?.slice(); };
  const endStroke = () => {
    if (strokeBefore.current) { undo.current.push(strokeBefore.current); if (undo.current.length > 40) undo.current.shift(); setHistoryCount(undo.current.length); strokeBefore.current = null; }
    game.flush();
  };
  const undoStroke = useCallback(() => {
    if (!canDraw || !undo.current.length) return;
    const previous = undo.current.pop();
    game.paint(previous.map((c, i) => c !== ownRef.current[i] ? [i, c] : null).filter(Boolean));
    setHistoryCount(undo.current.length);
  }, [canDraw, game.paint]);
  useEffect(() => {
    const onKey = e => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName) || modal) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undoStroke(); return; }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key.toLowerCase() === 'p') setTool('pencil');
      if (e.key.toLowerCase() === 'b') setTool('brush');
      if (e.key.toLowerCase() === 'g') setGrid(v => !v);
      if (e.key === '[') setSize(v => Math.max(MIN_BRUSH_SIZE, v - 1));
      if (e.key === ']') setSize(v => Math.min(MAX_BRUSH_SIZE, v + 1));
    };
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey);
  }, [modal, undoStroke, setSize]);
  const begin = () => {
    if (status !== 'connected') return notify('正在连接画室服务器，请稍等。');
    if (!validDuration(room?.duration || duration)) return notify('绘画时长请输入 30–180 的整数秒。');
    if (!room) { localStorage.setItem('rough-name', name); game.create(name, 'practice', artId, duration); return; }
    if (room.phase === 'results') { if (isHost) game.send({ type: 'rematch' }); else notify('等房主开启下一轮。'); return; }
    if (playing) { if (!mine.finished) setModal('finish'); return; }
    game.send({ type: isHost ? 'start' : 'ready' });
  };
  const changeArt = id => { setArtId(id); if (room && isHost) game.send({ type: 'settings', artId: id }); };
  const copyInvite = async () => {
    try { await navigator.clipboard.writeText(buildInviteLink(room.code, serverUrl)); notify('邀请链接已复制，发给朋友就能一起画。'); }
    catch { setModal('invite'); }
  };
  const saveArt = () => {
    if (!mine) return;
    const canvas = document.createElement('canvas'); canvas.width = dimensions.width; canvas.height = dimensions.height;
    const ctx = canvas.getContext('2d');
    mine.canvas.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(i % dimensions.width, Math.floor(i / dimensions.width), 1, 1); });
    const big = document.createElement('canvas'); big.width = dimensions.width * 10; big.height = dimensions.height * 10;
    const out = big.getContext('2d'); out.imageSmoothingEnabled = false; out.drawImage(canvas, 0, 0, big.width, big.height);
    const link = document.createElement('a'); link.download = `潦草赝作-${art.title}-${mine.name}.png`; link.href = big.toDataURL(); link.click();
  };
  const closeModal = useCallback(() => setModal(null), []);
  return <div className="app-shell">
    {inRound && <GameStage room={room} mine={mine} others={others} art={art} now={now} clockOffset={clockOffset} canDraw={canDraw} status={status} tool={tool} setTool={setTool} color={color} setColor={setColor} size={size} setSize={setSize} grid={grid} setGrid={setGrid} expanded={expanded} setExpanded={setExpanded} historyCount={historyCount} onUndo={undoStroke} onPaint={game.paint} onStrokeStart={startStroke} onStrokeEnd={endStroke} onBack={() => setModal('leave')} onHelp={() => setModal('help')} onReference={() => setModal('reference')} onSubmit={begin} onResults={() => setModal('results')} onRematch={begin} muted={muted} setMuted={setMuted}/>}
    {!inRound && <Lobby room={room} mine={mine} playerId={playerId} art={art} customArt={customArt} name={name} status={status} serverUrl={serverUrl} duration={duration} setDuration={value => { setDuration(value); if (room && isHost && validDuration(value)) game.send({ type: 'settings', duration: value }); }} onStart={begin} onArt={changeArt} onUpload={() => setModal('upload')} onReference={() => setModal('reference')} onGallery={() => setModal('gallery')} onInvite={() => room?.mode === 'multi' ? setModal('invite') : room ? notify('先离开单人练习，就可以创建联机画室。') : setModal('create')} onJoin={() => setModal('join')} onCopyInvite={copyInvite} onConnection={() => room ? notify('先离开当前画室，再切换云端服务。') : setModal('connection')} onHelp={() => setModal('help')} onProfile={() => setModal('profile')} onLeave={() => setModal('leave')}/>}
    {toast && <div className="toast" role="status"><Sparkles size={16}/>{toast}<button onClick={() => setToast('')} aria-label="关闭提示"><X size={14}/></button></div>}
    {(modal === 'create' || modal === 'join') && !room && <Modal title={modal === 'create' ? '朋友到齐，灵感开席。' : '加入这间小画室。'} eyebrow="A ROOM FOR THREE" onClose={closeModal}><p className="modal-intro">给彼此留一个位置，一起画出不太一样的名作。</p><div className="modal-tabs"><button className={modal === 'create' ? 'active' : ''} onClick={() => setModal('create')}>创建画室</button><button className={modal === 'join' ? 'active' : ''} onClick={() => setModal('join')}>加入画室</button></div><form onSubmit={e => { e.preventDefault(); localStorage.setItem('rough-name', name); if (modal === 'create') game.create(name, 'multi', artId, duration); else game.send({ type: 'join', code: joinCode.trim(), name }); }}><label className="form-label">画手怎么称呼？<input required maxLength={12} value={name} onChange={e => setName(e.target.value)} placeholder="你的大艺术家名字"/></label>{modal === 'join' && <label className="form-label">六位画室码<input className="code-input" required pattern="[A-Fa-f0-9]{6}" maxLength={6} value={joinCode} onChange={e => setJoinCode(e.target.value.toUpperCase())} placeholder="如 A3B7C9"/></label>}<button className="primary-button" disabled={status !== 'connected'}>{modal === 'create' ? '创建三人画室' : '推门，加入创作'}<ArrowRight size={17}/></button></form><div className="modal-footnote"><Users size={14}/>最多 3 人 · 每人独立画布 · 全程实时围观</div></Modal>}
    {modal === 'invite' && room && <Modal title="好朋友，要画在一起。" eyebrow="SAVE A SEAT FOR A FRIEND" onClose={closeModal}><p className="modal-intro">{localAddress(serverUrl) ? '当前是本机画室。异地联机请先连接云端服务，再邀请朋友。' : '把云端链接发给朋友，或让 TA 在同一个云端画室输入房间码。'}</p><div className="invite-code">{room.code}<button className="icon-button" aria-label="复制画室码" onClick={async () => { try { await navigator.clipboard.writeText(room.code); notify('画室码已复制'); } catch { notify(`画室码：${room.code}`); } }}><Copy size={19}/></button></div><label className="form-label">邀请链接<input readOnly value={buildInviteLink(room.code, serverUrl)} onFocus={e => e.target.select()}/></label><button className="primary-button" onClick={copyInvite}><Link size={16}/>复制邀请链接<ArrowUpRight size={17}/></button><div className="modal-footnote"><Users size={14}/>{room.players.length} / 3 位画手已就位</div></Modal>}
    {modal === 'upload' && <Modal title="把喜欢的图片，画成名作。" eyebrow="YOUR OWN PIXEL MASTERPIECE" className="upload-modal" onClose={closeModal}><UploadArt serverUrl={serverUrl} onSelect={artwork => { setCustomArt(artwork); changeArt(artwork.id); setModal(null); notify('自定义像素参考已选用，画友会看到相同的图片。'); }}/></Modal>}
    {modal === 'connection' && <Modal title="和远方的朋友，画在一起。" eyebrow="CONNECT YOUR CLOUD STUDIO" onClose={closeModal}><ConnectionSettings serverUrl={serverUrl} onConnect={async address => { localStorage.setItem('rough-server-url', address); await window.roughDesktop?.saveServerUrl(address); sessionStorage.removeItem('rough-masterpiece-session'); setServerUrl(address); setCustomArt(null); setArtId('pearl-earring'); setModal(null); notify('画室服务地址已保存。'); }}/></Modal>}
    {modal === 'reference' && <Modal title={art.title} eyebrow="A CLOSER LOOK" className="reference-modal" onClose={closeModal}><ReferenceViewer art={art}/></Modal>}
    {modal === 'help' && <Modal title="画得开心，就很有艺术。" eyebrow="HOW TO MAKE A MASTERPIECE" onClose={closeModal}><div className="help-steps"><div><span>01</span><section><h3>选一幅，叫上朋友</h3><p>创建画室，把链接或六位画室码发给朋友。最多三人，准备好后房主统一开始；也可以直接单人练习。</p></section></div><div><span>02</span><section><h3>两支笔，万种可能</h3><p>画笔和刷子都能调节 1–24 像素粗细，也可按 [ / ] 微调。选好颜色，对照中间的名画开画；点击名画可放大看细节。每个人都能看到其他人的每一笔。</p></section></div><div><span>03</span><section><h3>时间到，像素揭晓</h3><p>每轮可自由设置 30–180 秒。倒计时结束或全员交卷后，画作锁定并覆盖比对蒙版，红线逐段扫描，显示实时匹配分数，最后揭晓排名。服务器综合颜色、位置和轮廓结构评分。画出星星、人物等细节更有帮助，单色铺满不会拿高分；未涂色不加分，相同分数并列。</p></section></div></div><div className="keyboard-legend"><span><kbd>P</kbd>画笔</span><span><kbd>B</kbd>刷子</span><span><kbd>G</kbd>网格</span><span><kbd>Ctrl Z</kbd>撤回</span></div><button className="primary-button" onClick={closeModal}>懂了，开画！<Pencil size={17}/></button></Modal>}
    {modal === 'gallery' && <Modal title="向大师，借一点灵感。" eyebrow="THE PIXEL COLLECTION" onClose={closeModal}><p className="modal-intro">把熟悉的世界名画，拆成 {PIXELS.toLocaleString()} 个小小的色块。</p><div className="gallery-list">{ARTWORKS.map(a => <button key={a.id} disabled={!!room && (!isHost || room.phase !== 'lobby')} onClick={() => { changeArt(a.id); setModal(null); }}><img src={a.image} alt={a.title}/><div><small>{a.english}</small><h3>{a.title}</h3><p>{a.artist} · {a.year}</p></div><ArrowUpRight size={20}/></button>)}</div>{room && (!isHost || room.phase !== 'lobby') && <p className="modal-footnote">下一轮开始前，由房主选择本轮名画。</p>}</Modal>}
    {modal === 'profile' && <Modal title="每位大师，都有个名字。" eyebrow="HELLO, ARTIST" onClose={closeModal}><form onSubmit={e => { e.preventDefault(); localStorage.setItem('rough-name', name.trim() || '灵魂画手'); setModal(null); notify(room ? '昵称已保存，下次进入画室时使用。' : '新的艺术家名字，记住了。'); }}><label className="form-label">你的画手昵称<input required maxLength={12} value={name} onChange={e => setName(e.target.value)}/></label><button className="primary-button">就叫这个<Check size={17}/></button></form>{room && <p className="modal-footnote">本轮昵称保持不变，新名字下次入室生效。</p>}</Modal>}
    {modal === 'finish' && <Modal title="这幅杰作，可以了？" eyebrow="READY TO SIGN YOUR WORK?" onClose={closeModal}><p className="modal-intro">交卷后这轮不能继续修改。其他画手仍可画到倒计时结束，全员交卷时提前揭晓。</p><div className="modal-button-row"><button className="secondary-button" onClick={closeModal}>再添两笔</button><button className="primary-button" onClick={() => { game.finish(); setModal(null); }}>交卷，静候佳作<Check size={17}/></button></div></Modal>}
    {modal === 'leave' && <Modal title="暂时收起画笔？" eyebrow="SEE YOU NEXT MASTERPIECE" onClose={closeModal}><p className="modal-intro">离开后，本轮作品会从画室移除。房主离开时，画室会交给下一位画手。</p><div className="modal-button-row"><button className="secondary-button" onClick={closeModal}>继续画</button><button className="primary-button" onClick={() => { game.leave(); setModal(null); }}>离开画室<LogOut size={16}/></button></div></Modal>}
    {modal === 'results' && room?.phase === 'results' && <Modal title={room.mode === 'practice' ? '你的独家赝作，诞生了。' : room.results.filter(p => p.rank === 1).length > 1 ? '同分！大师不分高下。' : `${room.results[0]?.name}，有亿点天赋。`} eyebrow="EVERY PIXEL COUNTS" className="results-modal" onClose={closeModal}><div className="result-badge"><Trophy size={31}/><span>{room.mode === 'practice' ? 'PRACTICE MAKES A MASTER' : 'THE MASTERPIECE AWARDS'}</span></div><div className="results-list">{room.results.map((r, i) => <div className={`result-row ${r.rank === 1 ? 'winner' : ''}`} key={r.id}><span className="result-rank">{r.rank === 1 ? <Crown size={20}/> : `0${r.rank}`}</span><PixelCanvas {...dimensions} pixels={room.players.find(p => p.id === r.id)?.canvas} label={`${r.name}的最终作品`}/><div className="result-name"><b>{r.name}{r.id === playerId && <small>你</small>}</b><span>{r.rank === 1 ? '本轮最佳临摹' : '独一无二的灵魂之作'}</span></div><strong className="result-score">{r.score.toFixed(1)}<small>%</small></strong></div>)}</div><p className="score-explainer">综合颜色、位置与轮廓结构评分 · 空白不加分 · 同分并列</p><div className="modal-button-row"><button className="secondary-button" onClick={saveArt}><ArrowDownToLine size={16}/>保存我的作品</button><button className="primary-button" disabled={!isHost} onClick={() => { game.send({ type: 'rematch' }); setModal(null); }}>{isHost ? '再画一轮' : '等待房主开启下一轮'}<RotateCcw size={16}/></button></div></Modal>}
  </div>;
}

createRoot(document.getElementById('root')).render(<React.StrictMode><App/></React.StrictMode>);
