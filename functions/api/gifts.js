/**
 * 圣诞树礼物接口
 *   GET  /api/gifts  -> 全部可见礼物 + 容量状态
 *   POST /api/gifts  -> 挂一份新礼物（自动分配 / 校验位置）
 *
 * 容量：树下 9 个盒子 + 树梢 8 张贺卡。
 * 限流（按 IP 哈希）：
 *   - 同一来源 20 秒内只能提交 1 条
 *   - 同一来源每天最多 8 条（个人平均 1-3 条，留 3 倍余量）
 *   - 全站每天最多 60 条（防刷；实际容量上限 17 条）
 */

const BOX_CAPACITY = 9;
const TREE_CAPACITY = 8;
const MAX_TEXT = 72;
const MAX_NAME = 12;
const MIN_INTERVAL_SECONDS = 20;
const DAILY_PER_CLIENT = 8;
const DAILY_GLOBAL = 60;

const WISH_COLORS = [0xffd27a, 0xffb8c4, 0xa8d8ff, 0xd2f5c5, 0xe6c6ff];

const JSON_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });
}

function cleanText(value, max) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .replace(/\u200b|\u200c|\u200d|\ufeff/g, '')
    .replace(/\r\n?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, max);
}

async function clientHash(request, salt) {
  const ip =
    request.headers.get('CF-Connecting-IP') ||
    (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() ||
    'unknown';
  const bytes = new TextEncoder().encode(`${salt}|${ip}`);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 32);
}

function wishShape(row, index) {
  const color = Number.isFinite(row.color)
    ? row.color
    : WISH_COLORS[index % WISH_COLORS.length];
  return {
    id: row.id,
    text: row.text,
    name: row.name || '',
    place: row.place,
    slot: Number.isInteger(row.slot) ? row.slot : null,
    color,
    y: Number.isFinite(row.y) ? row.y : 10.5 + ((index * 2.35) % 9.2),
    angle: Number.isFinite(row.angle)
      ? row.angle
      : -0.55 + ((index * 0.39) % 1.1),
    created_at: row.created_at,
  };
}

async function counts(db) {
  const row = await db
    .prepare(
      `SELECT
         SUM(CASE WHEN place = 'box' THEN 1 ELSE 0 END) AS boxes,
         SUM(CASE WHEN place = 'tree' THEN 1 ELSE 0 END) AS trees
       FROM gifts WHERE status = 'visible'`,
    )
    .first();
  return {
    boxesUsed: Number(row?.boxes) || 0,
    treeUsed: Number(row?.trees) || 0,
  };
}

export async function onRequestGet({ env }) {
  if (!env.DB) return json({ error: 'db_not_configured' }, 500);
  try {
    const { results } = await env.DB.prepare(
      `SELECT id, text, name, place, slot, color, y, angle, created_at
         FROM gifts
        WHERE status = 'visible'
        ORDER BY created_at ASC, id ASC
        LIMIT 32`,
    ).all();
    const gifts = (results || []).map(wishShape);
    const used = await counts(env.DB);
    return json({
      gifts,
      boxesUsed: used.boxesUsed,
      treeUsed: used.treeUsed,
      capacity: { boxes: BOX_CAPACITY, tree: TREE_CAPACITY },
    });
  } catch (error) {
    return json({ error: 'db_error', message: String(error) }, 500);
  }
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ error: 'db_not_configured' }, 500);

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'invalid_json' }, 400);
  }

  const text = cleanText(body?.text, MAX_TEXT);
  const name = cleanText(body?.name, MAX_NAME);
  if (!text) return json({ error: 'empty_text' }, 400);

  const place = body?.place === 'tree' ? 'tree' : 'box';
  let slot = null;

  if (place === 'box') {
    slot = Number(body?.slot);
    if (!Number.isInteger(slot) || slot < 0 || slot >= BOX_CAPACITY) {
      return json({ error: 'invalid_slot' }, 400);
    }
  }

  const salt = env.CLIENT_SALT || 'frozen-lake-v1';
  const hash = await clientHash(request, salt);

  try {
    // 全站每日上限
    const globalRow = await env.DB.prepare(
      `SELECT COUNT(*) AS c FROM gifts
        WHERE created_at >= datetime('now', '-1 day')`,
    ).first();
    if ((Number(globalRow?.c) || 0) >= DAILY_GLOBAL) {
      return json({ error: 'daily_global_limit' }, 429);
    }

    // 单来源每日上限
    const clientRow = await env.DB.prepare(
      `SELECT COUNT(*) AS c FROM gifts
        WHERE client_hash = ? AND created_at >= datetime('now', '-1 day')`,
    )
      .bind(hash)
      .first();
    if ((Number(clientRow?.c) || 0) >= DAILY_PER_CLIENT) {
      return json({ error: 'daily_limit' }, 429);
    }

    // 单来源最小间隔
    const gapRow = await env.DB.prepare(
      `SELECT (julianday('now') - julianday(MAX(created_at))) * 86400.0 AS secs
         FROM gifts WHERE client_hash = ?`,
    )
      .bind(hash)
      .first();
    if (Number.isFinite(gapRow?.secs) && Number(gapRow.secs) < MIN_INTERVAL_SECONDS) {
      return json(
        {
          error: 'too_fast',
          retryAfter: Math.ceil(MIN_INTERVAL_SECONDS - Number(gapRow.secs)),
        },
        429,
      );
    }

    const usedBefore = await counts(env.DB);
    if (place === 'tree' && usedBefore.treeUsed >= TREE_CAPACITY) {
      return json({ error: 'tree_full' }, 409);
    }

    const index = usedBefore.boxesUsed + usedBefore.treeUsed;
    const color = WISH_COLORS[index % WISH_COLORS.length];
    const y = 10.5 + ((index * 2.35) % 9.2);
    const angle = -0.55 + ((index * 0.39) % 1.1);

    let result;
    try {
      result = await env.DB.prepare(
        `INSERT INTO gifts (text, name, place, slot, color, y, angle, client_hash)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
        .bind(text, name, place, slot, color, y, angle, hash)
        .run();
    } catch (error) {
      const message = String(error);
      if (/UNIQUE|constraint/i.test(message)) {
        return json({ error: 'slot_taken' }, 409);
      }
      throw error;
    }

    const id = result?.meta?.last_row_id;
    const row = await env.DB.prepare(
      `SELECT id, text, name, place, slot, color, y, angle, created_at
         FROM gifts WHERE id = ?`,
    )
      .bind(id)
      .first();

    const used = await counts(env.DB);
    return json(
      {
        gift: wishShape(row, index),
        boxesUsed: used.boxesUsed,
        treeUsed: used.treeUsed,
      },
      201,
    );
  } catch (error) {
    return json({ error: 'db_error', message: String(error) }, 500);
  }
}
