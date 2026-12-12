import { Hono } from 'hono';

const app = new Hono();
const categories = ['workout', 'spiritual', 'learning'];
const SESSION_DAYS = 7;

function validDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value || '');
}
function jsonError(c, message, status = 400) {
  return c.json({ error: message }, status);
}
function bytesToHex(bytes) {
  return [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('');
}
function hexToBytes(hex) {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}
async function sha256(value) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return bytesToHex(digest);
}
function randomToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return bytesToHex(bytes);
}
async function hashPassword(password, saltHex) {
  const salt = saltHex ? hexToBytes(saltHex) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' }, key, 256
  );
  return { salt: bytesToHex(salt), hash: bytesToHex(bits) };
}
async function verifyPassword(password, saltHex, expectedHash) {
  const result = await hashPassword(password, saltHex);
  return result.hash === expectedHash;
}
function cookieOptions(c, maxAge) {
  const secure = new URL(c.req.url).protocol === 'https:' ? '; Secure' : '';
  return `levelup_session=${maxAge > 0 ? '' : ''}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}
function setSessionCookie(c, token) {
  const secure = new URL(c.req.url).protocol === 'https:' ? '; Secure' : '';
  c.header('Set-Cookie', `levelup_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${secure}`);
}
function clearSessionCookie(c) {
  const secure = new URL(c.req.url).protocol === 'https:' ? '; Secure' : '';
  c.header('Set-Cookie', `levelup_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`);
}
function getCookie(c, name) {
  const cookie = c.req.header('Cookie') || '';
  const part = cookie.split(';').map(x => x.trim()).find(x => x.startsWith(`${name}=`));
  return part ? decodeURIComponent(part.slice(name.length + 1)) : null;
}
async function currentUser(c) {
  const token = getCookie(c, 'levelup_session');
  if (!token) return null;
  const tokenHash = await sha256(token);
  const now = Math.floor(Date.now() / 1000);
  const row = await c.env.DB.prepare(
    `SELECT users.id, users.username FROM sessions
     JOIN users ON users.id = sessions.user_id
     WHERE sessions.token_hash = ? AND sessions.expires_at > ?`
  ).bind(tokenHash, now).first();
  return row || null;
}
async function requireUser(c, next) {
  const user = await currentUser(c);
  if (!user) return jsonError(c, 'Silakan login terlebih dahulu.', 401);
  c.set('user', user);
  await next();
}

app.post('/api/auth/register', async (c) => {
  let body;
  try { body = await c.req.json(); } catch { return jsonError(c, 'Data formulir tidak valid.'); }
  const username = String(body.username || '').trim().toLowerCase();
  const password = String(body.password || '');
  const confirmPassword = String(body.confirmPassword || '');

  if (!/^[a-z0-9_]{3,20}$/.test(username)) {
    return jsonError(c, 'Username harus 3–20 karakter: huruf kecil, angka, atau garis bawah.');
  }
  if (password.length < 8 || password.length > 128) {
    return jsonError(c, 'Password harus terdiri dari minimal 8 karakter.');
  }
  if (password !== confirmPassword) return jsonError(c, 'Konfirmasi password tidak sama.');

  try {
    const { salt, hash } = await hashPassword(password);
    const inserted = await c.env.DB.prepare(
      'INSERT INTO users (username, password_hash) VALUES (?, ?) RETURNING id, username'
    ).bind(username, `${salt}:${hash}`).first();

    const token = randomToken();
    const tokenHash = await sha256(token);
    const expiresAt = Math.floor(Date.now() / 1000) + SESSION_DAYS * 86400;
    await c.env.DB.prepare(
      'INSERT INTO sessions (user_id, token_hash, expires_at) VALUES (?, ?, ?)'
    ).bind(inserted.id, tokenHash, expiresAt).run();

    setSessionCookie(c, token);
    return c.json({ user: inserted }, 201);

  } catch (error) {
  console.error('REGISTER ERROR:', error?.stack || error);
  if (String(error).toLowerCase().includes('unique')) {
      return jsonError(c, 'Username sudah digunakan. Silakan pilih username lain.', 409);
    }
    return jsonError(c, 'Pendaftaran gagal. Periksa konfigurasi database.', 500);
  }
});

app.post('/api/auth/login', async (c) => {
  let tahap = 'Membaca formulir';

  try {
    const body = await c.req.json();
    const username = String(body.username || '').trim().toLowerCase();
    const password = String(body.password || '');

    if (!username || !password) {
      return jsonError(c, 'Username dan password wajib diisi.');
    }

    tahap = 'Mencari akun di database';
    const user = await c.env.DB.prepare(
      'SELECT id, username, password_hash FROM users WHERE username = ?'
    ).bind(username).first();

    if (!user) {
      return jsonError(c, 'Username atau password salah.', 401);
    }

    tahap = 'Memverifikasi password';
    const [salt, expectedHash] = user.password_hash.split(':');
    const valid = await verifyPassword(password, salt, expectedHash);

    if (!valid) {
      return jsonError(c, 'Username atau password salah.', 401);
    }

    tahap = 'Membuat token sesi';
    const token = randomToken();
    const tokenHash = await sha256(token);
    const expiresAt = Math.floor(Date.now() / 1000) + SESSION_DAYS * 86400;

    tahap = 'Menyimpan sesi';
    await c.env.DB.prepare(
      'INSERT INTO sessions (user_id, token_hash, expires_at) VALUES (?, ?, ?)'
    ).bind(user.id, tokenHash, expiresAt).run();

    tahap = 'Membuat cookie';
    setSessionCookie(c, token);

    return c.json({
      user: { id: user.id, username: user.username }
    });

  } catch (error) {
    console.error('LOGIN ERROR:', tahap, error?.stack || error);
    return jsonError(c, 'Login gagal. Periksa terminal server.', 500);
  }
});

app.post('/api/activities', requireUser, async (c) => {
  const user = c.get('user');
  let body;
  try { body = await c.req.json(); } catch { return jsonError(c, 'Data JSON tidak valid.'); }

  const title = String(body.title || '').trim();
  const category = String(body.category || '');
  const xp = Number(body.xp);
  const date = String(body.date || '');
  const source = body.source === 'checklist' ? 'checklist' : 'manual';
  const taskKey = body.taskKey ? String(body.taskKey) : null;

  if (!title || title.length > 80) return jsonError(c, 'Nama aktivitas wajib diisi (maksimal 80 karakter).');
  if (!categories.includes(category)) return jsonError(c, 'Kategori tidak valid.');
  if (!Number.isInteger(xp) || xp < 1 || xp > 500) return jsonError(c, 'XP harus berupa angka 1–500.');
  if (!validDate(date)) return jsonError(c, 'Tanggal tidak valid.');
  if (source === 'checklist' && !taskKey) return jsonError(c, 'Kunci checklist tidak ditemukan.');

  try {
    const result = await c.env.DB.prepare(
      `INSERT INTO activities (user_id, title, category, xp, activity_date, source, task_key)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       RETURNING id, title, category, xp, activity_date AS date, source, task_key AS taskKey`
    ).bind(user.id, title, category, xp, date, source, taskKey).first();
    return c.json({ activity: result }, 201);
  } catch (error) {
    if (String(error).toLowerCase().includes('unique')) {
      return jsonError(c, 'Aktivitas checklist ini sudah dicatat hari ini.', 409);
    }
    return jsonError(c, 'Gagal menyimpan aktivitas. Periksa konfigurasi database.', 500);
  }
});

app.delete('/api/activities/:id', requireUser, async (c) => {
  const user = c.get('user');
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id) || id < 1) return jsonError(c, 'ID tidak valid.');
  const result = await c.env.DB.prepare(
    'DELETE FROM activities WHERE id = ? AND user_id = ?'
  ).bind(id, user.id).run();
  if (!result.meta?.changes) return jsonError(c, 'Aktivitas tidak ditemukan.', 404);
  return c.json({ success: true });
});

app.get('*', async (c) => c.env.ASSETS.fetch(c.req.raw));
export default app;
