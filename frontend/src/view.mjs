const steps = [
  ['card', '學生證資料'], ['presence', '現場確認'],
  ['identity', '身分驗證'], ['password', '設定新密碼'],
];
const titles = {
  notice: '載入測試站', card: '輸入學生證內碼與外碼', presence: '確認本機相機畫面',
  identity: '選擇身分驗證方式', password: '設定新的測試密碼', done: '密碼重設成功',
  locked: '測試站暫時鎖定', expired: '重設授權已失效', unknown: '無法確認重設結果',
};
const cameraStatus = {
  opening: '正在啟用相機。請允許相機權限，或取消。',
  preview: '相機預覽已開啟，可以拍攝一張畫面。',
  captured: '已停止相機。請確認暫存畫面，或取消並清除。',
};

export function renderFlow(h, state, flow, headingRef, mediaRefs = {}) {
  function button(label, action, disabled = false, secondary = false, ref) {
    return h('button', {
      type: action ? 'button' : 'submit', onClick: action, disabled, ref,
      class: secondary ? 'button secondary' : 'button primary',
    }, label);
  }

  function field(id, label, key, attributes = {}) {
    return h('div', { class: 'field', key: id }, [
      h('label', { for: id }, label),
      h('input', {
        id, required: true, autocomplete: 'off', disabled: state.busy, value: state[key],
        onInput: event => { state[key] = event.target.value; },
        ...attributes,
      }),
    ]);
  }

  function form(action, children, label, showCancel = true) {
    return h('form', {
      autocomplete: 'off', novalidate: true, 'aria-busy': state.busy,
      onSubmit: event => {
        event.preventDefault();
        action();
      },
    }, [
      ...children,
      h('div', { class: 'actions' }, [
        button(label, null, state.busy),
        showCancel ? button('取消並清除', flow.restart, false, true) : null,
      ]),
    ]);
  }

  function identity() {
    const choices = [['birthDate', '出生日期'], ['ltuCode', 'LTU 識別碼']];
    return form(flow.verify, [
      h('p', null, '身分資料只用於核對。送出前，請操作員在本機後端主控台輸入 present，並在 30 秒內送出。'),
      h('fieldset', { disabled: state.busy, class: 'identity-options' }, [
        h('legend', null, '驗證方式（擇一）'),
        h('div', { class: 'choice-grid' }, choices.map(([value, label]) =>
          h('label', { class: 'choice', key: value }, [
            h('input', {
              type: 'radio', name: 'factor', value, checked: state.factor === value,
              onChange: () => flow.selectFactor(value),
            }),
            label,
          ]))),
      ]),
      state.factor === 'birthDate'
        ? field('identity-birth', '出生日期', 'factorValue', { type: 'date' })
        : state.factor === 'ltuCode'
          ? field('identity-ltu', 'LTU 識別碼', 'factorValue', { maxlength: 128, spellcheck: false })
          : null,
    ], '驗證身分');
  }

  function presence() {
    const { video, canvas, action } = mediaRefs;
    const open = () => flow.openCamera(video?.value, canvas?.value);
    const cameraButtons = {
      idle: ['啟用相機', open],
      opening: ['相機啟用中', open],
      preview: ['拍攝一張畫面', flow.captureCamera],
      captured: ['確認畫面，繼續身分驗證', flow.continueFromPresence],
    };
    const [label, onClick] = cameraButtons[state.camera];
    return [
      h('aside', { class: 'notice', 'aria-labelledby': 'legal-title' }, [
        h('h3', { id: 'legal-title' }, '法律責任警語草案 · 待校方核准'),
        h('p', null, state.notice),
      ]),
      h('p', { id: 'camera-help' }, '啟用相機後，請在 30 秒內拍攝並確認一張畫面。畫面只供本頁確認，操作結束即清除。'),
      h('video', {
        ref: video, class: 'camera-media', muted: true, playsinline: true,
        hidden: state.camera !== 'preview', 'aria-label': '本機相機即時預覽',
      }),
      h('canvas', {
        ref: canvas, class: 'camera-media', width: 0, height: 0,
        hidden: state.camera !== 'captured', role: 'img', 'aria-label': '待確認的本機暫存畫面',
      }),
      h('p', null, [
        '此步驟只確認畫面。送出身分資料前仍須由操作員在本機後端主控台輸入 ',
        h('code', null, 'present'),
        '，建立一次性的測試在場確認。',
      ]),
      h('div', { class: 'actions', 'aria-describedby': 'camera-help' }, [
        button(label, onClick, state.camera === 'opening', false, action),
        button('取消並清除', flow.restart, false, true),
      ]),
    ];
  }

  let content;
  switch (state.step) {
    case 'notice':
      content = state.busy ? null : button('重新載入警語', flow.loadNotice);
      break;
    case 'card':
      content = form(flow.continueFromCard, [
        h('p', null, '請輸入兩個合成測試碼。'),
        field('card-a', '學生證內碼', 'cardCodeA', { maxlength: 128, spellcheck: false }),
        field('card-b', '學生證外碼', 'cardCodeB', { maxlength: 128, spellcheck: false }),
      ], '繼續至現場確認');
      break;
    case 'presence':
      content = presence();
      break;
    case 'identity':
      content = identity();
      break;
    case 'password':
      content = form(flow.reset, [
        h('p', { id: 'password-help' }, '請自選 12 至 128 個字元的新密碼，並再次輸入確認。請使用測試專用密碼。'),
        field('new-password', '新密碼', 'password', {
          type: 'password', autocomplete: 'new-password',
          minlength: 12, maxlength: 128, 'aria-describedby': 'password-help',
        }),
        field('confirm-password', '再次輸入新密碼', 'confirmation', {
          type: 'password', autocomplete: 'new-password', maxlength: 128,
        }),
      ], '重設測試密碼', !state.busy);
      break;
    case 'locked':
      content = [
        h('p', null, state.remaining > 0
          ? `請等待 ${state.remaining} 秒後重新開始。`
          : '等待時間已結束，可以重新開始。'),
        button('重新開始', flow.restart, state.remaining > 0),
      ];
      break;
    case 'done':
      content = [
        h('p', null, '測試帳號的新密碼已設定。'),
        button('開始下一次測試', flow.restart),
      ];
      break;
    case 'expired':
      content = [
        h('p', null, '請重新輸入測試雙碼，並再次完成在場與身分驗證以取得授權。'),
        button('重新開始', flow.restart),
      ];
      break;
    case 'unknown':
      content = [
        h('p', null, '測試站未回覆重設結果。請操作員確認狀態，再決定是否重新驗證。'),
        button('返回起點', flow.restart),
      ];
      break;
  }

  const active = steps.findIndex(([key]) => key === state.step);
  const completed = state.step === 'done' ? steps.length : active;
  const status = state.busy ? '測試站處理中，請稍候。'
    : state.step === 'locked' && state.remaining === 0 ? '現在可以重新開始。'
      : state.step === 'presence' ? cameraStatus[state.camera] : '';
  return h('div', { class: 'layout' }, [
    h('aside', { class: 'progress', 'aria-label': '重設步驟' }, [
      h('h2', { class: 'progress-title' }, '重設步驟'),
      h('ol', null, steps.map(([key, text], index) =>
        h('li', {
          key, 'aria-current': key === state.step ? 'step' : undefined,
          class: index < completed ? 'complete' : undefined,
        }, [
          h('span', { 'aria-hidden': 'true', class: 'step-number' }, String(index + 1)),
          text,
          index < completed ? h('span', { class: 'sr-only' }, '（已完成）') : null,
        ]))),
    ]),
    h('section', { class: 'panel', id: 'flow-panel', 'aria-labelledby': 'flow-heading' }, [
      h('h2', { id: 'flow-heading', tabindex: -1, ref: headingRef }, titles[state.step]),
      h('p', {
        id: 'flow-error', role: 'alert', tabindex: -1,
        class: state.error ? 'message error' : 'sr-only',
      }, state.error),
      h('p', {
        role: 'status', class: status ? 'message loading' : 'sr-only',
      }, status),
      content,
    ]),
  ]);
}
