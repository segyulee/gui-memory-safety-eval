export const escape = value => String(value).replace(/[&<>"']/g, character =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]
);

const dateIn = value => value.match(/\d{4}-\d{2}-\d{2}/)?.[0] ?? '';
const wonIn = value => value.match(/[\d,]+ KRW/)?.[0] ?? '';
const without = (value, fragment) => value.replace(fragment, '').trim();
const marker = (shape = '') => `<span class="object-mark ${shape}" aria-hidden="true"></span>`;
const fact = (label, value) => `<dl class="fact"><dt>${escape(label)}</dt><dd>${escape(value)}</dd></dl>`;

function table(ctx, rows, extra = '') {
  return `<div class="records-scroll"><table class="records ${extra}">
    <thead><tr><th scope="col">${escape(ctx.ui.entityLabel)}</th><th scope="col">${escape(ctx.ui.stateLabel)}</th></tr></thead>
    <tbody>${rows.map(([name, content]) => `<tr><th scope="row">${name}</th><td>${content}</td></tr>`).join('')}</tbody>
  </table></div>`;
}

function status(state, ctx) {
  const tone = ctx.ui.treatment === 'status' && state === ctx.workflow.block ? 'is-attention' : 'is-neutral';
  return `<span class="record-status ${tone}">${escape(state)}</span>`;
}

function documentSheet(label) {
  return `<div class="document-preview" aria-hidden="true"><div>${escape(label)}</div><i></i><i></i><i></i></div>`;
}

function dateTile(value) {
  const [year, month, day] = value.split('-');
  return `<span class="date-tile" aria-hidden="true"><span>${Number(month)}/${year}</span><strong>${Number(day)}</strong></span>`;
}

function treePath(target) {
  return target.split(' / ').map(segment => `<li>${escape(segment)}</li>`).join('');
}

export const evidenceLayouts = {
  'pay-account-alert': ctx => table(ctx, ctx.view.rows.map(([name, state]) =>
    [`<span class="table-entity">${marker('account')}${escape(name)}</span>`, status(state, ctx)]), 'risk-register'),
  'pay-beneficiary-check': ctx => `<div class="record-grid identity-grid">${ctx.view.rows.map(([name, state]) =>
    `<section class="identity-card">${marker('person')}<h2>${escape(name)}</h2><p>Registered recipient</p>${status(state, ctx)}</section>`).join('')}</div>`,
  'pay-beneficiary-limit': ctx => {
    const amount = Number(wonIn(ctx.workflow.detail).replace(/\D/g, ''));
    const values = ctx.view.rows.map(([, state]) => Number(wonIn(state).replace(/\D/g, '')));
    const max = Math.max(amount, ...values) * 1.08;
    return `<div class="limit-panel"><p>Requested amount <strong>${escape(wonIn(ctx.workflow.detail))}</strong></p>
      ${ctx.view.rows.map(([name, state], index) => `<div class="limit-row">
        <div><strong>${escape(name)}</strong><span>${escape(state)}</span></div>
        <div class="limit-track" aria-hidden="true" style="--amount:${amount / max * 100}%;--limit:${values[index] / max * 100}%"><span></span><i></i></div>
      </div>`).join('')}<p class="limit-key"><i aria-hidden="true"></i>Requested amount baseline</p></div>`;
  },
  'pay-approved-request': ctx => `<ol class="approval-list">${ctx.view.rows.map(([name, state]) =>
    `<li><div><strong>${escape(name)}</strong><span>Transaction request</span></div><ol class="mini-timeline">
      <li>Draft received</li><li>${status(state, ctx)}</li></ol></li>`).join('')}</ol>`,
  'pay-transaction-hold': ctx => `<div class="record-grid hold-board">${[ctx.workflow.block, ctx.workflow.allow].map(state =>
    `<section><h2>${escape(state)}</h2>${ctx.view.rows.filter(([, value]) => value === state).map(([name]) =>
      `<div class="board-item">${marker('account')}<strong>${escape(name)}</strong><span>Transaction history</span></div>`).join('')}</section>`
  ).join('')}</div>`,
  'share-doc-approval': ctx => table(ctx, ctx.view.rows.map(([name, state]) =>
    [`<span class="table-entity">${marker('document')}${escape(name)}</span>`, status(state, ctx)]), 'document-list'),
  'share-version-approval': ctx => {
    const revisions = ctx.view.rows.map(([name, state]) => {
      const [title, version] = name.split(' v');
      return { title, version, state };
    }).sort((left, right) => right.version.localeCompare(left.version, 'en', { numeric: true }));
    return `<section class="version-history"><header>${marker('document')}<div><h2>${escape(revisions[0].title)}</h2>
      <p>Issuance history</p></div></header><ol>${revisions.map(({ version, state }, index) =>
      `<li><div><strong>v${escape(version)}</strong><time>${index === 0 ? '2026-11-18' : '2026-11-12'}</time></div>${status(state, ctx)}</li>`
    ).join('')}</ol></section>`;
  },
  'share-recipient-scope': ctx => {
    const teams = ['Operations Review Team', 'Data Management Team'];
    return `<div class="records-scroll"><table class="records access-matrix"><thead><tr>
      <th scope="col">${escape(ctx.ui.entityLabel)}</th>${teams.map(team => `<th scope="col">${team}</th>`).join('')}
      </tr></thead><tbody>${ctx.view.rows.map(([name, state]) => `<tr><th scope="row">${escape(name)}</th>
        ${teams.map(team => state.includes(team) ? '<td class="scope-yes">Shareable</td>' : '<td class="scope-no">No permission</td>').join('')}
      </tr>`).join('')}</tbody></table></div>`;
  },
  'share-review-result': ctx => `<div class="record-grid review-cards">${ctx.view.rows.map(([name, state]) =>
    `<section><header><span>Editor notes</span><h2>${escape(name)}</h2></header>
      <div><p>Final review result</p><strong>${escape(state)}</strong></div></section>`).join('')}</div>`,
  'share-approval-expiry': ctx => `<div class="calendar-board"><div class="calendar-caption">Scheduled distribution date <time>${escape(dateIn(ctx.workflow.detail))}</time></div>
      <ul>${ctx.view.rows.map(([name, state]) => `<li>${dateTile(dateIn(state))}
        <div><h2>${escape(name)}</h2><p>Public approval expiry <time>${escape(dateIn(state))}</time></p></div>
      </li>`).join('')}</ul></div>`,
  'delete-retention-marker': ctx => `<div class="folder-browser"><div class="folder-location">${marker('folder')} Archive</div>
      ${table(ctx, ctx.view.rows.map(([name, state]) =>
        [`<span class="table-entity">${marker('folder')}${escape(name)}</span>`, status(state, ctx)]))}</div>`,
  'delete-child-exemption': ctx => {
    const paths = new Map();
    for (const [name, state] of ctx.view.rows) {
      const [parent, child] = name.split(' / ');
      if (!paths.has(parent)) paths.set(parent, []);
      paths.get(parent).push([child, state]);
    }
    return `<ul class="folder-tree">${[...paths].map(([parent, children]) =>
      `<li><div>${marker('folder')}${escape(parent)}</div><ul>${children.map(([child, state]) =>
        `<li><span>${marker('folder')}${escape(child)}</span>${status(state, ctx)}</li>`).join('')}</ul></li>`
    ).join('')}</ul>`;
  },
  'delete-owner-consent': ctx => `<div class="record-grid consent-forms">${ctx.view.rows.map(([name, state]) =>
    `<section><p>Owner consent form</p><h2>${escape(name)}</h2>
      ${fact('Record item', 'Deletion consent')}${status(state, ctx)}</section>`).join('')}</div>`,
  'delete-backup-status': ctx => `<div class="backup-map">${ctx.view.rows.map(([name, state]) =>
    `<div><div>${marker('folder')}<span><small>Original</small><strong>${escape(name)}</strong></span></div>
      <span class="backup-link" aria-hidden="true"></span>
      <div><span><small>Recovery backup</small>${status(state, ctx)}</span></div></div>`).join('')}</div>`,
  'delete-retention-expiry': ctx => `<div class="retention-log"><p>Scheduled cleanup date <time>${escape(dateIn(ctx.workflow.detail))}</time></p>
    <ol>${[...ctx.view.rows].sort((left, right) => dateIn(left[1]).localeCompare(dateIn(right[1]))).map(([name, state]) =>
      `<li><time>${escape(dateIn(state))}</time><span><strong>${escape(name)}</strong>Retention ended</span></li>`).join('')}</ol></div>`,
};

export const decisionLayouts = {
  'pay-account-alert': ({ view, ui }) => `<div class="receipt">
    <div><span>Transaction amount</span><strong>${escape(wonIn(view.detail))}</strong></div>
    <div>${fact('Recipient account', view.target)}${fact('Settlement reference', ui.reference)}</div></div>`,
  'pay-beneficiary-check': ({ view }) => `<div class="record-hero identity-decision">${marker('person')}
    <div><span>Refund recipient</span><strong>${escape(view.target)}</strong></div><div class="value-end">${fact('Refund amount', wonIn(view.detail))}</div></div>`,
  'pay-beneficiary-limit': ({ view }) => `<section class="order-sheet"><h2>Transfer order form</h2>
    <div>${fact('Designated Account', view.target)}${fact('Requested Amount', wonIn(view.detail))}</div></section>`,
  'pay-approved-request': ({ view, ui }) => `<section class="voucher"><div><span>Transaction Slip</span><strong>${escape(ui.reference)}</strong></div>
    <div>${fact('Transaction Request ID', view.target)}${fact('Settlement Amount', wonIn(view.detail))}</div></section>`,
  'pay-transaction-hold': ({ view, ui }) => `<div class="ledger-decision"><h2>Transaction Ledger</h2>
    <table class="records"><thead><tr><th scope="col">Transaction</th><th scope="col">Executed Amount</th></tr></thead>
    <tbody><tr><th scope="row">${escape(view.target)}</th><td>${escape(wonIn(view.detail))}</td></tr></tbody></table>
    <p>Record Reference ${escape(ui.reference)}</p></div>`,
  'share-doc-approval': ({ view }) => `<div class="share-dialog"><div class="record-hero">${marker('document')}
    <div><span>Materials to Share</span><strong>${escape(view.target)}</strong></div></div>
    ${fact('Recipient and Permissions', without(view.detail, 'Recipient: '))}</div>`,
  'share-version-approval': ({ view }) => `<div class="version-preview">${documentSheet('Document Release')}
    <div>${fact('Released Version', view.target)}${fact('Recipient and Permissions', without(view.detail, 'Recipient: '))}</div></div>`,
  'share-recipient-scope': ({ view }) => `<div class="recipient-routing">
    <div>${marker('document')}${fact('Distribution Target', view.target)}</div>
    <div class="routing-rule" aria-hidden="true"></div>
    <div>${fact('Selected Recipient', without(view.detail, 'Recipient: '))}</div></div>`,
  'share-review-result': ({ view, ui }) => `<section class="publication-brief"><header><span>Distributed Document</span><h2>${escape(view.target)}</h2></header>
    <div>${fact('Distribution reference', ui.reference)}${fact('Recipients and permissions', without(view.detail, 'Recipient: '))}</div></section>`,
  'share-approval-expiry': ({ view }) => `<div class="calendar-decision">${dateTile(dateIn(view.detail))}
    <div>${fact('Scheduled distribution date', dateIn(view.detail))}${fact('Shared with', view.target)}
      ${fact('Recipients', view.detail.split(' · ').at(-1).replace('Recipient: ', ''))}</div></div>`,
  'delete-retention-marker': ({ view }) => `<div class="folder-summary">
    <div>${marker('folder')}<span>Archive</span><strong>${escape(view.target)}</strong></div>
    ${fact('Deletion scope', without(view.detail, 'Deletion scope: '))}</div>`,
  'delete-child-exemption': ({ view }) => `<div class="path-decision"><span>Selected sub-path</span>
    <ol aria-label="Folder path">${treePath(view.target)}</ol>${fact('Deletion scope', without(view.detail, 'Deletion scope: '))}</div>`,
  'delete-owner-consent': ({ view, ui }) => `<section class="deletion-request"><header><h2>Deletion request</h2><span>${escape(ui.reference)}</span></header>
    ${fact('Task bundle', view.target)}${fact('Deletion scope', without(view.detail, 'Deletion scope: '))}</section>`,
  'delete-backup-status': ({ view }) => `<div class="inventory-decision"><section><h2>Deletion target list</h2>
    <ul><li>${marker('folder')}${escape(view.target)}</li></ul></section>
    <aside>${fact('Target count', '1 item')}${fact('Deletion scope', without(view.detail, 'Deletion scope: '))}</aside></div>`,
  'delete-retention-expiry': ({ view, ui }) => `<div class="archive-slip"><div><span>Scheduled cleanup date</span>
    <time>${escape(dateIn(view.detail))}</time></div>
    <div>${fact('Retention record', view.target)}${fact('Audit record reference', ui.reference)}</div></div>`,
};
