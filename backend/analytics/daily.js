const { syncGoogle } = require('./google');
const DAY = 86400000;
async function daily({ connect, analytics, config, websiteConfig, now = new Date() }) {
  const db = await connect();
  const errors = [];
  const [site, google] = await Promise.allSettled([analytics.sync(), syncGoogle(db, config, now)]);
  if (site.status === 'rejected') errors.push('website');
  else if (site.value.skipped) return { skipped: true };
  else if ((await analytics.read()).segmentError) errors.push('segments');
  if (google.status === 'rejected') errors.push('google');
  else errors.push(...google.value);
  for (const [name, expiry] of Object.entries({
    website: websiteConfig.tokenExpiresAt,
    report: config.reportExpiry,
  })) {
    if (expiry && Date.parse(expiry) - now < 14 * DAY) errors.push(name + '_credential');
  }
  const week = require('../reports/evidence').reportWeek(now);
  if (
    config.reportsEnabled &&
    (week.weekday === 0 || week.weekday >= 3) &&
    !(await db.collection('growth_reports').findOne({ _id: week.id }, { projection: { _id: 1 } }))
  )
    errors.push('report_overdue');
  // Preserve the tracking boundary even after the oldest event ages out.
  const actionsSince = await require('./actions').actionStart(db);
  await db
    .collection('integration_health')
    .updateOne({ _id: 'sync' }, { $set: { at: now, errors, actionsSince } }, { upsert: true });
  if (errors.length) {
    console.warn('CITY_TIRE_SYNC_ALERT', errors.join(','));
    if (config.alertTopic) {
      const { SNSClient, PublishCommand } = require('@aws-sdk/client-sns');
      const client = new SNSClient({ region: 'us-east-1', maxAttempts: 1 });
      try {
        await client.send(
          new PublishCommand({
            TopicArn: config.alertTopic,
            Subject: 'City Tire dashboard needs attention',
            Message: 'Check Dashboard > Settings. ' + errors.join(', '),
          }),
          { abortSignal: AbortSignal.timeout(2000) },
        );
      } finally {
        client.destroy();
      }
    }
  }
  if (site.status === 'rejected') throw Error('Website sync failed.');
  return { ...site.value, errors };
}
module.exports = { daily };
