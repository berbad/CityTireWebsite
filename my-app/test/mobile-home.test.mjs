import test, { before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { createServer } from 'vite';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter, StaticRouter } from 'react-router-dom';

const dom = new JSDOM('<body></body>', {url: 'http://localhost/'});
for (const name of ['window', 'document', 'HTMLElement', 'Node', 'MutationObserver']) globalThis[name] = dom.window[name];
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.fetch = async () => Response.json({rating:null});
window.matchMedia = () => ({matches:true, addEventListener(){}, removeEventListener(){}});
const observers = [];
globalThis.IntersectionObserver = window.IntersectionObserver = class {
  constructor(cb) { this.cb = cb; this.targets = []; observers.push(this); }
  observe(target) { this.targets.push(target); }
  disconnect() { this.targets = []; }
};
let app, server, render, cleanup, act, fireEvent;
before(async () => {
  ({render,cleanup,act,fireEvent} = await import('@testing-library/react'));
  server = await createServer({server:{middlewareMode:true,hmr:false,ws:false}});
  app = (await server.ssrLoadModule('/src/App.jsx')).default;
});
afterEach(() => {cleanup(); observers.length = 0;});
after(async () => {await server.close();dom.window.close()});

test('both static home entries include one primary pair, with no fixed bar or outdated open status', () => {
  for (const location of ['/', '/home']) {
    const html=renderToString(React.createElement(StaticRouter,{location},React.createElement(app)));
    assert.match(html, /data-shop-actions="hero"/);
    assert.match(html, /What our customers say/);
    assert.doesNotMatch(html, /data-placement="sticky"|Open now|Closed · Opens/);
  }
});

test('the fixed bar only appears past the introduction with no other call buttons visible', () => {
  const v=render(React.createElement(MemoryRouter,null,React.createElement(app)));
  const hero=v.container.querySelector('[data-shop-actions="hero"]');
  const observer=observers.find(o=>o.targets.includes(hero));
  const update=(target,isIntersecting,bottom)=>act(()=>observer.cb([{target,isIntersecting,boundingClientRect:{bottom}}]));
  const bar=()=>v.container.querySelector('[data-placement="sticky"]');
  assert.equal(bar(),null);
  update(hero,false,800);
  assert.equal(bar(),null);
  update(hero,false,62);
  assert.equal(bar().querySelectorAll('a').length,2);
  for (const target of observer.targets.filter(t=>t!==hero)) {
    update(target,true,400);
    assert.equal(bar(),null);
    update(target,false,-50);
    assert.ok(bar());
  }
  update(hero,true,245);
  assert.equal(bar(),null);
  v.unmount();
  assert.deepEqual(observer.targets,[]);
});

test('reviews have one accessible list, real source attribution and reduced-motion playback controls', () => {
  const v=render(React.createElement(MemoryRouter,null,React.createElement(app)));
  const strip=v.getByRole('region',{name:'Selected reviews'});
  assert.equal(v.getAllByRole('img',{name:'5 out of 5 stars'}).length,4);
  assert.match(v.getByRole('link',{name:/Unilocal/}).href,/unilocal.net\/united-states\/chicago\/city-tire-repair-shop/);
  fireEvent.click(v.getByRole('button',{name:'Play reviews'}));
  assert.ok(v.getByRole('button',{name:'Pause reviews'}));
  fireEvent.pointerDown(strip);
  assert.ok(v.getByRole('button',{name:'Play reviews'}));
});
