// Format imported GitBook markers once, while compiling the Markdown tree.
// Never run a text replacement over HTML, URLs, commands or highlighted code.
const markers = new Map([
  ['❗', 'important'], ['⚠', 'warning'], ['❌', 'failed'],
  ['✅', 'success'], ['✔', 'success'], ['💡', 'tip'], ['📌', 'note'],
]);
// Capture the full Unicode code point (including non-BMP pins and bulbs)
// separately from the optional emoji presentation selector.
const sign = new RegExp('([' + [...markers.keys()].join('') + '])\\uFE0F?', 'gu');
const leadingSign = new RegExp('^' + sign.source, 'u');
const literal = new Set(['pre', 'code', 'kbd', 'samp', 'script', 'style', 'svg', 'textarea']);

function symbol(kind) {
  return {
    type: 'element', tagName: 'span',
    properties: {
      className: ['kb-symbol', 'kb-' + kind],
      role: 'img', ariaLabel: kind[0].toUpperCase() + kind.slice(1),
    },
    children: [],
  };
}

function decorateText(text) {
  const parts = [];
  let offset = 0;
  for (const match of text.matchAll(sign)) {
    if (match.index > offset) parts.push({type: 'text', value: text.slice(offset, match.index)});
    parts.push(symbol(markers.get(match[1])));
    offset = match.index + match[0].length;
  }
  if (offset < text.length) parts.push({type: 'text', value: text.slice(offset)});
  return parts;
}

function decorateQuote(node) {
  const first = node.children.find(n => n.type === 'element');
  if (!first || !/^(p|h[2-6])$/.test(first.tagName)) return;
  const head = first.children[0];
  const prefix = head?.type === 'text' && leadingSign.exec(head.value);
  const marker = prefix && markers.get(prefix[1]);
  const label = head?.tagName === 'strong' && head.children[0]?.value;
  // A word in running prose is not a status. Only accept a complete, bold label.
  const kind = marker || (label && /^(note|info|important|warning|caution|danger|failed|error|tip|success)\s*:?$/i
    .exec(label.trim())?.[1].toLowerCase());
  if (!kind) return;
  if (marker) {
    head.value = head.value.slice(prefix[0].length).trimStart();
    if (!head.value) first.children.shift();
  }
  node.properties.className = [...(node.properties.className || []), 'kb-callout', 'kb-' + kind];
  const icon = symbol(kind);
  if (!marker) icon.properties = {className: icon.properties.className, ariaHidden: 'true'};
  node.children.unshift(icon);
}

function visit(node) {
  if (!node.children || literal.has(node.tagName) || literal.has(node.name)) return;
  if (node.tagName === 'blockquote') decorateQuote(node);
  node.children = node.children.flatMap(child => {
    if (child.type === 'text' && child.value.search(sign) !== -1) return decorateText(child.value);
    visit(child);
    // Keep native table semantics. Only the wrapper scrolls on narrow screens.
    if (child.tagName === 'table' || child.name === 'table') {
      return {type: 'element', tagName: 'div', properties: {className: ['kb-table']}, children: [child]};
    }
    return child;
  });
}

module.exports = function docSignals() {
  return visit;
};
