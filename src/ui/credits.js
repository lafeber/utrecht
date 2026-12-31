import credits from '../credits.json';
import { $ } from '../dom.js';

const el = (tag, ...kids) => {
  const e = document.createElement(tag);
  e.append(...kids);
  return e;
};

function item({ name, by, url, licence, changes }) {
  const a = el('a', name);
  Object.assign(a, { href: url, target: '_blank', rel: 'noopener' });
  const li = el('li', a, ` by ${by}. ${licence}.`);
  if (changes) li.append(el('small', changes));
  return li;
}

$('creditsBody').append(...credits.sections.flatMap(s => [el('h3', s.title), el('ul', ...s.items.map(item))]));
for (const b of document.querySelectorAll('.credits')) {
  b.onclick = () => {
    document.exitPointerLock?.();
    $('credits').showModal();
  };
}
$('bCreditsClose').onclick = () => $('credits').close();
