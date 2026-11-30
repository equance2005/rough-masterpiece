import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { _electron } from 'playwright';
import sharp from 'sharp';
import { createGameServer } from '../server/index.js';

const userData = await mkdtemp(join(tmpdir(), 'rough-desktop-test-'));
const remote = createGameServer({ port: 0 });
const { port } = await remote.listen(), cloudUrl = `http://127.0.0.1:${port}`;
const { version } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
const executablePath = resolve(process.env.DESKTOP_EXE || `release/v${version}/win-unpacked/Rough Masterpiece.exe`);
let application;
const launch = async () => {
  application = await _electron.launch({ executablePath, args: ['--smoke-test'], env: { ...process.env, ROUGH_TEST_DATA: userData }, timeout: 40000 });
  const page = await application.firstWindow();
  await page.locator('.lobby-footer').getByText('画室已连接，灵感随时上线').waitFor();
  return page;
};
try {
  let page = await launch();
  assert.equal(await application.evaluate(({ app }) => app.getVersion()), version);
  const localOrigin = new URL(page.url()).origin;
  assert.notEqual(localOrigin, cloudUrl);
  await page.getByRole('button', { name: '云端连接', exact: true }).click();
  await page.getByRole('textbox', { name: '云端画室地址' }).fill(cloudUrl);
  await page.getByRole('button', { name: '测试并连接' }).click();
  await page.getByText('画室服务地址已保存。', { exact: true }).waitFor();
  assert.equal(JSON.parse(await readFile(join(userData, 'connection.json'), 'utf8')).serverUrl, cloudUrl);
  await page.locator('.lobby-footer').getByText('画室已连接，灵感随时上线').waitFor();
  await page.getByRole('button', { name: /上传自己的图片/ }).click();
  const buffer = await sharp({ create: { width: 50, height: 90, channels: 3, background: '#e6c969' } }).png().toBuffer();
  await page.getByLabel('上传自定义参考图片').setInputFiles({ name: '桌面图片.png', mimeType: 'image/png', buffer });
  const preview = page.getByAltText('转换后的像素参考图');
  await preview.waitFor();
  assert.equal(new URL(await preview.getAttribute('src')).origin, cloudUrl);
  await page.screenshot({ path: 'test-results/desktop-exe-upload.png', animations: 'disabled' });
  await page.getByRole('button', { name: /用这张图开画/ }).click();
  await page.getByRole('spinbutton', { name: '每轮绘画时长' }).fill('86');
  await page.getByRole('button', { name: /开始单人练习/ }).click();
  await page.locator('.arena-own .editable').waitFor();
  assert.equal(remote.rooms.size, 1);
  const room = [...remote.rooms.values()][0];
  assert.equal(room.duration, 86); assert.ok(room.artId.startsWith('custom-'));
  assert.deepEqual(await page.locator('.my-board canvas').evaluate(canvas => [canvas.width, canvas.height]), [96, 128]);
  await page.screenshot({ path: 'test-results/desktop-exe-game.png', animations: 'disabled' });
  await application.close(); application = null;
  page = await launch();
  assert.equal(new URL(page.url()).searchParams.get('server'), cloudUrl);
  await application.close(); application = null;
  console.log('PASS: packaged Windows EXE launches, bundled server/sharp work, cross-origin cloud connection saves and survives restart, custom image converts on the selected server, 86-second custom-art round starts.');
} finally {
  if (application) await application.close();
  await remote.close();
  await rm(userData, { recursive: true, force: true });
}
