import { createApp, h, onBeforeUnmount, onMounted, reactive, ref, watch } from './vue.mjs';
import { createFlow, initialState } from './flow.mjs';
import { renderFlow } from './view.mjs';

createApp({
  setup() {
    const state = reactive(initialState());
    const flow = createFlow(state);
    const heading = ref(null);
    const media = { video: ref(null), canvas: ref(null), action: ref(null) };
    let countdown;

    function leavePage() {
      document.querySelector('#flow-panel form')?.reset();
      flow.leave();
    }

    function restorePage() {
      if (state.step === 'notice') flow.loadNotice();
    }

    onMounted(() => {
      restorePage();
      countdown = setInterval(flow.tick, 1000);
      window.addEventListener('pagehide', leavePage);
      window.addEventListener('pageshow', restorePage);
    });
    onBeforeUnmount(() => {
      clearInterval(countdown);
      window.removeEventListener('pagehide', leavePage);
      window.removeEventListener('pageshow', restorePage);
      leavePage();
    });
    watch(() => state.step, (current, previous) => {
      if (previous !== 'notice' || document.activeElement?.closest('#flow-panel')) heading.value?.focus();
    }, { flush: 'post' });
    watch(() => state.error, value => {
      if (value && state.step !== 'notice') document.getElementById('flow-error')?.focus();
    }, { flush: 'post' });
    watch(() => state.camera, value => {
      if (value === 'preview' || value === 'captured') media.action.value?.focus();
    }, { flush: 'post' });

    return () => renderFlow(h, state, flow, heading, media);
  },
}).mount('#app');
