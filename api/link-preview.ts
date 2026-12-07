/* معاينة اللينك: بترجع عنوان ووصف واسم الموقع وصورة من صفحة اللينك. */

const TIMEOUT_MS = 6000;
const MAX_BYTES = 400 * 1024;
const MAX_TITLE = 200;
const MAX_DESCRIPTION = 400;
const MAX_SITE = 60;
const MAX_IMAGE = 500;

const PRIVATE_HOSTS = [
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^169\.254\./,
  /^\[::1\]$/,
  /^0\./,
];

interface Preview {
  title?: string;
  description?: string;
  siteName?: string;
  imageUrl?: string;
}

function clean(value: string | undefined, max: number): string | undefined {
  if (!value) return undefined;
  const text = value
    .replace(/<[^>]*>/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text) return undefined;
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function safeUrl(raw: string): URL | null {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
  const host = parsed.hostname;
  if (!host || PRIVATE_HOSTS.some((pattern) => pattern.test(host))) return null;
  if (!host.includes('.') && !host.startsWith('[')) return null;
  return parsed;
}

async function fetchLimited(url: string, accept: string): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        accept,
        'user-agent': 'AwradLinkPreview/1.0 (+https://track-your-soul.vercel.app)',
      },
    });
    if (!response.ok) return null;
    const reader = response.body?.getReader();
    if (!reader) {
      const text = await response.text();
      return text.slice(0, MAX_BYTES);
    }
    const decoder = new TextDecoder('utf-8');
    let received = 0;
    let out = '';
    while (received < MAX_BYTES) {
      const chunk = await reader.read();
      if (chunk.done) break;
      received += chunk.value.byteLength;
      out += decoder.decode(chunk.value, { stream: true });
    }
    void reader.cancel().catch(() => undefined);
    return out.slice(0, MAX_BYTES);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function metaContent(html: string, keys: string[]): string | undefined {
  for (const key of keys) {
    const pattern = new RegExp(
      `<meta[^>]+(?:property|name)=["']${key}["'][^>]*content=["']([^"']*)["']`,
      'i',
    );
    const alt = new RegExp(
      `<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${key}["']`,
      'i',
    );
    const found = html.match(pattern) ?? html.match(alt);
    if (found?.[1]) return found[1];
  }
  return undefined;
}

function youtubeId(url: URL): string | null {
  const host = url.hostname.replace(/^www\./, '');
  if (host === 'youtu.be') return url.pathname.slice(1).split('/')[0] || null;
  if (host === 'youtube.com' || host === 'm.youtube.com') {
    const v = url.searchParams.get('v');
    if (v) return v;
    const parts = url.pathname.split('/').filter(Boolean);
    if (parts[0] === 'shorts' || parts[0] === 'embed') return parts[1] ?? null;
  }
  return null;
}

async function youtubePreview(url: URL): Promise<Preview | null> {
  const oembed = `https://www.youtube.com/oembed?url=${encodeURIComponent(url.toString())}&format=json`;
  const raw = await fetchLimited(oembed, 'application/json');
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as { title?: string; author_name?: string; thumbnail_url?: string };
    return {
      title: clean(data.title, MAX_TITLE),
      description: clean(data.author_name, MAX_DESCRIPTION),
      siteName: 'YouTube',
      imageUrl: typeof data.thumbnail_url === 'string' && /^https:\/\//.test(data.thumbnail_url)
        ? data.thumbnail_url.slice(0, MAX_IMAGE)
        : undefined,
    };
  } catch {
    return null;
  }
}

function htmlPreview(html: string, base: URL): Preview {
  const titleTag = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
  const rawImage = metaContent(html, ['og:image', 'og:image:url', 'twitter:image', 'twitter:image:src']);
  let imageUrl: string | undefined;
  if (rawImage) {
    try {
      const resolved = new URL(rawImage, base).toString();
      if (/^https?:\/\//.test(resolved)) imageUrl = resolved.slice(0, MAX_IMAGE);
    } catch {
      imageUrl = undefined;
    }
  }
  return {
    title: clean(metaContent(html, ['og:title', 'twitter:title']) ?? titleTag, MAX_TITLE),
    description: clean(metaContent(html, ['og:description', 'twitter:description', 'description']), MAX_DESCRIPTION),
    siteName: clean(metaContent(html, ['og:site_name', 'application-name']), MAX_SITE) ?? base.hostname.replace(/^www\./, ''),
    imageUrl,
  };
}

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=604800');
  const raw = typeof req.query?.url === 'string' ? req.query.url : '';
  const url = safeUrl(raw);
  if (!url) {
    res.status(400).json({ error: 'invalid_url' });
    return;
  }

  try {
    let preview: Preview | null = null;
    if (youtubeId(url)) preview = await youtubePreview(url);
    if (!preview) {
      const html = await fetchLimited(url.toString(), 'text/html,application/xhtml+xml');
      if (html) preview = htmlPreview(html, url);
    }
    if (!preview) {
      res.status(200).json({ domain: url.hostname.replace(/^www\./, '') });
      return;
    }
    res.status(200).json({
      ...preview,
      domain: url.hostname.replace(/^www\./, ''),
    });
  } catch {
    res.status(200).json({ domain: url.hostname.replace(/^www\./, '') });
  }
}
