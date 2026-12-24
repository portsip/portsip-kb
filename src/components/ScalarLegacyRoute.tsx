import React, { useEffect, useRef } from 'react';
import Head from '@docusaurus/Head';
import Link from '@docusaurus/Link';
import Layout from '@theme/Layout';
import type { RouteConfig } from '@docusaurus/types';
import '@scalar/docusaurus/dist/theme.css';
import openapiVersionsData from '../../data/openapi-versions.json';
import legacyRoutes from '../../data/api-legacy-routes.json';

interface LegacyApiMeta {
  path: string;
  version: string;
  kind: 'guide' | 'tag' | 'operation' | 'model-index' | 'model';
  title: string;
  scalarHash: string;
  tagName?: string;
  tagDisplayName?: string;
  method?: string;
  apiPath?: string;
  operationSummary?: string;
  headingText?: string;
}

// Keep API-only metadata in the lazy Scalar chunk, off the homepage and docs.
const routesByPath = new Map(
  (legacyRoutes.routes as LegacyApiMeta[]).map((item) => [item.path, item]),
);
type Props = {route: RouteConfig};

interface ScalarGlobal {
  createApiReference: (
    container: HTMLElement,
    config: Record<string, unknown>,
  ) => { destroy?: () => void };
  releaseUnusedStyles?: () => void;
}

declare global {
  interface Window {
    Scalar?: ScalarGlobal;
  }
}

const API_VERSIONS = openapiVersionsData.versions.map((v) => ({
  version: v.version,
  route: v.route,
  specUrl: v.specUrl,
}));

const SCALAR_BUNDLE_URL = '/vendor/scalar-api-reference.js';
const VALID_SCALAR_HASH_RE = /^(?:tag\/.+|description\/.+|models(?:\/.+)?)$/i;

let scalarBundlePromise: Promise<ScalarGlobal> | null = null;

function loadScalarBundle(): Promise<ScalarGlobal> {
  if (typeof window !== 'undefined' && window.Scalar?.createApiReference) {
    return Promise.resolve(window.Scalar);
  }
  if (scalarBundlePromise) {
    return scalarBundlePromise;
  }
  scalarBundlePromise = new Promise<ScalarGlobal>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCALAR_BUNDLE_URL;
    script.onload = () => {
      script.remove();
      if (window.Scalar?.createApiReference) {
        resolve(window.Scalar);
      } else {
        scalarBundlePromise = null;
        reject(new Error(`Scalar did not initialize from ${SCALAR_BUNDLE_URL}`));
      }
    };
    script.onerror = () => {
      script.remove();
      scalarBundlePromise = null;
      reject(new Error(`Failed to load self-hosted Scalar bundle: ${SCALAR_BUNDLE_URL}`));
    };
    document.head.appendChild(script);
  });
  return scalarBundlePromise;
}

function buildTargetDescription(meta: LegacyApiMeta): string {
  if (meta.kind === 'operation' && meta.method && meta.apiPath) {
    return `PortSIP PBX REST API v${meta.version} — ${meta.method} ${meta.apiPath}: ${meta.operationSummary || meta.title}`;
  }
  if (meta.kind === 'tag') {
    return `PortSIP PBX REST API v${meta.version} — ${meta.tagDisplayName || meta.tagName} API endpoints.`;
  }
  if (meta.kind === 'model-index') {
    return `PortSIP PBX REST API v${meta.version} — OpenAPI 3.1.0 Data Models & Schemas.`;
  }
  return `PortSIP PBX REST API v${meta.version} — ${meta.headingText || meta.title}.`;
}

function extractValidScalarHash(rawHash: string): string | null {
  const cleaned = String(rawHash || '').replace(/^#/, '').trim();
  if (!cleaned) return null;
  let decoded = cleaned;
  try {
    decoded = decodeURIComponent(cleaned);
  } catch {
    decoded = cleaned;
  }
  return VALID_SCALAR_HASH_RE.test(decoded) ? decoded : null;
}

function findScalarSectionElement(container: HTMLElement, targetHash: string): Element | null {
  const escaped = CSS.escape(targetHash);
  return (
    container.querySelector(`[id="${escaped}"]`) ||
    document.getElementById(targetHash) ||
    container.querySelector(`[id$="/${escaped}"]`)
  );
}

function findScalarSidebarLink(container: HTMLElement, targetHash: string): HTMLAnchorElement | null {
  const escaped = CSS.escape(targetHash);
  return (
    container.querySelector<HTMLAnchorElement>(`a[href="#${escaped}"]`) ||
    container.querySelector<HTMLAnchorElement>(`a[href$="/${escaped}"]`) ||
    (targetHash === 'models'
      ? container.querySelector<HTMLAnchorElement>('a[href="#models"], a[href$="/models"]')
      : null)
  );
}

export default function ScalarLegacyRoute({ route }: Props): React.JSX.Element {
  const meta = routesByPath.get(route.path);
  if (!meta) throw new Error(`Unknown legacy API path: ${route.path}`);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof window === 'undefined') {
      return;
    }

    let disposed = false;
    let reference: { destroy?: () => void } | undefined;
    let releaseStyles: (() => void) | undefined;

    // Single cancellable initial focus state per mount
    let initialFocusStarted = false;
    let initialFocusDoneOrCancelled = false;
    let sidebarClickedForTarget = false;
    let isInternalClick = false;
    let retryTimer: number | undefined;
    let observer: MutationObserver | undefined;

    // Respect explicit user Scalar hash (e.g. after navigating & hitting F5);
    // only default to the legacy route's target hash when no valid Scalar hash is present.
    const explicitHash = extractValidScalarHash(window.location.hash);
    const effectiveTargetHash = explicitHash || meta.scalarHash;

    if (!explicitHash) {
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}${window.location.search}#${meta.scalarHash}`,
      );
    }

    const cancelInitialFocus = () => {
      initialFocusDoneOrCancelled = true;
      if (retryTimer !== undefined) {
        window.clearTimeout(retryTimer);
        retryTimer = undefined;
      }
      if (observer) {
        observer.disconnect();
        observer = undefined;
      }
    };

    const tryFocusTargetOnce = (targetHash: string, allowSidebarClick: boolean): boolean => {
      if (disposed || initialFocusDoneOrCancelled || !containerRef.current) return false;
      const liveHash = extractValidScalarHash(window.location.hash);
      if (liveHash && liveHash !== targetHash) {
        // User or Scalar already navigated elsewhere; never pull back
        return true;
      }
      const root = containerRef.current;

      let target = findScalarSectionElement(root, targetHash);

      const clickSidebarOnce = (link: HTMLAnchorElement) => {
        sidebarClickedForTarget = true;
        isInternalClick = true;
        try {
          link.click();
        } finally {
          isInternalClick = false;
        }
      };

      // If section isn't mounted yet (e.g. collapsed sidebar group), click sidebar link at most once
      if (!target && allowSidebarClick && !sidebarClickedForTarget) {
        const sidebarLink = findScalarSidebarLink(root, targetHash);
        if (sidebarLink) {
          clickSidebarOnce(sidebarLink);
          const href = sidebarLink.getAttribute('href') || '';
          const rawId = href.replace(/^#/, '');
          if (rawId) {
            target = findScalarSectionElement(root, rawId);
          }
        }
      }

      if (target) {
        const rect = target.getBoundingClientRect();
        if (rect.height > 0 || rect.width > 0) {
          // Ensure sidebar highlights the active item without re-triggering later
          if (allowSidebarClick && !sidebarClickedForTarget) {
            const sidebarLink = findScalarSidebarLink(root, targetHash);
            if (sidebarLink) {
              clickSidebarOnce(sidebarLink);
            }
          }
          target.scrollIntoView({ behavior: 'auto', block: 'start' });
          return true;
        }
      }

      return false;
    };

    const startInitialFocusOnce = () => {
      if (disposed || initialFocusStarted || initialFocusDoneOrCancelled) {
        return;
      }
      initialFocusStarted = true;

      let attempts = 0;
      const attempt = () => {
        if (disposed || initialFocusDoneOrCancelled) {
          cancelInitialFocus();
          return;
        }
        attempts += 1;
        if (tryFocusTargetOnce(effectiveTargetHash, true) || attempts >= 30) {
          cancelInitialFocus();
          return;
        }
        retryTimer = window.setTimeout(attempt, 200);
      };

      observer = new MutationObserver(() => {
        if (disposed || initialFocusDoneOrCancelled) {
          cancelInitialFocus();
          return;
        }
        if (tryFocusTargetOnce(effectiveTargetHash, true)) {
          cancelInitialFocus();
        }
      });
      observer.observe(container, { childList: true, subtree: true });
      attempt();
    };

    // Any user interaction (real pointer/keyboard or programmatic click) inside Scalar
    // immediately terminates initial auto-focus so subsequent navigation NEVER bounces back.
    const onUserInteract = () => {
      if (!isInternalClick) {
        cancelInitialFocus();
      }
    };

    const onHashChange = () => {
      const current = extractValidScalarHash(window.location.hash);
      if (current && current !== effectiveTargetHash) {
        cancelInitialFocus();
      }
    };

    const onPopState = () => {
      cancelInitialFocus();
      const current = extractValidScalarHash(window.location.hash);
      if (current && containerRef.current) {
        window.requestAnimationFrame(() => {
          if (disposed || !containerRef.current) return;
          const target = findScalarSectionElement(containerRef.current, current);
          if (target) {
            target.scrollIntoView({ behavior: 'auto', block: 'start' });
          }
        });
      }
    };

    container.addEventListener('pointerdown', onUserInteract, true);
    container.addEventListener('click', onUserInteract, true);
    container.addEventListener('keydown', onUserInteract, true);
    window.addEventListener('hashchange', onHashChange);
    window.addEventListener('popstate', onPopState);

    void loadScalarBundle()
      .then((scalar) => {
        if (disposed || !containerRef.current) {
          scalar.releaseUnusedStyles?.();
          return;
        }
        releaseStyles = scalar.releaseUnusedStyles;
        reference = scalar.createApiReference(containerRef.current, {
          _integration: 'docusaurus',
          url: `/openapi/v${meta.version}.json`,
          documentDownloadType: 'json',
          hideDarkModeToggle: true,
          showDeveloperTools: 'never',
          telemetry: false,
          agent: { disabled: true },
          onLoaded: () => {
            if (!disposed) {
              startInitialFocusOnce();
            }
          },
        });
        // Single-start guard ensures only one observer/timer is ever created
        startInitialFocusOnce();
      })
      .catch((err) => {
        if (!disposed) {
          console.error('[ScalarLegacyRoute]', err);
        }
      });

    return () => {
      disposed = true;
      cancelInitialFocus();
      container.removeEventListener('pointerdown', onUserInteract, true);
      container.removeEventListener('click', onUserInteract, true);
      container.removeEventListener('keydown', onUserInteract, true);
      window.removeEventListener('hashchange', onHashChange);
      window.removeEventListener('popstate', onPopState);
      reference?.destroy?.();
      releaseStyles?.();
    };
  }, [meta.version, meta.scalarHash, meta.path]);

  const description = buildTargetDescription(meta);

  return (
    <Layout title={meta.title} description={description}>
      <Head>
        <meta name="description" content={description} />
      </Head>
      <div
        className="portsip-api-compat-bar"
        data-api-version={meta.version}
        data-api-kind={meta.kind}
        data-api-target={meta.scalarHash}>
        <div className="portsip-api-compat-bar__left">
          <Link to="/development-portsip/rest-apis">REST APIs</Link>
          <span>/</span>
          <Link to={`/development-portsip/rest-apis/version-${meta.version}`}>
            Version {meta.version}
          </Link>
          <span>/</span>
          <strong className="portsip-api-compat-bar__target">
            {meta.kind === 'operation' && meta.method && meta.apiPath
              ? `${meta.method} ${meta.apiPath}`
              : meta.headingText ||
                meta.tagDisplayName ||
                (meta.kind === 'model-index' ? 'Models' : meta.title)}
          </strong>
        </div>
        <div className="portsip-api-compat-bar__right">
          <a
            href={`/openapi/v${meta.version}.json`}
            download={`portsip-pbx-rest-api-v${meta.version}.json`}
            className="portsip-api-compat-bar__download">
            Download v{meta.version} JSON
          </a>
          {API_VERSIONS.length > 0 && (
            <span className="portsip-api-compat-bar__versions">
              {API_VERSIONS.map((v) => (
                <Link
                  key={v.version}
                  to={v.route}
                  className={
                    v.version === meta.version
                      ? 'portsip-api-compat-bar__ver portsip-api-compat-bar__ver--active'
                      : 'portsip-api-compat-bar__ver'
                  }>
                  v{v.version}
                </Link>
              ))}
            </span>
          )}
        </div>
      </div>
      <main>
        <h1 className="portsip-api-readable-heading">
          {meta.kind === 'operation' ? `${meta.method} ${meta.apiPath} — ` : ''}
          {meta.title}
        </h1>
        <div ref={containerRef} />
      </main>
    </Layout>
  );
}
