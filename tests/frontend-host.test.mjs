import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rmdir, unlink, writeFile } from 'node:fs/promises';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { test } from 'node:test';
import { createKioskHost } from '../frontend/host.mjs';

const origin = 'http://127.0.0.1:18742';
const fixture = { cardCodeA: 'TEST-A1', cardCodeB: 'TEST-B1', ltuCode: 'TEST-LTU1' };
const fetchLocal = (path, options) => fetch(origin + path, {
  ...options, signal: AbortSignal.timeout(5000),
});
const submit = (path, body, source = origin) => fetchLocal('/api/v1/' + path, {
  method: 'POST', headers: { Origin: source, 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

test('TC-012 未明示測試模式時前端服務退出', () => {
  const result = spawnSync(process.execPath, ['frontend/host.mjs'], { timeout: 5000 });
  assert.equal(result.status, 2);
});

test('TC-012 本機服務限制靜態路徑、Host、Origin 和請求本文', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'card-reset-assets-'));
  await writeFile(join(dir, 'index.html'), '<!doctype html><title>本機測試</title>');
  await writeFile(join(dir, 'camera.mjs'), 'export {};');
  const server = createKioskHost(dir);
  server.listen(18742, '127.0.0.1');
  t.after(async () => {
    await new Promise(done => server.close(done));
    await unlink(join(dir, 'index.html'));
    await unlink(join(dir, 'camera.mjs'));
    await rmdir(dir);
  });
  await once(server, 'listening');

  const page = await fetchLocal('/');
  assert.equal(page.status, 200);
  assert.match(await page.text(), /本機測試/);
  assert.equal(page.headers.get('cache-control'), 'no-store');
  assert.match(page.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  assert.equal(page.headers.get('permissions-policy'), 'camera=(self), microphone=()');
  assert.equal((await fetchLocal('/camera.mjs')).status, 200);
  assert.equal((await fetchLocal('/host.mjs')).status, 404);
  assert.equal((await fetchLocal('/api/v1/notice?extra')).status, 404);
  assert.equal((await submit('verify', fixture, 'http://localhost:18742')).status, 403);
  assert.equal((await fetchLocal('/api/v1/verify', { method: 'GET' })).status, 405);
  assert.equal((await fetchLocal('/api/v1/verify', { method: 'POST' })).status, 403);
  assert.equal((await submit('verify', { oversized: 'x'.repeat(4096) })).status, 413);

  const wrongHost = await new Promise((resolve, reject) => {
    request(origin, { headers: { Host: 'localhost:18742' } }, response => {
      response.resume();
      resolve(response.statusCode);
    }).on('error', reject).end();
  });
  assert.equal(wrongHost, 403);
});

test('TC-012 代理沿用既有後端的警語、在場確認與重設', {
  skip: process.env.CARD_RESET_TEST_EXE ? false : '須提供本機已編譯的測試後端',
  timeout: 10_000,
}, async t => {
  const backend = spawn(process.env.CARD_RESET_TEST_EXE, ['--test-kiosk'], { stdio: 'pipe' });
  const stopped = once(backend, 'exit');
  t.after(async () => {
    if (backend.exitCode === null) backend.kill();
    await stopped;
  });
  const lines = createInterface({ input: backend.stdout })[Symbol.asyncIterator]();
  assert.equal((await lines.next()).value, 'READY');
  const server = createKioskHost();
  server.listen(18742, '127.0.0.1');
  t.after(() => new Promise(done => server.close(done)));
  await once(server, 'listening');

  const notice = await fetchLocal('/api/v1/notice');
  assert.equal(notice.status, 200);
  assert.equal((await notice.json()).status, 'pending_school_approval');
  assert.equal((await submit('verify', fixture)).status, 403);
  const confirmed = lines.next();
  backend.stdin.write('present\n');
  assert.equal((await confirmed).value, 'PRESENCE');
  const verified = await submit('verify', fixture);
  assert.equal(verified.status, 200);
  const { resetToken } = await verified.json();
  assert.ok(resetToken.length >= 32);
  const body = { resetToken, newPassword: 'Synthetic-login-421!' };
  assert.equal((await submit('reset', body)).status, 204);
  assert.equal((await submit('reset', body)).status, 403);
});
