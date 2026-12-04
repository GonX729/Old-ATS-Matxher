/** Only same-site relative paths are allowed as post-login destinations. */
export function safeNext(next) {
  const n = String(next || '/');
  if (!n.startsWith('/') || n.startsWith('//') || /[\x00-\x1f\x7f\\]/.test(n)) return '/';
  return n;
}
