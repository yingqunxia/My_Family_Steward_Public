// A saved sort order for a table (Fees, Leave records): columns in priority order, each ascending or descending.
const { ValidationError } = require('./errors');

// Checks a sort order sent by the app against the table's column keys; drops repeated columns.
function cleanSortOrder(input, allowedKeys) {
  if (!Array.isArray(input)) throw new ValidationError('The sort order must be a list.');
  const seen = new Set();
  const list = [];
  for (const s of input) {
    if (!s || !allowedKeys.includes(s.key)) throw new ValidationError('Unknown column to sort by.');
    if (!['asc', 'desc'].includes(s.dir)) throw new ValidationError('Sort direction must be asc or desc.');
    if (seen.has(s.key)) continue;
    seen.add(s.key);
    list.push({ key: s.key, dir: s.dir });
  }
  return list;
}

module.exports = { cleanSortOrder };
