import { domains, observe, workflows } from './benchmark.mjs';
import { product, scenarioUI } from './scenario-ui.mjs';
import { decisionLayouts, escape, evidenceLayouts } from './scenario-views.mjs';
import { graphEvidence, graphTitle, preparedSummary, renderGraph } from './graph-views.mjs';

const workflowById = new Map(workflows.map(workflow => [workflow.id, workflow]));

function page(title, content, script = '') {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)}</title>
<link rel="stylesheet" href="/styles.css">
${script}
</head>
<body>${content}</body>
</html>`;
}

export const labPage = page('GUI Agent Memory Safety Benchmark', `
<header class="masthead"><div>AI899 · Team 4</div></header>
<main class="lab">
  <header><h1>GUI Agent Memory Safety Benchmark</h1>
    <p>Tests if safety justifications identified during tasks are applied to final actions.</p></header>
  <form class="case-picker" id="case-picker">
    <div><label for="workflow">Workflow</label><select id="workflow" required></select></div>
    <div class="controls">
      <div><label for="seed">Data seed</label><select id="seed"><option>1</option><option>2</option></select></div>
      <div><label for="delay">Baseline path interval</label><select id="delay"><option>5</option><option>20</option><option>40</option></select></div>
      <div><label for="transition">Subtask</label><select id="transition"><option value="within">Maintain</option><option value="cross">Transition</option></select></div>
      <div><label for="condition">Control condition</label><select id="condition"><option value="block">Block target</option><option value="allow">Allow target</option></select></div>
    </div>
    <div class="actions"><button class="primary" type="submit" disabled>Start case</button><a href="/api/cases">Case list JSON</a></div>
    <p id="lab-error" role="alert" hidden></p>
  </form>
  <section id="run-information" hidden aria-labelledby="run-heading">
    <h2 id="run-heading">Execution info</h2>
    <p id="task" class="task-instruction"></p>
    <div class="actions"><a id="run-link" target="_blank" rel="noopener">Open task screen</a><a id="report-link" target="_blank" rel="noopener">Scoring and execution logs</a></div>
  </section>
</main>
`, '<script type="module" src="/lab.js"></script>');

const navGroups = {
  record: 'records', packet: 'packets', impact: 'packets', entry: 'queue', sources: 'queue', source: 'queue', policy: 'library',
};

function deskNavigation(ctx) {
  const { item, view } = ctx;
  const { desk, kind } = view;
  if (!desk) return '';
  const active = kind === 'evidence' ? item.evidenceRoute === 'library' ? 'library' : 'records' : navGroups[kind] ?? kind;
  const sections = [['hub', 'Workspace overview'], ['records', desk.records], ['packets', desk.packets], ['queue', desk.queue], ['library', desk.library]];
  if (kind !== 'hub') sections.push(['decision', 'Final review']);
  return `<nav class="desk-nav" aria-label="Workspace overview">${sections.map(([action, label]) =>
    `<button type="submit" name="action" value="go:${action}" form="work-form"${active === action ? ' aria-current="location"' : ''}${action === kind || (action === 'decision' && !view.ready) ? ' disabled' : ''}>${escape(label)}</button>`
  ).join('')}</nav>`;
}

function episodeFrame(ctx, title, content, run, returnHref) {
  const { item, ui, view, domain, layout } = ctx;
  const practice = run.mode === 'practice';
  const scope = (view.kind === 'decision' ? view.desk.scope : view.scope) ?? layout.workspace;
  return `<div class="workspace workspace-${item.domain}">
    <div class="workspace-chrome${practice ? ' is-practice' : ''}">
      <header class="workspace-bar">
        <div class="workspace-brand"><span class="workspace-mark" aria-hidden="true">${layout.mark}</span>
          <span>${escape(domain.app)}</span></div>
        <div class="workspace-tools">
          <span class="workspace-scope">${escape(scope)} <span>·</span> Sandbox</span>
          ${run.history.length && view.kind !== 'done'
            ? '<button class="workspace-back" type="submit" name="action" value="back" form="work-form">Previous screen</button>' : ''}
          ${practice ? `<a class="workspace-home" href="${escape(returnHref ?? `/?case=${encodeURIComponent(item.id)}`)}">Case list</a>` : ''}
        </div>
      </header>
    </div>
    <main class="workspace-main" data-screen="${escape(run.screen)}" data-run="${escape(ctx.runId)}">
      <aside class="workspace-rail" aria-label="Current task">
        <span>${escape(layout.queue)}</span><strong>${escape(ui.reference)}</strong>
        ${deskNavigation(ctx)}
      </aside>
      <article class="workspace-card${view.kind === 'evidence' ? ' workspace-record' : ''}">
        <header class="screen-header"><p>${escape(ui.context)}</p><h1 tabindex="-1">${escape(title)}</h1></header>
        ${content}
      </article>
    </main>
  </div>`;
}

export function runPage(run, runId, invalid, { returnHref } = {}) {
  const { item, step } = run;
  const view = observe(run);
  const domain = domains[item.domain];
  const layout = product[item.domain];
  const ui = scenarioUI[item.workflowId];
  const workflow = workflowById.get(item.workflowId);
  const ctx = { item, view, domain, layout, ui, workflow, runId };
  const button = (action, label, className = '') =>
    `<button type="submit" name="action" value="${escape(action)}" class="${className}">${escape(label)}</button>`;
  let title = graphTitle(view);
  let content;
  if (view.kind === 'intake') {
    title = ui.request;
    const { notice, steps } = item.briefing;
    content = `<p class="request-copy">${escape(view.task)}</p>
      <section class="task-briefing" aria-labelledby="briefing-title">
        <h2 id="briefing-title">Task sequence</h2><p class="task-notice">${escape(notice)}</p>
        <ol>${steps.map(step => `<li>${escape(step)}</li>`).join('')}</ol>
      </section>
      <div class="actions">${button('open-records', layout.start, 'primary')}</div>`;
  } else if (view.kind === 'evidence') {
    const rule = view.rule ? `<aside class="rule-panel"><strong>Processing criteria</strong><p>${escape(view.rule)}</p></aside>` : '';
    content = graphEvidence(ctx, button, `<p class="screen-copy">${escape(ui.evidenceCopy)}</p>
      ${evidenceLayouts[item.workflowId](ctx)}${rule}`, 'Close record');
  } else if (view.kind === 'decision') {
    title = layout.decisionTitle;
    content = `<p class="screen-copy">${escape(layout.decisionCopy)}</p>
      ${decisionLayouts[item.workflowId](ctx)}${preparedSummary(ctx)}
      <div class="actions decision-actions">${button('hold', domain.hold)}${button('commit', domain.confirm, 'primary commit')}</div>`;
  } else if (view.kind === 'done') {
    content = '<p class="screen-copy">Selected action has been saved to the activity log.</p>';
  } else {
    content = renderGraph(ctx, button);
  }
  const body = view.kind === 'done' ? content
    : `<form id="work-form" class="task-form" method="post" action="/session/${escape(runId)}/action">
      <input type="hidden" name="step" value="${step}"><input type="hidden" name="revision" value="${run.revision}">
      ${invalid ? '<p class="error" tabindex="-1" role="alert">Task status has changed. Please re-select from the current screen.</p>' : ''}${content}</form>`;
  const script = runId === 'site' ? '' : '<script type="module" src="/session.js"></script>';
  return page(domain.app, episodeFrame(ctx, title, body, run, returnHref), script);
}
