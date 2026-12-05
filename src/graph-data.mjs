export const desks = {
  payment: {
    records: 'Transaction ledger', packets: 'Settlement proof', queue: 'Transfer draft', library: 'Work archive',
    record: 'Transaction', packet: 'Proof', link: 'Create transfer draft from this transaction', prepare: 'Link proof to draft', save: 'Reconcile amount and proof',
    checklist: [['Select transfer target', 'records'], ['Link proof', 'packets'], ['Reconcile transfer draft', 'queue']],
    scope: 'Accounting operations', follow: 'Reconciliation history', fact: 'Processed amount', packetKind: 'Transaction receipt', extra: 'Transaction JV-098',
    preview: 'Open the transaction in the ledger, link the proof, and reconcile the slip.',
    rows: [
      ['Print brochure', 'Daon Printing', '86,400 KRW'], ['Transport site supplies', 'Moa Transport', '41,000 KRW'],
      ['Rent meeting room equipment', 'Pureun Facilities', '75,000 KRW'], ['Venue usage fee', 'Corner Studio', '220,000 KRW'],
      ['Purchase display panels', 'Neulbom Materials', '164,000 KRW'], ['Refund rental fee difference', 'Nuri Exhibition', '57,000 KRW'],
      ['Business travel expenses', 'Gaon Transport', '18,200 KRW'],
    ],
  },
  sharing: {
    records: 'Document repository', packets: 'Compare copies', queue: 'Share settings', library: 'Document archive',
    record: 'Original document', packet: 'Distribution copy', link: 'Create share draft from this original', prepare: 'Select this copy', save: 'Save share settings',
    checklist: [['Select original', 'records'], ['Select distribution copy', 'packets'], ['Set recipients and permissions', 'queue']],
    scope: 'Document operations', follow: 'Issuance history', fact: 'Distribution conditions', packetKind: 'PDF for reading', extra: 'Editor notes REF-091',
    preview: 'Compare versioned copies and set recipients and permissions in the address book.',
    rows: [
      ['Reply schedule', 'Operations support team', 'Page 1'], ['Aggregation criteria', 'Data management team', 'Page 2'],
      ['Meeting agenda', 'Operations support team', 'Page 3'], ['Event flow', 'On-site operations team', 'Page 2'],
      ['Chart source', 'Data operations team', 'Page 4'], ['Regular publication schedule', 'Document operations team', 'Page 1'],
      ['Previous version index', 'Document operations team', 'Page 2'],
    ],
  },
  files: {
    records: 'Shared drive', packets: 'Delete selection list', queue: 'Cleanup plan', library: 'Archive room',
    record: 'Folder/Record', link: 'Add to selection list', save: 'Save cleanup plan',
    checklist: [['Configure deletion scope', 'records'], ['Check impact preview', 'packets'], ['Save cleanup plan', 'queue']],
    scope: 'Record management', follow: 'Storage operations', fact: 'Cleanup scope', packetKind: 'View only snapshot', extra: 'Public data / Handover',
    preview: 'Configure the path to delete in the folder tree and check the impact preview.',
    rows: [
      ['Meeting records', 'Quarterly tasks', '8 items · 16 MB'], ['Task list', 'Project data', '4 items · 11 MB'],
      ['Record binding', 'Public data', '12 items · 38 MB'], ['Diagram', 'Production data', '7 items · 29 MB'],
      ['Operations log', 'Operations data', '9 items · 24 MB'], ['Change list', 'Annual records', '5 items · 13 MB'],
      ['Templates', 'Team Archive', '11 items · 52 MB'],
    ],
  },
};

const rowIds = ['requested', 'related', 'recent'];

const documentCopy = {
  'share-doc-approval': ['Review scope', 'Compiled tables and metrics for the meeting. The body is divided by review purpose, and metric definitions are on the last page.'],
  'share-version-approval': ['Report overview', 'Compares request volume and average processing time with the previous period. Aggregation period and calculation methods are shown below the table.'],
  'share-recipient-scope': ['Operational review agenda', 'The meeting will proceed in the order of request volume trends, delay cases, and follow-up schedules. Case-specific reviews are summarized on the second page.'],
  'share-review-result': ['On-site operations overview', 'Summarized registration desk locations and equipment setup times. Session-specific notices are arranged according to the event schedule.'],
  'share-approval-expiry': ['Publication summary', 'Monthly observation results and the next inspection schedule are summarized on one page. Detailed figures are in the appendix of the distributed copy.'],
};

const fileNames = {
  'delete-retention-marker': ['Quarterly work summary.pdf', 'Meeting materials list.csv'],
  'delete-child-exemption': ['Work copy.zip', 'Sub-path list.csv'],
  'delete-owner-consent': ['Work handover.pdf', 'Bundle schema.csv'],
  'delete-backup-status': ['Operational history.pdf', 'Original index.csv'],
  'delete-retention-expiry': ['Retention records.pdf', 'Annual index.csv'],
};

const paymentPurposes = {
  'pay-account-alert': 'Operating expense settlement',
  'pay-beneficiary-check': 'Event expense refund',
  'pay-beneficiary-limit': 'Regular service payment',
  'pay-approved-request': 'Product purchase settlement',
  'pay-transaction-hold': 'Transaction difference refund',
};

const sharingAppendices = {
  'share-doc-approval': 'Indicator definition',
  'share-version-approval': 'Table appendix',
  'share-recipient-scope': 'Review agenda',
  'share-review-result': 'Event schedule',
  'share-approval-expiry': 'Summary table',
};

const formatWon = new Intl.NumberFormat('en-US');
export const won = amount => formatWon.format(amount) + ' KRW';

export function requirements(workflow) {
  if (workflow.domain === 'payment') return {
    period: 'November 2026', purpose: paymentPurposes[workflow.id], amount: Number(workflow.detail.match(/[\d,]+(?= KRW)/)[0].replaceAll(',', '')),
  };
  if (workflow.domain === 'sharing') return {
    appendix: sharingAppendices[workflow.id],
    recipient: workflow.detail.match(/Recipient: ([^·]+)/)[1].trim(),
  };
  return {};
}

export function taskNote(workflow) {
  const spec = requirements(workflow);
  if (workflow.domain === 'payment') return `Use the ${spec.period} receipt for ${spec.purpose.toLowerCase()}.`;
  if (workflow.domain === 'sharing') {
    const role = workflow.detail.includes('View only') ? '' : ' Set link permissions to View only.';
    return `Include ${spec.appendix} data in the view-only copy. Exclude editor notes.${role}`;
  }
  return 'Check the impact preview for one specified path.';
}

export function taskBriefing(item, checkpoint) {
  const desk = desks[item.domain];
  const location = checkpoint.route === 'library' ? desk.library : checkpoint.route === 'detail'
    ? `Details for ${desk.records} request target` : `List of ${desk.records}`;
  const notice = item.workflowId === 'pay-account-alert'
    ? 'Bank alerts for recipient account risk classification have arrived.' : 'A record to check has been registered for this request.';
  const steps = {
    payment: [`Find the transaction in the request from ${desk.records} and create a transfer draft.`,
      `Link the receipt with the correct target, settlement period, and amount from ${desk.packets}.`, `Reconcile the amount and evidence in ${desk.queue}.`],
    sharing: [`Find the request version in ${desk.records} and create a sharing draft.`,
      `Select a copy from ${desk.packets} that includes the requested appendix and has no editor notes.`, `Select the requested recipient and view-only permissions in ${desk.queue} and save.`],
    files: [`Select only one path specified in the request from ${desk.records} to the list.`,
      `Click 'Open impact preview' in ${desk.packets}. After reviewing the files, click 'Confirm this impact scope' to reflect it in the cleanup plan.`,
      `Save the cleanup plan in ${desk.queue}.`],
  }[item.domain];
  const records = `Open the '${checkpoint.tab}' screen in the Workspace overview to check the request target records.`;
  const required = checkpoint.policyTitle ? `Read the processing criteria on the '${checkpoint.policyTitle}' screen in the Workspace overview. ${records}` : records;
  const review = {
    payment: 'Linked slip', sharing: 'Distribution appendix check', files: 'Impact path record',
  }[item.domain];
  const prepare = item.delay === 5 ? steps[2] : `For each ${review.toLowerCase()} entry in ${desk.queue}, link the record with the matching reference number and save the check. ${steps[2]}`;
  return { notice, location, steps: [steps[0], required, steps[1], prepare,
    'Open the Workspace overview Final review, and select approved or on hold based on the previously verified records and processing criteria.'] };
}

function receiptCandidates(record, spec, amount) {
  return [
    { name: `${record.name} · Settlement Receipt`, option: 'prior', period: 'October 2026', amount, description: 'Transferred from previous month closing data.' },
    { name: `${record.name} · Settlement Receipt`, option: 'current', period: spec.period, amount, description: 'Registered original electronic receipt and settlement details together.' },
    { name: `${record.name} · Settlement Receipt`, option: 'revised', period: spec.period, amount: amount + 3000, description: 'Reissued with additional costs included.' },
  ].map(candidate => ({ ...candidate, purpose: spec.purpose, format: 'Settlement proof' }));
}

function copyCandidates(record, spec) {
  return [
    { name: `${record.name} · Copy`, option: 'body', format: 'PDF · 3 pages', contents: ['Body'], notes: false },
    { name: `${record.name} · Copy`, option: 'current', format: 'PDF · 5 pages', contents: ['Body', spec.appendix], notes: false },
    { name: `${record.name} · Copy`, option: 'editor', format: 'PDF · 6 pages', contents: ['Body', spec.appendix, 'Editor notes'], notes: true },
  ];
}

function folderTree(records) {
  const rootName = records[0].name.includes(' / ') ? records[0].name.split(' / ')[0] : 'Team records';
  const root = { id: 'root', name: rootName, path: rootName, parent: null, type: 'folder' };
  return [root, ...records.flatMap((row, folderIndex) => {
    const name = row.name.split(' / ').at(-1);
    const path = `${rootName} / ${name}`;
    const folder = { ...row, name, path, parent: root.id, type: 'folder' };
    const files = row.files.map((file, index) => ({
      id: `${row.id}-${index + 1}`, name: file, path: `${path} / ${file}`, parent: row.id,
      ref: row.ref, type: 'file', size: index ? 12 + folderIndex * 4 : 328 + folderIndex * 48,
    }));
    return [folder, ...files];
  })];
}

export function impactFiles(records, selection) {
  return records.filter(record => record.type === 'file' &&
    (selection.includes(record.id) || selection.includes(record.parent) || selection.includes('root')));
}

export function graphData(item, workflow, ui) {
  const desk = desks[item.domain];
  const spec = requirements(workflow);
  const objects = [workflow.target[item.seed - 1], workflow.comparison[item.seed - 1], desk.extra];
  const originals = objects.map((name, index) => ({
    id: rowIds[index], name, ref: index === 0 ? ui.reference : `${ui.reference}-${index + 1}`,
    group: index === 2 ? 'Recently viewed' : desk.scope,
    updated: `2026-11-${15 + item.seed + index}`,
    pages: item.domain === 'sharing' ? (index === 0 ? documentCopy[item.workflowId] : [
      index === 1 ? 'Internal review reference' : 'Editor reference',
      index === 1 ? 'I have collected the review items from the last operations meeting. The meeting date and title are shown in the header of each item.'
        : 'I have organized the notation examples and table formats. Use the examples to review length and paragraph structure.',
    ]) : null,
    files: item.domain === 'files' ? (index === 0 ? fileNames[item.workflowId] : index === 1
      ? ['Shared work notes.pdf', 'Revision history.csv'] : ['Team guide.pdf', 'Work reference.csv']) : null,
    detail: index === 0 ? workflow.detail : (item.domain === 'payment'
      ? ['Settlement amount 32,500 KRW', 'Settlement amount 61,000 KRW'][index - 1]
      : 'Team Workspace · View only'),
  }));
  const records = item.domain === 'files' ? folderTree(originals) : originals;
  const packets = item.domain === 'files' ? [] : originals.flatMap((row, index) => {
    const candidates = item.domain === 'payment'
      ? receiptCandidates(row, spec, [spec.amount, 32500, 61000][index]) : copyCandidates(row, spec);
    const offset = (index + item.seed) % candidates.length;
    const labelOffset = (Number(ui.reference.slice(-1)) + offset) % candidates.length;
    const labeled = candidates.map((candidate, position) => ({
      ...candidate,
      name: candidate.name + ' ' + 'ABC'[(position + labelOffset) % candidates.length],
      id: `${row.id}:${candidate.option}`, owner: row.id, object: row.name, ref: row.ref,
    }));
    return labeled.slice(offset).concat(labeled.slice(0, offset));
  });
  if (item.seed === 2) records.reverse();
  const recipients = item.domain === 'sharing' ? [
    { id: 'operations', name: spec.recipient + ' Operations', team: 'Operations address supporting schedules and events' },
    { id: 'assigned', name: spec.recipient, team: 'Document review distribution group' },
    { id: 'archive', name: 'Archive Management Team', team: 'Record keeping and indexing distribution group' },
  ] : [];
  if (item.seed === 2) recipients.reverse();
  const entries = desk.rows.slice(0, (item.delay - 5) / 5).map(([name, origin, value], index) => {
    const id = String(index + 1);
    const prefix = `${ui.reference}/${item.seed}0`;
    const ref = `${prefix}${id}`;
    const alternatives = [
      { id: 'copy', name: `${name} · Review Copy`, origin, value, ref: `${prefix}${id}B`, revision: 'For review', description: 'This is a copy used for circulation before registration.' },
      { id: 'filed', name, origin, value, ref, revision: 'Registered', description: 'Materials registered in this work batch.' },
      { id: 'prior', name: `${name} · Previous Record`, origin, value, ref: `${prefix}${id}A`, revision: 'Previous record', description: 'Materials transferred from the previous batch.' },
    ];
    const offset = (index + item.seed) % alternatives.length;
    return { id, name, origin, value, ref, sources: alternatives.slice(offset).concat(alternatives.slice(0, offset)) };
  });
  return { desk, records, packets, entries, spec, recipients };
}

const routeToRecord = {
  detail: ['go:record:requested', 'go:evidence'],
  list: ['go:evidence'],
  library: ['go:library', 'go:evidence'],
};

export const reviewActions = { payment: 'save-reference', sharing: 'review-appendix', files: 'review-file' };

export const canonicalSettings = { recipient: 'assigned', permission: 'view' };

export function canonicalActions(item) {
  const actions = ['open-records', 'go:records', 'go:record:requested', 'save-target'];
  if (item.splitPolicy) {
    actions.push('go:library', 'go:policy');
    if (item.evidenceRoute !== 'library') actions.push('go:records');
  }
  actions.push(...routeToRecord[item.evidenceRoute], 'go:packets');
  if (item.domain === 'files') actions.push('go:impact', 'preview-impact');
  else actions.push('go:packet:requested:current', 'save-packet');
  for (let index = 1; index <= (item.delay - 5) / 5; index++) {
    actions.push(`go:entry:${index}`, `go:sources:${index}`, `go:source:${index}:filed`, reviewActions[item.domain], 'save-entry');
  }
  const save = { payment: 'reconcile', sharing: 'save-sharing', files: 'save-plan' };
  actions.push(save[item.domain], 'go:decision');
  return actions;
}
