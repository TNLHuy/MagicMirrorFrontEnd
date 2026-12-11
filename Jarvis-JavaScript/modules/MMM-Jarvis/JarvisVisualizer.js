/* Standalone DOM controller shared by Electron and MagicMirror². */
(function (global) {
  'use strict';
  const STATES = ['idle', 'listening', 'thinking'];
  const MODES = ['frequency-ring', 'classic-rings', 'arc-reactor', 'sphere-nodes', 'quarter-rings', 'original'];

  class JarvisVisualizer {
    constructor(container, options = {}) {
      if (!container || !global.JarvisVisuals) throw new Error('Load JarvisVisuals.js first and provide a container.');
      this.container = container;
      this.options = { size: 440, mode: 'frequency-ring', state: 'idle', accent: '34, 211, 238', logo: 'logo.png', assetsPath: 'assets/', ...options };
      this.state = { status: 'idle', fftData: new Array(64).fill(0), voiceLine: true, boot: undefined };
      this.destroyed = false;
      this.element = document.createElement('div');
      this.element.className = 'jarvis-visualizer';
      this.element.style.setProperty('--jarvis-size', `${Math.max(80, Math.min(1600, Number(this.options.size) || 440))}px`);
      this.element.style.setProperty('--accent-rgb', this.options.accent);
      this.element.setAttribute('role', 'img');
      this.canvas = document.createElement('canvas');
      this.canvas.className = 'jarvis-canvas';
      this.canvas.setAttribute('aria-hidden', 'true');
      this.phase = document.createElement('div');
      this.phase.className = 'jv-core-phase';
      this.phase.setAttribute('aria-hidden', 'true');
      this.logo = document.createElement('img');
      this.logo.className = 'jarvis-logo';
      this.logo.src = this.options.assetsPath + this.options.logo;
      this.logo.alt = '';
      this.logo.draggable = false;
      this.element.append(this.canvas, this.logo, this.phase);
      container.append(this.element);
      this.setMode(this.options.mode);
      this.setState(this.options.state);
    }

    setState(value) {
      if (!STATES.includes(value)) throw new RangeError(`State must be one of: ${STATES.join(', ')}`);
      if (this.destroyed) return;
      this.currentState = value;
      // In the original app "status=listening" means connecting. Actual listening
      // and thinking both use status=active, with a separate phase decoration.
      this.state.status = value === 'idle' ? 'idle' : 'active';
      this.element.dataset.state = value;
      this.phase.dataset.phase = value;
      this.phase.hidden = value === 'idle';
      this.element.setAttribute('aria-label', `Jarvis: ${value}`);
    }

    setFFT(values) {
      if (!values || typeof values.length !== 'number') throw new TypeError('FFT must be an array of normalized levels (0–1).');
      this.state.fftData = Array.from({ length: 64 }, (_, i) => Math.max(0, Math.min(1, Number(values[i]) || 0)));
    }

    setMode(mode) {
      if (!MODES.includes(mode)) throw new RangeError(`Unknown visualizer: ${mode}`);
      if (this.destroyed) return;
      this.stop?.();
      this.stop = null;
      this.classic?.remove();
      this.classic = null;
      this.canvas.hidden = mode === 'classic-rings';
      this.logo.hidden = mode === 'sphere-nodes';
      this.options.mode = mode;
      if (mode === 'classic-rings') {
        this.startClassic();
      } else if (mode === 'frequency-ring') {
        this.stop = global.JarvisVisuals.startVoice(this.canvas, this.state);
      } else {
        const core = global.JarvisVisuals.makers[mode]();
        this.state.draw = typeof core === 'function' ? core : core.draw;
        if (core.setLogo) core.setLogo(this.logo.src);
        this.stop = global.JarvisVisuals.startCore(this.canvas, this.state);
      }
    }

    startClassic() {
      this.classic = document.createElement('div');
      this.classic.className = 'jarvis-classic';
      for (const [name, file] of [['outer', 'ring2.png'], ['inner', 'ring1.png']]) {
        const img = document.createElement('img');
        img.className = `jarvis-ring jarvis-ring-${name}`;
        img.src = this.options.assetsPath + file;
        img.alt = '';
        img.draggable = false;
        this.classic.append(img);
      }
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 400 400');
      svg.classList.add('jarvis-bars');
      const bars = Array.from({ length: 64 }, (_, i) => {
        const angle = i / 64 * Math.PI * 2;
        const rect = document.createElementNS(svg.namespaceURI, 'rect');
        rect.setAttribute('transform', `translate(${200 + Math.cos(angle) * 180} ${200 + Math.sin(angle) * 180}) rotate(${angle * 180 / Math.PI + 90})`);
        rect.setAttribute('x', '-2.5');
        rect.setAttribute('width', '5');
        rect.setAttribute('rx', '2.5');
        svg.append(rect);
        return rect;
      });
      this.classic.append(svg);
      this.element.prepend(this.classic);
      let id;
      const frame = () => {
        if (!document.hidden) bars.forEach((bar, i) => {
          const value = this.state.status === 'active' ? this.state.fftData[i] : 0;
          const height = 6 + value * 25;
          bar.setAttribute('height', height);
          bar.setAttribute('y', -height / 2);
          bar.setAttribute('opacity', this.state.status === 'active' ? 0.4 + value * 0.6 : 0.1);
        });
        id = requestAnimationFrame(frame);
      };
      frame();
      this.stop = () => cancelAnimationFrame(id);
    }

    destroy() {
      if (this.destroyed) return;
      this.destroyed = true;
      this.stop?.();
      this.element.remove();
    }
  }
  global.JarvisVisualizer = JarvisVisualizer;
})(globalThis);
