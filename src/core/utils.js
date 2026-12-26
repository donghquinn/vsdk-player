export const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

export function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) seconds = 0;
  const s = Math.floor(seconds % 60);
  const m = Math.floor((seconds / 60) % 60);
  const h = Math.floor(seconds / 3600);
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/** Tiny DOM builder. String children become text nodes (safe against HTML injection). */
export function h(tag, props = {}, children = []) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of [].concat(children)) if (c != null && c !== false) el.append(c);
  return el;
}

/** Accepts a URL string, a source object, or an array of either. */
export function normalizeSources(input) {
  if (!input) return [];
  const list = Array.isArray(input) ? input : [input];
  return list
    .map((s) => (typeof s === 'string' ? { src: s } : s))
    .filter((s) => s && s.src)
    .map((s) => ({ label: 'Auto', ...s }));
}
