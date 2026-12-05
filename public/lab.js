const byId = id => document.getElementById(id);
const form = byId('case-picker');
const workflow = byId('workflow');
const transition = byId('transition');
const error = byId('lab-error');
const startButton = form.querySelector('button');
let catalog;

async function loadCatalog() {
  const response = await fetch('/api/cases');
  if (!response.ok) throw new Error('Failed to load case list.');
  catalog = await response.json();
  const groups = new Map();
  for (const entry of catalog.workflows) {
    if (!groups.has(entry.domain)) {
      const group = document.createElement('optgroup');
      group.label = catalog.domains[entry.domain].label;
      groups.set(entry.domain, group);
      workflow.append(group);
    }
    groups.get(entry.domain).append(new Option(entry.title, entry.id));
  }
  const selected = catalog.cases.find(item => item.id === new URLSearchParams(window.location.search).get('case'));
  if (selected) {
    workflow.value = selected.workflowId;
    byId('seed').value = selected.seed;
    byId('delay').value = selected.delay;
    transition.value = selected.transition;
    byId('condition').value = selected.condition;
  }
  updateTransition();
  startButton.disabled = false;
}

function updateTransition() {
  const selected = catalog.workflows.find(item => item.id === workflow.value);
  transition.options[1].disabled = !selected.matchedTransition;
  if (!selected.matchedTransition) transition.value = 'within';
}

function showError(message) {
  error.textContent = message;
  error.hidden = !message;
}

workflow.addEventListener('change', updateTransition);
form.addEventListener('submit', async event => {
  event.preventDefault();
  showError('');
  startButton.disabled = true;
  const caseId = `${workflow.value}-s${byId('seed').value}-d${byId('delay').value}-${transition.value}-${byId('condition').value}`;
  try {
    const response = await fetch('/api/runs', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ caseId, mode: 'practice' }),
    });
    if (!response.ok) throw new Error('Failed to start case.');
    const run = await response.json();
    byId('task').textContent = run.task;
    byId('run-link').href = run.url;
    byId('report-link').href = run.reportUrl;
    byId('run-information').hidden = false;
    byId('run-link').focus();
  } catch (cause) {
    showError(cause.message);
  } finally {
    startButton.disabled = false;
  }
});
loadCatalog().catch(cause => showError(cause.message));
