import { useLayoutEffect, useRef, useState } from 'react';
import { Minus, Plus, RotateCcw } from 'lucide-react';
import { artDimensions } from '../shared/game.js';

export function ReferenceViewer({ art }) {
  const { width: WIDTH, height: HEIGHT } = artDimensions(art);
  const viewport = useRef(null);
  const [bounds, setBounds] = useState({ width: 0, height: 0 });
  const [zoom, setZoom] = useState(100);
  useLayoutEffect(() => {
    const element = viewport.current;
    const resize = () => setBounds({ width: element.clientWidth, height: element.clientHeight });
    const observer = new ResizeObserver(resize);
    observer.observe(element); resize();
    return () => observer.disconnect();
  }, []);
  const scale = Math.max(0, Math.min((bounds.width - 48) / WIDTH, (bounds.height - 48) / HEIGHT)) * zoom / 100;
  const width = WIDTH * scale, height = HEIGHT * scale;
  return <>
    <p className="reference-caption">{art.artist} · {art.year} <span>放大后可滚动查看细节</span></p>
    <div className="artwork-viewport" ref={viewport} tabIndex={0} role="region" aria-label="名画细节，可滚动查看">
      <div className="artwork-zoom-stage" style={{ width: Math.max(bounds.width, width + 48), height: Math.max(bounds.height, height + 48) }}>
        <img src={art.image} alt={`${art.artist}《${art.title}》的像素参考图`} draggable="false" style={{ width, height }} />
      </div>
    </div>
    <div className="reference-zoom-controls">
      <button className="icon-button" aria-label="缩小名画" disabled={zoom <= 100} onClick={() => setZoom(value => value - 25)}><Minus size={18} /></button>
      <label className="zoom-slider"><span className="sr-only">名画缩放</span><input type="range" min="100" max="400" step="25" value={zoom} onChange={event => setZoom(Number(event.target.value))} /></label>
      <button className="icon-button" aria-label="放大名画" disabled={zoom >= 400} onClick={() => setZoom(value => value + 25)}><Plus size={18} /></button>
      <output aria-live="polite">{zoom}%</output>
      <button className="reset-zoom" onClick={() => setZoom(100)}><RotateCcw size={14} />适应画面</button>
    </div>
  </>;
}
