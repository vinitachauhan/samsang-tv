// UI constants. Categories, genres and languages now come from the API (/api/filters, /api/kids).

export const SORTS = [
  ['trending', 'Trending'],
  ['newest', 'Recently Added'],
  ['year-desc', 'Release year (new → old)'],
  ['year-asc', 'Release year (old → new)'],
  ['title', 'A - Z'],
];

// Age ratings → minimum viewer age (same table as the server)
export const AGE_VALUE = { U: 0, 'U/A 7+': 7, 'U/A 13+': 13, 'U/A 16+': 16, A: 18 };
export const ageOf = (rating) => AGE_VALUE[rating] ?? 18;

// Kids age bands shown in the Kids Zone
export const KIDS_AGE_BANDS = [
  { key: 'all', label: 'All', max: 12 },
  { key: '0-3', label: '0-3 years', max: 3 },
  { key: '4-7', label: '4-7 years', max: 7 },
  { key: '8-12', label: '8-12 years', max: 12 },
];
