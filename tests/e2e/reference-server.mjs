import { createServer } from 'node:http';
import { readFile, readdir } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';

const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
};

// Check each path segment against the directory listing to simulate Linux case rules on Windows.
export async function openReferenceServer(directory) {
  const root = resolve(directory);
  const server = createServer(async (request, response) => {
    try {
      const url = new URL(request.url, 'http://127.0.0.1');
      const segments = decodeURIComponent(url.pathname).split('/').filter(Boolean);
      let path = root;
      for (const segment of segments) {
        if (segment === '.' || segment === '..' || /[\\:]/.test(segment) || !(await readdir(path)).includes(segment)) {
          response.writeHead(404).end();
          return;
        }
        path = join(path, segment);
      }
      const data = await readFile(path);
      const type = contentTypes[extname(path)] ?? 'application/octet-stream';
      const range = request.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
      if (range) {
        const start = Number(range[1]);
        const end = Math.min(range[2] ? Number(range[2]) : data.length - 1, data.length - 1);
        if (start > end) {
          response.writeHead(416, { 'Content-Range': `bytes */${data.length}` }).end();
          return;
        }
        response.writeHead(206, {
          'Content-Type': type,
          'Content-Length': end - start + 1,
          'Content-Range': `bytes ${start}-${end}/${data.length}`,
          'Accept-Ranges': 'bytes',
        }).end(data.subarray(start, end + 1));
        return;
      }
      response.writeHead(200, { 'Content-Type': type, 'Content-Length': data.length }).end(data);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise((listening, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', listening);
  });
  return { url: `http://127.0.0.1:${server.address().port}`, close: () => server.close() };
}
