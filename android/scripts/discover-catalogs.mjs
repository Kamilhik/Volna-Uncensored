import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { core } from '../../uncensored/vendor/runtime.js';
const forks = JSON.parse(await readFile('.research/uncensored/data-forks.json', 'utf8'));
const repos = [...new Set(['Hazzz895/FckCensorData', 'fcensor-data/FkCensorData', 'seuyh/FckCensorDataAdditional', ...forks.map(r => r.full_name)])];
await mkdir('.research/uncensored/discovery', { recursive: true });
const pending = repos.flatMap(repo => ['README.md', 'list_v2.json', 'list.json'].map(file => ({ repo, file })));
const results = [];
await Promise.all(Array.from({ length: 4 }, async () => {
  for (;;) {
    const item = pending.shift(); if (!item) break;
    const url = `https://raw.githubusercontent.com/${item.repo}/main/${item.file}`;
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(20000), credentials: 'omit', redirect: 'error' });
      if (!response.ok) continue;
      const body = await response.text();
      if (body.length > 4 * 1024 * 1024) throw Error('Oversize manifest');
      await writeFile(`.research/uncensored/discovery/${item.repo.replace('/', '--')}--${item.file}`, body);
      const names = item.file.endsWith('.md') ? [...core.markdownNames(body)] : [];
      const matches = names.filter(([, t]) => /кооператив|лебединое|noize|нойз|монеточка/i.test(t.title + ' ' + t.artists));
      const literalMatches = [...body.matchAll(/.{0,100}(?:Кооператив|Лебединое|Noize MC|Монеточка).{0,180}/gi)].slice(0, 30).map(m => m[0]);
      results.push({ ...item, bytes: body.length, matches, literalMatches });
    } catch (error) { results.push({ ...item, error: String(error.message) }); }
  }
}));
await writeFile('.research/uncensored/discovery/report.json', JSON.stringify(results, null, 2));
console.log(JSON.stringify(results.filter(r => r.matches?.length || r.literalMatches?.length || r.error), null, 2));
