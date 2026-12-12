import { Inventory, Records, Performance } from './Shop';
import { Actions, Warnings, GoogleStatus } from './Insights';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { api } from './api';
import { newDraft } from './format';
import Icon from './Icon';
import Dialog from './Dialog';
import LoginPanel from './LoginPanel';
import ReceiptSheet from './ReceiptSheet';
import ReceiptHistory from './ReceiptHistory';
import ReceiptDetail from './ReceiptDetail';
import AnalyticsOverview from './AnalyticsOverview';
import WebsiteConnection from './WebsiteConnection';
import {
  GrowthReportCard,
  GrowthReportDetail,
  GrowthReportHistory,
  GrowthReportConnection,
} from './GrowthReports.jsx';
import './admin.css';
import './dashboard.css';
const sections = ['Overview', 'Inventory', 'Reports', 'Competitors', 'Marketing', 'Receipts', 'Settings'];
export default function AdminShell() {
  const navigate = useNavigate();
  const location = useLocation();
  const active = location.pathname.split('/')[2] || 'overview';
  const [session, setSession] = useState(undefined);
  const [error, setError] = useState('');
  const [menu, setMenu] = useState(false);
  const [draft, setDraft] = useState(null);
  const [selected, setSelected] = useState(null);
  const [refresh, setRefresh] = useState(0);
  const [checking, setChecking] = useState(0);
  const [loggingOut, setLoggingOut] = useState(false);
  const urls = useRef(new Set());
  const onError = useCallback((problem) => {
    if (problem.status === 401) {
      setSession(null);
      setMenu(false);
    }
  }, []);
  useEffect(() => {
    let active = true;
    api
      .session()
      .then((result) => {
        if (active) {
          setSession(result);
          setError('');
        }
      })
      .catch((problem) => {
        if (active) {
          if (problem.status === 401) setSession(null);
          else setError(problem.message);
        }
      });
    return () => {
      active = false;
    };
  }, [checking]);
  useEffect(
    () => () => {
      urls.current.forEach((url) => URL.revokeObjectURL(url));
    },
    [],
  );
  async function exportPdf(receipt, tab) {
    const blob = await api.pdf(receipt.id, receipt.revision);
    const url = URL.createObjectURL(blob);
    urls.current.add(url);
    if (tab && !tab.closed) tab.location.replace(url);
    const file = new File([blob], `${receipt.number}-v${receipt.revision}.pdf`, { type: 'application/pdf' });
    return {
      url,
      share: navigator.canShare?.({ files: [file] })
        ? async () => {
            try {
              await navigator.share({ files: [file], title: 'City Tire receipt' });
            } catch (problem) {
              if (problem.name !== 'AbortError')
                setError('Sharing could not open. Use Open PDF to download or share.');
            }
          }
        : null,
    };
  }
  function changeSection(section) {
    window.scrollTo(0, 0);
    navigate(section === 'Overview' ? '/admin' : `/admin/${section.toLowerCase()}`);
    setSelected(null);
    setMenu(false);
    setError('');
  }
  async function logout() {
    if (loggingOut) return;
    if (draft?.dirty && !window.confirm('Discard the unsaved receipt and sign out?')) return;
    setLoggingOut(true);
    try {
      await api.logout();
      setSession(null);
      setDraft(null);
      setSelected(null);
      urls.current.forEach((url) => URL.revokeObjectURL(url));
      urls.current.clear();
      navigate('/login');
    } catch (problem) {
      setError(problem.message);
      onError(problem);
    } finally {
      setLoggingOut(false);
    }
  }
  if (session === undefined)
    return (
      <div className="admin-root">
        <main className="admin-loading">
          <span className="brand-mark">CT</span>
          {error ? (
            <>
              <p role="alert">{error}</p>
              <button className="secondary" onClick={() => setChecking((n) => n + 1)}>
                Try again
              </button>
            </>
          ) : (
            <p role="status">Checking your access…</p>
          )}
        </main>
      </div>
    );
  if (session === null)
    return (
      <div className="admin-root">
        <LoginPanel
          expired={Boolean(draft)}
          onSuccess={(result) => {
            setSession(result);
            setError('');
            if (location.pathname === '/login') navigate('/admin', { replace: true });
          }}
        />
      </div>
    );
  const title =
    active === 'performance'
      ? 'Receipt totals'
      : active === 'reports'
        ? 'Weekly reports'
        : sections.find((section) => section.toLowerCase() === active) || 'Overview';
  return (
    <div className="admin-root">
      <header className="admin-header">
        <a
          className="admin-brand"
          href="/admin"
          onClick={(event) => {
            event.preventDefault();
            changeSection('Overview');
          }}
        >
          <img className="brand-mark" src="/o.jpg" alt="" />
          <span>
            City Tire<span className="brand-sub">Repair Shop</span>
          </span>
        </a>
        <nav className="ct-shortcuts" aria-label="Shop sections">
          {sections.slice(0, 3).map((section) => (
            <a
              key={section}
              href={section === 'Overview' ? '/admin' : '/admin/' + section.toLowerCase()}
              aria-current={active === section.toLowerCase() ? 'page' : undefined}
              onClick={(event) => {
                if (!event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey) {
                  event.preventDefault();
                  changeSection(section);
                }
              }}
            >
              {section}
            </a>
          ))}
        </nav>
        <button
          className="icon-button"
          aria-label="Open menu"
          aria-expanded={menu}
          onClick={() => setMenu(true)}
        >
          <Icon name="menu" />
        </button>
      </header>
      <main className={active === 'overview' ? 'admin-content ct-overview' : 'admin-content'}>
        {active !== 'overview' && active !== 'reports' && (
          <button
            className="text-button ct-back"
            onClick={() => changeSection(active === 'performance' ? 'Receipts' : 'Overview')}
          >
            <Icon name="back" />
            {active === 'performance' ? 'Receipts' : 'Overview'}
          </button>
        )}
        <div className="page-heading">
          <div>
            <h1>{title}</h1>
            {active === 'overview' && (
              <p className="muted">
                {new Date().toLocaleDateString('en-US', {
                  timeZone: 'America/Chicago',
                  weekday: 'long',
                  month: 'long',
                  day: 'numeric',
                })}
              </p>
            )}
          </div>
          {active === 'receipts' && (
            <button className="primary new-receipt" onClick={() => setDraft(newDraft())}>
              <Icon name="plus" />
              New Receipt
            </button>
          )}
        </div>
        {error && (
          <p className="notice error" role="alert">
            {error}
          </p>
        )}
        {active === 'performance' ? (
          <Performance version={refresh} onError={onError} />
        ) : active === 'inventory' ? (
          <Inventory version={refresh} onError={onError} />
        ) : active === 'reports' ? (
          location.pathname.split('/')[3] ? (
            <GrowthReportDetail
              key={location.pathname}
              id={location.pathname.split('/')[3]}
              onBack={() => navigate('/admin/reports')}
              onError={onError}
            />
          ) : (
            <GrowthReportHistory
              onOpen={(id) => navigate(`/admin/reports/${id}`)}
              onBack={() => navigate('/admin')}
              onError={onError}
            />
          )
        ) : active === 'receipts' ? (
          selected ? (
            <ReceiptDetail
              id={selected}
              refresh={refresh}
              onBack={() => setSelected(null)}
              onEdit={(receipt) => setDraft(newDraft(receipt))}
              onError={onError}
              exportPdf={exportPdf}
            />
          ) : (
            <>
              <ReceiptHistory refresh={refresh} onOpen={setSelected} onError={onError} />
              <button className="text-button" onClick={() => changeSection('Performance')}>
                Receipt totals &amp; exports <Icon name="arrow" />
              </button>
            </>
          )
        ) : active === 'settings' ? (
          <section className="settings-panel">
            <h2>Your account</h2>
            <p className="account-email">{session.user.email}</p>
            <p className="muted">
              You’ll be signed out after 30 minutes without a request, or after 12 hours. Unsaved receipt
              details stay in this tab if you need to sign in again.
            </p>
            <button className="secondary" onClick={logout} disabled={loggingOut}>
              {loggingOut ? 'Signing out…' : 'Sign out'}
            </button>
            <WebsiteConnection onError={onError} />
            <GrowthReportConnection onError={onError} />
            <GoogleStatus onError={onError} />
            <Warnings onError={onError} />
          </section>
        ) : active === 'marketing' || active === 'competitors' ? (
          <Records key={active} kind={active === 'marketing' ? 'campaign' : 'competitor'} onError={onError} />
        ) : (
          <>
            <Warnings onError={onError} />
            <Actions onError={onError} />
            <div className="ct-links">
              <AnalyticsOverview collapsible onError={onError} />
              <GrowthReportCard
                compact
                onOpen={(id) => navigate(`/admin/reports/${id}`)}
                onHistory={() => changeSection('Reports')}
                onError={onError}
              />
            </div>
          </>
        )}
      </main>
      {menu && (
        <Dialog title="Your shop" navigation onClose={() => setMenu(false)}>
          <nav aria-label="Admin navigation">
            {sections.map((section) => (
              <button
                key={section}
                aria-current={active === section.toLowerCase() ? 'page' : undefined}
                onClick={() => changeSection(section)}
              >
                <Icon name={section.toLowerCase()} />
                {section}
                <Icon name="arrow" />
              </button>
            ))}
          </nav>
          <div className="menu-footer">
            <a href="/">Visit shop website</a>
            <button className="secondary" onClick={logout} disabled={loggingOut}>
              Sign out
            </button>
          </div>
        </Dialog>
      )}
      {draft && (
        <ReceiptSheet
          draft={draft}
          setDraft={setDraft}
          onClose={() => setDraft(null)}
          onSaved={() => setRefresh((n) => n + 1)}
          onSessionExpired={() => setSession(null)}
          exportPdf={exportPdf}
        />
      )}
    </div>
  );
}
