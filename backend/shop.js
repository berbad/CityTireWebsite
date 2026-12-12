const { Types } = require('mongoose');
const { fail } = require('./receipt-input');
const { validDay } = require('./analytics/provider');
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function clean(v, n) {
  if (typeof v !== 'string' || !v.trim() || v.length > n || /[\x00-\x1f]/.test(v))
    fail('Check the text fields.');
  return v.trim();
}
function whole(v, max = 100000000) {
  if (!Number.isSafeInteger(v) || v < 0 || v > max) fail('Use a nonnegative whole number in range.');
  return v;
}
const categories = ['Tires', 'Repair', 'Installation', 'Balancing', 'Seasonal swap', 'Other'];
function itemFields(item) {
  const data = {};
  if (item.category) {
    if (!categories.includes(item.category)) fail('Choose a service category.');
    data.category = item.category;
  }
  if (item.size) data.size = clean(item.size, 32).toUpperCase().replace(/\s/g, '');
  if (item.stockId) {
    if (
      data.category !== 'Tires' ||
      typeof item.stockId !== 'string' ||
      !uuid.test(item.stockId) ||
      !data.size
    )
      fail('Choose a valid tire from inventory.');
    data.stockId = item.stockId;
  }
  return data;
}
const inventoryInput = (b) => ({
  brand: clean(b.brand, 60),
  size: clean(b.size, 32).toUpperCase().replace(/\s/g, ''),
  quantity: whole(b.quantity, 99999),
  priceCents: whole(b.priceCents, 99999999),
});
function observation(b, now) {
  if (!validDay(b.date) || b.date > shopDay(now)) fail('Use a date on or before today.');
  const name = clean(b.name, 80);
  if (!['campaign', 'competitor', 'request'].includes(b.kind)) fail('Choose an entry type.');
  const fields = { kind: b.kind, date: b.date, name };
  if (b.kind === 'campaign')
    return {
      ...fields,
      costCents: whole(b.costCents),
      clicks: whole(b.clicks),
      leads: whole(b.leads),
      impressions: whole(b.impressions),
    };
  if (b.kind === 'request')
    return {
      ...fields,
      name: clean(name, 32).replace(/\s/g, '').toUpperCase(),
      quantity: whole(b.quantity, 999) || fail('Enter at least one tire.'),
    };
  if (!Number.isFinite(b.rating) || b.rating < 1 || b.rating > 5) fail('Enter a rating from 1 to 5.');
  return {
    ...fields,
    rating: b.rating,
    reviews: whole(b.reviews),
    notes: b.notes ? clean(b.notes, 240) : '',
  };
}
// Use a single stock delta per SKU in the same transaction as the receipt header and revision.
async function adjustStock(connection, ownerId, previous, next, session, now) {
  const changes = new Map();
  for (const [items, direction] of [
    [previous, -1],
    [next, 1],
  ])
    for (const item of items) {
      if (!item.stockId) continue;
      const entry = changes.get(item.stockId) || { size: item.size, units: 0 };
      if (entry.size !== item.size) fail('Inventory size does not match.', 409);
      entry.units += direction * item.quantity;
      changes.set(item.stockId, entry);
    }
  for (const [id, { units, size }] of [...changes].sort(([a], [b]) => a.localeCompare(b))) {
    if (!units) continue;
    const changed = await connection
      .collection('shop_stock')
      .updateOne(
        { _id: id, ownerId, size, quantity: { $gte: Math.max(0, units), $lte: 99999 + Math.min(0, units) } },
        { $inc: { quantity: -units, version: 1 }, $set: { updatedAt: now } },
        { session },
      );
    if (!changed.matchedCount)
      fail('Inventory changed or there are too few tires. Check stock before saving.', 409);
  }
}
const formatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Chicago',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const shopDay = (date) => formatter.format(date);
function phoneKey(tel) {
  const raw = (tel || '').replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
  return /^\d{10}$/.test(raw) ? raw : null;
}
async function performance(Receipt, ownerId, period) {
  if (
    typeof period !== 'string' ||
    !/^\d{4}(?:-(?:0[1-9]|1[012]))?$/.test(period) ||
    +period.slice(0, 4) < 2005
  )
    fail('Choose a month or year.');
  const periods = new Map(),
    services = new Map(),
    sizes = new Map(),
    seen = new Set(),
    repeat = new Set();
  let count = 0,
    totalCents = 0,
    identified = 0;
  const year = period.length === 4;
  const days = year ? 12 : new Date(Date.UTC(+period.slice(0, 4), +period.slice(5), 0)).getUTCDate();
  for (let i = 1; i <= days; i++)
    periods.set(period + '-' + String(i).padStart(2, '0'), { count: 0, totalCents: 0 });
  const [y, m] = period.split('-').map(Number);
  // Include earlier receipts for repeat phone matching. Discard customer fields before returning.
  const cursor = Receipt.find({
    ownerId,
    createdAt: { $lt: new Date(Date.UTC(y + Number(year), m || 0, 2)) },
  })
    .select('createdAt items totalCents customer.phone')
    .sort({ createdAt: 1, _id: 1 })
    .lean()
    .cursor();
  for await (const row of cursor) {
    const day = shopDay(row.createdAt),
      phone = phoneKey(row.customer?.phone);
    if (day.startsWith(period)) {
      const bucket = periods.get(year ? day.slice(0, 7) : day);
      bucket.count++;
      bucket.totalCents += row.totalCents;
      count++;
      totalCents += row.totalCents;
      if (phone) {
        identified++;
        if (seen.has(phone)) repeat.add(phone);
      }
      for (const item of row.items) {
        const key = item.category || 'Uncategorized',
          value = services.get(key) || { quantity: 0, totalCents: 0 };
        value.quantity += item.quantity;
        value.totalCents += item.lineTotalCents;
        services.set(key, value);
        if (key === 'Tires' && item.size) sizes.set(item.size, (sizes.get(item.size) || 0) + item.quantity);
      }
    }
    if (phone) seen.add(phone);
  }
  return {
    period,
    count,
    totalCents,
    averageCents: count ? Math.round(totalCents / count) : null,
    identified,
    returning: repeat.size,
    tires: services.get('Tires')?.quantity || 0,
    periods: [...periods].map(([label, r]) => ({ label, ...r })),
    services: [...services].map(([label, r]) => ({ label, ...r })).sort((a, b) => b.quantity - a.quantity),
    sizes: [...sizes]
      .map(([label, quantity]) => ({ label, quantity }))
      .sort((a, b) => b.quantity - a.quantity),
  };
}
function registerShop(app, { auth, clock, config }) {
  const ownerId = new Types.ObjectId(config.adminId);
  const { available, authenticate, trusted, csrf, wrap } = auth;
  app.get(
    '/api/shop/performance',
    available,
    authenticate,
    wrap(async (req, res) => {
      const period = req.query.period || shopDay(clock()).slice(0, 7);
      const data = await performance(req.models.Receipt, ownerId, period);
      data.periods = data.periods.filter((p) => p.label <= shopDay(clock()));
      const requests = await req.connection
        .collection('shop_log')
        .aggregate([
          { $match: { ownerId, kind: 'request', date: { $regex: '^' + period + '-' } } },
          { $group: { _id: '$name', quantity: { $sum: '$quantity' } } },
          { $sort: { quantity: -1 } },
          { $limit: 100 },
        ])
        .toArray();
      res.json({ ...data, requests: requests.map((r) => ({ label: r._id, quantity: r.quantity })) });
    }),
  );
  for (const type of ['stock', 'log']) {
    const url = '/api/shop/' + type;
    app.get(
      url,
      available,
      authenticate,
      wrap(async (req, res) => {
        const rows = await req.connection
          .collection('shop_' + type)
          .find({ ownerId }, { projection: { ownerId: 0 } })
          .sort(type === 'log' ? { date: -1, updatedAt: -1 } : { size: 1, brand: 1 })
          .toArray();
        res.json({ rows });
      }),
    );
    app.post(
      url,
      trusted,
      available,
      authenticate,
      csrf,
      wrap(async (req, res) => {
        const b = req.body,
          now = clock();
        if (typeof b?.id !== 'string' || !uuid.test(b.id)) fail('Invalid record.');
        const version = whole(b.version),
          fields = type === 'stock' ? inventoryInput(b) : observation(b, now);
        const collection = req.connection.collection('shop_' + type);
        if (!version) {
          try {
            await collection.insertOne({ _id: b.id, ownerId, ...fields, updatedAt: now, version: 1 });
          } catch (e) {
            if (e.code !== 11000) throw e;
            if (!(await collection.findOne({ _id: b.id, ownerId, ...fields, version: 1 })))
              fail('Record changed. Reload before editing.', 409);
          }
        } else {
          const match = type === 'stock' ? { size: fields.size, brand: fields.brand } : { kind: fields.kind };
          const updated = await collection.updateOne(
            { _id: b.id, ownerId, version, ...match },
            { $set: { ...fields, updatedAt: now }, $inc: { version: 1 } },
          );
          if (!updated.matchedCount) fail('Record changed. Reload before editing.', 409);
        }
        res.status(204).end();
      }),
    );
  }
}
module.exports = { registerShop, adjustStock, itemFields, performance, shopDay, uuid };
