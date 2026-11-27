// The history of saved configurations, for the atelier: one line each (code, model, saved, link), as CSV.
// Run where the server runs, with the same TOTEM_DB_KEY and STORAGE_DIR:
//   node server/export.mjs https://configurator.totemautomobili.com > configurations.csv
// Add --drafts to list the drafts still alive as well.
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const base = (process.argv.find((a) => a.startsWith('http')) || '').replace(/\/$/, '');
const drafts = process.argv.includes('--drafts');
const key = Buffer.from(process.env.TOTEM_DB_KEY || '', 'base64');
if (key.length !== 32) { console.error('Set TOTEM_DB_KEY (the key the server uses).'); process.exit(1); }
const db = new DatabaseSync(path.join(path.resolve(ROOT, process.env.STORAGE_DIR || 'storage'), 'configurations.sqlite'), { readOnly: true });
const rows = db.prepare(`SELECT * FROM configurations WHERE ${drafts ? "kind IN ('saved','draft')" : "kind = 'saved'"} ORDER BY COALESCE(saved_at, updated_at)`).all();
const open = (r) => { const d = crypto.createDecipheriv('aes-256-gcm', key, r.iv); d.setAuthTag(r.tag); return Buffer.concat([d.update(r.data), d.final()]).toString('utf8'); };
console.log('code,model,kind,created,saved,link,token');
for (const r of rows) {
  const token = open(r);
  console.log([r.code, r.model, r.kind, new Date(r.created_at).toISOString(), r.saved_at ? new Date(r.saved_at).toISOString() : '', base ? `${base}/?c=${r.code}` : '', token].join(','));
}
