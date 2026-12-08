// Fees: what each person owes for each class, over a term, a year or a custom date range.
const { ValidationError } = require('../../core/errors');
const { isISODate } = require('../../core/dates');
const { load, mutate, newId } = require('../../core/storage');
const { cleanClassNames } = require('../../core/class-list');
const { cleanSortOrder } = require('../../core/sort-order');

const RANGE_TYPES = ['term', 'year', 'custom'];
const PAID_VALUES = ['yes', 'pending'];

function cleanFee(data, input, existing = {}) {
  const f = { ...existing };
  for (const k of ['personId', 'className', 'rangeType', 'termId', 'year', 'start', 'end', 'amount', 'amountConfirmed', 'paid', 'comment']) {
    if (!(k in input)) continue;
    const v = typeof input[k] === 'string' ? input[k].trim() : input[k];
    if (k === 'personId' && !data.people.some((p) => p.id === v)) throw new ValidationError(`Unknown person "${v}".`);
    if (k === 'className' && !v) throw new ValidationError('Class is required.');
    if (k === 'rangeType' && !RANGE_TYPES.includes(v)) throw new ValidationError(`Date range must be one of ${RANGE_TYPES.join(', ')}.`);
    if (k === 'paid' && !PAID_VALUES.includes(v)) throw new ValidationError('Paid must be Yes or Pending.');
    if (k === 'amount') {
      const n = Number(v);
      if (v === null || !Number.isFinite(n) || n < 0) throw new ValidationError('Amount must be a number that is not negative.');
      f.amount = Math.round(n * 100) / 100;
      continue;
    }
    if (k === 'amountConfirmed') {
      f.amountConfirmed = v === true || v === 'true' || v === 'yes';
      continue;
    }
    if (k === 'year') {
      const n = Number(v);
      f.year = v === '' || v === null || v === undefined ? null : n;
      if (f.year !== null && !(Number.isInteger(n) && n >= 2000 && n <= 2100)) throw new ValidationError('Year must be like 2026.');
      continue;
    }
    if ((k === 'start' || k === 'end') && v && !isISODate(v)) throw new ValidationError(`${k} must be a date.`);
    f[k] = v || (k === 'comment' ? '' : null);
  }
  // Only the fields of the chosen range type are kept.
  if (f.rangeType === 'term') {
    if (!data.terms.some((t) => t.id === f.termId)) throw new ValidationError('Please choose a term.');
    f.year = null; f.start = null; f.end = null;
  } else if (f.rangeType === 'year') {
    if (!f.year) throw new ValidationError('Please enter a year.');
    f.termId = null; f.start = null; f.end = null;
  } else {
    if (!f.start || !f.end) throw new ValidationError('Please choose a start and an end date.');
    if (f.end < f.start) throw new ValidationError('End date must be after the start date.');
    f.termId = null; f.year = null;
  }
  for (const k of ['personId', 'className', 'amount', 'paid']) {
    if (f[k] === undefined || f[k] === null || f[k] === '') throw new ValidationError(`${k === 'className' ? 'Class' : k} is required.`);
  }
  return f;
}

function listFeeClasses() {
  return load().feeClasses;
}

// Replaces the whole list (see core/class-list.js).
function setFeeClasses(input) {
  const list = cleanClassNames(input);
  return mutate((data) => {
    data.feeClasses = list;
    return list;
  });
}

const SORT_KEYS = ['name', 'class', 'range', 'amount', 'confirmed', 'paid', 'comment'];

function listFeeSort() {
  return load().feeSort;
}

// Saves the sort order of the Fees table (shared by everyone).
function setFeeSort(input) {
  const list = cleanSortOrder(input, SORT_KEYS);
  return mutate((data) => {
    data.feeSort = list;
    return list;
  });
}

function listFees() {
  return load().fees;
}

function addFee(input) {
  return mutate((data) => {
    const f = { id: newId('f'), ...cleanFee(data, { rangeType: 'term', paid: 'pending', comment: '', amount: 0, amountConfirmed: false, ...input }) };
    data.fees.push(f);
    return f;
  });
}

function updateFee(id, input) {
  return mutate((data) => {
    const f = data.fees.find((x) => x.id === id);
    if (!f) throw new ValidationError('That fee no longer exists.');
    Object.assign(f, cleanFee(data, input, f));
    return f;
  });
}

function deleteFee(id) {
  return mutate((data) => {
    const i = data.fees.findIndex((x) => x.id === id);
    if (i < 0) throw new ValidationError('That fee no longer exists.');
    return data.fees.splice(i, 1)[0];
  });
}

module.exports = { listFeeSort, setFeeSort, listFeeClasses, setFeeClasses, listFees, addFee, updateFee, deleteFee };
