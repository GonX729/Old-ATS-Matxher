// De-duplicates concurrent identical work (double clicks, retries) within a process.
const running = new Map();
export function once(key, fn) {
  if (running.has(key)) return running.get(key);
  const p = Promise.resolve().then(fn).finally(() => running.delete(key));
  running.set(key, p);
  return p;
}
export const isRunning = (key) => running.has(key);
