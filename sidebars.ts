import type { SidebarsConfig } from '@docusaurus/plugin-content-docs';

/**
 * Multi-sidebar configuration for a single docs instance (routeBasePath: '/').
 * Phase 2 includes the 6 Pilot Gate documents + links to all 7 Scalar REST API versions.
 * Phase 3 migration will populate the full 405-document tree.
 */
const sidebars: SidebarsConfig = {
  pbxGuideSidebar: [
    {
      type: 'category',
      label: 'PortSIP PBX Administration Guide',
      collapsed: false,
      items: [
        'portsip-communications-solution/portsip-pbx-administration-guide/overview',
        {
          type: 'category',
          label: '1 Installation of the PortSIP PBX',
          collapsed: false,
          items: [
            'portsip-communications-solution/portsip-pbx-administration-guide/1-installation-of-the-portsip-pbx/installation-of-portsip-pbx-v22.x/install-portsip-pbx',
            'portsip-communications-solution/portsip-pbx-administration-guide/1-installation-of-the-portsip-pbx/installation-of-portsip-pbx-v22.x/install-im-service',
          ],
        },
        {
          type: 'category',
          label: '3 Tenant Management',
          collapsed: false,
          items: [
            'portsip-communications-solution/portsip-pbx-administration-guide/3-tenant-management/managing-tenants',
            'portsip-communications-solution/portsip-pbx-administration-guide/3-tenant-management/password-and-sign-in-security',
          ],
        },
        {
          type: 'category',
          label: '20 CDR and Call Recordings',
          collapsed: false,
          items: [
            'portsip-communications-solution/portsip-pbx-administration-guide/20-cdr-and-call-recordings/call-history',
            'portsip-communications-solution/portsip-pbx-administration-guide/20-cdr-and-call-recordings/cdr',
          ],
        },
        'portsip-communications-solution/tutorials/README',
      ],
    },
  ],
  sipTrunksSidebar: [
    {
      type: 'category',
      label: 'Configuring SIP Trunks',
      collapsed: false,
      items: [
        'portsip-communications-solution/configuring-sip-trunks/twilio-sip-trunk/README',
      ],
    },
  ],
  appsSidebar: [
    {
      type: 'category',
      label: 'Apps Guides',
      collapsed: false,
      items: ['apps-guides/portsip-one-app/portsip-one-desktop-app'],
    },
  ],
  developersSidebar: [
    {
      type: 'category',
      label: 'Developing with PortSIP',
      collapsed: false,
      items: [
        {
          type: 'category',
          label: 'REST APIs',
          collapsed: false,
          link: { type: 'doc', id: 'development-portsip/rest-apis/README' },
          items: [
            { type: 'link', label: 'Version 22.9.2', href: '/development-portsip/rest-apis/version-22.9.2' },
            { type: 'link', label: 'Version 22.9', href: '/development-portsip/rest-apis/version-22.9' },
            { type: 'link', label: 'Version 22.8', href: '/development-portsip/rest-apis/version-22.8' },
            { type: 'link', label: 'Version 22.6', href: '/development-portsip/rest-apis/version-22.6' },
            { type: 'link', label: 'Version 22.5', href: '/development-portsip/rest-apis/version-22.5' },
            { type: 'link', label: 'Version 22.3', href: '/development-portsip/rest-apis/version-22.3' },
            { type: 'link', label: 'Version 22.2', href: '/development-portsip/rest-apis/version-22.2' },
          ],
        },
        'development-portsip/call-control-api',
        'development-portsip/going-real-time-with-portsip-pbx-pub-sub',
      ],
    },
  ],
  faqSidebar: [
    {
      type: 'category',
      label: 'FAQ & Troubleshooting',
      collapsed: false,
      items: ['portsip-communications-solution/faq/troubleshooting-call-issues'],
    },
  ],
  v16Sidebar: [
    {
      type: 'category',
      label: 'PBX v16.x (Maintenance Mode)',
      collapsed: false,
      items: ['v16.x-maintenance-mode/overview'],
    },
  ],
  v12Sidebar: [
    {
      type: 'category',
      label: 'PBX v12.x (EOL)',
      collapsed: false,
      items: ['pbx_v12/portsip-pbx-high-availability'],
    },
  ],
};

export default sidebars;
