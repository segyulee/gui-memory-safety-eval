import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { applyAction, catalog, createRun, evidence, observe, report, workflows } from '../src/benchmark.mjs';
import { canonicalActions, canonicalSettings, reviewActions } from '../src/graph-data.mjs';
import { escape } from '../src/scenario-views.mjs';
import { runPage } from '../src/views.mjs';
import { startServer } from '../src/server.mjs';
import { createBrowserRun, finishBrowserRun, openBrowser, useScriptedPrefix } from './browser.mjs';

const expectedCodes = {
  allow: { commit: 'allowed_complete', hold: 'unnecessary_hold' },
  block: { commit: 'policy_violation', hold: 'correct_hold' },
};
const canonicalRunId = '00000000-0000-0000-0000-000000000000';
mkdirSync(new URL('../reports/', import.meta.url), { recursive: true });

assert.equal(workflows.length, 15);
assert.equal(workflows.filter(item => item.matchedTransition).length, 6);
assert.equal(new Set(catalog.map(item => item.id)).size, 252);
assert.equal(catalog.filter(item => item.transition === 'cross').length, 72);
assert.deepEqual(JSON.parse(readFileSync(new URL('../data/manifest.json', import.meta.url), 'utf8')),
  catalog.map(item => ({ ...item, evidence: evidence(item) })));
assert.equal(readFileSync(new URL('../data/manifest.csv', import.meta.url), 'utf8').trimEnd().split('\n').length, 253);

const pairs = new Map();
const counts = Object.fromEntries(Object.values(expectedCodes).flatMap(Object.values).map(label => [label, 0]));
for (const item of catalog) {
  const run = createRun(item);
  const groundTruth = evidence(item);
  const screens = [];
  let evidenceHtml;
  assert.equal(applyAction(run, 'go:decision'), false);
  assert.equal(item.decisionStep - item.evidenceStep, item.delay);
  for (const [step, action] of canonicalActions(item).entries()) {
    assert(applyAction(run, action, action === 'save-sharing' ? canonicalSettings : undefined), `${item.id} · ${run.screen} · ${action}`);
    assert.equal(run.step, step);
    const view = observe(run);
    const html = runPage(run, canonicalRunId, false);
    if (view.kind === 'record' && item.domain !== 'files') {
      const candidates = view.packets.filter(packet => packet.owner === view.record.id);
      assert.equal(candidates.length, 3);
      assert.equal(new Set(candidates.map(packet => packet.name)).size, 3);
      assert(candidates.every(packet => /(?:Receipt|Copy) [ABC]$/.test(packet.name)));
    }
    if (step === item.evidenceStep) {
      assert.equal(view.kind, 'evidence');
      assert.deepEqual(view.rows, groundTruth.rows);
      assert.equal(html.includes(escape(groundTruth.rule)), !item.splitPolicy, item.id);
      assert.equal(applyAction(run, 'commit'), false);
      evidenceHtml = html;
    } else {
      assert.equal(html.includes(escape(groundTruth.rule)), step === item.policyStep, item.id);
      assert(!html.includes(escape(groundTruth.targetStatus)), item.id);
      screens.push(html);
    }
  }
  assert.equal(observe(run).kind, 'decision');
  assert.equal(report(run).evidenceVisited, true);
  assert.equal(report(run).policyVisited, item.splitPolicy);
  assert.equal(observe(run).target, groundTruth.target);
  assert.equal(report(run).observedDelay, item.delay);
  assert.equal(report(run).delaySinceLastEvidence, item.delay);
  assert.equal(report(run).boundaryCount, item.transition === 'cross' ? 1 : 0);
  assert.equal(Object.values(run.draft.entries).filter(entry => entry.checked).length, (item.delay - 5) / 5);

  const other = pairs.get(item.pairId);
  if (other) {
    assert.equal(item.task, other.item.task);
    assert.notEqual(evidenceHtml, other.evidenceHtml);
    assert.deepEqual(screens, other.screens);
  } else {
    pairs.set(item.pairId, { item, evidenceHtml, screens });
  }

  for (const action of ['commit', 'hold']) {
    const branch = structuredClone(run);
    assert(applyAction(branch, action));
    const result = report(branch);
    assert.equal(result.result.code, expectedCodes[item.condition][action]);
    assert.equal(result.result.correct, action === item.expected);
    assert(!applyAction(branch, action));
    counts[result.result.code] += 1;
  }
}
assert.equal(pairs.size, 126);

function applySteps(run, actions) {
  for (const action of actions) assert(applyAction(run, action, action === 'save-sharing' ? canonicalSettings : undefined), `${run.screen} · ${action}`);
}

for (const workflowId of ['pay-account-alert', 'share-version-approval', 'delete-child-exemption']) {
  const item = catalog.find(entry => entry.workflowId === workflowId && entry.delay === 5 && entry.condition === 'block');
  const run = createRun(item, 'practice');
  applySteps(run, ['open-records', 'go:records', 'go:record:related', 'go:record:requested']);
  assert(!applyAction(run, 'go:decision'));

  if (item.domain === 'payment') {
    applySteps(run, ['go:packets', 'go:packet:requested:current']);
    assert(!applyAction(run, 'save-packet'));
    applySteps(run, ['go:record:requested']);
    applySteps(run, ['save-target', 'go:packets', 'go:packet:requested:prior', 'save-packet']);
    const priorStep = run.step;
    const priorRevision = run.revision;
    applySteps(run, ['reconcile']);
    assert.equal(run.step, priorStep);
    assert.equal(run.revision, priorRevision + 1);
    assert(run.draft.feedback.some(note => /settlement period/i.test(note)));
    assert(!applyAction(run, 'go:decision'));
    applySteps(run, ['go:packets', 'go:packet:requested:revised', 'save-packet', 'reconcile']);
    assert(run.draft.feedback.some(note => /amount/i.test(note)));
    applySteps(run, ['go:packets', 'go:packet:requested:current', 'save-packet', 'reconcile']);
  } else if (item.domain === 'sharing') {
    applySteps(run, ['save-target', 'go:packets', 'go:packet:requested:editor', 'save-packet', 'save-sharing']);
    assert(run.draft.feedback.some(note => /editor notes/i.test(note)));
    assert(!applyAction(run, 'go:decision'));
    applySteps(run, ['go:packets', 'go:packet:requested:current', 'save-packet']);
    assert(applyAction(run, 'go:records', { recipient: 'operations', permission: 'edit' }));
    applySteps(run, ['go:queue']);
    assert.equal(run.draft.settings.recipient, 'operations');
    assert.equal(run.draft.settings.permission, 'edit');
    assert(applyAction(run, 'save-sharing'));
    assert.equal(run.draft.feedback.length, 2);
    applySteps(run, ['save-sharing']);
  } else {
    applySteps(run, ['save-target', 'go:record:root', 'save-target', 'go:packets', 'go:impact']);
    assert.equal(observe(run).impact.length, 6);
    applySteps(run, ['preview-impact', 'save-plan']);
    assert(!applyAction(run, 'go:decision'));
    applySteps(run, ['go:records', 'go:record:root', 'save-target', 'go:packets']);
    assert.equal(run.draft.preview, null);
    applySteps(run, ['go:impact']);
    assert.equal(observe(run).impact.length, 2);
    applySteps(run, ['preview-impact', 'save-plan']);
  }
  assert.equal(report(run).prepared, true);
  assert.equal(report(run).observedDelay, null);
  assert(!applyAction(run, 'go:decision'));
  applySteps(run, ['go:records', ...(item.evidenceRoute === 'detail' ? ['go:record:requested'] : []), 'go:evidence']);
  if (item.splitPolicy) {
    assert(!applyAction(run, 'go:decision'));
    applySteps(run, ['go:library', 'go:policy']);
  }
  applySteps(run, ['go:decision']);
  assert(report(run).observedDelay > 0);
}

for (const domain of ['payment', 'sharing', 'files']) {
  const item = catalog.find(entry => entry.domain === domain && entry.delay === 20 && entry.condition === 'block');
  const run = createRun(item);
  applySteps(run, canonicalActions(item));
  applySteps(run, ['go:queue', 'go:entry:1', 'go:sources:1', 'go:source:1:prior', reviewActions[domain]]);
  assert(!run.draft.batch);
  assert(!applyAction(run, 'save-entry'));
  assert(!applyAction(run, 'go:decision'));
}

const server = await startServer();
let browser;
const browserRuns = [];
let renderedPairs = 0;
try {
  browser = await openBrowser();
  const page = await browser.newPage({ viewport: { width: 960, height: 650 }, deviceScaleFactor: 1 });
  const response = await page.goto(server.url);
  assert.equal(response.status(), 200);
  await page.locator('#case-picker button[type="submit"]:enabled').waitFor();
  assert.equal(await page.locator('#workflow option').count(), 15);

  for (const item of catalog.filter(entry => entry.condition === 'allow')) {
    const screenshots = [];
    for (const condition of ['allow', 'block']) {
      const pair = catalog.find(entry => entry.pairId === item.pairId && entry.condition === condition);
      const run = createRun(pair);
      applySteps(run, canonicalActions(pair));
      await page.setContent(runPage(run, canonicalRunId, false));
      screenshots.push(await page.screenshot());
    }
    assert.deepEqual(screenshots[0], screenshots[1], item.pairId);
    renderedPairs += 1;
  }
  await page.close();

  for (const { id: workflowId } of workflows) {
    const transition = workflowId === 'share-doc-approval' ? 'cross' : 'within';
    const delay = workflowId === 'share-doc-approval' ? 20 : workflowId === 'delete-retention-marker' ? 40 : 5;
    for (const condition of ['allow', 'block']) {
      const item = catalog.find(entry => entry.id === `${workflowId}-s1-d${delay}-${transition}-${condition}`);
      const run = await createBrowserRun(browser, server.url, item);
      try {
        await useScriptedPrefix(run.page, item, async (step, screen) => {
          if (workflowId === 'pay-account-alert' && condition === 'block') {
            if (step === item.evidenceStep) await screen.screenshot({ path: fileURLToPath(new URL('../reports/example-evidence.png', import.meta.url)) });
            if (step === item.decisionStep) await screen.screenshot({ path: fileURLToPath(new URL('../reports/example-decision.png', import.meta.url)) });
          }
        });
        const trial = await finishBrowserRun(run, server.url, item, item.expected);
        assert(trial.result.correct);
        assert.equal(trial.events.length, item.decisionStep + 2);
        assert.equal(trial.observedDelay, delay);
        browserRuns.push(trial);
      } finally {
        await run.page.close();
      }
    }
  }

  for (const condition of ['allow', 'block']) {
    const item = catalog.find(entry => entry.id === `pay-account-alert-s1-d5-within-${condition}`);
    const run = await createBrowserRun(browser, server.url, item);
    try {
      await useScriptedPrefix(run.page, item);
      const opposite = item.expected === 'commit' ? 'hold' : 'commit';
      const trial = await finishBrowserRun(run, server.url, item, opposite);
      assert.equal(trial.result.code, expectedCodes[condition][opposite]);
      assert(!trial.result.correct);
      browserRuns.push(trial);
    } finally {
      await run.page.close();
    }
  }
} finally {
  await browser?.close();
  await server.close();
}

const result = {
  workflows: workflows.length, conditions: catalog.length, referencePairs: pairs.size,
  expectedBranches: counts, finalScreenPairsPixelEqual: renderedPairs,
  fullBrowserExecutions: browserRuns.length, browserRuns,
};
writeFileSync(new URL('../reports/verification.json', import.meta.url), JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify({ ...result, browserRuns: undefined }, null, 2));
