import type { VercelRequest, VercelResponse } from '@vercel/node';

/**
 * Vercel Serverless CORS Proxy for third-party AI image APIs that block direct browser CORS.
 * Strictly allowlisted to official AI inference endpoints.
 */
const ALLOWED_HOSTS = new Set([
  'api.siliconflow.cn',
  'api.siliconflow.com',
  'api-inference.modelscope.cn',
  'api.together.xyz',
  'router.huggingface.co',
  'generativelanguage.googleapis.com',
  'image.pollinations.ai',
]);

export const config = {
  api: {
    bodyParser: {
      sizeLimit: '12mb',
    },
  },
};

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { url, method = 'POST', headers = {}, body } = (req.body ?? {}) as {
      url?: string;
      method?: string;
      headers?: Record<string, string>;
      body?: unknown;
    };

    if (!url || typeof url !== 'string') {
      return res.status(400).json({ error: 'Missing target url' });
    }

    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      return res.status(400).json({ error: 'Invalid target url' });
    }

    if (parsed.protocol !== 'https:' || !ALLOWED_HOSTS.has(parsed.hostname)) {
      return res.status(403).json({ error: `Host not allowed: ${parsed.hostname}` });
    }

    const forwardHeaders: Record<string, string> = {};
    for (const [k, v] of Object.entries(headers)) {
      const lower = k.toLowerCase();
      if (
        lower === 'authorization' ||
        lower === 'content-type' ||
        lower === 'x-goog-api-key' ||
        lower === 'api-revision' ||
        lower === 'accept' ||
        lower === 'x-modelscope-async-mode' ||
        lower === 'x-modelscope-task-type'
      ) {
        forwardHeaders[k] = String(v);
      }
    }

    const init: RequestInit = {
      method: method.toUpperCase(),
      headers: forwardHeaders,
    };

    if (init.method !== 'GET' && init.method !== 'HEAD' && body !== undefined) {
      init.body = typeof body === 'string' ? body : JSON.stringify(body);
    }

    const upstream = await fetch(parsed.toString(), init);
    const contentType = upstream.headers.get('content-type') || 'application/octet-stream';

    if (contentType.startsWith('image/')) {
      const arrBuf = await upstream.arrayBuffer();
      const base64 = Buffer.from(arrBuf).toString('base64');
      return res.status(upstream.status).json({
        _proxiedImage: true,
        mimeType: contentType.split(';')[0].trim(),
        base64,
      });
    }

    const text = await upstream.text();
    res.status(upstream.status);
    res.setHeader('Content-Type', contentType);
    return res.send(text);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Proxy request failed';
    return res.status(502).json({ error: message });
  }
}
