const test = require('node:test');
const assert = require('node:assert/strict');
const { parseMetrics, metrics, fetchProfile, readGoogle, syncGoogle } = require('../analytics/google');
const { breakdown, reconciles } = require('../analytics/segments');
const { openDatabase } = require('./helpers/database');
const { signals } = require('../reports/signals');
const { buildEvidence } = require('../reports/evidence');
const now = new Date('2026-12-07T15:00:00Z');
const dated = { date: { year: 2026, month: 12, day: 6 } };
const raw = {
  multiDailyMetricTimeSeries: [
    {
      dailyMetricTimeSeries: metrics.map((dailyMetric, i) => ({
        dailyMetric,
        timeSeries: { datedValues: [i ? { ...dated, value: String(i) } : dated] },
      })),
    },
  ],
};
const creds = {
  client_id: 'test',
  client_secret: 'test-only',
  refresh_token: 'test-refresh',
  accountId: '1',
  locationId: '2',
};
const fake = async (url) => {
  const u = new URL(url);
  assert(!u.href.includes('test-refresh'));
  if (u.hostname === 'oauth2.googleapis.com') return Response.json({ access_token: 'test-token' });
  if (u.hostname === 'mybusiness.googleapis.com')
    return Response.json({ averageRating: 4.4, totalReviewCount: 27, reviews: [{ private: 'redacted' }] });
  assert.equal(u.searchParams.getAll('dailyMetrics').length, 7);
  assert.equal(u.searchParams.get('dailyRange.end_date.day'), '6');
  return Response.json(raw);
};
test('Google handles omitted zero, incomplete day, duplicate and invalid value distinctly', async () => {
  assert.deepEqual(parseMetrics(raw), [
    { date: '2026-12-06', views: 6, maps: 1, search: 5, calls: 4, directions: 5, website: 6 },
  ]);
  const bad = structuredClone(raw),
    series = bad.multiDailyMetricTimeSeries[0].dailyMetricTimeSeries;
  series.shift();
  assert.equal(parseMetrics(bad)[0].views, null);
  series[0].timeSeries.datedValues.push(dated);
  assert.throws(() => parseMetrics(bad));
  series[0].timeSeries.datedValues = [{ ...dated, value: '-1' }];
  assert.throws(() => parseMetrics(bad));
  const response = await fetchProfile(creds, now, fake);
  assert.equal(response.performance.status, 'fulfilled');
  assert(!JSON.stringify(response).includes('redacted'));
});
test('segment groups use separate verified buckets in both periods', async () => {
  const opts = {
    start: '2026-11-09',
    end: '2026-12-06',
    projectId: 'prj_fixture',
    teamId: 'team_fixture',
    token: 'test',
  };
  const fetchImpl = async (url) => {
    const q = url.searchParams;
    return Response.json({
      version: 1,
      query: {
        since: q.get('since'),
        until: new Date(Date.parse(q.get('until')) + 1).toISOString(),
        filter: q.get('filter'),
        groupBy: [q.get('by')],
      },
      data: [{ requestPath: '/services/', pageviews: 7 }],
    });
  };
  const result = await breakdown({ ...opts, fetchImpl });
  assert.equal(result.groups.us[1]['/services'], 7);
  assert.equal(result.split, '2026-11-23');
  const weekly = await breakdown({ ...opts, start: '2026-11-23', weekly: true, fetchImpl });
  assert.equal(weekly.split, '2026-11-30');
  assert.deepEqual(Object.keys(weekly.groups), ['all', 'google']);
  const days = Array.from({ length: 14 }, (_, i) => ({
    date: new Date(Date.UTC(2026, 10, 23 + i)).toISOString().slice(0, 10),
    pageviews: 1,
  }));
  assert.equal(reconciles(weekly, days), true);
  assert.equal(reconciles(weekly, days.slice(1)), false);
  weekly.groups.google[1]['/services'] = 8;
  assert.equal(reconciles(weekly, days), false);
  await assert.rejects(() => breakdown({ ...opts, fetchImpl: async () => Response.json({}) }));
});
test('Google sync excludes customer information, expires and handles disconnected sources', async (t) => {
  const fixture = await openDatabase();
  t.after(fixture.close);
  const db = fixture.connection,
    config = { googleSecret: 'fixture' };
  assert.deepEqual(await syncGoogle(db, config, now, async () => creds, fake), []);
  const view = await readGoogle(db, config, now);
  assert.equal(view.status, 'connected');
  assert.equal(view.rating.totalReviewCount, 27);
  const publicData = await readGoogle(db, config, now, true);
  assert.deepEqual(Object.keys(publicData), ['rating']);
  assert(!JSON.stringify(publicData).includes('redacted'));
  assert.equal((await readGoogle(db, {}, now)).status, 'not_connected');
  await syncGoogle(
    db,
    config,
    now,
    async () => creds,
    async () => new Response('', { status: 403 }),
  );
  const stale = await readGoogle(db, config, now);
  assert.equal(stale.reason, 'access_required');
  assert.equal(stale.status, 'delayed');
  assert.equal(stale.rows.length, 1);
  assert.equal(stale.rating, null);
  const expired = await readGoogle(db, config, new Date(+now + 4 * 86400000));
  assert.equal(expired.rows.length, 0);
});
test('signals are limited to fixed facts including calls outside Chicago hours and omit all identifying fields', async (t) => {
  const fixture = await openDatabase();
  t.after(fixture.close);
  const db = fixture.connection;
  const snapshot = {
    status: 'connected',
    lastSuccessfulAt: now,
    coverageStart: '2026-11-20',
    rows: Array.from({ length: 17 }, (_, i) => ({
      date: new Date(Date.UTC(2026, 10, 20 + i)).toISOString().slice(0, 10),
      pageviews: 5,
    })),
  };
  const evidence = buildEvidence({ snapshot, now });
  await db
    .collection('public_actions')
    .insertMany([
      { at: new Date('2026-11-20') },
      { at: new Date('2026-12-01'), action: 'call', hour: '20', weekday: 'Mon', secret: 'sensitive' },
      { at: new Date('2026-12-02'), action: 'view', page: '/services/seasonal-change', source: 'Google' },
    ]);
  await signals(db, evidence, [], snapshot);
  assert.equal(evidence.facts.find((f) => f.id === 'current_after_hours').value, 1);
  assert(evidence.blockedTopics.includes('seasonal'));
  assert(!evidence.facts.some((f) => f.id === 'current_google'));
  snapshot.reportSegments = {
    start: '2026-11-23',
    split: '2026-11-30',
    end: '2026-12-06',
    groups: {
      all: [{ '/': 35 }, { '/': 32, '/services/seasonal-change': 3 }],
      google: [{}, { '/': 9 }],
    },
  };
  const withPages = buildEvidence({ snapshot, now });
  await signals(db, withPages, [], snapshot);
  assert(!withPages.blockedTopics.includes('seasonal'));
  assert.equal(withPages.facts.find((f) => f.id === 'current_seasonal').value, 3);
  assert.equal(withPages.facts.find((f) => f.id === 'current_google').value, 9);
  assert(evidence.blockedTopics.includes('directions'));
  assert(!JSON.stringify(evidence).includes('sensitive'));
});
