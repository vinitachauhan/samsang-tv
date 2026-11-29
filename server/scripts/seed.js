// Loads the starter catalog, categories, genres, languages and live channels into MongoDB.
//   npm run seed -w server            (adds anything missing, keeps admin edits)
//   npm run seed -w server -- --force (rewrites seed titles from the seed file)
import { connectDB, disconnectDB } from '../config/db.js';
import { seedContent } from '../seed/seedContent.js';

if (!(await connectDB())) process.exit(1);
try {
  await seedContent({ force: process.argv.includes('--force') });
} catch (err) {
  console.error('[seed] Failed:', err.message);
  process.exitCode = 1;
} finally {
  await disconnectDB();
}
