import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dbPath = path.join(__dirname, '..', 'data.sqlite');

const db = new DatabaseSync(dbPath);

db.exec(`
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    name TEXT,
    avatar TEXT,
    google_id TEXT,
    wallet_address TEXT,
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_code TEXT UNIQUE NOT NULL,
    user_id INTEGER NOT NULL,
    user_email TEXT NOT NULL,
    user_name TEXT,
    sender_wallet TEXT NOT NULL,
    receiver_wallet TEXT NOT NULL,
    operator TEXT NOT NULL,
    phone_number TEXT NOT NULL,
    amount_dzd REAL NOT NULL,
    flexy_fee_dzd REAL NOT NULL,
    platform_fee_usd REAL NOT NULL,
    usd_to_dzd_rate REAL NOT NULL,
    sweat_price_usd REAL NOT NULL,
    total_usd REAL NOT NULL,
    sweat_amount REAL NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    admin_note TEXT DEFAULT '',
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`);

const defaultSettings = {
  usd_to_dzd: '135',
  sweat_price_override: '',
  platform_fee_usd: '0.20',
  flexy_fee_dzd: '10',
  min_amount_dzd: '100'
};

const insertSetting = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
for (const [key, value] of Object.entries(defaultSettings)) {
  insertSetting.run(key, value);
}

// Seed sample demo orders if empty so admin panel is immediately demonstrable
const orderCount = db.prepare('SELECT COUNT(*) AS count FROM orders').get().count;
if (orderCount === 0) {
  const insertUser = db.prepare(`
    INSERT OR IGNORE INTO users (email, name, avatar, wallet_address)
    VALUES (?, ?, ?, ?)
  `);
  insertUser.run(
    'ahmed.dz@gmail.com',
    'أحمد بن علي',
    '',
    'sweat-wallet://7f9c2a1b8e4d5f60123456789abcdef0'
  );
  insertUser.run(
    'sara.tech@gmail.com',
    'Sara Mansouri',
    '',
    'sweat-wallet://3a1b9c8d7e6f5a4b3c2d1e0f9a8b7c6d'
  );

  const user1 = db.prepare('SELECT id FROM users WHERE email = ?').get('ahmed.dz@gmail.com');
  const user2 = db.prepare('SELECT id FROM users WHERE email = ?').get('sara.tech@gmail.com');

  const insertOrder = db.prepare(`
    INSERT INTO orders (
      order_code, user_id, user_email, user_name, sender_wallet, receiver_wallet,
      operator, phone_number, amount_dzd, flexy_fee_dzd, platform_fee_usd,
      usd_to_dzd_rate, sweat_price_usd, total_usd, sweat_amount, status, admin_note
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertOrder.run(
    'SWF-1001',
    user1.id,
    'ahmed.dz@gmail.com',
    'أحمد بن علي',
    'sweat-wallet://7f9c2a1b8e4d5f60123456789abcdef0',
    process.env.RECEIVER_WALLET || 'a46f200b5b24f415ed5cae1224e1f8a42fd86b95934250fea76923d778e7b153',
    'mobilis',
    '0661234567',
    500,
    10,
    0.20,
    135,
    0.0065,
    3.9778,
    611.97,
    'completed',
    'تم إرسال الفليكسي بنجاح'
  );

  insertOrder.run(
    'SWF-1002',
    user2.id,
    'sara.tech@gmail.com',
    'Sara Mansouri',
    'sweat-wallet://3a1b9c8d7e6f5a4b3c2d1e0f9a8b7c6d',
    process.env.RECEIVER_WALLET || 'a46f200b5b24f415ed5cae1224e1f8a42fd86b95934250fea76923d778e7b153',
    'djezzy',
    '0770987654',
    200,
    10,
    0.20,
    135,
    0.0065,
    1.7556,
    270.09,
    'pending',
    ''
  );
}

export function getSetting(key) {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return row ? row.value : defaultSettings[key] ?? null;
}

export function setSetting(key, value) {
  db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
    .run(key, String(value));
}

export function getAllSettings() {
  const rows = db.prepare('SELECT key, value FROM settings').all();
  const result = { ...defaultSettings };
  for (const r of rows) {
    result[r.key] = r.value;
  }
  return result;
}

export function upsertUser({ email, name, avatar = '', googleId = '' }) {
  const existing = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (existing) {
    db.prepare(`
      UPDATE users SET
        name = COALESCE(NULLIF(?, ''), name),
        avatar = COALESCE(NULLIF(?, ''), avatar),
        google_id = COALESCE(NULLIF(?, ''), google_id)
      WHERE id = ?
    `).run(name || '', avatar || '', googleId || '', existing.id);
    return db.prepare('SELECT * FROM users WHERE id = ?').get(existing.id);
  }
  const info = db.prepare(`
    INSERT INTO users (email, name, avatar, google_id) VALUES (?, ?, ?, ?)
  `).run(email, name || email.split('@')[0], avatar, googleId);
  return db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
}

export function updateUserWallet(userId, walletAddress) {
  db.prepare('UPDATE users SET wallet_address = ? WHERE id = ?').run(walletAddress, userId);
}

export function getUserById(id) {
  return db.prepare('SELECT * FROM users WHERE id = ?').get(id);
}

export function createOrder(order) {
  const lastRow = db.prepare('SELECT MAX(id) AS maxId FROM orders').get();
  const nextNum = 1001 + (lastRow?.maxId || 0);
  const orderCode = `SWF-${nextNum}`;

  const info = db.prepare(`
    INSERT INTO orders (
      order_code, user_id, user_email, user_name, sender_wallet, receiver_wallet,
      operator, phone_number, amount_dzd, flexy_fee_dzd, platform_fee_usd,
      usd_to_dzd_rate, sweat_price_usd, total_usd, sweat_amount, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')
  `).run(
    orderCode,
    order.userId,
    order.userEmail,
    order.userName,
    order.senderWallet,
    order.receiverWallet,
    order.operator,
    order.phoneNumber,
    order.amountDzd,
    order.flexyFeeDzd,
    order.platformFeeUsd,
    order.usdToDzdRate,
    order.sweatPriceUsd,
    order.totalUsd,
    order.sweatAmount
  );

  return db.prepare('SELECT * FROM orders WHERE id = ?').get(info.lastInsertRowid);
}

export function getUserOrders(userId) {
  return db.prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY id DESC').all(userId);
}

export function getAllOrders({ status = '', search = '' } = {}) {
  let query = 'SELECT * FROM orders WHERE 1=1';
  const params = [];

  if (status && ['pending', 'completed', 'rejected'].includes(status)) {
    query += ' AND status = ?';
    params.push(status);
  }
  if (search) {
    query += ' AND (order_code LIKE ? OR user_email LIKE ? OR phone_number LIKE ? OR sender_wallet LIKE ?)';
    const like = `%${search}%`;
    params.push(like, like, like, like);
  }
  query += ' ORDER BY id DESC';
  return db.prepare(query).all(...params);
}

export function updateOrderStatus(id, status, adminNote = '') {
  db.prepare(`
    UPDATE orders
    SET status = ?, admin_note = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(status, adminNote, id);
  return db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
}

export function getStats() {
  const row = db.prepare(`
    SELECT
      COUNT(*) AS totalOrders,
      SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pendingOrders,
      SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completedOrders,
      SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) AS rejectedOrders,
      COALESCE(SUM(CASE WHEN status != 'rejected' THEN amount_dzd ELSE 0 END), 0) AS totalDzd,
      COALESCE(SUM(CASE WHEN status != 'rejected' THEN sweat_amount ELSE 0 END), 0) AS totalSweat,
      COUNT(DISTINCT user_email) AS uniqueUsers
    FROM orders
  `).get();
  return row;
}

export default db;
