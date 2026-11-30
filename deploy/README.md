# 云端部署与异地联机

部署后，好友直接用浏览器打开网站即可加入，Windows EXE 则在「云端连接」中填写同一地址。公网服务统一管理房间、倒计时、上传参考图和判分，不要求玩家处于同一局域网。

## 已有云服务器：Docker + 自动 HTTPS

需要一台有公网 IP 的 Linux 服务器、Docker Compose 和一个指向该服务器的域名。开放 80/443 端口即可，游戏端口 3001 由容器内部转发。

1. 把本目录所属的完整项目上传到服务器并进入项目根目录。
2. 将 `.env.example` 复制为 `.env`，把 `DOMAIN` 改成自己的域名，例如 `paint.your-domain.com`。
3. 执行 `docker compose up -d --build`。
4. 浏览器访问 `https://你的域名`。Caddy 自动获取证书并转发 WebSocket。
5. EXE 首页点击「云端连接」，填写同一 HTTPS 地址并点击「测试并连接」。之后的邀请链接直接指向云端，好友无需安装 EXE。

自定义像素参考保存在 `artwork-data` 数据卷，容器重建后仍可使用。房间和本轮绘画在内存中，服务器重启后需要重建房间。部署及更新前应等当前玩家结束对局。

## 托管平台：Render Blueprint / Docker 服务

项目根目录的 `render.yaml` 可导入 Render Blueprint。也可在支持长期 Node.js 进程和 WebSocket 的平台创建 Docker 服务，构建上下文使用项目根目录，健康检查路径为 `/api/health`。

平台需向同一进程转发 HTTP 和 WebSocket，请使用单个实例。程序监听平台注入的 `PORT`，未提供时使用 3001。

需要跨重启保存自定义参考图时，请挂载持久化磁盘并将 `DATA_DIR` 指向该目录。没有持久化磁盘时，默认只在当前服务器进程中保存上传参考。免费或休眠实例可能中断房间；需稳定长期在线时按平台配置常驻实例。

## 环境变量

| 变量 | 作用 |
| --- | --- |
| `PORT` | HTTP 和 WebSocket 共用端口，默认 3001 |
| `DATA_DIR` | 自定义像素参考的持久化目录，可选 |
| `PUBLIC_URL` | 可选的额外网页跨域来源；桌面客户端的本机来源已允许 |
| `DOMAIN` | Docker Compose + Caddy 使用的公网域名 |

## 验收

访问 `/api/health` 应返回 `ok: true` 和 `service: rough-masterpiece`。用两个不同网络的设备打开同一网站，创建/加入画室，上传自定义图片，核对参考图、计时、画布同步和最终分数。HTTP 健康检查正常但无法联机时，应检查反向代理是否转发 WebSocket Upgrade。

云端地址必须由已部署的服务器或平台分配。EXE 自带的 `127.0.0.1` 服务仅用于本机练习，不能作为异地邀请地址。
