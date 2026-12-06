// Admin authentication: credentials live in environment variables,
// and a signed, expiring token proves the admin is logged in.
const crypto = require('crypto');

const TOKEN_TTL_SECONDS = 60 * 60 * 12; // 12 hours

function b64url(input) {
  return Buffer.from(input).toString('base64url');
}

function getSecret() {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) {
    const err = new Error('Admin login is not configured (AUTH_SECRET must be at least 32 characters).');
    err.status = 503;
    throw err;
  }
  return secret;
}

function sign(payload) {
  const body = b64url(JSON.stringify(payload));
  const sig = crypto.createHmac('sha256', getSecret()).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verify(token) {
  if (typeof token !== 'string' || !token.includes('.')) return null;
  const [body, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', getSecret()).update(body).digest('base64url');
  const a = Buffer.from(sig || '');
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

// Constant-time string comparison (hashing first makes lengths equal).
function safeEqual(a, b) {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function checkCredentials(username, password) {
  const u = process.env.ADMIN_USERNAME;
  const p = process.env.ADMIN_PASSWORD;
  if (!u || !p) {
    const err = new Error('Admin login is not configured (ADMIN_USERNAME / ADMIN_PASSWORD missing).');
    err.status = 503;
    throw err;
  }
  // Evaluate both so timing doesn't reveal which one was wrong.
  const okUser = safeEqual(username || '', u);
  const okPass = safeEqual(password || '', p);
  return okUser && okPass;
}

function issueToken(username) {
  const now = Math.floor(Date.now() / 1000);
  return sign({ sub: username, iat: now, exp: now + TOKEN_TTL_SECONDS });
}

// Express middleware: only lets logged-in admins through.
function requireAdmin(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    const payload = verify(token);
    if (!payload) return res.status(401).json({ error: 'Please log in again.' });
    req.admin = payload;
    next();
  } catch (err) {
    next(err);
  }
}

module.exports = { checkCredentials, issueToken, verify, requireAdmin };
