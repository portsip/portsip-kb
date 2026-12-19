const fs = require('node:fs');
const path = require('node:path');
const { normalizeUrl } = require('@docusaurus/utils');

/**
 * Lightweight Docusaurus plugin that:
 *   1. Registers all 1,096 legacy GitBook REST API deep subpaths using ONE shared
 *      React component (ScalarLegacyRoute.tsx). Shared version metadata is imported
 *      once inside ScalarLegacyRoute.tsx rather than duplicated 1,096 times.
 *   2. Stamps explicit per-version SSR `<title>` & `og:title` tags into the 7
 *      `@scalar/docusaurus` root HTML files during `postBuild` so initial HTML
 *      immediately identifies each REST API version before JS hydration.
 */
module.exports = function portsipApiCompatRoutesPlugin(context) {
  const routesFile = path.join(context.siteDir, 'data', 'api-legacy-routes.json');
  const versionsFile = path.join(context.siteDir, 'data', 'openapi-versions.json');

  return {
    name: 'portsip-api-compat-routes',

    async loadContent() {
      const legacyData = JSON.parse(fs.readFileSync(routesFile, 'utf8'));
      const versionsData = JSON.parse(fs.readFileSync(versionsFile, 'utf8'));
      return {
        routes: legacyData.routes || [],
        versions: versionsData.versions || [],
      };
    },

    async contentLoaded({ content, actions }) {
      const { addRoute } = actions;
      const { baseUrl } = context;
      const componentPath = path.resolve(
        context.siteDir,
        'src/components/ScalarLegacyRoute.tsx',
      );

      for (const item of content.routes) {
        addRoute({
          path: normalizeUrl([baseUrl, item.path]),
          component: componentPath,
          exact: true,
          apiMeta: item,
        });
      }
    },

    async postBuild({ outDir }) {
      const versionsData = JSON.parse(fs.readFileSync(versionsFile, 'utf8'));
      for (const v of versionsData.versions || []) {
        const relHtml = `${String(v.route || '').replace(/^\//, '')}.html`;
        const htmlPath = path.join(outDir, relHtml);
        if (!fs.existsSync(htmlPath)) continue;
        const pageTitle = `${v.title} | PortSIP Documentation`;
        let html = fs.readFileSync(htmlPath, 'utf8');
        html = html.replace(
          /<title(?:\s+[^>]*)?>[^<]*<\/title>/i,
          `<title data-rh="true">${pageTitle}</title>`,
        );
        html = html.replace(
          /(<meta\s+[^>]*property="og:title"[^>]*content=")[^"]*(")/i,
          `$1${pageTitle}$2`,
        );
        fs.writeFileSync(htmlPath, html, 'utf8');
      }
    },
  };
};
