// Log-driver Postman API only. The private UTF-8 mail log stays outside Git.
require('dotenv/config');
const fs = require('node:fs');
const { spawn } = require('node:child_process');
const database = new URL(process.env.DATABASE_URL);
if (database.pathname !== '/tribeca_postman') throw new Error('Requires DATABASE_URL for tribeca_postman');
if (!process.env.POSTMAN_MAIL_LOG) throw new Error('Set POSTMAN_MAIL_LOG outside the repository');
const log = fs.createWriteStream(process.env.POSTMAN_MAIL_LOG, { flags: 'a' });
const child = spawn(process.execPath, ['dist/main'], {
  windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
  env: { ...process.env, PORT: '4100', MAIL_DRIVER: 'log', REDIS_URL: 'redis://localhost:6380/1',
    RATE_LIMIT_MULTIPLIER: '20', OPENAI_BASE_URL: 'http://127.0.0.1:9/v1' },
});
child.stdout.pipe(log); child.stderr.pipe(log);
console.log(`Postman API PID ${child.pid}; port 4100; log mail; Redis 1; no OpenAI`);
child.on('exit', code => { log.end(); process.exitCode = code ?? 0; });
process.on('SIGINT', () => child.kill());
