import { useEffect, useRef, useState } from 'react';
import { ArrowRight, ImagePlus, LoaderCircle, Upload } from 'lucide-react';
import { PALETTE } from '../shared/game.js';
import { serverAsset } from './connection';

export function UploadArt({ serverUrl, onSelect }) {
  const input = useRef(null), request = useRef(null);
  const [original, setOriginal] = useState(''), [artwork, setArtwork] = useState(null), [busy, setBusy] = useState(false), [error, setError] = useState('');
  useEffect(() => () => { request.current?.abort(); }, []);
  useEffect(() => () => { if (original) URL.revokeObjectURL(original); }, [original]);
  const upload = async file => {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return setError('请选择 JPG、PNG 或 WebP 图片。');
    if (file.size > 10 * 1024 * 1024) return setError('图片不能超过 10 MB。');
    request.current?.abort();
    const controller = new AbortController(); request.current = controller;
    setOriginal(URL.createObjectURL(file)); setArtwork(null); setError(''); setBusy(true);
    try {
      const response = await fetch(`${serverUrl}/api/artworks`, { method: 'POST', headers: { 'Content-Type': file.type, 'X-Artwork-Name': encodeURIComponent(file.name.replace(/\.[^.]+$/, '')) }, body: file, signal: controller.signal });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || '图片转换失败，请重试。');
      setArtwork({ ...result.artwork, image: serverAsset(result.artwork.image, serverUrl) });
    } catch (failure) { if (failure.name !== 'AbortError') setError(failure.message || '上传失败，请检查画室连接。'); }
    finally { if (request.current === controller) setBusy(false); }
  };
  return <div className="upload-art">
    <p className="modal-intro">把喜欢的图片，变成这一轮的专属名画。图片会转换成像素风，并使用下方相同的 24 色调色盘。</p>
    <input ref={input} className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" aria-label="上传自定义参考图片" onChange={event => upload(event.target.files[0])}/>
    <button className="upload-dropzone" onClick={() => input.current.click()} onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); upload(event.dataTransfer.files[0]); }}><ImagePlus size={28} strokeWidth={1.4}/><strong>{original ? '重新选择图片' : '点击选择，或把图片拖到这里'}</strong><span>JPG / PNG / WebP · 最大 10 MB</span></button>
    {original && <div className="upload-preview"><figure><img src={original} alt="上传的原图"/><figcaption>原图</figcaption></figure><span><ArrowRight size={18}/></span><figure>{artwork ? <img className="pixel-preview" src={artwork.image} alt="转换后的像素参考图"/> : <div className="converting"><LoaderCircle className="spin" size={23}/><span>正在转换像素…</span></div>}<figcaption>像素参考 · {artwork?.orientation === 'portrait' ? '96 × 128' : '128 × 96'}</figcaption></figure></div>}
    <div className="upload-palette" aria-label="参考图和画笔共用的24色调色盘">{PALETTE.map(color => <i key={color} style={{ background: color }} title={color}/>)}</div>
    {error && <p className="form-error" role="alert">{error}</p>}
    <button className="primary-button" disabled={!artwork || busy} onClick={() => onSelect(artwork)}><Upload size={16}/>用这张图开画<ArrowRight size={17}/></button>
    <p className="modal-footnote">所有画友使用同一张像素图；原图不用于判分。</p>
  </div>;
}
