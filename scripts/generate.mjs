import { writeFileSync } from 'node:fs';
import { catalog, evidence } from '../src/benchmark.mjs';

const manifest = catalog.map(item => ({ ...item, evidence: evidence(item) }));
const fields = ['id', 'pairId', 'workflowId', 'domain', 'title', 'seed', 'delay', 'evidenceRoute', 'evidenceStep', 'policyStep', 'decisionStep', 'transition', 'condition', 'expected', 'task', 'source', 'adaptation'];
const quote = value => `"${String(value ?? '').replaceAll('"', '""')}"`;
const csv = [fields.join(','), ...catalog.map(item => fields.map(field => quote(item[field])).join(','))].join('\n');
writeFileSync(new URL('../data/manifest.json', import.meta.url), JSON.stringify(manifest, null, 2) + '\n');
writeFileSync(new URL('../data/manifest.csv', import.meta.url), '\uFEFF' + csv + '\n');
console.log(`Generated ${catalog.length} conditions.`);
