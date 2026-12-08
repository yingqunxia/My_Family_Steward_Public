// Read-only views of the whole data set.
const { DAYS, KINDS, CATEGORIES } = require('./constants');
const { load } = require('./storage');

function getMeta() {
  const data = load();
  return {
    // data.visiblePeople is set online for members who may only see some of the family (public/shared/cloud-data.js).
    people: data.visiblePeople ? data.people.filter((p) => data.visiblePeople.includes(p.id)) : data.people,
    allPeople: data.people,
    terms: data.terms,
    goals: data.goals,
    milestones: data.milestones || [],
    rules: data.rules,
    categories: CATEGORIES,
    kinds: KINDS,
    days: DAYS,
  };
}

// Read-only copy of everything, for calculations (insights.js).
function snapshot() {
  return load();
}

module.exports = { getMeta, snapshot };
