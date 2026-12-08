// Fixed lists and starting data shared by the features.

const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const KINDS = ['class', 'study', 'routine'];
const CATEGORIES = [
  'school', 'homework', 'math', 'writing', 'science', 'chinese', 'piano', 'viola', 'dance',
  'club', 'swimming', 'art', 'sport', 'health', 'planning', 'meal', 'travel', 'routine', 'other',
];
const EVENT_FIELDS = ['title', 'personId', 'day', 'start', 'end', 'category', 'kind', 'note', 'activeFrom', 'activeTo', 'goalId', 'milestoneId'];
const GOAL_TYPES = ['focus', 'ongoing'];
const LEAVE_HOMEWORK_CATEGORIES = ['writing', 'science', 'chinese'];
const LEAVE_EXTRA_MINUTES = 30;
const LEAVE_RULE = { id: 'r6', rank: 6, check: 'leave-homework', text: 'If a Writing, Science or Chinese class is missed (leave), add 30 minutes to that subject\'s homework.' };
const GOAL_STATUSES = ['active', 'paused', 'done'];

// Starting family rules. `check` names the automatic check in insights.js.
const DEFAULT_RULES = [
  { id: 'r1', rank: 1, check: 'same-time', text: 'Keep the same activity at the same time every day, so the habit forms easily.' },
  { id: 'r2', rank: 2, check: 'homework-soon', text: 'Do homework soon after class, starting from the next day if possible.' },
  { id: 'r3', rank: 3, check: 'exam-first', text: 'Give exam preparation as much time as possible, and push homework towards its deadline.' },
  { id: 'r4', rank: 4, check: 'daily-instrument', text: 'Practise instruments every day if possible.' },
  { id: 'r5', rank: 5, check: 'bath-not-last', text: 'A bath or shower should not be the last thing of the day, otherwise bedtime drifts late.' },
];

// A new family starts without goals.
const SEED_GOALS = [];

module.exports = { DAYS, KINDS, CATEGORIES, EVENT_FIELDS, GOAL_TYPES, GOAL_STATUSES, LEAVE_HOMEWORK_CATEGORIES, LEAVE_EXTRA_MINUTES, LEAVE_RULE, DEFAULT_RULES, SEED_GOALS };
