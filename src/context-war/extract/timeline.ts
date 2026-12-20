// A historical count, a retracted measurement, and a current observation are
// distinct assertions. Keep the original document for citation, but only
// evaluate its current observations.
const retracted =
  /\b(?:incorrectly|wrongly|mistakenly|erroneously|in error|was wrong|was incorrect|erroneous|incorrect (?:entry|value|record|cgpa))\b/i;
const past =
  /\b(?:(?:last|previous|prior|earlier|past) (?:term|semester|year|session)|formerly|previously had|used to have|initially had)\b/i;
const current =
  /\b(?:current(?:ly)?|now|today|corrected to|revised to|as of|still|remains?)\b/i;

export function observations(parts: string[]) {
  return parts.filter((piece) => {
    if (current.test(piece)) return true;
    return !retracted.test(piece) && !past.test(piece);
  });
}
