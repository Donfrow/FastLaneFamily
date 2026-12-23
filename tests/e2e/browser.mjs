import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

export async function closeWeeklyUpdates(page, check) {
  const selector = '.week-start-panel [data-weekly-notice]';
  for (let i = 0; i <= 15; i++) {
    await page.locator(selector + ':visible, .hud.private:visible, .newspaper-reader:visible').first().waitFor();
    const card = page.locator(selector);
    if (!await card.isVisible()) return;
    const key = await card.getAttribute('data-weekly-notice');
    if (check) await check(card);
    await card.locator(`[data-action="${key}"]`).click();
    await page.locator(`${selector}[data-weekly-notice="${key}"]`).waitFor({state:'detached'});
  }
  throw new Error('Weekly updates did not finish');
}

export function localTurnNotice(page, player) {
  return page.getByRole('region', { name: 'Start of week', exact: true })
    .getByRole('heading', { name: new RegExp(`^Week \\d+ - ${RegExp.escape(player)}$`) })
    .or(page.getByRole('region', { name: 'Pass the device', exact: true })
      .getByRole('heading', { name: `Pass to ${player}`, exact: true }));
}

export async function openBrowser({confirmTravelDestination = true, showActionTimes, showStatInfo, executablePath} = {}) {
  const windowsChrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const path = executablePath ?? (process.env.FASTLANE_BROWSER || (existsSync(windowsChrome) ? windowsChrome : undefined));
  const browser = await chromium.launch({ executablePath:path, headless:true });
  const preferences = {
    ...(confirmTravelDestination ? {confirmTravelDestination:true} : {}),
    ...(showActionTimes !== undefined ? {showActionTimes} : {}),
    ...(showStatInfo !== undefined ? {showStatInfo} : {}),
  };
  if (Object.keys(preferences).length) {
    // Journey fixtures opt in to optional controls without overriding saved preferences.
    const newContext = browser.newContext.bind(browser);
    browser.newContext = async options => {
      const context = await newContext(options);
      await context.addInitScript(defaults => {
        try {
          const key = 'flf-presentation';
          const settings = JSON.parse(localStorage.getItem(key) ?? '{}');
          localStorage.setItem(key,JSON.stringify({...defaults,...settings}));
        } catch { /* Some browser documents have no device storage. */ }
      },preferences);
      return context;
    };
  }
  return browser;
}

export function browserDiagnostics(page) {
  const errors = [];
  const responses = new Set();
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
    else responses.add(new URL(response.url()).pathname);
  });
  page.on('requestfailed', request => {
    if (request.failure()?.errorText !== 'net::ERR_ABORTED') {
      errors.push(`${request.failure()?.errorText} ${request.url()}`);
    }
  });
  return { errors, responses };
}

export async function screenshot(page, filename) {
  const directory = process.env.FASTLANE_QA_SCREENSHOTS;
  if (!directory) return;
  await mkdir(directory, { recursive: true });
  await page.screenshot({ path: join(directory, filename), animations: 'disabled' });
}
