# 潦草赝作 · Rough Masterpiece

最多三人远程联机的像素临摹游戏。中间放名画，每位玩家在自己的画布上同时临摹，全员实时看到彼此的每个像素改动，服务器统一计时和判分。

## Windows 双击即玩

免安装版：`release/v1.0.1/RoughMasterpiece-1.0.1-x64.exe`。双击即可玩单人练习，无需 Node.js、Python 或额外安装浏览器。完整说明见 `desktop/README.md`。

异地联机：在首页「云端连接」中填写已部署的公网服务地址，好友访问同一网站或收到的邀请链接即可加入。部署方法见 `deploy/README.md`，云端发布包为 `release/rough-masterpiece-cloud.zip`。本机内置服务不会自动变成公网服务器；提供云服务器或部署平台项目后才能发布真实公网地址。

## 源码目录

仓库包含完整源码、原始图片、游戏资源、测试和部署配置：

```text
src/       React 游戏界面与画布交互
server/    HTTP、WebSocket 房间服务与图片处理
shared/    前后端共用的游戏规则与判分逻辑
public/    静态资源与像素参考图
pictures/  导入用原始图片及元数据
desktop/   Electron 桌面客户端、图标与说明
scripts/   开发、资源转换与端到端验证脚本
tests/     游戏、联机服务与上传功能测试
deploy/    公网部署说明与反向代理配置
```

依赖目录、构建产物和本地工具缓存不纳入 Git。克隆后运行 `npm ci` 安装依赖；运行 `npm run build` 生成网页构建，运行 `npm run package:win` 生成 Windows 免安装版。本文中的 `release/` 文件由构建产生。

## 本地运行

需要 Node.js 22 或更新版本。

```sh
npm install
npm run dev
```

访问 `http://localhost:5173`。前端开发服务器会把 `/ws` 和 `/api` 请求代理到 3001 端口。请在项目目录运行命令。

## 玩法

首页是准备大厅：顶部直接开始／准备，选择图案或上传自定义图片，设置时长，查看入房人数及准备状态。画板和画笔仅在开始对局后显示。

1. 点击「邀请好友」创建联机画室，复制邀请链接，或把六位画室码发给朋友。也可以从同一弹窗的「加入画室」输入房间码。
2. 房主选择名画，并自由填写 30–180 的整数秒时长；其他玩家点击「准备好了」。房主统一开始，至少两人、最多三人。
3. 只有画笔和刷子两种绘画工具，配合 24 色调色盘。画笔和刷子均支持 1–24 像素粗细，各自记住上次的大小；支持网格和逐笔撤回。点击中间的名画可居中放大查看，支持 100%–400% 缩放和滚动查看细节。
4. 开始后进入独立对局界面：金色画框居中，两侧画布等大，顶部统一倒计时。三人局可在右侧切换查看两位画友。
5. 时间结束或全员交卷后先锁定画作，覆盖半透明参考蒙版，红线用约 5.2 秒从上往下扫描。相似度随真实分段计算结果更新，扫描结束后展示最终排名。提前交卷的画手可以继续围观，相同分数并列。
6. 房主开启下一轮后，所有人重新准备。作品可以保存为放大后的 PNG。

点击「上传自己的图片」可选择 JPG、PNG 或 WebP（最大 10 MB、2500 万像素），先预览原图和像素效果，再选择应用。服务端按内置名画相同的 Lanczos 缩放及最近 RGB 调色盘量化方式转换，所有画友看到同一张参考图，并使用同一组 24 色画笔。原始上传图片不保存，持久化时只保存像素参考。

「开始单人练习」会直接开启独立画室。键盘：`P` 画笔，`B` 刷子，`G` 网格，`[` / `]` 调整当前笔触粗细，`Ctrl/Cmd + Z` 撤回。

断线时暂停本机绘画，自动尝试重连；服务器保留席位 30 秒，重连后恢复画布和原倒计时。显式离开会立即删除作品，房主离开时自动移交给剩余玩家。

## 远程联机部署

已实现真实 WebSocket 房间服务。当前本地地址仅用于本机或可互通的局域网；异地朋友需要访问同一个公开部署地址。开发服务器地址不能直接当成公网邀请链接。

生产运行：

```sh
npm ci
npm run build
npm start
```

`npm start` 在一个端口同时提供静态页面和 `/ws`，默认端口为 3001，可使用环境变量 `PORT` 修改。HTTPS 页面会自动连接 WSS。

也可使用内附 Dockerfile：

```sh
docker build -t rough-masterpiece .
docker run -p 3001:3001 rough-masterpiece
```

将应用放在支持长期运行 Node.js 和 WebSocket 的服务器上，反向代理需转发 WebSocket Upgrade，并为站点启用 HTTPS。无需数据库或第三方服务密钥。

房间数据保存在单个服务器进程的内存中；重启会清空房间。当前为可玩的原型，部署使用单实例，暂未实现账号、历史战绩、跨实例共享或竞技防作弊。

## 判分

画布和参考图尺寸完全相同：横幅为 128 × 96 像素，竖幅为 96 × 128 像素，均包含 12,288 个像素。名画预先裁切并量化到可用调色盘，前端展示的 PNG 与服务端 `public/art/targets.json` 来自同一次转换，所以每个参考色都可选中。

评分同时检查颜色、位置和轮廓结构，避免把「铺满相近颜色」当作高质量临摹。服务端使用相同的参考图，并在以下尺度比较：

- 颜色与位置：原始像素占 50%，4 × 4 区域占 30%，8 × 8 区域占 20%。色差相似度为 `exp(-RGB距离² / (2 × 32²))`，参考色按出现次数的平方根倒数加权，防止大片背景掩盖星星、人物等较小细节。
- 轮廓结构：在 2 × 2、4 × 4、8 × 8 区域上比较相邻区域的 RGB 变化方向和强度，权重分别为 20%、35%、45%。缺失轮廓和多余乱线都会降低结构匹配；单色画布的结构匹配为 0。
- 最终分数：`100 × 颜色位置匹配 × (0.4 + 0.6 × 结构匹配)`，保留一位小数。空白不贡献颜色或轮廓分，完整精确临摹为 100 分，全空白为 0 分。小范围的位置偏差可通过区域比较获得部分分数。

回归样例：《星月夜》纯蓝色 `#315885` 铺满为 10.5 分，保持全部颜色但随机打乱像素约为 13.3 分，4 × 4 色块概括原图约为 53.4 分，整体平移 1 像素约为 70.1 分。这些是游戏内的临摹评分规则。判分以服务器收到且在截止时间之前的像素为准。

扫描分数由服务器对从上到下已扫描的真实像素区域重新评分生成，共 21 个检查点；尚未扫描的区域按空白处理。客户端按同一服务器时间播放红线，最终检查点与排名分数一致，断线恢复后继续原扫描进度。

服务器校验颜色、像素范围、房间成员、房主权限、当前轮次和截止时间；客户端提交的分数不被使用。

## 验证

```sh
npm test
npm run build
```

自动测试包含精确临摹、空白、单色铺满、像素打乱、粗略结构与位移容差判分、连续笔触、刷子边缘、并列、三人像素广播、第四人拒绝加入、30–180 秒范围及任意整数时长、横竖幅笔触、真实扫描分数、统一计时、提前交卷、超时结算、重连和房主移交。

浏览器端到端测试（构建后会启动临时独立服务，无需占用开发服务器）：

```sh
npx playwright install chromium
npm run build
npm run test:browser
```

也可将环境变量 `PLAYWRIGHT_CHANNEL` 设为 `chrome`，使用已安装的 Chrome。`TEST_URL` 可指定生产测试地址。测试会启动独立浏览器会话模拟三人联机，检查七幅名画、对称画布、倒计时上限、逐像素同步、第四人拦截、绘画和撤回、扫描与重连、自动到时封笔、交卷、排名、竖幅 PNG 导出、再来一轮与手机布局；截图保存于 `test-results/`。

## 名画资源

内置《星月夜》《呐喊》《海难》《蒙娜丽莎》《戴珍珠耳环的少女》《神奈川冲浪里》《向日葵》共七幅像素参考。原始绘画属于公版作品，图像样本来自下列开源项目的示例资源；本项目保留原图以便核查与重新转换，不宣称拥有原画或示例照片的权利。

- Starry Night：`opencv/opencv`，`samples/data/starry_night.jpg`。
- The Scream：`jcjohnson/neural-style`，`examples/inputs/the_scream.jpg`。
- The Shipwreck：`jcjohnson/neural-style`，`examples/inputs/shipwreck.jpg`。
- Mona Lisa：`TMElyralab/MuseV`，`data/images/Mona_Lisa.jpg`。
- Girl with a Pearl Earring：`brycedrennan/imaginAIry`，`docs/assets/girl_with_a_pearl_earring.jpg`。
- The Great Wave：`lengstrom/fast-style-transfer`，`examples/style/wave.jpg`。
- Sunflowers：`jiupinjia/stylized-neural-painting`，`test_images/sunflowers.jpg`。

新增资源的下载来源记录在 `public/art/sources.json`。

原图存于 `public/art/*-original.jpg`。运行 `python scripts/prepare-art.py`（需要 Pillow）可重新生成像素图和判分目标。运行游戏本身不需要 Python，资源也不依赖外部图片服务器。

技术栈：React、Vite、Canvas 2D、Node.js、Express、ws、Sharp、Electron、Lucide 图标。

## 构建和验证 EXE

```sh
npm run package:win
npm run test:desktop
npm run test:portable
```

构建会生成免安装单文件 EXE 及 `release/v1.0.1/win-unpacked/`。桌面测试会启动真实打包程序，验证内置服务器、原生图片处理、跨源服务连接、上传图片、自定义时长与连接地址持久化。单文件启动器通过 `npm run test:portable` 单独验证，桌面测试使用打包后的主程序。

Docker Compose 配置可用 `docker compose config` 验证。实际镜像构建需要已启动的 Docker Engine。服务器连接及部署参数见 `deploy/README.md`。
