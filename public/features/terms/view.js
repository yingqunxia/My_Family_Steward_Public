// Terms view.
import { $, el, button, mondayOf, daysBetween, fmtRange, toast, api } from '../../shared/helpers.js';
import { editOnly, readOnly } from '../../shared/view-only.js';
import { state } from '../../shared/state.js';
import { render, refreshMeta } from '../../shell.js';

// ---------- Terms ----------

export async function renderTerms() {
  await refreshMeta();
  const back = el('a', '', '← Week');
  back.href = '#week';
  $('#toolbar').replaceChildren(
    back,
    el('div', 'week-label', 'Terms'),
    el('div', 'hint', 'The baseline week only appears on dates inside a term. In school holidays you only see this-week events.'),
    el('div', 'spacer'),
    editOnly(button('+ Add holiday', 'ghost', async () => {
      try { await api('POST', '/api/terms', { name: 'New holiday', type: 'holiday' }); render(); } catch (err) { toast(err.message); }
    })),
    editOnly(button('+ Add term', 'primary', async () => {
      try { await api('POST', '/api/terms', { name: 'New term' }); render(); } catch (err) { toast(err.message); }
    })),
  );

  const panel = el('div', 'panel');
  if (state.meta.terms.length) {
    const head = el('div', 'term-head');
    for (const h of ['Name', 'Type', 'Start', 'End', 'Length', '']) head.append(el('span', '', h));
    panel.append(head);
  }
  for (const t of state.meta.terms) {
    const isHoliday = t.type === 'holiday';
    const r = el('div', `term-row${isHoliday ? ' holiday' : ''}`);
    const field = (label, name, type) => {
      const l = el('label');
      l.append(el('span', 'lab', label)); // shown above the field on phones; on wide screens the column headings say it
      const input = el('input');
      input.type = type;
      input.name = name;
      input.value = t[name] || '';
      input.disabled = readOnly();
      input.addEventListener('change', async () => {
        try {
          await api('PUT', `/api/terms/${t.id}`, { [name]: input.value || null });
          toast(`${t.name} saved`);
          render();
        } catch (err) {
          toast(err.message);
          input.value = t[name] || '';
        }
      });
      l.append(input);
      return l;
    };
    const typeField = () => {
      const l = el('label');
      l.append(el('span', 'lab', 'Type'));
      const select = el('select');
      for (const [v, label] of [['term', 'Term'], ['holiday', 'School holiday']]) {
        const o = el('option', '', label);
        o.value = v;
        select.append(o);
      }
      select.value = t.type || 'term';
      select.disabled = readOnly();
      select.addEventListener('change', async () => {
        try {
          await api('PUT', `/api/terms/${t.id}`, { type: select.value });
          toast(`${t.name} saved`);
          render();
        } catch (err) {
          toast(err.message);
          select.value = t.type || 'term';
        }
      });
      l.append(select);
      return l;
    };
    const del = button('Delete', 'danger', async () => {
      if (!confirm(`Delete ${t.name}?${isHoliday ? '' : ' Its weekly changes are kept.'}`)) return;
      try { await api('DELETE', `/api/terms/${t.id}`); render(); } catch (err) { toast(err.message); }
    });
    const span = t.start && t.end
      ? (isHoliday ? `${daysBetween(t.start, t.end) + 1} days` : `${Math.floor(daysBetween(mondayOf(t.start), t.end) / 7) + 1} weeks`)
      : '';
    const meta = el('div', 'meta', t.start && t.end ? span : 'Set dates');
    r.append(field('Name', 'name', 'text'), typeField(), field('Start', 'start', 'date'), field('End', 'end', 'date'), meta, editOnly(del));
    panel.append(r);
  }
  if (!state.meta.terms.length) panel.append(el('p', 'hint', 'No terms or holidays yet.'));
  $('#view').replaceChildren(panel);
}
