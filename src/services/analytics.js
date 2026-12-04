import { initializeAnalytics, isSupported, logEvent } from 'firebase/analytics';
import { firebaseApp } from './firebase.js';
import { allowedHosts, eventParams, sanitizedLocation, sanitizedReferrer, pageTitle } from './analytics-contract.js';

function context() {
  return {page_location: sanitizedLocation(window.location.href), page_path: new URL(sanitizedLocation(window.location.href)).pathname, page_title: pageTitle,
    page_referrer: sanitizedReferrer(document.referrer)};
}
// A single initialization and owner of manual page_view. Enhanced Measurement must
// also have automatic history/form/link collection disabled in the existing stream.
const analyticsPromise = import.meta.env.PROD && typeof window !== 'undefined' && allowedHosts.includes(window.location.hostname)
  ? isSupported().then(supported => supported ? initializeAnalytics(firebaseApp, {config: {
    send_page_view: false, ...context(), allow_google_signals: false, allow_ad_personalization_signals: false,
  }}) : null).catch(() => null) : Promise.resolve(null);

export async function trackEvent(name, params = {}) {
  try {
    const clean = eventParams(name, params);
    if (!clean) return;
    // Capture safe context at the action, before a possible async navigation.
    const page = context();
    const analytics = await analyticsPromise;
    if (analytics) logEvent(analytics, name, {...page, ...clean});
  } catch { /* Analytics never blocks the landing or changes registration results. */ }
}
let previousPath;
export function trackPageView(route) {
  // Query/fragment changes are attribution/navigation, not a new page.
  const path = route?.path || window.location.pathname;
  if (path === previousPath) return;
  previousPath = path;
  void trackEvent('page_view');
}
