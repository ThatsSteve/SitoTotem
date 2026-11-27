// Prints a new encryption key for TOTEM_DB_KEY (32 random bytes, base64).
// Keep it in the host's secret settings, never in the repository, and keep a copy apart from the backups of
// the database: without the key the saved configurations cannot be read, by anyone.
//   node server/keygen.mjs
import crypto from 'node:crypto';
console.log(crypto.randomBytes(32).toString('base64'));
