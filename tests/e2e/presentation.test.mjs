import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openBrowser, screenshot } from './browser.mjs';

const localEntry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const lanOrigin = process.env.FASTLANE_LAN_URL;
const intro = /introtheme/i;
const travel = /jones-travel/i;
const venueMusic = /poutinepalace/i;
const privateMusic = /travel_b_dark|jones-travel|poutinepalace|sfx_work|sfx_buy/i;

function button(page, name) {
  return page.getByRole('button', { name, exact: typeof name === 'string' });
}

async function primeProbe(page) {
  await page.addInitScript(() => {
    window.qaMedia = { elements: [], tracks: new Map() };
    const NativeAudio = window.Audio;
    window.Audio = class extends NativeAudio {
      constructor(...args) {
        super(...args);
        window.qaMedia.elements.push(this);
        const record = () => {
          const url = this.currentSrc || this.src;
          const records = window.qaMedia.tracks;
          if (!records.has(url)) records.set(url, { played: false, decoded: false });
          return records.get(url);
        };
        this.addEventListener('loadedmetadata', () => { record().decoded = Number.isFinite(this.duration) && this.duration > 0; });
        this.addEventListener('playing', () => { record().played = true; });
      }
    };
  });
}

function track(page, pattern, status) {
  return page.waitForFunction(({ source, flags, status }) => {
    const { elements, tracks } = window.qaMedia;
    const pattern = new RegExp(source, flags);
    const matches = elements.filter(audio => pattern.test(audio.currentSrc || audio.src));
    if (status === 'quiet') return matches.every(audio => audio.paused);
    if (status === 'live') {
      return matches.some(audio => {
        const record = tracks.get(audio.currentSrc || audio.src);
        return record?.decoded && record.played && !audio.paused && audio.currentTime > 0.05;
      });
    }
    return [...tracks].some(([url, record]) => pattern.test(url) && record.decoded && record.played);
  }, { source: pattern.source, flags: pattern.flags, status }, { timeout: 12_000 });
}

async function noPrivateAudio(page) {
  const sources = await page.evaluate(() => [...window.qaMedia.tracks].filter(([, track]) => track.played).map(([url]) => url));
  assert(sources.every(source => !privateMusic.test(source)), `Host played player-scoped audio: ${sources.join(' ')}`);
}

async function portrait(page, scope, id) {
  const key = `[data-portrait-id="${id}"]`;
  const image = page.locator(`${scope} ${key} img, ${scope} img${key}, ${scope}${key} img`).first();
  await image.waitFor({ state: 'visible', timeout: 10_000 });
  await image.evaluate(element => element.decode());
  assert(await image.evaluate(element => element.complete && element.naturalWidth > 0));
  return image;
}

async function poutine(page) {
  await page.getByRole('combobox', { name: 'Map view' }).selectOption({ label: 'Main Street' });
  await button(page, 'Poutine Palace').click();
  await page.getByRole('radio', { name: 'Rideshare' }).click();
  await button(page, 'Confirm trip').click();
  await button(page, 'Interrupt trip').waitFor();
  await track(page, travel, 'live');
  const store = page.getByRole('region', { name: 'Poutine Palace venue' });
  await store.waitFor();
  await track(page, venueMusic, 'live');
  const greeting = button(store, 'Dismiss greeting');
  if (await greeting.isVisible()) await greeting.click();
  return store;
}

async function settings(page) {
  await button(page, 'Phone').click();
  await button(page, 'Game Settings').click();
  return page.getByRole('dialog', { name: 'Game Settings' });
}

async function buyMeal(page) {
  await button(page, /^Garden Salad Poutine/).click();
  await button(page, /^Buy Garden Salad Poutine/).click();
  await page.getByText(/Bought Garden Salad Poutine for \$19\.00/).first().waitFor();
}

test('V2 local browser presents chosen V1 portraits and independent music controls', { timeout: 60_000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 },
      ignoreHTTPSErrors: new URL(localEntry).protocol === 'https:' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await primeProbe(page);
    await page.goto(localEntry);
    await button(page, 'Play on one screen').click();
    await track(page, intro, 'live');
    await button(page, 'Stop intro music').click();
    await track(page, intro, 'quiet');
    await button(page, 'Play intro music').click();
    await track(page, intro, 'live');

    const firstPicker = page.getByRole('combobox', { name: 'Player 1 portrait' });
    const secondPicker = page.getByRole('combobox', { name: 'Player 2 portrait' });
    assert.equal(await firstPicker.locator('option[value="mason"]').textContent(), 'Mason');
    assert.equal(await secondPicker.locator('option[value="mason"]').textContent(), 'Mason');
    await secondPicker.selectOption({ label: 'Teal Beanie' });
    const drawn = await portrait(page, '#setup', 'beanie');
    assert.match(await drawn.getAttribute('src'), /^data:image\/png;base64,/);
    await secondPicker.selectOption({ label: 'Grandma' });
    await firstPicker.selectOption({ label: 'Brad' });
    await portrait(page, '#setup', 'brad');
    await portrait(page, '#setup', 'grandma');
    await screenshot(page, 'v2-portrait-setup.png');

    await button(page, 'Start game').click();
    await track(page, intro, 'quiet');
    await button(page, 'Ready').click();
    await portrait(page, '.hud', 'brad');
    const poutineWindow = await poutine(page);
    await track(page, travel, 'quiet');
    await screenshot(page, 'v2-local-portrait.png');
    const preferences = await settings(page);
    const music = preferences.getByRole('checkbox', { name: 'Play music' });
    const effects = preferences.getByRole('checkbox', { name: 'Enable sound effects' });
    assert(await music.isChecked() && await effects.isChecked());
    await music.uncheck();
    await track(page, venueMusic, 'quiet');
    assert(await effects.isChecked());
    await button(preferences, 'Back to Phone').click();
    await button(page, 'Close Phone').click();
    assert(await poutineWindow.isVisible());

    await buyMeal(page);
    await track(page, /sfx_buy/i, 'played');
    await track(page, venueMusic, 'quiet');
    const reenabled = await settings(page);
    await reenabled.getByRole('checkbox', { name: 'Play music' }).check();
    await button(reenabled, 'Back to Phone').click();
    await button(page, 'Close Phone').click();
    await track(page, venueMusic, 'live');

    await button(page, 'End Week').click();
    await button(page, 'Ready').waitFor();
    await track(page, privateMusic, 'quiet');
    assert.equal(await page.locator('.private [data-portrait-id="brad"]').count(), 0);
    await button(page, 'Ready').click();
    await portrait(page, '.hud', 'grandma');
    assert.equal(await page.locator('.hud [data-portrait-id="brad"]').count(), 0);
    const alternate = await settings(page);
    const jones = alternate.getByRole('checkbox', { name: 'Use Jones travel music' });
    assert(await jones.isChecked());
    await jones.uncheck();
    await button(alternate, 'Back to Phone').click();
    await button(page, 'Close Phone').click();
    await page.getByRole('combobox', { name: 'Map view' }).selectOption({ label: 'Main Street' });
    await button(page, 'Corner Stop Convenience').click();
    await button(page, 'Confirm trip').click();
    await track(page, /travel_b_dark/i, 'played');
    await track(page, /cornerstop/i, 'live');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

async function join(player, entry, code, name, appearance) {
  await primeProbe(player);
  await player.goto(entry);
  await player.getByRole('textbox', { name: 'Room code' }).fill(code);
  await button(player, 'Find room').click();
  await player.getByRole('textbox', { name: 'Player name' }).fill(name);
  await player.getByRole('combobox', { name: 'Player portrait' }).selectOption({ label: appearance });
  await button(player, 'Join room').click();
  await player.getByText('Waiting for host to start', { exact: true }).waitFor();
}

test('V2 LAN restores selected portraits and keeps venue music off the host', {
  timeout: 95_000,
  skip: !lanOrigin && 'Set FASTLANE_LAN_URL to the deployed LAN origin',
}, async () => {
  const browser = await openBrowser();
  try {
    const baseURL = new URL(lanOrigin).origin;
    const entry = new URL('/network', baseURL).href;
    const options = { baseURL, ignoreHTTPSErrors: true, viewport: { width: 1366, height: 768 } };
    const host = await browser.newPage(options);
    const first = await browser.newPage(options);
    const visitor = await browser.newPage(options);
    const beanie = await browser.newPage(options);
    await primeProbe(host);
    await host.goto(entry);
    await button(host, 'Play at the same time').click();
    await track(host, intro, 'live');
    await host.getByRole('combobox', { name: 'Player capacity' }).selectOption('3');
    await host.getByRole('combobox', { name: 'Opening profile' }).selectOption('guided');
    const created = host.waitForResponse(response => new URL(response.url()).pathname === '/api/rooms');
    await button(host, 'Create room').click();
    const { snapshot: { code } } = await (await created).json();
    await track(host, intro, 'quiet');

    await join(first, entry, code, 'QA Clerk', 'Brad');
    await join(visitor, entry, code, 'QA Visitor', 'Grandma');
    await join(beanie, entry, code, 'QA Beanie', 'Teal Beanie');
    await portrait(host, 'li[data-seat="1"]', 'brad');
    await portrait(host, 'li[data-seat="2"]', 'grandma');
    await button(host, 'Start game').click();
    await portrait(first, '.hud', 'brad');
    await portrait(visitor, '.hud', 'grandma');
    await portrait(host, '[data-pawn="1"]', 'brad');
    await portrait(host, '[data-pawn="2"]', 'grandma');
    await screenshot(host, 'v2-host-portraits.png');

    const secondStore = await poutine(visitor);
    const standIn = secondStore.locator('[data-worker-portrait]');
    await standIn.waitFor();
    const initialWorker = await standIn.getAttribute('data-portrait-id');
    assert(['brad', 'beanie'].includes(initialWorker));
    const backdrop = secondStore.locator('.portrait img[aria-hidden="true"]').first();
    await backdrop.waitFor();
    const backdropNode = await backdrop.elementHandle();
    assert(backdropNode);
    assert.match(await backdrop.getAttribute('src'), /poutine-palace-background/);

    const firstStore = await poutine(first);
    const source = await first.evaluate(() => window.qaMedia.elements.find(audio => /poutinepalace/.test(audio.currentSrc))?.currentSrc);
    assert(source, 'The decoded venue track has a deployed URL');
    const partial = await first.request.get(source, { headers: { Range: 'bytes=0-31' } });
    assert.equal(partial.status(), 206);
    assert.match(partial.headers()['content-range'], /^bytes 0-31\/\d+$/);
    assert.equal((await partial.body()).length, 32);
    await button(firstStore, 'Work shift').click();
    await firstStore.getByText(/earned \$90\.00/).waitFor();
    assert.equal(await standIn.getAttribute('data-portrait-id'), initialWorker);
    assert(await backdropNode.evaluate(image => image.isConnected), 'Working a shift keeps the same backdrop node mounted');
    assert.equal(await secondStore.locator('.mouth').count(), 0);
    assert.equal(await secondStore.getByRole('img', { name: /Poutine Palace cashier/i }).count(), 0);
    const visitorEffects = await visitor.evaluate(() => [...window.qaMedia.tracks].some(([url, event]) => /sfx_work/i.test(url) && event.played));
    assert.equal(visitorEffects, false, 'Other controllers do not hear private work effects');
    await screenshot(visitor, 'v2-worker-portrait.png');
    await noPrivateAudio(host);

    await button(host,'Kick player QA Clerk').click();
    await button(host,'Confirm kick').click();
    await first.getByText(/You were removed by the host/i).waitFor();
    await secondStore.getByRole('img',{name:'Teal Beanie at work',exact:true}).waitFor();
    assert(await backdropNode.evaluate(image=>image.isConnected),'Changing workers keeps the original backdrop node');
    await track(first,privateMusic,'quiet');

    const beanieStore = await poutine(beanie);
    await button(beanieStore,'Work shift').click();
    await beanieStore.getByText(/earned \$90\.00/).waitFor();
    await standIn.waitFor();
    assert.equal(await standIn.getAttribute('data-portrait-id'),'beanie');
    assert(await backdropNode.evaluate(image=>image.isConnected),'Procedural worker stays over the same backdrop');
    await button(host,'Kick player QA Beanie').click();
    await button(host,'Confirm kick').click();
    await beanie.getByText(/You were removed by the host/i).waitFor();
    await secondStore.getByRole('img',{name:/Poutine Palace cashier/i}).waitFor();
    await standIn.waitFor({state:'hidden'});
    assert(await backdropNode.evaluate(image=>image.isConnected));
    await backdropNode.dispose();

    const saved = await visitor.context().storageState();
    await visitor.context().close();
    // An abrupt browser exit can take two 15-second heartbeats plus the reconnect grace.
    await host.locator('li[data-seat="2"]').getByText('Disconnected',{exact:true}).waitFor({ timeout: 50_000 });
    const returning = await browser.newPage({ ...options, storageState: saved });
    await primeProbe(returning);
    await returning.goto(entry);
    await returning.getByRole('textbox', { name: 'Room code' }).fill(code);
    await button(returning, 'Find room').click();
    const dropped = button(returning, /Seat 2.*QA Visitor/);
    await dropped.waitFor();
    await button(returning, 'Rejoin Seat 2').waitFor({ state: 'hidden' });
    await dropped.click();
    await button(returning, 'Rejoin Seat 2').click();
    await portrait(returning, '.hud', 'grandma');
    await portrait(host, 'li[data-seat="2"]', 'grandma');
    await portrait(host, '[data-pawn="2"]', 'grandma');
    const snapshot = (await (await returning.request.get('/api/session')).json()).snapshot;
    assert.equal(snapshot.player.portrait, 'grandma');
    assert.equal(snapshot.seat, 2);
    await noPrivateAudio(host);

    await button(host,'Kick player QA Visitor').click();
    await button(host,'Confirm kick').click();
    await button(host,'Kick player QA Visitor').waitFor({state:'hidden'});
    await host.getByText(/Room closed/i).waitFor();
    await noPrivateAudio(host);
  } finally {
    await browser.close();
  }
});
