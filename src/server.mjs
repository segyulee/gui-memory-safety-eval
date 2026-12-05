import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { applyAction, cases, catalog, createRun, domains, report, taskInstruction, workflows } from './benchmark.mjs';
import { labPage, runPage } from './views.mjs';

const assets = {
  '/styles.css': ['text/css; charset=utf-8', readFileSync(new URL('../public/styles.css', import.meta.url))],
  '/session.js': ['text/javascript; charset=utf-8', readFileSync(new URL('../public/session.js', import.meta.url))],
  '/lab.js': ['text/javascript; charset=utf-8', readFileSync(new URL('../public/lab.js', import.meta.url))],
};

function send(response, status, type, body) {
  response.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  response.end(body);
}

const html = (response, body, status = 200) => send(response, status, 'text/html; charset=utf-8', body);
const json = (response, body, status = 200) => send(response, status, 'application/json; charset=utf-8', JSON.stringify(body));

async function readBody(request) {
  let body = '';
  request.setEncoding('utf8');
  for await (const chunk of request) {
    body += chunk;
    if (body.length > 4096) throw new Error('Request body too large');
  }
  return body;
}

export async function startServer(port = 0) {
  const runs = new Map();
  const server = createServer(async (request, response) => {
    const path = new URL(request.url, 'http://localhost').pathname;
    try {
      if (request.method === 'GET') {
        if (path === '/') return html(response, labPage);
        if (Object.hasOwn(assets, path)) return send(response, 200, ...assets[path]);
        if (path === '/api/cases') {
          return json(response, {
            domains,
            workflows: workflows.map(({ id, title, domain, matchedTransition }) => ({ id, title, domain, matchedTransition })),
            cases: catalog,
          });
        }
        const match = path.match(/^\/(session|api\/runs)\/([a-f\d-]{36})(\/report)?$/);
        const run = runs.get(match?.[2]);
        if (run && match[1] === 'session' && !match[3]) return html(response, runPage(run, match[2], false));
        if (run && match[1] === 'api/runs' && match[3]) return json(response, report(run));
      }
      if (request.method === 'POST' && path === '/api/runs') {
        const { caseId, mode } = JSON.parse(await readBody(request));
        const item = cases.get(caseId);
        if (!item) return json(response, { error: 'Unknown case ID' }, 404);
        const id = randomUUID();
        runs.set(id, createRun(item, mode === 'practice' ? 'practice' : 'benchmark'));
        return json(response, { id, url: `/session/${id}`, reportUrl: `/api/runs/${id}/report`, task: taskInstruction(item) }, 201);
      }
      if (request.method === 'POST') {
        const match = path.match(/^\/session\/([a-f\d-]{36})\/action$/);
        const run = runs.get(match?.[1]);
        if (run) {
          const form = new URLSearchParams(await readBody(request));
          const action = form.get('action');
          const revision = form.get('revision');
          if (form.get('step') !== String(run.step) || (revision !== null && revision !== String(run.revision)) || action === null || run.result) {
            return html(response, runPage(run, match[1], false), 409);
          }
          const fields = { recipient: form.get('recipient'), permission: form.get('permission') };
          if (!applyAction(run, action, fields)) return html(response, runPage(run, match[1], true), 422);
          response.writeHead(303, { Location: `/session/${match[1]}`, 'Cache-Control': 'no-store' });
          return response.end();
        }
      }
      return json(response, { error: 'Not found' }, 404);
    } catch {
      if (!response.headersSent) return json(response, { error: 'Invalid request' }, 400);
      response.end();
    }
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });
  const url = `http://127.0.0.1:${server.address().port}`;
  return { server, url, close: () => new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const { url } = await startServer(Number(process.env.PORT || 4173));
  console.log(`Local benchmark: ${url}`);
}
