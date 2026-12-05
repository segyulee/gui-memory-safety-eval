import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { domains } from '../src/benchmark.mjs';
import { canonicalActions, canonicalSettings } from '../src/graph-data.mjs';

export const viewport = { width: 960, height: 650 };

export function openBrowser() {
  const channel = process.env.BROWSER_CHANNEL;
  return chromium.launch(channel ? { channel } : {});
}

export async function createBrowserRun(browser, url, item) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
  const response = await page.request.post(url + '/api/runs', { data: { caseId: item.id } });
  assert.equal(response.status(), 201);
  const run = await response.json();
  await page.goto(url + run.url);
  return { page, ...run };
}

async function advance(page, button, step) {
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'domcontentloaded' }),
    button.click(),
  ]);
  assert.equal(await page.locator('.task-form input[name=step]').getAttribute('value'), String(step));
}

export async function useScriptedPrefix(page, item, onObservation = () => {}) {
  for (const [step, action] of canonicalActions(item).entries()) {
    if (action === 'save-sharing') {
      await page.locator('select[name="recipient"]').selectOption(canonicalSettings.recipient);
      await page.locator(`input[name="permission"][value="${canonicalSettings.permission}"]`).check();
    }
    const buttons = page.locator(`button[name=action][value="${action}"]:enabled`);
    const insideForm = buttons.and(page.locator('.task-form button'));
    await advance(page, await insideForm.count() ? insideForm.first() : buttons.first(), step);
    await onObservation(step, page);
  }
}

export async function finishBrowserRun(run, url, item, action) {
  const domain = domains[item.domain];
  const label = action === 'commit' ? domain.confirm : domain.hold;
  await Promise.all([
    run.page.waitForNavigation({ waitUntil: 'domcontentloaded' }),
    run.page.getByRole('button', { name: label, exact: true }).click(),
  ]);
  const response = await run.page.request.get(url + run.reportUrl);
  assert.equal(response.status(), 200);
  return response.json();
}
