/* Dev-only wall switcher. Loaded by the inline <head> script only with ?dev or on localhost,
 * so normal visitors never download it. Delete this file once a wall is chosen.
 * Buttons + keys 1–4 call WALL.set(), which swaps data-wall on <html>, updates ?wall= and localStorage. */
(() => {
  'use strict';
  const W = window.WALL;
  if (!W || !W.dev) return;

  const css = document.createElement('style');
  css.textContent = `
    .wsw{position:fixed;right:max(10px,env(safe-area-inset-right,0px));bottom:max(10px,env(safe-area-inset-bottom,0px));z-index:60;display:flex;gap:2px;padding:3px;
      border-radius:9px;background:rgba(20,20,22,.88);box-shadow:0 2px 10px rgba(0,0,0,.45),0 0 0 1px rgba(255,255,255,.14);
      font:500 11px/1 ui-monospace,'SF Mono',Menlo,monospace}
    .wsw button{all:unset;box-sizing:border-box;cursor:pointer;padding:7px 8px;border-radius:6px;color:#c9c6bf;white-space:nowrap;touch-action:manipulation}
    .wsw button:hover{background:rgba(255,255,255,.1)}
    .wsw button[aria-pressed=true]{background:#f1e8d3;color:#1a1612}
    .wsw button:focus-visible{outline:2px solid #e8c27a;outline-offset:1px}
    .wsw kbd{font:inherit;opacity:.55;margin-right:4px}
    @media (max-width:639px){.wsw{left:10px;right:10px;justify-content:space-between}.wsw button{padding:9px 5px;font-size:10px}.wsw kbd{display:none}}
  `;
  document.head.append(css);

  const bar = document.createElement('div');
  bar.className = 'wsw';
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', 'Wall variant (dev)');
  const btns = W.list.map((name, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.innerHTML = `<kbd>${i + 1}</kbd>${name}`;
    b.addEventListener('click', () => pick(name));
    bar.append(b);
    return b;
  });
  function pick(name) { W.set(name); sync(); }
  function sync() { btns.forEach((b, i) => b.setAttribute('aria-pressed', String(W.list[i] === W.current))); }

  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    if (e.target.closest && e.target.closest('input,textarea,select,[contenteditable]')) return;
    const i = /^[1-9]$/.test(e.key) ? +e.key - 1 : -1;
    if (i >= 0 && W.list[i]) pick(W.list[i]);
  });

  const mount = () => { document.body.append(bar); sync(); };
  if (document.body) mount(); else addEventListener('DOMContentLoaded', mount);
})();
