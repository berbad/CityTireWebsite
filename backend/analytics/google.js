const { SecretsManagerClient, GetSecretValueCommand } = require('@aws-sdk/client-secrets-manager');
const { shopDay } = require('../shop');
const { validDay } = require('./provider');
const metrics = [
  'BUSINESS_IMPRESSIONS_DESKTOP_MAPS',
  'BUSINESS_IMPRESSIONS_MOBILE_MAPS',
  'BUSINESS_IMPRESSIONS_DESKTOP_SEARCH',
  'BUSINESS_IMPRESSIONS_MOBILE_SEARCH',
  'CALL_CLICKS',
  'BUSINESS_DIRECTION_REQUESTS',
  'WEBSITE_CLICKS',
];
const DAY = 86400000;
function parseMetrics(raw) {
  const rows = new Map(),
    seen = new Set();
  for (const group of raw.multiDailyMetricTimeSeries || [])
    for (const item of group.dailyMetricTimeSeries || []) {
      const key = item.dailyMetric;
      if (!metrics.includes(key) || seen.has(key) || !Array.isArray(item.timeSeries?.datedValues))
        throw Error('invalid_response');
      seen.add(key);
      for (const entry of item.timeSeries.datedValues) {
        const { year, month, day } = entry.date || {};
        const date = [year, String(month).padStart(2, '0'), String(day).padStart(2, '0')].join('-');
        const value = Object.hasOwn(entry, 'value') ? entry.value : '0';
        const row = rows.get(date) || {};
        if (
          !validDay(date) ||
          typeof value !== 'string' ||
          !/^\d+$/.test(value) ||
          !Number.isSafeInteger(+value) ||
          Object.hasOwn(row, key)
        )
          throw Error('invalid_response');
        row[key] = +value;
        rows.set(date, row);
      }
    }
  if (!rows.size) throw Error('no_data');
  return [...rows]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, row]) => {
      const sum = (keys) => (keys.every((k) => row[k] != null) ? keys.reduce((v, k) => v + row[k], 0) : null);
      return {
        date,
        views: sum(metrics.slice(0, 4)),
        maps: sum(metrics.slice(0, 2)),
        search: sum(metrics.slice(2, 4)),
        calls: row[metrics[4]] ?? null,
        directions: row[metrics[5]] ?? null,
        website: row[metrics[6]] ?? null,
      };
    });
}
async function credentials(id) {
  const client = new SecretsManagerClient({ region: 'us-east-1', maxAttempts: 1 });
  try {
    return JSON.parse(
      (
        await client.send(new GetSecretValueCommand({ SecretId: id }), {
          abortSignal: AbortSignal.timeout(3500),
        })
      ).SecretString,
    );
  } finally {
    client.destroy();
  }
}
async function fetchProfile(secret, now, fetcher = fetch) {
  const { client_id, client_secret, refresh_token, accountId, locationId } = secret;
  if (
    ![client_id, client_secret, refresh_token].every((v) => typeof v === 'string' && v.length) ||
    ![accountId, locationId].every((v) => typeof v === 'string' && /^\d+$/.test(v))
  )
    throw Error('configuration');
  const signal = AbortSignal.timeout(12000);
  async function request(url, options) {
    const r = await fetcher(url, { ...options, redirect: 'error', signal });
    if (!r.ok)
      throw Error(
        [400, 401, 403].includes(r.status) ? 'access_required' : r.status === 429 ? 'quota' : 'unavailable',
      );
    return r.json();
  }
  const token = await request('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({ client_id, client_secret, refresh_token, grant_type: 'refresh_token' }),
  });
  if (!token.access_token) throw Error('access_required');
  const headers = { Authorization: 'Bearer ' + token.access_token };
  const end = new Date(Date.parse(shopDay(now)) - DAY);
  const start = new Date(+end - 729 * DAY);
  const url = new URL(
    'https://businessprofileperformance.googleapis.com/v1/locations/' +
      locationId +
      ':fetchMultiDailyMetricsTimeSeries',
  );
  for (const metric of metrics) url.searchParams.append('dailyMetrics', metric);
  for (const [key, d] of [
    ['start', start],
    ['end', end],
  ]) {
    const prefix = 'dailyRange.' + key + '_date.';
    url.searchParams.set(prefix + 'year', d.getUTCFullYear());
    url.searchParams.set(prefix + 'month', d.getUTCMonth() + 1);
    url.searchParams.set(prefix + 'day', d.getUTCDate());
  }
  const reviews =
    'https://mybusiness.googleapis.com/v4/accounts/' +
    accountId +
    '/locations/' +
    locationId +
    '/reviews?pageSize=1&fields=averageRating,totalReviewCount';
  const [performance, rating] = await Promise.allSettled([
    request(url, { headers }).then((raw) => {
      parseMetrics(raw);
      return raw;
    }),
    request(reviews, { headers }).then((r) => {
      if (
        !Number.isSafeInteger(r.totalReviewCount) ||
        r.totalReviewCount < 1 ||
        !Number.isFinite(r.averageRating) ||
        r.averageRating < 1 ||
        r.averageRating > 5
      )
        throw Error('no_data');
      return { averageRating: r.averageRating, totalReviewCount: r.totalReviewCount };
    }),
  ]);
  return { performance, rating };
}
const reason = (e) =>
  ['configuration', 'access_required', 'quota', 'invalid_response', 'no_data'].includes(e?.message)
    ? e.message
    : 'unavailable';
async function syncGoogle(db, config, now = new Date(), get = credentials, fetcher = fetch) {
  if (!config.googleSecret) return [];
  const col = db.collection('profile_cache');
  await col.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  const source = createSource(config);
  let result;
  try {
    result = await fetchProfile(await get(config.googleSecret), now, fetcher);
  } catch (error) {
    result = { performance: { reason: error }, rating: { reason: error } };
  }
  const failures = [];
  for (const key of ['performance', 'rating']) {
    const item = result[key],
      _id = source + ':' + key;
    const update = { lastAttemptAt: now, reason: null };
    if (item.status === 'fulfilled')
      Object.assign(update, { raw: item.value, lastSuccessfulAt: now, expiresAt: new Date(+now + 3 * DAY) });
    else {
      update.reason = reason(item.reason);
      failures.push('google_' + key);
    }
    await col.updateOne(
      { _id },
      { $set: update, $setOnInsert: item.status === 'fulfilled' ? {} : { expiresAt: new Date(+now + DAY) } },
      { upsert: true },
    );
  }
  return failures;
}
function createSource(config) {
  return require('node:crypto').createHash('sha256').update(config.googleSecret).digest('hex');
}
async function readGoogle(db, config, now, publicOnly = false) {
  const empty = { status: 'not_connected', lastSuccessfulAt: null, rows: [], rating: null };
  if (!config.googleSecret) return empty;
  const cache = db.collection('profile_cache'),
    find = (key) => cache.findOne({ _id: createSource(config) + ':' + key, expiresAt: { $gt: now } });
  const reviews = await find('rating');
  const rating =
    reviews?.raw && !reviews.reason && +now - +reviews.lastSuccessfulAt < 2 * DAY
      ? { ...reviews.raw, asOf: reviews.lastSuccessfulAt }
      : null;
  if (publicOnly) return { rating };
  const doc = await find('performance');
  return {
    ...empty,
    rating,
    reviewReason: reviews?.reason || null,
    reason: doc?.reason || null,
    rows: doc?.raw ? parseMetrics(doc.raw) : [],
    lastSuccessfulAt: doc?.lastSuccessfulAt || null,
    lastAttemptAt: doc?.lastAttemptAt || null,
    status: !doc ? 'waiting' : doc.reason || +now - +doc.lastSuccessfulAt > 2 * DAY ? 'delayed' : 'connected',
  };
}
function registerGoogle(app, { auth, clock, config }) {
  app.get(
    '/api/analytics/google',
    auth.available,
    auth.authenticate,
    auth.wrap(async (req, res) => res.json(await readGoogle(req.connection, config, clock()))),
  );
  app.get(
    '/api/rating',
    auth.available,
    auth.wrap(async (req, res) => {
      const { rating } = await readGoogle(req.connection, config, clock(), true);
      res.json({ rating });
    }),
  );
}
module.exports = { syncGoogle, readGoogle, fetchProfile, parseMetrics, registerGoogle, metrics };
