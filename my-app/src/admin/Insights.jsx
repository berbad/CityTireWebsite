import React, { useState, useEffect } from 'react';
import { api } from './api';
import Icon from './Icon';
import { formatDate, formatPeriod, WEBSITE_RANGES } from './analytics.mjs';
import './shop.css';
const noop = () => {};
export function useData(load, key, onError = noop, version = 0) {
  const [state, set] = useState({}),
    [tick, reload] = useState(0);
  useEffect(() => {
    let active = true;
    set({ loading: true });
    Promise.resolve()
      .then(() => load(key))
      .then((data) => {
        if (active) set({ data, key, version });
      })
      .catch((e) => {
        if (active) {
          set({ error: e.message });
          onError(e);
        }
      });
    return () => {
      active = false;
    };
  }, [load, key, onError, tick, version]);
  const current = state.data && (state.key !== key || state.version !== version) ? { loading: true } : state;
  return { ...current, reload: () => reload((t) => t + 1) };
}
export function Busy({ read }) {
  return read.error ? (
    <div className="notice error" role="alert">
      {read.error}{' '}
      <button type="button" className="text-button" onClick={read.reload}>
        Retry
      </button>
    </div>
  ) : (
    <p role="status" className="muted">
      Loading…
    </p>
  );
}
export function Metrics({ items }) {
  return (
    <div className="ct-metrics">
      {items.map(([label, value]) => (
        <div key={label}>
          <span>{label}</span>
          <strong>{value ?? '—'}</strong>
        </div>
      ))}
    </div>
  );
}
export function Grid({ headers, rows, caption }) {
  return rows.length ? (
    <div className="ct-grid">
      <table aria-label={caption}>
        <thead>
          <tr>
            {headers.map((h) => (
              <th key={h} scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((x, j) =>
                j ? (
                  <td key={j}>{x}</td>
                ) : (
                  <th key={j} scope="row">
                    {x}
                  </th>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <p className="muted compact">No records for this period.</p>
  );
}
export const pageName = (p) =>
  p === '/'
    ? 'Home'
    : p
        .replace('/services/', '')
        .replace(/^\//, '')
        .replaceAll('-', ' ')
        .replace(/^\w/, (s) => s.toUpperCase());
export function Segments({ snapshot, period, stat, onShow28 }) {
  const [key, setKey] = useState('all');
  const s = snapshot?.segments;
  if (!s)
    return snapshot?.segmentError ? (
      <p className="notice">Traffic breakdown is delayed. Daily totals are separate.</p>
    ) : null;
  if (s.start !== period.start || s.end !== period.end) {
    if (s.end !== period.end || !onShow28) return null;
    return (
      <button type="button" className="text-button" onClick={onShow28}>
        Show 28 days for traffic by page
      </button>
    );
  }
  if (
    snapshot.segmentError ||
    !stat.complete ||
    s.groups.all.flatMap(Object.values).reduce((n, v) => n + v, 0) !== stat.total
  )
    return <p className="notice">Traffic breakdown is delayed.</p>;
  const [first, next] = s.groups[key],
    rows = [...new Set([...Object.keys(first), ...Object.keys(next)])]
      .map((k) => [pageName(k), first[k] || 0, next[k] || 0])
      .sort((a, b) => b[1] + b[2] - a[1] - a[2]);
  const sum = (vals) => Object.values(vals).reduce((a, b) => a + b, 0);
  const label = { all: 'All views', us: 'U.S. views', mobile: 'Mobile views', google: 'From google.com' };
  return (
    <section className="ct-section">
      <h3>Traffic by page</h3>
      <p className="muted compact">
        {formatDate(s.start)} – {formatDate(s.end)} · UTC · Two 14-day periods
      </p>
      {(snapshot.segmentError || snapshot.status !== 'connected') && (
        <p className="notice">Last saved breakdown. Refresh is delayed.</p>
      )}
      <div className="ct-metrics" role="group" aria-label="Traffic segment">
        {Object.entries(label).map(([k, name]) => (
          <button type="button" key={k} aria-pressed={k === key} onClick={() => setKey(k)}>
            <span>{name}</span>
            <strong>{s.groups[k].reduce((v, x) => v + sum(x), 0)}</strong>
          </button>
        ))}
      </div>
      <Grid
        caption={label[key]}
        headers={['Page', 'First 14d', 'Last 14d', 'Change']}
        rows={[...rows, ['Total', sum(first), sum(next)]].map(([p, a, b]) => [
          p,
          a,
          b,
          snapshot.segmentError || snapshot.status !== 'connected' ? '—' : (b > a ? '+' : '') + (b - a),
        ])}
      />
      <p className="muted compact">
        Segments overlap. Google referrals include links outside your Business Profile.
      </p>
    </section>
  );
}
const labels = {
  page: 'Pages & services',
  weekday: 'Day of week',
  hour: 'Hour of day',
  source: 'Source',
  device: 'Screen size',
  placement: 'Button location',
};
export function Actions({ onError, range, setRange, view, resource, detail, open, metric, choose }) {
  const [dimension, select] = useState('page');
  const { start, end } = view.current;
  const read = useData(api.actions, 'start=' + start + '&end=' + end, onError, resource.refresh);
  const data = read.data;
  const first = Date.parse(data?.first);
  const tracked = first < Date.parse(end) + 86400000;
  const partial = tracked && first > Date.parse(start);
  const stat = view.metrics.pageviews;
  const headings = { call: 'Call taps', directions: 'Direction taps', form: 'Forms sent' };
  const rows = Object.entries(data?.[dimension] || {}).sort(
    (a, b) => b[1][metric] - a[1][metric] || a[0].localeCompare(b[0]),
  );
  const peak = rows[0]?.[1]?.[metric];
  const name = (k) =>
    dimension === 'page' ? pageName(k) : dimension === 'hour' ? (+k % 12 || 12) + (+k < 12 ? 'AM' : 'PM') : k;
  function tile(key, label, value) {
    const views = key === 'view';
    const expanded = views ? detail === 'website' : metric === key;
    const count = Number.isSafeInteger(value) && value >= 0 ? value.toLocaleString('en-US') : null;
    const incomplete = views ? !stat.complete : partial;
    return (
      <button
        type="button"
        key={key}
        aria-label={label + ' ' + (count ?? 'Unavailable') + (incomplete && count ? ' Partial' : '')}
        aria-expanded={expanded}
        aria-controls={expanded ? (views ? 'detail-website' : 'ct-breakdown') : undefined}
        onClick={() => {
          choose(views || expanded ? null : key);
          open(views && !expanded ? 'website' : null);
        }}
      >
        <span>{label}</span>
        <strong>{count ?? '—'}</strong>
        <Icon name="arrow" />
      </button>
    );
  }
  return (
    <section className="ct-panel ct-activity" aria-label="Customer activity">
      <div className="ct-split">
        <h2>Website activity</h2>
        <select aria-label="Activity period" value={range} onChange={(e) => setRange(e.target.value)}>
          {WEBSITE_RANGES.map((r) => (
            <option key={r.key} value={r.key}>
              Last {r.label}
            </option>
          ))}
        </select>
      </div>
      <p className="muted compact">{formatPeriod(view.current)} · UTC</p>
      <div className="ct-stats" role="group" aria-label="View activity details">
        {tile('view', 'Page views', stat.total)}
        {Object.entries(headings).map(([k, label]) => tile(k, label, tracked ? data?.total?.[k] : null))}
      </div>
      {resource.error || view.stale ? (
        <p className="notice">
          Page views {stat.total === null ? 'unavailable' : 'delayed'}.{' '}
          <button type="button" className="text-button" onClick={() => resource.setRefresh((n) => n + 1)}>
            Retry
          </button>
        </p>
      ) : (
        !stat.complete &&
        !resource.loading && (
          <p className="muted compact">
            {stat.total === null
              ? 'No page view data for these dates.'
              : 'Page views cover ' + stat.count + ' of ' + stat.expected + ' days.'}
          </p>
        )
      )}
      {read.error ? (
        <Busy read={read} />
      ) : (
        data &&
        (!tracked || partial) && (
          <p className="muted compact">
            {Number.isFinite(first)
              ? 'Tap and form tracking started ' +
                formatDate(data.first.slice(0, 10)) +
                ' at ' +
                new Date(first).toISOString().slice(11, 16) +
                ' UTC.'
              : 'No tracking history for taps and forms yet.'}
            {partial ? ' Only activity since then is shown.' : ' No data for these dates.'}
          </p>
        )
      )}
      {metric && (
        <div id="ct-breakdown" className="ct-breakdown">
          <div className="ct-split">
            <select
              aria-label="Break down customer activity"
              value={dimension}
              onChange={(e) => select(e.target.value)}
            >
              {Object.entries(labels).map(([k, label]) => (
                <option value={k} key={k}>
                  {label}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="text-button"
              onClick={(e) => {
                e.currentTarget.closest('section').querySelector('button[aria-expanded=true]').focus();
                choose(null);
              }}
            >
              Close details
            </button>
          </div>
          {tracked ? (
            <>
              <p className="muted compact">
                By {headings[metric].toLowerCase()}
                {['hour', 'weekday'].includes(dimension) ? ' · Chicago time' : ''}
              </p>
              <Grid
                caption={labels[dimension]}
                headers={['Breakdown', 'Calls', 'Maps', 'Forms']}
                rows={rows.map(([k, c]) => [
                  <span className="ct-line">
                    {name(k)}
                    <i style={{ width: (peak ? (100 * c[metric]) / peak : 0) + '%' }} />
                  </span>,
                  ...Object.keys(headings).map((h) => (h === metric ? <strong>{c[h]}</strong> : c[h])),
                ])}
              />
            </>
          ) : (
            !read.error && (
              <p className="muted compact">{data ? 'No recorded coverage for these dates.' : 'Loading…'}</p>
            )
          )}
          <details>
            <summary>How to read these numbers</summary>
            <p className="compact muted">
              Calls and Maps count taps. Forms count successful submissions. Browser events may repeat or be
              blocked. Screen size uses a 768 px breakpoint. Source is the entry channel for this page session.
            </p>
          </details>
        </div>
      )}
    </section>
  );
}
export function GoogleStatus({ onError }) {
  const read = useData(api.google, null, onError),
    g = read.data;
  return (
    <section className="google-settings">
      <h2>Google Business Profile</h2>
      {!g ? (
        <Busy read={read} />
      ) : (
        <>
          <p>
            {g.status === 'connected'
              ? 'Connected'
              : g.status === 'waiting'
                ? 'Waiting for the first scheduled sync'
                : g.status === 'not_connected'
                  ? 'Not connected. Approval status is unknown.'
                  : g.reason === 'quota'
                    ? 'Quota unavailable. Check Google Cloud quotas.'
                    : g.reason === 'access_required'
                      ? 'Check Google authorization and profile access.'
                      : 'Google update delayed.'}
          </p>
          <p className="muted">
            Last successful update ·{' '}
            {g.lastSuccessfulAt
              ? new Date(g.lastSuccessfulAt).toLocaleString('en-US', { timeZone: 'America/Chicago' }) +
                ' Chicago time'
              : 'None yet'}
          </p>
          {g.reviewReason && (
            <p className="notice">Review totals unavailable. Check access to the reviews API.</p>
          )}
          <a
            className="text-button"
            href="https://console.cloud.google.com/apis/dashboard"
            target="_blank"
            rel="noreferrer"
          >
            Check API quotas in Google Cloud ↗
          </a>
        </>
      )}
    </section>
  );
}
export function Warnings({ onError }) {
  const site = useData(api.health, null, onError);
  const warnings = [];
  const sync = site.data?.sync;
  if (sync?.errors?.length)
    warnings.push('Last sync flagged ' + sync.errors.map((s) => s.replaceAll('_', ' ')).join(', ') + '.');
  if (site.data?.status === 'delayed' || site.data?.lastError) warnings.push('Website updates need attention.');
  if (site.data?.segmentError) warnings.push('The latest traffic breakdown did not update.');
  if (site.data?.status === 'connected' && Date.now() - Date.parse(site.data.lastSuccessfulAt) > 36 * 3600000)
    warnings.push('The daily website update is overdue.');
  for (const [name, date] of [
    ['Website', site.data?.tokenExpiresAt],
    ['Weekly report', site.data?.reportExpiry],
  ]) {
    if (date && Date.parse(date) - Date.now() < 30 * 86400000)
      warnings.push(
        name +
          ' credential ' +
          (Date.now() >= Date.parse(date) ? 'expired' : 'expires') +
          ' ' +
          formatDate(date.slice(0, 10)) +
          ' UTC.',
      );
  }
  if (site.error) return <p className="notice">Could not check connection health.</p>;
  return warnings.length ? (
    <div role="status" className="notice">
      {[...new Set(warnings)].map((v) => (
        <p key={v}>{v}</p>
      ))}
    </div>
  ) : null;
}
