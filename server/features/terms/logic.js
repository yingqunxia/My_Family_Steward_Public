// Terms and school holidays. The baseline only appears on dates inside a term (type 'term'), never in a holiday.
const { ValidationError } = require('../../core/errors');
const { isISODate } = require('../../core/dates');
const { mutate, newId } = require('../../core/storage');

function cleanTerm(input, existing = {}) {
  const t = { ...existing };
  if ('name' in input) {
    t.name = String(input.name || '').trim();
    if (!t.name) throw new ValidationError('Term name is required.');
  }
  if ('type' in input) {
    if (!['term', 'holiday'].includes(input.type)) throw new ValidationError('Type must be term or holiday.');
    t.type = input.type;
  }
  for (const k of ['start', 'end']) {
    if (k in input) {
      t[k] = input[k] || null;
      if (t[k] && !isISODate(t[k])) throw new ValidationError(`Term ${k} must be a date.`);
    }
  }
  if (t.start && t.end && t.start > t.end) throw new ValidationError('Term end must be after its start.');
  return t;
}

function checkTermOverlap(terms, t) {
  const clash = terms.find((x) => x.id !== t.id && x.start && x.end && t.start && t.end && x.start <= t.end && t.start <= x.end);
  if (clash) throw new ValidationError(`These dates overlap ${clash.name}.`);
}

function addTerm(input) {
  return mutate((data) => {
    const t = { id: newId('t'), ...cleanTerm({ type: 'term', start: null, end: null, ...input }) };
    if (!t.name) throw new ValidationError('Term name is required.');
    checkTermOverlap(data.terms, t);
    data.terms.push(t);
    data.terms.sort((a, b) => (a.start || '9999').localeCompare(b.start || '9999'));
    return t;
  });
}

function updateTerm(id, input) {
  return mutate((data) => {
    const t = data.terms.find((x) => x.id === id);
    if (!t) throw new ValidationError('That term no longer exists.');
    const next = cleanTerm(input, t);
    checkTermOverlap(data.terms, next);
    Object.assign(t, next);
    data.terms.sort((a, b) => (a.start || '9999').localeCompare(b.start || '9999'));
    return t;
  });
}

function deleteTerm(id) {
  return mutate((data) => {
    const i = data.terms.findIndex((x) => x.id === id);
    if (i < 0) throw new ValidationError('That term no longer exists.');
    if ((data.fees || []).some((f) => f.termId === id)) throw new ValidationError('Fees are set for this term. Change or delete those fees first.');
    return data.terms.splice(i, 1)[0];
  });
}

module.exports = { addTerm, updateTerm, deleteTerm };
