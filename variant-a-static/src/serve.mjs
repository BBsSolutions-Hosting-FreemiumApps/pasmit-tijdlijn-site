#!/usr/bin/env node
// Lokale preview-server: node src/serve.mjs
//   NODE_ENV=staging STAGING_USER=user STAGING_PASS=pass PORT=4321 node src/serve.mjs
// Productie-achtig lokaal: NODE_ENV=production node src/serve.mjs (debug → 404, geen noindex, geen auth)
// Fail-safe: NODE_ENV ontbreekt → preview-gedrag (noindex); alleen expliciete production is live.
import { createServer } from 'node:http';
import { handleRequest } from './server.mjs';

const port = Number(process.env.PORT ?? 4321);

createServer(async (req, res) => {
  const request = new Request(`http://localhost:${port}${req.url}`, { method: req.method, headers: req.headers });
  const response = await handleRequest(request, process.env);
  res.writeHead(response.status, Object.fromEntries(response.headers));
  res.end(await response.text());
}).listen(port, () =>
  console.log(`variant-a preview op http://localhost:${port} (NODE_ENV=${process.env.NODE_ENV ?? 'ontbreekt → fail-safe preview (noindex)'})`)
);
