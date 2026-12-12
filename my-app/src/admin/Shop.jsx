import React, { useState } from 'react';
import { api } from './api';
import { Busy, Grid, Metrics, useData } from './Insights';
import { money, cents } from './format';
import { chicagoDay } from './analytics.mjs';
import Dialog from './Dialog';
import { download } from './export.mjs';
const today = () => chicagoDay(new Date());
const headings = {
  stock: 'Inventory',
  campaign: 'Marketing',
  competitor: 'Competitors',
  request: 'Size requests',
};
const names = {
  stock: 'inventory item',
  campaign: 'campaign entry',
  competitor: 'competitor check',
  request: 'size request',
};
const descriptions = {
  stock: 'Private tire counts. Linked receipt items update stock automatically.',
  campaign: 'Record daily campaign totals from your ad platform. This page cannot change ad spending.',
  competitor: 'Enter a dated public rating and review count to compare changes for shops you follow.',
  request: 'Log sizes requested by phone or in person, even when out of stock.',
};
const sum = (rows, key) => rows.reduce((n, r) => n + r[key], 0);
function Editor({ kind, row, onDone, onClose, onError }) {
  const [id] = useState(() => row?._id || crypto.randomUUID());
  const [error, show] = useState(''),
    [busy, setBusy] = useState(false);
  const stock = kind === 'stock',
    request = kind === 'request';
  async function save(event) {
    event.preventDefault();
    if (busy) return;
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    const body = { id, version: row?.version || 0, kind, ...fields };
    for (const key of ['quantity', 'rating', 'reviews', 'clicks', 'leads', 'impressions'])
      if (key in fields) body[key] = Number(fields[key]);
    for (const key of ['priceCents', 'costCents'])
      if (key in fields) {
        body[key] = cents(fields[key]);
        if (body[key] === null) {
          show('Enter a price in dollars with up to two decimals.');
          return;
        }
      }
    setBusy(true);
    show('');
    try {
      await api.updateShop(stock ? 'stock' : 'log', body);
      onDone();
    } catch (e) {
      show(e.message);
      onError(e);
      setBusy(false);
    }
  }
  const field = (name, title, props = {}) => (
    <label key={name}>
      {title}
      <input required name={name} defaultValue={row?.[name] ?? ''} maxLength={80} {...props} />
    </label>
  );
  const number = (name, title, props = {}) =>
    field(name, title, { type: 'number', step: 1, min: 0, ...props });
  const amount = (key, title) =>
    field(key, title, {
      inputMode: 'decimal',
      placeholder: '0.00',
      defaultValue: row ? (row[key] / 100).toFixed(2) : '',
    });
  return (
    <Dialog title={(row ? 'Edit ' : 'Add ') + names[kind]} onClose={onClose} busy={busy}>
      <form className="ct-form" onSubmit={save}>
        {stock ? (
          <>
            {field('size', 'Tire size', { placeholder: '205/55R16', readOnly: !!row, maxLength: 32 })}
            {field('brand', 'Brand / model', { readOnly: !!row, maxLength: 60 })}
            {number('quantity', 'Quantity on hand', { max: 99999 })}
            {amount('priceCents', 'Unit price ($)')}
          </>
        ) : (
          <>
            {field('date', 'Date', { type: 'date', defaultValue: row?.date || today(), max: today() })}
            {field(
              'name',
              request ? 'Requested size' : kind === 'competitor' ? 'Shop name' : 'Campaign name',
              request ? { maxLength: 32, placeholder: '205/55R16' } : {},
            )}
            {request ? (
              number('quantity', 'Number of tires', { min: 1, max: 999 })
            ) : kind === 'competitor' ? (
              <>
                {number('rating', 'Rating out of 5', { step: 0.1, min: 1, max: 5 })}
                {number('reviews', 'Reviews')}
                {field('notes', 'Public offer or note (optional)', { required: false, maxLength: 240 })}
              </>
            ) : (
              <>
                {amount('costCents', 'Spend ($)')}
                {number('impressions', 'Impressions')}
                {number('clicks', 'Clicks')}
                {number('leads', 'Reported leads')}
              </>
            )}
          </>
        )}
        {error && (
          <p role="alert" className="notice error">
            {error}
          </p>
        )}
        <button className="primary" disabled={busy}>
          {busy ? 'Saving…' : 'Save ' + names[kind]}
        </button>
      </form>
    </Dialog>
  );
}
export function Records({ kind, onError, version }) {
  const [search, filter] = useState(''),
    [edit, setEdit] = useState(null),
    [period, setPeriod] = useState(today().slice(0, 7));
  const stock = kind === 'stock',
    ads = kind === 'campaign',
    competition = kind === 'competitor';
  const read = useData(api.shop, stock ? 'stock' : 'log', onError, version);
  const all = read.data?.rows?.filter((r) => stock || r.kind === kind) || [];
  const rows = all.filter(
    (r) =>
      (!ads || r.date.startsWith(period)) &&
      [r.size, r.brand, r.name]
        .join(' ')
        .replace(/\s/g, '')
        .toLowerCase()
        .includes(search.toLowerCase().replace(/\s/g, '')),
  );
  const spend = ads ? sum(rows, 'costCents') : 0,
    leads = ads ? sum(rows, 'leads') : 0;
  const previous = (r, i) =>
    rows
      .slice(i + 1)
      .find(
        (other) => other.name?.trim().toLowerCase() === r.name?.trim().toLowerCase() && other.date < r.date,
      );
  return (
    <section className="ct-panel">
      <div className="ct-split">
        <h2>
          {stock
            ? 'Stock on hand'
            : ads
              ? 'Campaign performance'
              : competition
                ? 'Shop comparisons'
                : 'Requested tires'}
        </h2>
        <button className="secondary" onClick={() => setEdit({})}>
          + Add {names[kind]}
        </button>
      </div>
      <p className="muted compact">{descriptions[kind]}</p>
      <div className="ct-split">
        <input
          aria-label={'Search ' + headings[kind]}
          type="search"
          placeholder={stock ? 'Search size or brand' : 'Search entries'}
          value={search}
          onChange={(e) => filter(e.target.value)}
        />
        {ads && (
          <input
            type="month"
            aria-label="Campaign month"
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
          />
        )}
        <button className="text-button" onClick={read.reload}>
          Refresh
        </button>
      </div>
      {!read.data ? (
        <Busy read={read} />
      ) : (
        <>
          {stock && (
            <Metrics
              items={[
                ['Tires on hand', sum(rows, 'quantity')],
                ['At list price', money(rows.reduce((n, r) => n + r.quantity * r.priceCents, 0))],
                ['Low stock (1–2)', rows.filter((r) => r.quantity > 0 && r.quantity < 3).length],
                ['Sold out', rows.filter((r) => r.quantity === 0).length],
              ]}
            />
          )}
          {ads && rows.length > 0 && (
            <Metrics
              items={[
                ['Spend', money(spend)],
                ['Clicks', sum(rows, 'clicks')],
                ['Leads', leads],
                ['Cost per lead', leads ? money(spend / leads) : null],
              ]}
            />
          )}
          {rows.map((r, i) => {
            const prev = competition && previous(r, i);
            return (
              <div className="ct-record" key={r._id}>
                <div>
                  <strong>{stock ? r.size + ' · ' + r.brand : r.name}</strong>
                  <p className="muted compact">{stock ? money(r.priceCents) + ' each' : r.date}</p>
                  {r.notes && <p className="compact">{r.notes}</p>}
                </div>
                <div>
                  {stock ? (
                    <strong className={r.quantity < 3 ? 'ct-low' : ''}>
                      {r.quantity ? r.quantity + ' in stock' : 'Sold out'}
                    </strong>
                  ) : ads ? (
                    <>
                      {money(r.costCents)} · {r.leads} leads
                      <p className="muted compact">
                        {r.impressions} impressions · {r.clicks} clicks
                      </p>
                    </>
                  ) : competition ? (
                    <>
                      {r.rating.toFixed(1)} ★ · {r.reviews} reviews
                      {prev && (
                        <p className="muted compact">
                          Since {prev.date} · {(r.rating - prev.rating).toFixed(1)} stars ·{' '}
                          {r.reviews - prev.reviews} reviews
                        </p>
                      )}
                    </>
                  ) : (
                    r.quantity + ' requested'
                  )}
                </div>
                <button type="button" className="text-button" onClick={() => setEdit(r)}>
                  Edit
                </button>
              </div>
            );
          })}
          {!rows.length && <p className="muted">{all.length ? 'No matching records.' : 'No entries yet.'}</p>}
        </>
      )}
      {edit && (
        <Editor
          kind={kind}
          row={edit._id ? edit : null}
          onClose={() => setEdit(null)}
          onError={onError}
          onDone={() => {
            setEdit(null);
            read.reload();
          }}
        />
      )}
    </section>
  );
}
export function Inventory(props) {
  const [kind, choose] = useState('stock');
  return (
    <>
      <div className="range-control source-control">
        {['stock', 'request'].map((k) => (
          <button key={k} aria-pressed={kind === k} onClick={() => choose(k)}>
            {headings[k]}
          </button>
        ))}
      </div>
      <Records key={kind} kind={kind} {...props} />
    </>
  );
}
export function Performance({ onError, version }) {
  const [month, change] = useState(today().slice(0, 7)),
    [annual, year] = useState(false),
    [error, show] = useState('');
  const period = annual ? month.slice(0, 4) : month;
  const read = useData(api.performance, period, onError, version);
  const d = read.data;
  async function save(ext) {
    show('');
    try {
      await download(d, ext);
    } catch {
      show('Download failed. Try again.');
    }
  }
  return (
    <section className="ct-panel">
      <div className="ct-split">
        <h2>Recorded receipts</h2>
        <div className="range-control">
          {['Month', 'Year'].map((l, i) => (
            <button key={l} aria-pressed={annual === !!i} onClick={() => year(!!i)}>
              {l}
            </button>
          ))}
        </div>
      </div>
      <div className="ct-split">
        {annual ? (
          <select
            aria-label="Report year"
            value={period}
            onChange={(e) => change(e.target.value + month.slice(4))}
          >
            {Array.from({ length: +today().slice(0, 4) - 2004 }, (_, i) => (
              <option key={i}>{+today().slice(0, 4) - i}</option>
            ))}
          </select>
        ) : (
          <input
            aria-label="Report month"
            type="month"
            min="2005-01"
            max={today().slice(0, 7)}
            value={month}
            onChange={(e) => {
              if (e.target.value) change(e.target.value);
            }}
          />
        )}
        {d && (
          <div className="ct-split">
            <button className="secondary" onClick={() => save('csv')}>
              CSV
            </button>
            <button className="secondary" onClick={() => save('xlsx')}>
              Excel
            </button>
          </div>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      <p className="muted compact">
        Chicago time · Latest revision of each receipt. Only issued receipts are included. These totals cannot
        measure overall shop sales.
      </p>
      {!d ? (
        <Busy read={read} />
      ) : (
        <>
          <Metrics
            items={[
              ['Recorded total', money(d.totalCents)],
              ['Receipts', d.count],
              ['Average', d.count ? money(d.averageCents) : null],
              ['Tires listed', d.tires],
            ]}
          />
          <details className="ct-disclose">
            <summary>Repeat phone numbers</summary>
            <p>
              {d.returning} returning phone numbers · {d.identified} receipts with a usable phone
            </p>
            <p className="muted compact">
              A return means the same phone number appeared on an earlier receipt. Unclassified past items
              count toward receipt totals only.
            </p>
          </details>
          <details className="ct-disclose">
            <summary>Service mix</summary>
            <Grid
              caption="Service mix"
              headers={['Service', 'Units', 'Total']}
              rows={d.services.map((r) => [r.label, r.quantity, money(r.totalCents)])}
            />
          </details>
          <details className="ct-disclose">
            <summary>Sizes requested and receipted</summary>
            <h3>Sizes requested</h3>
            <Grid
              caption="Sizes requested"
              headers={['Size', 'Requested']}
              rows={d.requests.map((r) => [r.label, r.quantity])}
            />
            <h3>Sizes on receipts</h3>
            <Grid
              caption="Sizes on receipts"
              headers={['Size', 'On receipts']}
              rows={d.sizes.map((r) => [r.label, r.quantity])}
            />
          </details>
          <details className="ct-disclose">
            <summary>{annual ? 'Monthly' : 'Daily'} totals</summary>
            <Grid
              caption="Recorded receipt totals"
              headers={['Period', 'Receipts', 'Total']}
              rows={d.periods
                .filter((r) => r.label <= today())
                .map((r) => [r.label, r.count, money(r.totalCents)])}
            />
          </details>
        </>
      )}{' '}
    </section>
  );
}
