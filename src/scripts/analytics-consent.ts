import { pageContext, trackLinks } from './analytics.ts';
import {
  clearAnalyticsStorage,
  referrerOrigin,
  startClarity,
  startCloudflare,
  startGoogle,
} from './analytics-providers.ts';

export type AnalyticsConsent = {
  analytics: boolean;
  behavior: boolean;
};

export type AnalyticsConfig = {
  productionBuild: boolean;
  google?: string;
  clarity?: string;
  cloudflare?: string;
};

type Provider = 'google' | 'clarity' | 'cloudflare';

export function createAnalytics(config: AnalyticsConfig) {
  const active = new Map<Provider, () => void>();
  const page = pageContext(location.pathname);
  let reloading = false;
  const eligible =
    config.productionBuild &&
    location.origin === 'https://aiplaygrounds.org' &&
    page;
  // Unlike Google, these vendors read the document's referrer themselves.
  // Origin-only referrals are normal with our policy and modern browsers.
  const referrer = document.referrer;
  const nativeReferrerSafe =
    !referrer || referrer === `${referrerOrigin(referrer)}/`;
  const clarityPage =
    (page?.page === 'home' || page?.page === 'academy') && nativeReferrerSafe;

  if (eligible) {
    trackLinks(document);
    const stopRecordingOnPrivateUrl = () => {
      if (reloading || (!location.search && !location.hash)) return;
      const stop = active.get('clarity');
      if (!stop) return;
      reloading = true;
      try {
        stop();
      } finally {
        location.reload();
      }
    };
    window.addEventListener('hashchange', stopRecordingOnPrivateUrl);
    window.addEventListener('popstate', stopRecordingOnPrivateUrl);
  }

  // CookieConsent persists the choice before calling this method. Revocation
  // unloads vendor code whose automatic listeners cannot all be removed.
  return (consent: AnalyticsConsent) => {
    if (!eligible || reloading) return reloading;
    const google =
      consent.analytics === true && /^G-[A-Z0-9]+$/.test(config.google ?? '')
        ? config.google
        : undefined;
    const cloudflare =
      consent.analytics === true &&
      nativeReferrerSafe &&
      /^[a-f0-9]{32}$/.test(config.cloudflare ?? '')
        ? config.cloudflare
        : undefined;
    const clarity =
      consent.behavior === true &&
      clarityPage &&
      !location.search &&
      !location.hash &&
      /^[a-z0-9]+$/.test(config.clarity ?? '')
        ? config.clarity
        : undefined;
    const targets = { google, cloudflare, clarity };
    for (const [provider, stop] of active) {
      if (!targets[provider]) {
        reloading = true;
        try {
          stop();
        } catch {
          // A vendor cleanup failure must not prevent unloading the document.
        }
      }
    }
    clearAnalyticsStorage(!consent.analytics, !consent.behavior);
    if (reloading) {
      location.reload();
      return true;
    }
    if (google && !active.has('google'))
      active.set('google', startGoogle(google, page));
    if (clarity && !active.has('clarity'))
      active.set('clarity', startClarity(clarity));
    if (cloudflare && !active.has('cloudflare'))
      active.set('cloudflare', startCloudflare(cloudflare));
    return false;
  };
}
