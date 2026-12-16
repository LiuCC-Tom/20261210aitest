export function fakeCamera(overrides = {}) {
  const tracks = Array.from({ length: 2 }, () => Object.assign(new EventTarget(), {
    kind: 'video',
    readyState: 'live',
    stops: 0,
    stop() { this.stops++; this.readyState = 'ended'; },
  }));
  const stream = { getTracks: () => tracks };
  const calls = [];
  const draws = [];
  const video = Object.assign(new EventTarget(), {
    srcObject: null, videoWidth: 640, videoHeight: 480, readyState: 2,
    play: async () => {},
  }, overrides.video);
  const canvas = {
    width: 0, height: 0,
    getContext: () => ({ drawImage: (...args) => draws.push(args) }),
    ...overrides.canvas,
  };
  let time = 0;
  let nextTimer = 0;
  const timers = new Map();
  const options = {
    mediaDevices: {
      async getUserMedia(constraints) {
        calls.push(constraints);
        return overrides.getStream ? overrides.getStream(stream) : stream;
      },
    },
    now: () => time,
    setTimer: (callback, delay) => {
      const id = ++nextTimer;
      timers.set(id, { callback, deadline: time + delay });
      return id;
    },
    clearTimer: id => timers.delete(id),
  };
  function advance(milliseconds) {
    time += milliseconds;
    for (const [id, timer] of timers) {
      if (timer.deadline <= time) {
        timers.delete(id);
        timer.callback();
      }
    }
  }
  return { tracks, stream, calls, draws, video, canvas, options, advance };
}
