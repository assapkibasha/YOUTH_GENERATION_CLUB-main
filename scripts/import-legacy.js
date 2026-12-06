// One-time import of the old Railway JSON data into MongoDB.
// Usage:  MONGODB_URI="..." node scripts/import-legacy.js [path/to/database.json]
// Existing records with the same id are skipped, so it is safe to run twice.
// Inline images are uploaded to Vercel Blob if BLOB_READ_WRITE_TOKEN is set.
const path = require('path');
const fs = require('fs');
const { getDb } = require('../server/db');
const { storeImage } = require('../server/images');

async function main() {
  const file = process.argv[2] || path.join(__dirname, 'legacy-database.json');
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  const db = await getDb();

  for (const [name, folder] of [['blogs', 'blog'], ['gallery', 'gallery'], ['joinSubmissions', null]]) {
    const docs = data[name] || [];
    let added = 0;
    for (const doc of docs) {
      if (await db.collection(name).findOne({ id: doc.id })) continue;
      const copy = { ...doc };
      if (folder && copy.image) copy.image = await storeImage(copy.image, folder);
      await db.collection(name).insertOne(copy);
      added++;
    }
    console.log(`${name}: ${added} added, ${docs.length - added} already there`);
  }
  process.exit(0);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
