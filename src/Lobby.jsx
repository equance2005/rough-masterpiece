import { useEffect, useRef } from 'react';
import { ArrowRight, BookOpen, Check, ChevronRight, Copy, Crown, Globe2, ImagePlus, LogOut, Maximize2, Play, Plus, Timer, UserRound, Users } from 'lucide-react';
import { ARTWORKS, MAX_DURATION, MIN_DURATION, validDuration } from '../shared/game.js';
import { localAddress } from './connection';
import './lobby.css';

export function Lobby({ room, mine, playerId, art, customArt, name, status, serverUrl, duration, setDuration, onStart, onArt, onUpload, onReference, onGallery, onInvite, onJoin, onCopyInvite, onConnection, onHelp, onProfile, onLeave }) {
  const artGrid = useRef(null);
  useEffect(() => {
    const grid = artGrid.current, selected = grid?.querySelector('[aria-pressed="true"]');
    if (selected && (selected.offsetTop < grid.scrollTop || selected.offsetTop + selected.offsetHeight > grid.scrollTop + grid.clientHeight)) grid.scrollTop = Math.max(0, selected.offsetTop + selected.offsetHeight - grid.clientHeight + 4);
  }, [art.id]);
  const isHost = room?.hostId === playerId;
  const canChoose = !room || isHost;
  const players = room?.players || [{ id: 'self', name, connected: status === 'connected', ready: false }];
  const count = players.length;
  const waiting = room?.players.filter(player => player.id !== room.hostId && (!player.ready || !player.connected)) || [];
  const missingPlayer = room?.mode === 'multi' && count < 2;
  const blocked = status !== 'connected' || !validDuration(duration) || (isHost && (missingPlayer || waiting.length > 0 || players.some(player => !player.connected)));
  const startLabel = !room ? '开始单人练习' : isHost ? '开始游戏' : mine?.ready ? '已准备 · 取消' : '准备好了';
  const hint = status !== 'connected' ? '正在连接画室，马上就好。' : !room ? '现在开始单人练习，或邀请朋友一起画。' : !isHost ? mine?.ready ? '你已准备好，等待房主开始这一轮。' : '看看本轮图案，准备好就点右边的按钮。' : missingPlayer ? '再邀请 1 位朋友，就能开始联机创作。' : waiting.length ? `等待 ${waiting.map(player => player.name).join('、')} 准备。` : '所有画手已就位，可以开始了。';
  const choices = customArt ? [...ARTWORKS, customArt] : ARTWORKS;
  const readyCount = room ? players.filter(player => player.connected && (player.id === room.hostId || player.ready)).length : 1;

  return <div className="lobby-screen">
    <header className="lobby-header">
      <a className="lobby-brand" href="/"><img src="/favicon.svg" alt=""/><span>潦草赝作<small>ROUGH MASTERPIECE</small></span></a>
      <div className="lobby-header-actions">
        <button className="lobby-cloud" onClick={onConnection} aria-label="云端连接"><Globe2 size={16}/><span>{localAddress(serverUrl) ? '云端连接' : '已连接云端'}</span><i className={`status-dot ${status !== 'connected' ? 'offline' : ''}`}/></button>
        <button className="lobby-help" onClick={onHelp} aria-label="玩法说明"><BookOpen size={16}/><span>怎么玩</span></button>
        <button className="lobby-profile" onClick={onProfile} aria-label="修改画手昵称"><UserRound size={18}/><span>{mine?.name || name}</span></button>
      </div>
    </header>

    <main className="lobby-main">
      <section className="lobby-intro"><div><span className="lobby-eyebrow">A LITTLE TALENT. A LOT OF FUN.</span><h1>{room ? '朋友到齐，灵感开席。' : '选一幅，准备开画。'}</h1><p>把世界名画，画成你们的独家赝作。</p></div><span className="lobby-intro-mark" aria-hidden="true">✳</span></section>

      <section className="lobby-launch" aria-label="开始与准备">
        <div className="lobby-launch-info"><div className="lobby-room-line"><span className="lobby-room-tag">{room ? room.mode === 'practice' ? '单人练习室' : `画室 ${room.code}` : '准备大厅'}</span><span className="lobby-player-count"><Users size={14}/><b>{count}</b> / 3 位画手</span>{room?.mode === 'multi' && <button onClick={onCopyInvite} className="lobby-copy" aria-label="复制邀请链接"><Copy size={13}/></button>}</div><strong>{!room ? '你的下一幅杰作，从这里开始。' : isHost ? '你是房主，准备好就开画。' : '本轮图案已选好，等你准备。'}</strong><p role="status">{hint}</p>{!room && <button className="lobby-join-link" onClick={onJoin}>已有房间码？加入画室 <ChevronRight size={12}/></button>}</div>
        <div className="lobby-duration"><label htmlFor="lobby-duration"><Timer size={15}/>绘画时长</label><div><input id="lobby-duration" type="number" aria-label="每轮绘画时长" min={MIN_DURATION} max={MAX_DURATION} step="1" value={duration} disabled={!canChoose} onChange={event => setDuration(event.target.value === '' ? '' : Number(event.target.value))} onBlur={event => { if (!validDuration(Number(event.target.value))) setDuration(room?.duration || 60); }}/><span>秒</span></div><small>{canChoose ? '30–180 秒，自由设置' : '由房主设置'}</small></div>
        <div className="lobby-launch-actions"><button className={`lobby-start ${mine?.ready && !isHost ? 'is-ready' : ''}`} onClick={onStart} disabled={blocked}>{mine?.ready && !isHost ? <Check size={20}/> : <Play size={19}/>}<span>{startLabel}</span><ArrowRight size={19}/></button><button className="lobby-invite" onClick={onInvite}><Users size={16}/>邀请好友</button></div>
      </section>

      <div className="lobby-workspace">
        <section className="lobby-art-panel" aria-label="图案选择">
          <div className="lobby-panel-heading"><div><span className="lobby-step">01</span><h2>挑选本轮图案</h2><small>{canChoose ? `${choices.length} 幅图案可选` : '本轮图案由房主选择'}</small></div><div className="lobby-art-actions"><button className="lobby-upload-primary" onClick={onUpload} disabled={!canChoose}><ImagePlus size={14}/>自定义图片</button><button className="lobby-gallery-link" onClick={onGallery}>全部图案 <ChevronRight size={13}/></button></div></div>
          <div className="lobby-art-grid" ref={artGrid}>{choices.map(choice => <button key={choice.id} className={`lobby-art-card ${art.id === choice.id ? 'is-selected' : ''}`} aria-label={`选择《${choice.title}》`} aria-pressed={art.id === choice.id} disabled={!canChoose} onClick={() => onArt(choice.id)} title={choice.title}><span className="lobby-art-thumb"><img src={choice.image} alt={choice.title} draggable="false"/>{art.id === choice.id && <span className="lobby-selected-mark"><Check size={12}/></span>}</span><strong>{choice.title}</strong><small>{choice.custom ? '你的自定义图案' : choice.artist}</small></button>)}{!customArt && <button className="lobby-art-upload" onClick={onUpload} disabled={!canChoose}><span><ImagePlus size={27} strokeWidth={1.3}/><Plus size={12}/></span><strong>自定义图案</strong><small>上传图片，变成像素画</small></button>}</div>
          <div className="lobby-selection"><div><span className="lobby-selection-label">已选图案</span><strong>{art.title}</strong><small>{art.custom ? '自定义像素参考' : art.artist}</small></div><div><button className="lobby-preview" onClick={onReference} aria-label="放大查看名画"><Maximize2 size={14}/><span>预览</span></button><button className="lobby-upload-link" onClick={onUpload} disabled={!canChoose}><ImagePlus size={14}/>{customArt ? '更换自定义图片' : '上传自己的图片'}</button></div></div>
        </section>

        <section className="lobby-members-panel" aria-label="画室成员">
          <div className="lobby-panel-heading"><div><span className="lobby-step">02</span><h2>画室成员</h2></div><span className="lobby-member-total"><b>{count}</b> / 3</span></div>
          <div className="lobby-member-list">{[0, 1, 2].map(index => { const player = players[index]; const self = !room ? index === 0 : player?.id === playerId; const host = !!room && player?.id === room.hostId; return player ? <div className={`lobby-member ${self ? 'is-self' : ''}`} key={player.id}><span className={`lobby-avatar avatar-tone-${index}`}><UserRound size={20}/></span><div><strong>{player.name}{self && <small>你</small>}{host && <Crown size={12}/>}</strong><span>{host ? '房主' : !room ? '准备创作' : '画室成员'}</span></div><span className={`lobby-member-status ${player.connected && (host || player.ready || !room) ? 'is-ready' : ''}`}><i/>{!player.connected ? '暂时离线' : host || !room ? '已就位' : player.ready ? '已准备' : '未准备'}</span></div> : <button className="lobby-empty-member" key={index} onClick={onInvite}><span><Plus size={18}/></span><div><strong>给画友留个位置</strong><small>邀请朋友加入画室</small></div><ChevronRight size={14}/></button>; })}</div>
          <div className="lobby-member-summary"><span><i className={`status-dot ${status !== 'connected' ? 'offline' : ''}`}/>{room ? `${readyCount} / ${count} 位画手已就绪` : '你已就位，随时可以开始'}</span><small>每人独立画布，实时围观</small></div>
          {room && <button className="lobby-leave" onClick={onLeave}><LogOut size={13}/>离开画室</button>}
          <div className="lobby-room-tip"><span>✧</span><p>选好同一幅名画，<br/>各自画出不一样的灵魂。</p></div>
        </section>
      </div>
      <footer className="lobby-footer"><span><i className={`status-dot ${status !== 'connected' ? 'offline' : ''}`}/>{status === 'connected' ? '画室已连接，灵感随时上线' : '正在连接画室…'}</span><span>不必成为大师，先画得开心。</span></footer>
    </main>
  </div>;
}
