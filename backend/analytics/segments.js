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
async function breakdown({ token, projectId, teamId, start, end, fetchImpl = fetch }) {
  const first = Date.parse(start),
    until = Date.parse(end) + DAY;
  if (until - first !== 28 * DAY) return null;
  const signal = AbortSignal.timeout(6000);
  const result = { start, end, split: date(first + 14 * DAY), groups: {} };
  async function query(extra, index) {
    const filter = FILTER + extra,
      since = first + 14 * DAY * index,
      to = since + 14 * DAY;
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
    result.groups[key] = await Promise.all([query(filter, 0), query(filter, 1)]);
  }
  return result;
}
module.exports = { breakdown };
