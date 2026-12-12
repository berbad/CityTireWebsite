import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { routes, canonical } from '../src/services.mjs';
import { createServer } from 'vite';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom';

const output = process.argv[2] || 'build';
const template = await readFile(output + '/index.html', 'utf8');
const escape = (s) => s.replaceAll('&', '&amp;').replaceAll('"', '&quot;');
await mkdir(output + '/meta', { recursive: true });
// Keep the SPA entry separate for private routes. Only the homepage gets shop HTML.
await writeFile(output + '/meta/app.html', template.replace('index, follow', 'noindex'));
const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false, watch: null } });
let home;
try {
  const { default: App } = await server.ssrLoadModule('/src/App.jsx');
  home = renderToString(React.createElement(StaticRouter, {location:'/'}, React.createElement(App)));
} finally {
  await server.close();
}
for (const [path, [title, description]] of Object.entries(routes)) {
  const href = canonical + path;
  const html = template
    .replace(/<title>.*?<\/title>/, '<title>' + escape(title) + '</title>')
    .replace(
      /(<meta\s+(?:name="description"|property="og:description")\s+content=")[^"]+/,
      (_, prefix) => prefix + escape(description),
    )
    .replace(/(property="og:description"\s+content=")[^"]+/, (_, p) => p + escape(description))
    .replace(/(property="og:title"\s+content=")[^"]+/, (_, p) => p + escape(title))
    .replace(/(property="og:url"\s+content=")[^"]+/, (_, p) => p + href)
    .replace(/(rel="canonical" href=")[^"]+/, (_, p) => p + href)
    .replace('You need to enable JavaScript to run this app.', escape(description) + ' Call (773) 271-6009.');
  await writeFile(
    output + '/' + (path === '/' ? 'index' : 'meta/' + path.slice(1).replaceAll('/', '-')) + '.html',
    path === '/' ? html.replace(/^[ \t]*<noscript>[^<]*<\/noscript>\r?\n/m, '')
      .replace('<div id="root"></div>', () => '<div id="root" data-page="home">' + home + '</div>') : html,
  );
}
await writeFile(
  output + '/sitemap.xml',
  '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
    Object.keys(routes)
      .map((p) => '<url><loc>' + canonical + p + '</loc></url>')
      .join('') +
    '</urlset>',
);
