// Editable lists of class names (the Fees and the Leave pages each keep one).
const { ValidationError } = require('./errors');

// The starting list: every Baseline entry of type "class" (not study or routine), by title.
function baselineClassNames(data) {
  return [...new Set(data.classes.filter((c) => c.kind === 'class').map((c) => c.title))].sort();
}

// Checks a list sent by the app: trims, drops blanks and duplicates (ignoring case), sorts.
function cleanClassNames(input) {
  if (!Array.isArray(input)) throw new ValidationError('The class list must be a list of names.');
  const seen = new Set();
  const list = [];
  for (const raw of input) {
    const name = typeof raw === 'string' ? raw.trim() : '';
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    list.push(name);
  }
  return list.sort((a, b) => a.localeCompare(b));
}

module.exports = { baselineClassNames, cleanClassNames };
