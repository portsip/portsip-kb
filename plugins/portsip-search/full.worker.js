import {expose} from 'comlink';
import lunr from 'lunr';
import {tokenize} from '@easyops-cn/docusaurus-search-local/dist/client/client/utils/tokenize';
import {smartQueries} from '@easyops-cn/docusaurus-search-local/dist/client/client/utils/smartQueries';
import {sortSearchResults} from '@easyops-cn/docusaurus-search-local/dist/client/client/utils/sortSearchResults';
import {processTreeStatusOfSearchResults} from '@easyops-cn/docusaurus-search-local/dist/client/client/utils/processTreeStatusOfSearchResults';

const cache = new Map();
const pipeline = lunr.Pipeline.load(['stemmer']);
let pages, dictionary, vocabulary;
function load(hash) {
  if (!/^[0-9a-f]{24}$/.test(hash)) throw new Error('Bad search asset');
  if (!cache.has(hash)) {
    cache.set(hash, fetch(`/assets/search/${hash}.json`).then(response => {
      if (!response.ok) throw new Error(`Search asset HTTP ${response.status}`);
      return response.json();
    }).catch(error => {
      cache.delete(hash);
      throw error;
    }));
  }
  return cache.get(hash);
}

async function lookup(ranges, key) {
  const [, hash] = ranges.findLast(([first]) => first <= key);
  const pack = await load(hash);
  if (!Object.hasOwn(pack, key)) throw new Error('Incomplete search shard');
  return pack[key];
}

// Resolve the theme's exact, prefix and typo-tolerant clauses locally. An
// unknown required term eliminates this variant without downloading postings.
function expand(terms) {
  const query = new lunr.Query(['t']);
  for (const {value, wildcard, presence, editDistance} of terms) {
    query.term(value, {wildcard, presence, ...(editDistance ? {editDistance} : {})});
  }
  return query.clauses.map(clause => pipeline.runString(clause.term).flatMap(term =>
    vocabulary.intersect(lunr.TokenSet.fromClause({...clause, term})).toArray(),
  ));
}

async function candidates(groups) {
  // The corpus has just one indexed field. Intersect required clauses and
  // accumulate the original Lunr weights and highlight positions for matches.
  const lists = await Promise.all(groups.map(group => Promise.all(group.map(async word =>
    [word, await lookup(dictionary.terms, word)],
  ))));
  let matches;
  for (const list of lists) {
    const next = new Map();
    for (const [word, entries] of list) {
      for (const [type, id, weight, position] of entries) {
        const key = type + '/' + id;
        if (matches && !matches.has(key)) continue;
        const hit = next.get(key) || matches?.get(key) ||
          {type, id, score: 0, metadata: Object.create(null)};
        if (!hit.metadata[word]) {
          hit.metadata[word] = {t: {position}};
          hit.score += weight;
        }
        next.set(key, hit);
      }
    }
    matches = next;
    if (!matches.size) break;
  }
  return [...matches.values()].sort((a, b) => a.type - b.type || b.score - a.score);
}

expose({
  async init({titles, dictionary: hash}) {
    pages = new Map(titles.map(page => [page.i, page]));
    dictionary = await load(hash);
    vocabulary = lunr.TokenSet.fromArray(dictionary.words);
  },
  async search(input, limit) {
    const raw = tokenize(input, ['en']);
    if (!raw.length) return [];
    const queries = smartQueries(raw, []);
    for (const {term, tokens} of queries) {
      const groups = expand(term);
      if (!groups.length || groups.some(group => !group.length)) continue;
      // Do not fan out to the entire corpus on a one-letter wildcard.
      if (groups.some(group => group.length > 128)) continue;
      const hits = await candidates(groups);
      if (!hits.length) continue;
      const seen = new Set();
      const best = hits.filter(({id}) => !seen.has(id) && seen.add(id)).slice(0, limit);
      const results = await Promise.all(best.map(async ({type, id, ...match}) => {
        const document = type ? await lookup(dictionary.documents[type], id) : pages.get(id);
        const page = type ? pages.get(document.p) : undefined;
        if (page) document.u = page.u;
        return {type, document, page, tokens, ...match};
      }));
      sortSearchResults(results);
      processTreeStatusOfSearchResults(results);
      return results;
    }
    return [];
  },
});
