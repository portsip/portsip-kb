import React from 'react';
import clsx from 'clsx';
import Link from '@docusaurus/Link';
import Head from '@docusaurus/Head';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import Layout from '@theme/Layout';
import AboutMarkdown from '../content/about.md';
import styles from './index.module.css';

interface DocSectionCard {
  title: string;
  description: string;
  to: string;
  accent: string;
  icon: React.ReactNode;
}

const DOC_SECTIONS: DocSectionCard[] = [
  {
    title: 'Getting Started',
    description:
      'New to PortSIP? Install PortSIP PBX v22.x on Linux or AWS, deploy IM & Data Flow services, and launch your first tenant in minutes.',
    to: '/portsip-communications-solution/portsip-pbx-administration-guide/1-installation-of-the-portsip-pbx/installation-of-portsip-pbx-v22.x/install-portsip-pbx',
    accent: '#27AAE1',
    icon: (
      <svg width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.9" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 00-2.91-.09zM12 15l-3-3a22 22 0 012-3.95A12.88 12.88 0 0122 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 01-4 2z" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5" />
      </svg>
    ),
  },
  {
    title: 'PBX Administration',
    description:
      'Complete 37-chapter guide covering Multi-Tenant PBX, IP phone auto-provisioning, PortSIP SBC for MS Teams, Clusters, and High Availability.',
    to: '/portsip-communications-solution/portsip-pbx-administration-guide/overview',
    accent: '#F59E0B',
    icon: (
      <svg width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.9" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 18h6M10 22h4M12 2a7 7 0 00-4 12.7V17h8v-2.3A7 7 0 0012 2z" />
      </svg>
    ),
  },
  {
    title: 'SIP Trunks & Apps',
    description:
      'Carrier-tested interconnect & SMS guides for Twilio, Telnyx, Vonage, VoIP.ms and 15+ providers, plus PortSIP ONE Desktop & Mobile manuals.',
    to: '/portsip-communications-solution/configuring-sip-trunks/twilio-sip-trunk',
    accent: '#8B5CF6',
    icon: (
      <svg width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.9" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M22 10v6M2 10l10-5 10 5-10 5z" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M6 12v5c0 1.66 2.69 3 6 3s6-1.34 6-3v-5" />
      </svg>
    ),
  },
  {
    title: 'Tutorials & Integrations',
    description:
      'Hands-on playbooks for Backup & Restore, Let’s Encrypt TLS, AWS S3 / Azure Blob storage, AI Transcription, CRM & SAML/OIDC SSO.',
    to: '/portsip-communications-solution/tutorials',
    accent: '#34A574',
    icon: (
      <svg width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.9" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M2 3h6a4 4 0 014 4v14a3 3 0 00-3-3H2zM22 3h-6a4 4 0 00-4 4v14a3 3 0 013-3h7z" />
      </svg>
    ),
  },
  {
    title: 'REST API & Developers',
    description:
      'Interactive OpenAPI 3.1 REST API reference (v22.2–v22.9.2), VoIP Calling SDKs, WSI Pub/Sub real-time WebSockets, and Webhook events.',
    to: '/development-portsip/rest-apis',
    accent: '#375C93',
    icon: (
      <svg width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.9" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 19h16M6 15V5m4 10V5m4 10V5m4 10l-2-10" />
      </svg>
    ),
  },
  {
    title: 'FAQ & Community',
    description:
      'Troubleshoot call audio, SIP ALG, licensing, and provisioning issues, browse v16.x/v12.x archives, or contribute on GitHub.',
    to: '/portsip-communications-solution/faq/troubleshooting-call-issues',
    accent: '#EC4899',
    icon: (
      <svg width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.9" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" />
      </svg>
    ),
  },
];

function HomepageHero() {
  return (
    <header className={clsx('hero', styles.heroBanner)}>
      <div className={clsx('container', styles.heroContent)}>
        <h1 className={clsx('hero__title', styles.heroTitle)}>
          Welcome to PortSIP Documentation
        </h1>
        <p className={clsx('hero__subtitle', styles.heroSubtitle)}>
          Deploy PortSIP PBX and SBC, configure your contact center, and build
          integrations with the REST API.
        </p>
        <div className={styles.buttons}>
          <Link
            className={clsx('button', styles.primaryButton)}
            to="/portsip-communications-solution/portsip-pbx-administration-guide/1-installation-of-the-portsip-pbx/installation-of-portsip-pbx-v22.x/install-portsip-pbx">
            Get Started
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M4 12h16m-6-6 6 6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </Link>
          <Link
            className={clsx('button', styles.secondaryButton)}
            to="/portsip-communications-solution/portsip-pbx-administration-guide/overview">
            PBX Admin Guide
          </Link>
        </div>
      </div>
    </header>
  );
}

function DocSectionsGrid() {
  return (
    <section className={styles.features}>
      <div className="container">
        <div className={styles.sectionHeader}>
          <h2>Explore the Documentation</h2>
          <p>Find everything you need to deploy and build with PortSIP</p>
        </div>
        <div className="row">
          {DOC_SECTIONS.map((section) => (
            <div key={section.title} className={clsx('col col--4', styles.docSection)}>
              <Link
                to={section.to}
                className={styles.docSectionCard}
                style={{ '--card-accent': section.accent } as React.CSSProperties}>
                <div className={styles.docSectionIcon}>{section.icon}</div>
                <h3 className={styles.docSectionTitle}>{section.title}</h3>
                <p className={styles.docSectionDescription}>{section.description}</p>
                <span className={styles.docSectionArrow}>→</span>
              </Link>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

// The large product screenshot is several sections below the hero. Native
// lazy loading alone still fetches it at the top of many desktop viewports.
function AboutImage(props: React.ImgHTMLAttributes<HTMLImageElement>): React.JSX.Element {
  const ref = React.useRef<HTMLImageElement>(null);
  const [visible, setVisible] = React.useState(false);
  React.useEffect(() => {
    if (!ref.current || !('IntersectionObserver' in window)) {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setVisible(true);
        observer.disconnect();
      }
    }, {rootMargin: '240px'});
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return (
    <picture>
      {!visible && <source media="(scripting: enabled)"
        srcSet="data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20viewBox='0%200%202000%201126'/%3E" />}
      <img {...props} ref={ref} loading="lazy" decoding="async"
        alt={props.alt || 'PortSIP ONE on desktop and mobile'} />
    </picture>
  );
}

// Docusaurus types plain .md as a component without the MDX runtime props.
const AboutPortSIP = AboutMarkdown as React.ComponentType<{components: {img: typeof AboutImage}}>;

export default function Home(): React.JSX.Element {
  const {siteConfig} = useDocusaurusContext();
  const website = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: siteConfig.title,
    url: new URL(siteConfig.baseUrl, siteConfig.url).href,
    publisher: {'@type': 'Organization', name: 'PortSIP', url: 'https://www.portsip.com/'},
  };
  return (
    <Layout
      title="Multi-Tenant PBX &amp; Unified Communications"
      description="Deploy a cloud PBX with PortSIP, set up tenants and SIP trunks, route contact center calls, and add calling to your apps with the REST API.">
      <Head>
        <script type="application/ld+json">{JSON.stringify(website).replace(/</g, '\\u003c')}</script>
      </Head>
      <HomepageHero />
      <main>
        <DocSectionsGrid />
        <article className={`container markdown ${styles.about}`} id="what-is-portsip">
          <AboutPortSIP components={{img: AboutImage}} />
        </article>
      </main>
    </Layout>
  );
}
