// MongoDB connection, cached across serverless invocations.
const { MongoClient } = require('mongodb');

let clientPromise = null;

function getClient() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    const err = new Error('Database is not configured (MONGODB_URI is missing).');
    err.status = 503;
    throw err;
  }
  if (!clientPromise) {
    const client = new MongoClient(uri, { maxPoolSize: 5, serverSelectionTimeoutMS: 8000 });
    clientPromise = client.connect().catch((err) => {
      clientPromise = null; // allow a retry on the next request
      throw err;
    });
  }
  return clientPromise;
}

async function getDb() {
  const client = await getClient();
  return client.db(process.env.MONGODB_DB || 'ygc');
}

async function collection(name) {
  const db = await getDb();
  return db.collection(name);
}

// Hide Mongo's internal _id; the app uses its own numeric `id`.
const PUBLIC = { projection: { _id: 0 } };

module.exports = { getDb, collection, PUBLIC };
