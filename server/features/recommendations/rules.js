// Rules: the family's scheduling rules, checked on the Recommendations page.
const { ValidationError } = require('../../core/errors');
const { mutate, newId } = require('../../core/storage');

function addRule(input) {
  return mutate((data) => {
    const text = String(input.text || '').trim();
    if (!text) throw new ValidationError('Rule text is required.');
    const personId = input.personId || data.people[0]?.id;
    if (!data.people.some((p) => p.id === personId)) throw new ValidationError(`Unknown person "${personId}".`);
    const rule = { id: newId('r'), rank: Math.max(0, ...data.rules.map((r) => r.rank)) + 1, personId, check: null, text };
    data.rules.push(rule);
    return rule;
  });
}

function updateRule(id, input) {
  return mutate((data) => {
    const r = data.rules.find((x) => x.id === id);
    if (!r) throw new ValidationError('That rule no longer exists.');
    if ('text' in input) {
      const text = String(input.text || '').trim();
      if (!text) throw new ValidationError('Rule text is required.');
      r.text = text;
    }
    return r;
  });
}

function deleteRule(id) {
  return mutate((data) => {
    const i = data.rules.findIndex((x) => x.id === id);
    if (i < 0) throw new ValidationError('That rule no longer exists.');
    return data.rules.splice(i, 1)[0];
  });
}

module.exports = { addRule, updateRule, deleteRule };
