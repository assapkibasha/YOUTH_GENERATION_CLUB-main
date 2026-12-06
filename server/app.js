// Youth Generation Club API (runs as a Vercel serverless function, or locally via server/dev.js).
const express = require('express');
const { collection, PUBLIC } = require('./db');
const { checkCredentials, issueToken, requireAdmin } = require('./auth');
const { storeImage, removeImage } = require('./images');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', true);
app.use(express.json({ limit: '4mb' })); // Vercel caps request bodies at 4.5 MB

// ---------- helpers ----------

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

// Read a text field from the body: trims, enforces length, and optionally requires it.
function text(body, field, { max = 200, required = false } = {}) {
  const value = body[field];
  if (value === undefined || value === null || value === '') {
    if (required) throw httpError(400, `"${field}" is required.`);
    return '';
  }
  if (typeof value !== 'string' && typeof value !== 'number') throw httpError(400, `"${field}" must be text.`);
  const s = String(value).trim();
  if (required && !s) throw httpError(400, `"${field}" is required.`);
  if (s.length > max) throw httpError(400, `"${field}" is too long (max ${max} characters).`);
  return s;
}

function parseId(req) {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id)) throw httpError(400, 'Invalid id.');
  return id;
}

const newId = () => Date.now() * 1000 + Math.floor(Math.random() * 1000);
const today = () => new Date().toISOString().split('T')[0];

// Very small in-memory rate limiter (best effort: each serverless instance has its own memory).
function rateLimit({ windowMs, max, message }) {
  const hits = new Map();
  return (req, res, next) => {
    const now = Date.now();
    const key = req.ip || 'unknown';
    const entry = hits.get(key);
    if (!entry || entry.reset < now) {
      hits.set(key, { count: 1, reset: now + windowMs });
    } else if (++entry.count > max) {
      return res.status(429).json({ error: message });
    }
    if (hits.size > 5000) hits.clear();
    next();
  };
}

// ---------- health & auth ----------

app.get('/api/health', wrap(async (req, res) => {
  let database = 'not configured';
  if (process.env.MONGODB_URI) {
    try {
      await (await collection('blogs')).estimatedDocumentCount();
      database = 'ok';
    } catch {
      database = 'error';
    }
  }
  res.json({ status: 'OK', database, imageStorage: process.env.BLOB_READ_WRITE_TOKEN ? 'vercel-blob' : 'inline', timestamp: new Date().toISOString() });
}));

app.post('/api/auth/login',
  rateLimit({ windowMs: 15 * 60 * 1000, max: 10, message: 'Too many login attempts. Try again in 15 minutes.' }),
  wrap(async (req, res) => {
    const { username, password } = req.body || {};
    if (!checkCredentials(username, password)) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }
    res.json({ token: issueToken(username) });
  }));

app.get('/api/auth/me', requireAdmin, (req, res) => {
  res.json({ username: req.admin.sub, expiresAt: req.admin.exp });
});

// ---------- blogs ----------

const BLOG_CATEGORIES = ['Leadership', 'Technology', 'Culture', 'Environment', 'Business', 'Sports', 'Education'];

async function readBlog(body) {
  const category = text(body, 'category', { max: 40, required: true });
  if (!BLOG_CATEGORIES.includes(category)) throw httpError(400, 'Unknown category.');
  return {
    title: text(body, 'title', { max: 200, required: true }),
    excerpt: text(body, 'excerpt', { max: 600, required: true }),
    content: text(body, 'content', { max: 50000, required: true }),
    author: text(body, 'author', { max: 100, required: true }),
    readTime: text(body, 'readTime', { max: 40 }),
    category,
  };
}

app.get('/api/blogs', wrap(async (req, res) => {
  const blogs = await collection('blogs');
  res.json(await blogs.find({}, PUBLIC).sort({ id: -1 }).toArray());
}));

app.get('/api/blogs/:id', wrap(async (req, res) => {
  const post = await (await collection('blogs')).findOne({ id: parseId(req) }, PUBLIC);
  if (!post) throw httpError(404, 'Blog post not found');
  res.json(post);
}));

app.post('/api/blogs', requireAdmin, wrap(async (req, res) => {
  const fields = await readBlog(req.body || {});
  if (!req.body.image) throw httpError(400, 'Please choose a featured image.');
  const post = {
    id: newId(),
    ...fields,
    image: await storeImage(req.body.image, 'blog'),
    date: today(),
    uploadDate: today(),
    createdAt: new Date(),
  };
  await (await collection('blogs')).insertOne({ ...post });
  delete post.createdAt;
  res.status(201).json(post);
}));

app.put('/api/blogs/:id', requireAdmin, wrap(async (req, res) => {
  const id = parseId(req);
  const blogs = await collection('blogs');
  const existing = await blogs.findOne({ id });
  if (!existing) throw httpError(404, 'Blog post not found');

  const update = { ...(await readBlog(req.body || {})), updatedAt: new Date() };
  if (req.body.image && req.body.image !== existing.image) {
    update.image = await storeImage(req.body.image, 'blog');
  }
  await blogs.updateOne({ id }, { $set: update });
  if (update.image !== undefined) await removeImage(existing.image);
  res.json(await blogs.findOne({ id }, PUBLIC));
}));

app.delete('/api/blogs/:id', requireAdmin, wrap(async (req, res) => {
  const id = parseId(req);
  const blogs = await collection('blogs');
  const existing = await blogs.findOneAndDelete({ id });
  if (!existing) throw httpError(404, 'Blog post not found');
  await removeImage(existing.image);
  res.json({ message: 'Blog post deleted successfully' });
}));

// ---------- gallery ----------

function readGallery(body) {
  return {
    title: text(body, 'title', { max: 200, required: true }),
    description: text(body, 'description', { max: 1000 }),
  };
}

app.get('/api/gallery', wrap(async (req, res) => {
  const gallery = await collection('gallery');
  res.json(await gallery.find({}, PUBLIC).sort({ id: -1 }).toArray());
}));

app.post('/api/gallery', requireAdmin, wrap(async (req, res) => {
  const body = req.body || {};
  if (!body.image) throw httpError(400, 'Please choose an image.');
  const item = { id: newId(), ...readGallery(body), image: await storeImage(body.image, 'gallery'), uploadDate: today() };
  await (await collection('gallery')).insertOne({ ...item });
  res.status(201).json(item);
}));

app.put('/api/gallery/:id', requireAdmin, wrap(async (req, res) => {
  const id = parseId(req);
  const gallery = await collection('gallery');
  const existing = await gallery.findOne({ id });
  if (!existing) throw httpError(404, 'Gallery item not found');

  const update = readGallery(req.body || {});
  if (req.body.image && req.body.image !== existing.image) {
    update.image = await storeImage(req.body.image, 'gallery');
  }
  await gallery.updateOne({ id }, { $set: update });
  if (update.image !== undefined) await removeImage(existing.image);
  res.json(await gallery.findOne({ id }, PUBLIC));
}));

app.delete('/api/gallery/:id', requireAdmin, wrap(async (req, res) => {
  const existing = await (await collection('gallery')).findOneAndDelete({ id: parseId(req) });
  if (!existing) throw httpError(404, 'Gallery item not found');
  await removeImage(existing.image);
  res.json({ message: 'Gallery item deleted successfully' });
}));

// ---------- join submissions ----------

const STATUSES = ['pending', 'approved', 'rejected'];
const joinLimiter = rateLimit({ windowMs: 10 * 60 * 1000, max: 5, message: 'Too many submissions. Please try again later.' });

async function createSubmission(body) {
  const email = text(body, 'email', { max: 200, required: true });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw httpError(400, 'Please enter a valid email address.');
  const interests = Array.isArray(body.interests)
    ? body.interests.filter((i) => typeof i === 'string').map((i) => i.slice(0, 60)).slice(0, 20)
    : [];
  const submission = {
    id: newId(),
    name: text(body, 'name', { max: 150, required: true }),
    email,
    phone: text(body, 'phone', { max: 40 }),
    age: text(body, 'age', { max: 10 }),
    location: text(body, 'location', { max: 150 }),
    interests,
    message: text(body, 'message', { max: 3000 }),
    submissionDate: new Date().toISOString(),
    status: 'pending',
  };
  await (await collection('joinSubmissions')).insertOne({ ...submission });
  return submission;
}

app.post('/api/join-submissions', joinLimiter, wrap(async (req, res) => {
  await createSubmission(req.body || {});
  res.status(201).json({ message: 'Thank you! Your request was received.' });
}));

// Legacy route kept for old clients.
app.post('/api/join', joinLimiter, wrap(async (req, res) => {
  await createSubmission(req.body || {});
  res.status(201).json({ message: 'Join form received' });
}));

app.get('/api/join-submissions', requireAdmin, wrap(async (req, res) => {
  const subs = await collection('joinSubmissions');
  res.json(await subs.find({}, PUBLIC).sort({ id: -1 }).toArray());
}));

app.put('/api/join-submissions/:id/status', requireAdmin, wrap(async (req, res) => {
  const id = parseId(req);
  const status = req.body && req.body.status;
  if (!STATUSES.includes(status)) throw httpError(400, 'Invalid status.');
  const subs = await collection('joinSubmissions');
  const result = await subs.updateOne({ id }, { $set: { status } });
  if (!result.matchedCount) throw httpError(404, 'Join submission not found');
  res.json(await subs.findOne({ id }, PUBLIC));
}));

app.delete('/api/join-submissions/:id', requireAdmin, wrap(async (req, res) => {
  const result = await (await collection('joinSubmissions')).deleteOne({ id: parseId(req) });
  if (!result.deletedCount) throw httpError(404, 'Join submission not found');
  res.json({ message: 'Join submission deleted successfully' });
}));

// ---------- fallbacks ----------

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

// Error handler must be registered last.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Upload is too large. Please use a smaller image.' });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid request body.' });
  }
  const status = err.status && err.status < 600 ? err.status : 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ error: status === 500 ? 'Something went wrong on the server.' : err.message });
});

module.exports = app;
