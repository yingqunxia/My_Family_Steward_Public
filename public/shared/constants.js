// Constants shared by the views.

const HOUR_PX = 64;         // must match --hour in styles.css
export const PX_PER_MIN = HOUR_PX / 60;
export const SNAP = 15;            // drag and click snap to 15 minutes

export const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
export const DAY_SHORT = { mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun' };
export const DAY_LONG = { mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday' };
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const ROUTINE_CATEGORIES = ['meal', 'travel', 'routine'];
export const NON_GOAL_CATEGORIES = ['school', 'meal', 'travel', 'routine'];
export const isSleep = (e) => /睡觉|sleep|bedtime/i.test(e.title);

// Time balance chart: fixed order and colours (validated palette, see styles.css --bal-*).
export const BALANCE = [
  { key: 'school', label: 'School', color: 'var(--bal-school)' },
  { key: 'class', label: 'Classes', color: 'var(--bal-class)' },
  { key: 'study', label: 'Study & practice', color: 'var(--bal-study)' },
  { key: 'routine', label: 'Meals, travel & routines', color: 'var(--bal-routine)' },
  { key: 'free', label: 'Free time', color: 'var(--bal-free)' },
];
