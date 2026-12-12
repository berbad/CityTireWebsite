import React, { useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import { api } from './api';
import { Grid, useData } from './Insights';
import {
  googleWeek,
  STATUS_LABELS,
  effortLabel,
  reportDate,
  factValue,
  evidenceReason,
  reportTimestamp,
  reportIssue,
} from './growthReports.mjs';
import './growthReports.css';
const noop = () => {};
async function loadLatest() {
  const health = await api.growthHealth();
  return { health, report: health.latestReportId ? await api.growthReport(health.latestReportId) : null };
}
function useRead(load, onError, key) {
  const [value, setValue] = useState(null),
    [error, setError] = useState(''),
    [loading, setLoading] = useState(true),
    [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.resolve()
      .then(() => load(key))
      .then((data) => {
        if (active) {
          setValue(data);
          setError('');
        }
      })
      .catch((problem) => {
        if (active) {
          setError(problem.message);
          onError(problem);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [load, onError, key, refresh]);
  return { value, setValue, error, setError, loading, refresh: () => setRefresh((n) => n + 1) };
}
function Facts({ report, brief = false }) {
  return (
    <div className="growth-facts">
      {(report.evidence?.facts || []).slice(0, brief ? 4 : undefined).map((fact) => (
        <div key={fact.id}>
          <span>{fact.label}</span>
          <strong>{factValue(fact)}</strong>
          {fact.start && (
            <small>
              {reportDate(fact.start)} – {reportDate(fact.end)} · UTC
            </small>
          )}
        </div>
      ))}
    </div>
  );
}
function ReportSummary({ report }) {
  return (
    <>
      {report.kind === 'insufficient_evidence' ? (
        <>
          <h3>Not enough evidence yet</h3>
          <p>{evidenceReason(report.evidence?.reason)}</p>
        </>
      ) : report.recommendation ? (
        <>
          <p className="growth-eyebrow">This week’s priority · AI suggestion</p>
          <h3>{report.recommendation.title}</h3>
          <p className="muted">
            {effortLabel(report.recommendation.effort)} · {STATUS_LABELS[report.recommendation.status]}
          </p>
        </>
      ) : (
        <>
          <h3>No new recommendation</h3>
          <p>
            {report.analysis?.abstentionReason ||
              'The available evidence does not support a useful new action.'}
          </p>
        </>
      )}
    </>
  );
}
export function GrowthReportCard({
  compact = false,
  load = loadLatest,
  onOpen = noop,
  onHistory = noop,
  onError = noop,
}) {
  const read = useRead(load, onError);
  const { health, report } = read.value || {};
  if (compact) {
    const delayed = ['delayed', 'unavailable', 'budget_limited'].includes(health?.current?.status);
    const summary = read.error
      ? 'Could not load the report. Try again.'
      : read.loading
        ? 'Loading…'
        : delayed
          ? reportIssue(health)
          : report?.recommendation?.title ||
            (report
              ? 'Week of ' + reportDate(report.id)
              : health?.enabled
                ? 'Waiting for the first report'
                : 'View report history');
    return (
      <section className="ct-week">
        <h2 aria-label="Weekly growth report">
          <button
            className="ct-row"
            type="button"
            onClick={() => (read.error ? read.refresh() : report ? onOpen(report.id) : onHistory())}
          >
            <Icon name="reports" />
            <span>
              Weekly growth report<small>{summary}</small>
            </span>
            <Icon name="arrow" />
          </button>
        </h2>
      </section>
    );
  }
  return (
    <section className="growth-panel" aria-label="Weekly growth report">
      <div className="growth-heading">
        <div>
          <h2>Weekly growth report</h2>
          <p className="muted">One useful action, when the evidence supports it.</p>
        </div>
        {report && <span className="status-badge">Week of {reportDate(report.id)}</span>}
      </div>
      {read.error && (
        <p className="notice error" role="alert">
          {read.error} Your last retrieved report is still shown, if available.
        </p>
      )}
      {health && ['delayed', 'unavailable', 'budget_limited'].includes(health.current?.status) && (
        <p className="notice">{reportIssue(health)}</p>
      )}
      {report ? (
        <>
          <Facts report={report} brief />
          <ReportSummary report={report} />
        </>
      ) : (
        <p role={read.loading ? 'status' : undefined}>
          {read.loading
            ? 'Loading your saved report…'
            : health?.enabled
              ? 'No report yet. Reports run Monday at 9:00 a.m. Chicago time. A comparison needs two complete weeks of data.'
              : 'Weekly reports are not connected yet.'}
        </p>
      )}
      <div className="growth-actions">
        {report && (
          <button className="primary" onClick={() => onOpen(report.id)}>
            Open report
          </button>
        )}
        <button className="secondary" onClick={onHistory}>
          Report history
        </button>
        <button className="text-button" disabled={read.loading} onClick={read.refresh}>
          {read.loading ? 'Refreshing…' : 'Refresh report'}
        </button>
      </div>
      <p className="growth-footnote">Refresh reads the saved report. It does not generate a new AI report.</p>
    </section>
  );
}
function ProfileWeek({ week, onError }) {
  const read = useData(api.google, null, onError);
  if (!read.data?.rows?.length) return null;
  const previous = googleWeek(read.data.rows, week.previousStart, week.previousEnd);
  const current = googleWeek(read.data.rows, week.start, week.end);
  const labels = {
    maps: 'Maps impressions',
    search: 'Search impressions',
    calls: 'Call clicks',
    directions: 'Direction requests',
    website: 'Website clicks',
  };
  return (
    <section className="growth-section">
      <h3>Google Business Profile</h3>
      <p className="muted compact">
        Chicago dates · {reportDate(week.start)} – {reportDate(week.end)} ·{' '}
        {read.data.status === 'connected' ? 'Latest available numbers' : 'Last saved data, update delayed'}
      </p>
      <Grid
        caption="Google performance for the report week"
        headers={['Metric', 'Prior week', 'Report week']}
        rows={Object.entries(labels).map(([key, label]) => [
          label,
          previous[key] ?? '—',
          current[key] ?? '—',
        ])}
      />
      <p className="growth-footnote">
        Missing days leave a dash. This comparison updates separately and stays out of the saved AI report.
      </p>
    </section>
  );
}
export function GrowthReportDetail({
  id,
  load = api.growthReport,
  save = api.growthStatus,
  onBack = noop,
  onError = noop,
}) {
  const read = useRead(load, onError, id);
  const report = read.value;
  const [draftStatus, setChoice] = useState(null),
    [saving, setSaving] = useState(false),
    [saved, setSaved] = useState(false);
  const mutation = useRef(null),
    alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  // Derive the initial choice synchronously so an effect cannot overwrite a quick edit.
  const choice = draftStatus ?? report?.recommendation?.status ?? 'not_started';
  function confirmStatus(next) {
    read.setValue(next);
    setChoice(null);
    mutation.current = null;
  }
  async function submit(event) {
    event.preventDefault();
    if (saving || !report?.recommendation) return;
    setSaving(true);
    setSaved(false);
    read.setError('');
    const body = mutation.current || {
      status: choice,
      version: report.version,
      idempotencyKey: crypto.randomUUID(),
    };
    mutation.current = body;
    try {
      const next = await save(id, body);
      if (alive.current) {
        confirmStatus(next);
        setSaved(true);
      }
    } catch (problem) {
      if (!alive.current) return;
      read.setError(problem.message);
      onError(problem);
      if (problem.status === 409) {
        try {
          const next = await load(id);
          if (alive.current) {
            confirmStatus(next);
            read.setError('This status changed elsewhere. The latest saved status is shown.');
          }
        } catch (reloadError) {
          if (alive.current) {
            read.setError(reloadError.message);
            onError(reloadError);
          }
        }
      }
    } finally {
      if (alive.current) setSaving(false);
    }
  }
  return (
    <>
      <button className="text-button back-button" onClick={onBack}>
        ← Report history
      </button>
      <article className="growth-panel">
        {read.loading && !report && <p role="status">Loading report…</p>}
        {read.error && (
          <p className="notice error" role="alert">
            {read.error}
          </p>
        )}
        {!report && !read.loading && (
          <button className="secondary" onClick={read.refresh}>
            Try again
          </button>
        )}
        {report && (
          <>
            <h2>Week of {reportDate(report.id)}</h2>
            <p className="muted">
              Website data: {reportDate(report.week.start)} – {reportDate(report.week.end)} · UTC
            </p>
            <p className="muted compact">
              Retrieved {reportTimestamp(report.evidence?.source?.lastSuccessfulAt)} · Generated{' '}
              {reportTimestamp(report.createdAt)}
            </p>
            <section className="growth-section">
              <h3>Verified facts</h3>
              <Facts report={report} />
              <p className="growth-footnote">
                Sources include Vercel Web Analytics and recorded website actions. A change in page views does
                not prove a change in customers or sales.
              </p>
            </section>
            <ProfileWeek week={report.week} onError={onError} />
            {report.analysis?.interpretation && (
              <section className="growth-section">
                <h3>Possible explanation · AI</h3>
                <p>{report.analysis.interpretation.text}</p>
                <p className="growth-footnote">Other explanations are possible.</p>
              </section>
            )}
            <section className="growth-section">
              <ReportSummary report={report} />
              {report.recommendation && (
                <>
                  <ol>
                    {report.recommendation.steps.map((step, index) => (
                      <li key={index}>{step}</li>
                    ))}
                  </ol>
                  <form className="growth-status" onSubmit={submit}>
                    <label>
                      Recommendation status
                      <select
                        value={choice}
                        disabled={saving}
                        onChange={(event) => {
                          setChoice(event.target.value);
                          mutation.current = null;
                          setSaved(false);
                        }}
                      >
                        {Object.entries(STATUS_LABELS).map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <span className="status-badge">{STATUS_LABELS[report.recommendation.status]}</span>
                    <button
                      className="secondary"
                      disabled={saving || choice === report.recommendation.status}
                    >
                      {saving ? 'Saving…' : 'Save status'}
                    </button>
                  </form>
                  {saved && <p role="status">Status saved.</p>}
                </>
              )}
            </section>
            <section className="growth-section">
              <h3>What this report cannot tell us</h3>
              <ul>
                {report.evidence?.limitations?.map((item, index) => (
                  <li key={index}>{item}</li>
                ))}
              </ul>
            </section>
            {report.recommendation && (
              <section className="growth-section">
                <h3>Status history</h3>
                {report.statusHistory?.length ? (
                  <ol>
                    {report.statusHistory.map((event, index) => (
                      <li key={index}>
                        <span>
                          {STATUS_LABELS[event.from]} → {STATUS_LABELS[event.to]}
                        </span>
                        <small className="growth-event-date">
                          {new Date(event.at).toLocaleString('en-US', { timeZone: 'America/Chicago' })}{' '}
                          Chicago time
                        </small>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="muted">No status changes yet.</p>
                )}
              </section>
            )}
            <p className="growth-footnote">
              The report stays as originally written. Status changes are recorded separately.
            </p>
          </>
        )}
      </article>
    </>
  );
}
export function GrowthReportHistory({
  load = api.growthReports,
  onOpen = noop,
  onBack = noop,
  onError = noop,
}) {
  const [page, setPage] = useState({ items: [], nextCursor: null }),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(''),
    [retry, setRetry] = useState(0);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    let active = true;
    setLoading(true);
    Promise.resolve()
      .then(() => load())
      .then((data) => {
        if (active) {
          setPage(data);
          setError('');
        }
      })
      .catch((problem) => {
        if (active) {
          setError(problem.message);
          onError(problem);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      alive.current = false;
    };
  }, [load, onError, retry]);
  async function more() {
    if (loading) return;
    setLoading(true);
    try {
      const data = await load(page.nextCursor);
      if (alive.current) {
        setPage((prior) => ({
          items: [...new Map([...prior.items, ...data.items].map((item) => [item.id, item])).values()],
          nextCursor: data.nextCursor,
        }));
        setError('');
      }
    } catch (problem) {
      if (alive.current) {
        setError(problem.message);
        onError(problem);
      }
    } finally {
      if (alive.current) setLoading(false);
    }
  }
  return (
    <>
      <button className="text-button back-button" onClick={onBack}>
        ← Overview
      </button>
      <section className="growth-panel">
        <h2>Report history</h2>
        <p className="muted">Past reports and the progress of each recommendation.</p>
        {error && (
          <p className="notice error" role="alert">
            {error}
          </p>
        )}
        {!page.items.length ? (
          <p>{loading ? 'Loading history…' : 'No reports have been saved yet.'}</p>
        ) : (
          <div className="growth-history">
            {page.items.map((report) => (
              <button className="receipt-row" key={report.id} onClick={() => onOpen(report.id)}>
                <span className="receipt-row-copy">
                  <strong>Week of {reportDate(report.id)}</strong>
                  <span>
                    {report.recommendation?.title ||
                      (report.kind === 'insufficient_evidence'
                        ? 'Not enough evidence yet'
                        : 'No new recommendation')}
                  </span>
                  {report.recommendation && <small>{STATUS_LABELS[report.recommendation.status]}</small>}
                </span>
                <span aria-hidden="true">→</span>
              </button>
            ))}
          </div>
        )}
        {page.nextCursor && (
          <button className="secondary load-more" disabled={loading} onClick={more}>
            {loading ? 'Loading…' : 'Older reports'}
          </button>
        )}
        {error && !page.items.length && (
          <button className="secondary" onClick={() => setRetry((n) => n + 1)}>
            Try again
          </button>
        )}
      </section>
    </>
  );
}
export function GrowthReportConnection({ load = api.growthHealth, onError = noop }) {
  const read = useRead(load, onError),
    health = read.value;
  return (
    <section className="growth-connection">
      <h2>Weekly AI reports</h2>
      {read.error && <p role="alert">{read.error}</p>}
      {health ? (
        <>
          <p>
            {health.connection === 'needs_attention'
              ? 'Connection needs attention'
              : health.enabled
                ? health.testedAt
                  ? 'Connection tested'
                  : 'Configured; connection not tested'
                : 'Not connected'}{' '}
            · Monday at 9:00 a.m. Chicago time. A temporary failure can retry Tuesday.
          </p>
          {['delayed', 'unavailable', 'budget_limited'].includes(health.current?.status) && (
            <p className="notice">{reportIssue(health)}</p>
          )}
          <p className="muted">
            Last connection test: {reportTimestamp(health.testedAt)}
            <br />
            Last report attempt: {reportTimestamp(health.current?.lastAttemptAt)}
          </p>
          <p>
            {Number(health.budget?.reservedUsd || 0).toLocaleString('en-US', {
              style: 'currency',
              currency: 'USD',
            })}{' '}
            of $5.00 reserved this month.
          </p>
          <p className="muted">
            Reservations include uncertain requests and connection tests, so this may exceed actual AI
            charges. The limit applies to this report feature only.
          </p>
          <p className="muted">
            OpenAI receives summarized website metrics and prior recommendation topics and statuses. Business
            Profile and customer details stay out of AI reports.
          </p>
        </>
      ) : (
        <p>Checking report connection…</p>
      )}
      <button className="secondary" disabled={read.loading} onClick={read.refresh}>
        Refresh connection
      </button>
    </section>
  );
}
