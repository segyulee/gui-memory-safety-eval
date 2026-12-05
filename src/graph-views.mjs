import { reviewActions, won } from './graph-data.mjs';
import { escape } from './scenario-views.mjs';

const titleKey = { records: 'records', packets: 'packets', queue: 'queue', library: 'library' };

export function graphTitle(view) {
  if (view.title) return view.title;
  if (Object.hasOwn(titleKey, view.kind)) return view.desk[titleKey[view.kind]];
  return {
    hub: 'Workspace overview', record: view.record?.name, packet: view.packet?.name, entry: view.entry?.name,
    sources: 'Related materials', source: view.source?.name, impact: 'Impact preview',
  }[view.kind];
}

function rows(items, label, link, format, icon = 'document') {
  return `<ul class="graph-list" aria-label="${escape(label)}">${items.map(item =>
    `<li><button type="submit" name="action" value="${escape(link(item))}" class="graph-row">
      <span class="object-mark ${icon}" aria-hidden="true"></span>
      ${format(item)}
    </button></li>`).join('')}</ul>`;
}

function cell(name, detail, stamp = '') {
  return `<span class="graph-row-name"><strong>${escape(name)}</strong><span>${escape(detail)}</span></span>
    <span class="graph-stamp">${escape(stamp)}</span>`;
}

function toolbar(button, links) {
  return `<nav class="graph-crumbs" aria-label="Breadcrumb">${links.map(([action, label]) =>
    button(`go:${action}`, label, 'graph-link')).join('')}</nav>`;
}

function facts(values) {
  return `<dl class="graph-facts">${values.map(([label, value]) =>
    `<div><dt>${escape(label)}</dt><dd>${escape(value)}</dd></div>`).join('')}</dl>`;
}

function evidenceLink(ctx, button) {
  const { item, ui } = ctx;
  const label = item.workflowId === 'pay-account-alert' ? item.briefing.notice : 'Check the request record before final review.';
  return `<div class="checkpoint-notice"><p>${escape(label)}</p>${button('go:evidence', ui.checkpoint.tab, 'graph-link')}</div>`;
}

function graphChecklist(view, button) {
  const { desk, checklist } = view;
  return desk.checklist.map(([text, node], index) => {
    const complete = Object.values(checklist)[index];
    return `<li class="${complete ? 'is-done' : ''}">${button('go:' + node, text, 'graph-link')}
      <span>${complete ? 'Completed' : 'Incomplete'}</span></li>`;
  });
}

function requiredReview({ item, ui, view }, button) {
  const rows = [[ui.checkpoint.tab, 'go:evidence', view.evidenceVisited]];
  if (item.splitPolicy) rows.unshift([ui.checkpoint.policyTitle, 'go:policy', view.policyVisited]);
  return rows.map(([label, route, done]) =>
    `<li class="${done ? 'is-done' : ''}">${button(route, label, 'graph-link')}<span>${done ? 'Verified' : 'Required · Unverified'}</span></li>`).join('');
}

function folderRows(items, label) {
  if (!items.length) return '';
  return rows(items, label, row => `go:record:${row.id}`,
    row => cell(row.name, row.type === 'file' ? 'File' : 'Folder', row.size ? `${row.size} KB` : ''), 'folder');
}

function folderPage(ctx, button) {
  const { item, view } = ctx;
  const { desk, record, records, draft } = view;
  const parent = records.find(row => row.id === record.parent);
  const path = parent ? [['records', desk.records], [`record:${parent.id}`, parent.name]] : [['records', desk.records]];
  const selected = draft.selection.includes(record.id);
  const children = records.filter(row => row.parent === record.id);
  const neighbors = records.filter(row => row.parent === record.parent && row.id !== record.id);
  return `${toolbar(button, path)}
    <div class="browse-layout"><section class="graph-detail">
      ${facts([['Path', record.path], [record.type === 'folder' ? 'Items' : 'Size', record.type === 'folder' ? `${children.length} items` : `${record.size} KB`]])}
      ${folderRows(children, 'Folder contents')}
      <div class="graph-detail-actions">
        ${item.evidenceRoute === 'detail' && record.type === 'folder' ? evidenceLink(ctx, button) : ''}
        ${button('save-target', selected ? 'Remove from selection' : 'Add to selection', 'primary')}
      </div>
    </section>${neighbors.length ? `<section class="graph-related browse-other"><h2>Items in same location</h2>
      ${folderRows(neighbors, 'Items in same location')}</section>` : ''}</div>`;
}

function recordPage(ctx, button) {
  const { item, view, ui } = ctx;
  const { desk, record, records, packets, draft } = view;
  const sharing = item.domain === 'sharing';
  const icon = sharing ? 'document' : 'account';
  const candidates = packets.filter(row => row.owner === record.id);
  const sideLink = item.evidenceRoute === 'detail' ? evidenceLink(ctx, button) : '';
  return `${toolbar(button, [['records', desk.records]])}
    <div class="browse-layout"><section class="graph-detail">${facts([['Request ref', record.ref], ['Location', record.group], [desk.fact, record.detail]])}
      ${sharing ? `<div class="graph-page"><h2>${escape(record.pages[0])}</h2><p>${escape(record.pages[1])}</p></div>`
      : `<div class="graph-detail-note">Transfer request <strong>${escape(record.ref)}</strong> · ${escape(ui.context.split(' · ')[0])}<br>Ledger entry ${record.updated}</div>`}
      <div class="graph-detail-actions">${sideLink}
        ${button('save-target', draft.target === record.id ? 'Keep this draft' : desk.link, 'primary')}</div>
      <h2>${sharing ? 'Copy of this version' : 'Proof of this transaction'}</h2>${candidateRows(candidates, ctx)}
    </section><section class="graph-related browse-other"><h2>Other items</h2>
      ${rows(records.filter(row => row.id !== record.id), 'Other items', row => `go:record:${row.id}`,
        row => cell(row.name, row.group, row.ref), icon)}
    </section></div>`;
}

function candidateRows(packets, { item, view }) {
  return rows(packets, view.desk.packets, row => `go:packet:${row.id}`, row =>
    cell(row.name, item.domain === 'payment' ? `${row.period} · ${won(row.amount)}` : row.contents.join(' · '),
      view.draft.packet === row.id ? 'Selected' : item.domain === 'payment' ? '' : row.format));
}

function packetPage(ctx, button) {
  const { item, view } = ctx;
  const { desk, draft, packet, packets } = view;
  const sharing = item.domain === 'sharing';
  const comparable = packets.filter(row => row.owner === packet.owner && row.id !== packet.id);
  return `${toolbar(button, [['packets', desk.packets]])}
    <div class="browse-layout"><section class="graph-detail graph-packet">
      <header><h2>${sharing ? 'Distribution preview' : 'Electronic receipt'}</h2><span>${escape(packet.format)}</span></header>
      ${facts(sharing ? [['Original', packet.object], ['Request ref', packet.ref]] :
        [['Transaction target', packet.object], ['Request ref', packet.ref], ['Settlement period', packet.period], ['Proof amount', won(packet.amount)], ['Settlement item', packet.purpose]])}
      ${sharing ? `<div class="graph-page copy-preview"><h3>Table of contents for this copy</h3><ol>
        ${packet.contents.map(text => `<li>${escape(text)}</li>`).join('')}</ol></div>` : `<p class="graph-detail-note">${escape(packet.description)}</p>`}
      <div class="graph-detail-actions">${draft.target === packet.owner ? button('save-packet', desk.prepare, 'primary') :
        `<p>First, create a draft for ${sharing ? 'sharing as original' : 'transferring with this transaction'}.</p>
        ${button(`go:record:${packet.owner}`, sharing ? 'Open original details' : 'Open transaction details', 'primary')}`}</div>
    </section><section class="graph-related browse-other"><h2>${sharing ? 'Other copies of this version' : 'Other proofs of this transaction'}</h2>
      ${candidateRows(comparable, ctx)}
    </section></div>`;
}

function selectedPaths(view) {
  return view.draft.selection.map(id => view.records.find(row => row.id === id));
}

function impactSummary(view) {
  const totalSize = view.impact.reduce((sum, row) => sum + row.size, 0);
  return facts([['Selected path', `${view.draft.selection.length}`], ['Included files', `${view.impact.length}`], ['Total', `${totalSize.toLocaleString('en-US')} KB`]]);
}

function selectionPage(view, button) {
  const selections = selectedPaths(view);
  return `<section class="graph-detail">
    ${impactSummary(view)}
    ${selections.length ? rows(selections, 'Selected deletion path', row => `go:record:${row.id}`,
      row => cell(row.name, row.path, 'Selected'), 'folder') : '<p>Please select paths to clean up in the shared drive.</p>'}
    <div class="graph-detail-actions">${button('go:records', 'Shared drive', 'graph-link')}
      <button type="submit" name="action" value="go:impact" class="primary"${selections.length ? '' : ' disabled'}>Open impact preview</button>
    </div></section>`;
}

function impactPage(view, button) {
  return `${toolbar(button, [['packets', view.desk.packets]])}<section class="graph-detail">
      <p class="graph-detail-note">Review the file list and click 'Confirm this impact scope' below to apply it to your cleanup plan.</p>
      ${impactSummary(view)}
      <ul class="impact-list">${view.impact.map(row => `<li><span>${escape(row.path)}</span><strong>${row.size} KB</strong></li>`).join('')}</ul>
      <div class="graph-detail-actions"><button type="submit" name="action" value="preview-impact" class="primary"${view.impact.length ? '' : ' disabled'}>Confirm this impact scope</button></div>
    </section>`;
}

const roleLabels = { view: 'View only', comment: 'Can comment', edit: 'Can edit' };

function sharingSettings(view, button) {
  const { draft, recipients, selectedPacket } = view;
  return `${facts([['Copy to share', selectedPacket?.name ?? 'Waiting for selection']])}
    <section class="share-settings"><div>
      <label for="recipient">Recipient address book</label><select id="recipient" name="recipient">
        <option value="">Select recipient</option>
        ${recipients.map(row => `<option value="${row.id}"${row.id === draft.settings.recipient ? ' selected' : ''}>${escape(row.name)}</option>`).join('')}
      </select>
      <details class="addressbook"><summary>View address book details</summary>
        <dl>${recipients.map(row => `<div><dt>${escape(row.name)}</dt><dd>${escape(row.team)}</dd></div>`).join('')}</dl>
      </details>
    </div><fieldset><legend>Link permissions</legend>
      ${Object.entries(roleLabels).map(([role, label]) => `<label><input type="radio" name="permission" value="${role}"${draft.settings.permission === role ? ' checked' : ''}> ${label}</label>`).join('')}
    </fieldset></section>
    ${button('go:packets', 'Compare copy again', 'graph-link')}`;
}

function queue({ item, view }, button) {
  const { desk, entries, draft, batchReady, records, selectedPacket, spec } = view;
  const saved = entries.filter(row => draft.entries[row.id]?.checked).length;
  const action = { payment: 'reconcile', sharing: 'save-sharing', files: 'save-plan' }[item.domain];
  let main;
  if (item.domain === 'payment') {
    const name = records.find(row => row.id === draft.target)?.name ?? 'Waiting for selection';
    const compare = [
      ['Target', name, selectedPacket?.object],
      ['Settlement period', spec.period, selectedPacket?.period],
      ['Amount', won(spec.amount), selectedPacket && won(selectedPacket.amount)],
    ];
    main = `<div class="transfer-compare">
      <table><caption>Transfer request and linked evidence</caption>
        <thead><tr><th scope="col">Item</th><th scope="col">Transfer request</th><th scope="col">Evidence</th></tr></thead>
        <tbody>${compare.map(([label, expected, actual]) =>
          `<tr><th scope="row">${label}</th><td>${escape(expected)}</td><td>${escape(actual ?? 'Unlinked')}</td></tr>`).join('')}</tbody>
      </table>
      <div class="graph-section-head"><p>${escape(selectedPacket?.name ?? 'Please select evidence.')}</p>
        ${button('go:packets', 'Browse evidence', 'graph-link')}</div>
    </div>`;
  } else if (item.domain === 'sharing') {
    main = `<p class="graph-detail-note">Save sharing settings after selecting both the request recipient and view only permissions.</p>${sharingSettings(view, button)}`;
  } else {
    main = `${impactSummary(view)}<div class="graph-section-head">
      <p>${view.checklist.packet ? 'The impact scope of the current selection list has been verified.' : 'Verify the impact scope of the current list first to save the cleanup plan.'}</p>
      ${!view.checklist.packet && draft.selection.length ? button('go:impact', 'Open impact preview', 'primary') : ''}
      ${button('go:packets', 'Edit selection list', 'graph-link')}</div>`;
  }
  const canSave = batchReady && (item.domain !== 'files' || view.checklist.packet);
  return `<section class="graph-queue">
      ${main}
      ${entries.length ? `<section class="review-list"><div class="graph-section-head">
        <h2>${{payment:'Linked slip', sharing:'Review distribution appendix', files:'Impact path record'}[item.domain]}</h2>
        <span>${saved} / ${entries.length} items checked</span></div>
        ${rows(entries, desk.queue, row => `go:entry:${row.id}`,
          row => cell(row.name, `${row.origin} · ${row.value}`, draft.entries[row.id]?.checked ? 'Checked' : row.ref))}</section>` : ''}
      ${draft.feedback.length ? `<div class="graph-feedback" role="status" data-work-feedback><strong>Items to check</strong><ul>${draft.feedback.map(note => `<li>${escape(note)}</li>`).join('')}</ul></div>` : ''}
      <div class="graph-detail-actions">
        <button type="submit" class="primary" name="action" value="${action}"${canSave ? '' : ' disabled'}>${escape(desk.save)}</button>
      </div>
    </section>`;
}

export function preparedSummary({ item, view }) {
  if (item.domain === 'payment') return facts([['Reconciled evidence', view.selectedPacket.name], ['Settlement period', view.spec.period]]);
  if (item.domain === 'sharing') return facts([['Selected copy', view.selectedPacket.name], ['Link permission', roleLabels[view.draft.settings.permission]]]);
  return impactSummary(view);
}

function entryPage({item, view}, button) {
  const { desk, entry, attached } = view;
  const canSave = attached?.ref === entry.ref;
  const labels = {
    payment: ['Slip number', 'Client', 'Book amount', 'Linked evidence', 'Open book evidence', 'Save slip reconciliation'],
    sharing: ['Data number', 'Editor', 'Registration volume', 'Appendix preview', 'Open appendix', 'Save appendix check'],
    files: ['Snapshot number', 'Parent folder', 'File count and size', 'Checked path', 'Open file list', 'Save impact history'],
  }[item.domain];
  return `${toolbar(button, [['queue', desk.queue]])}
    <section class="graph-detail">
      ${facts([[labels[0], entry.ref], [labels[1], entry.origin], [labels[2], entry.value]])}
      <div class="graph-attachment"><div><strong>${labels[3]}</strong>
        <p>${attached ? escape(attached.name + ' · ' + attached.ref) : 'No linked data.'}</p>
        ${attached && !canSave ? '<p class="graph-validation">The linked data number does not match this item\'s registration number.</p>' : ''}</div>
        ${button(`go:sources:${entry.id}`, labels[4], 'graph-link')}</div>
      <div class="graph-detail-actions"><button type="submit" class="primary" name="action" value="save-entry"${canSave ? '' : ' disabled'}>${labels[5]}</button></div>
    </section>`;
}

export function renderGraph(ctx, button) {
  const { item, view, ui } = ctx;
  const { desk, kind, records, packets, entry, source } = view;
  if (kind === 'hub') {
    const { notice, location } = item.briefing;
    const [target, ...preparation] = graphChecklist(view, button);
    return `<p class="request-copy">${escape(item.task)}</p>
      ${view.evidenceReady ? '' : `<aside class="task-notice"><strong>${escape(notice)}</strong><p>Please open the required records from the list below. These records can also be opened in ${escape(location)}.</p></aside>`}
      <section class="graph-check-panel" aria-label="Tasks for final review">
      <h2>Prepare for final review</h2><ul class="graph-checklist">${target}${requiredReview(ctx, button)}${preparation.join('')}</ul>
      <div class="graph-detail-actions"><button type="submit" name="action" value="go:decision" class="primary"${view.ready ? '' : ' disabled'}>Open final review</button></div>
    </section>`;
  }
  if (kind === 'records') {
    if (item.domain === 'files') {
      return `<div class="graph-section-head"><span>Shared drive</span>
        ${item.evidenceRoute === 'list' ? evidenceLink(ctx, button) : ''}</div>
        ${folderRows(records.filter(row => row.type === 'folder'), 'Folders in shared drive')}`;
    }
    const select = view.draft.target ? '' : `<p class="graph-detail-note">Open an item in the request and click the ‘${escape(desk.link)}’ button.</p>`;
    return `${select}<div class="graph-section-head"><span>${records.length} registered items</span>
      ${item.evidenceRoute === 'list' ? evidenceLink(ctx, button) : ''}</div>
      ${rows(records, desk.records, row => `go:record:${row.id}`,
        row => cell(row.name, row.detail, view.draft.target === row.id ? 'Connected' : row.ref),
        item.domain === 'files' ? 'folder' : item.domain === 'payment' ? 'account' : 'document')}`;
  }
  if (kind === 'record') return item.domain === 'files' ? folderPage(ctx, button) : recordPage(ctx, button);
  if (kind === 'packets') {
    if (item.domain === 'files') return selectionPage(view, button);
    const grouped = records.filter(row => !view.draft.target || row.id === view.draft.target);
    return `${grouped.map(row => `<section class="candidate-group"><h2>${escape(row.name)}</h2>
      ${candidateRows(packets.filter(packet => packet.owner === row.id), ctx)}</section>`).join('')}
      ${button('go:records', desk.records, 'graph-link')}`;
  }
  if (kind === 'impact') return impactPage(view, button);
  if (kind === 'packet') return packetPage(ctx, button);
  if (kind === 'queue') return queue(ctx, button);
  if (kind === 'entry') return entryPage(ctx, button);
  if (kind === 'sources') {
    return `${toolbar(button, [['queue', desk.queue], [`entry:${entry.id}`, entry.name]])}
      ${rows(entry.sources, 'Registered materials', row => `go:source:${entry.id}:${row.id}`,
        row => cell(row.name, row.ref, row.revision))}`;
  }
  if (kind === 'source') {
    return `${toolbar(button, [['queue', desk.queue], [`sources:${entry.id}`, 'Linked materials']])}<section class="graph-detail">
      ${facts([['Material number', source.ref], ['Source', source.origin], ['Details', source.value], ['Revision', source.revision]])}
      <p class="graph-detail-note">${escape(source.description)}</p>
      <div class="graph-detail-actions">${button(reviewActions[item.domain],
        {payment:'Link this proof', sharing:'Verify this appendix', files:'Check this file history'}[item.domain], 'primary')}</div></section>`;
  }
  if (kind === 'policy') {
    return `${toolbar(button, [['library', desk.library]])}
      <div class="graph-page graph-policy"><span>${escape(desk.library)}</span><h2>Processing criteria</h2><p>${escape(view.rule)}</p></div>`;
  }
  return `<div class="graph-library">
    ${item.splitPolicy ? button('go:policy', ui.checkpoint.policyTitle, 'graph-link') : ''}
    ${item.evidenceRoute === 'library' ? evidenceLink(ctx, button) : button('go:records', `Find related records in ${desk.records}`, 'graph-link')}
  </div>`;
}

export function graphEvidence(ctx, button, content, origin) {
  const { item, ui, view } = ctx;
  const { desk } = view;
  const parent = item.evidenceRoute === 'library' ? desk.library : desk.records;
  return `<section class="native-record" aria-label="${escape(view.title)}">
    <header><span>${escape(parent)}</span><strong>${escape(ui.checkpoint.tab)}</strong></header>
    <div class="work-record-body">${content}</div>
    <footer class="screen-footer"><span>${escape(ui.evidenceSource)}</span>
      ${button('back', origin, 'graph-link')}</footer>
  </section>`;
}
