// Local development server for the API (the Vite dev server proxies /api here).
// Reads settings from a .env file. If MONGODB_URI is not set, starts a throwaway
// in-memory MongoDB so you can try everything without an Atlas account.
const fs = require('fs');
const path = require('path');

const envFile = path.join(__dirname, '..', '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}

async function main() {
  if (!process.env.MONGODB_URI) {
    const { MongoMemoryServer } = require('mongodb-memory-server');
    const mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri();
    console.log('No MONGODB_URI set: using a temporary in-memory database (data is lost when you stop).');
  }
  const app = require('./app');
  const port = Number(process.env.PORT) || 4000;
  app.listen(port, () => console.log(`API running at http://localhost:${port}/api`));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
