import { createCamera } from './camera.mjs';

const rejectedVerification = '驗證未通過。請重新檢查卡碼與身分資料，並請操作員再次確認在場。';
const disconnected = '目前無法取得測試站的回應。請確認本機服務已啟動，再試一次。';

export function initialState() {
  return {
    step: 'notice', notice: '', error: '', busy: false, remaining: 0, camera: 'idle',
    cardCodeA: '', cardCodeB: '', factor: '', factorValue: '',
    password: '', confirmation: '',
  };
}

export function createFlow(state, { fetch: send = globalThis.fetch, now = Date.now, camera } = {}) {
  const presenceCamera = createCamera(state, camera);
  let request;
  let resetToken = '';
  let lockedUntil = 0;

  function clearCredentials() {
    Object.assign(state, {
      cardCodeA: '', cardCodeB: '', factor: '', factorValue: '', password: '', confirmation: '',
    });
    resetToken = '';
  }

  function show(step, error = '') {
    state.step = step;
    state.error = error;
  }

  async function run(path, body, handle, onConnectionFailure) {
    const controller = new AbortController();
    request = controller;
    state.busy = true;
    state.error = '';
    const current = () => request === controller;
    try {
      const options = {
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10_000)]),
        cache: 'no-store', credentials: 'omit', redirect: 'error',
      };
      if (body) Object.assign(options, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      });
      const response = await send('/api/v1/' + path, options);
      if (!current()) return;
      if (response.status === 429) {
        clearCredentials();
        lockedUntil = now() + 60_000;
        tick();
        show('locked');
        return;
      }
      const value = response.status === 200 ? await response.json() : null;
      if (current()) handle(response.status, value);
    } catch {
      if (current()) onConnectionFailure();
    } finally {
      if (current()) {
        request = undefined;
        state.busy = false;
      }
    }
  }

  function loadNotice() {
    if (state.step !== 'notice' || state.busy) return;
    return run('notice', null, (status, value) => {
      if (status === 200 && value?.status === 'pending_school_approval'
          && typeof value.text === 'string' && value.text.trim()) {
        state.notice = value.text;
        show('card');
      } else {
        show('notice', '目前無法取得待校方核准的警語。請確認測試服務後重試。');
      }
    }, () => show('notice', disconnected));
  }

  function continueFromCard() {
    if (state.step !== 'card') return;
    if (!state.cardCodeA.trim() || !state.cardCodeB.trim()) {
      state.error = '請輸入合成學生證的內碼及外碼。';
      return;
    }
    show('presence');
  }

  function openCamera(video, canvas) {
    if (state.step === 'presence') return presenceCamera.start(video, canvas);
  }

  function captureCamera() {
    if (state.step === 'presence') presenceCamera.capture();
  }

  function continueFromPresence() {
    if (state.step === 'presence' && presenceCamera.confirm()) show('identity');
  }

  function selectFactor(factor) {
    if (state.step !== 'identity' || state.busy || state.factor === factor
        || !['birthDate', 'ltuCode'].includes(factor)) return;
    state.factor = factor;
    state.factorValue = '';
    state.error = '';
  }

  function verify() {
    if (state.step !== 'identity' || state.busy) return;
    if (!state.factor || !state.factorValue.trim()) {
      state.error = '請選擇並輸入一種身分驗證資料。';
      return;
    }
    const payload = {
      cardCodeA: state.cardCodeA.trim(), cardCodeB: state.cardCodeB.trim(),
      [state.factor]: state.factorValue.trim(),
    };
    return run('verify', payload, (status, value) => {
      clearCredentials();
      if (status === 200 && typeof value?.resetToken === 'string' && value.resetToken.trim()) {
        resetToken = value.resetToken;
        show('password');
      } else {
        show('card', status === 403 ? rejectedVerification : '無法完成驗證，請重新操作。');
      }
    }, () => {
      clearCredentials();
      show('card', disconnected);
    });
  }

  function reset() {
    if (state.step !== 'password' || state.busy || !resetToken) return;
    if (!state.password.trim() || state.password.length < 12 || state.password.length > 128) {
      state.error = '請輸入 12 至 128 個字元的新密碼，且不可全為空白。';
      return;
    }
    if (state.password !== state.confirmation) {
      state.error = '兩次輸入的新密碼不一致。';
      return;
    }
    const payload = { resetToken, newPassword: state.password };
    state.password = '';
    state.confirmation = '';
    return run('reset', payload, (status) => {
      if (status === 400) {
        state.error = '測試站拒絕此密碼格式，請重新輸入。';
        return;
      }
      clearCredentials();
      show(status === 204 ? 'done' : status === 403 ? 'expired' : 'unknown');
    }, () => {
      clearCredentials();
      show('unknown');
    });
  }

  function tick() {
    state.remaining = Math.max(0, Math.ceil((lockedUntil - now()) / 1000));
  }

  function restart() {
    if (state.step === 'locked' && state.remaining > 0) return;
    leave();
  }

  function leave() {
    presenceCamera.clear();
    request?.abort();
    request = undefined;
    state.busy = false;
    clearCredentials();
    tick();
    show(state.remaining > 0 ? 'locked' : state.notice ? 'card' : 'notice');
  }

  return {
    loadNotice, continueFromCard, openCamera, captureCamera, continueFromPresence,
    selectFactor, verify, reset, tick, restart, leave,
  };
}
