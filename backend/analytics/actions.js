const { shopDay, uuid } = require('../shop');
const { createHash } = require('node:crypto');
const { validDay } = require('./provider');
const DAY = 86400000;
const pages = [
  '/',
  '/home',
  '/contact',
  '/about',
  '/services',
  ...['used-tires', 'tire-plugs', 'installation', 'balancing', 'seasonal-change'].map((s) => '/services/' + s),
];
const keys = ['id', 'page', 'action', 'device', 'source', 'placement'];
const sources = ['Google', 'Bing', 'Social', 'Other', 'Unknown', 'Paid', 'Email'];
const actions = ['view', 'call', 'directions', 'form'];
const placements = ['page', 'header', 'footer', 'sticky', 'form'];
const chicago = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Chicago',
  hour: '2-digit',
  hourCycle: 'h23',
  weekday: 'short',
});
const READY = new WeakMap();
function init(db) {
  if (!READY.has(db))
    READY.set(
      db,
      Promise.all([
        db.collection('public_actions').createIndex({ at: 1 }),
        db.collection('public_actions').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
        db.collection('action_limits').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
      ]).catch((e) => {
        READY.delete(db);
        throw e;
      }),
    );
  return READY.get(db);
}
function valid(b) {
  return (
    b &&
    Object.keys(b).length === keys.length &&
    keys.every((k) => typeof b[k] === 'string') &&
    uuid.test(b.id) &&
    pages.includes(b.page) &&
    actions.includes(b.action) &&
    ['Mobile', 'Desktop'].includes(b.device) &&
    sources.includes(b.source) &&
    placements.includes(b.placement) &&
    (b.action !== 'form' || (b.page === '/contact' && b.placement === 'form'))
  );
}
function counts(legacy) {
  return { ...(legacy && { view: 0 }), call: 0, directions: 0, form: 0 };
}
function add(group, key, action, n, legacy) {
  (group[key] ??= counts(legacy))[action] += n;
}
async function actionStart(db) {
  const saved = await db
    .collection('integration_health')
    .findOne({ _id: 'sync' }, { projection: { actionsSince: 1 } });
  if (saved?.actionsSince) return saved.actionsSince;
  const first = await db.collection('public_actions').findOne({}, { sort: { at: 1 }, projection: { at: 1 } });
  return first?.at || null;
}
function period(query, now) {
  const { start, end, days } = query;
  if (start === undefined && end === undefined) {
    // Retain the old rolling request for tabs opened before the release.
    const n = Number(days || 28);
    if (![7, 28, 90, 365].includes(n)) return null;
    return { start: new Date(+now - n * DAY), until: new Date(+now + 1), legacy: true };
  }
  if (days !== undefined || !validDay(start) || !validDay(end)) return null;
  const from = new Date(start),
    until = new Date(Date.parse(end) + DAY);
  if (until > now || until <= from || until - from > 366 * DAY || now - from > 400 * DAY) return null;
  return { start: from, until, legacy: false };
}
async function summary(db, { start, until, legacy }) {
  const match = { at: { $gte: start, $lt: until } };
  if (!legacy) match.action = { $in: ['call', 'directions', 'form'] };
  const fields = {};
  for (const k of ['action', 'page', 'device', 'source', 'placement', 'weekday', 'hour']) fields[k] = '$' + k;
  const data = await db
    .collection('public_actions')
    .aggregate([{ $match: match }, { $group: { _id: fields, n: { $sum: 1 } } }])
    .toArray();
  const result = {
    total: counts(legacy),
    page: {},
    source: {},
    device: {},
    placement: {},
    weekday: {},
    hour: {},
  };
  for (const { _id: event, n } of data) {
    result.total[event.action] += n;
    for (const field of Object.keys(result).slice(1)) add(result[field], event[field], event.action, n, legacy);
  }
  return { ...result, first: await actionStart(db), from: start, through: new Date(+until - 1) };
}
function registerActions(app, { auth, clock, config }) {
  app.post(
    '/api/analytics/action',
    auth.trusted,
    auth.available,
    auth.wrap(async (req, res) => {
      if (!req.is('application/json') || !valid(req.body)) return res.status(400).end();
      // Older open tabs can still send view events. Vercel owns the view count.
      if (req.body.action === 'view') return res.status(204).end();
      const db = req.connection,
        now = clock(),
        b = req.body;
      await init(db);
      // Separate anonymous five-minute counters from event data. Gateway clients can share an IP.
      const bucket = Math.floor(+now / 300000);
      const _id = createHash('sha256')
        .update(bucket + '|' + req.ip)
        .digest('hex');
      const limit = await db
        .collection('action_limits')
        .findOneAndUpdate(
          { _id },
          { $setOnInsert: { expiresAt: new Date(+now + 600000) }, $inc: { n: 1 } },
          { upsert: true, returnDocument: 'after', includeResultMetadata: false },
        );
      if (limit.n > 300) return res.status(429).end();
      const { weekday, hour } = Object.fromEntries(chicago.formatToParts(now).map((p) => [p.type, p.value]));
      const { id, ...fields } = b;
      try {
        await db.collection('public_actions').insertOne({
          _id: id,
          ...fields,
          at: now,
          day: shopDay(now),
          weekday,
          hour,
          expiresAt: new Date(+now + 400 * 864e5),
        });
      } catch (e) {
        if (e.code !== 11000) throw e;
      }
      res.status(204).end();
    }),
  );
  app.get(
    '/api/analytics/actions',
    auth.available,
    auth.authenticate,
    auth.wrap(async (req, res) => {
      const window = period(req.query, clock());
      if (!window) return res.status(400).end();
      res.json(await summary(req.connection, window));
    }),
  );
  app.get(
    '/api/analytics/health',
    auth.available,
    auth.authenticate,
    auth.wrap(async (req, res) => {
      const health = await req.connection.collection('integration_health').findOne({ _id: 'sync' });
      const data = await req.connection
        .collection('analytics_snapshots')
        .findOne(
          { _id: 'website-vercel' },
          { projection: { status: 1, lastSuccessfulAt: 1, segmentError: 1, lastError: 1 } },
        );
      res.json({
        ...data,
        tokenExpiresAt: config.websiteExpiry || null,
        reportExpiry: config.reportExpiry || null,
        sync: health ? { at: health.at, errors: health.errors } : null,
      });
    }),
  );
}
module.exports = { registerActions, pages, valid, summary, actionStart };
