/* global JarvisVisualizer */
'use strict';
const jarvis = new JarvisVisualizer(document.getElementById('jarvis'), {
  assetsPath: 'modules/MMM-Jarvis/assets/'
});
window.jarvis = jarvis;
const labels = { idle: 'Đang chờ', listening: 'Đang lắng nghe', thinking: 'Đang suy nghĩ' };
document.querySelectorAll('button[data-state]').forEach(button => {
  button.addEventListener('click', () => {
    jarvis.setState(button.dataset.state);
    document.getElementById('state-label').textContent = labels[button.dataset.state];
    document.querySelectorAll('button[data-state]').forEach(item => {
      item.setAttribute('aria-pressed', String(item === button));
    });
  });
});
document.getElementById('mode').addEventListener('change', event => jarvis.setMode(event.target.value));
window.addEventListener('beforeunload', () => jarvis.destroy());
