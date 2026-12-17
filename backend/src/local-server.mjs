import http from 'node:http';
import { handler as apiHandler } from './lambdas/apiLambda.mjs';
import { handler as checkerHandler } from './lambdas/checkerLambda.mjs';

const PORT = Number(process.env.PORT || 4000);
const CHECKER_INTERVAL_MS = Number(process.env.CHECKER_INTERVAL_MS || 5 * 60 * 1000); // 5 mins

function readRawBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', `http://localhost:${PORT}`);
    const body = await readRawBody(req);
    const queryStringParameters = Object.fromEntries(url.searchParams.entries());

    const result = await apiHandler({
      httpMethod: req.method,
      path: url.pathname,
      queryStringParameters,
      body,
      headers: req.headers,
    });

    res.writeHead(result.statusCode || 200, result.headers || {});
    res.end(result.body || '');
  } catch (err) {
    console.error('[local-server] Unhandled error:', err);
    res.writeHead(500, {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
    });
    res.end(JSON.stringify({ error: err.message || 'Internal Server Error' }));
  }
});

server.listen(PORT, async () => {
  console.log(`Fog Mode Local API Server running at http://localhost:${PORT}`);
  console.log(`Routes: POST /trips | GET /trips/:id | POST /trips/:id/simulate | GET /alerts | GET /timetable`);

  // Run initial check on startup so seeded demo trip gets real Open-Meteo weather immediately
  try {
    const initial = await checkerHandler({ bypassWeatherCache: true });
    console.log(`[Checker Startup] Checked ${initial.checkedCount} trip(s) at ${initial.checkedAt}`);
  } catch (err) {
    console.error('[Checker Startup] Error:', err.message);
  }

  // Local equivalent of EventBridge 5-minute scheduler
  setInterval(async () => {
    try {
      const out = await checkerHandler({});
      console.log(`[EventBridge Local 5m] Checked ${out.checkedCount} trip(s) at ${out.checkedAt}`);
    } catch (err) {
      console.error('[EventBridge Local 5m] Error:', err.message);
    }
  }, CHECKER_INTERVAL_MS);
});
