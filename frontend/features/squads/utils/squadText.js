/** A squad average for display. 0 is a real score; null means no score yet. */
export function formatAverage(average) {
  return average === null || average === undefined ? "No score" : String(average);
}
