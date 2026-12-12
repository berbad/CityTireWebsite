import React, { useEffect, useRef, useState } from 'react';

// Short excerpts from individual 5/5 reviews for 5112 N Lincoln Ave.
// The separate Google rating endpoint doesn't provide individual reviews.
const listing = 'https://unilocal.net/united-states/chicago/city-tire-repair-shop';
const highlights = [
  ['Dana', 'Superhuman speed, great service and reasonable price.'],
  ['Eden', 'Friendly, helpful, affordable.'],
  ['Noel', 'He gives you what you need honestly!'],
  ['Shawn', 'Friendly service. Quick & efficient'],
];

function ReviewList({ copy = false }) {
  return (
    <ul className="review-list" aria-hidden={copy || undefined}>
      {highlights.map(([name, text]) => (
        <li key={name}>
          <div className="review-byline">
            <svg viewBox="0 0 96 16" width="88" height="16" role="img" aria-label="5 out of 5 stars">
              {[0, 20, 40, 60, 80].map((x) => (
                <path key={x} transform={`translate(${x} 0)`} fill="currentColor"
                  d="M8 .4 10.35 5.2 15.7 6 11.84 9.75 12.75 15.1 8 12.58 3.25 15.1 4.16 9.75 .3 6 5.65 5.2Z" />
              ))}
            </svg>
            <span>{name}</span>
          </div>
          <blockquote>“{text}”</blockquote>
        </li>
      ))}
    </ul>
  );
}

export default function ReviewStrip() {
  const rail = useRef(null);
  const holds = useRef(new Set());
  const [held, setHeld] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(true);
  const [visible, setVisible] = useState(false);

  function hold(key, active) {
    if (active) holds.current.add(key);
    else holds.current.delete(key);
    setHeld(holds.current.size > 0);
  }
  function startPress(event) {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    hold(event.pointerId, true);
  }
  function endPress(event) {
    hold(event.pointerId, false);
  }
  function endTouch(event) {
    // Native scrolling can cancel a pointer before the finger actually lifts.
    const remaining = Array.from(event.touches).some(touch => event.currentTarget.contains(touch.target));
    hold('touch', remaining);
  }

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReducedMotion(preference.matches);
    const clear = () => { holds.current.clear(); setHeld(false); };
    sync();
    preference.addEventListener('change', sync);
    window.addEventListener('blur', clear);
    document.addEventListener('visibilitychange', clear);
    const observer = window.IntersectionObserver && new IntersectionObserver(([entry]) => {
      setVisible(entry.isIntersecting);
    });
    if (observer) observer.observe(rail.current);
    else setVisible(true);
    return () => {
      preference.removeEventListener('change', sync);
      window.removeEventListener('blur', clear);
      document.removeEventListener('visibilitychange', clear);
      observer?.disconnect();
    };
  }, []);

  useEffect(() => {
    if (held || reducedMotion || !visible) return;
    const node = rail.current;
    let last, frame;
    let x = node.scrollLeft;
    let width = node.firstElementChild.getBoundingClientRect().width;
    const resize = () => {
      width = node.firstElementChild.getBoundingClientRect().width;
      x = node.scrollLeft;
    };
    const size = window.ResizeObserver && new ResizeObserver(resize);
    size?.observe(node.firstElementChild);
    function advance(now) {
      // Use elapsed time, including on 120 Hz phones. Never catch up after a background tab.
      if (last && width) {
        x = (x + Math.min(64, now - last) * 0.029) % width;
        node.scrollLeft = x;
      }
      last = now;
      frame = requestAnimationFrame(advance);
    }
    frame = requestAnimationFrame(advance);
    return () => { cancelAnimationFrame(frame); size?.disconnect(); };
  }, [held, reducedMotion, visible]);

  return (
    <section className="reviews" aria-labelledby="review-heading">
      <div className="reviews-inner">
        <div className="reviews-heading">
          <h2 id="review-heading">What our customers say</h2>
          <a href={listing} target="_blank" rel="noopener noreferrer">
            Five-star reviews on Unilocal
            <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none"
              stroke="currentColor" strokeWidth="1.6"><path d="M3 13 13 3M4 3h9v9" /></svg>
          </a>
        </div>
        <div className="review-window" ref={rail} role="region" aria-label="Selected reviews" tabIndex={0}
          aria-description="Hold a finger or the space bar to pause. Release to resume."
          onPointerDown={startPress}
          onPointerUp={endPress}
          onPointerCancel={endPress}
          onLostPointerCapture={endPress}
          onTouchStart={() => hold('touch', true)}
          onTouchEnd={endTouch}
          onTouchCancel={endTouch}
          onKeyDown={event => {
            if (event.key === ' ') { event.preventDefault(); hold('space', true); }
          }}
          onKeyUp={event => { if (event.key === ' ') hold('space', false); }}
          onBlur={() => hold('space', false)}>
          <ReviewList />
          <ReviewList copy />
        </div>
      </div>
    </section>
  );
}
