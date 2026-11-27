// Totem configurator: the server for hosting. No dependencies: Node 22.13+ (built-in SQLite and crypto).
//
//   node server/server.mjs                       (or: npm start)
//
// It serves the configurator (index.html, assets/, data/ and nothing else) and a small API that keeps
// configurations under a short code:
//
//   POST /api/configurations              { model, token }            -> a draft: { code, editKey, kind, expiresAt }
//   PUT  /api/configurations/:code        { token, editKey }          -> the draft brought up to date
//   POST /api/configurations/:code/save   { editKey }                 -> the draft kept for good: { kind: "saved" }
//   GET  /api/configurations/:code                                    -> { model, token, kind, createdAt, savedAt, expiresAt }
//   GET  /api/health
//
// A draft is what a visitor is configuring: it lives DRAFT_DAYS (30) and is then removed. "Save" keeps it
// for good, so the atelier has the history of the configurations people chose to save. The configuration
// is the only thing stored: no name, no e-mail, no IP address, no cookie. Each one is encrypted
// (AES-256-GCM) with the key in TOTEM_DB_KEY, which never goes into the database: a copy of the database
// file alone reveals nothing. Only the owner of the edit key (the browser that made the draft) may change it;
// a saved configuration never changes, later changes start a new draft.
//
// Settings (environment, see .env.example): PORT, STORAGE_DIR, TOTEM_DB_KEY, DRAFT_DAYS, TRUST_PROXY.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const env = process.env;
const PORT = Number(process.argv[2] || env.PORT || 8080);
const PROD = env.NODE_ENV === 'production';
const DRAFT_DAYS = Number(env.DRAFT_DAYS || 30);
const STORAGE = path.resolve(ROOT, env.STORAGE_DIR || 'storage');
const TRUST_PROXY = env.TRUST_PROXY === '1';
// the rendering service of the exterior, and an enquiry endpoint on another address if there is one
const RENDER_ORIGIN = env.RENDER_ORIGIN || 'https://cigs.elferplatz.com';
const CONNECT_EXTRA = env.CONNECT_EXTRA || '';

// ------------------------------------------------------------------ the key
function loadKey() {
  if (env.TOTEM_DB_KEY) {
    const key = Buffer.from(env.TOTEM_DB_KEY, 'base64');
    if (key.length !== 32) throw new Error('TOTEM_DB_KEY must be 32 bytes in base64 (node server/keygen.mjs makes one)');
    return key;
  }
  if (PROD) throw new Error('TOTEM_DB_KEY is required in production (node server/keygen.mjs makes one)');
  // local preview only: a key kept beside the development database, never used online
  fs.mkdirSync(STORAGE, { recursive: true });
  const file = path.join(STORAGE, 'dev.key');
  if (!fs.existsSync(file)) fs.writeFileSync(file, crypto.randomBytes(32).toString('base64'), { mode: 0o600 });
  console.warn('[totem] no TOTEM_DB_KEY: using a development key in', file);
  return Buffer.from(fs.readFileSync(file, 'utf8').trim(), 'base64');
}
const KEY = loadKey();
const seal = (text) => {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', KEY, iv);
  const data = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  return { iv, tag: c.getAuthTag(), data };
};
const open = (row) => {
  const d = crypto.createDecipheriv('aes-256-gcm', KEY, row.iv);
  d.setAuthTag(row.tag);
  return Buffer.concat([d.update(row.data), d.final()]).toString('utf8');
};
const hash = (s) => crypto.createHash('sha256').update(s).digest('hex');

// ------------------------------------------------------------------ the database
fs.mkdirSync(STORAGE, { recursive: true });
const db = new DatabaseSync(path.join(STORAGE, 'configurations.sqlite'));
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS configurations (
    code        TEXT PRIMARY KEY,
    model       TEXT NOT NULL,
    kind        TEXT NOT NULL CHECK (kind IN ('draft', 'saved')),
    iv          BLOB NOT NULL,
    tag         BLOB NOT NULL,
    data        BLOB NOT NULL,
    edit_hash   TEXT NOT NULL,
    created_at  INTEGER NOT NULL,
    updated_at  INTEGER NOT NULL,
    saved_at    INTEGER,
    expires_at  INTEGER
  );
  CREATE INDEX IF NOT EXISTS configurations_expiry ON configurations (expires_at);
`);
const q = {
  insert: db.prepare('INSERT INTO configurations (code, model, kind, iv, tag, data, edit_hash, created_at, updated_at, expires_at) VALUES (?, ?, \'draft\', ?, ?, ?, ?, ?, ?, ?)'),
  get: db.prepare('SELECT * FROM configurations WHERE code = ? AND (expires_at IS NULL OR expires_at > ?)'),
  update: db.prepare('UPDATE configurations SET iv = ?, tag = ?, data = ?, updated_at = ?, expires_at = ? WHERE code = ? AND kind = \'draft\''),
  save: db.prepare('UPDATE configurations SET kind = \'saved\', saved_at = ?, expires_at = NULL, updated_at = ? WHERE code = ?'),
  purge: db.prepare('DELETE FROM configurations WHERE expires_at IS NOT NULL AND expires_at <= ?'),
};
const purge = () => q.purge.run(Date.now());
purge();
setInterval(purge, 6 * 3600 * 1000).unref();

// ------------------------------------------------------------------ what a configuration may be
const catalogue = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'catalogue.json'), 'utf8'));
const MODELS = new Set(catalogue.models.filter((m) => !m.enquiryOnly).map((m) => m.id));
const TOKEN = /^[A-Za-z0-9_-]{0,8000}$/;
/** A token is the configuration as the page writes it in its link: base64url of { s, f, n, p }. */
function validToken(token) {
  if (typeof token !== 'string' || !TOKEN.test(token)) return false;
  if (!token) return true;
  try {
    const d = JSON.parse(Buffer.from(token, 'base64url').toString('utf8'));
    if (!d || typeof d !== 'object' || Array.isArray(d)) return false;
    if (Object.keys(d).some((k) => !['s', 'f', 'n', 'p'].includes(k))) return false;
    // p: the parts of the cabin dressed apart, each a short reference to a leather
    if (!Object.values(d.p ?? {}).every((v) => typeof v === 'string' && v.length <= 80)) return false;
    return Object.values(d.n ?? {}).every((v) => typeof v === 'string' && v.length <= 600);
  } catch {
    return false;
  }
}
// codes read aloud or typed by hand: no 0/O, 1/I/L; 12 characters, about 60 bits
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const newCode = () => {
  let s = '';
  for (let i = 0; i < 12; i++) s += ALPHABET[crypto.randomInt(ALPHABET.length)];
  return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8)}`;
};
const CODE = /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{4}-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{4}-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{4}$/;
const view = (row) => ({
  code: row.code, model: row.model, kind: row.kind, token: open(row),
  createdAt: new Date(row.created_at).toISOString(),
  savedAt: row.saved_at ? new Date(row.saved_at).toISOString() : null,
  expiresAt: row.expires_at ? new Date(row.expires_at).toISOString() : null,
});

// ------------------------------------------------------------------ limits: per address, kept in memory only
const buckets = new Map();
function allowed(ip, kind) {
  const max = kind === 'write' ? 40 : 400; // per 10 minutes
  const key = `${kind}:${ip}`;
  const now = Date.now();
  const b = buckets.get(key) ?? { n: 0, t: now };
  if (now - b.t > 600_000) { b.n = 0; b.t = now; }
  b.n += 1;
  buckets.set(key, b);
  return b.n <= max;
}
setInterval(() => { const old = Date.now() - 600_000; for (const [k, b] of buckets) if (b.t < old) buckets.delete(k); }, 600_000).unref();

// ------------------------------------------------------------------ responses
const SECURITY = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'x-frame-options': 'DENY',
  'cross-origin-opener-policy': 'same-origin',
  'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'cross-origin-resource-policy': 'same-origin',
  'content-security-policy': [
    "default-src 'self'",
    `img-src 'self' data: blob: ${RENDER_ORIGIN}`,
    "style-src 'self' 'unsafe-inline'",
    "script-src 'self'",
    "font-src 'self'",
    `connect-src 'self'${CONNECT_EXTRA ? ` ${CONNECT_EXTRA}` : ''}`,
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self' mailto:",
  ].join('; '),
  ...(PROD ? { 'strict-transport-security': 'max-age=31536000; includeSubDomains' } : {}),
};
const json = (res, status, body) => {
  res.writeHead(status, { ...SECURITY, 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
};
async function readJson(req) {
  if (!(req.headers['content-type'] || '').startsWith('application/json')) throw Object.assign(new Error('JSON only'), { status: 415 });
  let size = 0;
  const chunks = [];
  for await (const c of req) {
    size += c.length;
    if (size > 16_384) throw Object.assign(new Error('Too large'), { status: 413 });
    chunks.push(c);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch { throw Object.assign(new Error('Bad JSON'), { status: 400 }); }
}

// ------------------------------------------------------------------ the API
async function api(req, res, url) {
  // behind the host's proxy the address of the visitor is the last one the proxy added
  const ip = (TRUST_PROXY && String(req.headers['x-forwarded-for'] || '').split(',').pop().trim()) || req.socket.remoteAddress || '?';
  const parts = url.pathname.split('/').filter(Boolean); // ['api', 'configurations', code?, 'save'?]
  if (parts[1] === 'health') {
    // the database answers, or the host is told the server is not well
    try { db.prepare('SELECT 1').get(); return json(res, 200, { ok: true }); } catch { return json(res, 503, { ok: false }); }
  }
  if (parts[1] !== 'configurations') return json(res, 404, { error: 'Not found' });
  const code = parts[2];
  const write = req.method !== 'GET';
  if (!allowed(ip, write ? 'write' : 'read')) return json(res, 429, { error: 'Too many requests, try again in a few minutes' });
  // writes come from the configurator's own pages only
  if (write) {
    const origin = req.headers.origin;
    let same = true;
    if (origin) { try { same = new URL(origin).host === req.headers.host; } catch { same = false; } }
    if (!same) return json(res, 403, { error: 'Forbidden' });
  }
  const now = Date.now();
  const expiry = now + DRAFT_DAYS * 86_400_000;

  if (req.method === 'POST' && !code) {
    const body = await readJson(req);
    if (!MODELS.has(body.model) || !validToken(body.token)) return json(res, 400, { error: 'Not a configuration' });
    const editKey = crypto.randomBytes(24).toString('base64url');
    const s = seal(body.token);
    let c;
    for (let i = 0; i < 5; i++) {
      c = newCode();
      try { q.insert.run(c, body.model, s.iv, s.tag, s.data, hash(editKey), now, now, expiry); break; } catch (e) { if (i === 4) throw e; }
    }
    return json(res, 201, { code: c, editKey, kind: 'draft', expiresAt: new Date(expiry).toISOString() });
  }
  if (!code || !CODE.test(code)) return json(res, 404, { error: 'Not found' });
  const row = q.get.get(code, now);
  if (!row) return json(res, 404, { error: 'Not found' });

  if (req.method === 'GET' && parts.length === 3) return json(res, 200, view(row));
  const body = await readJson(req);
  const owner = typeof body.editKey === 'string' && crypto.timingSafeEqual(Buffer.from(hash(body.editKey)), Buffer.from(row.edit_hash));
  if (!owner) return json(res, 403, { error: 'Forbidden' });
  if (req.method === 'PUT' && parts.length === 3) {
    if (row.kind !== 'draft') return json(res, 409, { error: 'Saved configurations do not change' });
    if (!validToken(body.token)) return json(res, 400, { error: 'Not a configuration' });
    const s = seal(body.token);
    q.update.run(s.iv, s.tag, s.data, now, expiry, code);
    return json(res, 200, { code, kind: 'draft', expiresAt: new Date(expiry).toISOString() });
  }
  if (req.method === 'POST' && parts[3] === 'save' && parts.length === 4) {
    if (row.kind !== 'saved') q.save.run(now, now, code);
    return json(res, 200, { code, kind: 'saved' });
  }
  return json(res, 405, { error: 'Method not allowed' });
}

// ------------------------------------------------------------------ the pages: index.html, assets/, data/ and nothing else
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webp': 'image/webp',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2',
};
const PACK = new Set(['.html', '.css', '.js', '.mjs', '.json', '.svg']);
function staticFile(req, res, url) {
  let rel;
  try { rel = decodeURIComponent(url.pathname).replace(/^\/+/, ''); } catch { res.writeHead(400, SECURITY).end('Bad request'); return; }
  if (rel.includes('\0')) { res.writeHead(400, SECURITY).end('Bad request'); return; }
  if (rel === '' || rel === 'index.html') rel = 'index.html';
  const top = rel.split('/')[0];
  if (rel !== 'index.html' && top !== 'assets' && top !== 'data') { res.writeHead(404, SECURITY).end('Not found'); return; }
  const file = path.resolve(ROOT, rel);
  if (!file.startsWith(ROOT + path.sep) || path.basename(file).startsWith('.')) { res.writeHead(404, SECURITY).end('Not found'); return; }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, SECURITY).end('Not found'); return; }
    const ext = path.extname(file).toLowerCase();
    const etag = `W/"${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}"`;
    const headers = {
      ...SECURITY,
      'content-type': TYPES[ext] || 'application/octet-stream',
      // the page, its code and its data are checked at each visit; pictures and fonts are kept a day, then
      // checked again (a picture replaced under the same name reaches every visitor within a day)
      'cache-control': ['.html', '.js', '.css', '.json'].includes(ext) ? 'no-cache' : 'public, max-age=86400, stale-while-revalidate=604800',
      'last-modified': st.mtime.toUTCString(),
      etag,
    };
    const inm = req.headers['if-none-match'];
    if ((inm && inm === etag) || (!inm && req.headers['if-modified-since'] && new Date(req.headers['if-modified-since']) >= new Date(st.mtime.toUTCString()))) { res.writeHead(304, headers).end(); return; }
    if (req.method === 'HEAD') { res.writeHead(200, { ...headers, 'content-length': st.size }).end(); return; }
    const stream = fs.createReadStream(file);
    if (PACK.has(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
      res.writeHead(200, { ...headers, 'content-encoding': 'gzip', vary: 'accept-encoding' });
      stream.pipe(zlib.createGzip()).pipe(res);
    } else {
      res.writeHead(200, { ...headers, 'content-length': st.size });
      stream.pipe(res);
    }
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://local');
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, SECURITY).end(); return; }
    staticFile(req, res, url);
  } catch (e) {
    if (!res.headersSent) json(res, e.status || 500, { error: e.status ? e.message : 'Server error' });
    if (!e.status) console.error(e);
  }
});
// slow or idle connections are closed: a request has 20 seconds, its headers 15
server.requestTimeout = 20_000;
server.headersTimeout = 15_000;
server.keepAliveTimeout = 5_000;
server.listen(PORT, () => console.log(`Totem configurator on http://localhost:${PORT} (storage: ${STORAGE})`));

// the host stops the server (a new version, a restart): requests in course end, the database closes cleanly
let stopping = false;
for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, () => {
    if (stopping) return;
    stopping = true;
    server.close(() => { try { db.close(); } catch { /* already closed */ } process.exit(0); });
    setTimeout(() => process.exit(0), 8_000).unref();
  });
}
