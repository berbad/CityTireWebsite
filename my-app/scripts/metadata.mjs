import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { routes, canonical } from '../src/services.mjs';
const template = await readFile('build/index.html', 'utf8');
const escape = (s) => s.replaceAll('&', '&amp;').replaceAll('"', '&quot;');
await mkdir('build/meta', { recursive: true });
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
    'build/' + (path === '/' ? 'index' : 'meta/' + path.slice(1).replaceAll('/', '-')) + '.html',
    html,
  );
}
await writeFile(
  'build/sitemap.xml',
  '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
    Object.keys(routes)
      .map((p) => '<url><loc>' + canonical + p + '</loc></url>')
      .join('') +
    '</urlset>',
);
