// Recommendations view.
import { $, el, button, toast, api } from '../../shared/helpers.js';
import { editOnly } from '../../shared/view-only.js';
import { state, person } from '../../shared/state.js';
import { personPicker, weekNav } from '../../shared/controls.js';
import { loadInsights, card, sectionTitle, LEVELS, findingEl } from '../../shared/insights-ui.js';
import { lineageCards } from './lineage.js';
import { render, setMode, refreshMeta } from '../../shell.js';

// ---------- Recommendations ----------

export async function renderRecommendations() {
  await refreshMeta();
  const r = await loadInsights();
  const milestones = await api('GET', '/api/milestones');
  const p = person(state.person);

  $('#toolbar').replaceChildren(
    ...weekNav(r),
    el('div', 'spacer'),
    personPicker(),
  );

  const main = el('div', 'main');
  if (!r.hasRoutine) {
    main.append(el('div', 'notice', `${p.name}'s week only has classes so far. Add daily routines (meals, homework, bedtime) in the Baseline tab for full recommendations.`));
  }

  main.append(...lineageCards(r, milestones));

  const everything = [...r.rules.flatMap((x) => x.findings), ...r.science, ...r.goalFindings];
  const summary = el('div', 'summary-row');
  for (const [lvl, info] of Object.entries(LEVELS)) {
    const n = everything.filter((f) => f.level === lvl).length;
    const s = el('span', `stat ${lvl}`);
    s.style.setProperty('--lvl', `var(--${lvl === 'idea' ? 'accent' : lvl})`);
    s.append(el('i'), document.createTextNode(`${n} ${info.label.toLowerCase()}`));
    summary.append(s);
  }
  main.append(summary);

  // Family rules with their automatic checks.
  const rulesCard = el('section', 'card');
  const rh = sectionTitle('Family rules', editOnly(button('+ Add rule', 'small', () => openRuleDialog(null))));
  rh.style.margin = '0 0 8px';
  rulesCard.append(rh);
  if (!r.rules.length) rulesCard.append(el('p', 'hint', `No rules for ${p.name} yet.`));
  for (const rule of r.rules) {
    const row = el('div', 'rule');
    const head = el('div', 'rhead');
    head.append(el('span', 'rank', String(rule.rank)), el('span', 'rtext', rule.text), editOnly(button('Edit', 'small', () => openRuleDialog(rule))));
    row.append(head);
    if (rule.check) {
      const fs = el('div', 'rfindings');
      for (const f of rule.findings) fs.append(findingEl(f, r.principles));
      if (!rule.findings.length) fs.append(el('div', 'manual', 'Nothing to check this week.'));
      row.append(fs);
    } else {
      row.append(el('div', 'manual', 'No automatic check for this rule yet — the assistant will review it once connected.'));
    }
    rulesCard.append(row);
  }
  main.append(rulesCard);

  if (r.science.length) {
    const c = card('Healthy, effective week', el('p', 'hint', 'Checks based on research about learning, sleep, rest and activity.'));
    for (const f of r.science) c.append(findingEl(f, r.principles));
    main.append(c);
  }

  if (r.goalFindings.length) {
    const c = card('Goals');
    for (const f of r.goalFindings) c.append(findingEl(f, r.principles));
    c.append(button('Open Goals', 'small', () => setMode('goals')));
    main.append(c);
  }

  main.append(sectionTitle('Principles & sources'));
  const grid = el('div', 'principles');
  for (const pr of r.principles) {
    const c = el('article', 'principle');
    c.id = `principle-${pr.id}`;
    c.append(el('h3', '', pr.title), el('p', '', pr.summary));
    const apply = el('p', 'apply');
    apply.append(el('b', '', 'Try: '), document.createTextNode(pr.apply));
    c.append(apply);
    for (const s of pr.sources) {
      const src = el('p', 'src', `${s.cite} `);
      const a = el('a', '', s.url.replace(/^https:\/\//, ''));
      a.href = s.url;
      a.target = '_blank';
      a.rel = 'noopener';
      src.append(a);
      c.append(src);
    }
    grid.append(c);
  }
  main.append(grid);

  const page = el('div', 'page single');
  page.append(main);
  $('#view').replaceChildren(page);
}

function openRuleDialog(rule) {
  const d = $('#ruleDialog');
  const form = $('#ruleForm');
  const err = $('#ruleError');
  err.textContent = '';
  $('#ruleDialogTitle').textContent = rule ? `Rule ${rule.rank}` : 'Add rule';
  $('#ruleHint').textContent = rule?.check
    ? 'You can reword this rule. Its automatic check stays the same.'
    : `A new rule for ${person(state.person).name}. It is shown on this page; the assistant will help check it later.`;
  form.text.value = rule ? rule.text : '';
  const act = (fn, done) => async () => {
    err.textContent = '';
    try { await fn(); d.close(); toast(done); render(); } catch (ex) { err.textContent = ex.message; }
  };
  const left = el('div', 'left');
  if (rule) {
    left.append(button('Delete', 'danger', act(async () => {
      if (!confirm('Delete this rule?')) throw new Error('Not deleted.');
      await api('DELETE', `/api/rules/${rule.id}`);
    }, 'Rule deleted')));
  }
  $('#ruleActions').replaceChildren(
    left,
    button('Cancel', 'ghost', () => d.close()),
    button(rule ? 'Save' : 'Add rule', 'primary', act(() => (rule
      ? api('PUT', `/api/rules/${rule.id}`, { text: form.text.value })
      : api('POST', '/api/rules', { text: form.text.value, personId: state.person })), rule ? 'Rule saved' : 'Rule added')),
  );
  d.showModal();
  form.text.focus();
}
