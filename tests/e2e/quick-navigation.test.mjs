import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { closeWeeklyUpdates, localTurnNotice, openBrowser, screenshot } from './browser.mjs';

const localEntry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const lanOrigin = process.env.FASTLANE_LAN_URL;
const first = 'QA Shortcut Cedar';
const second = 'QA Shortcut Maple';
const home = 'Slum Lord Apartments';
const diner = 'Poutine Palace';
const university = 'Bovine University';
const tom = 'Tom Hurtin’s';
const factory = 'Box Factory';
const work = /^Go to work$/i;
const shortcuts = [work, 'Fast Food', /^Go home$/i, /^Go to university$/i];
const toolbar = page => page.getByRole('group', { name: 'Map shortcuts', exact: true });
const layoutOrder = ['work','food','home','university','employment','phone','city'];
const opts = { viewport: { width: 1366, height: 768 }, ignoreHTTPSErrors: true, reducedMotion: 'reduce' };
const btn = (scope, name) => scope.getByRole('button', { name, exact: typeof name === 'string' });
const town = page => page.getByRole('region', { name: 'Town board', exact: true });
const board = page => page.locator('main#board');
const marker = page => town(page).locator('button[data-workplace][data-go]');
const review = page => page.getByRole('dialog', { name: 'Travel review', exact: true });
const venue = (page, name) => page.getByRole('region', { name: name + ' venue', exact: true });
const mapSelect = page => page.locator('.camera select[aria-label="Map view"]');

async function chooseMap(page, label) {
  const picker = btn(page, 'Map view');
  if (await picker.isVisible()) {
    await picker.tap();
    await btn(page.getByRole('dialog', { name: 'Map view', exact: true }), label).tap();
  } else {
    await mapSelect(page).selectOption({ label });
  }
}

async function boardActions(page) {
  const frame = town(page).locator('.map-frame');
  const result = await frame.evaluate(node=>{
    const map = node.getBoundingClientRect();
    const viewport = node.closest('.map-viewport');
    const shell = node.closest('.map-shell');
    const panel = viewport.querySelector('.map-action-panel');
    const group = viewport.querySelector('.map-shortcuts');
    const end = panel?.querySelector('button[data-action="end"]');
    const menus = panel?.querySelector('.map-destination-finder');
    if (!group || !end || !menus) return {targeting:false};
    const panelBox = panel.getBoundingClientRect();
    const ending = end.getBoundingClientRect();
    const shellBox = shell.getBoundingClientRect();
    const groupBox = group.getBoundingClientRect();
    const viewportBox = viewport.getBoundingClientRect();
    const buttons = [...group.querySelectorAll('button')];
    const range = (child,container) => child.width>0 && child.height>0 && child.x>=container.x-1 && child.y>=container.y-1 &&
      child.right<=container.right+1 && child.bottom<=container.bottom+1;
    const clickable = button => {
      const box = button.getBoundingClientRect();
      return button.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2));
    };
    const beside = panelBox.left >= shellBox.right-1;
    const below = panelBox.top >= shellBox.bottom-1;
    const compact = matchMedia('(max-width: 720px), (max-height: 520px)').matches;
    const header = shell.querySelector('.map-header');
    const expectedWidth = Math.min(34,Math.max(19,shell.clientWidth*.065));
    const expectedHeight = Math.min(34,Math.max(21,shell.clientWidth*.065));
    const shortcutsOnMap = header.contains(group) && groupBox.bottom <= map.top+1 &&
      Math.abs(groupBox.right-map.right+4) <= 2 &&
      getComputedStyle(shell,'::before').backgroundImage !== 'none' &&
      buttons.every(button=>{
        const box = button.getBoundingClientRect();
        return range(box,header.getBoundingClientRect()) && Math.abs(box.width-expectedWidth) <= 1 &&
          Math.abs(box.height-expectedHeight) <= 1;
      });
    return {targeting:true,order:buttons.map(button=>button.dataset.mapIcon),
      fitted:range(shellBox,viewportBox) && range(panelBox,viewportBox) && range(ending,panelBox),
      panelPlacement:(matchMedia('(min-width: 880px), (min-width: 480px) and (orientation: landscape)').matches ? beside : below) && range(map,shellBox),
      toolbarPlacement:['2.3','2.4'].includes(document.documentElement.dataset.release)
        ? header.contains(group) && buttons.every(button=>compact ? button.offsetHeight >= 44 : clickable(button)) : compact ? shortcutsOnMap : panel.contains(group),
      endSeparate:!group.contains(end),finderSeparate:!shell.contains(menus),
      endReachable:clickable(end)};
  });
  const size = page.viewportSize();
  const view = await frame.getAttribute('data-map');
  assert.deepEqual(result,{targeting:true,order:layoutOrder,fitted:true,panelPlacement:true,toolbarPlacement:true,endSeparate:true,finderSeparate:true,endReachable:true},
    `${view} map at ${size.width}×${size.height}`);
  const shortcut = toolbar(page).locator('button:not(:disabled)').first();
  await shortcut.scrollIntoViewIfNeeded();
  await exposedPoint(shortcut);
}

async function assertActionsPrivate(page) {
  assert.equal(await toolbar(page).count(),0);
  assert.equal(await page.getByRole('group',{name:'Destination finder',exact:true}).count(),0);
  for (const name of [...shortcuts,'End Week','Phone','Show City Map']) assert.equal(await btn(page,name).count(),0);
}

async function exposedPoint(target) {
  const point = await target.evaluate(node=>{
    const rect = node.getBoundingClientRect();
    for (const fx of [.5,.25,.75]) for (const fy of [.5,.25,.75]) {
      const x = rect.x+rect.width*fx;
      const y = rect.y+rect.height*fy;
      if (node.contains(document.elementFromPoint(x,y))) return {x,y};
    }
    return null;
  });
  assert(point,`${await target.getAttribute('aria-label')} has an exposed actionable point`);
  return point;
}

async function see(scope, text) {
  await scope.getByText(text, { exact: typeof text === 'string' }).first().waitFor();
}

async function stats(page) {
  const text = await page.locator('.hud').innerText();
  const cash = text.match(/Cash\s*\$([\d,]+\.\d{2})/);
  const time = await page.locator('.map-clock-time progress').getAttribute('aria-valuetext');
  const hours = time.match(/used this week, (?:(\d+)h)?\s*(?:(\d+)m)? remaining/);
  assert(cash && hours, text);
  return { cash: Math.round(Number(cash[1].replaceAll(',', '')) * 100), minutes: Number(hours[1] ?? 0) * 60 + Number(hours[2] ?? 0) };
}

async function workplace(page, destination) {
  await marker(page).waitFor();
  assert.equal(await marker(page).count(), 1);
  assert.equal(await marker(page).getAttribute('data-go'), destination);
  if (await page.locator('.portrait-camera').count()) {
    assert.match(await marker(page).evaluate(node=>getComputedStyle(node,'::after').clipPath),/^polygon/);
  } else await see(marker(page), 'Work');
}

async function close(panel, pointer = 'click') {
  await btn(panel, 'Close venue')[pointer]();
  await panel.waitFor({ state: 'hidden' });
}

async function selectTransport(page, mode, pointer) {
  await btn(toolbar(page), 'Phone')[pointer]();
  const phone = page.getByRole('dialog', { name: 'Phone', exact: true });
  await btn(phone, 'Travel')[pointer]();
  const travel = page.getByRole('dialog', { name: 'Travel', exact: true });
  if (await btn(travel,'Travel mode').isVisible()) {
    await btn(travel,'Travel mode').tap();
    await btn(page.getByRole('dialog',{name:'Travel mode',exact:true}),mode).tap();
  } else await travel.getByRole('combobox',{name:'Travel mode',exact:true}).selectOption({label:mode});
  await see(travel, 'Current mode ' + mode);
  await btn(travel, 'Back to Phone')[pointer]();
  await btn(phone, 'Close Phone')[pointer]();
}

async function route(page, target, destination, { price = 0, minutes, mode = 'Walk', pointer = 'click', rotate, cancel = false }) {
  const direct = shortcuts.includes(target) || target instanceof RegExp;
  if (direct) await selectTransport(page, mode, pointer);
  const starting = await stats(page);
  if (direct) {
    await btn(toolbar(page), target)[pointer]();
    if (mode === 'Rideshare') {
      assert.equal(await review(page).locator('[name=rideshare-tip]').inputValue(),'10');
      await btn(review(page),'Confirm trip')[pointer]();
    }
    const arrived = venue(page, destination);
    await arrived.waitFor();
    assert.equal(await review(page).count(), 0);
    assert.deepEqual(await stats(page), { cash: starting.cash - price, minutes: starting.minutes - minutes });
    const greeting = btn(arrived, 'Dismiss greeting');
    if (await greeting.isVisible()) await greeting[pointer]();
    return arrived;
  }
  const textTime = [Math.floor(minutes / 60) ? Math.floor(minutes / 60) + 'h' : '', minutes % 60 ? minutes % 60 + 'm' : ''].filter(Boolean).join(' ');
  const heading = review(page).getByRole('heading', { name: 'Travel to ' + destination, exact: true });
  await btn(board(page), target)[pointer]();
  await heading.waitFor();
  const transport = review(page).getByRole('radio', { name: mode, exact: true });
  await transport.check();
  await see(review(page), new RegExp('Travel time '+textTime+'/60h'));
  assert((await review(page).innerText()).includes('Fare $' + (price / 100).toFixed(2)));
  assert.deepEqual(await stats(page), starting);
  if (rotate) {
    const details = await review(page).innerText();
    await page.setViewportSize(rotate);
    assert.equal(await review(page).innerText(), details);
    assert.deepEqual(await stats(page), starting);
  }
  if (cancel) {
    await btn(review(page), 'Cancel')[pointer]();
    await review(page).waitFor({ state: 'hidden' });
    assert.deepEqual(await stats(page), starting);
    return;
  }
  await btn(review(page), 'Confirm trip')[pointer]();
  const arrived = venue(page, destination);
  await arrived.waitFor();
  assert.deepEqual(await stats(page), { cash: starting.cash - price, minutes: starting.minutes - minutes });
  const greeting = btn(arrived, 'Dismiss greeting');
  if (await greeting.isVisible()) await greeting[pointer]();
  return arrived;
}

async function pass(page, name) {
  await btn(page, 'End Week').tap();
  await localTurnNotice(page, name).waitFor();
  assert.equal(await marker(page).count(), 0);
  for (const label of shortcuts) assert.equal(await btn(board(page), label).count(), 0);
  assert.equal(await toolbar(page).count(), 0);
  await btn(page, 'Ready').tap();
  await closeWeeklyUpdates(page);
  const next = btn(page.locator('.newspaper-reader'),'Close newspaper');
  if (await next.isVisible()) await next.tap();
  assert.equal(await toolbar(page).getByRole('button').count(), layoutOrder.length);
}

test('Frozen V1 map shortcuts connect the same destinations and conceal workplace at handoff', async () => {
  const travel = await readFile(new URL('../../reference/v1/fewsters-travel.js', import.meta.url), 'utf8');
  const source = await readFile(new URL('../../reference/v1/fewsters-in-the-fast-lane-vga.html', import.meta.url), 'utf8');
  assert.match(travel, /fastFoodVenues=\['poutine','tom'\]/);
  assert.match(travel, /\['go-home',\(\)=>state\.home\]/);
  assert.match(travel, /\['go-to-university',\(\)=>'uni'\]/);
  assert.match(travel, /\['go-to-work',\(\)=>workplaceJobs\(\)\[0\]\?\.venue\]/);
  assert.match(source, /:has\(:is\(#handoff,#match-result\)\[open\]\).*workplace-badge\)\{visibility:hidden\}/);
  const group = source.match(/<div class="map-shortcuts">([\s\S]*?)<\/div>/)[1];
  assert.deepEqual([...group.matchAll(/<button[^>]+id="([^"]+)"/g)].map(match=>match[1]),
    ['go-to-work','go-to-fast-food','go-home','go-to-university','open-phone','map-city']);
});

test('Desktop and phone shortcuts stay on the map through resize and handoff', {timeout:75_000},async () => {
  const browser = await openBrowser({confirmTravelDestination:false});
  try {
    const page = await browser.newPage({...opts,hasTouch:true});
    await page.goto(localEntry);
    await btn(page,'Play on one screen').click();
    await page.getByLabel('Player 1',{exact:true}).fill(first);
    await page.getByLabel('Player 2',{exact:true}).fill(second);
    await btn(page,'Start game').click();
    await assertActionsPrivate(page);
    await btn(page,'Ready').click();
    const map = mapSelect(page);
    const views = await map.locator('option').allTextContents();
    for (const viewport of [opts.viewport,{width:390,height:844},{width:320,height:700},{width:844,height:390},{width:640,height:320}]) {
      await page.setViewportSize(viewport);
      for (const view of views) {
        await chooseMap(page,view);
        await boardActions(page);
      }
      await btn(toolbar(page),'Show City Map').tap();
      assert.equal(await map.inputValue(),'city');
      await screenshot(page,`map-controls-${viewport.width}x${viewport.height}.png`);
    }
    for (const viewport of [{width:844,height:390},{width:640,height:320}]) {
      await page.setViewportSize(viewport);
      await chooseMap(page,'Campus & Civic');
      const point = await exposedPoint(btn(town(page),university));
      await page.touchscreen.tap(point.x,point.y);
      const campus = venue(page,university);
      await campus.waitFor();
      await close(campus,'tap');
    }
    await btn(town(page),'End Week').tap();
    await see(page,'Pass to '+second);
    await assertActionsPrivate(page);
    await btn(page,'Ready').tap();
    await boardActions(page);
  } finally {
    await browser.close();
  }
});

test('V2.4 desktop Work, Home and Jobs travel from the map header', {timeout:40_000},async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage(opts);
    await page.goto(localEntry);
    await btn(page,'Play on one screen').click();
    await page.locator('[name=openingProfile]').selectOption('guided');
    await btn(page,'Start game').click();
    await btn(page,'Ready').click();
    const header = page.locator('.map-header');
    for (const [width,height,label,destination] of [[1366,768,work,diner],[1024,600,/^Go home$/i,home],[1366,768,'Go to Employment Office','Employment Office']]) {
      await page.setViewportSize({width,height});
      assert.equal(await toolbar(page).count(),1);
      await btn(header,label).click();
      const arrived = venue(page,destination);
      await arrived.waitFor();
      assert.equal(await review(page).count(),0);
      await exposedPoint(btn(header,'Phone'));
      await close(arrived);
    }
  } finally {
    await browser.close();
  }
});

test('Phone opens over Dollarish and suspends map input without clearing the inspected item', {timeout:60_000},async () => {
  const browser = await openBrowser({confirmTravelDestination:false});
  try {
    const page = await browser.newPage({...opts,hasTouch:true});
    await page.goto(localEntry);
    await btn(page,'Play on one screen').click();
    await btn(page,'Start game').click();
    await btn(page,'Ready').click();
    await chooseMap(page,'West End');
    await btn(town(page),'Dollarish').click();
    const shop = venue(page,'Dollarish');
    await shop.waitFor();
    const closeGreeting = btn(shop,'Dismiss greeting');
    if (await closeGreeting.isVisible()) await closeGreeting.click();
    const item = shop.locator('[data-item="dollar-beans"]');
    await item.click();
    const phone = btn(page,'Phone');
    const dialog = page.getByRole('dialog',{name:'Phone',exact:true});
    for (const viewport of [opts.viewport,{width:390,height:844}]) {
      await page.setViewportSize(viewport);
      if (viewport.width < 720) await page.locator('.portrait-camera').waitFor({state:'attached'});
      const point = await exposedPoint(phone);
      await page.touchscreen.tap(point.x,point.y);
      await dialog.waitFor();
      for (const key of ['Tab','Shift+Tab','Tab']) {
        await page.keyboard.press(key);
        assert(await dialog.evaluate(panel=>panel.contains(document.activeElement)));
      }
      await btn(dialog,'Game Settings').click();
      const settings = page.getByRole('dialog',{name:'Game Settings',exact:true});
      await btn(settings,'Back to Phone').click();
      await btn(dialog,'Close Phone').click();
      assert(await phone.evaluate(node=>node===document.activeElement));
      assert.equal(await item.getAttribute('aria-expanded'),'true');
    }
    await close(shop,'tap');
  } finally {
    await browser.close();
  }
});

test('Employment Office and Dollarish both leave their desktop Close and on-map Phone independently clickable', {timeout:55_000},async () => {
  const browser = await openBrowser({confirmTravelDestination:false});
  try {
    const page = await browser.newPage(opts);
    await page.goto(localEntry);
    await btn(page,'Play on one screen').click();
    await btn(page,'Start game').click();
    await btn(page,'Ready').click();
    const camera = page.getByRole('combobox',{name:'Map view',exact:true});
    const phone = btn(toolbar(page),'Phone');
    for (const [district,name] of [['South End','Employment Office'],['West End','Dollarish']]) {
      await camera.selectOption({label:district});
      await btn(town(page),name).click();
      const shop = venue(page,name);
      await shop.waitFor();
      const greeting = btn(shop,'Dismiss greeting');
      if (await greeting.isVisible()) await greeting.click();
      await exposedPoint(phone);
      await exposedPoint(btn(shop,'Close venue'));
      await phone.click();
      const dialog = page.getByRole('dialog',{name:'Phone',exact:true});
      await dialog.waitFor();
      await btn(dialog,'Close Phone').click();
      assert(await shop.isVisible());
      await close(shop);
    }
  } finally {
    await browser.close();
  }
});

test('Local touch map icons travel directly while building clicks can still review a route', {
  timeout: 80_000,
}, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ ...opts, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    page.setDefaultTimeout(10_000);
    await page.goto(localEntry);
    await btn(page, 'Play on one screen').tap();
    await page.locator('[name=openingProfile]').selectOption('guided',{force:true});
    await page.getByLabel('Player 1', { exact: true }).fill(first);
    await page.getByLabel('Player 2', { exact: true }).fill(second);
    await btn(page, 'Start game').tap();
    await btn(page, 'Ready').tap();
    const standard = { mode: 'Rideshare', price: 1430, minutes: 150, pointer: 'tap' };
    const map = mapSelect(page);
    assert.equal(await map.inputValue(), 'west', 'portrait starts in the home district');
    await chooseMap(page,'Main Street');
    await workplace(page, 'poutine');
    const initial = await stats(page);
    const city = btn(toolbar(page), 'Show City Map');
    assert.equal(await city.getAttribute('aria-pressed'), 'false');
    await city.tap();
    assert.equal(await map.inputValue(), 'city');
    assert.equal(await city.getAttribute('aria-pressed'), 'true');
    assert.deepEqual(await stats(page), initial);
    assert.equal(await toolbar(page).getByRole('button').count(), layoutOrder.length);
    assert.equal(await btn(board(page), 'Phone').count(), 1);
    await chooseMap(page,'Main Street');
    await route(page, diner, diner, { ...standard, rotate: { width: 844, height: 390 }, cancel: true });
    const atWork = await route(page, work, diner, standard);
    await close(atWork, 'tap');
    await page.setViewportSize({ width: 390, height: 844 });
    const atHome = await route(page, /^Go home$/i, home, { minutes: 270, pointer: 'tap' });
    await close(atHome, 'tap');
    const onCampus = await route(page, /^Go to university$/i, university, { mode: 'Rideshare', price: 1980, minutes: 210, pointer: 'tap' });
    await close(onCampus, 'tap');
    await chooseMap(page,'City Map');
    const retail = await route(page, 'Wallymart', 'Wallymart', { minutes: 450, pointer: 'tap' });
    await close(retail, 'tap');
    const nearest = await route(page, 'Fast Food', tom, { mode: 'Walk', minutes: 120, pointer: 'tap' });
    await close(nearest, 'tap');

    await pass(page, second);
    assert.deepEqual(await stats(page), { cash: 200_000, minutes: 3600 });
    await pass(page, first);
    await see(page.locator('.hud'), 'Week 2');
    await chooseMap(page,'City Map');
    await town(page).getByRole('img', { name: 'Road closed', exact: true }).first().waitFor();
    const rerouted = await route(page, work, diner, { mode: 'Rideshare', price: 2310, minutes: 240, pointer: 'tap' });
    await close(rerouted, 'tap');
  } finally {
    await browser.close();
  }
});

test('Unemployed work stays disabled and a fast-food redirect uses the current trip position', { timeout: 55_000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage(opts);
    page.setDefaultTimeout(10_000);
    await page.clock.install();
    await page.goto(localEntry);
    await btn(page, 'Play on one screen').click();
    await page.getByRole('combobox', { name: 'Opening profile', exact: true }).selectOption({ label: 'Classic V1' });
    await btn(page, 'Start game').click();
    await btn(page, 'Ready').click();
    const tools = toolbar(page);
    assert(await btn(tools, work).isDisabled());
    assert.match(await btn(tools, work).getAttribute('title'), /unemployed/i);
    assert.equal(await marker(page).count(), 0);
    assert.equal(await btn(tools, 'Fast Food').getAttribute('title'), diner);
    const original = await stats(page);
    await btn(tools, /^Go home$/i).click();
    const alreadyHome = venue(page, home);
    await alreadyHome.waitFor();
    assert.equal(await review(page).count(), 0);
    assert.deepEqual(await stats(page), original);
    await close(alreadyHome);

    await page.getByRole('combobox', { name: 'Map view' }).selectOption({ label: 'Industrial' });
    await btn(town(page), factory).click();
    await see(review(page), /Travel time 11h\/60h/);
    await btn(review(page), 'Confirm trip').click();
    await btn(page, 'Interrupt trip').waitFor();
    await page.clock.fastForward(3_600);
    await btn(tools, 'Fast Food').click();
    await see(page.locator('.transit'), 'Traveling to ' + tom);
    assert.equal(await page.getByRole('dialog', { name: 'Review redirect', exact: true }).count(), 0);
    await venue(page, tom).waitFor();
    assert.equal(await venue(page, factory).count(), 0);
    const arrived = await stats(page);
    assert.equal(arrived.cash, original.cash);
    assert(arrived.minutes < original.minutes);
  } finally {
    await browser.close();
  }
});

async function session(page) {
  const response = await page.request.get('/api/session');
  assert(response.ok());
  return (await response.json()).snapshot;
}

test('LAN work markers follow each controller’s actual job and never reach the public host', {
  timeout: 75_000,
  skip: !lanOrigin && 'Set FASTLANE_LAN_URL to the deployed LAN origin',
}, async () => {
  const browser = await openBrowser();
  let host;
  try {
    const baseURL = new URL(lanOrigin).origin;
    const options = { ...opts, baseURL };
    host = await browser.newPage(options);
    const [owner, peer] = await Promise.all([browser.newPage(options), browser.newPage(options)]);
    const frames = [];
    for (const page of [host, owner, peer]) page.setDefaultTimeout(10_000);
    host.on('websocket', socket => {
      if (new URL(socket.url()).pathname === '/live') socket.on('framereceived', ({ payload }) => frames.push(payload.toString()));
    });
    await host.goto(baseURL);
    await host.getByRole('link', { name: 'Play at the same time', exact: true }).click();
    await host.getByLabel('Player capacity').selectOption('2');
    await host.locator('[name=openingProfile]').selectOption('guided');
    const created = host.waitForResponse(response => new URL(response.url()).pathname === '/api/rooms');
    await btn(host, 'Create room').click();
    const { snapshot: { code } } = await (await created).json();
    const opening = host.context().waitForEvent('page');
    await btn(host,'Enable TV display').click();
    const permitted = await opening;
    await permitted.getByRole('heading',{name:`Room ${code}`,exact:true}).waitFor();
    const tv = await browser.newPage(options);
    await tv.context().addCookies((await host.context().cookies()).filter(cookie=>cookie.name==='flf_display'));
    await tv.goto('/display');
    await tv.getByRole('heading',{name:`Room ${code}`,exact:true}).waitFor();
    await permitted.close();
    for (const [page, name] of [[owner, first], [peer, second]]) {
      await page.goto('/network');
      await page.getByLabel('Room code', { exact: true }).fill(code);
      await btn(page, 'Find room').click();
      await page.getByLabel('Player name', { exact: true }).fill(name);
      await btn(page, 'Join room').click();
      await see(page, 'Waiting for host to start');
    }
    await btn(host, 'Start game').click();
    await Promise.all([owner, peer].map(page => btn(page, 'End Week').waitFor()));
    await Promise.all([owner,peer].map(boardActions));
    await Promise.all([host,tv].map(assertActionsPrivate));
    await workplace(owner, 'poutine');
    await workplace(peer, 'poutine');
    await assertActionsPrivate(tv);
    await owner.getByRole('combobox', { name: 'Map view' }).selectOption({ label: 'South End' });
    const office = await route(owner, 'Employment Office', 'Employment Office', { minutes: 450 });
    await btn(office, 'Box Folder at Box Factory').click();
    await btn(office, 'Apply for Box Folder at Box Factory').click();
    await see(office, /Hired as Box Folder/);
    await close(office);
    await owner.getByRole('combobox', { name: 'Map view' }).selectOption({ label: 'City Map' });
    await workplace(owner, 'box-factory');
    await workplace(peer, 'poutine');
    assert.equal(await marker(host).count(), 0);
    const factoryTrip = { mode: 'Rideshare', price: 1650, minutes: 150 };
    const atWork = await route(owner, work, factory, factoryTrip);
    assert.equal((await session(owner)).player.location, 'box-factory');
    assert.deepEqual(await stats(peer), { cash: 200_000, minutes: 3600 });
    await close(atWork);
    await btn(owner, 'End Week').click();
    await see(owner, /Waiting for other players/i);
    assert.equal(await marker(owner).count(), 0);
    assert.equal(await toolbar(host).count(), 0);
    assert.equal(await toolbar(owner).count(), 0);
    for (const label of shortcuts) {
      assert.equal(await btn(board(owner), label).count(), 0);
      assert.equal(await btn(board(host), label).count(), 0);
    }
    await workplace(peer, 'poutine');
    const privateKeys = /"(?:workplace|workplaceMarker|job|career|nav|cash|minutes)"\s*:/;
    assert.doesNotMatch(JSON.stringify(await session(host)), privateKeys);
    assert(frames.length > 8);
    for (const frame of frames) assert.doesNotMatch(frame, privateKeys);
  } finally {
    try {
      if (host) {
        for (const name of [first, second]) {
          const kick = btn(host, 'Kick player ' + name);
          if (await kick.isVisible()) {
            await kick.click();
            await btn(host, 'Confirm kick').click();
            await kick.waitFor({ state: 'hidden' });
          }
        }
      }
    } finally {
      await browser.close();
    }
  }
});

test('In alternating browsers only the active seat receives and can operate the on-map controls', {
  timeout:65_000,skip:!lanOrigin,
},async () => {
  const browser = await openBrowser({confirmTravelDestination:false});
  try {
    const options = {...opts,baseURL:new URL(lanOrigin).origin};
    const [owner,peer] = await Promise.all([browser.newPage(options),browser.newPage(options)]);
    await owner.goto('/network?menu=1&play=turns');
    await owner.getByLabel('Player name',{exact:true}).fill(first);
    const created = owner.waitForResponse(response=>new URL(response.url()).pathname==='/api/rooms');
    await btn(owner,'Create room').click();
    const {snapshot:{code}} = await (await created).json();
    await peer.goto('/network');
    await peer.getByLabel('Room code',{exact:true}).fill(code);
    await btn(peer,'Find room').click();
    await peer.getByLabel('Player name',{exact:true}).fill(second);
    await btn(peer,'Join room').click();
    await see(peer,'Waiting for host to start');
    await btn(owner,'Start game').click();
    await btn(owner,'End Week').waitFor();
    await assertActionsPrivate(peer);
    await boardActions(owner);
    const phone = btn(toolbar(owner),'Phone');
    await phone.click();
    const phoneDialog = owner.getByRole('dialog',{name:'Phone',exact:true});
    await phoneDialog.waitFor();
    await btn(phoneDialog,'Close Phone').click();
    assert(await phone.evaluate(node=>node===document.activeElement));
    await btn(town(owner),'End Week').click();
    await owner.getByRole('heading',{name:`Waiting for ${second}`,exact:true}).waitFor();
    await btn(peer,'End Week').waitFor();
    await assertActionsPrivate(owner);
    await boardActions(peer);
    await btn(toolbar(peer),/^Go home$/i).click();
    await venue(peer,home).waitFor();
  } finally {
    await browser.close();
  }
});
