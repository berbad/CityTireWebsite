const { shift } = require('./evidence');
// Only aggregate, fixed-name counters enter a report. No customer fields, free text, or URLs.
async function signals(db, evidence, history, snapshot) {
  const { week, facts, blockedTopics } = evidence;
  const collection = db.collection('public_actions');
  const first = await collection.findOne({}, { sort: { at: 1 }, projection: { at: 1 } });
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
  if (first?.at <= since) {
    const totals = [{}, {}];
    for await (const row of collection.find({ at: { $gte: since, $lt: until } })) {
      const bucket = totals[Number(row.at.toISOString().slice(0, 10) >= week.start)];
      const hit = (k) => {
        bucket[k] = (bucket[k] || 0) + 1;
      };
      if (row.action === 'view') {
        if (row.page.startsWith('/services/')) hit('services');
        if (Object.hasOwn(serviceIds, row.page)) hit(serviceIds[row.page]);
        if (row.source === 'Google') hit('google');
      } else {
        hit(row.action);
        if (
          row.action === 'call' &&
          (+row.hour < (row.weekday === 'Sun' ? 9 : 8) ||
            +row.hour >= (row.weekday === 'Sun' ? 14 : row.weekday === 'Sat' ? 16 : 18))
        )
          hit('after_hours');
      }
    }
    for (const [key, label] of Object.entries(definitions)) {
      if (!totals[0][key] && !totals[1][key]) continue;
      for (const i of [1, 0])
        facts.push({
          id: (i ? 'current_' : 'previous_') + key,
          label: (i ? '' : 'Previous week · ') + label,
          unit: 'events',
          value: totals[i][key] || 0,
          start: i ? week.start : week.previousStart,
          end: i ? week.end : week.previousEnd,
        });
    }
    evidence.limitations.push(
      'Browser activity may be missed or repeated. Google referrals are separate from Business Profile impressions.',
    );
  }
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
