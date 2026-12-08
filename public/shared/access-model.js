// The pages of the app (left panel order) and what each permission level means.
// firestore.rules enforces the same page -> data mapping online: change both together.

export const PAGES = [
  { id: 'goals', label: 'Goals' },
  { id: 'milestones', label: 'Milestones' },
  { id: 'week', label: 'Week' },
  // Not in the left panel: reference pages opened from links on Week, for anyone who can open Week.
  { id: 'baseline', label: 'Baseline', parent: 'week', hidden: true },
  { id: 'terms', label: 'Terms', parent: 'week', hidden: true },
  { id: 'recommendations', label: 'Recommendations' },
  { id: 'admin', label: 'Admin', group: true },
  { id: 'leave', label: 'Leave', parent: 'admin' },
  { id: 'fees', label: 'Fees', parent: 'admin' },
  { id: 'families', label: 'Families', parent: 'admin', superOnly: true },
  { id: 'users', label: 'Users', parent: 'admin', adminOnly: true },
];

// The app owner. Keep in step with isSuper() in firestore.rules.
export const SUPERADMINS = ['owner@example.com'];

export const LEVELS = [['none', 'No access'], ['view', 'View'], ['edit', 'View and edit']];
// Pages whose access an admin can set per user.
export const GRANTABLE = PAGES.filter((p) => !p.group && !p.hidden && !p.adminOnly && !p.superOnly);

// session: { role: 'admin' | 'member', isSuper, pages: { pageId: level } }
export function levelFor(session, pageId) {
  const page = PAGES.find((p) => p.id === pageId);
  if (!page || page.group) return 'none';
  if (page.superOnly) return session.isSuper ? 'edit' : 'none';
  if (page.adminOnly) return session.role === 'admin' ? 'edit' : 'none';
  if (session.role === 'admin') return 'edit';
  if (pageId === 'baseline') return levelFor(session, 'week'); // same data as Week
  // Terms are shared by the whole family and other data depends on them, so only admins change them.
  if (pageId === 'terms') return levelFor(session, 'week') === 'none' ? 'none' : 'view';
  return session.pages?.[pageId] || 'none';
}

export const allowedPages = (session) => PAGES.filter((p) => !p.group && levelFor(session, p.id) !== 'none').map((p) => p.id);
