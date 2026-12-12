import React, { useEffect, useState } from 'react';

export default function MobileCallButton({ home }) {
  const [visible, setVisible] = useState(!home);
  useEffect(() => {
    if (!home) return;
    const hero = document.querySelector('[data-shop-actions="hero"]');
    if (!hero) return;
    const other = [...document.querySelectorAll('[data-shop-actions]')].filter((node) => node !== hero);
    const mobile = window.matchMedia('(max-width: 767px)');
    let observer;
    function update() {
      observer?.disconnect();
      setVisible(false);
      if (!mobile.matches || !window.IntersectionObserver) return;
      let pastHero = false;
      const inView = new Set();
      // A button below the fold on a short phone hasn't been scrolled past yet.
      observer = new IntersectionObserver((entries) => {
        for (const entry of entries) {
          if (entry.target === hero) {
            pastHero = !entry.isIntersecting && entry.boundingClientRect.bottom <= 64;
          } else if (entry.isIntersecting) inView.add(entry.target);
          else inView.delete(entry.target);
        }
        setVisible(pastHero && inView.size === 0);
      }, { rootMargin: '-64px 0px 0px 0px' });
      observer.observe(hero);
      other.forEach((node) => observer.observe(node));
    }
    update();
    mobile.addEventListener('change', update);
    return () => {
      observer?.disconnect();
      mobile.removeEventListener('change', update);
    };
  }, [home]);

  if (!visible) return null;
  return (
    <div data-placement="sticky" className="shop-bar md:hidden">
      <a href="tel:7732716009">Call shop</a>
      <a href="https://maps.google.com/?q=City+Tire+Repair+Shop+5112+N+Lincoln+Ave+Chicago+IL" target="_blank" rel="noopener noreferrer">Get directions</a>
    </div>
  );
}
