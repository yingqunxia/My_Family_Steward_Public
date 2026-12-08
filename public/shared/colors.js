
// Event colours. Each person has a colour family (first child warm, second cool) and each
// category gets its own shade within that family. School and routines are neutral for everyone.

const NEUTRAL_COLORS = {
  school: '#a3acb8',
  meal: '#a8a29e',
  travel: '#a8a29e',
  routine: '#a8a29e',
};

const PALETTES = {
  // Reds, oranges, golds and pinks.
  warm: {
    chinese: '#d64545',
    science: '#e2603f',
    piano: '#e8792f',
    writing: '#b8793a',
    math: '#e3a008',
    homework: '#a1887f',
    club: '#e3668a',
    dance: '#d6458f',
    viola: '#b4579a',
    swimming: '#c7685a',
    art: '#cf5f6f',
    sport: '#d08a3f',
    health: '#b86b6b',
    planning: '#a9746e',
    other: '#b9848a',
  },
  // Blues, teals, indigos and greens.
  cool: {
    art: '#3b82f6',
    club: '#0ea5b7',
    chinese: '#4f67d9',
    swimming: '#0f9f8f',
    sport: '#2e9e6a',
    math: '#6e6bd8',
    piano: '#3a9bd9',
    viola: '#5b7fc7',
    dance: '#4aa3a0',
    writing: '#5a86b0',
    science: '#2c8c9e',
    homework: '#7a93c9',
    health: '#4e9a8a',
    planning: '#6b87a8',
    other: '#7f96b0',
  },
};

// People without a palette use their own colour for every category.
const PERSON_PALETTE = { child1: 'warm', child2: 'cool' };

export function eventColor(person, category) {
  if (NEUTRAL_COLORS[category]) return NEUTRAL_COLORS[category];
  const palette = PALETTES[PERSON_PALETTE[person.id]];
  return (palette && palette[category]) || person.color;
}

export const categoryLabel = (c) => (c === 'math' ? 'Maths' : c[0].toUpperCase() + c.slice(1));

