const resolverCache = new Map<string, string>();

function getResolverUrl(): string {
  const configured = process.env.EXPO_PUBLIC_MAPS_LINK_RESOLVER_URL?.trim();
  if (configured) return `${configured.replace(/\/$/u, '')}/api/resolve-google-maps-link`;
  if (typeof window !== 'undefined') return `${window.location.origin}/api/resolve-google-maps-link`;
  return 'https://travel-app-roan-alpha.vercel.app/api/resolve-google-maps-link';
}

/** Expand a Google Maps short link through the app's own Vercel Function. */
export function resolveGoogleMapsShortUrl(shortUrl: string, signal?: AbortSignal): Promise<string> {
  const cached = resolverCache.get(shortUrl);
  if (cached) return Promise.resolve(cached);

  return fetch(getResolverUrl(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: shortUrl }),
    signal,
  }).then(async (response) => {
    const payload = await response.json() as { url?: unknown; error?: unknown };
    if (!response.ok || typeof payload.url !== 'string') {
      throw new Error(typeof payload.error === 'string' ? payload.error : 'maps_link_resolution_failed');
    }
    resolverCache.set(shortUrl, payload.url);
    return payload.url;
  });
}
