import 'dotenv/config';
import express from 'express';
import session from 'express-session';
import passport from 'passport';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import QRCode from 'qrcode';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  upsertUser,
  updateUserWallet,
  getUserById,
  createOrder,
  getUserOrders,
  getAllOrders,
  updateOrderStatus,
  getStats,
  getAllSettings,
  setSetting
} from './db.js';
import { getLiveSweatPriceUsd, calculateExchange } from './rates.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3000;
const RECEIVER_WALLET =
  process.env.RECEIVER_WALLET ||
  'a46f200b5b24f415ed5cae1224e1f8a42fd86b95934250fea76923d778e7b153';

const hasGoogleOAuth = Boolean(
  process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(
  session({
    secret: process.env.SESSION_SECRET || 'sweat-flexy-dz-dev-secret',
    resave: false,
    saveUninitialized: false,
    cookie: {
      maxAge: 7 * 24 * 60 * 60 * 1000,
      sameSite: 'lax'
    }
  })
);

app.use(passport.initialize());
app.use(passport.session());

passport.serializeUser((user, done) => done(null, user.id));
passport.deserializeUser((id, done) => {
  try {
    const user = getUserById(id);
    done(null, user || false);
  } catch (err) {
    done(err);
  }
});

if (hasGoogleOAuth) {
  passport.use(
    new GoogleStrategy(
      {
        clientID: process.env.GOOGLE_CLIENT_ID,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        callbackURL:
          process.env.GOOGLE_CALLBACK_URL || 'http://localhost:3000/auth/google/callback'
      },
      (accessToken, refreshToken, profile, done) => {
        try {
          const email = profile.emails?.[0]?.value;
          const avatar = profile.photos?.[0]?.value || '';
          const user = upsertUser({
            email,
            name: profile.displayName,
            avatar,
            googleId: profile.id
          });
          done(null, user);
        } catch (err) {
          done(err);
        }
      }
    )
  );
}

app.use(express.static(path.join(__dirname, '..', 'public')));

const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'lotfiesmk@gmail.com').trim().toLowerCase();

function getSessionUser(req) {
  return req.user || (req.session.userId ? getUserById(req.session.userId) : null);
}

function isAdminUser(user) {
  return Boolean(user && user.email && user.email.trim().toLowerCase() === ADMIN_EMAIL);
}

// Auth middleware
function requireAuth(req, res, next) {
  const user = getSessionUser(req);
  if (!user) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  req.currentUser = user;
  next();
}

function requireAdmin(req, res, next) {
  const user = getSessionUser(req);
  if (!isAdminUser(user)) {
    return res.status(403).json({
      error: `Admin access restricted to ${ADMIN_EMAIL}`
    });
  }
  req.currentUser = user;
  next();
}

// --- AUTH ROUTES ---
app.get('/auth/status', (req, res) => {
  const user = getSessionUser(req);
  res.json({
    authenticated: Boolean(user),
    user: user
      ? {
          id: user.id,
          email: user.email,
          name: user.name,
          avatar: user.avatar,
          walletAddress: user.wallet_address || ''
        }
      : null,
    googleOAuthEnabled: hasGoogleOAuth,
    isAdmin: isAdminUser(user)
  });
});

if (hasGoogleOAuth) {
  app.get('/auth/google', passport.authenticate('google', { scope: ['profile', 'email'] }));
  app.get(
    '/auth/google/callback',
    passport.authenticate('google', { failureRedirect: '/?auth=failed' }),
    (req, res) => {
      req.session.userId = req.user.id;
      req.session.isAdmin = isAdminUser(req.user);
      if (isAdminUser(req.user) && req.query.state === 'admin') {
        return res.redirect('/admin.html');
      }
      res.redirect('/');
    }
  );
}

// Demo Gmail Login (for instant testing without Google Cloud keys)
app.post('/auth/demo-login', (req, res) => {
  const { email, name } = req.body;
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return res.status(400).json({ error: 'Valid Gmail address is required' });
  }
  const user = upsertUser({
    email: cleanEmail,
    name: String(name || '').trim() || cleanEmail.split('@')[0]
  });
  req.session.userId = user.id;
  req.session.isAdmin = isAdminUser(user);
  res.json({
    authenticated: true,
    isAdmin: isAdminUser(user),
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      avatar: user.avatar,
      walletAddress: user.wallet_address || ''
    }
  });
});

app.post('/auth/logout', (req, res) => {
  req.session.destroy(() => {
    res.json({ ok: true });
  });
});

// --- PUBLIC & EXCHANGE ROUTES ---
app.get('/api/rates', async (req, res) => {
  try {
    const force = req.query.refresh === '1';
    const sweat = await getLiveSweatPriceUsd(force);
    const settings = getAllSettings();
    const qrDataUrl = await QRCode.toDataURL(RECEIVER_WALLET, {
      width: 220,
      margin: 1,
      color: { dark: '#0f172a', light: '#ffffff' }
    });

    res.json({
      receiverWallet: RECEIVER_WALLET,
      receiverWalletQr: qrDataUrl,
      sweatPriceUsd: sweat.priceUsd,
      priceSource: sweat.source,
      priceUpdatedAt: sweat.updatedAt,
      usdToDzdRate: parseFloat(settings.usd_to_dzd) || 135,
      platformFeeUsd: parseFloat(settings.platform_fee_usd) || 0.20,
      flexyFeeDzd: parseFloat(settings.flexy_fee_dzd) || 10,
      minAmountDzd: parseFloat(settings.min_amount_dzd) || 100
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch rates' });
  }
});

app.post('/api/calculate', async (req, res) => {
  try {
    const { amountDzd } = req.body;
    const calc = await calculateExchange(amountDzd);
    if (!calc.valid) {
      return res.status(400).json(calc);
    }
    res.json(calc);
  } catch (err) {
    res.status(500).json({ error: 'Calculation error' });
  }
});

app.post('/api/orders', requireAuth, async (req, res) => {
  try {
    const { senderWallet, operator, phoneNumber, amountDzd } = req.body;
    const cleanWallet = String(senderWallet || '').trim();
    const cleanOp = String(operator || '').trim().toLowerCase();
    const cleanPhone = String(phoneNumber || '').replace(/\s+/g, '');

    if (!cleanWallet || cleanWallet.length < 6) {
      return res.status(400).json({ error: 'Valid Sweat Wallet link/address is required' });
    }
    if (!['mobilis', 'djezzy', 'ooredoo'].includes(cleanOp)) {
      return res.status(400).json({ error: 'Invalid mobile operator' });
    }
    if (!/^0(5|6|7)\d{8}$/.test(cleanPhone)) {
      return res.status(400).json({ error: 'Invalid Algerian phone number (e.g. 05/06/07XXXXXXXX)' });
    }

    const calc = await calculateExchange(amountDzd);
    if (!calc.valid) {
      return res.status(400).json({ error: calc.error });
    }

    // Save user's wallet for convenience
    updateUserWallet(req.currentUser.id, cleanWallet);

    const order = createOrder({
      userId: req.currentUser.id,
      userEmail: req.currentUser.email,
      userName: req.currentUser.name,
      senderWallet: cleanWallet,
      receiverWallet: RECEIVER_WALLET,
      operator: cleanOp,
      phoneNumber: cleanPhone,
      amountDzd: calc.amountDzd,
      flexyFeeDzd: calc.flexyFeeDzd,
      platformFeeUsd: calc.platformFeeUsd,
      usdToDzdRate: calc.usdToDzdRate,
      sweatPriceUsd: calc.sweatPriceUsd,
      totalUsd: calc.totalUsd,
      sweatAmount: calc.sweatAmount
    });

    res.status(201).json({ order });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to create order' });
  }
});

app.get('/api/orders/my', requireAuth, (req, res) => {
  const orders = getUserOrders(req.currentUser.id);
  res.json({ orders });
});

// --- ADMIN ROUTES ---
app.post('/api/admin/login', (req, res) => {
  const { email, name } = req.body;
  const cleanEmail = String(email || '').trim().toLowerCase();

  if (cleanEmail !== ADMIN_EMAIL) {
    return res.status(403).json({
      error: `Access restricted to admin Gmail (${ADMIN_EMAIL})`
    });
  }

  const user = upsertUser({
    email: cleanEmail,
    name: String(name || '').trim() || 'Admin'
  });
  req.session.userId = user.id;
  req.session.isAdmin = true;
  return res.json({ ok: true, user });
});

app.post('/api/admin/logout', (req, res) => {
  req.session.destroy(() => {
    res.json({ ok: true });
  });
});

app.get('/api/admin/orders', requireAdmin, (req, res) => {
  const { status = '', search = '' } = req.query;
  const orders = getAllOrders({ status, search });
  res.json({ orders });
});

app.patch('/api/admin/orders/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const { status, adminNote = '' } = req.body;
  if (!['pending', 'completed', 'rejected'].includes(status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }
  const updated = updateOrderStatus(id, status, String(adminNote));
  if (!updated) {
    return res.status(404).json({ error: 'Order not found' });
  }
  res.json({ order: updated });
});

app.get('/api/admin/stats', requireAdmin, (req, res) => {
  const stats = getStats();
  const settings = getAllSettings();
  res.json({ stats, settings });
});

app.post('/api/admin/settings', requireAdmin, (req, res) => {
  const { usd_to_dzd, sweat_price_override, platform_fee_usd, flexy_fee_dzd, min_amount_dzd } =
    req.body;

  if (usd_to_dzd !== undefined && Number(usd_to_dzd) > 0) {
    setSetting('usd_to_dzd', Number(usd_to_dzd));
  }
  if (sweat_price_override !== undefined) {
    setSetting('sweat_price_override', String(sweat_price_override).trim());
  }
  if (platform_fee_usd !== undefined && Number(platform_fee_usd) >= 0) {
    setSetting('platform_fee_usd', Number(platform_fee_usd));
  }
  if (flexy_fee_dzd !== undefined && Number(flexy_fee_dzd) >= 0) {
    setSetting('flexy_fee_dzd', Number(flexy_fee_dzd));
  }
  if (min_amount_dzd !== undefined && Number(min_amount_dzd) >= 10) {
    setSetting('min_amount_dzd', Number(min_amount_dzd));
  }

  res.json({ ok: true, settings: getAllSettings() });
});

app.listen(PORT, () => {
  console.log(`SweatFlexy DZ server running at http://localhost:${PORT}`);
});
