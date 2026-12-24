// Derive a small title catalog and independently cacheable slices from the
// exact index verified by verify-migration. Keep the latter for old clients.
import {createHash} from 'node:crypto';
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import assert from 'node:assert/strict';

const source = JSON.parse(readFileSync('build/search-index.json', 'utf8'));
const dir = 'build/assets/search';
mkdirSync(dir, {recursive: true});
let count = 0;
function asset(data) {
  const json = JSON.stringify(data);
  const hash = createHash('sha256').update(json).digest('hex').slice(0, 24);
  writeFileSync(`${dir}/${hash}.json`, json);
  count++;
  return hash;
}

// Sorted ranges let a query fetch just the postings and the snippets it uses.
// Never split the positions for a single term or an individual document.
function pack(rows, maxBytes) {
  const ranges = [];
  let group = [], bytes = 0;
  function flush() {
    if (group.length) ranges.push([group[0][0], asset(Object.fromEntries(group))]);
    group = [];
    bytes = 0;
  }
  for (const row of rows) {
    const size = Buffer.byteLength(JSON.stringify(row));
    if (bytes + size > maxBytes) flush();
    group.push(row);
    bytes += size;
  }
  flush();
  return ranges;
}

const titles = source[0].documents;
const pages = new Set(titles.map(({i}) => i));
const postings = new Map();
const documents = source.map(({documents, index}, type) => {
  assert.deepEqual(index.fields, ['t']);
  assert.deepEqual(index.pipeline, ['stemmer']);
  const ids = new Set(documents.map(({i}) => i));
  assert.equal(ids.size, documents.length);
  const vectors = new Map();
  for (const [field, values] of index.fieldVectors) {
    const weights = new Map();
    for (let i = 0; i < values.length; i += 2) weights.set(values[i], values[i + 1]);
    vectors.set(Number(field.slice(2)), weights);
  }
  for (const [term, {_index, t}] of index.invertedIndex) {
    if (!postings.has(term)) postings.set(term, []);
    const rows = postings.get(term);
    for (const [ref, {position}] of Object.entries(t)) {
      const id = Number(ref);
      const weight = vectors.get(id)?.get(_index);
      assert(ids.has(id) && Number.isFinite(weight) && position.length);
      rows.push([type, id, weight, position]);
    }
  }
  if (!type) return []; // Already present in the catalog.
  const rows = documents.map(({u, ...doc}) => {
    assert(pages.has(doc.p));
    return [doc.i, doc];
  });
  return pack(rows.sort(([a], [b]) => a - b), 16 * 1024);
});
const words = [...postings.keys()].sort();
const terms = pack(words.map(word => [word, postings.get(word)]), 48 * 1024);
const dictionary = asset({words, terms, documents});
const catalog = JSON.stringify({titles, dictionary});
const gzipBytes = gzipSync(catalog, {level: 5}).length;
assert(gzipBytes <= 48 * 1024, 'Compressed title catalog exceeds the 48 KiB budget');
writeFileSync('build/search-catalog-v1.json', catalog);
console.log('Search assets', {titles: titles.length, gzipBytes, terms: words.length, files: count});
