import { buildApp, registerWebAssets } from './app.js';
import { config } from './config.js';
import { query } from './db.js';
import { decryptSecret } from './lib/core.js';
import { verifyPassword } from './lib/admin-auth.js';

// Credentials that only exist in the local development environment / smoke test.
// A production server must never start with them.
const DEV_OWNER_PASSWORD = 'Ulsavam-Owner-2026!x';
const DEV_OWNER_TOTP_SECRET = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';

async function assertProductionOwnerNotDev(): Promise<void> {
  if (!config.isProd) return;
  const owners = await query<{ username: string; password_hash: string; totp_secret: string | null }>(
    `SELECT username, password_hash, totp_secret FROM admin_users`,
  );
  for (const owner of owners) {
    if (await verifyPassword(owner.password_hash, DEV_OWNER_PASSWORD)) {
      throw new Error(
        `Refusing to start in production: the owner account "${owner.username}" still uses the development password. Sign in and change it before deploying.`,
      );
    }
    if (owner.totp_secret) {
      let secret = '';
      try {
        secret = decryptSecret(owner.totp_secret);
      } catch {
        /* undecryptable secrets are reported elsewhere when used */
      }
      if (secret === DEV_OWNER_TOTP_SECRET) {
        throw new Error(
          `Refusing to start in production: the owner account "${owner.username}" still uses the development authenticator secret. Re-enrol two-factor before deploying.`,
        );
      }
    }
  }
}

async function main() {
  const app = await buildApp();
  registerWebAssets(app);
  await assertProductionOwnerNotDev();
  await app.listen({ port: config.port, host: config.host });
  // eslint-disable-next-line no-console
  console.log(`ULSAVAM KERALA API listening on http://${config.host}:${config.port} (${config.nodeEnv})`);
  const shutdown = async (signal: string) => {
    // eslint-disable-next-line no-console
    console.log(`\n${signal} received — shutting down…`);
    await app.close();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(err);
  process.exit(1);
});
