// Cloudflare Pages Function: /api/build
// 필요: Pages 프로젝트 설정 > Bindings 에 D1 데이터베이스를 변수 이름 "DB"로 연결
// GET  /api/build?ping=1      → 연결 확인
// GET  /api/build?id=아이디   → 저장된 편성 코드 (비밀번호 없이 누구나 볼 수 있음)
// POST /api/build {id,pin,code} → 저장 (처음이면 생성, 있으면 비밀번호가 맞을 때만 덮어씀)

const J = (o, s = 200) =>
  new Response(JSON.stringify(o), {
    status: s,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
const ID_RE = /^[0-9A-Za-z가-힣_-]{2,20}$/;
const MAX_FAILS = 5, LOCK_MS = 10 * 60 * 1000;

async function init(db) {
  await db.prepare(
    "CREATE TABLE IF NOT EXISTS builds (id TEXT PRIMARY KEY, name TEXT, salt TEXT, hash TEXT, code TEXT, updated INTEGER, fails INTEGER DEFAULT 0, lock_until INTEGER DEFAULT 0)"
  ).run();
}
async function hashPin(salt, pin) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(salt + ":" + pin));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
const key = (id) => id.trim().toLowerCase();

export async function onRequestGet({ request, env }) {
  const u = new URL(request.url);
  if (u.searchParams.get("ping")) return J({ ok: !!env.DB });
  if (!env.DB) return J({ error: "저장소(D1)가 아직 연결되지 않았어요" }, 503);
  const id = u.searchParams.get("id") || "";
  if (!ID_RE.test(id.trim())) return J({ error: "아이디 형식이 올바르지 않아요" }, 400);
  await init(env.DB);
  const r = await env.DB.prepare("SELECT name, code, updated FROM builds WHERE id = ?").bind(key(id)).first();
  if (!r) return J({ error: "없는 아이디예요" }, 404);
  return J({ name: r.name, code: r.code, updated: r.updated });
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return J({ error: "저장소(D1)가 아직 연결되지 않았어요" }, 503);
  let b;
  try { b = await request.json(); } catch { return J({ error: "잘못된 요청이에요" }, 400); }
  const id = String(b.id || "").trim(), pin = String(b.pin || ""), code = String(b.code || "");
  if (!ID_RE.test(id)) return J({ error: "아이디는 한글·영문·숫자·_·- 로 2~20자예요" }, 400);
  if (!/^\d{4}$/.test(pin)) return J({ error: "비밀번호는 숫자 4자리예요" }, 400);
  if (!/^HSR\d-/.test(code) || code.length > 2000) return J({ error: "편성 데이터가 올바르지 않아요" }, 400);
  await init(env.DB);
  const now = Date.now(), k = key(id);
  const row = await env.DB.prepare("SELECT salt, hash, fails, lock_until FROM builds WHERE id = ?").bind(k).first();
  if (!row) {
    const salt = crypto.randomUUID();
    await env.DB.prepare("INSERT INTO builds (id, name, salt, hash, code, updated, fails, lock_until) VALUES (?, ?, ?, ?, ?, ?, 0, 0)")
      .bind(k, id, salt, await hashPin(salt, pin), code, now).run();
    return J({ ok: true, created: true });
  }
  if (row.lock_until > now) {
    const m = Math.ceil((row.lock_until - now) / 60000);
    return J({ error: `비밀번호를 여러 번 틀려서 ${m}분 뒤에 다시 시도할 수 있어요` }, 429);
  }
  if ((await hashPin(row.salt, pin)) !== row.hash) {
    const f = (row.fails || 0) + 1;
    await env.DB.prepare("UPDATE builds SET fails = ?, lock_until = ? WHERE id = ?")
      .bind(f >= MAX_FAILS ? 0 : f, f >= MAX_FAILS ? now + LOCK_MS : 0, k).run();
    return J({ error: f >= MAX_FAILS ? "비밀번호를 5번 틀려서 10분 동안 저장이 막혔어요" : `이미 있는 아이디예요. 비밀번호가 맞지 않아요 (${f}/${MAX_FAILS})` }, 403);
  }
  await env.DB.prepare("UPDATE builds SET code = ?, name = ?, updated = ?, fails = 0, lock_until = 0 WHERE id = ?").bind(code, id, now, k).run();
  return J({ ok: true, created: false });
}
