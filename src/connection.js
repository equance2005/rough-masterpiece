export function normalizeServerUrl(value) {
  const address = new URL(String(value).trim());
  if (!['http:', 'https:'].includes(address.protocol) || address.username || address.password || address.pathname !== '/' || address.search || address.hash) throw new Error('请输入完整的网站地址，例如 https://paint.example.com，不要附加房间码。');
  return address.origin;
}

export function configuredServer() {
  const requested = new URLSearchParams(location.search).get('server');
  try { return normalizeServerUrl(requested || localStorage.getItem('rough-server-url') || location.origin); }
  catch { return location.origin; }
}

export const serverAsset = (path, server) => new URL(path, `${server}/`).href;
export const localAddress = address => ['localhost', '127.0.0.1', '[::1]'].includes(new URL(address).hostname);
