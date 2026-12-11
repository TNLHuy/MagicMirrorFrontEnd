/* global Module, JarvisVisualizer */
Module.register('MMM-Jarvis', {
  defaults: {
    size: 440,
    mode: 'frequency-ring',
    state: 'idle',
    accent: '34, 211, 238',
    logo: 'logo.png'
  },
  getScripts() { return [this.file('JarvisVisuals.js'), this.file('JarvisVisualizer.js')]; },
  getStyles() { return [this.file('MMM-Jarvis.css'), this.file('phase.css')]; },
  start() { this.jarvisState = this.config.state; },
  getDom() {
    this.visualizer?.destroy();
    this.wrapper = document.createElement('div');
    // MagicMirror inserts the returned DOM later. Start canvas sizing only once
    // the element is attached, using DOM_OBJECTS_CREATED below.
    return this.wrapper;
  },
  mountVisualizer() {
    if (!this.wrapper?.isConnected || this.visualizer?.element?.isConnected) return;
    this.visualizer?.destroy();
    this.visualizer = new JarvisVisualizer(this.wrapper, {
      ...this.config, state: this.jarvisState, assetsPath: this.file('assets/')
    });
  },
  notificationReceived(notification, payload) {
    if (notification === 'DOM_OBJECTS_CREATED') this.mountVisualizer();
    if (payload?.identifier && payload.identifier !== this.identifier) return;
    if (notification === 'JARVIS_STATE') {
      const state = typeof payload === 'string' ? payload : payload?.state;
      if (!['idle', 'listening', 'thinking'].includes(state)) return;
      this.jarvisState = state;
      this.visualizer?.setState(state);
    }
    if (notification === 'JARVIS_FFT') {
      const values = Array.isArray(payload) ? payload : payload?.values;
      if (values && typeof values.length === 'number') this.visualizer?.setFFT(values);
    }
  },
  suspend() { this.visualizer?.destroy(); this.visualizer = null; },
  resume() { this.mountVisualizer(); }
});
