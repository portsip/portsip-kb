import {wrap} from 'comlink';
import {searchResultLimits} from '@easyops-cn/docusaurus-search-local/dist/client/client/utils/proxiedGeneratedConstants';

let catalogPromise;
let worker;
let sequence = 0;
function catalog() {
  if (!catalogPromise) {
    catalogPromise = fetch('/search-catalog-v1.json').then(async response => {
      if (!response.ok) throw new Error('Search catalog unavailable');
      const data = await response.json();
      if (!data.titles?.length || !data.dictionary) throw new Error('Invalid search catalog');
      return data;
    }).catch(error => {
      catalogPromise = undefined;
      throw error;
    });
  }
  return catalogPromise;
}

export async function fetchIndexesByWorker() {
  // Don't block the input on a network request. A failed warmup can be retried.
  void catalog().catch(() => {});
}

function titleMatches(titles, input, limit) {
  const query = input.toLowerCase().trim();
  const tokens = [...new Set(query.split(/\s+/))];
  const matches = [];
  for (const document of titles) {
    const title = document.t.toLowerCase();
    const position = tokens.map(token => [title.indexOf(token), token.length]);
    if (position.some(([offset]) => offset < 0)) continue;
    const score = (title === query ? 4 : title.startsWith(query) ? 3 :
      title.includes(query) ? 2 : 1) + 1 / title.length;
    matches.push({type: 0, document, tokens, score, metadata: {title: {t: {position}}}});
  }
  return matches.sort((a, b) => b.score - a.score).slice(0, limit);
}

export async function searchByWorker(baseUrl, context, input, limit) {
  const suggestions = limit === searchResultLimits;
  const request = suggestions ? ++sequence : 0;
  if (!input.trim()) return [];
  try {
    const data = await catalog();
    const hits = titleMatches(data.titles, input, limit);
    // "See all results" also searches headings, descriptions and article text.
    if (suggestions && hits.length) return hits;
    if (suggestions) {
      await new Promise(resolve => setTimeout(resolve, 180));
      if (sequence !== request) return [];
    }
    if (!worker) {
      const api = wrap(new Worker(new URL('./full.worker.js', import.meta.url)));
      worker = api.init(data).then(() => api);
    }
    const more = await (await worker).search(input, limit);
    const first = new Set(hits.map(hit => hit.document.i));
    return [...hits, ...more.filter(hit => !first.has(hit.document.i))].slice(0, limit);
  } catch (error) {
    // A legacy server or an old tab missing a shard can still use the original
    // complete, independently generated EasyOps index.
    worker = undefined;
    console.warn('Falling back to the complete search index', error);
    const legacy = await import('@easyops-cn/docusaurus-search-local/dist/client/client/theme/searchByWorker');
    return legacy.searchByWorker(baseUrl, context, input, limit);
  }
}
