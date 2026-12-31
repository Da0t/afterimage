import { readFile, writeFile, chmod, lstat } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { spawnSync } from 'node:child_process';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const full = process.argv.includes('--full');
const output = resolve(root, full ? '.env.team.full' : '.env.teammate');
if (spawnSync('git', ['check-ignore', '--quiet', output], { cwd: root }).status !== 0)
  throw new Error('The teammate environment file must be ignored by Git.');
if (spawnSync('git', ['ls-files', '--error-unmatch', output], { cwd: root, stdio: 'ignore' }).status === 0)
  throw new Error('Refusing to overwrite a tracked file.');
try {
  if ((await lstat(output)).isSymbolicLink()) throw new Error('Refusing a symbolic link.');
  if (!process.argv.includes('--replace')) throw new Error('File exists. Use --replace to refresh the generated snapshot.');
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
let current = parseEnv(await readFile(resolve(root, '.env.local'), 'utf8'));
if (full) {
  for (const file of ['.env.composio-runtime', '.env.composio-connect']) {
    try { current = { ...current, ...parseEnv(await readFile(resolve(root, file), 'utf8')) }; }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
}
const template = await readFile(resolve(root, '.env.example'), 'utf8');
const defaults = parseEnv(template);
const frontendKeys = new Set([
  'NEXT_PUBLIC_CONVEX_URL', 'NEXT_PUBLIC_CONVEX_SITE_URL', 'CONVEX_DEPLOYMENT',
  'WORKOS_API_KEY', 'WORKOS_CLIENT_ID', 'WORKOS_COOKIE_PASSWORD',
  'WORKOS_REDIRECT_URI', 'NEXT_PUBLIC_WORKOS_REDIRECT_URI',
  'SENTRY_DSN', 'SENTRY_FREE_ACCESS_CONFIRMED',
]);
const keys = [...template.matchAll(/^([A-Z][A-Z0-9_]*)=/gm)]
  .map((match) => match[1]).filter((key) => full || frontendKeys.has(key));
if (full && current.COMPOSIO_CONNECT_API_KEY) keys.push('COMPOSIO_CONNECT_API_KEY');
const missing = [];
const lines = [
  '# PRIVATE Afterimage development snapshot. Share only with your trusted teammate.',
  '# Copy this to .env.local in their checkout. Never commit it or post it in an issue/chat.',
  '# Uses the current shared development backend; backend runtime variables are configured separately.',
  full ? '# Includes all configured app/provider API keys, including developer and consumer MCP keys.' :
    '# Convex provider secrets, personal MCP keys, CLI authentication, OAuth grants and handoff codes are excluded.',
  '# Browser cookies, login passwords, OAuth sessions and consumed handoff codes are not app configuration.',
  '# Configuration presence is not live verification. Keep usage gates off until cleared.',
  '',
];
for (const key of keys) {
  const value = current[key] ?? defaults[key] ?? '';
  if (/[\r\n]/.test(value)) throw new Error('Multiline variable requires manual export: ' + key);
  if (!value && !key.endsWith('_FREE_ACCESS_CONFIRMED') && key !== 'NEXT_PUBLIC_CONVEX_SITE_URL' &&
      !(key === 'COMPOSIO_API_KEY' && current.COMPOSIO_USER_API_KEY)) missing.push(key);
  lines.push(key + '=' + JSON.stringify(value));
}
lines.push('', '# Still unset: ' + (missing.join(', ') || 'none'), '# See docs/TEAMMATE-SETUP.md for runtime placement and pending integrations.', '');
await writeFile(output, lines.join('\n'), { mode: 0o600 });
await chmod(output, 0o600);
console.log('Created private ' + (full ? '.env.team.full' : '.env.teammate') + ' (mode 600); no secret values displayed.');
console.log('Still unset: ' + (missing.join(', ') || 'none'));
