// Suggested milestones for a goal that has none yet: a few checkable steps spread up to the deadline.
// They are only proposals: nothing is saved until someone opens one, rewords it and adds it.
import { addDays, daysBetween } from '../../shared/helpers.js';

const TEMPLATES = {
  exam: [
    [0.25, 'Know what is tested and try one practice run to find the weak parts'],
    [0.55, 'Each weak part done correctly on its own'],
    [0.8, 'A full mock exam under exam conditions'],
    [0.95, 'Second mock, then go over only the mistakes'],
  ],
  performance: [
    [0.3, 'Learn all the parts slowly and correctly'],
    [0.6, 'Do it all from memory without stopping'],
    [0.85, 'Perform it for the family and note one thing to improve'],
  ],
  habit: [
    [0.2, 'First week with every planned session done'],
    [0.55, 'Three weeks in a row on plan'],
    [1, 'Look back: what worked, and what will change?'],
  ],
  skill: [
    [0.25, 'Write down what “good” looks like and check where you are now'],
    [0.55, 'First part mastered: show it to someone'],
    [0.85, 'Second part mastered: test yourself without notes'],
    [1, 'Look back and choose the next goal'],
  ],
};

function kindOf(g) {
  const text = [g.title, g.why, ...(g.keywords || [])].join(' ');
  if (/homework|every day|daily|habit|keep up|作业|每天/i.test(g.title)) return 'habit';
  if (/\b(exam|test|final|mock)\b|考/i.test(text)) return 'exam';
  if (/concert|perform|recital|show|competition|演出|比赛/i.test(text)) return 'performance';
  return 'skill';
}

// Returns [{ title, date }]; empty when the deadline has already passed.
export function suggestMilestones(goal, today) {
  const end = goal.deadline || addDays(today, 70); // no deadline: plan the next ten weeks
  const span = daysBetween(today, end);
  if (span < 1) return [];
  return TEMPLATES[kindOf(goal)].map(([at, title]) => ({ title, date: addDays(today, Math.max(1, Math.round(span * at))) }));
}
