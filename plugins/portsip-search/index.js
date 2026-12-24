const path = require('node:path');

module.exports = function portSipSearch() {
  return {
    name: 'portsip-search',
    configureWebpack(_config, isServer, {currentBundler}) {
      if (isServer || process.env.NODE_ENV !== 'production') return {};
      // Keep the search theme's existing keyboard, mobile, highlighting and
      // results-page UI. Only replace its index adapter in the browser build.
      return {
        module: {
          rules: [{
            test: /[\\/]@easyops-cn[\\/]docusaurus-search-local[\\/]dist[\\/]client[\\/]client[\\/]theme[\\/]SearchBar[\\/]SearchBar\.jsx$/,
            enforce: 'pre',
            use: [path.join(__dirname, 'preserve-query-loader.js')],
          }],
        },
        plugins: [
          new currentBundler.instance.NormalModuleReplacementPlugin(
            /^\.\.\/searchByWorker$/,
            (request) => {
              if (/[\\/]@easyops-cn[\\/]docusaurus-search-local[\\/]/.test(request.context)) {
                request.request = path.join(__dirname, 'search.js');
              }
            },
          ),
        ],
      };
    },
    injectHtmlTags() {
      if (process.env.NODE_ENV !== 'production') return {};
      // The search theme resets the input on mount. Preserve what was typed
      // before hydration and replay it once autocomplete has bound its events.
      return {postBodyTags: [{tagName: 'script', innerHTML: `
        (function(input) {
          if (!input) return;
          function shortcut(event) {
            if (document.documentElement.dataset.hasHydrated === 'true') {
              document.removeEventListener('keydown', shortcut);
            } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
              event.preventDefault();
              input.focus();
            }
          }
          document.addEventListener('keydown', shortcut);
          var typed = '';
          function remember() { typed = input.value; }
          input.addEventListener('input', remember);
          var ready = new MutationObserver(function() {
            ready.disconnect();
            input.removeEventListener('input', remember);
            document.removeEventListener('keydown', shortcut);
            if (!typed || document.activeElement !== input) return;
            var set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
            set.call(input, typed);
            input.dispatchEvent(new Event('input', {bubbles: true}));
          });
          ready.observe(input, {attributes: true, attributeFilter: ['aria-autocomplete']});
        })(document.querySelector('.navbar__search-input'));
      `}]};
    },
  };
};
