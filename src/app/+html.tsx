import { ScrollViewStyleReset } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

/**
 * Root HTML template for Expo Router's static web output.
 * This becomes dist/index.html (and the other generated route documents).
 */
export default function Root({ children }: PropsWithChildren) {
  return (
    <html lang="zh-Hant">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no" />
        <meta name="theme-color" content="#F6F2EA" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="大白小白gogogo" />
        <link rel="manifest" href="/manifest.json" />
        <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
        <link rel="icon" type="image/png" sizes="16x16" href="/favicon.png" />
        <script dangerouslySetInnerHTML={{ __html: serviceWorkerBootstrap }} />
        <ScrollViewStyleReset />
      </head>
      <body style={{ margin: 0, backgroundColor: '#F6F2EA', color: '#262522', fontFamily: 'var(--font-display)', WebkitFontSmoothing: 'antialiased' }}>{children}</body>
    </html>
  );
}

const serviceWorkerBootstrap = `
if ('serviceWorker' in navigator) {
  window.addEventListener('load', function () {
    var refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    });
    function updateServiceWorker(registration) {
      registration.update().catch(function (error) {
        console.warn('[PWA] Service Worker update failed:', error);
      });
    }
    navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' })
      .then(function (registration) {
        updateServiceWorker(registration);
        window.setInterval(function () { updateServiceWorker(registration); }, 300000);
      })
      .catch(function (error) {
        console.error('[PWA] Service Worker registration failed:', error);
      });
  });
}
`;
