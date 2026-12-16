const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn, spawnSync } = require('node:child_process');
const { once } = require('node:events');

const exe = process.env.CARD_RESET_TEST_EXE;
const base = 'http://127.0.0.1:18741/api/v1/';
const fixture = { cardCodeA: 'TEST-A1', cardCodeB: 'TEST-B1', birthDate: '2000-01-01' };
const password = 'Synthetic-choice-847';
const post = (path, body, extra = {}) => fetch(base + path, {
  method: 'POST', headers: { 'Content-Type': 'application/json', ...extra },
  body: JSON.stringify(body), signal: AbortSignal.timeout(5000)
});

test('TC-007 一般模式及未知參數在監聽前退出', () => {
  for (const args of [[], ['--production'], ['--test-kiosk', '--production']]) {
    const result = spawnSync(exe, args, { timeout: 4000 });
    assert.equal(result.status, 2);
  }
});

test('TC-007 至 TC-010 經本機 HTTP 操作測試站', async t => {
  const host = spawn(exe, ['--test-kiosk'], { stdio: 'pipe' });
  const stopped = once(host, 'close');
  let output = '', errors = '';
  host.stdout.setEncoding('utf8').on('data', chunk => { output += chunk; });
  host.stderr.setEncoding('utf8').on('data', chunk => { errors += chunk; });
  t.after(async () => {
    if (host.exitCode === null) host.kill();
    await stopped;
    for (const secret of [...Object.values(fixture), password, 'TEST-LTU2', 'FRAME-CANARY']) {
      assert.equal((output + errors).includes(secret), false);
    }
  });
  async function waitFor(message) {
    const deadline = Date.now() + 5000;
    while (!output.includes(message)) {
      assert.equal(host.exitCode, null, '測試站應持續運作');
      assert.ok(Date.now() < deadline, '等候測試站訊號逾時');
      await new Promise(done => setTimeout(done, 15));
    }
  }
  await waitFor('READY');
  const notice = await fetch(base + 'notice');
  assert.equal(notice.status, 200);
  assert.equal(notice.headers.get('cache-control'), 'no-store');
  const warning = await notice.json();
  assert.equal(warning.status, 'pending_school_approval');
  assert.match(warning.text, /待校方核准/);
  assert.match(warning.text, /未經授權.*法律責任/);
  assert.equal((await fetch(base + 'notice?unexpected=1')).status, 404);
  assert.equal((await fetch(base + 'verify')).status, 405);
  assert.equal((await post('verify', fixture, { Origin: 'http://other.invalid' })).status, 403);
  assert.equal((await post('verify', fixture, { 'Content-Type': 'text/plain' })).status, 415);
  assert.equal((await post('verify', { frame: 'FRAME-CANARY', cameraPresent: true, ...fixture })).status, 400);
  assert.equal((await post('verify', { value: 'x'.repeat(4096) })).status, 413);
  const denied = await post('verify', fixture);
  assert.equal(denied.status, 403);
  assert.deepEqual(await denied.json(), { error: 'denied' });
  host.stdin.write('present\n');
  await waitFor('PRESENCE');
  const verified = await post('verify', fixture);
  assert.equal(verified.status, 200);
  const { resetToken } = await verified.json();
  assert.ok(resetToken.length >= 32);
  assert.equal((await post('reset', { resetToken, newPassword: password })).status, 204);
  assert.equal((await post('reset', { resetToken, newPassword: password })).status, 403);
  const malformed = await fetch(base + 'verify', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{'
  });
  assert.equal(malformed.status, 400);
  assert.deepEqual(await malformed.json(), { error: 'invalid_request' });
  const throttled = await post('verify', { ...fixture, ltuCode: 'TEST-LTU2' });
  assert.equal(throttled.status, 429);
  assert.deepEqual(await throttled.json(), { error: 'rate_limited' });
  assert.equal((output + errors).includes(resetToken), false);
});
