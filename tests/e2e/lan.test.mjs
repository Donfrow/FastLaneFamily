import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';
import { openBrowser, screenshot } from './browser.mjs';
import { milestone } from '../fixtures/local-playable.mjs';

const base = process.env.FASTLANE_LAN_URL;
const privateKeys = /"(?:cash|minutes|health|happiness|receipts|ledger|recap|quoteVersion|secret|recoverySecret|token)"\s*:/i;
const press = (page, name) => page.getByRole('button', { name, exact: typeof name === 'string' }).click();

async function eventually(read, check, message, timeout = 20_000) {
  const end = Date.now() + timeout;
  let value;
  while (Date.now() < end) {
    value = await read();
    if (check(value)) return value;
    await delay(100);
  }
  assert.fail(`${message}. Last observed ${JSON.stringify(value)}`);
}

async function display(page, name, timeout = 15_000) {
  await page.getByText(name, { exact: typeof name === 'string' }).first().waitFor({ state: 'visible', timeout });
}

function trace(page) {
  const frames = [];
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('websocket', socket => {
    if (!new URL(socket.url()).pathname.startsWith('/live')) return;
    socket.on('framereceived', ({ payload }) => frames.push(payload.toString()));
  });
  return { frames, errors };
}

async function session(page) {
  const response = await page.request.get('/api/session');
  if (!response.ok()) return null;
  return (await response.json()).snapshot;
}

async function checkHostMap(page) {
  assert(await page.locator('main#board .map-viewport').isVisible(), 'Host always shows the VGA map');
  assert.equal(await page.getByRole('button', { name: 'End Week' }).count(), 0);
  assert.equal(await page.getByRole('button', { name: 'Work shift' }).count(), 0);
  assert.doesNotMatch(await page.locator('main#board').innerText(), /\$\d|Cash|Hours|Confirm purchase/i);
  const hostSession = await session(page);
  assert(hostSession, 'Host session should remain scoped and authorized');
  assert.equal(hostSession.role, 'host');
  assert.doesNotMatch(JSON.stringify(hostSession), privateKeys);
}

async function verifyPawnCluster(page,count) {
  await eventually(()=>page.locator('[data-public-pawns] .pawn').evaluateAll((pawns,count)=>{
    const map=pawns[0]?.closest('.map-frame').getBoundingClientRect();
    const boxes=pawns.map(pawn=>{
      const {x,y,width,height}=pawn.getBoundingClientRect();
      return {x,y,width,height};
    });
    return Boolean(map && boxes.length === count && boxes.every(({x,y,width,height})=>
      width > 0 && height > 0 && x >= map.left && x+width <= map.right && y >= map.top && y+height <= map.bottom) &&
      boxes.every((a,index)=>boxes.slice(index+1).every(b=>a.x+a.width <= b.x || b.x+b.width <= a.x ||
        a.y+a.height <= b.y || b.y+b.height <= a.y)));
  },count),Boolean,'Every public pawn has a separate visible position inside the map');
  assert.deepEqual(await page.locator('.public-pawn-number').allTextContents(),Array.from({length:count},(_,index)=>String(index+1)));
}

async function join(page, entry, code, name) {
  await page.goto(entry);
  await page.getByLabel('Room code', { exact: true }).fill(code);
  await press(page, 'Find room');
  await page.getByLabel('Player name', { exact: true }).fill(name);
  await press(page, 'Join room');
  await display(page, /Waiting for host to start/i);
}

async function createRoom(host, entry, capacity) {
  await host.goto(entry);
  await press(host, 'Play at the same time');
  await host.getByLabel('Player capacity').selectOption(String(capacity));
  await host.getByLabel('Opening profile').selectOption('guided');
  const created = host.waitForResponse(response => new URL(response.url()).pathname === '/api/rooms' && response.request().method() === 'POST');
  await press(host, 'Create room');
  return (await created).json();
}

async function reviewPoutine(player, expectedPrice) {
  const mapSwitch = player.getByRole('combobox', { name: /Map view/i });
  if (await mapSwitch.isVisible()) await mapSwitch.selectOption({ label: 'Main Street' });
  await press(player, 'Poutine Palace');
  await player.getByRole('radio', { name: /Rideshare/i }).click();
  await display(player, new RegExp(`Fare\\s*\\$${expectedPrice}\\.00`));
}

async function advancePlayer(page, fare, startingCash, afterDepart) {
  await reviewPoutine(page, fare);
  await press(page, 'Confirm trip');
  if (afterDepart) await afterDepart();
  const store = page.getByRole('region', { name: 'Poutine Palace venue' });
  await store.waitFor();
  const dismiss = store.getByRole('button', { name: 'Dismiss greeting' });
  if (await dismiss.isVisible()) await dismiss.click();
  await press(page, /^Garden Salad Poutine/);
  await press(page, /^Buy Garden Salad Poutine/);
  await display(page, /Bought Garden Salad Poutine for \$19\.00/);
  await press(page, 'Work shift');
  await display(page, /\$90\.00/);
  const cash = startingCash - fare * 100 - 1900 + 9000;
  const exactCash = (cash / 100).toFixed(2).replace('.', '\\.');
  await display(page, new RegExp(`Cash\\s*\\$${exactCash}`));
  return cash;
}

async function finish(page) {
  await press(page, 'End Week');
}

async function kick(host, seat, playerName) {
  await press(host.locator(`li[data-seat="${seat}"]`), `Kick player ${playerName}`);
  await checkHostMap(host);
  assert.match(await host.getByRole('dialog', { name: 'Kick player' }).innerText(), new RegExp(`Seat ${seat}\\b`));
  await press(host, 'Confirm kick');
}

test('short host setup can scroll, create, and start with remote-style clicks', {
  timeout: 25_000, skip: !base && 'Set FASTLANE_LAN_URL to a running FastLaneFamily server',
}, async () => {
  const browser = await openBrowser();
  try {
    const options = { baseURL: new URL(base).origin, ignoreHTTPSErrors: true, reducedMotion: 'reduce' };
    const host = await browser.newPage({...options, viewport: { width: 960, height: 540 }});
    const player = await browser.newPage(options);
    host.setDefaultTimeout(5_000);
    player.setDefaultTimeout(6_000);
    const button = (name) => host.getByRole('button', { name, exact: true });
    const position = control => control.evaluate(element => {
        const bounds = element.getBoundingClientRect();
        const x = bounds.x + bounds.width / 2;
        const y = bounds.y + bounds.height / 2;
        const hit = document.elementFromPoint(x, y);
        return { x, y, visible: element.contains(hit), hit: hit?.className };
    });
    const center = async control => {
      const point = await position(control);
      assert(point.visible, `Control must be reachable without browser auto-scrolling at ${JSON.stringify(point)}`);
      return point;
    };
    const click = async control => {
      const { x, y } = await center(control);
      await host.mouse.click(x, y);
    };
    await host.goto('/network?menu=1&play=together');
    const create = button('Create room');
    await create.waitFor();
    await center(create);
    await host.setViewportSize({ width: 640, height: 270 });
    const settings = host.getByRole('region', { name: 'Room settings' });
    const top = () => settings.evaluate(region => region.scrollTop);
    const start = await center(create);
    assert.equal(await top(), 0);
    await host.getByLabel('Player capacity').selectOption('2');
    await click(button('Scroll down'));
    assert(await top() > 0);
    assert.deepEqual(await center(create), start, 'Create room stays in place');
    await button('Scroll up').press('Enter');
    assert.equal(await top(), 0);
    const food = host.getByRole('checkbox', { name: 'Advanced food mode' });
    assert.equal((await position(food)).visible, false, 'Optional settings start below the fold');
    for (let step = 0; step < 12 && !(await position(food)).visible; step++) await click(button('Scroll down'));
    await click(food);
    assert(await food.isChecked());
    const bottom = await settings.evaluate(region => region.scrollHeight - region.clientHeight);
    for (let step = 0; step < 12 && await top() < bottom - 1; step++) await click(button('Scroll down'));
    assert(await top() >= bottom - 1, 'Scroll down reaches the end of the settings');
    await center(button(/intro music/i));
    const created = host.waitForResponse(response => new URL(response.url()).pathname === '/api/rooms');
    await click(create);
    const { snapshot: { code, capacity } } = await (await created).json();
    assert.equal(capacity, 2);
    await join(player, '/network', code, 'Remote Setup Controller');
    const startGame = button('Start game');
    await eventually(() => startGame.isEnabled(), Boolean, 'The host can start after a player joins');
    await click(startGame);
    await player.getByRole('button', { name: 'End Week', exact: true }).waitFor();
    assert.equal((await session(player)).game.advancedFood, true);
  } finally {
    await browser.close();
  }
});

test('simultaneous rooms reserve portraits and start fresh with the player bar above the phone map', {
  timeout: 30_000, skip: !base && 'Set FASTLANE_LAN_URL to a running FastLaneFamily server',
}, async () => {
  const browser = await openBrowser();
  try {
    const baseURL = new URL(base).origin;
    const options = { baseURL, ignoreHTTPSErrors: true, reducedMotion: 'reduce' };
    const host = await browser.newPage({...options,viewport:{width:1280,height:720}});
    const first = await browser.newPage({...options,viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const second = await browser.newPage(options);
    const post = (page,path,data) => page.request.post(path,{data,headers:{Origin:baseURL}});
    const old = await post(host,'/api/rooms',{capacity:1,openingProfile:'guided',transportProfile:'wheels'});
    const oldCode = (await old.json()).snapshot.code;
    assert((await post(first,'/api/join',{code:oldCode,name:'Bubbab',portrait:'brad'})).ok());
    assert((await post(host,'/api/host/start',{code:oldCode})).ok());
    const oldStats = await eventually(async ()=>(await session(first))?.player,Boolean,'The guided room starts');
    assert.equal(oldStats.career.job,'poutine:crew');
    assert(oldStats.transport.scooter);

    await host.goto('/network?menu=1&play=together');
    assert.equal(await host.getByLabel('Opening profile').inputValue(),'fresh');
    assert.equal(await host.getByLabel('Starting transport').inputValue(),'starter');
    const created = host.waitForResponse(response => new URL(response.url()).pathname === '/api/rooms');
    await press(host,'Create room');
    const {code} = (await (await created).json()).snapshot;
    assert.notEqual(code,oldCode);
    for (const [page,name,entry] of [[first,'Bubbab','/network?menu=1'],[second,'Second','/network']]) {
      await page.goto(entry);
      await page.getByLabel('Room code',{exact:true}).fill(code);
      await press(page,'Find room');
      await page.getByLabel('Player name',{exact:true}).fill(name);
      await page.getByLabel('Player portrait').selectOption('brad');
    }
    await press(first,'Join room');
    await display(first,/Waiting for host to start/i);
    await eventually(()=>second.locator('option[value="brad"]').isDisabled(),Boolean,'The open portrait picker refreshes');
    await display(second,'That portrait has become unavailable. Choose another portrait.');
    const conflict = second.waitForResponse(response => new URL(response.url()).pathname === '/api/join');
    await press(second,'Join room');
    assert.equal((await conflict).status(),409);
    await display(second,'That portrait has become unavailable. Choose another portrait.');
    assert(await second.locator('option[value="brad"]').isDisabled());
    await second.getByLabel('Player portrait').selectOption('');
    await press(second,'Join room');
    await display(second,/Waiting for host to start/i);

    await press(host,'Minimize host info');
    assert.equal(await host.getByRole('region',{name:'Room roster'}).isVisible(),false);
    assert(await host.locator('.map-frame').isVisible());
    await press(host,'Show host info');
    await press(host,'Enable TV display');
    const tvOpening = host.context().waitForEvent('page');
    await host.getByRole('link',{name:'Open TV display',exact:true}).click();
    const tv = await tvOpening;
    await press(tv,'Hide players');
    await press(host,'Start game');
    await first.getByRole('button',{name:'End Week',exact:true}).waitFor();
    const fresh = await session(first);
    assert.equal(fresh.game.week,1);
    assert.equal(fresh.player.career.job,'unemployed');
    assert(!fresh.player.transport.scooter);
    assert.deepEqual(fresh.seats.map(seat=>seat.portrait),['brad','brent']);
    const [hud,bar,map] = await Promise.all(['.hud','.map-clocks','.map-frame'].map(selector=>first.locator(selector).boundingBox()));
    assert(hud && bar && map && hud.y + hud.height <= bar.y && bar.y + bar.height <= map.y);
    const header = first.locator('header.hud');
    const town = first.getByRole('region',{name:'Town board'});
    for (const label of ['Music','Sound effects']) {
      assert.equal(await town.getByRole('button',{name:label,exact:true}).count(),0);
      const toggle = header.getByRole('button',{name:label,exact:true});
      await toggle.click();
      assert.equal(await toggle.getAttribute('aria-pressed'),'false');
    }
    await press(first,'Phone');
    await press(first.getByRole('dialog',{name:'Phone',exact:true}),'Travel');
    const scooter = first.getByRole('dialog',{name:'Travel',exact:true}).getByRole('option',{name:/E-scooter/});
    assert(await scooter.isDisabled());
    assert.match(await scooter.textContent(),/Buy an e-scooter/i);
    await tv.locator('[data-pawn="1"]').waitFor();
    assert.equal(await tv.getByRole('region',{name:'Players',exact:true}).isVisible(),false);
    await press(tv,'Show players');
    const [tvMap,info] = await Promise.all(['.map-frame','.host-info'].map(selector=>tv.locator(selector).boundingBox()));
    assert(tvMap && info && tvMap.y + tvMap.height <= info.y);
    for (const viewport of [{width:1920,height:1080},{width:1280,height:720},{width:640,height:360}]) {
      await tv.setViewportSize(viewport);
      const height = async () => (await tv.waitForFunction(()=>document.querySelector('.host-info')?.getBoundingClientRect().height)).jsonValue();
      const compactHeight = await height();
      assert(compactHeight <= 48,`TV footer is compact at ${viewport.width}px`);
      await press(tv,'TV controls');
      assert(await tv.getByRole('region',{name:'TV settings'}).isVisible());
      assert.equal(await height(),compactHeight,'Opening the settings does not resize the footer');
      await press(tv,'TV controls');
    }
  } finally {
    await browser.close();
  }
});

test('V2 LAN browser entry supports a dedicated map and three controllers for two weeks', {
  timeout: 120_000,
  skip: !base && 'Set FASTLANE_LAN_URL to the FastLaneFamily deployment URL',
}, async () => {
  const browser = await openBrowser();
  try {
    const entry = new URL('/network', base).href;
    const baseURL = new URL(base).origin;
    const host = await browser.newPage({ baseURL, ignoreHTTPSErrors: true, viewport: { width: 1440, height: 900 } });
    const hostTrace = trace(host);
    const controllers = await Promise.all([0, 1, 2].map(() => browser.newPage({
      baseURL, ignoreHTTPSErrors: true, viewport: { width: 1170, height: 768 },
    })));
    const controllerTraces = controllers.map(trace);
    const names = ['QA Birch', 'QA Birch', 'QA Cypress'];

    const creation = await createRoom(host, entry, 3);
    const code = creation.snapshot.code;
    assert.match(code ?? '', /^[A-Z0-9]+$/);
    assert(creation.recoverySecret, 'Authorized create-room response includes the private recovery secret');
    assert(!(await host.locator('body').textContent()).includes(creation.recoverySecret));
    assert(!host.url().includes(creation.recoverySecret));
    await checkHostMap(host);
    await press(host,'Enable TV display');
    const tvPopup = host.context().waitForEvent('page');
    await host.getByRole('link',{name:'Open TV display',exact:true}).click();
    const television = await tvPopup;
    await television.setViewportSize({width:1280,height:720});
    await television.getByRole('heading',{name:`Room ${code}`,exact:true}).waitFor();
    assert.deepEqual(await television.getByRole('button').allTextContents(),['Hide players','TV controls']);

    for (let index = 0; index < controllers.length; index++) await join(controllers[index], entry, code, names[index]);
    await press(host, 'Start game');
    await Promise.all(controllers.map(page => page.getByRole('button', { name: 'End Week' }).waitFor()));
    await checkHostMap(host);
    let balances = controllers.map(() => 200_000);
    for (const week of [1, 2]) {
      if (week === 2) {
        await display(host, /Main Street protest/i);
        const news = television.getByRole('complementary',{name:'Public news'});
        await news.getByRole('heading',{name:/Main Street protest/i}).waitFor();
        for (const [width,height] of [[1280,720],[1920,1080]]) {
          await television.setViewportSize({width,height});
          const [map,info] = await Promise.all([television.locator('.map-frame').boundingBox(),television.locator('.host-info').boundingBox()]);
          assert(map && info && map.y + map.height <= info.y);
          assert(info.width >= width - 20 && info.y + info.height <= height);
          const rows = await television.locator('.room-roster li[data-seat]').evaluateAll(cards=>cards.map(card=>card.getBoundingClientRect().top));
          assert.equal(new Set(rows).size,1);
          assert.equal(await television.locator('[data-pawn]').count(),3);
        }
        await press(television,'Hide players');
        assert.equal(await news.isVisible(),false);
        assert.equal(await television.locator('[data-pawn]').count(),3);
        await press(television,'Show players');
        assert(await news.isVisible());
        await screenshot(host, 'lan-host-headline.png');
        await host.reload();
        await display(host, /Main Street protest/i);
        await checkHostMap(host);
      }
      await Promise.all(controllers.map(page => page.getByRole('button', { name: 'End Week' }).waitFor()));
      const completed = [];
      for (let index = 0; index < controllers.length; index++) {
        const trackMotion = week === 1 && index === 0;
        const firstPawn = host.locator('[data-pawn="1"]');
        const before = trackMotion ? await firstPawn.getAttribute('style') : null;
        const tvPawn = television.locator('[data-pawn="1"]');
        const tvBefore = trackMotion ? await tvPawn.getAttribute('style') : null;
        completed.push(await advancePlayer(controllers[index], week === 1 ? 11 : 17, balances[index],
          trackMotion ? async () => {
            await eventually(() => firstPawn.getAttribute('style'), style => style !== before, 'Host pawn should move');
            await eventually(() => tvPawn.getAttribute('style'), style => style !== tvBefore, 'Clean TV pawn should move');
            await eventually(() => hostTrace.frames.some(frame => /"trip"\s*:\s*\{/.test(frame)), Boolean,
              'Public WebSocket received a live trip');
            await checkHostMap(host);
            await screenshot(host, 'lan-host-map.png');
          } : null));
        if (week === 1 && index === 0) {
          await display(controllers[1], /Cash\s*\$2000\.00/);
          assert.doesNotMatch(await controllers[1].locator('body').innerText(), /Bought Garden Salad Poutine|\$2060\.00/);
          const ownSnapshot = await session(controllers[1]);
          assert.equal(ownSnapshot.seat, 2);
          assert.equal(ownSnapshot.player.id, 2);
          assert.equal(ownSnapshot.player.cash, 200_000);
          assert.doesNotMatch(JSON.stringify(ownSnapshot.game), privateKeys);
        }
        await finish(controllers[index]);
        if (index < controllers.length - 1) await display(controllers[index], /Waiting for other players/i);
      }
      const weekendSpending = week === 1 ? milestone.weekTwoWeekendSpending : milestone.weekThreeWeekendSpending;
      balances = completed.map((balance, index) => balance - weekendSpending[index]);
      await Promise.all(controllers.map(page => display(page, new RegExp(`Week ${week + 1}\\b`))));
    }
    await Promise.all(controllers.map(page => page.getByRole('button', { name: 'End Week' }).waitFor()));
    const weekThree = await Promise.all(controllers.map(async page => (await session(page)).player.cash));
    assert.deepEqual(weekThree, balances);
    assert.deepEqual(weekThree, [202_753, 199_511, 202_053]);
    for (const payload of hostTrace.frames) assert.doesNotMatch(payload, privateKeys);
    const publicDisplay = await television.request.get('/api/display');
    assert.equal(publicDisplay.status(),200);
    assert.doesNotMatch(await publicDisplay.text(),privateKeys);
    assert(hostTrace.frames.length > 4, 'Expected independent public WebSocket updates');
    for (const [index, { frames }] of controllerTraces.entries()) {
      const snapshots = frames.map(frame => JSON.parse(frame)).filter(frame => frame.type === 'snapshot' && frame.player);
      assert(snapshots.length, `Controller ${index + 1} should receive its private updates`);
      for (const packet of snapshots) {
        assert.equal(packet.seat, index + 1);
        assert.equal(packet.player.id, index + 1);
        assert.doesNotMatch(JSON.stringify(packet.game), privateKeys);
      }
    }
    for (const { errors } of [hostTrace, ...controllerTraces]) assert.deepEqual(errors, []);

    const actionResponse = await host.request.post('/api/action', {
      headers: { Origin: baseURL },
      data: { command: { type: 'endWeek', id: 'host-denied', week: 3, seat: 1 } },
    });
    assert.equal(actionResponse.status(), 403, 'Host credential cannot settle a player');
    assert.match((await actionResponse.json()).error, /belongs to the player/);
    const wrongRole = await controllers[2].request.post('/api/host/kick', {
      headers: { Origin: baseURL }, data: { seat: 1, week: 3 },
    });
    assert.equal(wrongRole.status(), 403, 'Player credential cannot moderate a room');
    assert.match((await wrongRole.json()).error, /belongs to the host/);
    await host.reload();
    await checkHostMap(host);

    const reconnect = await browser.newPage({ baseURL, ignoreHTTPSErrors: true });
    const find = async () => {
      await reconnect.goto(entry);
      await reconnect.getByLabel('Room code', { exact: true }).fill(code);
      await press(reconnect, 'Find room');
    };
    await find();
    await display(reconnect, 'No dropped seats are available.');

    await controllers[0].context().close();
    await controllers[1].context().close();
    await eventually(() => session(host), payload => [1, 2].every(id => payload?.seats.some(seat => seat.id === id && seat.presence === 'dropped')),
      'Both interrupted seats should become explicitly selectable', 35_000);
    await find();
    await display(reconnect, /Select a dropped seat/i);
    const seatA = reconnect.getByRole('button', { name: /Seat 1.*QA Birch/ });
    const seatB = reconnect.getByRole('button', { name: /Seat 2.*QA Birch/ });
    await seatA.waitFor();
    await seatB.waitFor({ timeout: 30_000 });
    assert.equal(await reconnect.getByRole('button', { name: 'Rejoin Seat 2' }).count(), 0);
    await seatB.click();
    await press(reconnect, 'Rejoin Seat 2');
    await display(reconnect, /Waiting for host approval/i);
    await host.getByRole('button', { name: 'Approve Seat 2' }).waitFor();
    await press(reconnect, 'Cancel recovery');
    await host.getByRole('button', { name: 'Approve Seat 2' }).waitFor({ state: 'hidden' });
    await find();
    await seatB.click();
    await press(reconnect, 'Rejoin Seat 2');
    await display(reconnect, /Waiting for host approval/i);
    await checkHostMap(host);
    await press(host, 'Approve Seat 2');
    await display(reconnect, /Cash\s*\$1995\.11/);
    assert.equal((await session(reconnect)).seat, 2);
    assert.equal((await session(host)).seats.find(seat => seat.id === 1).presence, 'dropped');
    await finish(controllers[2]);
    await finish(reconnect);
    await display(reconnect, /Waiting for other players/i);
    await kick(host, 1, names[0]);
    await display(reconnect, /Week 4\b/);
    await kick(host, 2, names[1]);
    await display(reconnect, /You were removed by the host/i);
    assert.doesNotMatch(await reconnect.locator('body').textContent(), /\$\d|Meals this week/);
    await checkHostMap(host);
    await screenshot(host, 'lan-host-moderation.png');
    await kick(host, 3, names[2]);
    await display(host, /Room closed/i);
    await checkHostMap(host);
  } finally {
    await browser.close();
  }
});

test('V2 LAN accepts six controllers and serializes two Office applications for one Dollarish vacancy', {
  timeout: 90_000,
  skip: !base && 'Set FASTLANE_LAN_URL to the FastLaneFamily deployment URL',
}, async () => {
  const browser = await openBrowser();
  let host;
  let code;
  try {
    const entry = new URL('/network', base).href;
    const options = { baseURL: new URL(base).origin, ignoreHTTPSErrors: true, viewport: { width: 1280, height: 800 } };
    host = await browser.newPage(options);
    const created = await createRoom(host, entry, 6);
    code = created.snapshot.code;
    const controllers = await Promise.all(Array.from({ length: 6 }, () => browser.newPage(options)));
    const names = controllers.map((_, index) => `Capacity QA ${index + 1}`);
    await Promise.all(controllers.map((page, index) => join(page, entry, code, names[index])));
    await display(host, /6\/6 players/);
    await checkHostMap(host);
    await press(host,'Enable TV display');
    const tvPopup = host.context().waitForEvent('page');
    await host.getByRole('link',{name:'Open TV display',exact:true}).click();
    const television = await tvPopup;
    await television.setViewportSize({width:1280,height:720});
    await television.emulateMedia({reducedMotion:'reduce'});
    await television.getByRole('heading',{name:`Room ${code}`,exact:true}).waitFor();

    const excess = await browser.newPage(options);
    await excess.goto(entry);
    await excess.getByLabel('Room code', { exact: true }).fill(code);
    await press(excess, 'Find room');
    await display(excess, 'This lobby is full.');
    assert.equal(await excess.getByRole('button', { name: 'Join room' }).count(), 0);
    await excess.context().close();

    await press(host, 'Start game');
    await Promise.all(controllers.map(page => page.getByRole('button', { name: 'End Week' }).waitFor()));
    await checkHostMap(host);
    const hostSession = await session(host);
    assert.equal(hostSession.seats.length, 6);
    assert(!('player' in hostSession) && !('seat' in hostSession), 'Host remains outside the six-seat roster');

    const controllerByName = new Map(names.map((name,index)=>[name,controllers[index]]));
    const bySeat = hostSession.seats.toSorted((one,two)=>one.id-two.id);
    const ordered = bySeat.map(({name})=>controllerByName.get(name));
    assert(ordered.every(Boolean));
    const clusterOnTV = television.waitForResponse(async response=>{
      if (!response.ok() || new URL(response.url()).pathname !== '/api/display') return false;
      const {snapshot} = await response.json();
      return snapshot.game?.seats.length === 6 && snapshot.game.seats.every(seat=>seat.location === 'dollar');
    });
    const competing = ordered.slice(0, 2);
    await Promise.all(controllers.map(async page => {
      await page.getByRole('combobox', { name: 'Map view' }).selectOption({ label: 'West End' });
      await press(page, 'Dollarish');
      await press(page, 'Confirm trip');
      const dollar = page.getByRole('region',{name:'Dollarish venue',exact:true});
      await dollar.waitFor();
      assert.equal(await dollar.getByRole('button',{name:/Apply|^Work/}).count(),0);
    }));
    await eventually(async()=>((await session(host)).game.seats.map(seat=>seat.location)),
      locations=>locations.every(location=>location === 'dollar'),'All six seats arrived at Dollarish');
    await clusterOnTV;
    await Promise.all([verifyPawnCluster(host,6),verifyPawnCluster(television,6)]);
    for (const {id,name} of bySeat) {
      const hostSeat = host.locator(`li[data-seat="${id}"]`);
      const televisionSeat = television.getByRole('listitem').filter({hasText:name});
      assert(await hostSeat.isVisible());
      assert.match(await hostSeat.innerText(),new RegExp(`Seat ${id} · ${name}`));
      assert.match(await televisionSeat.innerText(),new RegExp(`Seat ${id}\\b`));
    }
    assert(await television.getByRole('button',{name:'Hide players',exact:true}).isVisible());
    await Promise.all(competing.map(async page => {
      await press(page,'Close venue');
      await page.getByRole('region',{name:'Dollarish venue',exact:true}).waitFor({state:'hidden'});
      await page.getByRole('combobox',{name:'Map view'}).selectOption({label:'South End'});
      await press(page,'Employment Office');
      await press(page,'Confirm trip');
      const office = page.getByRole('region',{name:'Employment Office venue',exact:true});
      await office.getByRole('button',{name:'Apply for Stockroom Clerk at Dollarish',exact:true}).waitFor();
    }));
    const before = await Promise.all(competing.map(page => session(page)));
    const received = [];
    const paired = Promise.withResolvers();
    for (const page of competing) {
      await page.route('**/api/action', async route => {
        const { command } = route.request().postDataJSON();
        if (command.type !== 'applyJob') return route.continue();
        received.push(command);
        if (received.length === 2) paired.resolve();
        await paired.promise;
        await route.continue();
      });
    }
    const replies = competing.map(page => page.waitForResponse(response => {
      const request = response.request();
      return new URL(response.url()).pathname === '/api/action' && request.postDataJSON()?.command?.type === 'applyJob';
    }));
    await Promise.all(competing.map(page => press(page,'Apply for Stockroom Clerk at Dollarish')));
    const response = await Promise.all(replies);
    const results = await Promise.all(response.map(reply => reply.json()));
    assert.equal(received.length, 2);
    assert(received.every(command => command.job === 'dollar:stock'));
    assert.equal(received[0].vacancyVersion, received[1].vacancyVersion);
    assert(results.every(result => result.receipt.ok), 'Both valid applications are recorded');
    assert.equal(results.filter(result => result.receipt.hired).length, 1, 'Exactly one player claims the vacancy');
    assert.equal(results.filter(result => result.receipt.hired === false).length, 1);
    const after = await Promise.all(competing.map(page => session(page)));
    assert.equal(after.filter(result => result.player.job === 'dollar:stock').length, 1);
    for (const [index, result] of after.entries()) {
      assert.equal(result.player.cash, before[index].player.cash);
      assert.equal(result.player.minutes, before[index].player.minutes - 120);
      const repeated = await competing[index].request.post('/api/action', {
        headers: { Origin: options.baseURL }, data: response[index].request().postDataJSON(),
      });
      assert.deepEqual((await repeated.json()).receipt, results[index].receipt);
      assert.equal((await session(competing[index])).player.minutes, result.player.minutes);
    }

    await Promise.all(competing.map(async (page,index) => {
      await press(page,'Close venue');
      await page.getByRole('region',{name:'Employment Office venue',exact:true}).waitFor({state:'hidden'});
      await page.getByRole('combobox',{name:'Map view'}).selectOption({label:'West End'});
      await page.locator('.destination[data-go="dollar"]').click();
      await press(page,'Confirm trip');
      const dollar = page.getByRole('region',{name:'Dollarish venue',exact:true});
      await dollar.waitFor();
      assert.equal(await dollar.getByRole('button',{name:/Apply/}).count(),0);
      assert.equal(await dollar.getByRole('button',{name:'Work shift',exact:true}).count(),Number(results[index].receipt.hired));
    }));

    const travelers = [[ordered[4],'Retail Park','Wallymart','wally'],[ordered[5],'Campus & Civic','Bovine University','uni']];
    await Promise.all(travelers.map(async ([page,district,venue])=>{
      const close = page.getByRole('button',{name:'Close venue',exact:true});
      if (await close.isVisible()) {
        await close.click();
        await close.waitFor({state:'hidden'});
      }
      await page.getByRole('combobox',{name:'Map view'}).selectOption({label:district});
      await press(page,venue);
      await page.getByRole('radio',{name:'Walk',exact:true}).check();
    }));
    await Promise.all(travelers.map(([page])=>press(page,'Confirm trip')));
    await Promise.all([host,television].map(async page=>{
      await page.locator('path[data-public-route="5"]').waitFor();
      await page.locator('path[data-public-route="6"]').waitFor();
      assert.equal(await page.locator('path[data-public-route]').count(),2);
      assert(await page.getByRole('region',{name:'Town board'}).isVisible());
    }));
    await Promise.all(travelers.map(async ([page,,venue,destination])=>{
      await page.getByRole('region',{name:venue+' venue',exact:true}).waitFor();
      assert.equal((await session(page)).player.location,destination);
    }));
    await eventually(async()=>((await session(host)).game.seats.map(seat=>seat.location)),
      locations=>JSON.stringify(locations) === JSON.stringify(['dollar','dollar','dollar','dollar','wally','uni']),
      'Only the two independently controlled seats left the cluster');
    await Promise.all([host,television].map(async page=>{
      await page.locator('path[data-public-route]').first().waitFor({state:'hidden'});
      await verifyPawnCluster(page,6);
    }));
    assert(await television.getByRole('button',{name:'Hide players',exact:true}).isVisible());
    const roster = (await session(host)).seats;
    for (const seat of roster) await kick(host, seat.id, seat.name);
    await display(host, /Room closed/i);
  } finally {
    const remaining = host && code ? await session(host).catch(()=>null) : null;
    if (remaining && remaining.code === code && remaining.game && remaining.game.phase !== 'over') {
      for (const {id} of remaining.seats) await host.request.post('/api/host/kick',{
        headers:{Origin:new URL(base).origin},data:{seat:id,week:remaining.game.week},
      }).catch(()=>undefined);
    }
    await browser.close();
  }
});

test('V2 LAN retries a lost purchase reply with the same command ID and one debit', {
  timeout: 45_000,
  skip: !base && 'Set FASTLANE_LAN_URL to the FastLaneFamily deployment URL',
}, async () => {
  const browser = await openBrowser();
  try {
    const baseURL = new URL(base).origin;
    const entry = new URL('/network', base).href;
    const host = await browser.newPage({ baseURL, ignoreHTTPSErrors: true });
    const player = await browser.newPage({ baseURL, ignoreHTTPSErrors: true });
    const { snapshot: { code } } = await createRoom(host, entry, 1);
    await join(player, entry, code, 'Reply Retry QA');
    await press(host, 'Start game');
    await player.getByRole('button', { name: 'End Week' }).waitFor();
    await reviewPoutine(player, 11);
    await press(player, 'Confirm trip');
    const store = player.getByRole('region', { name: 'Poutine Palace venue' });
    await store.waitFor();
    const dismiss = store.getByRole('button', { name: 'Dismiss greeting' });
    if (await dismiss.isVisible()) await dismiss.click();
    await press(player, /^Garden Salad Poutine/);

    const attempts = [];
    let committed;
    await player.route('**/api/action', async route => {
      const { command } = route.request().postDataJSON();
      if (command.type !== 'buy') return route.continue();
      attempts.push(command);
      if (attempts.length > 1) return route.continue();
      committed = await (await route.fetch()).json();
      await route.abort('failed');
    });
    await press(player, /^Buy Garden Salad Poutine/);
    await display(player, /Bought Garden Salad Poutine for \$19\.00/);
    assert.equal(attempts.length, 2);
    assert.deepEqual(attempts[1], attempts[0], 'Browser retry preserves command ID, seat, week, and quote');
    assert.equal(committed.receipt.amount, 1900);
    const result = await session(player);
    assert.equal(result.player.cash, 197_000);
    assert.equal(result.player.ledger.purchases, 1900);
    assert.equal(result.player.ledger.meals.length, 1);
    await kick(host, 1, 'Reply Retry QA');
    await display(host, /Room closed/i);
  } finally {
    await browser.close();
  }
});
