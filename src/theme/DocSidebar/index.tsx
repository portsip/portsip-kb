import React, {useMemo} from 'react';
import OriginalSidebar from '@theme-original/DocSidebar';
import type {Props} from '@theme/DocSidebar';
import type {PropSidebarItem} from '@docusaurus/plugin-content-docs';
import {useDocsSidebar} from '@docusaurus/plugin-content-docs/client';

// Each key is the first existing route in a section. Preserve document order,
// breadcrumbs, pagination, sidebar ownership and paths from the manifest.
const sections: Record<string, Record<string, string>> = {
  pbxGuideSidebar: {
    'portsip-pbx-administration-guide': 'Getting started',
    'prepare-the-aws-environment-for-deployment': 'Installation and upgrades',
    '2-portsip-pbx-management': 'PBX administration',
    '6-transport-management': 'Trunks, routing and SBC',
    '12-configuring-virtual-receptionist': 'Call handling',
    '17-roles-and-permissions': 'Permissions, billing and reports',
    '23-feature-access-codes': 'Calling features',
    '28-digital-engagement-channels': 'Channels and business hours',
    '33-crm-integrations': 'CRM, transcription and voicemail',
    'pbx-cluster-v22': 'Clustering and high availability',
    tutorials: 'Additional guides',
  },
  sipTrunksSidebar: {
    'configuring-sip-trunks': 'Getting started',
    'twilio-sip-trunk': 'Provider guides',
  },
  appsSidebar: {
    'summary-of-changes': 'Release notes',
    'portsip-one-desktop-app': 'PortSIP ONE',
    'portsip-softphone': 'Other apps',
  },
  developersSidebar: {
    'getting-started': 'Developer guides',
    'calling-apis': 'API reference',
    'going-real-time-with-portsip-pbx-pub-sub': 'Events and notifications',
  },
  faqSidebar: {
    faq: 'Support and troubleshooting',
    'what-is-the-multi-tenant-pbx': 'PBX concepts',
    'w-to-configure-the-push-registration-validity-period-for-inactive-apps': 'Devices and configuration',
    'portsip-sdk-license-agreement': 'License agreements',
  },
  v16Sidebar: {overview: 'PBX v16.x', 'pbx-cluster': 'Clustering and high availability'},
  v12Sidebar: {
    'portsip-pbx-high-availability': 'PBX v12.x',
    'portsip-uc-high-availability': 'Deployment and features',
    tutorials: 'Guides and how-tos',
  },
};

// The guide, trunk and FAQ indexes would otherwise hide every topic behind
// one expandable row. Retain each index as an ordinary, navigable first link.
const indexBySidebar: Record<string, string> = {
  pbxGuideSidebar: 'portsip-pbx-administration-guide',
  sipTrunksSidebar: 'configuring-sip-trunks',
  faqSidebar: 'faq',
};

function present(name: string, items: Props['sidebar']): Props['sidebar'] {
  const rows: PropSidebarItem[] = [];
  const anchors = sections[name];
  if (!anchors) return items;
  const entries = items.flatMap((item): PropSidebarItem[] => {
    if (item.type !== 'category' || !item.href || !indexBySidebar[name] ||
        !item.href.endsWith('/' + indexBySidebar[name])) return [item];
    return [{type: 'link', href: item.href, label: item.label, unlisted: item.linkUnlisted}, ...item.items];
  });
  for (const item of entries) {
    // A new guide can reuse a final slug such as "overview" in another folder.
    const slug = item.type !== 'html' && !item.customProps?.kbAutoArticle && item.href?.split('/').pop();
    const title = slug && Object.prototype.hasOwnProperty.call(anchors, slug) && anchors[slug];
    if (title) {
      // Only the static labels defined above are rendered as HTML.
      rows.push({
        type: 'html', className: 'kb-section', defaultStyle: false,
        value: '<h2>' + title + '</h2>', customProps: {sectionTitle: title},
      });
    }
    rows.push(item);
  }
  return rows;
}

export default function DocSidebar(props: Props): React.JSX.Element {
  const name = useDocsSidebar()?.name ?? '';
  const sidebar = useMemo(() => present(name, props.sidebar), [name, props.sidebar]);
  return <OriginalSidebar {...props} sidebar={sidebar} />;
}
