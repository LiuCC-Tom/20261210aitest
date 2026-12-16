import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFlow, initialState } from '../frontend/src/flow.mjs';
import { renderFlow } from '../frontend/src/view.mjs';

// 以公開渲染介面檢查節點語意與事件，無須瀏覽器或畫面快照。
const h = (tag, props, children) => ({ tag, props: props ?? {}, children });
function nodes(tree) {
  if (Array.isArray(tree)) return tree.flatMap(nodes);
  if (!tree || typeof tree !== 'object') return [];
  return [tree, ...nodes(tree.children)];
}
function copy(tree) {
  if (Array.isArray(tree)) return tree.map(copy).join(' ');
  if (typeof tree === 'string') return tree;
  return tree ? copy(tree.children) : '';
}

function setup(step) {
  const state = {
    ...initialState(), step,
    notice: '僅限學生本人操作。未經授權使用他人學生證可能須負法律責任。',
  };
  const flow = createFlow(state);
  const view = () => renderFlow(h, state, flow);
  const find = (tag, props = {}) => nodes(view()).find(node =>
    node.tag === tag && Object.entries(props).every(([key, value]) => node.props[key] === value));
  return { state, flow, view, find };
}

test('TC-013 內外碼有個別標籤，使用原生表單提交前往在場說明', () => {
  const { state, find, view } = setup('card');
  assert.match(copy(find('label', { for: 'card-a' })), /內碼/);
  assert.match(copy(find('label', { for: 'card-b' })), /外碼/);
  assert.ok(find('li', { 'aria-current': 'step' }));
  find('input', { id: 'card-a' }).props.onInput({ target: { value: 'TEST-A1' } });
  find('input', { id: 'card-b' }).props.onInput({ target: { value: 'TEST-B1' } });
  let prevented = false;
  find('form').props.onSubmit({ preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(state.step, 'presence');
  assert.match(copy(view()), /草案.*待校方核准/);
  assert.match(copy(view()), /法律責任/);
  assert.match(copy(view()), /present/);
  assert.equal(find('input'), undefined);
  assert.equal(find('video').props.hidden, true);
});

test('TC-014 相機狀態可辨識，只有拍攝後才提供確認按鈕', () => {
  const { state, find, view } = setup('presence');
  assert.match(copy(view()), /啟用相機/);
  assert.doesNotMatch(copy(view()), /確認畫面，繼續/);
  state.camera = 'opening';
  assert.match(copy(find('p', { role: 'status' })), /相機/);
  assert.equal(find('button', { disabled: true }).props.disabled, true);
  state.camera = 'preview';
  assert.match(copy(view()), /拍攝一張畫面/);
  assert.equal(find('video').props.hidden, false);
  state.camera = 'captured';
  assert.match(copy(view()), /確認畫面，繼續/);
  assert.equal(find('video').props.hidden, true);
  assert.equal(find('canvas', { role: 'img' }).props.hidden, false);
  state.camera = 'idle';
  state.error = '無法開啟相機。';
  assert.match(copy(find('p', { role: 'alert' })), /相機/);
});

test('TC-013 以原生單選群組控制身分資料欄，切換後移除先前輸入', () => {
  const { state, find } = setup('identity');
  assert.match(copy(find('legend')), /驗證方式/);
  const choose = value => find('input', { type: 'radio', value }).props.onChange();
  choose('birthDate');
  find('input', { type: 'date' }).props.onInput({ target: { value: '2000-01-01' } });
  assert.equal(state.factorValue, '2000-01-01');
  choose('ltuCode');
  assert.equal(find('input', { type: 'date' }), undefined);
  assert.equal(find('input', { id: 'identity-ltu' }).props.value, '');
});

test('TC-013 密碼與確認為遮罩欄位，等待中有即時狀態和防重送', () => {
  const { state, find } = setup('password');
  assert.equal(find('input', { id: 'new-password' }).props.type, 'password');
  assert.equal(find('input', { id: 'confirm-password' }).props.type, 'password');
  assert.equal(find('form').props.autocomplete, 'off');
  state.busy = true;
  assert.equal(find('button', { type: 'submit' }).props.disabled, true);
  assert.match(copy(find('p', { role: 'status' })), /處理/);
  assert.equal(find('input', { id: 'new-password' }).props.disabled, true);
});

test('TC-013 提供可讀的錯誤與鎖定狀態，成功後無敏感欄位', () => {
  const { state, find, view } = setup('card');
  state.error = '請輸入合成學生證的內碼及外碼。';
  assert.match(copy(find('p', { role: 'alert' })), /內碼及外碼/);
  state.step = 'locked';
  state.remaining = 12;
  assert.match(copy(view()), /12.*秒/);
  assert.equal(find('button', { type: 'button' }).props.disabled, true);
  state.remaining = 0;
  assert.equal(find('button', { type: 'button' }).props.disabled, false);
  state.step = 'done';
  assert.match(copy(view()), /密碼重設成功/);
  assert.equal(find('input'), undefined);
});
