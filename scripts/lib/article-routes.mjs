import assert from 'node:assert/strict';

// Use the docs plugin's published routes as the independent source of truth.
// It has already resolved slugs, IDs, draft status and the owning sidebar.
export function publishedArticles({built, migrated, preserved, redirects, sidebars}) {
  const byId = new Map(built.map(doc => [doc.id, doc]));
  assert.equal(byId.size, built.length, 'Duplicate documentation IDs');
  for (const row of migrated) {
    const id = row.dest.replace(/^docs\//, '').replace(/\.mdx?$/, '');
    const doc = byId.get(id);
    assert.ok(doc && !doc.unlisted, 'Missing migrated guide ' + row.dest);
    assert.equal(doc.path, row.path, 'Changed legacy URL for ' + row.dest);
    assert.equal(doc.sidebar, row.sidebar, 'Changed legacy sidebar for ' + row.dest);
    byId.delete(id);
  }

  const aliases = new Set(redirects.exactRedirects.map(r => r.from.toLowerCase()));
  const retired = new RegExp(redirects.retiredApiPrefixRegex);
  const canonical = new Set(preserved);
  const added = [];
  for (const {id, path, sidebar, unlisted} of byId.values()) {
    assert.ok(!unlisted, id + ' is unlisted. Use draft: true to keep a page out of the release.');
    assert.ok(Object.hasOwn(sidebars, sidebar), id + ' needs a visible documentation sidebar');
    assert.ok(/^\/[A-Za-z0-9_~-][A-Za-z0-9._~-]*(?:\/[A-Za-z0-9_~-][A-Za-z0-9._~-]*)*$/.test(path),
      id + ' needs a URL-safe slug without a trailing slash: ' + path);
    assert.ok(!canonical.has(path), 'Duplicate canonical URL ' + path);
    assert.ok(!aliases.has(path.toLowerCase()) && !retired.test(path) &&
      !/^\/(?:assets|img|openapi|vendor|search|404)(?:\/|$)/.test(path) &&
      !/^\/development-portsip\/rest-apis\/version-[^/]+(?:\/|$)/.test(path) &&
      !/^\/(?:index|robots\.txt|sitemap(?:-pages)?\.xml|release-meta\.json)$/.test(path) &&
      !/\.html$/i.test(path), 'Reserved or redirected URL ' + path);
    canonical.add(path);
    added.push({path, sidebar, owner: 'docs', line: id});
  }
  return {added, canonical};
}

export function checkSitemap(locations, base, canonical) {
  const listed = new Set(locations);
  assert.equal(listed.size, locations.length, 'Duplicate sitemap URLs');
  for (const path of canonical) assert.ok(listed.has(base + path), 'Missing sitemap entry ' + path);
  for (const url of listed) {
    assert.ok(url.startsWith(base + '/') && canonical.has(url.slice(base.length)),
      'Unexpected sitemap URL ' + url);
  }
}
