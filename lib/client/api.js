'use client';
/** Fetch wrapper: JSON + the CSRF header. Always resolves to { ok, status, data, error }. */
export async function api(path, { method = 'GET', body, form } = {}) {
  try {
    const res = await fetch(path, {
      method,
      headers: { 'x-requested-with': 'roledraft', ...(body !== undefined ? { 'content-type': 'application/json' } : {}) },
      body: form || (body !== undefined ? JSON.stringify(body) : undefined),
      cache: 'no-store',
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data, error: res.ok ? null : data.error || `Request failed (${res.status})` };
  } catch {
    return { ok: false, status: 0, data: {}, error: 'Network error — check your connection and try again.' };
  }
}

export const PENDING_JOB_KEY = 'rd_pending_job';
export function storeGet(k, fallback = null) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : fallback; } catch { return fallback; } }
export function storeSet(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } }
