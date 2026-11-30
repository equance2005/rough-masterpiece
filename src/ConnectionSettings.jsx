import { useState } from 'react';
import { ArrowRight, Globe2, LoaderCircle } from 'lucide-react';
import { localAddress, normalizeServerUrl } from './connection';

export function ConnectionSettings({ serverUrl, onConnect }) {
  const [address, setAddress] = useState(localAddress(serverUrl) ? '' : serverUrl), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const connect = async event => {
    event.preventDefault(); setError(''); setBusy(true);
    try {
      const server = normalizeServerUrl(address);
      if (location.protocol === 'https:' && !server.startsWith('https:')) throw new Error('当前网页使用 HTTPS，请填写 HTTPS 云端地址。');
      const response = await fetch(`${server}/api/health`, { signal: AbortSignal.timeout(10000) });
      const data = await response.json();
      if (!response.ok || data.service !== 'rough-masterpiece') throw new Error('这个地址没有运行潦草赝作服务，请核对部署地址。');
      await onConnect(server);
    } catch (failure) { setError(failure.name === 'TimeoutError' ? '连接超时，请检查地址和云端服务。' : failure.message === 'Failed to fetch' ? '连接失败，请检查服务是否启动，以及跨域和 HTTPS 配置。' : failure.message); }
    finally { setBusy(false); }
  };
  return <form onSubmit={connect}><p className="modal-intro">和异地好友填写同一个云端画室地址，或把云端邀请链接发给朋友，浏览器也能直接加入。</p><label className="form-label">云端画室地址<input type="url" required value={address} onChange={event => setAddress(event.target.value)} placeholder="https://paint.example.com" autoComplete="url"/></label>{error && <p role="alert" className="form-error">{error}</p>}<button className="primary-button" disabled={busy}>{busy ? <LoaderCircle className="spin" size={16}/> : <Globe2 size={16}/>}测试并连接<ArrowRight size={17}/></button><button type="button" className="connection-local" onClick={() => onConnect(location.origin)}>返回当前画室服务</button><p className="modal-footnote">当前服务：{serverUrl}</p></form>;
}
