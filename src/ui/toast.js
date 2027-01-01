import { $ } from '../dom.js';
import { tr } from './lang.js';
let tt;
export function toast(h, t, ms = 7000) {
  const e = $('toast'),
    b = document.createElement('b');
  b.textContent = tr(h);
  e.replaceChildren(b, tr(t));
  e.classList.add('on');
  clearTimeout(tt);
  tt = setTimeout(() => e.classList.remove('on'), ms);
}
