import { useLayoutEffect, useRef, useState } from 'react';
import { WIDTH, HEIGHT, BLANK, strokePixels } from '../shared/game.js';

export function PixelCanvas({ pixels, editable = false, tool = 'pencil', color = '#233d60', size = 1, grid = false, onPaint, onStrokeStart, onStrokeEnd, label, children, className = '', width: canvasWidth = WIDTH, height: canvasHeight = HEIGHT }) {
  const canvas = useRef(null), drawing = useRef(false), last = useRef(null);
  const [cursor, setCursor] = useState(null);
  useLayoutEffect(() => {
    const ctx = canvas.current.getContext('2d', { alpha: false });
    ctx.imageSmoothingEnabled = false;
    const data = ctx.createImageData(canvasWidth, canvasHeight);
    for (let i = 0; i < canvasWidth * canvasHeight; i++) {
      const hex = parseInt((pixels?.[i] || BLANK).slice(1), 16);
      data.data[i * 4] = (hex >> 16) & 255; data.data[i * 4 + 1] = (hex >> 8) & 255;
      data.data[i * 4 + 2] = hex & 255; data.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(data, 0, 0);
  }, [pixels, canvasWidth, canvasHeight]);
  const position = e => {
    const bounds = canvas.current.getBoundingClientRect();
    return { x: Math.max(0, Math.min(canvasWidth - 1, Math.floor((e.clientX - bounds.left) / bounds.width * canvasWidth))), y: Math.max(0, Math.min(canvasHeight - 1, Math.floor((e.clientY - bounds.top) / bounds.height * canvasHeight))) };
  };
  const apply = next => {
    onPaint?.(strokePixels(last.current || next, next, tool, size, { width: canvasWidth, height: canvasHeight }).map(i => [i, color]));
    last.current = next;
  };
  const stop = () => {
    if (drawing.current) onStrokeEnd?.();
    drawing.current = false; last.current = null;
  };
  return <div className={`pixel-canvas ${editable ? 'editable' : ''} ${grid ? 'show-grid' : ''} ${className}`} style={{ '--canvas-width': canvasWidth, '--canvas-height': canvasHeight, aspectRatio: `${canvasWidth} / ${canvasHeight}` }}
    onPointerDown={e => {
      if (!editable || e.button !== 0) return;
      e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId);
      drawing.current = true; onStrokeStart?.(); const point = position(e); setCursor(point); apply(point);
    }}
    onPointerMove={e => { if (!editable) return; const point = position(e); setCursor(point); if (drawing.current) apply(point); }}
    onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop} onPointerLeave={() => { if (!drawing.current) setCursor(null); }}>
    <canvas ref={canvas} width={canvasWidth} height={canvasHeight} aria-label={label || '像素画布'} role="img" />
    {grid && <span className="canvas-grid" />}
    {editable && cursor && <span className="pixel-cursor" style={{ left: `${(cursor.x + .5 + (size % 2 === 0 ? .5 : 0)) / canvasWidth * 100}%`, top: `${(cursor.y + .5 + (size % 2 === 0 ? .5 : 0)) / canvasHeight * 100}%`, width: `${size / canvasWidth * 100}%`, aspectRatio: 1, borderRadius: tool === 'brush' ? '50%' : 0 }} />}
    {children}
  </div>;
}
