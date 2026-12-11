const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const modulePath = path.join(root, 'modules', 'MMM-Jarvis');
function check(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules') continue;
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) check(file);
    else if (/\.(js|cjs)$/.test(file)) execFileSync(process.execPath, ['--check', file]);
    else assert(!/\.tsx?$/.test(file), 'Deliverable must contain no TypeScript');
  }
}
check(root);
// Exercise all ported drawing paths with a small Canvas/DOM harness, including
// state changes, spectrum input, renderer disposal and MagicMirror lifecycle.
let nextId = 0;
const frames = new Map();
const listeners = new Map();
let drawCalls = 0;
const ctx = new Proxy({}, { get(target, key) {
  if (key === 'createRadialGradient' || key === 'createLinearGradient') return () => ({ addColorStop() {} });
  if (key === 'getImageData') return () => ({ data: new Uint8ClampedArray(300 * 84 * 4) });
  return target[key] || (() => { drawCalls++; });
}, set(target, key, value) { target[key] = value; return true; } });
class Element {
  constructor() { this.children = []; this.dataset = {}; this.style = { setProperty() {} }; this.classList = { add() {} }; this.offsetWidth = 580; this.isConnected = false; }
  append(...items) { items.forEach(item => { item.parent = this; item.isConnected = this.isConnected; this.children.push(item); }); }
  prepend(item) { this.append(item); }
  remove() { this.isConnected = false; if (this.parent) this.parent.children = this.parent.children.filter(item => item !== this); }
  setAttribute(key, value) { this[key] = value; }
  getContext() { return ctx; }
}
const context = {
  console, Float32Array, Uint8ClampedArray, Math, performance,
  document: { hidden: false, createElement: () => new Element(), createElementNS: () => new Element() },
  getComputedStyle: () => ({ getPropertyValue: () => '34, 211, 238' }),
  requestAnimationFrame: callback => { const id = ++nextId; frames.set(id, callback); return id; },
  cancelAnimationFrame: id => frames.delete(id),
  ResizeObserver: class { observe() {} disconnect() {} },
  Image: class { constructor() { this.width = 300; this.height = 84; } set src(value) { this.onload?.(); } },
  matchMedia: () => ({ matches: false }),
  addEventListener: (name, fn) => { if (!listeners.has(name)) listeners.set(name, new Set()); listeners.get(name).add(fn); },
  removeEventListener: (name, fn) => listeners.get(name)?.delete(fn)
};
context.window = context;
vm.createContext(context);
for (const file of ['JarvisVisuals.js', 'JarvisVisualizer.js']) vm.runInContext(fs.readFileSync(path.join(modulePath, file), 'utf8'), context);
const container = new Element(); container.isConnected = true;
vm.runInContext('globalThis.createVisualizer = container => new JarvisVisualizer(container)', context);
const jarvis = context.createVisualizer(container);
for (const mode of ['frequency-ring','classic-rings','arc-reactor','sphere-nodes','quarter-rings','original']) {
  jarvis.setMode(mode);
  for (const state of ['idle','listening','thinking']) {
    jarvis.setState(state);
    jarvis.setFFT(new Array(64).fill(0.8));
    for (let n = 0; n < 8; n++) {
      const pending = [...frames.entries()]; frames.clear();
      for (const [, callback] of pending) callback(performance.now() + n * 50);
    }
  }
}
assert(drawCalls > 1000);
assert.throws(() => jarvis.setState('invalid'));
jarvis.destroy(); jarvis.destroy();
assert.equal(frames.size, 0, 'Animation frames must be cancelled on destroy');
for (const values of listeners.values()) assert.equal(values.size, 0, 'Listeners must be removed');
let definition;
context.Module = { register(name, value) { assert.equal(name, 'MMM-Jarvis'); definition = value; } };
vm.runInContext(fs.readFileSync(path.join(modulePath, 'MMM-Jarvis.js'), 'utf8'), context);
const instance = { ...definition, config: definition.defaults, file: value => value };
instance.start();
const wrapper = instance.getDom(); wrapper.isConnected = true;
instance.notificationReceived('DOM_OBJECTS_CREATED');
instance.notificationReceived('JARVIS_STATE', 'thinking');
assert.equal(instance.visualizer.currentState, 'thinking');
instance.suspend(); assert.equal(frames.size, 0);
instance.resume(); assert(instance.visualizer);
instance.suspend(); assert.equal(frames.size, 0);
console.log('PASS: JavaScript syntax, six drawing modes, three states, cleanup and MagicMirror lifecycle.');
