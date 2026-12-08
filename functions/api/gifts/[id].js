/**
 * 管理员删除（软删除）
 *   DELETE /api/gifts/:id
 *   请求头：Authorization: Bearer <ADMIN_TOKEN>
 *
 * ADMIN_TOKEN 只放在 Pages 环境变量 / secret 里，绝不下发到前端。
 */

const JSON_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });
}

export async function onRequestDelete({ request, env, params }) {
  if (!env.DB) return json({ error: 'db_not_configured' }, 500);

  const header = request.headers.get('authorization') || '';
  const token = header.replace(/^Bearer\s+/i, '').trim();
  if (!env.ADMIN_TOKEN || token !== env.ADMIN_TOKEN) {
    return json({ error: 'unauthorized' }, 401);
  }

  const id = Number(params?.id);
  if (!Number.isInteger(id) || id <= 0) {
    return json({ error: 'invalid_id' }, 400);
  }

  try {
    const result = await env.DB.prepare(
      `UPDATE gifts SET status = 'hidden' WHERE id = ? AND status = 'visible'`,
    )
      .bind(id)
      .run();
    if (!result?.meta?.changes) return json({ error: 'not_found' }, 404);
    return json({ ok: true, id });
  } catch (error) {
    return json({ error: 'db_error', message: String(error) }, 500);
  }
}
