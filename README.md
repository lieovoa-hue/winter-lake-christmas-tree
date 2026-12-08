# 湖畔圣诞树 · Winter Lake Christmas Tree

一个可交互的 3D 圣诞场景：结冰湖面、连续雪山、飘雪、湖心巨型圣诞树、树下礼物盒与可点击挂饰，以及第二场景「星屑成树」。

> 这是匿名化后的公开版本：页面中的姓名与告白文案已替换为通用文字，仓库内不包含任何令牌、账号或部署凭据。

## 预览

![湖景](screenshots/01-lake.png)
![星屑成树](screenshots/02-star-tree.png)
![粒子文字](screenshots/03-star-text.png)
![礼物盒](screenshots/04-gifts.png)

## 功能

- 夜景、程序化雪山、冰湖、极光、月亮、星空与落雪
- 来自 Blender 工程的高精度圣诞树（桌面约 60 万面，移动约 8 万面，Draco 压缩）
- 可点击挂饰、礼物盒与树顶星，右侧展示祝福文字
- 挂礼物：树下 9 个礼物盒 + 树梢 8 张贺卡；放入盒子有近景与 3 秒金光；已填盒子可点开查看留言
- 星屑成树：雪粒子汇聚成树、金色树顶星、粒子树干、铃铛 / 礼物 / 星形粒子装饰、冰湖倒影
- 缩放驱动形态：树 → 雪 → 粒子文字，最佳观赏点自动停顿
- 拖动环视、滚轮 / 双指缩放、触控与键盘操作
- 背景音乐接口：默认关闭、默认音量 15%，可调音量并记忆

## 本地运行

```bash
npm install
npm run dev
```

打开终端提示的本地地址。

## 构建

```bash
npm run build          # 输出 dist/
npm run build:single   # 输出 dist-single/index.html（离线单文件）
```

## 部署到 Cloudflare（可选）

项目已包含 Pages Functions 与 D1 迁移脚本，部署步骤见 [docs/cloudflare-handoff.md](docs/cloudflare-handoff.md)。

## 背景音乐

出于版权考虑，仓库**不内置**商业歌曲。把你有权使用的音频放到 `src/assets/`，然后在 `src/main.js` 顶部设置：

```js
const musicUrl = './assets/your-track.mp3';
```

页面默认不播放，点击右上角音符按钮后才开始播放。

## 目录结构

```
src/           Three.js 场景、交互与样式
public/        树模型（GLB）与 Draco 解码器
functions/     Cloudflare Pages Functions（礼物接口）
migrations/    D1 建表 SQL
docs/          Cloudflare 部署交接文档
screenshots/   运行效果截图
```

## 说明

- 圣诞树模型来自 Blender 工程导出的 GLB；替换模型时保持 `public/models/` 下的文件名即可。
- 页面中的姓名、告白文案与截图均已匿名化。
- 第三方库：Three.js、Vite、Puppeteer（仅开发验证用）。
