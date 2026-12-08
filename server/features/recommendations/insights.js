// Calculations behind the Goals and Recommendations pages:
//   - how a person's week splits into school / classes / study / routines / free time
//   - which events serve which goal
//   - checks against the family rules and against learning-science principles (with sources)
// Pure functions over store data, so the Claude agent can reuse them later.

const { DAYS, LEAVE_HOMEWORK_CATEGORIES } = require('../../core/constants');
const { ValidationError } = require('../../core/errors');
const { isHomeworkTitle } = require('../../core/dates');
const { snapshot } = require('../../core/meta');
const { getWeek } = require('../week/logic');
const { timeUse } = require('./time-use');

const DAY_NAMES = { mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun' };
const ROUTINE_CATEGORIES = ['meal', 'travel', 'routine'];
const EXERCISE_CATEGORIES = ['dance', 'swimming', 'sport'];
const INSTRUMENTS = { piano: 'Piano', viola: 'Viola' };
const HEAVY_STUDY = ['math', 'science', 'writing'];

const toMin = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
const toHHMM = (mins) => `${String(Math.floor(mins / 60) % 24).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
const dur = (e) => toMin(e.end) - toMin(e.start);
const isSleep = (e) => /睡觉|sleep|bedtime/i.test(e.title);
const isBath = (e) => /洗澡|bath|shower/i.test(e.title);
const isHomework = (e) => isHomeworkTitle(e.title);
const fmtHours = (m) => (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}` : `${m}m`);
const when = (e) => `${DAY_NAMES[e.day]} ${e.start}–${e.end}`;
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

// ---------- sources ----------
// Every reference below was checked against its DOI record (Crossref) on 2026-10-14.

const SOURCES = {
  lally2010: { cite: 'Lally, P., van Jaarsveld, C. H. M., Potts, H. W. W., & Wardle, J. (2010). How are habits formed: Modelling habit formation in the real world. European Journal of Social Psychology, 40(6), 998–1009.', url: 'https://doi.org/10.1002/ejsp.674' },
  wood2007: { cite: 'Wood, W., & Neal, D. T. (2007). A new look at habits and the habit–goal interface. Psychological Review, 114(4), 843–863.', url: 'https://doi.org/10.1037/0033-295X.114.4.843' },
  murre2015: { cite: 'Murre, J. M. J., & Dros, J. (2015). Replication and analysis of Ebbinghaus’ forgetting curve. PLOS ONE, 10(7), e0120644.', url: 'https://doi.org/10.1371/journal.pone.0120644' },
  cepeda2006: { cite: 'Cepeda, N. J., Pashler, H., Vul, E., Wixted, J. T., & Rohrer, D. (2006). Distributed practice in verbal recall tasks: A review and quantitative synthesis. Psychological Bulletin, 132(3), 354–380.', url: 'https://doi.org/10.1037/0033-2909.132.3.354' },
  dunlosky2013: { cite: 'Dunlosky, J., Rawson, K. A., Marsh, E. J., Nathan, M. J., & Willingham, D. T. (2013). Improving students’ learning with effective learning techniques. Psychological Science in the Public Interest, 14(1), 4–58.', url: 'https://doi.org/10.1177/1529100612453266' },
  roediger2006: { cite: 'Roediger, H. L., & Karpicke, J. D. (2006). Test-enhanced learning. Psychological Science, 17(3), 249–255.', url: 'https://doi.org/10.1111/j.1467-9280.2006.01693.x' },
  rohrer2007: { cite: 'Rohrer, D., & Taylor, K. (2007). The shuffling of mathematics problems improves learning. Instructional Science, 35(6), 481–498.', url: 'https://doi.org/10.1007/s11251-007-9015-8' },
  ericsson1993: { cite: 'Ericsson, K. A., Krampe, R. T., & Tesch-Römer, C. (1993). The role of deliberate practice in the acquisition of expert performance. Psychological Review, 100(3), 363–406.', url: 'https://doi.org/10.1037/0033-295X.100.3.363' },
  ariga2011: { cite: 'Ariga, A., & Lleras, A. (2011). Brief and rare mental “breaks” keep you focused. Cognition, 118(3), 439–443.', url: 'https://doi.org/10.1016/j.cognition.2010.12.007' },
  haghayegh2019: { cite: 'Haghayegh, S., Khoshnevis, S., Smolensky, M. H., Diller, K. R., & Castriotta, R. J. (2019). Before-bedtime passive body heating by warm shower or bath to improve sleep: A systematic review and meta-analysis. Sleep Medicine Reviews, 46, 124–135.', url: 'https://doi.org/10.1016/j.smrv.2019.04.008' },
  paruthi2016: { cite: 'Paruthi, S., et al. (2016). Recommended amount of sleep for pediatric populations: A consensus statement of the American Academy of Sleep Medicine. Journal of Clinical Sleep Medicine, 12(6), 785–786.', url: 'https://doi.org/10.5664/jcsm.5866' },
  hale2015: { cite: 'Hale, L., & Guan, S. (2015). Screen time and sleep among school-aged children and adolescents: A systematic literature review. Sleep Medicine Reviews, 21, 50–58.', url: 'https://doi.org/10.1016/j.smrv.2014.07.007' },
  diekelmann2010: { cite: 'Diekelmann, S., & Born, J. (2010). The memory function of sleep. Nature Reviews Neuroscience, 11(2), 114–126.', url: 'https://doi.org/10.1038/nrn2762' },
  ginsburg2007: { cite: 'Ginsburg, K. R. (2007). The importance of play in promoting healthy child development and maintaining strong parent–child bonds. Pediatrics, 119(1), 182–191.', url: 'https://doi.org/10.1542/peds.2006-2697' },
  who2020: { cite: 'World Health Organization (2020). WHO guidelines on physical activity and sedentary behaviour.', url: 'https://www.who.int/publications/i/item/9789240015128' },
  locke2002: { cite: 'Locke, E. A., & Latham, G. P. (2002). Building a practically useful theory of goal setting and task motivation: A 35-year odyssey. American Psychologist, 57(9), 705–717.', url: 'https://doi.org/10.1037/0003-066X.57.9.705' },
  gollwitzer1999: { cite: 'Gollwitzer, P. M. (1999). Implementation intentions: Strong effects of simple plans. American Psychologist, 54(7), 493–503.', url: 'https://doi.org/10.1037/0003-066X.54.7.493' },
  duckworth2013: { cite: 'Duckworth, A. L., Kirby, T. A., Gollwitzer, A., & Oettingen, G. (2013). From fantasy to action: Mental contrasting with implementation intentions (MCII) improves academic performance in children. Social Psychological and Personality Science, 4(6), 745–753.', url: 'https://doi.org/10.1177/1948550613476307' },
  ryan2000: { cite: 'Ryan, R. M., & Deci, E. L. (2000). Self-determination theory and the facilitation of intrinsic motivation, social development, and well-being. American Psychologist, 55(1), 68–78.', url: 'https://doi.org/10.1037/0003-066X.55.1.68' },
};

// The principles library shown on the Recommendations page. Findings link to these by id.
const PRINCIPLES = [
  { id: 'habits', title: 'Same time, same cue → habits', summary: 'Habits form when an action is repeated in a stable context. In a real-world study it took a median of 66 days (range 18–254) for a daily action to become automatic; missing one day did not reset progress.', apply: 'Anchor each practice to a fixed time or a fixed cue (“after dinner → piano”). Keep the anchor even when the length changes.', sources: ['lally2010', 'wood2007'] },
  { id: 'forgetting', title: 'Review soon after learning', summary: 'Forgetting is fastest in the first day after learning. A first review within about a day saves much of what would otherwise be lost.', apply: 'Do homework (or a 10-minute recap) the day after class, while the lesson is still fresh.', sources: ['murre2015'] },
  { id: 'spacing', title: 'Spread practice out (spacing)', summary: 'The same total study time gives better long-term memory when split into several sessions on different days than in one long block.', apply: 'For an exam in 2–3 weeks, plan short sessions on most days rather than one long session.', sources: ['cepeda2006', 'dunlosky2013'] },
  { id: 'retrieval', title: 'Practise recalling, not re-reading', summary: 'Practice testing — answering questions, past papers, reciting from memory — is one of the two highest-utility study techniques.', apply: 'For exams: mock papers and redoing lost-mark questions. For performances: perform from memory, then check.', sources: ['roediger2006', 'dunlosky2013'] },
  { id: 'interleaving', title: 'Mix problem types in maths', summary: 'Shuffling different kinds of maths problems in one session improved test scores compared with practising one type at a time.', apply: 'In maths practice, mix topics (e.g. geometry + number + algebra) instead of 20 questions of one type.', sources: ['rohrer2007', 'dunlosky2013'] },
  { id: 'deliberate', title: 'Deliberate practice for instruments', summary: 'Improvement comes from focused practice on specific weaknesses with feedback, not from time spent playing through.', apply: 'Start each practice with one specific target (“bars 12–20, left hand, slow”), then play through.', sources: ['ericsson1993'] },
  { id: 'breaks', title: 'Short breaks keep focus', summary: 'Attention on one long task drops over time; brief breaks that switch away from the task prevent the drop.', apply: 'In study blocks over an hour, add a 5–10 minute break every 45–50 minutes (stand up, drink water, no screens).', sources: ['ariga2011'] },
  { id: 'sleep', title: 'Protect sleep', summary: 'Children aged 6–12 need 9–12 hours of sleep and teens 13–18 need 8–10 hours. Sleep also consolidates what was learned that day.', apply: 'Keep a steady bedtime. Light review before bed is fine; hard problem-solving and screens right up to bedtime delay sleep.', sources: ['paruthi2016', 'diekelmann2010', 'hale2015'] },
  { id: 'bath', title: 'Warm bath 1–2 hours before bed', summary: 'A meta-analysis found that a warm bath or shower 1–2 hours before bedtime helps people fall asleep faster.', apply: 'This supports the family rule: bath first, then a calm activity, then bed.', sources: ['haghayegh2019'] },
  { id: 'play', title: 'Free time and play matter', summary: 'The American Academy of Pediatrics warns that heavily scheduled children lose unstructured play time, which supports creativity, problem solving and emotional health.', apply: 'Keep some unplanned time every day — it is part of the plan, not wasted time.', sources: ['ginsburg2007'] },
  { id: 'activity', title: 'Move every day', summary: 'WHO recommends an average of 60 minutes a day of moderate-to-vigorous physical activity for ages 5–17.', apply: 'Dance exercise, classes and swimming all count.', sources: ['who2020'] },
  { id: 'goals', title: 'Specific, challenging goals', summary: 'Specific and challenging goals lead to better performance than “do your best”, especially with feedback on progress.', apply: 'Write goals as something you can check: “play piece 2 from memory without stopping” rather than “practise more”.', sources: ['locke2002'] },
  { id: 'ifthen', title: 'If–then plans (WOOP)', summary: 'Planning “if obstacle X happens, then I will do Y” makes follow-through much more likely. Children who used mental contrasting with if–then plans improved school performance.', apply: 'For each goal, name the most likely obstacle and write one if–then plan.', sources: ['gollwitzer1999', 'duckworth2013'] },
  { id: 'autonomy', title: 'Let the child own the goal', summary: 'Motivation lasts longer when people feel choice, competence and connection, rather than pressure.', apply: 'Ask the child to pick or word her own goals and choose some of the times. Praise effort and strategy.', sources: ['ryan2000'] },
];

// Prompts that help a child set reasonable goals (shown on the Goals page).
const GOAL_COACH = [
  { step: 'Wish', prompt: 'What do you want to get better at, or finish, in the next few weeks?', principle: 'autonomy' },
  { step: 'Make it specific', prompt: 'How will you know you did it? Write it so someone else could check it.', principle: 'goals' },
  { step: 'Outcome', prompt: 'What will be the best thing about reaching it? (This is your “why”.)', principle: 'ifthen' },
  { step: 'Obstacle', prompt: 'What inside you is most likely to get in the way? (tired, distracted, “I’ll do it later”…)', principle: 'ifthen' },
  { step: 'Plan', prompt: 'If that happens, then I will … (one small, concrete action).', principle: 'ifthen' },
  { step: 'Time', prompt: 'How many short sessions a week does it need? Spread them out, and keep some free time every day.', principle: 'spacing' },
];

// ---------- goal mapping ----------

const byDeadline = (a, b) => (a.deadline || '9999').localeCompare(b.deadline || '9999');

// Goals that count for this person and week: active, for every week or this week, deadline not passed.
function activeGoals(goals, personId, weekStart) {
  return goals
    .filter((g) => g.personId === personId && g.status === 'active')
    .filter((g) => !g.weekStart || g.weekStart === weekStart)
    .filter((g) => !g.deadline || g.deadline >= weekStart)
    .sort(byDeadline);
}

// ASCII keywords match whole words ("art" must not match "start"); Chinese keywords match anywhere.
function hasKeyword(text, k) {
  if (!k) return false;
  if (!/^[\x00-\x7f]+$/.test(k)) return text.includes(k);
  const esc = k.replace(/[.*+?^$(){}|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^a-z0-9])${esc}([^a-z0-9]|$)`, 'i').test(text);
}

// Which goal an event serves: the goal chosen in the event, else a keyword in the title,
// else the event's category (nearest deadline first).
function goalFor(e, goals) {
  if (e.goalId === 'none') return null;
  if (e.goalId) return goals.find((g) => g.id === e.goalId) || null;
  if (!['class', 'study'].includes(e.kind) || e.category === 'school') return null;
  return goals.find((g) => (g.keywords || []).some((k) => hasKeyword(e.title, k)))
    || goals.find((g) => (g.categories || []).includes(e.category))
    || null;
}

// ---------- time balance ----------

const BUCKETS = ['school', 'class', 'study', 'routine', 'free'];

function bucketOf(e) {
  if (e.category === 'school') return 'school';
  if (ROUTINE_CATEGORIES.includes(e.category) || e.kind === 'routine') return 'routine';
  if (e.kind === 'study') return 'study';
  return 'class';
}

// Splits each day from the first event until bedtime into buckets, minute by minute,
// so overlapping events are only counted once (school > class > study > routine).
function dayBalance(events) {
  const sleep = events.find(isSleep);
  const awake = events.filter((e) => !isSleep(e));
  if (!awake.length) return null;
  const startOfDay = Math.min(...awake.map((e) => toMin(e.start)));
  const bedtime = sleep ? toMin(sleep.start) : Math.max(...awake.map((e) => toMin(e.end)));
  const rank = { school: 4, class: 3, study: 2, routine: 1 };
  const minutes = Object.fromEntries(BUCKETS.map((b) => [b, 0]));
  for (let t = startOfDay; t < bedtime; t++) {
    let best = 'free';
    for (const e of awake) {
      if (toMin(e.start) <= t && t < toMin(e.end)) {
        const b = bucketOf(e);
        if (best === 'free' || rank[b] > rank[best]) best = b;
      }
    }
    minutes[best]++;
  }
  const exercise = awake.filter((e) => EXERCISE_CATEGORIES.includes(e.category)).reduce((n, e) => n + dur(e), 0);
  return { start: toHHMM(startOfDay), bedtime: sleep ? toHHMM(bedtime) : null, minutes, exercise };
}

// ---------- checks ----------

const finding = (level, title, detail, extra = {}) => ({ level, title, detail, items: [], principles: [], ...extra });

function checkSameTime(evs) {
  const groups = {};
  for (const e of evs.filter((x) => x.kind === 'study')) {
    // Weekdays and weekends are compared separately: a different weekend time is expected.
    const part = ['sat', 'sun'].includes(e.day) ? 'weekend' : 'weekdays';
    const key = `${e.title.replace(/[（(].*?[)）]/g, '').trim()} (${part})`;
    (groups[key] ||= []).push(e);
  }
  const out = [];
  for (const [title, list] of Object.entries(groups)) {
    const starts = [...new Set(list.map((e) => e.start))];
    if (new Set(list.map((e) => e.day)).size < 3 || starts.length < 3) continue;
    const counts = starts.map((s) => [s, list.filter((e) => e.start === s).length]).sort((a, b) => b[1] - a[1]);
    out.push({ title, starts: starts.length, suggested: counts[0][0], items: list.map(when) });
  }
  if (!out.length) return [finding('good', 'Regular activities keep regular times', 'No study activity moves around much this week.', { principles: ['habits'] })];
  return out.map((o) => finding('idea', `${o.title} starts at ${o.starts} different times`,
    `Anchoring it to one time (most often ${o.suggested} this week) or to one fixed cue makes it easier to become automatic.`,
    { items: o.items, principles: ['habits'] }));
}

function checkHomework(evs) {
  const classes = evs.filter((e) => e.kind === 'class' && e.category !== 'school');
  const out = [];
  let ok = 0;
  for (const hw of evs.filter(isHomework)) {
    const sameSubject = classes.filter((c) => c.category === hw.category);
    if (!sameSubject.length) continue;
    const hwIdx = DAYS.indexOf(hw.day);
    // Days since the most recent class (the week repeats, so wrap around).
    const since = Math.min(...sameSubject.map((c) => {
      let d = (hwIdx - DAYS.indexOf(c.day) + 7) % 7;
      if (d === 0 && toMin(c.start) > toMin(hw.start)) d = 7;
      return d;
    }));
    // Days until the next class; the deadline is usually 3 days before it.
    const until = Math.min(...sameSubject.map((c) => {
      let d = (DAYS.indexOf(c.day) - hwIdx + 7) % 7;
      if (d === 0 && toMin(c.start) <= toMin(hw.start)) d = 7;
      return d;
    }));
    if (until < 3) {
      out.push(finding('attention', `${hw.title} may be too close to its deadline`,
        `It is ${until} day${until === 1 ? '' : 's'} before the next class, but homework is usually due 3 days before class.`,
        { items: [when(hw)], principles: ['forgetting'] }));
    } else if (since >= 3) {
      out.push(finding('idea', `${hw.title} is ${since} days after class`,
        `Moving it closer to the class (the next day if possible) keeps the lesson fresh. It still has ${until} days before the next class.`,
        { items: [when(hw)], principles: ['forgetting'] }));
    } else ok++;
  }
  if (ok && !out.length) out.push(finding('good', 'Homework follows class closely', `${ok} homework session${ok === 1 ? '' : 's'} happen within 2 days of class.`, { principles: ['forgetting'] }));
  return out;
}

function milestoneCategory(m) {
  const t = `${m.category} ${m.title}`.toLowerCase();
  if (/math|olympiad/.test(t)) return 'math';
  if (/dance|ballet/.test(t)) return 'dance';
  if (/piano/.test(t)) return 'piano';
  if (/viola/.test(t)) return 'viola';
  if (/club|speech|debate/.test(t)) return 'club';
  return null;
}

function checkExams(evs, milestones, goals, weekStart, personId) {
  const soon = milestones.filter((m) => m.personId === personId && m.date >= weekStart && daysBetween(weekStart, m.date) <= 28);
  const out = [];
  const withoutGoal = [];
  for (const m of soon) {
    const cat = milestoneCategory(m);
    const goal = goals.find((g) => g.deadline === m.date
      && ((g.keywords || []).some((k) => hasKeyword(m.title, k)) || (cat && (g.categories || []).includes(cat)))) || null;
    // Without a goal we can't tell which sessions prepare for it, so don't guess.
    if (!goal) { withoutGoal.push(m); continue; }
    const prep = evs.filter((e) => ['class', 'study'].includes(e.kind) && goalFor(e, goals) === goal);
    const minutes = prep.reduce((n, e) => n + dur(e), 0);
    const days = new Set(prep.map((e) => e.day)).size;
    const inDays = daysBetween(weekStart, m.date);
    if (!minutes) {
      out.push(finding('attention', `No preparation planned for ${m.title}`,
        `${m.title} is on ${m.date} (${inDays} days from the start of this week). ${goal ? '' : 'Link it to a goal on the Goals page so time can be tracked. '}Plan a few short sessions on different days.`,
        { principles: ['spacing', 'retrieval'] }));
    } else {
      out.push(finding(days >= 3 ? 'good' : 'idea', `${m.title}: ${fmtHours(minutes)} of preparation on ${days} day${days === 1 ? '' : 's'}`,
        days >= 3
          ? `On ${m.date}. Preparation is spread across the week — good for memory. Use mock tests or full run-throughs, not just re-reading.`
          : `On ${m.date}. Spreading the same time over 3 or more days usually works better than one or two long sessions.`,
        { items: prep.map((e) => `${when(e)} ${e.title}`), principles: ['spacing', 'retrieval'] }));
    }
  }
  if (withoutGoal.length) {
    out.push(finding('idea', `${withoutGoal.length} upcoming event${withoutGoal.length === 1 ? '' : 's'} without a goal`,
      'If preparation is needed, add a focus goal with the same deadline on the Goals page so its time can be tracked.',
      { items: withoutGoal.map((m) => `${m.date} ${m.title}`), principles: ['goals'] }));
  }
  return out;
}

function checkInstruments(evs, milestones, goals, weekStart, personId) {
  const out = [];
  const examSoon = milestones.some((m) => m.personId === personId && m.date >= weekStart && daysBetween(weekStart, m.date) <= 14
    && !['piano', 'viola'].includes(milestoneCategory(m)));
  for (const [cat, name] of Object.entries(INSTRUMENTS)) {
    const days = DAYS.filter((d) => evs.some((e) => e.day === d && e.category === cat && e.kind === 'study'));
    if (!days.length) continue;
    const missing = DAYS.filter((d) => !days.includes(d)).map((d) => DAY_NAMES[d]);
    if (!missing.length) {
      out.push(finding('good', `${name} practice every day`, 'Daily practice — short sessions every day beat one long one.', { principles: ['deliberate', 'spacing'] }));
    } else {
      out.push(finding(examSoon ? 'good' : 'idea', `${name} practice on ${days.length} of 7 days`,
        examSoon
          ? `No practice on ${missing.join(', ')}. That fits the rule: an exam or event is close, so it gets priority.`
          : `No practice on ${missing.join(', ')}. If there is no close deadline elsewhere, even 15 minutes on those days keeps the routine.`,
        { principles: ['deliberate', 'habits'] }));
    }
  }
  return out;
}

function checkBath(byDay) {
  const lastDays = [];
  let checked = 0;
  for (const day of DAYS) {
    const evs = byDay[day].filter((e) => !isSleep(e));
    const bath = evs.find(isBath);
    if (!bath) continue;
    checked++;
    const after = evs.filter((e) => toMin(e.start) >= toMin(bath.end));
    if (!after.length) lastDays.push(`${DAY_NAMES[day]} ${bath.start}–${bath.end}`);
  }
  if (!checked) return [];
  if (lastDays.length) {
    return [finding('attention', 'Bath is the last thing of the day', 'Move the bath earlier and put a calm activity (reading, light practice) between bath and bed.', { items: lastDays, principles: ['bath'] })];
  }
  return [finding('good', 'Bath is never the last thing of the day', `Checked ${checked} days. A bath 1–2 hours before bed also helps falling asleep.`, { principles: ['bath'] })];
}

function checkSleep(byDay) {
  const nights = [];
  DAYS.forEach((day, i) => {
    const sleep = byDay[day].find(isSleep);
    const next = byDay[DAYS[(i + 1) % 7]].filter((e) => !isSleep(e));
    if (!sleep || !next.length) return;
    // Assume waking 15 minutes before the first activity.
    const wake = Math.min(...next.map((e) => toMin(e.start))) - 15;
    nights.push({ day, bed: sleep.start, minutes: 24 * 60 - toMin(sleep.start) + wake });
  });
  if (!nights.length) return [];
  const shortest = nights.reduce((a, b) => (b.minutes < a.minutes ? b : a));
  const level = shortest.minutes >= 9 * 60 ? 'good' : 'attention';
  return [finding(level, `Sleep opportunity: at least ${fmtHours(shortest.minutes)} a night`,
    level === 'good'
      ? 'Bedtime and the first morning activity leave 9+ hours every night (9–12 h recommended for ages 6–12, 8–10 h for 13–18).'
      : `${DAY_NAMES[shortest.day]} night is short (bed ${shortest.bed}). Ages 6–12 need 9–12 hours; 13–18 need 8–10 hours.`,
    { principles: ['sleep'] })];
}

function checkLateHeavyStudy(byDay) {
  const items = [];
  for (const day of DAYS) {
    const sleep = byDay[day].find(isSleep);
    if (!sleep) continue;
    for (const e of byDay[day]) {
      if (e.kind === 'study' && HEAVY_STUDY.includes(e.category) && toMin(e.end) > toMin(sleep.start) - 30) items.push(`${when(e)} ${e.title}`);
    }
  }
  if (!items.length) return [];
  return [finding('idea', 'Demanding study right before bedtime',
    'Learning before sleep is consolidated well, but hard problem-solving until lights-out can delay falling asleep. Swap the last 30 minutes for something lighter (instrument, reading, a quick recap).',
    { items, principles: ['sleep'] })];
}

function checkLongBlocks(evs) {
  const items = [];
  for (const day of DAYS) {
    const study = evs.filter((e) => e.day === day && e.kind === 'study').sort((a, b) => toMin(a.start) - toMin(b.start));
    let runStart = null;
    let runEnd = null;
    const flush = () => { if (runStart != null && runEnd - runStart >= 120) items.push(`${DAY_NAMES[day]} ${toHHMM(runStart)}–${toHHMM(runEnd)} (${fmtHours(runEnd - runStart)})`); };
    for (const e of study) {
      if (runEnd != null && toMin(e.start) <= runEnd + 5) runEnd = Math.max(runEnd, toMin(e.end));
      else { flush(); runStart = toMin(e.start); runEnd = toMin(e.end); }
    }
    flush();
  }
  if (!items.length) return [finding('good', 'No very long study blocks', 'No study stretch runs 2 hours or more without a break.', { principles: ['breaks'] })];
  return [finding('idea', 'Long study stretches without a break',
    'Plan a 5–10 minute break every 45–50 minutes (move, drink water, no screens) to keep focus up.', { items, principles: ['breaks'] })];
}

function checkFreeTime(days) {
  const tight = days.filter((d) => d.balance && d.balance.minutes.free < 45).map((d) => `${DAY_NAMES[d.day]}: ${fmtHours(d.balance.minutes.free)} free`);
  const all = days.filter((d) => d.balance);
  if (!all.length) return [];
  const avg = Math.round(all.reduce((n, d) => n + d.balance.minutes.free, 0) / all.length);
  if (!tight.length) return [finding('good', `About ${fmtHours(avg)} of free time a day`, 'Every day has some unplanned time — keep it.', { principles: ['play'] })];
  return [finding('idea', `${tight.length} day${tight.length === 1 ? ' has' : 's have'} less than 45 minutes free`,
    'Unplanned time is part of a healthy week. Consider moving or shortening one flexible study block on these days.', { items: tight, principles: ['play'] })];
}

function checkActivity(days) {
  const all = days.filter((d) => d.balance);
  if (!all.length) return [];
  const avg = Math.round(all.reduce((n, d) => n + d.balance.exercise, 0) / 7);
  return [finding(avg >= 60 ? 'good' : 'idea', `About ${fmtHours(avg)} of physical activity a day`,
    avg >= 60 ? 'Meets the WHO average of 60 minutes a day for ages 5–17.' : 'WHO recommends an average of 60 minutes a day for ages 5–17. A walk, bike ride or play outside counts.',
    { principles: ['activity'] })];
}

// Two things planned at the same time for the same person.
function checkClashes(byDay) {
  const items = [];
  for (const day of DAYS) {
    const evs = byDay[day].filter((e) => !isSleep(e));
    for (let i = 0; i < evs.length; i++) {
      for (let j = i + 1; j < evs.length; j++) {
        const a = evs[i];
        const b = evs[j];
        if (toMin(a.start) < toMin(b.end) && toMin(b.start) < toMin(a.end)) {
          items.push(`${DAY_NAMES[day]}: ${a.start}–${a.end} ${a.title}  ↔  ${b.start}–${b.end} ${b.title}`);
        }
      }
    }
  }
  if (!items.length) return [finding('good', 'No overlapping events', 'Nothing is planned at the same time.', {})];
  return [finding('attention', `${items.length} overlapping event${items.length === 1 ? '' : 's'}`,
    'These are planned at the same time. Move, shorten or skip one of each pair for this week.', { items })];
}

// Rule: a missed Writing / Science / Chinese class adds 30 minutes to that subject's homework.
function checkLeaveHomework(leaves, personId, weekStart, weekEnd) {
  const mine = leaves.filter((l) => l.personId === personId && l.date >= weekStart && l.date <= weekEnd
    && LEAVE_HOMEWORK_CATEGORIES.includes(l.category) && l.classId);
  return mine.map((l) => {
    const h = l.homework;
    if (!h) {
      return finding('attention', `No ${l.className} homework found after the leave on ${l.date}`,
        'Add a homework session for this subject (30 minutes longer than usual).', { principles: ['forgetting'] });
    }
    return finding(h.clash ? 'attention' : 'good', `${l.className} missed on ${l.date}: ${h.title} is 30 minutes longer`,
      `${h.date} ${h.before.start}–${h.before.end} → ${h.after.start}–${h.after.end}.${h.clash ? ' This overlaps another event — please adjust.' : ''}`,
      { principles: ['forgetting'] });
  });
}

const RULE_CHECKS = {
  'same-time': (ctx) => checkSameTime(ctx.evs),
  'homework-soon': (ctx) => checkHomework(ctx.evs),
  'exam-first': (ctx) => checkExams(ctx.evs, ctx.milestones, ctx.goals, ctx.weekStart, ctx.personId),
  'daily-instrument': (ctx) => checkInstruments(ctx.evs, ctx.milestones, ctx.goals, ctx.weekStart, ctx.personId),
  'bath-not-last': (ctx) => checkBath(ctx.byDay),
  'leave-homework': (ctx) => checkLeaveHomework(ctx.leaves, ctx.personId, ctx.weekStart, ctx.weekEnd),
};

// ---------- main entry ----------

function analyse(date, personId) {
  const data = snapshot();
  if (!data.people.some((p) => p.id === personId)) throw new ValidationError(`Unknown person "${personId}".`);
  const week = getWeek(date);
  // Skipped events and classes on leave don't take any time.
  const gone = (id) => id && id !== 'none' && !data.goals.some((g) => g.id === id);
  const evs = week.events.filter((e) => e.personId === personId && !['skipped', 'leave'].includes(e.status))
    .map((e) => (gone(e.goalId) ? { ...e, goalId: null } : e))
    // With no goal chosen, an event for a milestone counts towards that milestone's goal.
    .map((e) => {
      const goalId = !e.goalId && (data.milestones || []).find((m) => m.id === e.milestoneId)?.goalId;
      return goalId && !gone(goalId) ? { ...e, goalId } : e;
    });
  const byDay = Object.fromEntries(DAYS.map((d) => [d, evs.filter((e) => e.day === d).sort((a, b) => toMin(a.start) - toMin(b.start))]));
  const goals = activeGoals(data.goals, personId, week.weekStart);

  // Time balance per day and for the week.
  const days = DAYS.map((day, i) => ({ day, date: week.dates[i], balance: dayBalance(byDay[day]) }));
  const total = Object.fromEntries(BUCKETS.map((b) => [b, days.reduce((n, d) => n + (d.balance ? d.balance.minutes[b] : 0), 0)]));
  const hasRoutine = evs.some(isSleep);

  // Goal mapping.
  const blocks = evs.map((e) => ({ e, goal: goalFor(e, goals) }));
  const goalRows = goals.map((g) => {
    const mine = blocks.filter((b) => b.goal === g).map((b) => b.e);
    return {
      ...g,
      plannedMinutes: mine.reduce((n, e) => n + dur(e), 0),
      days: new Set(mine.map((e) => e.day)).size,
      blocks: mine.map((e) => ({ id: e.id, day: e.day, start: e.start, end: e.end, title: e.title, pinned: !!e.goalId })),
      daysLeft: g.deadline ? daysBetween(week.weekStart, g.deadline) : null,
    };
  });
  // Classes are fixed commitments; only flexible study/practice time is asked to serve a goal.
  const unlinked = blocks.filter((b) => !b.goal && b.e.kind === 'study' && b.e.goalId !== 'none')
    .map(({ e }) => ({ id: e.id, day: e.day, start: e.start, end: e.end, title: e.title, minutes: dur(e) }));
  const otherGoals = data.goals.filter((g) => g.personId === personId && !goals.includes(g));

  // Goal-level suggestions.
  const goalFindings = [];
  const focus = goalRows.filter((g) => g.type === 'focus');
  if (focus.length > 3) goalFindings.push(finding('idea', `${focus.length} focus goals at once`, 'Three or fewer focus goals at a time is easier to sustain. Could one wait, or become an ongoing goal?', { principles: ['goals'] }));
  for (const g of goalRows) {
    if (!g.plannedMinutes) goalFindings.push(finding('attention', `No time planned for “${g.title}”`, 'Link some events to it (edit an event and choose the goal), or add a session.', { principles: ['ifthen'] }));
    else if (g.targetMinutes && g.plannedMinutes < g.targetMinutes * 0.8) goalFindings.push(finding('idea', `“${g.title}” is below its weekly target`, `${fmtHours(g.plannedMinutes)} planned of ${fmtHours(g.targetMinutes)}.`, { principles: ['spacing'] }));
    else if (g.targetMinutes && g.plannedMinutes > g.targetMinutes * 1.3) goalFindings.push(finding('idea', `“${g.title}” has more time than its target`, `${fmtHours(g.plannedMinutes)} planned of ${fmtHours(g.targetMinutes)}. Some of it could become free time.`, { principles: ['play'] }));
    if (!g.plan && g.type === 'focus') goalFindings.push(finding('idea', `Add an if–then plan to “${g.title}”`, 'Name the most likely obstacle and what you will do when it happens.', { principles: ['ifthen'] }));
  }
  for (const g of otherGoals.filter((x) => x.status === 'active' && x.deadline && x.deadline < week.weekStart)) {
    goalFindings.push(finding('idea', `“${g.title}” deadline has passed`, 'Mark it as done (or move the deadline) on the Goals page.', { principles: ['goals'] }));
  }

  // Rule checks (family rules) and learning-science checks.
  const ctx = { evs, byDay, milestones: data.milestones, goals, weekStart: week.weekStart, weekEnd: week.dates[6], personId, leaves: data.leaves };
  const rules = data.rules.filter((r) => r.personId === personId).sort((a, b) => a.rank - b.rank).map((r) => ({
    ...r,
    findings: r.check && RULE_CHECKS[r.check] ? RULE_CHECKS[r.check](ctx) : [],
  }));
  const science = hasRoutine
    ? [...checkClashes(byDay), ...checkFreeTime(days), ...checkSleep(byDay), ...checkLateHeavyStudy(byDay), ...checkLongBlocks(evs), ...checkActivity(days)]
    : [...checkClashes(byDay), ...checkLongBlocks(evs)];

  return {
    weekStart: week.weekStart,
    dates: week.dates,
    term: week.term,
    weekNumber: week.weekNumber,
    personId,
    hasRoutine,
    days,
    total,
    goals: goalRows,
    otherGoals,
    unlinked,
    timeUse: timeUse(evs, unlinked, bucketOf),
    goalFindings,
    rules,
    science,
    principles: PRINCIPLES.map((p) => ({ ...p, sources: p.sources.map((s) => SOURCES[s]) })),
    coach: GOAL_COACH,
  };
}

module.exports = { analyse, PRINCIPLES, SOURCES, goalFor, activeGoals };
