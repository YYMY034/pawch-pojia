// 持久化 —— 优先宿主 storage（ctx.call），失败回落 localStorage。
// 命名空间统一前缀 pojia:，值一律 JSON 字符串。

const NS = 'pojia_';

let _ctx = null;
export function bind(ctx) { _ctx = ctx; }

const ls = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} },
  del(k) { try { localStorage.removeItem(k); } catch {} }
};

export async function read(key, fallback = null) {
  const full = `${NS}${key}`;
  try {
    if (_ctx?.call) {
      const r = await _ctx.call('storage.read', { key: full });
      const v = typeof r === 'string' ? r : r?.value ?? r?.data;
      if (v != null) return JSON.parse(v);
    }
  } catch {}
  const raw = ls.get(full);
  return raw ? JSON.parse(raw) : fallback;
}

export async function write(key, value) {
  const full = `${NS}${key}`;
  const body = JSON.stringify(value);
  let ok = false;
  try {
    if (_ctx?.call) { await _ctx.call('storage.write', { key: full, value: body }); ok = true; }
  } catch {}
  ls.set(full, body);
  return ok || !!ls.get(full);
}

export async function remove(key) {
  const full = `${NS}${key}`;
  try { if (_ctx?.call) await _ctx.call('storage.delete', { key: full }); } catch {}
  ls.del(full);
}

export const KEYS = {
  state: 'state',
  runs: 'runs',
  backups: 'backups',
  settings: 'settings'
};
