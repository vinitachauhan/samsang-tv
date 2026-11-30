// Seed catalog: only open-licence (Creative Commons) or public-domain titles.
// Loaded into MongoDB by `npm run seed -w server` (and automatically on first start).
// `addedAt` = date added to Samsang TV; `trending` = internal ranking weight.

const BBB_HLS = 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8';
const TOS_HLS = 'https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8';


// ---- Seasons & episodes -------------------------------------------------------
// ep(number, title, durationMin, description, extra)
const ep = (number, title, duration, description, extra = {}) => ({ number, title, duration, description, ...extra });

const CAMINANDES = [
  {
    number: 1, year: 2013, episodes: [
      ep(1, 'Llama Drama', 2, 'Koro the llama wants to cross a road in Patagonia - but the road has other plans.'),
      ep(2, 'Gran Dillama', 3, 'The grass is always greener on the other side of the electric fence.'),
      ep(3, 'Llamigos', 3, 'Koro meets Oti, a penguin, and the two fight over the last red berries of winter.', { year: 2016 }),
    ],
  },
];

const SUPERMAN = [
  {
    number: 1, year: 1941, episodes: [
      ep(1, 'Superman (The Mad Scientist)', 10, 'A mad scientist threatens Metropolis with his destructive Electrothanasia Ray.'),
      ep(2, 'The Mechanical Monsters', 10, 'Giant flying robots rob banks and jewellery stores across the city.'),
      ep(3, 'Billion Dollar Limited', 9, 'Bandits attack a train carrying a fortune in gold - with Lois Lane on board.'),
      ep(4, 'The Arctic Giant', 9, 'A frozen prehistoric monster thaws out and runs wild through Metropolis.'),
      ep(5, 'The Bulleteers', 8, 'A gang in a bullet-shaped rocket car blackmails the city.'),
      ep(6, 'The Magnetic Telescope', 8, 'A scientist pulls comets towards Earth with his giant magnetic telescope.'),
      ep(7, 'Electric Earthquake', 9, 'A scientist demands Manhattan and threatens to sink it with earthquakes.'),
      ep(8, 'Volcano', 8, 'Lois and Clark cover an erupting volcano that endangers an entire town.'),
      ep(9, 'Terror on the Midway', 8, 'A giant gorilla escapes at the circus and Superman must stop it.'),
    ],
  },
  {
    number: 2, year: 1942, episodes: [
      ep(1, 'Japoteurs', 9, 'Enemy agents hijack the world’s largest bomber. Contains wartime stereotypes of its era.', { age: 'U/A 13+', advisory: true }),
      ep(2, 'Showdown', 8, 'A crook disguised as Superman goes on a crime spree.'),
      ep(3, 'Eleventh Hour', 9, 'Superman sabotages enemy ships in wartime Yokohama. Contains wartime stereotypes of its era.', { age: 'U/A 13+', advisory: true }),
      ep(4, 'Destruction, Inc.', 9, 'Lois goes undercover at a munitions plant targeted by saboteurs.', { year: 1942 }),
      ep(5, 'The Mummy Strikes', 8, 'Ancient guardians come to life in a museum mystery.', { year: 1943 }),
      ep(6, 'Jungle Drums', 9, 'Lois is captured by enemy agents hiding in the jungle.', { year: 1943 }),
      ep(7, 'The Underground World', 8, 'An expedition into deep caverns discovers a hidden race of hawk-men.', { year: 1943 }),
      ep(8, 'Secret Agent', 8, 'Superman protects an undercover agent carrying vital information.', { year: 1943 }),
    ],
  },
];

const HILLBILLIES = [
  {
    number: 1, year: 1962, episodes: [
      ep(1, 'The Clampetts Strike Oil', 26, 'Jed Clampett strikes oil on his land and the family moves to Beverly Hills.'),
      ep(2, 'Getting Granny’s Glasses', 26, 'The family tries to settle in while Granny needs a new pair of glasses.'),
      ep(3, 'The Clampetts Meet Mrs. Drysdale', 26, 'The new neighbours meet the banker’s snobbish wife.'),
      ep(4, 'Jed Buys Stock', 26, 'Jed gets a lesson in how the stock market works.'),
    ],
  },
];

export const CATALOG = [
  {
    id: 'player-test', industry: 'International', title: 'Samsang TV Player Test', type: 'movie', year: 2026, duration: 1, age: 'U',
    genres: ['Test'], languages: ['Hindi', 'English'], unlisted: true,
    description: 'Generated test signal for checking quality (360p-1080p), Hindi/English audio, subtitles, speed and downloads.',
    director: 'Samsang TV', cast: [], license: 'Generated test signal - no copyright',
    videoKey: 'player-test', palette: ['#1d6ff2', '#0b1222'], trending: 0, addedAt: '2026-11-29',
  },
  {
    id: 'big-buck-bunny', industry: 'International', kidsCategory: 'Cartoons', title: 'Big Buck Bunny', type: 'movie', year: 2008, duration: 10, age: 'U',
    genres: ['Animation', 'Comedy'], languages: ['No Dialogue'], kids: true,
    description: 'A giant, gentle rabbit is pushed too far by three bullying rodents, and decides it is time for some payback.',
    director: 'Sacha Goedegebure', cast: [], license: 'CC BY 3.0 - Blender Foundation',
    videoUrl: BBB_HLS, palette: ['#3f9b4b', '#0e3a1c'], trending: 98, addedAt: '2026-11-20', featured: true,
  },
  {
    id: 'tears-of-steel', industry: 'International', title: 'Tears of Steel', type: 'movie', year: 2012, duration: 12, age: 'U/A 13+',
    genres: ['Sci-Fi', 'Action'], languages: ['English'],
    description: 'In a future Amsterdam, a group of warriors and scientists gather to save the world from destructive robots.',
    director: 'Ian Hubert', cast: ['Derek de Lint', 'Sergio Hasselbaink', 'Vanja Rukavina', 'Denise Rebergen'],
    license: 'CC BY 3.0 - Blender Foundation', videoUrl: TOS_HLS,
    offline: true, downloadUrl: 'https://download.blender.org/demo/movies/ToS/tears_of_steel_720p.mov', palette: ['#2a6fdb', '#0b1838'], trending: 95, addedAt: '2026-11-22', featured: true,
  },
  {
    id: 'sintel', industry: 'International', title: 'Sintel', type: 'movie', year: 2010, duration: 15, age: 'U/A 13+',
    genres: ['Animation', 'Fantasy', 'Action'], languages: ['English'],
    description: 'A lonely young woman searches the harsh lands for the baby dragon she once rescued and raised.',
    director: 'Colin Levy', cast: [], license: 'CC BY 3.0 - Blender Foundation',
    palette: ['#c0562b', '#2b0f08'], trending: 93, addedAt: '2026-11-18', featured: true,
  },
  {
    id: 'elephants-dream', industry: 'International', title: 'Elephants Dream', type: 'movie', year: 2006, duration: 11, age: 'U/A 7+',
    genres: ['Animation', 'Sci-Fi'], languages: ['English'],
    description: 'Two men explore a strange, ever-changing machine world, each seeing it in a completely different way.',
    director: 'Bassam Kurdali', cast: [], license: 'CC BY 2.5 - Blender Foundation',
    palette: ['#8a6a2f', '#1d160a'], trending: 70, addedAt: '2026-10-02',
  },
  {
    id: 'cosmos-laundromat', industry: 'International', title: 'Cosmos Laundromat', type: 'movie', year: 2015, duration: 12, age: 'U/A 13+',
    genres: ['Animation', 'Comedy', 'Fantasy'], languages: ['English'],
    description: 'On a desolate island, a suicidal sheep named Franck meets a quirky salesman who offers him the gift of a lifetime.',
    director: 'Mathieu Auvray', cast: [], license: 'CC BY 4.0 - Blender Foundation',
    palette: ['#7b4fd1', '#1a0e33'], trending: 82, addedAt: '2026-11-10', featured: true,
  },
  {
    id: 'spring', industry: 'International', kidsCategory: 'Kids Movies', title: 'Spring', type: 'movie', year: 2019, duration: 8, age: 'U',
    genres: ['Animation', 'Fantasy'], languages: ['No Dialogue'], kids: true,
    description: 'A shepherd girl and her dog face ancient spirits in order to continue the cycle of life.',
    director: 'Andy Goralczyk', cast: [], license: 'CC BY 4.0 - Blender Foundation',
    palette: ['#2fa39a', '#062a28'], trending: 78, addedAt: '2026-11-05',
  },
  {
    id: 'agent-327', industry: 'International', title: 'Agent 327: Operation Barbershop', type: 'movie', year: 2017, duration: 4, age: 'U/A 7+',
    genres: ['Animation', 'Action', 'Comedy'], languages: ['No Dialogue'],
    description: 'Secret agent 327 goes undercover in a barbershop - and finds far more danger than a bad haircut.',
    director: 'Colin Levy, Hjalti Hjalmarsson', cast: [], license: 'CC BY 4.0 - Blender Foundation',
    palette: ['#d14b4b', '#330d0d'], trending: 88, addedAt: '2026-11-15',
  },
  {
    id: 'hero', industry: 'International', title: 'Hero', type: 'movie', year: 2018, duration: 4, age: 'U/A 7+',
    genres: ['Animation', 'Action'], languages: ['No Dialogue'],
    description: 'A short adventure showcasing hand-drawn 2D animation inside a 3D world.',
    director: 'Hjalti Hjalmarsson', cast: [], license: 'CC BY 4.0 - Blender Foundation',
    palette: ['#e08b2b', '#331d06'], trending: 66, addedAt: '2026-09-28',
  },
  {
    id: 'coffee-run', industry: 'International', kidsCategory: 'Cartoons', title: 'Coffee Run', type: 'movie', year: 2020, duration: 3, age: 'U',
    genres: ['Animation', 'Comedy'], languages: ['No Dialogue'], kids: true,
    description: 'Fueled by caffeine, a young woman races through the bittersweet memories of her life.',
    director: 'Hjalti Hjalmarsson', cast: [], license: 'CC BY 4.0 - Blender Foundation',
    palette: ['#a0623a', '#24130a'], trending: 72, addedAt: '2026-10-20',
  },
  {
    id: 'sprite-fright', industry: 'International', title: 'Sprite Fright', type: 'movie', year: 2021, duration: 10, age: 'U/A 13+',
    genres: ['Animation', 'Horror', 'Comedy'], languages: ['English'],
    description: 'A group of rowdy teenagers on a forest trip discover that the cute local sprites are not so friendly after all.',
    director: 'Matthew Luhn', cast: [], license: 'CC BY 4.0 - Blender Foundation',
    palette: ['#5c8f2a', '#11200a'], trending: 90, addedAt: '2026-11-25',
  },
  {
    id: 'charge', industry: 'International', title: 'Charge', type: 'movie', year: 2022, duration: 4, age: 'U/A 13+',
    genres: ['Animation', 'Action', 'Thriller'], languages: ['No Dialogue'],
    description: 'In a cold, dystopian future, an old man breaks into a battery facility - and meets its guardian robot.',
    director: 'Hjalti Hjalmarsson', cast: [], license: 'CC BY 4.0 - Blender Foundation',
    palette: ['#2f8fd1', '#08192a'], trending: 86, addedAt: '2026-11-26',
  },
  {
    id: 'wing-it', industry: 'International', kidsCategory: 'Cartoons', title: 'Wing It!', type: 'movie', year: 2023, duration: 4, age: 'U',
    genres: ['Animation', 'Comedy'], languages: ['No Dialogue'], kids: true,
    description: 'A rooster and a cat build a rocket from junk in a barn. What could possibly go wrong?',
    director: 'Rik Schutte', cast: [], license: 'CC BY 4.0 - Blender Foundation',
    palette: ['#d6a82a', '#2e2306'], trending: 84, addedAt: '2026-11-27',
  },
  {
    id: 'the-kid', industry: 'Hollywood', title: 'The Kid', type: 'movie', year: 1921, duration: 68, age: 'U',
    genres: ['Comedy', 'Drama'], languages: ['Silent'],
    description: 'The Tramp finds an abandoned baby and raises him - until the authorities try to take the boy away.',
    director: 'Charlie Chaplin', cast: ['Charlie Chaplin', 'Jackie Coogan', 'Edna Purviance'], license: 'Public Domain',
    palette: ['#8c8c8c', '#1a1a1a'], trending: 64, addedAt: '2026-08-15',
  },
  {
    id: 'the-general', industry: 'Hollywood', title: 'The General', type: 'movie', year: 1926, duration: 78, age: 'U',
    genres: ['Action', 'Comedy'], languages: ['Silent'],
    description: 'A train engineer chases down the spies who stole his beloved locomotive, in one of the great silent comedies.',
    director: 'Buster Keaton, Clyde Bruckman', cast: ['Buster Keaton', 'Marion Mack'], license: 'Public Domain',
    palette: ['#9a7b52', '#1f170c'], trending: 60, addedAt: '2026-08-15',
  },
  {
    id: 'his-girl-friday', industry: 'Hollywood', title: 'His Girl Friday', type: 'movie', year: 1940, duration: 92, age: 'U',
    genres: ['Comedy', 'Romance'], languages: ['English'],
    description: 'A fast-talking newspaper editor tries to win back his ex-wife and star reporter before she remarries.',
    director: 'Howard Hawks', cast: ['Cary Grant', 'Rosalind Russell', 'Ralph Bellamy'], license: 'Public Domain',
    palette: ['#b04a6b', '#2a0f19'], trending: 58, addedAt: '2026-09-01',
  },
  {
    id: 'charade', industry: 'Hollywood', title: 'Charade', type: 'movie', year: 1963, duration: 113, age: 'U/A 13+',
    genres: ['Thriller', 'Romance'], languages: ['English'],
    description: 'After her husband is murdered, a woman in Paris is pursued by men hunting for a fortune he stole.',
    director: 'Stanley Donen', cast: ['Cary Grant', 'Audrey Hepburn', 'Walter Matthau'], license: 'Public Domain',
    palette: ['#c23b3b', '#2b0b0b'], trending: 76, addedAt: '2026-10-12',
  },
  {
    id: 'detour', industry: 'Hollywood', title: 'Detour', type: 'movie', year: 1945, duration: 68, age: 'U/A 13+',
    genres: ['Thriller', 'Crime'], languages: ['English'],
    description: 'A hitchhiking pianist is drawn into a nightmare of bad luck and worse decisions on the road to Los Angeles.',
    director: 'Edgar G. Ulmer', cast: ['Tom Neal', 'Ann Savage'], license: 'Public Domain',
    palette: ['#4a5a7a', '#0d121c'], trending: 55, addedAt: '2026-09-10',
  },
  {
    id: 'nosferatu', industry: 'International', title: 'Nosferatu', type: 'movie', year: 1922, duration: 94, age: 'U/A 13+',
    genres: ['Horror'], languages: ['Silent'],
    description: 'An estate agent travels to the castle of the mysterious Count Orlok - and brings a plague back with him.',
    director: 'F. W. Murnau', cast: ['Max Schreck', 'Gustav von Wangenheim', 'Greta Schroder'], license: 'Public Domain',
    palette: ['#4b3f6b', '#0f0b18'], trending: 68, addedAt: '2026-10-31',
  },
  {
    id: 'night-of-the-living-dead', industry: 'Hollywood', title: 'Night of the Living Dead', type: 'movie', year: 1968, duration: 96, age: 'A',
    genres: ['Horror', 'Thriller'], languages: ['English'],
    description: 'Strangers barricade themselves in a farmhouse as the dead rise and surround them.',
    director: 'George A. Romero', cast: ['Duane Jones', 'Judith O\'Dea'], license: 'Public Domain',
    palette: ['#6b6b6b', '#0d0d0d'], trending: 74, addedAt: '2026-10-31',
  },
  {
    id: 'gullivers-travels', industry: 'Hollywood', kidsCategory: 'Kids Movies', title: "Gulliver's Travels", type: 'movie', year: 1939, duration: 76, age: 'U',
    genres: ['Animation', 'Adventure'], languages: ['English'], kids: true,
    description: 'Shipwrecked sailor Gulliver washes ashore in Lilliput, a land of tiny people on the brink of war.',
    director: 'Dave Fleischer', cast: [], license: 'Public Domain',
    palette: ['#2f86c9', '#0a1d2e'], trending: 62, addedAt: '2026-09-20',
  },
  // Indian silent classics. Public domain in India (released 1913 / 1918; Dadasaheb Phalke died 1944).
  // Video: process the archive.org copies with scripts/process-video.js under these keys.
  {
    id: 'raja-harishchandra', industry: 'Bollywood', title: 'Raja Harishchandra', type: 'movie', year: 1913, duration: 11, age: 'U',
    genres: ['Mythology', 'Drama'], languages: ['Silent', 'Hindi'], tags: ['Old Classics'],
    description: "India's first full-length feature film. The truthful King Harishchandra gives up his kingdom, his family and his freedom to keep his word. (Silent film with Hindi and English intertitles; the surviving reels.)",
    director: 'Dadasaheb Phalke', cast: ['Dattatraya Damodar Dabke', 'Anna Salunke'],
    license: 'Public Domain (India) - 1913, Dadasaheb Phalke; copy: archive.org/details/RajaHarishchandra1913 (CC0)',
    videoKey: 'raja-harishchandra-1913', palette: ['#a0522d', '#1e0f06'], trending: 72, addedAt: '2026-11-30',
  },
  {
    id: 'shri-krishna-janma', industry: 'Bollywood', title: 'Shri Krishna Janma', type: 'movie', year: 1918, duration: 12, age: 'U',
    genres: ['Mythology', 'Drama'], languages: ['Silent', 'Hindi'], tags: ['Old Classics'],
    description: 'Dadasaheb Phalke tells the story of the birth of Lord Krishna and his victory over the tyrant king Kansa. (Silent film.)',
    director: 'Dadasaheb Phalke', cast: ['Mandakini Phalke'],
    license: 'Public Domain (India) - 1918, Dadasaheb Phalke; copy: archive.org (Public Domain Mark)',
    videoKey: 'shri-krishna-janma-1918', palette: ['#1e5aa8', '#0a1428'], trending: 70, addedAt: '2026-11-30',
  },
  {
    id: 'caminandes', industry: 'International', kidsCategory: 'Animated Series', title: 'Caminandes', type: 'tv', year: 2013, seasons: CAMINANDES, age: 'U',
    genres: ['Animation', 'Comedy'], languages: ['No Dialogue'], kids: true,
    description: 'Koro the llama keeps finding creative - and disastrous - ways to get past obstacles in Patagonia.',
    director: 'Pablo Vazquez', cast: [], license: 'CC BY 3.0 - Blender Foundation',
    palette: ['#d48a3a', '#2e1a06'], trending: 80, addedAt: '2026-11-12',
  },
  {
    id: 'superman-1941', industry: 'Hollywood', kidsCategory: 'Animated Series', title: 'Superman (1941)', type: 'tv', year: 1941, seasons: SUPERMAN, age: 'U/A 7+',
    genres: ['Animation', 'Action'], languages: ['English'], kids: true,
    description: 'The classic animated adventures of the Man of Steel, battling villains and saving Metropolis.',
    director: 'Dave Fleischer', cast: ['Bud Collyer', 'Joan Alexander'], license: 'Public Domain',
    palette: ['#2a55c4', '#3a0d0d'], trending: 79, addedAt: '2026-11-08',
  },
  {
    id: 'beverly-hillbillies', industry: 'Hollywood', title: 'The Beverly Hillbillies', type: 'tv', year: 1962, seasons: HILLBILLIES, age: 'U',
    genres: ['Comedy'], languages: ['English'],
    description: 'A poor mountain family strikes oil, gets rich and moves to Beverly Hills. (Selected public-domain episodes from season 1.)',
    director: 'Paul Henning', cast: ['Buddy Ebsen', 'Irene Ryan', 'Donna Douglas', 'Max Baer Jr.'], license: 'Public Domain',
    palette: ['#5a8a3a', '#14200c'], trending: 57, addedAt: '2026-09-05',
  },
];
