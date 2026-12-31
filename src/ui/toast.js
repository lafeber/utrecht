import { $ } from '../dom.js';
let tt;
export function toast(h, t, ms = 7000) {
  const e = $('toast'),
    b = document.createElement('b');
  b.textContent = h;
  e.replaceChildren(b, t);
  e.classList.add('on');
  clearTimeout(tt);
  tt = setTimeout(() => e.classList.remove('on'), ms);
}
