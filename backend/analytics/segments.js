const { FILTER, AnalyticsError } = require('./provider');
const { pages } = require('./actions');
const DAY = 86400000;
const date = (d) => new Date(d).toISOString().slice(0, 10);
const segments = {
  all: '',
  mobile: " and deviceType eq 'mobile'",
  us: " and country eq 'US'",
  google: " and referrerHostname eq 'google.com'",
};
async function breakdown({ token, projectId, teamId, start, end, fetchImpl = fetch, weekly = false }) {
  const span = (weekly ? 7 : 14) * DAY;
  const first = Date.parse(start),
    until = Date.parse(end) + DAY;
  if (until - first !== 2 * span) return null;
  const signal = AbortSignal.timeout(6000);
  const result = { start, end, split: date(first + span), groups: {} };
  async function query(extra, index) {
    const filter = FILTER + extra,
      since = first + span * index,
      to = since + span;
    const url = new URL('https://api.vercel.com/v1/query/web-analytics/visits/aggregate');
    url.search = new URLSearchParams({
      projectId,
      teamId,
      since: new Date(since).toISOString(),
      until: new Date(to - 1).toISOString(),
      filter,
      by: 'requestPath',
      limit: '31',
    });
    const response = await fetchImpl(url, {
      headers: { Authorization: 'Bearer ' + token },
      signal,
      redirect: 'error',
    });
    if (!response.ok) throw new AnalyticsError('unavailable');
    const raw = await response.json();
    const invalid = () => {
      throw new AnalyticsError('invalid_response');
    };
    if (
      raw?.version !== 1 ||
      raw.query?.filter !== filter ||
      Date.parse(raw.query?.since) !== since ||
      Date.parse(raw.query?.until) !== to ||
      raw.query?.groupBy?.[0] !== 'requestPath' ||
      !Array.isArray(raw.data) ||
      raw.data.length > 30
    )
      invalid();
    const counts = {},
      seen = new Set();
    for (const row of raw.data) {
      const path = row?.requestPath;
      if (
        typeof path !== 'string' ||
        seen.has(path) ||
        !Number.isSafeInteger(row.pageviews) ||
        row.pageviews < 0
      )
        invalid();
      seen.add(path);
      const page = path === '/' ? '/' : path.replace(/\/$/, '');
      if (!pages.includes(page)) invalid();
      const key = page === '/home' ? '/' : page;
      counts[key] = (counts[key] || 0) + row.pageviews;
    }
    return counts;
  }
  // A single dimension per response avoids truncation of sparse date/path combinations.
  for (const [key, filter] of Object.entries(segments)) {
    if (weekly && key !== 'all' && key !== 'google') continue;
    result.groups[key] = await Promise.all([query(filter, 0), query(filter, 1)]);
  }
  return result;
}
// Never display a breakdown or use it as report evidence unless both halves
// reconcile with the Vercel daily totals for those exact dates.
function reconciles(detail, rows) {
  if (!detail?.groups?.all || detail.groups.all.length !== 2) return false;
  return detail.groups.all.every((all, i) => {
    const start = i ? detail.split : detail.start;
    const end = i ? detail.end : date(Date.parse(detail.split) - DAY);
    const days = rows.filter((r) => r.date >= start && r.date <= end);
    return (
      days.length === (Date.parse(end) - Date.parse(start)) / DAY + 1 &&
      days.reduce((n, r) => n + r.pageviews, 0) === Object.values(all).reduce((a, b) => a + b, 0) &&
      Object.values(detail.groups).every(
        (pair) =>
          pair[i] &&
          Object.entries(pair[i]).every(
            ([path, n]) => Number.isSafeInteger(n) && n >= 0 && n <= (all[path] || 0),
          ),
      )
    );
  });
}
module.exports = { breakdown, reconciles };
