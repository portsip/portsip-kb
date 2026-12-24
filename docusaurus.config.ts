import { themes as prismThemes } from 'prism-react-renderer';
import type { Config } from '@docusaurus/types';
import type * as Preset from '@docusaurus/preset-classic';
import openapiVersions from './data/openapi-versions.json';

const siteUrl = process.env.SITE_URL || 'https://docs.portsip.com';

const config: Config = {
  title: 'PortSIP Documentation',
  tagline:
    'Everything you need to deploy, operate, and build with PortSIP — a native, carrier-grade Cloud PBX, SBC, Contact Center, and Open API platform',
  favicon: 'img/portsip-mark.webp',

  url: siteUrl,
  baseUrl: '/',
  trailingSlash: false,

  organizationName: 'portsip',
  projectName: 'portsip-kb',

  // Strict V3.1 build gates (zero broken links, broken anchors, or duplicate routes)
  onBrokenLinks: 'throw',
  onBrokenAnchors: 'throw',
  onDuplicateRoutes: 'throw',

  i18n: {
    defaultLocale: 'en',
    locales: ['en'],
  },

  markdown: {
    format: 'detect',
    mermaid: true,
  },

  themes: [
    '@docusaurus/theme-mermaid',
    [
      '@easyops-cn/docusaurus-search-local',
      {
        hashed: true,
        language: ['en'],
        // Scope only search's document parser. A catch-all '/' excludes
        // non-doc routes (in particular all legacy Scalar pages) from this index.
        docsRouteBasePath: [
          'portsip-communications-solution', 'apps-guides', 'pbx_v12', 'v16.x-maintenance-mode',
          ...['getting-started', 'calling-apis', 'call-control-api', 'messaging-apis',
            'going-real-time-with-portsip-pbx-pub-sub', 'webhook-notifications',
            'mobile-push-notifications', 'rest-apis/authentication', 'rest-apis/summary-of-changes',
            'rest-apis/accessing-cdrs-and-recordings'].map(p => 'development-portsip/' + p),
        ],
        indexDocs: true,
        indexBlog: false,
        indexPages: true,
        highlightSearchTermsOnTargetPage: true,
        explicitSearchResultPath: true,
        searchBarShortcutHint: true,
      },
    ],
  ],

  plugins: [
    'docusaurus-plugin-image-zoom',
    ...openapiVersions.versions.map((v) => [
      '@scalar/docusaurus',
      {
        id: v.pluginId,
        label: `REST API v${v.version}`,
        route: v.route,
        showNavLink: false,
        cdn: '/vendor/scalar-api-reference.js',
        configuration: {
          url: v.specUrl,
          metaData: {
            title: `${v.title} | PortSIP Documentation`,
          },
          documentDownloadType: 'json',
          hideDarkModeToggle: true,
          showDeveloperTools: 'never',
          telemetry: false,
          agent: { disabled: true },
        },
      },
    ]),
    './plugins/portsip-api-compat-routes',
    './plugins/portsip-search',
  ],

  presets: [
    [
      'classic',
      {
        docs: {
          routeBasePath: '/',
          sidebarPath: './sidebars.ts',
          editUrl: 'https://github.com/portsip/portsip-kb/edit/main/',
          numberPrefixParser: false,
          showLastUpdateTime: false,
        },
        blog: false,
        sitemap: {
          // The local search page is a utility with its own noindex policy.
          ignorePatterns: ['/search', '/search/'],
        },
        theme: {
          customCss: './src/css/custom.css',
        },
      } satisfies Preset.Options,
    ],
  ],

  themeConfig: {
    colorMode: {
      defaultMode: 'light',
      disableSwitch: false,
      respectPrefersColorScheme: false,
    },
    navbar: {
      logo: {
        alt: 'PortSIP',
        src: 'img/portsip-wordmark.png',
        href: 'https://www.portsip.com/',
        target: '_self',
        width: 86,
        height: 42,
      },
      items: [
        {
          to: '/',
          activeBaseRegex: '^/$',
          position: 'left',
          label: 'Home',
          className: 'navbar-item-home',
        },
        {
          type: 'docSidebar',
          sidebarId: 'pbxGuideSidebar',
          position: 'left',
          label: 'PBX Guide',
          className: 'navbar-item-pbx',
        },
        {
          type: 'docSidebar',
          sidebarId: 'sipTrunksSidebar',
          position: 'left',
          label: 'SIP Trunks',
          className: 'navbar-item-trunks',
        },
        {
          type: 'docSidebar',
          sidebarId: 'appsSidebar',
          position: 'left',
          label: 'Apps',
          className: 'navbar-item-apps',
        },
        {
          type: 'docSidebar',
          sidebarId: 'developersSidebar',
          position: 'left',
          label: 'Developers',
          className: 'navbar-item-dev',
        },
        {
          to: '/development-portsip/rest-apis',
          position: 'left',
          label: 'REST API',
          className: 'navbar-item-api',
        },
        {
          type: 'docSidebar',
          sidebarId: 'faqSidebar',
          position: 'left',
          label: 'FAQ',
          className: 'navbar-item-faq',
        },
        {
          type: 'dropdown',
          label: '22.x (latest)',
          position: 'right',
          items: [
            {
              label: '22.x (latest)',
              to: '/portsip-communications-solution/portsip-pbx-administration-guide/overview',
            },
            {
              label: '16.x (maintenance)',
              to: '/v16.x-maintenance-mode/overview',
            },
            {
              label: '12.x (EOL)',
              to: '/pbx_v12/portsip-pbx-high-availability',
            },
          ],
        },
        {
          href: 'https://github.com/portsip/portsip-kb',
          label: 'GitHub',
          position: 'right',
        },
      ],
    },
    footer: {
      style: 'dark',
      links: [
        {
          title: 'Documentation',
          items: [
            {
              label: 'Getting Started',
              to: '/portsip-communications-solution/portsip-pbx-administration-guide/1-installation-of-the-portsip-pbx/installation-of-portsip-pbx-v22.x/install-portsip-pbx',
            },
            {
              label: 'PBX Administration Guide',
              to: '/portsip-communications-solution/portsip-pbx-administration-guide/overview',
            },
            {
              label: 'Configuring SIP Trunks',
              to: '/portsip-communications-solution/configuring-sip-trunks/twilio-sip-trunk',
            },
            {
              label: 'PortSIP ONE Apps',
              to: '/apps-guides/portsip-one-desktop-app',
            },
          ],
        },
        {
          title: 'Developers',
          items: [
            {
              label: 'REST API Reference',
              to: '/development-portsip/rest-apis',
            },
            {
              label: 'WSI: Pub/Sub WebSockets',
              to: '/development-portsip/going-real-time-with-portsip-pbx-pub-sub',
            },
          ],
        },
        {
          title: 'Support & Versions',
          items: [
            {
              label: 'FAQ & Troubleshooting',
              to: '/portsip-communications-solution/faq/troubleshooting-call-issues',
            },
            {
              label: 'PBX v16.x (Maintenance)',
              to: '/v16.x-maintenance-mode/overview',
            },
            {
              label: 'PBX v12.x (EOL)',
              to: '/pbx_v12/portsip-pbx-high-availability',
            },
          ],
        },
        {
          title: 'Community',
          items: [
            {
              label: 'GitHub (portsip/portsip-kb)',
              href: 'https://github.com/portsip/portsip-kb',
            },
            {
              label: 'PortSIP Website',
              href: 'https://www.portsip.com',
            },
          ],
        },
      ],
      copyright: `Copyright © ${new Date().getFullYear()} PortSIP Solutions, Inc. Built with Docusaurus.`,
    },
    prism: {
      theme: prismThemes.github,
      darkTheme: prismThemes.dracula,
      additionalLanguages: [
        'bash',
        'json',
        'nginx',
        'yaml',
        'docker',
        'csharp',
        'java',
        'kotlin',
        'swift',
        'cpp',
        'powershell',
        'php',
        'python',
        'http',
        'ini',
      ],
    },
    zoom: {
      selector: '.markdown img',
      background: {
        light: 'rgb(255, 255, 255)',
        dark: 'rgb(26, 26, 26)',
      },
    },
  } satisfies Preset.ThemeConfig,
};

export default config;
