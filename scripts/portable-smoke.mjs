import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:net';
import { chromium } from 'playwright';
import sharp from 'sharp';

const userData = await mkdtemp(join(tmpdir(), 'rough-portable-test-'));
const probe = createServer();
await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
const { port } = probe.address(); await new Promise(resolve => probe.close(resolve));
const { version } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
const launcher = spawn(resolve(`release/v${version}/RoughMasterpiece-${version}-x64.exe`), ['--smoke-test', `--remote-debugging-port=${port}`, '--remote-debugging-address=127.0.0.1'], { windowsHide: true, env: { ...process.env, ROUGH_TEST_DATA: userData }, stdio: 'ignore' });
let runtime, browser;
try {
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) {
    try { runtime = JSON.parse(await readFile(join(userData, 'test-runtime.json'), 'utf8')); break; }
    catch { await new Promise(resolve => setTimeout(resolve, 200)); }
  }
  assert.ok(runtime, 'The portable launcher must extract and start the bundled game');
  browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
  const page = browser.contexts()[0].pages().find(page => page.url().startsWith(runtime.origin));
  assert.ok(page);
  await page.locator('.lobby-footer').getByText('画室已连接，灵感随时上线').waitFor();
  await page.getByRole('spinbutton', { name: '每轮绘画时长' }).fill('95');
  await page.getByRole('button', { name: /上传自己的图片/ }).click();
  const buffer = await sharp({ create: { width: 80, height: 40, channels: 3, background: '#4577a0' } }).png().toBuffer();
  await page.getByLabel('上传自定义参考图片').setInputFiles({ name: 'portable-test.png', mimeType: 'image/png', buffer });
  await page.getByAltText('转换后的像素参考图').waitFor();
  await page.getByRole('button', { name: /用这张图开画/ }).click();
  await page.getByRole('button', { name: /开始单人练习/ }).click();
  await page.locator('.arena-own .editable').waitFor();
  assert.deepEqual(await page.locator('.my-board canvas').evaluate(canvas => [canvas.width, canvas.height]), [128, 96]);
  assert.ok(Number(await page.getByRole('timer').getAttribute('data-remaining-ms')) <= 95000);
  await page.screenshot({ path: 'test-results/portable-exe-game.png', animations: 'disabled' });
  console.log('PASS: actual single-file portable EXE extracts and launches, serves the bundled game, converts an uploaded image with bundled sharp, and starts a 95-second round without external Node.js.');
} finally {
  if (browser) await browser.close();
  if (runtime?.pid) spawnSync('taskkill.exe', ['/PID', String(runtime.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
  if (launcher.exitCode === null) launcher.kill();
  await rm(userData, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
