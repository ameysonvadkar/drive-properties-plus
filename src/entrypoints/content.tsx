import { render } from 'preact';
import { App } from '../content/ui/App';
import styles from '../content/ui/styles.css?inline';

export default defineContentScript({
  matches: ['https://drive.google.com/*'],
  runAt: 'document_idle',
  async main(ctx) {
    const ui = await createIntegratedUi(ctx, {
      position: 'inline',
      anchor: 'body',
      onMount(container) {
        const shadow = container.attachShadow({ mode: 'open' });
        const styleEl = document.createElement('style');
        styleEl.textContent = styles;
        shadow.appendChild(styleEl);

        const mountPoint = document.createElement('div');
        shadow.appendChild(mountPoint);
        render(<App />, mountPoint);
        return mountPoint;
      },
      onRemove(mountPoint) {
        if (mountPoint) {
          render(null, mountPoint);
        }
      },
    });

    ui.mount();
  },
});
