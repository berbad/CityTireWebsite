const { shift } = require('./evidence');
const { actionStart } = require('../analytics/actions');
const { reconciles } = require('../analytics/segments');
// Only aggregate, fixed-name counters enter a report. No customer fields, free text, or URLs.
async function signals(db, evidence, history, snapshot) {
  const { week, facts, blockedTopics } = evidence;
  const collection = db.collection('public_actions');
  const first = await actionStart(db);
  const since = new Date(week.previousStart + 'T00:00:00Z'),
    until = new Date(week.id + 'T00:00:00Z');
  const serviceIds = {
    '/services/used-tires': 'used_tires',
    '/services/installation': 'installation',
    '/services/tire-plugs': 'repair',
    '/services/balancing': 'balancing',
    '/services/seasonal-change': 'seasonal',
  };
  const definitions = {
    call: 'Call taps',
    directions: 'Direction taps',
    form: 'Forms accepted',
    services: 'Service detail views',
    used_tires: 'Used tire views',
    installation: 'Installation views',
    repair: 'Repair views',
    balancing: 'Balancing views',
    seasonal: 'Seasonal change views',
    after_hours: 'Call taps outside regular hours',
    google: 'Page views referred by Google',
  };
  const totals = [{}, {}];
  const segments = snapshot.reportSegments;
  if (
    segments?.start === week.previousStart &&
    segments.split === week.start &&
    segments.end === week.end &&
    segments.groups?.google &&
    reconciles(segments, snapshot.rows)
  ) {
    for (const i of [0, 1]) {
      const all = segments.groups.all[i];
      for (const [page, id] of Object.entries(serviceIds)) totals[i][id] = all[page] || 0;
      totals[i].services = Object.values(serviceIds).reduce((sum, id) => sum + totals[i][id], 0);
      totals[i].google = Object.values(segments.groups.google[i]).reduce((a, b) => a + b, 0);
    }
  }
  if (first && first <= since) {
    for await (const row of collection.find({
      at: { $gte: since, $lt: until },
      action: { $in: ['call', 'directions', 'form'] },
    })) {
      const bucket = totals[Number(row.at.toISOString().slice(0, 10) >= week.start)];
      const hit = (k) => {
        bucket[k] = (bucket[k] || 0) + 1;
      };
      hit(row.action);
      if (
        row.action === 'call' &&
        (+row.hour < (row.weekday === 'Sun' ? 9 : 8) ||
          +row.hour >= (row.weekday === 'Sun' ? 14 : row.weekday === 'Sat' ? 16 : 18))
      )
        hit('after_hours');
    }
    evidence.limitations.push('Browser action tracking can miss or repeat taps and forms.');
  }
  for (const [key, label] of Object.entries(definitions)) {
    if (!totals[0][key] && !totals[1][key]) continue;
    for (const i of [1, 0])
      facts.push({
        id: (i ? 'current_' : 'previous_') + key,
        label: (i ? '' : 'Previous week · ') + label,
        unit: ['call', 'directions', 'form', 'after_hours'].includes(key) ? 'events' : 'pageviews',
        value: totals[i][key] || 0,
        start: i ? week.start : week.previousStart,
        end: i ? week.end : week.previousEnd,
      });
  }
  if (totals.some((t) => t.google))
    evidence.limitations.push('Google referrals are separate from Business Profile impressions.');
  const last = history.find(
    (h) => h.recommendation?.status === 'completed' && h.statusHistory?.at(-1)?.to === 'completed',
  );
  if (last) {
    const done = last.statusHistory.at(-1).at.slice(0, 10);
    const views = new Map(snapshot.rows.map((r) => [r.date, r.pageviews]));
    if (shift(done, 7) <= week.end && shift(done, 7) >= week.start) {
      const periods = [
        [-7, -1],
        [1, 7],
      ].map(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => views.get(shift(done, a + i))));
      if (periods.flat().every(Number.isSafeInteger)) {
        periods.forEach((r, i) =>
          facts.push({
            id: i ? 'after_completion' : 'before_completion',
            label: 'Page views ' + (i ? 'after' : 'before') + ' task completion',
            unit: 'pageviews',
            start: shift(done, i ? 1 : -7),
            end: shift(done, i ? 7 : -1),
            value: r.reduce((a, b) => a + b, 0),
          }),
        );
        evidence.limitations.push('The timing of a completed task does not establish its effect.');
      }
    }
  }
  for (const [topic, id] of Object.entries(require('./catalog').SUPPORT)) {
    if (!facts.some((f) => f.id === id && f.value > 0) && !blockedTopics.includes(topic))
      blockedTopics.push(topic);
  }
  if (blockedTopics.length === require('./evidence').TOPICS.length) {
    evidence.eligible = false;
    evidence.reason = 'unfinished_actions';
  }
}
module.exports = { signals };
