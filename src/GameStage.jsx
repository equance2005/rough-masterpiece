import { useState } from 'react';
import { ArrowLeft, Check, CircleHelp, Crown, Grid2X2, Maximize2, RotateCcw, ScanLine, Users, Volume2, VolumeX } from 'lucide-react';
import { artDimensions, BLANK, PALETTE, PIXELS, SCAN_DURATION } from '../shared/game.js';
import { PixelCanvas } from './PixelCanvas';
import { DrawingTools } from './DrawingTools';
import './game-stage.css';

function scanValue(result, progress) {
  if (!result) return null;
  if (progress >= 1 || !result.scan?.length) return result.score;
  return result.scan[Math.floor(progress * (result.scan.length - 1))].score;
}

function Accuracy({ score, scanning, done }) {
  return <div className="arena-accuracy">
    <div><span>{scanning ? '正在扫描' : done ? '最终相似度' : '相似度'} <small>ACCURACY</small></span><strong aria-live="polite">{score === null ? '— —' : `${score.toFixed(1)}%`}</strong></div>
    <div className="accuracy-track" role="progressbar" aria-label="相似度" aria-valuemin={0} aria-valuemax={100} aria-valuenow={score ?? 0}><span style={{ width: `${score ?? 0}%` }}/></div>
  </div>;
}

function ScanOverlay({ art, progress }) {
  const done = progress >= 1;
  return <div className={`scan-overlay ${done ? 'scan-complete' : ''}`} aria-label={done ? '扫描完成' : '正在扫描画作'} data-progress={progress}>
    <div className="scan-veil"/>
    <img className="scan-reference" src={art.image} alt="" style={{ clipPath: `inset(0 0 ${(1 - progress) * 100}% 0)` }}/>
    {!done && <><span className="scan-line" style={{ top: `${Math.min(99.5, progress * 100)}%` }}/><span className="scan-label"><ScanLine size={13}/>正在比对颜色与轮廓</span></>}
    {done && <span className="scan-done"><Check size={13}/>扫描完成</span>}
  </div>;
}

export function GameStage({ room, mine, others, art, now, clockOffset, canDraw, status, tool, setTool, color, setColor, size, setSize, grid, setGrid, expanded, setExpanded, historyCount, onUndo, onPaint, onStrokeStart, onStrokeEnd, onBack, onHelp, onReference, onSubmit, onResults, onRematch, muted, setMuted }) {
  const [opponentId, setOpponentId] = useState(null);
  const opponent = others.find(player => player.id === opponentId) || others[0];
  const dimensions = artDimensions(art);
  const remainingMs = Math.max(0, (room.endAt || 0) - now - clockOffset);
  const scanning = room.phase === 'results';
  const progress = scanning ? Math.max(0, Math.min(1, (now + clockOffset - room.scanStartedAt) / (room.scanDuration || SCAN_DURATION))) : 0;
  const scanDone = scanning && progress >= 1;
  const mineResult = room.results.find(result => result.id === mine?.id);
  const opponentResult = room.results.find(result => result.id === opponent?.id);
  const seconds = Math.ceil(remainingMs / 10);
  const timer = `${Math.floor(seconds / 6000)}:${String(Math.floor(seconds / 100) % 60).padStart(2, '0')}.${String(seconds % 100).padStart(2, '0')}`;
  const isHost = room.hostId === mine?.id;
  const coverage = Math.round((mine?.canvas.filter(pixel => pixel !== BLANK).length || 0) / PIXELS * 100);
  const tools = { tool, setTool, color, setColor, size, setSize, canDraw, historyCount, onUndo };

  return <section className={`arena-screen ${expanded ? 'arena-focused' : ''} ${scanning ? 'is-scanning' : ''}`} data-phase={room.phase} style={{ '--art-ratio': dimensions.width / dimensions.height }}>
    <header className="arena-header">
      <div className="arena-header-left"><button className="arena-back" onClick={onBack} aria-label="返回画室"><ArrowLeft size={20}/></button><a className="arena-brand" href="#" onClick={event => { event.preventDefault(); onBack(); }}>潦草赝作<span>ROUGH MASTERPIECE</span></a></div>
      <div className={`arena-clock ${!scanning && remainingMs <= 10000 ? 'clock-urgent' : ''}`}>
        <span className="clock-ornament" aria-hidden="true">❧</span>
        <div><span className="clock-caption">{scanning ? scanDone ? 'THE VERDICT IS IN' : 'EVERY PIXEL COUNTS' : `${room.duration} 秒 · 一场限时临摹`}</span><strong role="timer" aria-label="剩余时间" data-remaining-ms={scanning ? 0 : remainingMs}>{scanning ? scanDone ? '鉴定完成' : '鉴定中' : timer}</strong></div>
        <span className="clock-ornament" aria-hidden="true">❧</span>
      </div>
      <div className="arena-header-right"><span className="arena-room"><i className={`status-dot ${status !== 'connected' ? 'offline' : ''}`}/>{room.mode === 'practice' ? '单人练习' : room.code}</span><button className="icon-button" aria-label="玩法说明" onClick={onHelp}><CircleHelp size={18}/></button><button className="icon-button" aria-label={muted ? '开启提示音' : '关闭提示音'} onClick={() => setMuted(!muted)}>{muted ? <VolumeX size={17}/> : <Volume2 size={17}/>}</button></div>
    </header>

    <div className="arena-round-heading"><span>NO. {String(room.round).padStart(3, '0')} <i/> THE IMITATION ROOM</span><p>{scanning ? scanDone ? '每一笔，都有自己的答案。' : '画笔收好，让像素来揭晓。' : '看一眼大师，画一点自己的。'}</p><span>{scanning ? '封存画作 · 像素鉴定' : '同一幅名画 · 各自的灵感'}</span></div>
    {status !== 'connected' && <div className="arena-connection" role="status">连接恢复中，画笔暂时收好…</div>}

    <div className="arena-columns">
      <section className="arena-player arena-own" aria-label="我的创作区域">
        <div className="arena-player-heading"><span><i className="small-dot green"/>{mine?.name}<small>你</small>{isHost && room.mode === 'multi' && <Crown size={12}/>}</span><div><button className={`icon-button ${grid ? 'selected' : ''}`} aria-label="切换像素网格" aria-pressed={grid} onClick={() => setGrid(!grid)}><Grid2X2 size={16}/></button><button className="icon-button" aria-label="切换专注绘画" aria-pressed={expanded} onClick={() => setExpanded(!expanded)}><Maximize2 size={16}/></button></div></div>
        <Accuracy score={scanValue(mineResult, progress)} scanning={scanning && !scanDone} done={scanDone}/>
        <div className="arena-board my-board">
          <PixelCanvas {...dimensions} pixels={mine?.canvas} editable={canDraw} tool={tool} color={color} size={size} grid={grid} onPaint={onPaint} onStrokeStart={onStrokeStart} onStrokeEnd={onStrokeEnd} label="我的像素画布">
            {scanning && <ScanOverlay art={art} progress={progress}/>}
            {!scanning && (mine?.finished || remainingMs === 0) && <div className="arena-sealed"><Check size={24}/><b>{mine?.finished ? '作品已交卷' : '时间到，画作已封存'}</b><span>等大家落下最后一笔</span></div>}
          </PixelCanvas>
        </div>
        <div className="arena-canvas-caption"><span>{dimensions.width} × {dimensions.height} 像素</span><span>{scanning ? scanDone ? '比对完成' : `已扫描 ${Math.floor(progress * 100)}%` : `已落笔 ${coverage}%`}</span></div>
      </section>

      <section className="arena-masterpiece" aria-label="本轮临摹名画">
        <div className="masterpiece-eyebrow"><span/>THE ORIGINAL<span/></div>
        <button className="masterpiece-frame" onClick={onReference} aria-label={`放大查看《${art.title}》`}><span className="masterpiece-mat"><img src={art.image} alt={`${art.artist}《${art.title}》的像素参考图`} draggable="false"/>{grid && <span className="masterpiece-grid"/>}</span><span className="frame-zoom"><Maximize2 size={13}/>放大看细节</span></button>
        <div className="masterpiece-plaque"><span className="plaque-rule"/><h1>{art.title}</h1><p>{art.artist} <span>·</span> {art.year}</p><small>{art.english}</small></div>
      </section>

      <section className="arena-player arena-opponent" aria-label="同场画手创作区域">
        <div className="arena-player-heading"><span><i className="small-dot green"/>{opponent?.name || '虚位以待'}<small>{opponent ? '画友' : '空席'}</small></span>{others.length > 1 && <div className="opponent-tabs">{others.map((player, index) => <button key={player.id} className={player.id === opponent.id ? 'active' : ''} onClick={() => setOpponentId(player.id)} aria-label={`查看${player.name}的画作`} aria-pressed={player.id === opponent.id}>0{index + 2}</button>)}</div>}</div>
        <Accuracy score={scanValue(opponentResult, progress)} scanning={scanning && !scanDone && !!opponent} done={scanDone && !!opponent}/>
        <div className="arena-board opponent-board"><PixelCanvas {...dimensions} pixels={opponent?.canvas} label={opponent ? `${opponent.name}的实时画布` : '等待画友的画布'}>
          {scanning && opponent && <ScanOverlay art={art} progress={progress}/>}
          {!opponent && <div className="arena-empty"><Users size={29} strokeWidth={1}/><strong>给另一位大师留个位置</strong><p>{room.mode === 'practice' ? '下一场，叫上朋友一起画。' : '画友的每一笔都会出现在这里。'}</p><span>ANOTHER MASTERPIECE AWAITS</span></div>}
        </PixelCanvas></div>
        <div className="arena-canvas-caption"><span>{opponent ? !opponent.connected ? '重连中' : opponent.finished ? '已交卷' : scanning ? '创作完成' : '正在创作' : '每人独立画布'}</span><span>{opponent ? '● 实时同步' : '最多 3 位画手'}</span></div>
      </section>
    </div>

    <div className="arena-controls"><DrawingTools {...tools}/><div className="arena-center-note"><span>✳</span><p>{scanning ? <>颜色、位置、轮廓。<br/>每一个像素，都算数。</> : <>从一个像素开始。<br/>画出你眼中的名画。</>}</p></div><div className="opponent-palette"><div><span>TA 的灵感调色盘</span><small>24 COLORS</small></div><div>{PALETTE.map(value => <i key={value} style={{ background: value }}/>)}</div><p>不同的画法，一样的快乐。</p></div></div>
    <footer className="arena-footer"><span><i/> {scanning ? scanDone ? '鉴定完成，佳作诞生。' : '画作已锁定，正在逐段比对。' : 'P 画笔 · B 刷子 · [ / ] 调节粗细 · Ctrl Z 撤回'}</span><div>{scanning ? <><button className="arena-secondary" onClick={onResults} disabled={!scanDone}>查看评分</button><button className="arena-submit" onClick={onRematch} disabled={!scanDone || !isHost}><RotateCcw size={16}/>{isHost ? '再画一轮' : '等待房主开启下一轮'}</button></> : <button className="arena-submit" onClick={onSubmit} disabled={!canDraw}><Check size={17}/>{mine?.finished ? '已交卷，等待揭晓' : '画好了，交卷'}</button>}</div></footer>
  </section>;
}
