# 圣诞树网页 · Cloudflare 上线交接（方案 A）

> 目标：把当前静态网页部署到 Cloudflare，并让所有访客看到同一批礼物 / 贺卡。
> 本文只描述方案与步骤；真正创建资源、部署、绑定域名由另一个对话执行。

## 1. 当前工程现状

```
christmas-lake/
  index.html                  # Vite 入口（标题：湖畔圣诞树）
  src/
    main.js                   # 全部 3D / 交互 / 礼物逻辑
    styles.css
    assets/
      christmas-tree-mobile-raw.glb
  public/
    models/                   # 桌面 5.7 MB / 移动 0.9 MB 树模型
    draco/                    # Draco 解码器
  dist/                       # `npm run build` 产物 → Cloudflare Pages 发布目录
  scripts/                    # 验证 / 截图脚本
  shots-*/                    # 验证截图
```

- 礼物当前存 `localStorage`，键名 `frozen-lake-wishes-v2`。
- 礼物数据结构：
  ```json
  {
    "text": "最多 72 字",
    "name": "署名，最多 12 字",
    "color": 16105082,
    "y": 10.8,
    "angle": -0.52,
    "slot": 0,
    "createdAt": "2026-12-08T..."
  }
  ```
  `slot` 为 `0..8` 时表示在树下第 N 个礼物盒里；为 `null` 时表示树上的红色贺卡。
- 容量：树下 9 个礼物盒 + 树梢 8 张贺卡，共 17 份。

## 2. 推荐架构（A 的最简落地形态）

用 **Cloudflare Pages + Pages Functions + D1**，不要再单独起一个 Worker：

```
浏览器
  │  GET  /api/gifts
  │  POST /api/gifts
  ▼
Cloudflare Pages（静态 dist/）
  └─ Pages Functions（functions/api/*）   ← 与页面同域，无 CORS
        └─ D1 数据库（binding: DB）
```

- 同域 `/api/*`，不需要处理 CORS。
- 前端仍然是纯静态；离线单文件保持本地模式，不连网。
- 免费额度：Workers/Pages Functions 每天 10 万次请求，D1 5 GB 存储 + 500 万行读/天，个人站点足够。

> 如果坚持独立 Worker：也可以，但需要额外配置 CORS 与 `API_BASE`，不如 Pages Functions 省事。

## 3. 需要新增的目录 / 文件

```
christmas-lake/
  functions/
    api/
      gifts.js              # GET 列表 / POST 新增
      gifts/[id].js         # DELETE（管理员，可选）
  migrations/
    0001_gifts.sql          # D1 建表
  wrangler.toml             # Pages 项目 + D1 绑定
  docs/cloudflare-handoff.md
```

`src/` 只改礼物读写相关的几个函数（见第 6 节），3D 场景与星屑模式无需改动。

## 4. D1 表结构（migrations/0001_gifts.sql）

```sql
CREATE TABLE IF NOT EXISTS gifts (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  text        TEXT    NOT NULL,
  name        TEXT    NOT NULL DEFAULT '',
  place       TEXT    NOT NULL CHECK (place IN ('box', 'tree')),
  slot        INTEGER,
  color       INTEGER,
  y           REAL,
  angle       REAL,
  status      TEXT    NOT NULL DEFAULT 'visible',  -- visible | hidden
  created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  client_hash TEXT
);

CREATE INDEX IF NOT EXISTS idx_gifts_created
  ON gifts (created_at DESC);

-- 一个礼物盒只能有一份可见礼物
CREATE UNIQUE INDEX IF NOT EXISTS idx_gifts_slot
  ON gifts (slot)
  WHERE slot IS NOT NULL AND status = 'visible';
```

容量约束（由接口层保证，二选一）：

- 写入前 `SELECT COUNT(*) FROM gifts WHERE place = 'tree' AND status='visible'`，满 8 条返回 409。
- 盒子用上面的唯一索引兜底：并发写入同一 slot 时第二条会失败，接口转成 409 并提示换盒子。

## 5. API 约定

### GET `/api/gifts`

返回全部可见礼物（按时间正序）与容量状态：

```json
{
  "gifts": [
    { "id": 12, "text": "…", "name": "…", "place": "box", "slot": 0,
      "color": 16105082, "y": 10.8, "angle": -0.52,
      "created_at": "2026-12-08 10:00:00" }
  ],
  "boxesUsed": 3,
  "treeUsed": 1
}
```

### POST `/api/gifts`

请求：

```json
{ "text": "愿你…", "name": "小王", "place": "box", "slot": 2 }
```

- `place = "box"` 时必须带 `slot`（0–8），服务端校验该 slot 未被占用。
- `place = "tree"` 时 `slot` 必须为 `null`，服务端校验树梢未满 8 张。
- 返回 `201` + 创建后的礼物；容量满 / slot 被占返回 `409`；参数不合法返回 `400`。
- 服务端校验：`text` 1–72 字（去控制字符）、`name` 0–12 字、`color`/`y`/`angle` 由前端传但做范围兜底。

### DELETE `/api/gifts/:id`（可选，管理用）

- 请求头 `Authorization: Bearer <ADMIN_TOKEN>`。
- `ADMIN_TOKEN` 放在 Pages 的环境变量 / secret 里，绝不能出现在前端。
- 也可以只做 `status='hidden'` 软删除，保留审计。

### 防刷（建议）

- 按 IP 哈希做限流：同一 IP 30 秒 1 条、每天 20 条（可用 D1 计数或 Cloudflare KV）。
- `client_hash` 存 `sha256(ip + 每日盐)`，不存明文 IP。
- 公开站点建议加 Cloudflare Turnstile（免费），前端在提交前拿 token。
- 敏感词过滤：至少做一层关键词黑名单；更稳妥的是 `status='pending'` 先审后显。

## 6. 前端需要改的位置（src/main.js）

当前行号供参考（改动后可能偏移）：

| 位置 | 现状 | 改动 |
|---|---|---|
| `loadWishes()`（约 2833 行） | 读 `localStorage` | 改为 `fetch('/api/gifts')`，返回同样的数组结构；失败时回退本地缓存 |
| `saveWishes()`（约 2854 行） | 写 `localStorage` | 改为 POST `/api/gifts`；本地只做缓存备份 |
| `hangWishButton` 提交（约 3364 行） | 本地 push 后直接渲染 | POST → 用服务端返回的 `slot` / `id` 渲染；409 时提示“盒子被抢先占用，换一个” |
| `wishList = loadWishes()`（约 3493 行） | 同步读取 | 改成 `await` 后再渲染；或先渲染本地缓存，再拉云端刷新 |
| `placeGiftInSlot()`（约 2048 行） | 本地放盒 | 保持不变，slot 由服务端决定 |
| `focusSlot()`（约 2937 行） | 已实现近景 + 金光 | 保持不变 |

其它要求：

- 每 60 秒或 `visibilitychange` 时重新 GET 一次，让新礼物出现。
- 单文件版（`import.meta.env.MODE === 'single'`）继续只用 `localStorage`，不请求接口。
- 前端的本地缓存键继续用 `frozen-lake-wishes-v2`，云端数据作为权威来源。

## 7. 上线流程（另一个对话按此执行）

1. **准备**
   - `npm install`（项目已含 wrangler 也可用 `npx wrangler`）。
   - `npx wrangler login`（需要你在浏览器里点授权）。
2. **创建 D1**
   ```bash
   npx wrangler d1 create christmas-gifts
   ```
   把返回的 `database_id` 填入 `wrangler.toml`。
3. **建表**
   ```bash
   npx wrangler d1 execute christmas-gifts --remote --file=./migrations/0001_gifts.sql
   ```
4. **写 Pages Functions**
   - `functions/api/gifts.js`（GET / POST，含校验、限流、容量判断）。
   - `functions/api/gifts/[id].js`（可选，管理员删除）。
5. **构建并部署 Pages**
   ```bash
   npm run build
   npx wrangler pages deploy dist --project-name=christmas-lake
   ```
   或在 Cloudflare 控制台连接 Git：构建命令 `npm run build`，输出目录 `dist`。
6. **绑定 D1**
   - 控制台 → Pages 项目 → Settings → Functions → D1 database bindings：
     `DB` → `christmas-gifts`。
   - 或在 `wrangler.toml` 中声明 `[[d1_databases]]`。
7. **验证**
   - 打开站点 → 挂一个礼物 → 换个浏览器/无痕窗口打开，确认能看到同一份。
   - GET 返回的 `boxesUsed/treeUsed` 与页面一致。
   - 9 个盒子满后再提交 box → 应返回 409，页面自动改挂树上。
8. **可选**
   - 绑定自定义域名（Pages → Custom domains）。
   - 加 Turnstile、敏感词、管理员删除入口。

## 8. 需要你提供 / 决定的事项

给另一个对话之前，先确认这些：

- [ ] Cloudflare 账号（`wrangler login` 需要你本人授权）。
- [ ] 是否使用自定义域名；没有的话用 `*.pages.dev`。
- [ ] 树梢容量是否保持 8 张（当前 9 盒 + 8 卡 = 17）。
- [ ] 礼物文字是否需要“先审后显”（`status='pending'`）。
- [ ] 管理删除用的 `ADMIN_TOKEN`（自己生成一串随机值，只放服务端）。
- [ ] 限流阈值（默认 30 秒 1 条 / 每天 20 条）。
- [ ] 是否加 Turnstile 人机验证。
- [ ] 背景音乐公开播放的版权确认（当前是 Ariana Grande 的原曲）。
- [ ] 旧礼物数据：当前已清空（v2 空库），云端从零开始，无需迁移。

## 9. 不要做的事

- 不要把 `ADMIN_TOKEN`、Cloudflare API Token 写进前端或提交到 Git。
- 不要在前端直接连 D1（浏览器无法直连，必须经过 Functions/Worker）。
- 不要在公开接口上开放无鉴权的 DELETE。
- 不要把 25 MB 的原始 FLAC 放进 `public/`（当前已转成 3.9 MB MP3）。
- 未经你明确授权，不要执行任何部署/上传命令。

## 10. 验收清单

- [ ] 两个不同浏览器能看到同一个礼物列表。
- [ ] 9 个盒子互不重复，第 10 份自动挂树。
- [ ] 刷新后礼物仍在，且来自 D1。
- [ ] 关闭音乐后刷新仍是关闭状态。
- [ ] 单文件离线版仍只用 localStorage，不报错。
- [ ] 控制台无报错，移动端布局正常。
