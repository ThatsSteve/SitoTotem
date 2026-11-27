// Configurations kept: in this browser while one configures, and under a code on the configurator's server.
//
// 1. The configuration in progress is kept in this browser (localStorage) for DAYS days, one per model, so
//    a visitor who comes back finds it again. After DAYS days without changes it is removed.
// 2. When the review opens, the configuration receives a code on the server (a draft, also DAYS days):
//    the short link ?c=CODE opens it on any device. Changed later, the same draft is brought up to date
//    (only this browser holds its edit key).
// 3. "Save configuration" keeps it on the server for good: the atelier has the history of saved
//    configurations. A saved configuration never changes; later changes receive a new code.
// Without the server (a static copy, the local preview) everything still works with the long link.
import { CONFIG } from './config.js';

const KEY = 'totem-configurator-drafts';
export const DAYS = 30;
const LIFE = DAYS * 86_400_000;
const CODE = /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{4}-?[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{4}-?[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{4}$/;

/** A code as typed or pasted (any case, with or without dashes), in its written form, or null. */
export function asCode(text) {
  const t = String(text ?? '').trim().toUpperCase().replace(/\s+/g, '');
  if (!CODE.test(t)) return null;
  const s = t.replace(/-/g, '');
  return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8)}`;
}

// ------------------------------------------------------------------ this browser
function readAll() {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) || '{}');
    const now = Date.now();
    let gone = false;
    for (const [k, v] of Object.entries(all)) {
      if (!v || typeof v !== 'object' || typeof v.token !== 'string' || now - (v.at ?? 0) > LIFE) { delete all[k]; gone = true; }
    }
    if (gone) writeAll(all);
    return all;
  } catch {
    return {};
  }
}
function writeAll(all) {
  try {
    if (Object.keys(all).length) localStorage.setItem(KEY, JSON.stringify(all));
    else localStorage.removeItem(KEY);
  } catch { /* storage unavailable: the link still holds the configuration */ }
}
// earlier versions: a configuration kept with "Keep on this device" becomes the draft of its model
try {
  const old = JSON.parse(localStorage.getItem('totem-configurator-kept') || 'null');
  if (old && typeof old === 'object') {
    const all = readAll();
    for (const [m, token] of Object.entries(old)) if (typeof token === 'string' && !all[m]) all[m] = { token, at: Date.now() };
    writeAll(all);
  }
  localStorage.removeItem('totem-configurator-kept');
} catch { /* storage unavailable */ }

/** The configuration of a model kept in this browser: { token, at, code?, kind?, ... } or null. */
export const draftOf = (model) => readAll()[model] ?? null;

/** Keeps the configuration in progress; its code, if any, stays with it until it is brought up to date. */
export function remember(model, token, extra = {}) {
  const all = readAll();
  all[model] = { ...(all[model] ?? {}), ...extra, token, at: Date.now() };
  writeAll(all);
}

/** Removes the configuration of a model from this browser. */
export function forget(model) {
  const all = readAll();
  delete all[model];
  writeAll(all);
}

// ------------------------------------------------------------------ the server
const base = () => (CONFIG.api ? new URL(`${CONFIG.api.replace(/\/$/, '')}/`, location.href) : null);
async function call(method, path, body) {
  const b = base();
  if (!b) return null;
  try {
    const res = await fetch(new URL(path, b), {
      method,
      headers: body ? { 'content-type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
      credentials: 'same-origin',
      cache: 'no-store',
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}
let health = null;
/** Whether the server for codes answers (asked once per visit). */
export const online = () => (health ??= call('GET', 'health').then((r) => Boolean(r?.ok)));

/** The short link of a code: this page, ?c=CODE. */
export function shortLink(code) {
  const u = new URL(location.href);
  u.search = `?c=${code}`;
  u.hash = '';
  return u.toString();
}

/**
 * The code of this configuration: the one it already has, the draft brought up to date, or a new draft.
 * Resolves to the record { code, kind, expiresAt } or null without the server.
 */
export async function codeFor(model, token) {
  if (!(await online())) return null;
  const d = { ...(draftOf(model) ?? {}), token };
  if (d.code && d.codeToken === token) return d;
  if (d.code && d.kind === 'draft' && d.editKey) {
    const r = await call('PUT', `configurations/${d.code}`, { token, editKey: d.editKey });
    if (r) {
      remember(model, token, { code: d.code, kind: 'draft', editKey: d.editKey, codeToken: token, expiresAt: r.expiresAt });
      return draftOf(model);
    }
  }
  const r = await call('POST', 'configurations', { model, token });
  if (!r) return null;
  remember(model, token, { code: r.code, kind: 'draft', editKey: r.editKey, codeToken: token, expiresAt: r.expiresAt });
  return draftOf(model);
}

/** Saves this configuration for good under its code. Resolves to the record, or null. */
export async function save(model, token) {
  const d = await codeFor(model, token);
  if (!d) return null;
  if (d.kind === 'saved') return d;
  const r = await call('POST', `configurations/${d.code}/save`, { editKey: d.editKey });
  if (!r) return null;
  remember(model, token, { kind: 'saved', expiresAt: null });
  return draftOf(model);
}

/** Whether this very configuration is saved for good. */
export function isSaved(model, token) {
  const d = draftOf(model);
  return Boolean(d && d.kind === 'saved' && d.codeToken === token);
}

/** The configuration behind a code: { model, token, kind } or null when it is unknown or has expired. */
export async function open(code) {
  const r = await call('GET', `configurations/${code}`);
  if (!r || typeof r.model !== 'string' || typeof r.token !== 'string') return null;
  return r;
}
