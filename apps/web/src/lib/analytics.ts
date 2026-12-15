import { PRODUCTION_HOST } from '../../../../site.config';
import { GA4_ID } from './ga4';

// WorkbenchLayout imports this module only when GA4_ID is set; the host check prevents local
// previews, automated tests, and forks from sending hits to the live production GA4 property.
if (GA4_ID && window.location.hostname === PRODUCTION_HOST) {
  const dataLayer = (window.dataLayer ??= []);
  // gtag.js reads the `arguments` object itself, so the shim must push it rather than an array.
  const gtag = function (..._args: unknown[]) {
    // eslint-disable-next-line prefer-rest-params
    dataLayer.push(arguments);
  };
  window.gtag = gtag;
  gtag('js', new Date());
  gtag('config', GA4_ID, {
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
  });

  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA4_ID)}`;
  document.head.append(script);
}
