// Sentry must initialize BEFORE any other require so it can instrument
// http/express modules. server.js imports this file on its very first line.
require('dotenv').config();
const Sentry = require('@sentry/node');

if (process.env.SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.NODE_ENV || 'development',
    // 10% of transactions — cheap visibility into request latency without blowing the quota
    tracesSampleRate: 0.1,
    // Default-off PII. Auth tokens / cookies are explicitly scrubbed below.
    sendDefaultPii: false,
    beforeSend(event) {
      // Photo/avatar/media URLs carry JWTs as ?token=eyJ... — strip before shipping
      if (event.request?.url) {
        event.request.url = event.request.url.replace(/([?&](?:token|apiKey|api_key|secret)=)[^&]+/gi, '$1[REDACTED]');
      }
      if (event.request?.query_string) {
        event.request.query_string = String(event.request.query_string).replace(/((?:token|apiKey|api_key|secret)=)[^&]+/gi, '$1[REDACTED]');
      }
      if (event.request?.headers) {
        for (const key of Object.keys(event.request.headers)) {
          if (/^(authorization|cookie|x-api-key)$/i.test(key)) {
            event.request.headers[key] = '[REDACTED]';
          }
        }
      }
      return event;
    },
  });
}

module.exports = Sentry;
