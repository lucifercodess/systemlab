import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
const files = {
  'presets.js': 'text/javascript',
  'navigate.js': 'text/javascript',
  'organize.js': 'text/javascript',
  'index.html': 'text/html',
  'style.css': 'text/css',
  'studio.js': 'text/javascript',
  'domain.js': 'text/javascript',
  'model.js': 'text/javascript',
};
const port = Number(process.env.PORT || 5173);
createServer(async (req, res) => {
  const name = req.url.split('?')[0].slice(1) || 'index.html';
  if (!Object.hasOwn(files, name)) {
    res.writeHead(404).end();
    return;
  }
  try {
    const data = await readFile(new URL(name, import.meta.url));
    res.writeHead(200, {
      'Content-Type': files[name] + '; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    res.end(data);
  } catch {
    res.writeHead(500).end();
  }
}).listen(port, '127.0.0.1', () =>
  console.log('Open http://127.0.0.1:' + port),
);
