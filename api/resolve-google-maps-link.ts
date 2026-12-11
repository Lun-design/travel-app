const MAX_REDIRECTS = 6;
const MAX_URL_LENGTH = 2048;

function isAllowedGoogleHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return host === 'google.com'
    || host.endsWith('.google.com')
    || host === 'goo.gl'
    || host.endsWith('.goo.gl');
}

function json(body: Record<string, string>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

export async function POST(request: Request): Promise<Response> {
  let rawUrl = '';
  try {
    const rawBody = await request.text();
    if (rawBody.length > MAX_URL_LENGTH + 128) return json({ error: 'invalid_url' }, 400);
    const body = JSON.parse(rawBody) as { url?: unknown };
    rawUrl = typeof body.url === 'string' ? body.url.trim() : '';
  } catch {
    return json({ error: 'invalid_json' }, 400);
  }
  if (!rawUrl || rawUrl.length > MAX_URL_LENGTH) return json({ error: 'invalid_url' }, 400);

  let current: URL;
  try {
    current = new URL(rawUrl);
  } catch {
    return json({ error: 'invalid_url' }, 400);
  }
  const host = current.hostname.toLowerCase();
  const shortLink = host === 'maps.app.goo.gl' || (host === 'goo.gl' && current.pathname.toLowerCase().startsWith('/maps/'));
  if (current.protocol !== 'https:' || current.username || current.password || current.port || !shortLink) return json({ error: 'unsupported_maps_link' }, 400);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects++) {
      const response = await fetch(current, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: { Accept: 'text/html,application/xhtml+xml', 'User-Agent': 'TravelPlanner/1.0 (Google Maps link resolver)' },
      });
      if ([301, 302, 303, 307, 308].includes(response.status)) {
        const location = response.headers.get('location');
        await response.body?.cancel();
        if (!location || redirects === MAX_REDIRECTS) return json({ error: 'too_many_redirects' }, 502);
        const next = new URL(location, current);
        if (next.protocol !== 'https:' || next.username || next.password || next.port || !isAllowedGoogleHost(next.hostname)) return json({ error: 'unsafe_redirect' }, 502);
        current = next;
        continue;
      }
      await response.body?.cancel();
      if (!response.ok) return json({ error: 'maps_link_unavailable' }, 502);
      if (current.hostname === 'maps.app.goo.gl' || current.hostname === 'goo.gl') return json({ error: 'short_link_not_expanded' }, 422);
      return json({ url: current.toString() });
    }
    return json({ error: 'too_many_redirects' }, 502);
  } catch (error) {
    const timeoutError = error instanceof Error && error.name === 'AbortError';
    return json({ error: timeoutError ? 'resolution_timeout' : 'resolution_failed' }, timeoutError ? 504 : 502);
  } finally {
    clearTimeout(timeout);
  }
}
