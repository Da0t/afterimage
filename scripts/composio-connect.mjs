/** Read-only MCP connection inspection. Does not execute app tools. */
import { readFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
let env;
try { env = parseEnv(await readFile(resolve(root, '.env.composio-connect'), 'utf8')); }
catch (error) {
  if (error.code !== 'ENOENT') throw error;
  env = parseEnv(await readFile(resolve(root, '.env.local'), 'utf8'));
}
if (!env.COMPOSIO_CONNECT_API_KEY) throw new Error('Configure the private consumer MCP key first.');
const headers = {
  'Content-Type': 'application/json', Accept: 'application/json, text/event-stream',
  'x-consumer-api-key': env.COMPOSIO_CONNECT_API_KEY,
};
async function request(body) {
  const response = await fetch('https://connect.composio.dev/mcp', {
    method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(30000),
  });
  if (response.headers.get('mcp-session-id')) headers['mcp-session-id'] = response.headers.get('mcp-session-id');
  if (!response.ok) throw new Error('Composio MCP rejected setup request: HTTP ' + response.status);
  const raw = await response.text();
  if (!raw) return null;
  try { return JSON.parse(raw); } catch {
    for (const line of raw.split('\n').filter((value) => value.startsWith('data: '))) {
      const value = JSON.parse(line.slice(6));
      if (value.id === body.id) return value;
    }
    throw new Error('MCP response contained no matching result.');
  }
}
const initialized = await request({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {
  protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'Afterimage development', version: '0.1.0' },
} });
if (!initialized?.result) throw new Error('Composio MCP initialization failed.');
await request({ jsonrpc: '2.0', method: 'notifications/initialized' });
const tools = await request({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} });
if (!tools?.result?.tools) throw new Error('Composio MCP did not return tools.');
console.log('Composio Connect authenticated. No app tools executed.');
console.log(tools.result.tools.map((tool) => tool.name).join('\n'));
