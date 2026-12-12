import React, { useState } from 'react';
import Icon from './Icon';
import Overview from './Overview';
import { loadWebsite } from './websiteSource.mjs';
export default function AnalyticsOverview({ collapsible = false, onError, now, websiteLoad = loadWebsite }) {
  const [source, setSource] = useState('website');
  const [detail, open] = useState(null);
  if (collapsible)
    return (
      <>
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
                  onClick={() => open(expanded ? null : k)}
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
                  <Overview
                    source={k}
                    onError={onError}
                    now={now}
                    {...(website ? { load: websiteLoad } : {})}
                  />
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
      </>
    );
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
