const fs = require('node:fs');
const path = require('node:path');
const { normalizeUrl } = require('@docusaurus/utils');

/**
 * Register all 1,096 legacy API routes with one shared ScalarLegacyRoute.
 * The layout supplies titles for the seven version roots during SSR and hydration.
 */
module.exports = function portsipApiCompatRoutesPlugin(context) {
  const routesFile = path.join(context.siteDir, 'data', 'api-legacy-routes.json');

  return {
    name: 'portsip-api-compat-routes',

    async loadContent() {
      const legacyData = JSON.parse(fs.readFileSync(routesFile, 'utf8'));
      return { routes: legacyData.routes || [] };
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
  };
};
