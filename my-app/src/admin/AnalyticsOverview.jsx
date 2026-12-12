import React, { useMemo, useState } from 'react';
import Icon from './Icon';
import Overview, { OverviewPanel, useOverviewData } from './Overview';
import { loadWebsite, WEBSITE_OPTIONS } from './websiteSource.mjs';
import { buildOverview } from './analytics.mjs';
import { Actions } from './Insights';

function Dashboard({ onError, now, websiteLoad, children }) {
  const [range, setRange] = useState('30d');
  const [detail, open] = useState(null);
  const resource = useOverviewData({ load: websiteLoad, source: 'website', onError, now });
  const view = useMemo(
    () => buildOverview(resource.data, range, 'previous', resource.date, WEBSITE_OPTIONS),
    [resource.data, resource.date, range],
  );
  const [metric, choose] = useState(null);
  function toggle(k) {
    choose(null);
    open(detail === k ? null : k);
  }
  return (
    <>
      <Actions {...{ range, setRange, view, resource, metric, choose, onError }} detail={detail} open={open} />
      <div className="ct-links">
        {['website', 'google'].map((k) => {
          const expanded = detail === k,
            website = k === 'website',
            label = website ? 'Website' : 'Google profile';
          return (
            <section key={k}>
              <h2>
                <button
                  type="button"
                  aria-label={label}
                  aria-expanded={expanded}
                  aria-controls={expanded ? 'detail-' + k : undefined}
                  className="ct-row"
                  onClick={() => toggle(k)}
                >
                  <Icon name={website ? 'website' : 'pin'} />
                  <span>
                    {label}
                    <small>{website ? 'Traffic trends and sources' : 'Search, Maps and reviews'}</small>
                  </span>
                  <Icon name="arrow" />
                </button>
              </h2>
              {expanded && (
                <div className="ct-expanded" id={'detail-' + k}>
                  {website ? (
                    <OverviewPanel
                      source="website"
                      resource={resource}
                      range={range}
                      setRange={setRange}
                      sharedView={view}
                    />
                  ) : (
                    <Overview source="google" onError={onError} now={now} />
                  )}
                  <button
                    className="secondary"
                    type="button"
                    onClick={(e) => {
                      e.currentTarget.closest('section').querySelector('h2 button').focus();
                      open(null);
                    }}
                  >
                    Close details
                  </button>
                </div>
              )}
            </section>
          );
        })}
        {children}
      </div>
    </>
  );
}

export default function AnalyticsOverview({
  collapsible = false,
  onError,
  now,
  websiteLoad = loadWebsite,
  children,
}) {
  const [source, setSource] = useState('website');
  if (collapsible) return <Dashboard {...{ onError, now, websiteLoad }}>{children}</Dashboard>;
  return (
    <>
      <div className="source-control range-control" role="group" aria-label="Analytics source">
        <button aria-pressed={source === 'website'} onClick={() => setSource('website')}>
          Website
        </button>
        <button aria-pressed={source === 'google'} onClick={() => setSource('google')}>
          Google profile
        </button>
      </div>
      <Overview
        key={source}
        source={source}
        onError={onError}
        now={now}
        {...(source === 'website' ? { load: websiteLoad } : {})}
      />
    </>
  );
}
