// Where this week's flexible study and routine time goes, with concrete things to try (shown on the Goals page).
const { isSleepTitle, toMin } = require('../../core/dates');

const dur = (e) => toMin(e.end) - toMin(e.start);
const sum = (list) => list.reduce((n, e) => n + dur(e), 0);
const fmt = (m) => (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}` : `${m}m`);
const median = (values) => [...values].sort((a, b) => a - b)[Math.floor((values.length - 1) / 2)];
const label = (s) => s.charAt(0).toUpperCase() + s.slice(1);

function groupBy(list, key) {
  const groups = new Map();
  for (const e of list) groups.set(key(e), [...(groups.get(key(e)) || []), e]);
  return [...groups].map(([name, items]) => ({ name, items, minutes: sum(items), sessions: items.length }))
    .sort((a, b) => b.minutes - a.minutes);
}

// Travel is recognised by its title too, as some drives are filed under another category.
const routineType = (e) => (e.category === 'travel' || /开车|travel|drive/i.test(e.title) ? 'Travel' : e.category === 'meal' ? 'Meals' : 'Other routines');

// Every non-school event with its chart colour (bucket) and anything worth questioning, for the drill-down.
function detailBlocks(events, loose, bucketOf) {
  const usual = new Map(groupBy(events, (e) => e.title).map((g) => [g.name, median(g.items.map(dur))]));
  return events.map((e) => {
    const flags = [];
    const said = /(\d+)\s*min/i.exec(e.title);
    if (said && Number(said[1]) < dur(e)) flags.push(`title says ${said[1]}m, ${fmt(dur(e))} planned`);
    if (loose.has(e.id)) flags.push('no goal');
    if (e.kind === 'study' && dur(e) > 60) flags.push('over 1h without a planned break');
    if (dur(e) > usual.get(e.title)) flags.push(`longer than its usual ${fmt(usual.get(e.title))}`);
    return { bucket: bucketOf(e), day: e.day, start: e.start, end: e.end, title: e.title, minutes: dur(e), flags };
  });
}

// events: this person's events this week (skipped and leave already removed); unlinked: study events with no goal.
function timeUse(events, unlinked, bucketOf) {
  const awake = events.filter((e) => e.category !== 'school' && !isSleepTitle(e.title));
  const study = awake.filter((e) => e.kind === 'study' && !['meal', 'travel', 'routine'].includes(e.category));
  const routine = awake.filter((e) => e.kind === 'routine' || ['meal', 'travel', 'routine'].includes(e.category));
  const loose = new Set(unlinked.map((u) => u.id));

  const studyRows = groupBy(study, (e) => label(e.category))
    .map((g) => ({ name: g.name, minutes: g.minutes, sessions: g.sessions, noGoal: sum(g.items.filter((e) => loose.has(e.id))) }));
  const routineRows = groupBy(routine, routineType).map((g) => ({
    name: g.name, minutes: g.minutes, sessions: g.sessions,
    top: groupBy(g.items, (e) => e.title).slice(0, 4).map((t) => `${t.name} ${fmt(t.minutes)}`),
  }));

  const ideas = [];
  const noGoal = studyRows.filter((r) => r.noGoal).sort((a, b) => b.noGoal - a.noGoal);
  if (noGoal.length) {
    ideas.push({
      title: `${fmt(noGoal.reduce((n, r) => n + r.noGoal, 0))} of study has no goal`,
      detail: `Mostly ${noGoal.slice(0, 3).map((r) => `${r.name} ${fmt(r.noGoal)}`).join(', ')}. Add a goal for what matters, or turn some of it into free time.`,
    });
  }
  // Activities that sometimes run longer than they usually do.
  const over = groupBy(routine, (e) => e.title)
    .map((g) => {
      const usual = median(g.items.map(dur));
      const long = g.items.filter((e) => dur(e) > usual);
      return { name: g.name, usual, extra: long.reduce((n, e) => n + dur(e) - usual, 0), count: long.length };
    })
    .filter((x) => x.extra > 0)
    .sort((a, b) => b.extra - a.extra);
  if (over.length) {
    ideas.push({
      title: `${fmt(over.reduce((n, x) => n + x.extra, 0))} comes from routines planned longer than usual`,
      detail: `${over.slice(0, 3).map((x) => `${x.name}: ${x.count}× over its usual ${fmt(x.usual)}`).join('; ')}. Keeping to the usual length would free that time.`,
    });
  }
  const travel = routineRows.find((r) => r.name === 'Travel');
  if (travel && travel.minutes >= 120) {
    ideas.push({
      title: `${fmt(travel.minutes)} is spent travelling (${travel.sessions} trips)`,
      detail: 'Use some of it for listening work: Chinese reading aloud, poems or songs to memorise, or the pieces being learned. Or keep it as rest.',
    });
  }
  return { study: studyRows, routine: routineRows, ideas, blocks: detailBlocks(awake, loose, bucketOf) };
}

module.exports = { timeUse };
