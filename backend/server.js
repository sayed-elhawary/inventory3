
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const path = require('path');
const dotenv = require('dotenv');

dotenv.config();

mongoose.set('transactionAsyncLocalStorage', true);

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', Number(process.env.TRUST_PROXY || 1));

if (process.env.NODE_ENV === 'production' && (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32 || (process.env.JWT_SECRET.includes('CHANGE_THIS') || process.env.JWT_SECRET.includes('REPLACE_WITH')))) {
  console.error('FATAL: JWT_SECRET must be a unique random value of at least 32 characters in production.');
  process.exit(1);
}

// Basic security headers and bounded in-memory rate limiting (use an edge/WAF
// rate limiter as well when deploying multiple backend replicas).
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (process.env.NODE_ENV === 'production') res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  next();
});
const rateBuckets = new Map();
function rateLimit({ windowMs, max, message }) {
  return (req, res, next) => {
    const key = `${req.ip}:${req.baseUrl}${req.path}`;
    const now = Date.now();
    let bucket = rateBuckets.get(key);
    if (!bucket || now - bucket.start >= windowMs) bucket = { start: now, count: 0 };
    bucket.count += 1;
    rateBuckets.set(key, bucket);
    if (rateBuckets.size > 20000) rateBuckets.delete(rateBuckets.keys().next().value);
    res.setHeader('RateLimit-Limit', max);
    res.setHeader('RateLimit-Remaining', Math.max(0, max - bucket.count));
    if (bucket.count > max) return res.status(429).json({ message: message || 'طلبات كثيرة، حاول لاحقاً' });
    next();
  };
}
setInterval(() => { const now = Date.now(); for (const [key, value] of rateBuckets) if (now - value.start > 30 * 60 * 1000) rateBuckets.delete(key); }, 5 * 60 * 1000).unref();


const TIME_ZONE = 'Africa/Cairo';
const TIME_API =
  'https://timeapi.io/api/Time/current/zone?timeZone=Africa/Cairo';

let lastTimeSync = null;
let syncInProgress = false;

const allowedOrigins = (process.env.CORS_ORIGIN || '').split(',').map(v => v.trim()).filter(Boolean);
app.use(cors({
  origin(origin, callback) {
    // Same-origin requests do not need CORS headers. Cross-origin browser
    // clients must be explicitly listed in CORS_ORIGIN in production.
    if (!origin) return callback(null, false);
    if (process.env.NODE_ENV !== 'production' && allowedOrigins.length === 0) return callback(null, true);
    return callback(null, allowedOrigins.includes(origin));
  },
  credentials: true,
}));
app.use('/api', (req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });
app.use('/api', rateLimit({ windowMs: 15 * 60 * 1000, max: 600 }));
app.use('/api/auth/login', rateLimit({ windowMs: 15 * 60 * 1000, max: 10, message: 'محاولات تسجيل دخول كثيرة، انتظر 15 دقيقة' }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

app.use((req, res, next) => {
  const originalJson = res.json.bind(res);
  res.json = (payload) => {
    if (['POST','PUT','PATCH','DELETE'].includes(req.method) && res.statusCode < 400 && req.user && req.user.role !== 'superadmin') {
      try {
        const AuditLog = require('./models/AuditLog');
        const raw = { ...(req.body || {}) };
        for (const key of Object.keys(raw)) if (/password|token|secret/i.test(key)) raw[key] = '[REDACTED]';
        const company = req.user.company?._id || req.user.company;
        if (company) AuditLog.create({ company, user:req.user._id, userName:req.user.name || req.user.username, action:`${req.method} ${req.baseUrl}${req.path}`, method:req.method, path:req.originalUrl, description:`عملية ${req.method} على ${req.baseUrl}${req.path}`, details:raw, ip:req.ip }).catch(err => console.error('Audit log error:',err.message));
      } catch (err) { console.error('Audit log error:',err.message); }
    }
    return originalJson(payload);
  };
  next();
});


// ===============================
// Internet Time Synchronization
// ===============================

async function syncInternetTime() {
  if (syncInProgress) return;

  syncInProgress = true;

  const startedAt = Date.now();

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);

    try {
      const response = await fetch(TIME_API, {
        method: 'GET',
        cache: 'no-store',
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`Time API returned HTTP ${response.status}`);
      }

      const data = await response.json();

      const requiredFields = [
        'year',
        'month',
        'day',
        'hour',
        'minute',
        'seconds',
      ];

      for (const field of requiredFields) {
        if (!Number.isFinite(Number(data[field]))) {
          throw new Error(`Invalid time field: ${field}`);
        }
      }

      // بيانات المصدر تمثل الوقت المحلي في القاهرة.
      // نحولها إلى UTC epoch باستخدام المنطقة الزمنية الرسمية.
      const wallClock = Date.UTC(
        Number(data.year),
        Number(data.month) - 1,
        Number(data.day),
        Number(data.hour),
        Number(data.minute),
        Number(data.seconds),
        Number(data.milliSeconds || 0)
      );

      const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: TIME_ZONE,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
      }).formatToParts(new Date(wallClock));

      const values = {};

      for (const part of parts) {
        if (part.type !== 'literal') {
          values[part.type] = Number(part.value);
        }
      }

      const formattedAsUtc = Date.UTC(
        values.year,
        values.month - 1,
        values.day,
        values.hour,
        values.minute,
        values.second
      );

      const offset = formattedAsUtc - wallClock;

      const utcTimestamp = wallClock - offset;

      // نستخدم منتصف مدة الطلب لتقليل تأثير زمن الاتصال.
      const finishedAt = Date.now();
      const midpoint = startedAt + (finishedAt - startedAt) / 2;

      lastTimeSync = {
        timestamp: utcTimestamp,
        syncedAt: midpoint,
        source: 'timeapi.io',
        timeZone: TIME_ZONE,
      };

      console.log(
        'Internet time synchronized:',
        new Date(utcTimestamp).toISOString(),
        TIME_ZONE
      );
    } finally {
      clearTimeout(timeout);
    }
  } catch (error) {
    console.error('Internet time synchronization failed:', error.message);
  } finally {
    syncInProgress = false;
  }
}

// طلب الوقت من مصدر الإنترنت عند تشغيل السيرفر
syncInternetTime();

// إعادة المزامنة كل 5 دقائق
setInterval(syncInternetTime, 5 * 60 * 1000);

// ===============================
// Central Cairo Time API
// ===============================

app.get('/api/time', (req, res) => {
  if (!lastTimeSync) {
    return res.status(503).json({
      success: false,
      synchronized: false,
      message: 'Internet time is not synchronized yet',
      timeZone: TIME_ZONE,
    });
  }

  const elapsed = Date.now() - lastTimeSync.syncedAt;
  const currentTimestamp = lastTimeSync.timestamp + elapsed;
  const currentDate = new Date(currentTimestamp);

  res.set('Cache-Control', 'no-store, no-cache, must-revalidate');

  res.json({
    success: true,
    synchronized: true,
    source: lastTimeSync.source,
    timeZone: TIME_ZONE,
    timestamp: currentTimestamp,
    iso: currentDate.toISOString(),
    date: currentDate.toLocaleDateString('ar-EG', {
      timeZone: TIME_ZONE,
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }),
    time: currentDate.toLocaleTimeString('ar-EG', {
      timeZone: TIME_ZONE,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    }),
    lastSync: new Date(lastTimeSync.timestamp).toISOString(),
  });
});

// ===============================
// Application Routes
// ===============================

app.use('/api/auth', require('./routes/auth'));
app.use('/api/products', require('./routes/products'));
app.use('/api/clients', require('./routes/clients'));
app.use('/api/suppliers', require('./routes/suppliers'));
app.use('/api/invoices', require('./routes/invoices'));
app.use('/api/users', require('./routes/users'));
app.use('/api/stock', require('./routes/stock'));
app.use('/api/pos', require('./routes/pos'));
app.use('/api/settings', require('./routes/settings'));
app.use('/api/companies', require('./routes/companies'));
app.use('/api/warehouses', require('./routes/warehouses'));
app.use('/api/logs', require('./routes/logs'));

app.get('/api/health', (req, res) => {
  const ready = mongoose.connection.readyState === 1;
  res.status(ready ? 200 : 503).json({
    status: ready ? 'ok' : 'not_ready',
    message: 'Warehouse API health',
    database: ready ? 'connected' : 'disconnected',
  });
});

app.use((req, res) => res.status(404).json({ message: 'المسار غير موجود' }));

app.use((err, req, res, next) => {
  console.error(err.stack || err.message);

  if (err.name === 'MulterError' || /صورة فقط|يُسمح فقط بصور/.test(err.message || '')) {
    return res.status(400).json({
      message: 'File upload error: ' + err.message,
    });
  }

  if (err.message === 'CORS origin is not allowed') return res.status(403).json({ message: 'المصدر غير مسموح' });
  res.status(500).json({ message: process.env.NODE_ENV === 'production' ? 'حدث خطأ داخلي بالخادم' : (err.message || 'Server error') });
});

const PORT = process.env.PORT || 5000;

mongoose
  .connect(process.env.MONGO_URI)
  .then(() => {
    console.log('MongoDB connected successfully');

    app.listen(PORT, () => {
      console.log('Server running on port ' + PORT);
      console.log('Application time zone: ' + TIME_ZONE);
    });
  })
  .catch((err) => {
    console.error('MongoDB connection error:', err.message);
    process.exit(1);
  });

