import http from 'node:http';
import https from 'node:https';
import { validateUrlShape, resolvePublic, BlockedUrlError, isPublicIp } from './ssrf.js';

export const FETCH_LIMITS = { timeoutMs: 10000, maxBytes: 2 * 1024 * 1024, maxRedirects: 5 };

export class FetchFailure extends Error {
  constructor(kind, msg, status = null) { super(msg); this.name = 'FetchFailure'; this.kind = kind; this.status = status; }
}

/** Default transport: node http(s) with a lookup hook that pins the socket to a checked public IP. */
export const nodeTransport = {
  request(url, { signal, maxBytes }) {
    return new Promise((resolve, reject) => {
      const mod = url.protocol === 'https:' ? https : http;
      const req = mod.request(url, {
        method: 'GET',
        signal,
        headers: { 'user-agent': 'InstanHireBot/0.1 (+job description fetcher)', accept: 'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.5', 'accept-language': 'en' },
        lookup: (hostname, opts, cb) => {
          resolvePublic(hostname).then((addrs) => {
            const a = addrs[0];
            if (!isPublicIp(a.address)) return cb(new BlockedUrlError('private address'));
            if (opts && opts.all) cb(null, [a]); else cb(null, a.address, a.family);
          }, cb);
        },
      }, (res) => {
        const chunks = [];
        let size = 0;
        res.on('data', (c) => {
          size += c.length;
          if (size > maxBytes) { req.destroy(); reject(new FetchFailure('too_large', 'The page is too large to analyze.')); return; }
          chunks.push(c);
        });
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
        res.on('error', reject);
      });
      req.on('error', reject);
      req.end();
    });
  },
};

/** Fetch a user-supplied URL safely. Returns { finalUrl, status, contentType, body (string), chain }. */
export async function fetchPublic(rawUrl, { transport = nodeTransport, resolver, limits = FETCH_LIMITS } = {}) {
  let url = validateUrlShape(rawUrl);
  const chain = [url.href];
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), limits.timeoutMs);
  try {
    for (let hop = 0; hop <= limits.maxRedirects; hop++) {
      await resolvePublic(url.hostname, resolver);
      let res;
      try {
        res = await transport.request(url, { signal: ac.signal, maxBytes: limits.maxBytes });
      } catch (err) {
        if (err instanceof BlockedUrlError || err instanceof FetchFailure) throw err;
        if (ac.signal.aborted) throw new FetchFailure('timeout', 'The page took too long to respond.');
        throw new FetchFailure('unreachable', 'We could not reach that page.');
      }
      if ([301, 302, 303, 307, 308].includes(res.status)) {
        const loc = res.headers.location;
        if (!loc) throw new FetchFailure('unreachable', 'The page redirected without a destination.');
        url = validateUrlShape(new URL(loc, url).href);
        chain.push(url.href);
        continue;
      }
      const ct = String(res.headers['content-type'] || '');
      if (res.status < 400 && ct && !/text\/html|application\/xhtml|text\/plain|application\/(ld\+)?json/i.test(ct)) throw new FetchFailure('unsupported_type', 'That link is not a web page we can read (for example, a PDF or image).', res.status);
      return { finalUrl: url.href, status: res.status, contentType: ct, body: res.body.toString('utf8'), chain };
    }
    throw new FetchFailure('unreachable', 'The link redirected too many times.');
  } finally {
    clearTimeout(timer);
  }
}
