// Default categories per section. Filters reference genre / language *names*;
// the seeder turns them into ObjectId references. Admins edit these in Phase 7.
export const CATEGORY_SEED = {
  movie: [
    { name: 'Bollywood', filter: { industry: 'Bollywood' } },
    { name: 'Hollywood', filter: { industry: 'Hollywood' } },
    { name: 'South Indian', filter: { languages: ['Tamil', 'Telugu', 'Kannada', 'Malayalam'] } },
    { name: 'Bhojpuri', filter: { languages: ['Bhojpuri'] } },
    { name: 'Punjabi', filter: { languages: ['Punjabi'] } },
    { name: 'Tamil', filter: { languages: ['Tamil'] } },
    { name: 'Telugu', filter: { languages: ['Telugu'] } },
    { name: 'Bengali', filter: { languages: ['Bengali'] } },
    { name: 'International', filter: { industry: 'International' } },
    { name: 'Comedy', filter: { genres: ['Comedy'] } },
    { name: 'Action', filter: { genres: ['Action'] } },
    { name: 'Romance', filter: { genres: ['Romance'] } },
    { name: 'Horror', filter: { genres: ['Horror'] } },
    { name: 'Thriller', filter: { genres: ['Thriller'] } },
    { name: 'Animation', filter: { genres: ['Animation'] } },
  ],
  tv: [
    { name: 'Hindi Serials', filter: { languages: ['Hindi'] } },
    { name: 'Comedy Shows', filter: { genres: ['Comedy'] } },
    { name: 'Drama Shows', filter: { genres: ['Drama'] } },
    { name: 'Reality Shows', filter: { genres: ['Reality'] } },
    { name: 'Old Serials', filter: { yearTo: 1999 } },
    { name: 'Latest Episodes', sort: 'newest' },
    { name: 'Popular Serials', slug: 'popular', sort: 'trending' },
  ],
  'web-series': [
    { name: 'Hindi Web Series', filter: { languages: ['Hindi'] } },
    { name: 'English Web Series', filter: { languages: ['English'] } },
    { name: 'Thriller', filter: { genres: ['Thriller'] } },
    { name: 'Romance', filter: { genres: ['Romance'] } },
    { name: 'Crime', filter: { genres: ['Crime'] } },
    { name: 'Action', filter: { genres: ['Action'] } },
    { name: 'Comedy', filter: { genres: ['Comedy'] } },
    { name: 'Drama', filter: { genres: ['Drama'] } },
  ],
  kids: [
    { name: 'Cartoons' },
    { name: 'Kids Movies' },
    { name: 'Animated Series' },
    { name: 'Rhymes' },
    { name: 'Educational' },
    { name: 'Moral Stories' },
  ],
};

export const LANGUAGE_SEED = [
  ['Hindi', 'हिन्दी'], ['English', 'English'], ['Tamil', 'தமிழ்'], ['Telugu', 'తెలుగు'], ['Bengali', 'বাংলা'],
  ['Punjabi', 'ਪੰਜਾਬੀ'], ['Bhojpuri', 'भोजपुरी'], ['Marathi', 'मराठी'], ['Kannada', 'ಕನ್ನಡ'], ['Malayalam', 'മലയാളം'],
  ['Gujarati', 'ગુજરાતી'], ['No Dialogue', 'No Dialogue'], ['Silent', 'Silent'],
];

export const GENRE_SEED = ['Action', 'Adventure', 'Animation', 'Comedy', 'Crime', 'Drama', 'Fantasy', 'Horror', 'Reality', 'Romance', 'Sci-Fi', 'Thriller', 'Western', 'Test'];
