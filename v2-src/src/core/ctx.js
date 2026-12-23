// Shared game context. Systems hang their public API here so modules stay decoupled.
export const G = {
  scene: null, camera: null, renderer: null, world: null, R: null,
  time: 0, dt: 0, state: 'menu', mode: 'free',
  on: {}, // event bus
  emit(e, ...a) { const l = this.on[e]; if (l) for (const f of l) f(...a); },
  listen(e, f) { (this.on[e] ||= []).push(f); },
};
// collision groups
export const CG = { STATIC: 1, GOAT: 2, CAR: 4, PROP: 8, RAG: 16, DEBRIS: 32, PROJ: 64, BOSS: 128 };
export const groups = (member, filter) => ((member << 16) | filter) >>> 0;
export const ALL = 0xffff;
