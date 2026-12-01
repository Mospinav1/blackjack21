import { simulate } from './sim.js';

self.onmessage = (e) => {
  const { id, config } = e.data;
  try {
    const result = simulate({ ...config, onProgress: (p) => self.postMessage({ id, progress: p }) });
    self.postMessage({ id, result });
  } catch (err) {
    self.postMessage({ id, error: String(err?.message ?? err) });
  }
};
