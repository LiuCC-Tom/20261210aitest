import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFlow, initialState } from '../frontend/src/flow.mjs';
import { fakeCamera } from './camera-fixture.mjs';

function setup(overrides) {
  const device = fakeCamera(overrides);
  const state = {
    ...initialState(), step: 'presence', notice: '警語草案',
    cardCodeA: 'TEST-A1', cardCodeB: 'TEST-B1',
  };
  const requests = [];
  const flow = createFlow(state, {
    camera: device.options,
    async fetch(url, init) {
      requests.push([url, JSON.parse(init.body)]);
      return Response.json({ resetToken: 'test-grant' });
    },
  });
  return { ...device, state, flow, requests, open: () => flow.openCamera?.(device.video, device.canvas) };
}

function assertCleared(session) {
  assert.equal(session.video.srcObject, null);
  assert.equal(session.canvas.width, 0);
  assert.equal(session.canvas.height, 0);
  assert.ok(session.tracks.every(track => track.stops === 1 && track.readyState === 'ended'));
}

test('TC-014 權限拒絕及無裝置時顯示錯誤且無法繞過在場步驟', async () => {
  for (const code of ['NotAllowedError', 'NotFoundError']) {
    const session = setup({ getStream() { throw new DOMException('test-only', code); } });
    const { state, flow, requests } = session;
    flow.continueFromPresence();
    assert.equal(state.step, 'presence', '相機未確認不能跳至身分步驟');
    await session.open();
    assert.match(state.error, /相機/);
    assert.equal(state.camera, 'idle');
    flow.continueFromPresence();
    await flow.verify();
    assert.equal(state.step, 'presence');
    assert.deepEqual(requests, []);
  }
});

test('TC-014 缺少相機 API 時提供可讀錯誤且無法繼續', async () => {
  const state = { ...initialState(), step: 'presence' };
  const flow = createFlow(state, { camera: { mediaDevices: null } });
  const { video, canvas } = fakeCamera();
  await flow.openCamera?.(video, canvas);
  assert.match(state.error, /相機/);
  flow.continueFromPresence();
  assert.equal(state.step, 'presence');
});

test('TC-014 只請求純視訊，僅繪製一張待確認畫面，確認即清除', async () => {
  const session = setup();
  const { state, flow, calls, video, canvas, stream, draws, tracks } = session;
  await session.open();
  assert.deepEqual(calls, [{ video: true, audio: false }]);
  assert.equal(state.camera, 'preview');
  assert.equal(video.srcObject, stream);
  flow.continueFromPresence();
  assert.equal(state.step, 'presence');
  flow.captureCamera?.();
  flow.captureCamera?.();
  await session.open();
  assert.equal(calls.length, 1);
  assert.equal(state.camera, 'captured');
  assert.deepEqual(draws, [[video, 0, 0, 640, 480]]);
  assert.equal(canvas.width, 640);
  assert.equal(canvas.height, 480);
  assert.ok(tracks.every(track => track.stops === 1));
  assert.equal(video.srcObject, null);
  flow.continueFromPresence();
  assert.equal(state.step, 'identity');
  assertCleared(session);
});

test('TC-014 繪製畫面未匯出及寫入儲存，也未進入驗證 API 負載', async t => {
  const session = setup();
  const { flow, state, canvas, requests, draws } = session;
  const violations = [];
  const forbidden = name => () => { violations.push(name); };
  canvas.toDataURL = forbidden('toDataURL');
  canvas.toBlob = forbidden('toBlob');
  const originals = new Map();
  for (const key of ['localStorage', 'sessionStorage', 'indexedDB', 'caches']) {
    originals.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, {
      configurable: true, get() { violations.push(key); return {}; },
    });
  }
  t.after(() => {
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });

  await session.open();
  flow.captureCamera?.();
  assert.equal(draws.length, 1, '隱私檢查需實際繪製一張畫面');
  assert.deepEqual(requests, []);
  flow.continueFromPresence();
  flow.selectFactor('ltuCode');
  state.factorValue = 'TEST-LTU1';
  await flow.verify();
  assert.deepEqual(requests, [['/api/v1/verify', {
    cardCodeA: 'TEST-A1', cardCodeB: 'TEST-B1', ltuCode: 'TEST-LTU1',
  }]]);
  assert.deepEqual(violations, []);
});

test('TC-014 錄影預覽中取消立即釋放所有媒體軌', async () => {
  const session = setup();
  await session.open();
  session.flow.restart();
  assertCleared(session);
  assert.equal(session.state.step, 'card');
});

test('TC-014 已拍攝時離頁立即清除 Canvas', async () => {
  const session = setup();
  await session.open();
  session.flow.captureCamera?.();
  assert.ok(session.canvas.width > 0);
  session.flow.leave();
  assertCleared(session);
  assert.equal(session.state.step, 'card');
});

for (const stage of ['預覽', '已拍攝']) {
  test(`TC-014 ${stage}畫面逾時後清除並阻止繼續`, async () => {
    const session = setup();
    await session.open();
    if (stage === '已拍攝') session.flow.captureCamera?.();
    session.advance(30_000);
    assertCleared(session);
    assert.match(session.state.error, /逾時/);
    session.flow.continueFromPresence();
    assert.equal(session.state.step, 'presence');
  });
}

for (const end of ['取消', '逾時']) {
  test(`TC-014 相機權限未決時${end}仍停止其後到達的媒體軌`, async () => {
    const pending = Promise.withResolvers();
    const session = setup({ getStream: () => pending.promise });
    const start = session.open();
    assert.equal(session.state.camera, 'opening');
    if (end === '取消') session.flow.restart();
    else session.advance(30_000);
    pending.resolve(session.stream);
    await start;
    assertCleared(session);
    assert.equal(session.state.camera, 'idle');
  });
}

test('TC-014 預覽播放失敗時立即停止所有媒體軌', async () => {
  const session = setup({ video: { play: async () => { throw new Error('test'); } } });
  await session.open();
  assertCleared(session);
  assert.match(session.state.error, /相機/);
});

test('TC-014 預覽期間媒體軌中斷會停止所有軌並阻止繼續', async () => {
  const session = setup();
  await session.open();
  session.tracks[0].dispatchEvent(new Event('ended'));
  assertCleared(session);
  assert.match(session.state.error, /相機/);
  session.flow.continueFromPresence();
  assert.equal(session.state.step, 'presence');
});

test('TC-014 拍攝失敗會清除部分畫面與媒體軌', async () => {
  const session = setup({ canvas: { getContext: () => ({
    drawImage() { throw new Error('test'); },
  }) } });
  await session.open();
  session.flow.captureCamera?.();
  assertCleared(session);
  assert.match(session.state.error, /畫面/);
  session.flow.continueFromPresence();
  assert.equal(session.state.step, 'presence');
});
