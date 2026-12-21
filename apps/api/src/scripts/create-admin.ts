/* eslint-disable no-console */
// One-time owner bootstrap. There is no public registration and no default password.
// Usage: npm run admin:create [-- --username owner]
import readline from 'node:readline';
import QRCode from 'qrcode';
import { pool, one } from '../db.js';
import { config, isDevEncryptionKey } from '../config.js';
import { encryptSecret } from '../lib/core.js';
import {
  assertStrongPassword,
  currentTotpStep,
  hashPassword,
  totp,
  totpUri,
  verifyTotpCode,
} from '../lib/admin-auth.js';

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const ask = (q: string) => new Promise<string>((resolve) => rl.question(q, (a) => resolve(a.trim())));

function askHidden(q: string): Promise<string> {
  // Keep the shared readline interface active and mute its echo instead of toggling raw mode.
  // Raw mode + stdin.pause() would also pause the next prompt and end the process silently.
  return new Promise((resolve) => {
    const iface = rl as unknown as { _writeToOutput: (text: string) => void };
    const original = iface._writeToOutput;
    process.stdout.write(q);
    iface._writeToOutput = () => {};
    rl.question('', (answer) => {
      iface._writeToOutput = original;
      process.stdout.write('\n');
      resolve(answer.trim());
    });
  });
}

function arg(name: string): string | undefined {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : undefined;
}

async function main() {
  console.log('\nULSAVAM KERALA — owner account setup');
  console.log('This creates the single private administrator account. There is no default password.\n');

  const existing = await one<{ username: string }>(`SELECT username FROM admin_users LIMIT 1`);
  if (existing) {
    console.error(`An admin account already exists (${existing.username}). Only one owner account is permitted.`);
    console.error('To reset it, remove the row from admin_users in the database and run this script again.');
    process.exit(1);
  }

  // The TOTP secret is encrypted with APP_ENCRYPTION_KEY. When creating the owner for a remote
  // database that a hosted server reads, the server must use the same key or every code fails.
  const dbHost = (() => {
    try { return new URL(config.databaseUrl).hostname.toLowerCase(); } catch { return ''; }
  })();
  const isLocalDb = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(dbHost);
  if (!isLocalDb && isDevEncryptionKey()) {
    console.error('\nRefusing to create the owner: this database is remote, but APP_ENCRYPTION_KEY is the local development key.');
    console.error('Set APP_ENCRYPTION_KEY in this terminal to the same value configured on your production host, then run again.');
    console.error('Example: $env:APP_ENCRYPTION_KEY = "<your production APP_ENCRYPTION_KEY>"');
    process.exit(1);
  }

  const username = (arg('username') ?? (await ask('Username: '))).trim();
  if (!/^[a-zA-Z0-9._-]{3,40}$/.test(username)) {
    console.error('Username must be 3–40 characters: letters, numbers, dot, underscore or dash.');
    process.exit(1);
  }
  const displayName = (arg('name') ?? (await ask('Display name (optional): '))).trim();

  let password = '';
  for (let attempt = 0; attempt < 3; attempt++) {
    password = await askHidden('Password (min 12 chars, mixed character types): ');
    const confirm = await askHidden('Confirm password: ');
    if (password !== confirm) {
      console.error('Passwords do not match. Try again.\n');
      continue;
    }
    try {
      assertStrongPassword(password);
      break;
    } catch (err) {
      console.error(`${(err as Error).message}\n`);
      password = '';
    }
  }
  if (!password) {
    console.error('No acceptable password supplied. Aborting.');
    process.exit(1);
  }

  const secret = totp.generateSecret(20);
  const uri = totpUri(username, secret);
  console.log('\nTwo-factor authentication (required):');
  console.log('1. Open your authenticator app (Google Authenticator, 1Password, Authy, …).');
  console.log('2. Add an account and scan this QR code, or enter the secret manually.\n');
  console.log(await QRCode.toString(uri, { type: 'terminal', small: true }));
  console.log(`Secret (store offline, never share): ${secret}\n`);

  let verified = false;
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = await ask('Enter the current 6-digit code from the app: ');
    if (verifyTotpCode(secret, code)) { verified = true; break; }
    console.error('That code did not verify. Check your device time and try again.');
  }
  if (!verified) {
    console.error('Two-factor enrolment failed. Nothing was written to the database.');
    process.exit(1);
  }

  const hash = await hashPassword(password);
  await one(
    `INSERT INTO admin_users (username, display_name, password_hash, totp_secret, totp_enabled, totp_last_used_step)
     VALUES ($1, $2, $3, $4, true, $5) RETURNING id`,
    [username, displayName || null, hash, encryptSecret(secret), currentTotpStep()],
  );

  console.log('\n✓ Owner account created. Two-factor authentication is active.');
  console.log(`Sign in at /${config.admin.path} with your username, password and authenticator code.`);
  console.log('Tip: add a passkey from Admin → Security after your first sign-in.\n');
  await pool.end();
}

main().catch(async (err) => {
  console.error(err);
  try { await pool.end(); } catch { /* ignore */ }
  process.exit(1);
});
