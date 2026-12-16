import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFlow, initialState } from '../frontend/src/flow.mjs';
import { fakeCamera } from './camera-fixture.mjs';

const notice = { status: 'pending_school_approval', text: '警語草案（待校方核准）：未經授權操作可能須負法律責任。' };
const card = { cardCodeA: 'TEST-A1', cardCodeB: 'TEST-B1' };
const password = 'Synthetic-pass-A!';
const json = (body, status = 200) => Response.json(body, { status });

function setup(options = {}) {
  const state = initialState();
  const calls = [];
  const fetch = async (url, init) => {
    calls.push({ url, init, body: init.body && JSON.parse(init.body) });
    if (url.endsWith('/notice')) return options.notice?.() ?? json(notice);
    if (url.endsWith('/verify')) return options.verify?.() ?? json({ resetToken: 'synthetic-grant' });
    if (url.endsWith('/reset')) return options.reset?.() ?? new Response(null, { status: 204 });
    throw new Error('非預期的測試路徑');
  };
  const device = fakeCamera();
  const flow = createFlow(state, { fetch, now: options.now, camera: device.options });
  return { state, flow, calls, device };
}

async function identity(session, method = 'birthDate') {
  const { state, flow, device } = session;
  await flow.loadNotice();
  Object.assign(state, card);
  flow.continueFromCard();
  assert.equal(state.step, 'presence');
  await flow.openCamera(device.video, device.canvas);
  flow.captureCamera();
  flow.continueFromPresence();
  assert.equal(state.step, 'identity');
  flow.selectFactor(method);
  state.factorValue = method === 'birthDate' ? '2000-01-01' : 'TEST-LTU1';
}

test('TC-011 警語待核狀態確認後才開啟卡片步驟，並可重試', async () => {
  let response = json({ status: 'other', text: '其他狀態' });
  const { state, flow } = setup({ notice: () => response });
  assert.equal(state.step, 'notice');
  await flow.loadNotice();
  assert.equal(state.step, 'notice');
  assert.ok(state.error);
  response = json(notice);
  await flow.loadNotice();
  assert.equal(state.step, 'card');
  assert.equal(state.notice, notice.text);
});

for (const [factor, value] of [['birthDate', '2000-01-01'], ['ltuCode', 'TEST-LTU1']]) {
  test(`TC-011 ${factor} 只在後端授權後可送出選擇的密碼`, async () => {
    const session = setup();
    const { state, flow, calls } = session;
    await identity(session, factor);
    assert.equal(calls.length, 1);
    await flow.reset();
    assert.equal(calls.length, 1);
    await flow.verify();
    assert.deepEqual(calls[1].body, { ...card, [factor]: value });
    assert.equal(calls[1].init.credentials, 'omit');
    assert.equal(calls[1].init.cache, 'no-store');
    assert.equal(state.step, 'password');
    assert.equal(state.cardCodeA + state.cardCodeB + state.factorValue, '');
    state.password = password;
    state.confirmation = password + 'x';
    await flow.reset();
    assert.equal(calls.length, 2);
    assert.ok(state.error);
    state.password = password;
    state.confirmation = password;
    await flow.reset();
    assert.deepEqual(calls[2].body, { resetToken: 'synthetic-grant', newPassword: password });
    assert.equal(state.step, 'done');
    assert.equal(state.password + state.confirmation, '');
  });
}

test('TC-011 切換因子清除舊值，403 顯示共用錯誤並清除卡碼及因子', async () => {
  const session = setup({ verify: () => json({ error: 'raw-response-secret' }, 403) });
  const { state, flow } = session;
  await identity(session);
  flow.selectFactor('ltuCode');
  assert.equal(state.factorValue, '');
  state.factorValue = 'TEST-LTU1';
  await flow.verify();
  assert.equal(state.step, 'card');
  assert.match(state.error, /卡碼.*在場/);
  assert.equal(state.error.includes('raw-response-secret'), false);
  assert.equal(state.cardCodeA + state.cardCodeB + state.factorValue, '');
});

test('TC-011 只接受有效授權回應', async () => {
  const session = setup({ verify: () => json({ resetToken: '' }) });
  await identity(session);
  await session.flow.verify();
  assert.equal(session.state.step, 'card');
  assert.ok(session.state.error);
});

test('TC-011 429 鎖定後清除值，倒數完成才允許重新開始', async () => {
  let now = 100;
  const session = setup({ verify: () => json({ error: 'rate_limited' }, 429), now: () => now });
  const { state, flow, calls } = session;
  await identity(session);
  await flow.verify();
  assert.equal(state.step, 'locked');
  assert.equal(state.cardCodeA + state.cardCodeB + state.factorValue, '');
  flow.restart();
  await flow.verify();
  assert.equal(calls.length, 2);
  assert.equal(state.step, 'locked');
  now += 59_999;
  flow.tick();
  assert.equal(state.remaining, 1);
  now += 1;
  flow.tick();
  assert.equal(state.step, 'locked');
  assert.equal(state.remaining, 0);
  flow.restart();
  assert.equal(state.step, 'card');
});

test('TC-011 等待中禁止重送，取消後忽略晚到的授權', async () => {
  let complete;
  const session = setup({ verify: () => new Promise(resolve => { complete = resolve; }) });
  const { state, flow, calls } = session;
  await identity(session);
  const pending = flow.verify();
  assert.equal(state.busy, true);
  await flow.verify();
  assert.equal(calls.length, 2);
  flow.restart();
  assert.equal(calls[1].init.signal.aborted, true);
  complete(json({ resetToken: 'late-grant' }));
  await pending;
  assert.equal(state.step, 'card');
  assert.equal(state.busy, false);
  assert.equal(state.cardCodeA + state.cardCodeB + state.factorValue, '');
});

for (const [failure, expected] of [
  [() => json({ error: 'denied' }, 403), 'expired'],
  [() => { throw new Error('模擬連線中斷'); }, 'unknown'],
]) {
  test(`TC-011 重設失敗進入 ${expected} 並清除密碼與授權`, async () => {
    const session = setup({ reset: failure });
    const { state, flow, calls } = session;
    await identity(session);
    await flow.verify();
    state.password = state.confirmation = password;
    await flow.reset();
    await flow.reset();
    assert.equal(calls.length, 3);
    assert.equal(state.step, expected);
    assert.equal(state.password + state.confirmation, '');
  });
}

test('TC-011 離頁時清除記憶體，返回時須重新驗證', async () => {
  const session = setup();
  const { state, flow, calls } = session;
  await identity(session);
  await flow.verify();
  state.password = state.confirmation = password;
  flow.leave();
  await flow.reset();
  assert.equal(calls.length, 2);
  assert.equal(state.step, 'card');
  assert.equal(state.password + state.confirmation, '');
});
