/**
 * Remote MCP transport: stateless Streamable HTTP at POST /mcp, mounted in
 * the existing backend so Diana's Claude reaches the same DB and service
 * layer as the app. Stateless = a fresh server per request, no session to
 * leak or pin to one instance; the coach token is verified on every request
 * before any MCP handling. JSON responses (no SSE stream needed — every tool
 * is a plain request/response).
 */
const express = require('express');
const { StreamableHTTPServerTransport } = require('@modelcontextprotocol/sdk/server/streamableHttp.js');
const { createMcpServer } = require('./server');
const { requireCoachToken } = require('./auth');
const { photoUploadHandler, photoUploadPageHandler } = require('./photos');

// Small fixed-window limiter per IP. Tokens are 256-bit random, so this is
// abuse/cost protection, not the security boundary. Per-process: behind a
// load balancer each instance keeps its own window.
const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = Number(process.env.MCP_RATE_LIMIT_PER_MINUTE) || 300;
const hits = new Map();
function rateLimit(req, res, next) {
  const now = Date.now();
  const key = req.ip || 'unknown';
  const entry = hits.get(key);
  if (!entry || now - entry.start >= WINDOW_MS) {
    hits.set(key, { start: now, count: 1 });
    if (hits.size > 10000) hits.clear();
    return next();
  }
  entry.count += 1;
  if (entry.count > MAX_PER_WINDOW) {
    return res.status(429).json({
      jsonrpc: '2.0',
      error: { code: -32000, message: 'Too many MCP requests this minute. Slow down and retry.' },
      id: null,
    });
  }
  return next();
}

const router = express.Router();

router.post('/', rateLimit, requireCoachToken, async (req, res) => {
  const allowedHosts = String(process.env.MCP_ALLOWED_HOSTS || '')
    .split(',').map((h) => h.trim()).filter(Boolean);
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined, // stateless
    enableJsonResponse: true,
    ...(allowedHosts.length
      ? { allowedHosts, enableDnsRebindingProtection: true }
      : {}),
  });
  const server = createMcpServer(req.mcpAuth, { transport: 'http' });
  res.on('close', () => { transport.close().catch(() => {}); server.close().catch(() => {}); });
  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    console.error('[mcp] HTTP request failed:', err?.message);
    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: '2.0',
        error: { code: -32603, message: 'Internal MCP server error.' },
        id: null,
      });
    }
  }
});

// One-time signed recipe-photo upload (photos.js): raw file body, no MCP
// token — the signed URL is the credential, scoped to one recipe for 15
// minutes. Under /mcp so vercel.json's /mcp/(.*) rewrite reaches it.
// GET on the same one-time URL is Diana's phone page: tap link, pick photo.
router.get('/photo-upload/:token', rateLimit, photoUploadPageHandler);
router.put('/photo-upload/:token', rateLimit, photoUploadHandler);
router.post('/photo-upload/:token', rateLimit, photoUploadHandler);
router.put('/photo-upload', rateLimit, photoUploadHandler);
router.post('/photo-upload', rateLimit, photoUploadHandler);

// Stateless server: no standalone SSE stream, no session to delete.
const methodNotAllowed = (req, res) => res.status(405).json({
  jsonrpc: '2.0',
  error: { code: -32000, message: 'Method not allowed. This MCP server is stateless Streamable HTTP: POST only.' },
  id: null,
});
router.get('/', methodNotAllowed);
router.delete('/', methodNotAllowed);

module.exports = router;
