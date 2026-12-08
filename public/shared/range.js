// The visible time range of the calendar; widened automatically when an event falls outside it.
// (An imported value cannot be reassigned from another module, so the setter lives here.)

export let START_MIN = 7 * 60;
export let END_MIN = 22 * 60 + 30;
export function setRange(start, end) { START_MIN = start; END_MIN = end; }

