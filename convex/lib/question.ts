/**
 * Similarity limits for the hosted Supermemory service. Measured on the live
 * site on January 1, 2027: text that had nothing to do with the question scored
 * 0.54 to 0.57, and the right memory 0.67. Other models use other scales.
 */
export const SIMILARITY = {
  /** Below this, a memory has nothing to do with the question. */
  least: 0.6,
  /** How far ahead the best one must be before the view moves by itself. */
  clearLead: 0.05,
};

const MONTH = "(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?";
const SEASON = "(?:spring|summer|autumn|fall|winter)";
/** "in June 2015", "before 2015", "2015-06-05" and "6/5/2015". */
const DATED = new RegExp(
  `(?:\\b(?:in|on|by|of|from|since|until|till|before|after|during|around|about|the|early|late)\\s+)*` +
    `(?:\\b(?:year|${SEASON}|${MONTH}(?:\\s+\\d{1,2}(?:st|nd|rd|th)?,?)?)\\s+)?` +
    `(?:\\b\\d{1,2}[/.-]\\d{1,2}[/.-])?\\b((?:1[89]|20)\\d\\d)(?:-\\d{1,2}(?:-\\d{1,2})?)?(?:['’]s)?\\b`,
  "gi",
);
/** "last summer" and "yesterday". Old memories have no last summer. */
const RELATIVE = new RegExp(
  `\\b(?:yesterday|today|(?:last|past|this|next)\\s+(?:day|week|weekend|month|year|${SEASON}))\\b`,
  "gi",
);

/**
 * The question as the search provider should read it. It takes phrases such as
 * "in 2015" as a limit on when a note was saved, which hides every memory of an
 * earlier time. A year in brackets only counts as a word.
 */
export function withoutTimeLimits(question: string) {
  const years: string[] = [];
  const rest = question
    .replace(DATED, (_, year: string) => {
      years.push(year);
      return " ";
    })
    .replace(RELATIVE, " ")
    .replace(/\s+/g, " ")
    .replace(/ (?=[?.,!])/g, "")
    .trim();
  return [rest, ...years.map((year) => `(${year})`)].join(" ").trim();
}
