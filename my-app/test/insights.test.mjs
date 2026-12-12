import test from 'node:test';
import assert from 'node:assert/strict';
import { unzipSync, strFromU8 } from 'fflate';
import { createServer } from 'vite';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom';
import { services, routes } from '../src/services.mjs';
import { publicPath, beforeSendPublic, track, trackLink } from '../src/publicAnalytics.mjs';
import { csv, workbook } from '../src/admin/export.mjs';
test('service links, SEO paths and Chicago opening boundaries', async (t) => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false } });
  t.after(() => server.close());
  const { default: App } = await server.ssrLoadModule('/src/App.jsx');
  const { hoursStatus } = await server.ssrLoadModule('/src/Components/Hours.jsx');
  assert.match(hoursStatus(new Date('2026-12-13T14:59:00Z')), /Closed/);
  assert.match(hoursStatus(new Date('2026-12-13T15:00:00Z')), /Open now/);
  assert.match(hoursStatus(new Date('2026-12-13T20:00:00Z')), /Closed/);
  assert.match(hoursStatus(new Date('2026-07-06T13:00:00Z')), /Open now/);
  for (const service of services) {
    const path = '/services/' + service.slug;
    assert(routes[path]);
    assert.equal(publicPath(path + '/'), path);
    const html = renderToString(
      React.createElement(StaticRouter, { location: path }, React.createElement(App)),
    );
    assert(html.includes(service.title.replace('&', '&amp;')));
    assert(html.includes('tel:7732716009'));
  }
  assert.equal(
    beforeSendPublic({ type: 'pageview', url: 'https://www.citytireshop.com/services/missing' }),
    null,
  );
});
test('exports contain a real Excel worksheet and safely encoded CSV', async () => {
  const rows = [
    ['=1+2', 'A&B', 15.25],
    ['+1', 'x"y', '@price'],
  ];
  assert(csv(rows).includes("'=1+2"));
  assert(csv(rows).includes('x""y'));
  const data = unzipSync(await workbook(rows));
  const xml = strFromU8(data['xl/worksheets/sheet1.xml']);
  assert(xml.includes('A&amp;B'));
  assert(xml.includes('<v>15.25</v>'));
  assert(!xml.includes('<f>'));
});
test('call, directions and successful form tracking omit personal fields and private paths', (t) => {
  globalThis.window = { location: { pathname: '/contact' }, matchMedia: () => ({ matches: true }) };
  globalThis.location = { search: '?email=private' };
  globalThis.document = { referrer: 'https://www.google.com/search?q=secret' };
  const events = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(init.credentials, 'omit');
    events.push(JSON.parse(init.body));
    return Response.json({});
  });
  for (const link of [{ protocol: 'tel:' }, { hostname: 'maps.google.com' }])
    trackLink({ target: { closest: () => ({ ...link, closest: () => null }) } });
  track('form', 'form');
  track('view', 'page', '/admin');
  track('view', 'page', '/');
  assert.deepEqual(
    events.map((e) => e.action),
    ['call', 'directions', 'form'],
  );
  assert(events.every((e) => e.source === 'Google' && e.device === 'Mobile'));
  assert(!/private|secret/.test(JSON.stringify(events)));
  delete globalThis.window;
  delete globalThis.document;
  delete globalThis.location;
});

import { googleWeek } from '../src/admin/growthReports.mjs';
test('weekly profile comparisons preserve missing days, partial metrics and actual zeros', () => {
  const rows = Array.from({ length: 7 }, (_, i) => ({
    date: '2026-12-0' + (i + 1),
    maps: 2,
    calls: 0,
    search: i ? 2 : null,
  }));
  const counts = googleWeek(rows, '2026-12-01', '2026-12-07');
  assert.equal(counts.maps, 14);
  assert.equal(counts.calls, 0);
  assert.equal(counts.search, null);
  assert.equal(googleWeek(rows.slice(1), '2026-12-01', '2026-12-07').maps, null);
});
