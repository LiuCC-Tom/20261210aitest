import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const host = '127.0.0.1:18742';
const origin = 'http://' + host;
const backend = 'http://127.0.0.1:18741';
const dist = fileURLToPath(new URL('./dist/', import.meta.url));
const bodyLimit = 4096;
const routes = new Map([
  ['/api/v1/notice', 'GET'], ['/api/v1/verify', 'POST'], ['/api/v1/reset', 'POST'],
]);
const scripts = 'text/javascript; charset=utf-8';
const json = 'application/json; charset=utf-8';
const assets = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/styles.css', ['styles.css', 'text/css; charset=utf-8']],
  ['/app.mjs', ['app.mjs', scripts]],
  ['/view.mjs', ['view.mjs', scripts]],
  ['/flow.mjs', ['flow.mjs', scripts]],
  ['/camera.mjs', ['camera.mjs', scripts]],
  ['/vue.mjs', ['vue.mjs', scripts]],
]);

function failure(response, status, error) {
  response.writeHead(status, { 'Content-Type': json }).end(JSON.stringify({ error }));
}

async function forward(request, response) {
  const method = routes.get(request.url);
  if (request.method !== method) return failure(response, 405, 'method');
  if (method === 'POST' && request.headers.origin !== origin) {
    return failure(response, 403, 'denied');
  }
  const headers = { Origin: backend };
  let body;
  if (method === 'POST') {
    if (Number(request.headers['content-length']) > bodyLimit) {
      return failure(response, 413, 'too_large');
    }
    const chunks = [];
    let length = 0;
    for await (const chunk of request.iterator({ destroyOnReturn: false })) {
      length += chunk.length;
      if (length > bodyLimit) {
        request.resume();
        return failure(response, 413, 'too_large');
      }
      chunks.push(chunk);
    }
    body = Buffer.concat(chunks, length);
    if (request.headers['content-type']) headers['Content-Type'] = request.headers['content-type'];
  }
  const upstream = await fetch(backend + request.url, {
    method, headers, body, signal: AbortSignal.timeout(8000), redirect: 'error',
  });
  if (upstream.status === 204) {
    response.writeHead(204).end();
  } else {
    const content = Buffer.from(await upstream.arrayBuffer());
    response.writeHead(upstream.status, { 'Content-Type': json }).end(content);
  }
}

export function createKioskHost(directory = dist) {
  return createServer({ requestTimeout: 15_000, headersTimeout: 10_000 }, async (request, response) => {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Referrer-Policy', 'no-referrer');
    response.setHeader('Permissions-Policy', 'camera=(self), microphone=()');
    response.setHeader('Content-Security-Policy',
      "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");

    if (request.headers.host !== host || (request.headers.origin && request.headers.origin !== origin)) {
      return failure(response, 403, 'denied');
    }
    if (routes.has(request.url)) {
      try {
        return await forward(request, response);
      } catch {
        if (!response.destroyed) return failure(response, 503, 'unavailable');
        return;
      }
    }
    const asset = assets.get(request.url);
    if (!asset) return failure(response, 404, 'unknown_route');
    if (request.method !== 'GET' && request.method !== 'HEAD') return failure(response, 405, 'method');
    try {
      const [file, contentType] = asset;
      const content = await readFile(resolve(directory, file));
      response.writeHead(200, { 'Content-Type': contentType }).end(request.method === 'HEAD' ? undefined : content);
    } catch {
      if (!response.destroyed) return failure(response, 503, 'build_required');
    }
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 3 || process.argv[2] !== '--test-kiosk') {
    process.exitCode = 2;
  } else {
    createKioskHost()
      .on('error', () => {
        console.error('無法啟動本機前端測試站。');
        process.exitCode = 3;
      })
      .listen(18742, '127.0.0.1', () => console.log('測試專用前端 ' + origin));
  }
}
