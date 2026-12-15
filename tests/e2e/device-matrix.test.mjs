import assert from 'node:assert/strict';
import {holdLegacyRedirect} from './legacy-redirect.mjs';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import { openBrowser } from './browser.mjs';

const localEntry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const lanEntry = process.env.FASTLANE_LAN_URL;
const edge = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const phonePortrait = { width: 390, height: 844 };
const phoneLandscape = { width: 844, height: 390 };
const tabletPortrait = { width: 768, height: 1024 };
const tabletLandscape = { width: 1024, height: 768 };
// A resize represents space occupied by an on-screen keyboard in this fixture.
const tabletWithKeyboard = { width: 1024, height: 482 };
const timeout = 6500;
const button = (scope, name) => scope.getByRole('button', { name, exact: typeof name === 'string' });
const dialog = (page, name) => page.getByRole('dialog', { name, exact: true });
const camera = page => page.getByRole('combobox', { name: 'Map view', exact: true });
const venue = (page, name) => page.getByRole('region', { name: `${name} venue`, exact: true });
const map = page => page.getByRole('region', { name: 'Town board', exact: true });

async function pageFor(browser, entry, viewport, touch = false) {
  const page = await browser.newPage({ baseURL: new URL(entry).origin, viewport, hasTouch: touch,
    isMobile: touch, ignoreHTTPSErrors: new URL(entry).protocol === 'https:' });
  page.setDefaultTimeout(timeout);
  return page;
}

async function renderInMap(page, panel) {
  const name = await panel.getAttribute('aria-label');
  const frame = await page.waitForFunction(label => {
    const outer = document.querySelector('.map-viewport')?.getBoundingClientRect();
    const panel = document.querySelector(`:is([role="dialog"], section)[aria-label="${CSS.escape(label)}"]`);
    const bounds = panel?.getBoundingClientRect();
    if (outer?.width && outer.height && bounds?.width && bounds.height) {
      return { outer:outer.toJSON(), bounds:bounds.toJSON() };
    }
  },name);
  const { outer, bounds } = await frame.jsonValue();
  await frame.dispose();
  assert(bounds.x >= outer.x - 1 && bounds.y >= outer.y - 1);
  assert(bounds.x + bounds.width <= outer.x + outer.width + 1);
  assert(bounds.y + bounds.height <= outer.y + outer.height + 1);
}

async function localStart(page, input) {
  await page.goto(localEntry);
  await button(page, 'Play on one screen')[input]();
  await page.getByRole('textbox', { name: 'Player 1', exact: true }).fill('QA Tablet Cedar');
  await page.getByRole('textbox', { name: 'Player 2', exact: true }).fill('QA Tablet Maple');
  await button(page, 'Start game')[input]();
  await button(page, 'Ready')[input]();
}

async function pressEnter(locator) {
  await locator.focus();
  await locator.press('Enter');
}

async function keyboardTrip(browser, brand) {
  const page = await pageFor(browser, localEntry, phonePortrait);
  try {
    const actual = await page.evaluate(() => navigator.userAgent);
    assert.match(actual,brand);
    await localStart(page,'click');
    await camera(page).selectOption({ label: 'Main Street' });
    const destination = button(map(page),'Poutine Palace');
    await pressEnter(destination);
    const review = dialog(page,'Travel review');
    await review.waitFor();
    assert(await review.evaluate(panel => panel.contains(document.activeElement)),
      'Opening a travel review from the keyboard moves focus into the review');
    const option = review.getByRole('radio',{name:'Rideshare',exact:true});
    await option.focus();
    await page.keyboard.press('Space');
    assert(await option.isChecked());
    await review.getByText(/Fare \$11\.00/).waitFor();
    assert(await option.evaluate(control => control === document.activeElement));
    const before = await page.locator('.hud .stats').innerText();
    const contents = await review.innerText();

    await renderInMap(page,review);
    await page.setViewportSize(phoneLandscape);
    await renderInMap(page,review);
    assert.equal(await review.innerText(),contents);
    assert(await option.evaluate(control => control === document.activeElement));
    await page.keyboard.press('Tab');
    const focusedInReview = await review.evaluate(panel => panel.contains(document.activeElement));
    assert(focusedInReview,'Tab after the selected fare mode reaches a review control');
    await page.keyboard.press('Escape');
    await review.waitFor({state:'hidden'});
    assert.equal(await page.locator('.hud .stats').innerText(),before);
    assert(await destination.evaluate(target => target === document.activeElement),
      'Escape returns focus to the map destination that opened the review');

    await pressEnter(destination);
    await option.waitFor();
    await option.focus();
    await page.keyboard.press('Space');
    await pressEnter(button(review,'Confirm trip'));
    await venue(page,'Poutine Palace').waitFor();
    const stats = await page.locator('.hud .stats').innerText();
    assert.match(stats,/\$1,?989\.00/);
    assert.match(stats,/58h/);
  } finally {
    await page.context().close();
  }
}

test('Chrome keyboard reviews remain operable across phone layouts and settle one fare', { timeout: 45_000 }, async context => {
  const browser = await openBrowser();
  context.diagnostic(`Chrome ${browser.version()}`);
  try { await keyboardTrip(browser,/^(?!.*Edg\/).*Chrome\//); }
  finally { await browser.close(); }
});

test('Microsoft Edge keyboard reviews remain operable across phone layouts and settle one fare', {
  timeout: 45_000,
  skip: !existsSync(edge) && 'Microsoft Edge executable is unavailable',
}, async context => {
  const browser = await openBrowser({executablePath:edge});
  context.diagnostic(`Microsoft Edge ${browser.version()}`);
  try { await keyboardTrip(browser,/Edg\//); }
  finally { await browser.close(); }
});

test('Shared tablet rotates with a selected meal and shrinks over a focused settings input before Ready handoff', {
  timeout: 48_000,
}, async () => {
  const browser = await openBrowser();
  try {
    const page = await pageFor(browser,localEntry,tabletPortrait,true);
    await localStart(page,'tap');
    await camera(page).selectOption({label:'Main Street'});
    await button(map(page),'Poutine Palace').tap();
    await button(dialog(page,'Travel review'),'Confirm trip').tap();
    const shop = venue(page,'Poutine Palace');
    await shop.waitFor();
    const greeting = button(shop,'Dismiss greeting');
    if (await greeting.isVisible()) await greeting.tap();
    const meal = button(shop,/^Garden Salad Poutine/);
    await meal.tap();
    const checkout = button(shop,'Buy Garden Salad Poutine for $19.00');
    const quote = await checkout.innerText();
    await page.setViewportSize(tabletLandscape);
    await renderInMap(page,shop);
    assert.equal(await checkout.innerText(),quote);
    assert.equal(await meal.getAttribute('aria-pressed'),'true');
    await checkout.tap();
    assert.equal(await dialog(page,'Review purchase').count(),0);
    await shop.getByText(/Bought Garden Salad Poutine for \$19\.00/).waitFor();
    assert.match(await page.locator('.hud .stats').innerText(),/\$1,?981\.00/);

    await button(page,'Phone').tap();
    await button(dialog(page,'Phone'),'Game Settings').tap();
    const settings = dialog(page,'Game Settings');
    const input = settings.getByRole('spinbutton',{name:'Greeting duration (seconds)',exact:true});
    await input.tap();
    await input.fill('5');
    await page.setViewportSize(tabletWithKeyboard);
    await renderInMap(page,settings);
    assert.equal(await input.inputValue(),'5');
    assert(await input.evaluate(control => control === document.activeElement));
    await button(settings,'Back to Phone').tap();
    assert.equal(await dialog(page,'Phone').count(),1,'The first tap leaves Settings when an edited field loses focus');
    await button(dialog(page,'Phone'),'Close Phone').tap();
    assert(await shop.isVisible());
    assert.equal(await meal.getAttribute('aria-pressed'),'true');
    await page.setViewportSize(tabletPortrait);
    await button(page,'End Week').tap();
    const ready = button(page,'Ready');
    await ready.waitFor();
    assert.equal(await page.locator('.private').count(),0);
    assert.doesNotMatch(await page.locator('main#board').innerText(),/Garden Salad Poutine|\$1,?981|Hours/);
    await ready.tap();
    await button(page,'End Week').waitFor();
    assert.match(await page.locator('.hud .stats').innerText(),/\$2,?000\.00/);
    assert.equal(await shop.count(),0);
  } finally {
    await browser.close();
  }
});

async function session(page) {
  const result = await page.request.get('/api/session',{timeout});
  assert.equal(result.status(),200);
  return (await result.json()).snapshot;
}

async function actionReply(page, type, trigger) {
  const ready = page.waitForResponse(response => new URL(response.url()).pathname === '/api/action' &&
    response.request().postDataJSON()?.command?.type === type);
  await trigger();
  const response = await ready;
  const reply = await response.json();
  assert(reply.receipt?.ok,reply.receipt?.message);
  return {reply,sent:response.request().postDataJSON()};
}

async function waiting(page, peer) {
  await page.getByText(`Waiting for ${peer}`,{exact:true}).waitFor();
  assert.equal(await page.locator('.private').count(),0);
  assert.equal((await session(page)).player,null);
}

test('Alternating LAN tablets restore a held redirect after offline rotation, then hand off privately', {
  timeout: 55_000,
  skip: !lanEntry && 'Set FASTLANE_LAN_URL to the LAN browser entry',
}, async () => {
  const browser = await openBrowser();
  const creatorName = 'QA Matrix Cedar';
  const joinerName = 'QA Matrix Maple';
  let creator;
  let running = false;
  try {
    creator = await pageFor(browser,lanEntry,tabletLandscape,true);
    const joiner = await pageFor(browser,lanEntry,tabletPortrait,true);
    const baseURL = new URL(lanEntry).origin;
    await creator.goto('/');
    await creator.getByRole('link',{name:'Take turns on two browsers',exact:true}).tap();
    await creator.getByLabel('Player name',{exact:true}).fill(creatorName);
    const creation = creator.waitForResponse(response => new URL(response.url()).pathname === '/api/rooms');
    await button(creator,'Create room').tap();
    const {snapshot:created} = await (await creation).json();
    assert.equal(created.mode,'turn-based');
    await joiner.goto('/lan');
    await joiner.getByLabel('Room code',{exact:true}).fill(created.code);
    await button(joiner,'Find room').tap();
    await joiner.getByLabel('Player name',{exact:true}).fill(joinerName);
    await button(joiner,'Join room').tap();
    await joiner.getByText('Waiting for host to start',{exact:true}).waitFor();
    await button(creator,'Start game').tap();
    running = true;
    await button(creator,'End Week').waitFor();
    await waiting(joiner,creatorName);

    const before = (await session(creator)).player;
    await camera(creator).selectOption({label:'City Map'});
    const destination = button(map(creator),'Wallymart');
    await pressEnter(destination);
    const travel = dialog(creator,'Travel review');
    await travel.waitFor();
    assert(await travel.evaluate(panel => panel.contains(document.activeElement)));
    await creator.keyboard.press('Escape');
    await travel.waitFor({state:'hidden'});
    assert(await destination.evaluate(target => target === document.activeElement));
    await destination.tap();
    await travel.getByRole('radio',{name:'Rideshare',exact:true}).check();
    await actionReply(creator,'travel',() => button(travel,'Confirm trip').tap());
    const hold = await holdLegacyRedirect(creator,'poutine');
    assert.equal(hold.quote.destination,'poutine');
    const review = dialog(creator,'Review redirect');
    await renderInMap(creator,review);
    assert(await review.evaluate(panel => panel.contains(document.activeElement)));
    const cancel = button(review,'Close redirect review');
    await cancel.focus();
    const originalReview = await review.innerText();
    await creator.context().setOffline(true);
    try {
      await creator.setViewportSize(tabletPortrait);
      await renderInMap(creator,review);
      assert.equal(await review.innerText(),originalReview);
      assert(await cancel.evaluate(control => control === document.activeElement));
      assert.equal((await session(joiner)).player,null);
      assert.equal((await session(joiner)).game.seats[0].trip.hold.pausedAt,hold.pausedAt);
      assert.equal(await creator.evaluate(() => navigator.onLine),false);
    } finally {
      await creator.context().setOffline(false);
    }
    await creator.waitForFunction(() => navigator.onLine);
    await creator.reload();
    await renderInMap(creator,review);
    assert.equal(await review.innerText(),originalReview);
    const continued = (await session(creator)).player;
    assert.equal(continued.trip.hold.id,hold.id);
    assert.equal(continued.cash,before.cash);
    assert.equal(continued.minutes,before.minutes);
    const confirm = await actionReply(creator,'confirmRedirect',() => button(review,'Confirm redirect').tap());
    await venue(creator,'Poutine Palace').waitFor();
    const after = (await session(creator)).player;
    assert.equal(after.cash,before.cash-hold.quote.fare);
    assert.equal(after.minutes,before.minutes-hold.quote.minutes);
    assert.equal(after.ledger.fares,hold.quote.fare);
    const replay = await creator.request.post('/api/action',{headers:{Origin:baseURL},timeout,data:confirm.sent});
    assert.deepEqual((await replay.json()).receipt,confirm.reply.receipt);
    assert.equal((await session(creator)).player.cash,after.cash);

    await actionReply(creator,'endWeek',() => button(creator,'End Week').tap());
    await waiting(creator,joinerName);
    await joiner.setViewportSize(tabletLandscape);
    await button(joiner,'End Week').waitFor();
    assert.equal((await session(joiner)).player.cash,200000);
    assert.equal((await session(joiner)).player.ledger.fares,0);
    await actionReply(joiner,'endWeek',() => button(joiner,'End Week').tap());
    await button(creator,'End Week').waitFor();
    assert.equal((await session(creator)).game.week,2);
  } finally {
    try {
      if (running) {
        const current = await session(creator);
        if (current.game.phase !== 'over' && current.seats.some(seat => seat.id === 2 && seat.presence !== 'removed')) {
          const response = await creator.request.post('/api/host/kick',{headers:{Origin:new URL(lanEntry).origin},timeout,
            data:{seat:2,week:current.game.week}});
          assert(response.ok(),`Cleanup did not remove the other seat: ${response.status()}`);
        }
      }
    } finally {
      await browser.close();
    }
  }
});

test('The same LAN phone profile retains a quantity checkout through disconnection and short landscape', {
  timeout: 55_000,
  skip: !lanEntry && 'Set FASTLANE_LAN_URL to an isolated LAN browser entry',
}, async context => {
  const browser = await openBrowser();
  const creatorName = 'QA Offline Cedar';
  const peerName = 'QA Offline Maple';
  const baseURL = new URL(lanEntry).origin;
  context.diagnostic(`Headless Chrome ${browser.version()}, touch viewport 390 × 844 to 844 × 390`);
  let creator;
  let running = false;
  try {
    creator = await pageFor(browser,lanEntry,phonePortrait,true);
    const peer = await pageFor(browser,lanEntry,phonePortrait,true);
    const links = [];
    await creator.routeWebSocket('**/live', socket => {
      links.push({controller:socket,authority:socket.connectToServer()});
    });
    const submitted = [];
    creator.on('request', request => {
      if (new URL(request.url()).pathname !== '/api/action' || request.method() !== 'POST') return;
      const {command} = request.postDataJSON();
      if (command?.type === 'buy') submitted.push(command);
    });
    await creator.goto('/');
    await creator.getByRole('link',{name:'Take turns on two browsers',exact:true}).tap();
    await creator.getByLabel('Player name',{exact:true}).fill(creatorName);
    const creation = creator.waitForResponse(response=>new URL(response.url()).pathname === '/api/rooms');
    await button(creator,'Create room').tap();
    const {snapshot:{code}} = await (await creation).json();
    await peer.goto('/lan');
    await peer.getByLabel('Room code',{exact:true}).fill(code);
    await button(peer,'Find room').tap();
    await peer.getByLabel('Player name',{exact:true}).fill(peerName);
    await button(peer,'Join room').tap();
    await peer.getByText('Waiting for host to start',{exact:true}).waitFor();
    await button(creator,'Start game').tap();
    running = true;
    await button(creator,'End Week').waitFor();
    await waiting(peer,creatorName);

    await camera(creator).selectOption({label:'Retail Park'});
    await button(map(creator),'Wallymart').tap();
    const travel = dialog(creator,'Travel review');
    await travel.getByRole('radio',{name:'Rideshare',exact:true}).check();
    await actionReply(creator,'travel',()=>button(travel,'Confirm trip').tap());
    const shop = venue(creator,'Wallymart');
    await shop.waitFor();
    const greeting = button(shop,'Dismiss greeting');
    if (await greeting.isVisible()) await greeting.tap();
    const selected = shop.locator('[data-item="wally-box-dinner"]');
    await selected.tap();
    await button(shop,'Choose quantity for Dinner In a Box').tap();
    const review = dialog(creator,'Review purchase');
    await renderInMap(creator,review);
    const quantity = review.getByRole('combobox',{name:'Quantity',exact:true});
    await quantity.selectOption('2');
    await review.getByText('$32.00',{exact:true}).waitFor();
    const quote = await review.innerText();
    const cancel = button(review,'Cancel');
    await cancel.focus();
    const focusedControl = () => creator.evaluate(()=>({text:document.activeElement?.textContent?.trim().slice(0,80),
      label:document.activeElement?.getAttribute('aria-label'),tag:document.activeElement?.tagName}));
    const before = await session(creator);
    const stableLink = links.at(-1);
    assert(stableLink);

    await creator.context().setOffline(true);
    try {
      const beforeLossFocus = await focusedControl();
      // Chromium's offline profile can leave an existing WebSocket open. Break both ends
      // so this also exercises the application's real recovery and resubscription path.
      await Promise.all([stableLink.controller.close(),stableLink.authority.close()]);
      await creator.locator('.room-status').getByText(/Connection lost\. Reconnecting/).waitFor();
      const afterLossFocus = await focusedControl();
      await peer.waitForFunction(async()=>{
        const current = await fetch('/api/session',{cache:'no-store'}).then(reply=>reply.json());
        return current.snapshot.seats.find(seat=>seat.id === 1)?.presence === 'recovering';
      });
      assert.equal(await creator.evaluate(()=>navigator.onLine),false);
      assert.equal(await creator.evaluate(async()=>fetch('/healthz',{cache:'no-store'}).then(()=>false).catch(()=>true)),true);
      await creator.setViewportSize(phoneLandscape);
      await renderInMap(creator,review);
      assert.equal(await review.innerText(),quote);
      assert.equal(await quantity.inputValue(),'2');
      assert.equal(await selected.getAttribute('aria-pressed'),'true');
      assert(await cancel.evaluate(control=>control === document.activeElement),
        `The footer Cancel survives redraw and rotation: ${JSON.stringify([beforeLossFocus,afterLossFocus,await focusedControl()])}`);
      assert.deepEqual(submitted,[]);
      await waiting(peer,creatorName);
    } finally {
      await creator.context().setOffline(false);
    }

    await creator.waitForFunction(()=>navigator.onLine);
    await creator.locator('.room-status').getByText(/Connection lost\. Reconnecting/).waitFor({state:'hidden'});
    await peer.waitForFunction(async()=>{
      const current = await fetch('/api/session',{cache:'no-store'}).then(reply=>reply.json());
      return current.snapshot.seats.find(seat=>seat.id === 1)?.presence === 'connected';
    });
    assert(links.length > 1,'The controller opened a fresh live connection');
    await renderInMap(creator,review);
    assert.equal(await review.innerText(),quote);
    assert.equal(await quantity.inputValue(),'2');
    assert.equal(await selected.getAttribute('aria-pressed'),'true');
    assert(await cancel.evaluate(control=>control === document.activeElement),
      'The focused footer Cancel survives resubscription');
    const reconnected = await session(creator);
    assert.deepEqual([reconnected.code,reconnected.seat,reconnected.game.week,reconnected.player.version],
      [before.code,before.seat,before.game.week,before.player.version]);
    assert.deepEqual(reconnected.player.ledger,before.player.ledger);
    const checkout = await actionReply(creator,'buy',()=>button(review,'Confirm purchase').tap());
    await shop.getByText(/Bought 2 × Dinner In a Box for \$32\.00/).waitFor();
    assert.deepEqual(submitted,[checkout.sent.command]);
    assert.equal(checkout.sent.command.quantity,2);
    assert.equal(checkout.reply.receipt.amount,3200);
    const committed = checkout.reply.snapshot.player;
    assert.equal(committed.cash,before.player.cash-3200);
    assert.equal(committed.minutes,before.player.minutes);
    assert.equal(committed.ledger.meals.length,before.player.ledger.meals.length);
    assert.equal(committed.food.coldUsed,before.player.food.coldUsed+4);
    assert.equal(committed.ledger.purchases,before.player.ledger.purchases+3200);

    await creator.reload();
    await creator.locator('.hud').getByText(creatorName,{exact:true}).waitFor();
    assert.equal(await review.count(),0);
    const reloaded = (await session(creator)).player;
    assert.deepEqual([reloaded.cash,reloaded.minutes,reloaded.ledger],[committed.cash,committed.minutes,committed.ledger]);
    const replay = await creator.request.post('/api/action',{headers:{Origin:baseURL},timeout,data:checkout.sent});
    assert(replay.ok());
    const replayed = await replay.json();
    assert.deepEqual(replayed.receipt,checkout.reply.receipt);
    assert.equal(replayed.snapshot.player.cash,committed.cash);
    assert.deepEqual(replayed.snapshot.player.ledger,committed.ledger);
    await waiting(peer,creatorName);
    assert.doesNotMatch(await peer.locator('main#board').innerText(),/Dinner In a Box|\$32\.00/);
  } finally {
    try {
      if (running) {
        const current = await session(creator);
        if (current.game.phase !== 'over' && current.seats.some(seat=>seat.id === 2 && seat.presence !== 'removed')) {
          const response = await creator.request.post('/api/host/kick',{headers:{Origin:baseURL},timeout,
            data:{seat:2,week:current.game.week}});
          assert(response.ok(),`Cleanup did not remove the other seat: ${response.status()}`);
        }
      }
    } finally {
      await browser.close();
    }
  }
});
