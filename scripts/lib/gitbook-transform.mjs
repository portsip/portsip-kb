import fs from 'node:fs';
import path from 'node:path';
import yaml from 'js-yaml';

// These legacy screenshots include token fields or live-looking SIP destinations.
// Reference the maintained diagrams before copying any legacy bytes into static/.
export const PUBLIC_FIGURES = new Map([
  ['im_server_update_address_new_token.png', {
    src: '/img/pbx-guide/installation/generate-im-token.svg',
    alt: 'Select the default IM server and generate a token',
  }],
  ['im_server_update_address.png', {
    src: '/img/pbx-guide/installation/verify-im-address.svg',
    alt: 'Verify the IM server address in the PBX web portal after startup',
  }],
  ['cdr-3.png', {
    src: '/img/pbx-guide/cdr/call-stages.svg',
    alt: 'A single CDR groups the IVR, queue and agent stages of a call',
  }],
]);

const HINT_STYLE_MAP = {
  info: 'info',
  warning: 'warning',
  danger: 'danger',
  success: 'tip',
};

/** Normalize asset filename: lowercase, no spaces/parentheses */
export function normalizeAssetName(fileName) {
  const ext = path.extname(fileName).toLowerCase();
  const base = path
    .basename(fileName, path.extname(fileName))
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${base || 'asset'}${ext}`;
}

/**
 * Transforms GitBook Markdown content into clean Docusaurus v3 Markdown/MDX.
 * Copies referenced `.gitbook/assets/*` images into `staticImgDir` and rewrites paths.
 */
export function transformGitbookMarkdown({
  rawContent,
  sourceAbsPath,
  sourceRepoRoot,
  staticImgDir,
  title,
  slug,
  displayedSidebar,
  assetSubdir = 'migrated',
  linkMap = {},
  anchorOverrides = {},
  resolveAsset,
}) {
  let content = String(rawContent || '').replace(/\r\n/g, '\n');

  // Strip existing YAML frontmatter (we regenerate clean frontmatter via js-yaml)
  content = content.replace(/^---\n[\s\S]*?\n---\n*/, '');

  if (slug.endsWith('/install-im-service')) {
    content = content
      .replace(/^([ \t]*-t[ \t]+)\S+[ \t]*$/gm, '$1"${IM_TOKEN:?Set IM_TOKEN first}"')
      .replace(/Copy and securely store the generated token\./g,
        'Save the generated token securely. In Bash, run `read -rs -p "IM token: " IM_TOKEN` and paste the token when prompted. Run `unset IM_TOKEN` after starting the container.')
      .replaceAll('104.18.36.110', '198.51.100.25')
      .replaceAll('104.18.36.119', '198.51.100.20');
  }

  let needsMdx = false;
  let copiedImages = [];

  const decodeBasicEntities = (str) =>
    String(str || '')
      .replace(/&#x26;|&amp;/gi, '&')
      .replace(/&#x3c;|&lt;/gi, '<')
      .replace(/&#x3e;|&gt;/gi, '>')
      .replace(/&#x20;/gi, ' ')
      .replace(/&quot;/gi, '"');

  const toRepoRel = (absPath) =>
    path.relative(sourceRepoRoot, absPath).split(path.sep).join('/');

  // Helper to copy a local .gitbook/assets image and return `/img/<assetSubdir>/<normName>`
  const resolveAssetPath = (rawSrc) => {
    if (resolveAsset) return resolveAsset(rawSrc);
    const cleaned = decodeURIComponent(String(rawSrc || '').trim().replace(/^<|>$/g, ''));
    if (/^https?:\/\//i.test(cleaned) || cleaned.startsWith('/img/')) {
      return cleaned;
    }
    if (!cleaned.includes('.gitbook/assets')) {
      return cleaned;
    }
    const resolved = path.resolve(path.dirname(sourceAbsPath), cleaned);
    if (!fs.existsSync(resolved)) {
      throw new Error(`Referenced asset not found: ${resolved} (from ${sourceAbsPath})`);
    }
    const normName = normalizeAssetName(path.basename(resolved));
    const figure = PUBLIC_FIGURES.get(normName);
    if (figure) {
      if (!fs.existsSync(path.join(staticImgDir, figure.src.slice('/img/'.length)))) {
        throw new Error(`Missing public diagram: ${figure.src}`);
      }
      return figure.src;
    }
    const targetDir = path.join(staticImgDir, assetSubdir);
    fs.mkdirSync(targetDir, { recursive: true });
    const targetAbs = path.join(targetDir, normName);
    if (!fs.existsSync(targetAbs)) {
      fs.copyFileSync(resolved, targetAbs);
    }
    copiedImages.push({ from: resolved, to: targetAbs, webPath: `/img/${assetSubdir}/${normName}` });
    return `/img/${assetSubdir}/${normName}`;
  };

  // 0. Convert GitBook HTML <pre><code class="lang-...">...</code></pre> to fenced code blocks
  content = content.replace(
    /<pre(?:\s+[^>]*)?>\s*<code(?:\s+class="lang(?:uage)?-([^"]+)")?[^>]*>([\s\S]*?)<\/code>\s*<\/pre>/gi,
    (_, lang, inner) => {
      const cleaned = decodeBasicEntities(inner.replace(/<\/?(?:strong|em|b|i|span)[^>]*>/gi, '')).trim();
      const fenceLang = (lang || '').trim() || 'text';
      return `\n\`\`\`${fenceLang}\n${cleaned}\n\`\`\`\n`;
    },
  );

  // 0b. Convert GitBook <mark ...>...</mark> inline highlights into clean Markdown bold
  content = content.replace(/<mark[^>]*>([\s\S]*?)<\/mark>/gi, (_, inner) => {
    const trimmed = inner.trim();
    return `**${trimmed}**`;
  });

  // 1. Convert GitBook heading anchors: `### Title <a href="#id" id="id"></a>` -> `### Title {#id}`
  content = content.replace(
    /^(#{1,6}\s+[^\n]+?)\s*<a\s+[^>]*id="([^"]+)"[^>]*><\/a>\s*$/gm,
    '$1 {#$2}',
  );

  // 2. Convert GitBook {% hint style="..." %} ... {% endhint %} -> Docusaurus Admonitions
  content = content.replace(
    /\{%\s*hint\s+style="([a-zA-Z]+)"\s*%\}([\s\S]*?)\{%\s*endhint\s*%\}/g,
    (_, style, body) => {
      const kind = HINT_STYLE_MAP[style.toLowerCase()] || 'info';
      const inner = body.trim();
      return `\n:::${kind}\n\n${inner}\n\n:::\n`;
    },
  );

  // 3. Convert GitBook {% code ... %} ... {% endcode %} -> standard fenced block with title
  content = content.replace(
    /\{%\s*code([^%]*)%\}\s*\n(```[^\n]*\n[\s\S]*?```)\s*\n\{%\s*endcode\s*%\}/g,
    (_, attrs, fenceBlock) => {
      const titleMatch = /title="([^"]+)"/.exec(attrs || '');
      if (titleMatch) {
        return fenceBlock.replace(/^```([^\n]*)/, (m, lang) => {
          const cleanLang = (lang || '').trim() || 'text';
          return `\`\`\`${cleanLang} title="${titleMatch[1]}"`;
        });
      }
      return fenceBlock;
    },
  );

  // 4. Convert GitBook {% tabs %} / {% tab title="..." %} -> <Tabs><TabItem>
  if (/\{%\s*tabs\s*%\}/.test(content)) {
    needsMdx = true;
    content = content.replace(
      /\{%\s*tabs\s*%\}([\s\S]*?)\{%\s*endtabs\s*%\}/g,
      (_, tabsInner) => {
        const items = [];
        const tabRe = /\{%\s*tab\s+title="([^"]+)"\s*%\}([\s\S]*?)\{%\s*endtab\s*%\}/g;
        let m;
        let idx = 0;
        while ((m = tabRe.exec(tabsInner)) !== null) {
          idx += 1;
          const label = m[1].trim();
          const val = `tab-${idx}-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || idx}`;
          const body = m[2].trim();
          items.push(
            `<TabItem value=${JSON.stringify(val)} label=${JSON.stringify(label)}>\n\n${body}\n\n</TabItem>`,
          );
        }
        return `\n<Tabs>\n${items.join('\n')}\n</Tabs>\n`;
      },
    );
  }

  // 5. Convert <figure><img src="..." alt="..." ...><figcaption>...</figcaption></figure>
  content = content.replace(
    /<figure>\s*<img\s+([^>]*?)\/?>\s*(?:<figcaption>([\s\S]*?)<\/figcaption>)?\s*<\/figure>/gi,
    (_, imgAttrs, rawCaption) => {
      const srcMatch = /src="([^"]+)"/i.exec(imgAttrs);
      const altMatch = /alt="([^"]*)"/i.exec(imgAttrs);
      const caption = (rawCaption || '').replace(/<[^>]+>/g, '').trim();
      if (!srcMatch) return '';
      const webSrc = resolveAssetPath(srcMatch[1]);
      const figure = [...PUBLIC_FIGURES.values()].find(({ src }) => src === webSrc);
      const alt = (altMatch?.[1]?.trim() || caption || figure?.alt || '').replace(/[\r\n]+/g, ' ').trim();
      if (caption) {
        return `\n![${alt}](${webSrc})\n\n*${caption}*\n`;
      }
      return `\n![${alt}](${webSrc})\n`;
    },
  );

  // 6. Rewrite standard Markdown images referencing .gitbook/assets: ![alt](<path>) or ![alt](path)
  content = content.replace(
    /!\[([^\]]*)\]\((<?[^)>]+\.(?:png|jpe?g|gif|webp|svg)>?)\)/gi,
    (_, alt, rawSrc) => {
      const webSrc = resolveAssetPath(rawSrc);
      const figure = [...PUBLIC_FIGURES.values()].find(({ src }) => src === webSrc);
      return `![${alt || figure?.alt || ''}](${webSrc})`;
    },
  );

  // 6b. Rewrite internal Markdown links using linkMap (supports <path with spaces.md#hash>)
  content = content.replace(
    /(?<!!)\[([^\]]+)\]\((<[^>]+>|[^)\s]+)\)/g,
    (full, text, rawHref) => {
      const unwrapped = rawHref.startsWith('<') && rawHref.endsWith('>')
        ? rawHref.slice(1, -1).trim()
        : rawHref.trim();
      if (
        !unwrapped ||
        /^(?:https?:|mailto:|tel:|#)/i.test(unwrapped) ||
        unwrapped.startsWith('/')
      ) {
        return full;
      }
      const hashIdx = unwrapped.indexOf('#');
      const pathPart = hashIdx >= 0 ? unwrapped.slice(0, hashIdx) : unwrapped;
      const hashPart = hashIdx >= 0 ? unwrapped.slice(hashIdx) : '';
      const decodedPath = decodeURIComponent(pathPart).replace(/\\_/g, '_');

      const resolvedAbs = path.resolve(path.dirname(sourceAbsPath), decodedPath);
      const repoRel = toRepoRel(resolvedAbs);
      const repoRelReadme = repoRel.endsWith('.md') ? repoRel : `${repoRel.replace(/\/$/, '')}/README.md`;
      const mappedSlug = linkMap[repoRel] || linkMap[repoRelReadme];
      if (!mappedSlug) {
        return full;
      }

      const fullKey = `${mappedSlug}${hashPart}`;
      if (Object.prototype.hasOwnProperty.call(anchorOverrides, fullKey)) {
        return `[${text}](${anchorOverrides[fullKey]})`;
      }
      if (mappedSlug === slug && hashPart) {
        return `[${text}](${hashPart})`;
      }
      return `[${text}](${mappedSlug}${hashPart})`;
    },
  );

  // 7. MDX-specific cleanups if file will be saved as .mdx
  if (needsMdx) {
    // Convert HTML comments <!-- ... --> to JSX comments {/* ... */} outside fenced blocks
    content = content.replace(/<!--([\s\S]*?)-->/g, '{/*$1*/}');
    // Escape bare <http...> autolinks or angle-bracket placeholders outside fenced & inline code
    const segments = content.split(/(```[\s\S]*?```|`[^`\n]+`)/g);
    content = segments
      .map((seg, i) => {
        if (i % 2 === 1) return seg; // fenced or inline code
        // Escape bare `<...>` autolinks
        let s = seg.replace(/<(https?:\/\/[^>]+)>/g, '[$1]($1)');
        // Replace `&#x3C;word>` inside HTML table cells so bare `>` does not trip JSX parser
        s = s.replace(/&#x3c;([a-zA-Z0-9_-]+)>/gi, '&lt;$1&gt;');
        // Escape `<word>` inside prose except allowed HTML/JSX tags
        s = s.replace(/<(\/?)([a-zA-Z][a-zA-Z0-9_-]*)([^>]*)>/g, (full, slash, tag, rest) => {
          const allowed = new Set([
            'Tabs', 'TabItem', 'a', 'br', 'hr', 'img', 'p', 'div', 'span',
            'strong', 'em', 'b', 'i', 'code', 'pre', 'table', 'thead', 'tbody',
            'tr', 'th', 'td', 'ul', 'ol', 'li', 'details', 'summary', 'sup', 'sub', 'kbd',
          ]);
          if (allowed.has(tag)) {
            if (tag === 'br' || tag === 'hr') return `<${tag} />`;
            return full;
          }
          return `&lt;${slash}${tag}${rest}&gt;`;
        });
        return s;
      })
      .join('');
  }

  // 8. Serialize YAML Frontmatter safely via js-yaml (handles colons/quotes safely)
  const frontmatter = yaml.dump(
    {
      title,
      slug,
      displayed_sidebar: displayedSidebar,
    },
    { lineWidth: 1000, quotingType: '"', forceQuotes: true },
  );

  const mdxImports = needsMdx
    ? "import Tabs from '@theme/Tabs';\nimport TabItem from '@theme/TabItem';\n\n"
    : '';

  const finalOutput = `---\n${frontmatter}---\n\n${mdxImports}${content.trim()}\n`;

  return {
    output: finalOutput,
    extension: needsMdx ? '.mdx' : '.md',
    needsMdx,
    copiedImages,
  };
}
