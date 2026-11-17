// Formatting and list helpers shared by the views. Every API string goes through esc() before it reaches innerHTML.
import { ORIGIN } from './etag-cache.js';

/**
 * Draws a long list a page at a time into `body`: the first page now, each later one appended by `more` without
 * redrawing the rows above it, and `status` says how many are shown. Returns a function that starts over with a
 * new list (a filter's result).
 */
export function paginateRows(body, more, rowHtml, size, status) {
  let rows = [], shown = 0;
  const next = () => {
    body.insertAdjacentHTML('beforeend', rows.slice(shown, (shown += size)).map(rowHtml).join(''));
    more.hidden = shown >= rows.length;
    if (status) status.textContent = `Showing ${Math.min(shown, rows.length).toLocaleString()} of ${rows.length.toLocaleString()}`;
  };
  more.addEventListener('click', next);
  return (list) => {
    rows = list;
    shown = 0;
    body.textContent = '';
    next();
  };
}

/** The footer's second line: what this screen holds right now, counted from the DOM by the view that drew it. */
export const proof = (text) => { const el = document.getElementById('dom'); if (el) el.textContent = text; };

export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function money(v) {
  const n = Number(v);
  return '$' + n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
}

export function date(iso) {
  return new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' });
}

/** '2d 4h', '3h 12m', '9m' or 'Closed', and its urgency: under a day, under three days, or later. */
function timeLeft(iso) {
  const ms = Date.parse(iso) - Date.now();
  if (ms <= 0) return ['Closed', 'later'];
  const d = Math.floor(ms / 864e5), h = Math.floor(ms / 36e5) % 24, m = Math.floor(ms / 6e4) % 60;
  return [d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m`, ms < 864e5 ? 'urgent' : ms < 3 * 864e5 ? 'soon' : 'later'];
}

/** A countdown that tickClocks() keeps current. */
export function countdown(iso) {
  const [text, tone] = timeLeft(iso);
  return `<span class="${tone}" data-deadline="${esc(iso)}">${text}</span>`;
}

let clock;
/** Patches every countdown on the page in place every 30 s, never re-rendering a view. */
export function tickClocks() {
  clock ??= setInterval(() => {
    for (const el of document.querySelectorAll('[data-deadline]')) [el.textContent, el.className] = timeLeft(el.dataset.deadline);
  }, 30_000);
}

// The header's theme switch (wired with the first view): follows the system until pressed, then remembers the
// choice in this browser; storage that throws (a private window) only loses the memory.
{
  const button = document.querySelector('header .theme');
  const show = (theme) => {
    if (theme) document.documentElement.dataset.theme = theme;
    const dark = theme ? theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    button.textContent = dark ? 'Light' : 'Dark';
  };
  try {
    show(localStorage.getItem('theme'));
  } catch {
    show(null);
  }
  button.addEventListener('click', () => {
    const next = button.textContent.toLowerCase();
    show(next);
    try {
      localStorage.setItem('theme', next);
    } catch {}
  });
}

// A picture that fails to load (a moved avatar) is hidden rather than shown broken.
addEventListener('error', (e) => e.target instanceof HTMLImageElement && (e.target.style.visibility = 'hidden'), true);

/** An avatar from the API (absolute on make.fun when it is a path), or the handle's initial when there is none. */
export function avatar(src, name, size = 40) {
  const url = src?.startsWith('/') ? ORIGIN + src : src;
  return url
    ? `<img class="avatar" crossorigin="anonymous" width="${size}" height="${size}" alt="" src="${esc(url)}">`
    : `<span class="avatar" style="width:${size}px;height:${size}px">${esc((name || '?')[0].toUpperCase())}</span>`;
}
