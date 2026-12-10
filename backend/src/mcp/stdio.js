#!/usr/bin/env node
/**
 * Local stdio MCP entry — for Jake's Claude Code / Claude Desktop testing
 * against a local or dev database. NOT how Diana connects in production:
 * stdio needs MONGODB_URI on the machine, and DB credentials never go to a
 * coach's laptop. Diana uses the remote HTTPS endpoint with her coach token
 * (docs/mcp-diana.md).
 *
 *   MONGODB_URI=... SAZON_MCP_TOKEN=... node src/mcp/stdio.js
 *
 * stdout is the MCP channel: everything human-readable goes to stderr.
 */
require('../config/loadEnv');
const mongoose = require('mongoose');
const { StdioServerTransport } = require('@modelcontextprotocol/sdk/server/stdio.js');
const { createMcpServer } = require('./server');
const { verifyCoachToken } = require('./auth');

async function main() {
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is required');
  if (!process.env.SAZON_MCP_TOKEN) {
    throw new Error('SAZON_MCP_TOKEN is required (create one: npm run mcp:token -- create --email <coach email>)');
  }
  await mongoose.connect(process.env.MONGODB_URI);
  const auth = await verifyCoachToken(process.env.SAZON_MCP_TOKEN);
  if (!auth) throw new Error('SAZON_MCP_TOKEN is not a valid, unrevoked coach token');
  const server = createMcpServer(auth, { transport: 'stdio' });
  await server.connect(new StdioServerTransport());
  console.error('[mcp] sparkd-sazon-coach ready on stdio');
}

main().catch((err) => {
  console.error(`[mcp] ${err.message}`);
  process.exit(1);
});
