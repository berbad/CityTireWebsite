import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import React from 'react';
import axios from 'axios';
import { createServer } from 'vite';

test('contact submission preserves input on failure and sends only the form fields on retry', async t => {
  const dom = new JSDOM('<body></body>', { url: 'https://www.citytireshop.com/contact' });
  for (const key of ['window', 'document', 'HTMLElement', 'Node', 'MutationObserver']) {
    globalThis[key] = dom.window[key];
  }
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const { render, cleanup, fireEvent } = await import('@testing-library/react');
  const server = await createServer({
    server: { middlewareMode: true, hmr: false, ws: false },
    define: { __SHOP_PREVIEW__: false },
  });
  const original = axios.defaults.adapter;
  t.after(async () => {
    axios.defaults.adapter = original;
    cleanup();
    await server.close();
    dom.window.close();
  });
  const requests = [];
  axios.defaults.adapter = async config => {
    requests.push({ url: config.url, method: config.method, data: JSON.parse(config.data) });
    if (requests.length === 1) throw new Error('Simulated offline submission');
    return { status: 200, data: {}, headers: {}, config };
  };
  const { default: Contact } = await server.ssrLoadModule('/src/pages/Contact.jsx');
  const view = render(React.createElement(Contact));
  const form = view.container.querySelector('form');
  const data = { name: 'Test', email: 'test@example.com', phone: '', message: 'Tires & wheels?' };
  for (const [name, value] of Object.entries(data)) {
    fireEvent.change(form.elements.namedItem(name), { target: { value } });
  }
  fireEvent.submit(form);
  await view.findByText(/Something went wrong/);
  assert.equal(form.elements.namedItem('message').value, data.message);
  fireEvent.submit(form);
  await view.findByText(/Thank you!/);
  assert.equal(form.elements.namedItem('message').value, '');
  const expected = { url: 'https://formspree.io/f/xeojyjve', method: 'post', data };
  assert.deepEqual(requests, [expected, expected]);
});
