const timeLimit = 30_000;
const timeoutMessage = '相機確認已逾時，請重新啟用相機。';
const previewError = '無法顯示相機預覽。請檢查裝置後重新啟用相機。';

export function createCamera(state, {
  mediaDevices = globalThis.navigator?.mediaDevices,
  now = () => performance.now(),
  setTimer = setTimeout,
  clearTimer = clearTimeout,
} = {}) {
  let current;

  function stopPreview(attempt) {
    if (!attempt.tracks) return;
    attempt.video.removeEventListener('error', attempt.onInterruption);
    for (const track of attempt.tracks) {
      track.removeEventListener('ended', attempt.onInterruption);
      track.stop();
    }
    attempt.tracks = undefined;
    attempt.video.srcObject = null;
  }

  function clear() {
    const attempt = current;
    if (!attempt) return;
    current = undefined;
    clearTimer(attempt.timer);
    stopPreview(attempt);
    attempt.canvas.width = 0;
    attempt.canvas.height = 0;
    state.camera = 'idle';
  }

  function fail(message) {
    clear();
    state.error = message;
  }

  function active(attempt) {
    if (!attempt || current !== attempt) return false;
    if (now() < attempt.deadline) return true;
    fail(timeoutMessage);
    return false;
  }

  async function start(video, canvas) {
    if (current) return;
    if (!mediaDevices?.getUserMedia || !video || !canvas) {
      fail('此瀏覽器無法使用相機。請使用支援相機的本機瀏覽器。');
      return;
    }
    const attempt = { video, canvas, deadline: now() + timeLimit };
    current = attempt;
    state.error = '';
    state.camera = 'opening';
    attempt.timer = setTimer(() => {
      if (current === attempt) fail(timeoutMessage);
    }, timeLimit);
    attempt.onInterruption = () => {
      if (current === attempt) fail(previewError);
    };

    try {
      const stream = await mediaDevices.getUserMedia({ video: true, audio: false });
      const tracks = stream.getTracks();
      if (!active(attempt)) {
        for (const track of tracks) track.stop();
        return;
      }
      attempt.tracks = tracks;
      if (!tracks.length || tracks.some(track => track.kind !== 'video' || track.readyState !== 'live')) {
        fail('沒有可用的視訊相機。請檢查裝置後重試。');
        return;
      }
      for (const track of tracks) track.addEventListener('ended', attempt.onInterruption);
      video.addEventListener('error', attempt.onInterruption);
      video.srcObject = stream;
      await video.play();
      if (active(attempt)) state.camera = 'preview';
    } catch (error) {
      if (!active(attempt)) return;
      if (error?.name === 'NotAllowedError') {
        fail('相機權限未授予。請允許本機測試頁面使用相機後重試。');
      } else if (error?.name === 'NotFoundError') {
        fail('找不到相機。請連接可用的相機後重試。');
      } else {
        fail(previewError);
      }
    }
  }

  function capture() {
    const attempt = current;
    if (!active(attempt) || state.camera !== 'preview') return;
    const { video, canvas } = attempt;
    try {
      const { videoWidth, videoHeight } = video;
      const context = canvas.getContext('2d');
      if (!context || video.readyState < 2 || !videoWidth || !videoHeight) {
        fail('目前無法取得相機畫面，請重新啟用相機。');
        return;
      }
      const scale = Math.min(1, 1280 / Math.max(videoWidth, videoHeight));
      canvas.width = Math.max(1, Math.floor(videoWidth * scale));
      canvas.height = Math.max(1, Math.floor(videoHeight * scale));
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      stopPreview(attempt);
      attempt.captured = true;
      state.camera = 'captured';
    } catch {
      fail('無法拍攝相機畫面，請重新啟用相機。');
    }
  }

  function confirm() {
    if (!active(current) || !current.captured) return false;
    clear();
    return true;
  }

  return { start, capture, confirm, clear };
}
