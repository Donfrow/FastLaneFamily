import assert from 'node:assert/strict';
import {test} from 'node:test';
import {openBrowser,screenshot} from './browser.mjs';
import {openReferenceServer} from './reference-server.mjs';

const entry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const lan = process.env.FASTLANE_LAN_URL;
const btn = (scope,name) => scope.getByRole('button',{name,exact:true});
const viewport = {width:1366,height:768};
const names = ['Dice Table','Lucky Slots','Buffet'];

async function visitCasino(page) {
  const picker = btn(page,'Map view');
  if (await picker.isVisible()) {
    await picker.tap();
    await btn(page.getByRole('dialog',{name:'Map view',exact:true}),'South End').tap();
  } else {
    await page.getByRole('combobox',{name:'Map view'}).selectOption({label:'South End'});
  }
  await btn(page,'Lucky Strike Casino').click();
  const venue = page.getByRole('region',{name:'Lucky Strike Casino venue'});
  await venue.waitFor({timeout:15_000});
  const greeting = btn(venue,'Dismiss greeting');
  if (await greeting.isVisible()) await greeting.click();
  return venue;
}

async function startLocal(page) {
  await page.goto(entry);
  for (const name of ['Play on one screen','Start game','Ready']) await btn(page,name).click();
  return visitCasino(page);
}

async function layout(panel, selectors) {
  return panel.evaluate((root,selectors) => Object.fromEntries(Object.entries(selectors).map(([key,selector]) => {
    const node = root.querySelector(selector);
    const {x,y,width,height} = node.getBoundingClientRect();
    return [key,{x,y,width,height,fill:getComputedStyle(node).backgroundColor}];
  })),selectors);
}

test('Casino floor, centered stage and controls, cashier, and V1 palette match the frozen venue', {timeout:65_000}, async () => {
  const reference = await openReferenceServer('reference/v1');
  const browser = await openBrowser({confirmTravelDestination:false,showActionTimes:true});
  try {
    const [frozen,page] = await Promise.all([1,2].map(() => browser.newPage({viewport,ignoreHTTPSErrors:true,reducedMotion:'reduce'})));
    await frozen.goto(`${reference.url}/fewsters-in-the-fast-lane-vga.html`);
    await frozen.locator('#players').selectOption('1');
    await frozen.locator('#start-match').click();
    for (let i=0;i<3 && await frozen.locator('#ready').isVisible();i++) await frozen.locator('#ready').click();
    await frozen.locator('#stop-casino').click();
    if (await frozen.locator('#travel').isVisible()) await frozen.locator('#travel').click();
    const old = frozen.locator('#shop-dialog[open][data-storefront=casino]');
    await old.waitFor();
    const venue = await startLocal(page);
    const floor = venue.getByRole('navigation',{name:'Casino floor'});
    assert.deepEqual(await floor.getByRole('button').allTextContents(),names);
    assert.equal(await venue.locator('.rail .venue-actions button').count(),1);
    assert.equal(await venue.locator('.right-rail .casino-play').count(),0);
    const oldBoxes = await layout(old,{floor:'#shop-rail',stage:'#casino-scene',controls:'.casino-controls',portrait:'.location-player-rail',cash:'.location-cash',play:'#casino-action'});
    const boxes = await layout(venue,{floor:'.rail',stage:'.casino-stage',controls:'.casino-controls',portrait:'.right-rail',cash:'.casino-window-cash',play:'.casino-play'});
    for (const key of Object.keys(boxes)) assert.equal(boxes[key].fill,oldBoxes[key].fill,key);
    for (const {floor,stage,controls,portrait,cash,play} of [oldBoxes,boxes]) {
      assert(floor.x + floor.width <= stage.x && stage.x + stage.width <= portrait.x);
      assert(Math.abs(stage.x-controls.x)<3);
      assert(Math.abs(stage.width/stage.height-1.5)<0.03);
      assert(stage.y + stage.height <= controls.y);
      assert(play.y >= controls.y && cash.y < stage.y);
      assert(portrait.width>floor.width,JSON.stringify({floor,portrait}));
    }
    assert(await venue.locator('img[data-employee-portrait="casino"]').evaluate(async image => {await image.decode(); return image.naturalWidth;}));
    assert.match(await venue.locator('.casino-window-cash').innerText(),/^Cash \$[\d,.]+$/);
    for (const [index,name] of names.entries()) {
      await old.locator('#shop-filter-list button').nth(index).click();
      const active = btn(floor,name);
      await active.click();
      assert.equal(await active.getAttribute('aria-pressed'),'true');
      await venue.locator('.casino-stage img').evaluate(image => image.decode());
      assert(await venue.locator('.casino-controls .casino-play').isVisible());
      assert.equal(await venue.locator('.right-rail .casino-wager-field').count(),0);
      const stem = ['dice','slots','buffet'][index];
      await screenshot(frozen,`casino-frozen-v1-${stem}.png`);
      await screenshot(page,`casino-after-v2-${stem}.png`);
    }
    assert.equal(await venue.locator('.casino-wager-field').count(),0);
    const time = page.locator('.map-clock-time progress');
    const earlier = await time.evaluate(progress => progress.value);
    assert.match(await page.locator('[data-map-time]').textContent(),/\/60h$/);
    assert.match(await btn(venue,'Eat at buffet').innerText(),/\$38\.00.*1h/);
    await btn(venue,'Eat at buffet').click();
    assert.match(await btn(venue,'Eat at buffet').innerText(),/Free.*1h/);
    await btn(venue,'Eat at buffet').click();
    assert.match(await venue.locator('.result').innerText(),/buffet pass covers this serving/);
    assert.equal(await time.evaluate(progress => progress.value),earlier+120);
    assert.match(await page.locator('[data-map-time]').textContent(),/\/60h$/);
    await btn(venue,'Close venue').click();
    const returned = await visitCasino(page);
    await btn(returned,'Buffet').click();
    assert.match(await btn(returned,'Eat at buffet').innerText(),/\$38\.00.*1h/);
  } finally {
    await browser.close();
    reference.close();
  }
});

test('mobile Casino supports decimal input, rejects invalid drafts, and pays the slot lever directly with reduced motion', {timeout:65_000}, async () => {
  const browser = await openBrowser({confirmTravelDestination:false});
  try {
    const page = await browser.newPage({ignoreHTTPSErrors:true,viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
    const venue = await startLocal(page);
    const stake = venue.getByRole('textbox',{name:'Wager ($)',exact:true});
    assert.equal(await stake.getAttribute('inputmode'),'decimal');
    const balance = await venue.locator('.casino-window-cash').innerText();
    await btn(venue,'Max wager using cash on hand').tap();
    assert.match(await stake.inputValue(),/^\d+\.\d\d$/);
    assert(Number(await stake.inputValue())>100);
    await stake.fill('0.001');
    assert(await btn(venue,'Roll dice').isDisabled());
    assert(await btn(venue,'Roll dice using the left die').isDisabled());
    assert.match(await venue.locator('#casino-block').innerText(),/at least \$1\.00/);
    await stake.fill('12.00');
    assert.equal(await stake.evaluate(input => document.activeElement === input),true);
    assert.match(await venue.locator('.casino-terms').innerText(),/Win \$7\.20 net or lose \$12\.00/);
    assert.equal(await venue.locator('.casino-window-cash').innerText(),balance);
    await btn(venue,'Lucky Slots').tap();
    const slots = venue.getByRole('group',{name:'Slot machine',exact:true});
    await slots.locator('img').evaluate(image => image.decode());
    const spriteWidths = await slots.evaluate(stage => Promise.all(
      [['.casino-cabinet','--cabinet'],['.casino-reels','--symbols']].map(async ([selector,property]) => {
        const cssUrl = getComputedStyle(stage.querySelector(selector)).getPropertyValue(property).trim();
        const image = new Image();
        image.src = cssUrl.slice(5,-2);
        await image.decode();
        return image.naturalWidth;
      }),
    ));
    assert.deepEqual(spriteWidths,[1086,64]);
    for (const [width,height] of [[320,568],[390,844],[430,932],[844,390]]) {
      await page.setViewportSize({width,height});
      await slots.scrollIntoViewIfNeeded();
      const {cabinet,lever,shaft} = await layout(slots,{cabinet:'.casino-cabinet',lever:'.casino-lever',shaft:'.casino-lever span'});
      const pivot = (lever.x + lever.width / 2 - cabinet.x) / cabinet.width;
      assert(Math.abs(pivot - .93) < .02,`The lever pivot meets the painted cabinet edge at ${width}px (got ${pivot})`);
      // A correctly positioned button can still have an inverted shaft in built CSS.
      const hinge = await slots.locator('.casino-lever').evaluate(button => {
        const box = button.getBoundingClientRect();
        const y = box.top + parseFloat(getComputedStyle(button,'::after').top);
        return {y,hit:button.contains(document.elementFromPoint(box.x+box.width/2, box.y+box.height/2))};
      });
      const context = JSON.stringify({width,cabinet,lever,shaft,hinge});
      assert(lever.width>=43.99 && lever.height>=43.99 && hinge.hit,context);
      assert(Math.abs((hinge.y-cabinet.y)/cabinet.height-.54)<.025,context);
      assert(shaft.y<hinge.y-.2*cabinet.height && Math.abs(shaft.y+shaft.height-hinge.y)<.1*shaft.height+1,context);
    }
    await page.setViewportSize({width:390,height:844});
    await screenshot(page,'casino-after-v2-phone.png');
    await btn(slots,'Pull the slot machine lever').tap();
    await slots.getByRole('status').filter({hasText:/^Slot machine result:/}).waitFor();
    assert.equal(await page.getByRole('dialog',{name:'Review service'}).count(),0);
    assert.equal(await venue.locator('.casino-stage[data-revealing]').count(),0);
    assert.equal(await slots.locator('.casino-reel [data-symbol]').count(),3);
    await venue.getByText(/Wagered \$12\.00\. Payout/).waitFor();
  } finally {
    await browser.close();
  }
});

test('mobile slot lever accepts successive taps after each reveal and charges once per spin', {timeout:45_000}, async () => {
  const browser = await openBrowser({confirmTravelDestination:false});
  try {
    const page = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'no-preference'});
    const venue = await startLocal(page);
    await btn(venue,'Lucky Slots').tap();
    const lever = btn(venue,'Pull the slot machine lever');
    const elapsed = () => page.locator('.map-clock-time progress').evaluate(progress => progress.value);
    const cash = async () => Number((await venue.locator('.casino-window-cash').innerText()).replace(/[^\d.]/g,''));
    const start = await elapsed();
    for (let spin=1;spin<=3;spin++) {
      const before = await cash();
      // Model a browser firing its reveal timer before the wall-clock deadline.
      if (spin === 2) await page.evaluate(() => {
        const schedule = window.setTimeout;
        window.setTimeout = (callback,delay,...args) => {
          if (delay > 800 && delay <= 900) {
            window.setTimeout = schedule;
            return schedule(callback,delay-300,...args);
          }
          return schedule(callback,delay,...args);
        };
      });
      await lever.tap({timeout:4000});
      assert(await lever.isDisabled());
      if (spin === 3) await page.evaluate(() => {
        Object.defineProperty(document,'hidden',{value:true,configurable:true});
        document.dispatchEvent(new Event('visibilitychange'));
        delete document.hidden;
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await venue.locator('.result').waitFor({timeout:3000});
      assert(await lever.isEnabled());
      assert.equal(await elapsed(),start+120*spin);
      const receipt = await venue.locator('.result').innerText();
      const wager = receipt.match(/Wagered \$10\.00\. Payout \$(\d+\.\d\d)/);
      assert(wager,receipt);
      assert.equal(await cash(),before-10+Number(wager[1]));
    }
  } finally {
    await browser.close();
  }
});

test('one direct LAN wager locks the stage until reveal and keeps cash and outcomes private', {
  timeout:65_000,skip:!lan && 'Set FASTLANE_LAN_URL to an isolated LAN authority',
}, async () => {
  const browser = await openBrowser({confirmTravelDestination:false});
  try {
    const options = {baseURL:new URL(lan).origin,ignoreHTTPSErrors:true,viewport};
    const [host,owner,peer,tv] = await Promise.all([1,2,3,4].map(index =>
      browser.newPage(index === 2 ? {...options,isMobile:true,hasTouch:true} : options)));
    const names = ['QA Casino Cedar','QA Casino Maple'];
    const snapshot = async (page,path='/api/session') => {
      const response = await page.request.get(path);
      assert.equal(response.status(),200);
      return (await response.json()).snapshot;
    };
    await host.goto('/');
    await host.getByRole('link',{name:'Play at the same time',exact:true}).click();
    await host.getByLabel('Player capacity').selectOption('2');
    const created = host.waitForResponse(response => new URL(response.url()).pathname === '/api/rooms');
    await btn(host,'Create room').click();
    const {snapshot:{code}} = await (await created).json();
    assert((await host.request.post('/api/host/display',{headers:{Origin:options.baseURL},data:{code}})).ok());
    await tv.context().addCookies((await host.context().cookies()).filter(cookie=>cookie.name==='flf_display'));
    await tv.goto('/display');
    await tv.getByRole('heading',{name:`Room ${code}`,exact:true}).waitFor();
    for (const [index,page] of [owner,peer].entries()) {
      await page.goto('/network');
      await page.getByLabel('Room code',{exact:true}).fill(code);
      await btn(page,'Find room').click();
      await page.getByLabel('Player name',{exact:true}).fill(names[index]);
      await btn(page,'Join room').click();
      await page.getByText('Waiting for host to start',{exact:true}).waitFor();
    }
    await btn(host,'Start game').click();
    await Promise.all([owner,peer].map(page => btn(page,'End Week').waitFor()));
    const casino = await visitCasino(owner);
    const before = (await snapshot(owner)).player;
    const peerBefore = (await snapshot(peer)).player;
    const stake = casino.getByRole('textbox',{name:'Wager ($)',exact:true});
    await stake.fill('17.13');
    const cash = casino.locator('.casino-window-cash');
    const beforeCash = await cash.innerText();
    const mapCash = owner.locator('.map-cash');
    assert.equal(await mapCash.innerText(),beforeCash);
    const hudCash = owner.locator('.hud .stats span').filter({hasText:/^Cash /});
    const beforeHudCash = await hudCash.innerText();
    const reveal = owner.evaluate(() => new Promise(resolve => {
      const observer = new MutationObserver(() => {
        const stage = document.querySelector('.casino-stage[data-revealing]');
        if (!stage) return;
        observer.disconnect();
        const venue = stage.closest('.venue');
        const action = venue.querySelector('.casino-play');
        action.click();
        resolve({cash:venue.querySelector('.casino-window-cash').textContent,
          mapCash:document.querySelector('.map-cash').textContent,
          hudCash:document.querySelector('.hud .stats span').textContent,
          locked:[...venue.querySelectorAll('.casino-floor button, #casino-stake, .casino-stage button, .casino-play')].every(control => control.disabled),
          receipt:Boolean(venue.querySelector('.result'))});
      });
      observer.observe(document.querySelector('main'),{childList:true,subtree:true});
    }));
    const isWager = request => new URL(request.url()).pathname === '/api/action' && request.postDataJSON()?.command?.type === 'casinoWager';
    let requests = 0;
    owner.on('request',request => {if (isWager(request)) requests++;});
    const {promise:held,resolve:release} = Promise.withResolvers();
    await owner.route('**/api/action',async route => {
      if (isWager(route.request())) await held;
      await route.continue();
    });
    const sent = owner.waitForRequest(isWager);
    const wager = owner.waitForResponse(response => isWager(response.request()));
    await owner.bringToFront();
    try {
      await btn(casino,'Roll dice using the left die').click();
      await sent;
      const controls = casino.locator('.casino-floor button, #casino-stake, .casino-stage button, .casino-play');
      assert(await controls.evaluateAll(nodes => nodes.length > 0 && nodes.every(node => node.disabled)));
      assert.equal(await cash.innerText(),beforeCash);
      assert.equal(await mapCash.innerText(),beforeCash);
      assert.equal(await hudCash.innerText(),beforeHudCash);
    } finally {
      release();
    }
    const {receipt,snapshot:{player}} = await (await wager).json();
    assert.deepEqual(await reveal,{cash:beforeCash,mapCash:beforeCash,hudCash:beforeHudCash,locked:true,receipt:false});
    assert.equal(receipt.amount,1713);
    assert.equal(player.minutes,before.minutes-120);
    assert.equal(player.cash,before.cash-1713+receipt.payout);
    const dice = casino.getByRole('group',{name:'Dice table',exact:true});
    await dice.getByRole('status').filter({hasText:`Dice table result: ${receipt.casinoValues.join(', ')}`}).waitFor();
    assert.equal(await cash.innerText(),`Cash ${(player.cash/100).toLocaleString('en-US',{style:'currency',currency:'USD'})}`);
    assert.equal(await mapCash.innerText(),await cash.innerText());
    assert.equal((await hudCash.innerText()).replaceAll(',',''),`Cash $${(player.cash/100).toFixed(2)}`);
    assert.equal(requests,1);
    assert.equal(await owner.getByRole('dialog',{name:'Review service'}).count(),0);
    for (const [page,path] of [[host,'/api/session'],[tv,'/api/display']]) {
      assert.doesNotMatch(JSON.stringify(await snapshot(page,path)),/"(?:cash|minutes|ledger|casinoValues|staked|payout|receipt)"\s*:/);
      assert.equal(await page.locator('.casino-window-cash').count(),0);
      assert.doesNotMatch(await page.locator('#board').textContent(),/Dice table result|Wagered \$17\.13/);
    }
    const untouched = (await snapshot(peer)).player;
    assert.deepEqual([untouched.cash,untouched.minutes,untouched.ledger.casino],[peerBefore.cash,peerBefore.minutes,peerBefore.ledger.casino]);
    assert.equal(await peer.locator('.casino-window-cash').count(),0);
    assert.doesNotMatch(await peer.locator('#board').textContent(),/Dice table result|Wagered \$17\.13/);

    await owner.setViewportSize({width:390,height:844});
    await btn(casino,'Lucky Slots').tap();
    const lever = btn(casino,'Pull the slot machine lever');
    let last = player;
    for (let spin=1;spin<=2;spin++) {
      const response = owner.waitForResponse(reply => isWager(reply.request()));
      await lever.tap();
      const {receipt,snapshot:{player:next}} = await (await response).json();
      await casino.locator('.casino-lever:enabled').waitFor({timeout:4000});
      assert.equal(requests,1+spin);
      assert.equal(next.minutes,last.minutes-120);
      assert.equal(next.cash,last.cash-1713+receipt.payout);
      last = next;
    }
    await owner.setViewportSize(viewport);
    await stake.fill('0.001');
    await btn(casino,'Close venue').click();
    await casino.waitFor({state:'hidden'});
    const revisited = await visitCasino(owner);
    assert.equal(await revisited.getByRole('textbox',{name:'Wager ($)',exact:true}).inputValue(),'17.13');
    const peerCasino = await visitCasino(peer);
    assert.equal(await peerCasino.getByRole('textbox',{name:'Wager ($)',exact:true}).inputValue(),'10.00');
    assert.doesNotMatch(await peerCasino.innerText(),/Dice table result|Wagered \$17\.13/);
  } finally {
    await browser.close();
  }
});

test('V2.4 TV shows the full casino stage, wager, payout and buffet together',{
  skip:!lan,timeout:60000,
},async()=>{
  const browser = await openBrowser({confirmTravelDestination:false,showActionTimes:true});
  try {
    const opts = {baseURL:lan,ignoreHTTPSErrors:true,reducedMotion:'reduce'};
    const tv = await browser.newPage(opts);
    const phone = await browser.newPage({...opts,isMobile:true,hasTouch:true,viewport:{width:390,height:844}});
    const guest = await browser.newPage(opts);
    for (const page of [tv,phone]) page.setDefaultTimeout(7000);
    async function post(page,path,data) {
      const reply = await page.request.post('/api/'+path,{headers:{Origin:new URL(lan).origin},data});
      assert(reply.ok(),path);
      return reply.json();
    }
    const {snapshot:{code}} = await post(tv,'rooms',{gameVersion:'2.4',capacity:2,mode:'turn-cast',initialScene:'clear'});
    await post(phone,'join',{code,name:'Cedar'});
    await post(guest,'join',{code,name:'Maple'});
    await post(tv,'host/display',{code});
    await Promise.all([tv.goto('/display'),phone.goto('/network'),guest.goto('/network')]);
    await post(tv,'host/start',{code});
    await btn(phone,'End Week').waitFor();
    const casino = await visitCasino(phone);
    const mirror = tv.frameLocator('iframe[data-turn-cast]').locator('.venue[data-venue=casino]');
    const issues = [];
    async function inspect(width,key) {
      await mirror.locator('.casino-stage img').evaluate(img=>img.decode());
      await screenshot(tv,'casino-tv-'+width+'-'+key+'.png');
      const overflow = await mirror.evaluate(venue=>{
        const clipped = [];
        const bounds = selector=>venue.querySelector(selector).getBoundingClientRect();
        const stage = bounds('.casino-stage');
        const controls = bounds('.casino-controls');
        const panel = bounds('.catalog');
        const speech = venue.querySelector('.greeting')?.getBoundingClientRect();
        if (speech && speech.right > panel.left+1) clipped.push(['speech over stage',speech.toJSON()]);
        if (stage.height < 120 || Math.abs(stage.width-stage.height*1.5)>2 ||
            stage.top < panel.top-1 || stage.bottom > controls.top || controls.bottom > panel.bottom+1)
          clipped.push(['stage and controls',stage.toJSON(),controls.toJSON()]);
        for (const el of venue.querySelectorAll('.catalog,.rail,.casino-controls,.casino-service,.right-rail-details,.result')) {
          if (el.scrollHeight > el.clientHeight+1 || el.scrollWidth > el.clientWidth+1)
            clipped.push([el.className,el.scrollHeight-el.clientHeight,el.scrollWidth-el.clientWidth]);
        }
        return clipped;
      });
      if (overflow.length) issues.push({width,key,overflow});
    }
    for (const [width,height,scale] of [[1280,720,'Standard'],[1920,1080,'Large'],[800,450,'Extra Large'],[3440,1440,'Extra Large'],[1366,768,'Extra Large']]) {
      await tv.setViewportSize({width,height});
      await btn(tv,'TV controls').click();
      await tv.locator('[data-tv-option=scale]').selectOption(scale);
      await tv.keyboard.press('Escape');
      for (const [index,name] of names.entries()) {
        await btn(casino,name).tap();
        const key = ['dice','slots','buffet'][index];
        await mirror.locator('[data-service-option='+key+'][aria-pressed=true]').waitFor();
        await inspect(width,key);
        if (width !== 1366) continue;
        if (index < 2) {
          const stake = casino.locator('#casino-stake');
          await btn(casino,'Max wager using cash on hand').tap();
          const max = await stake.inputValue();
          await mirror.locator('#casino-stake[value="'+max+'"]').waitFor();
          await inspect(width,key+'-max');
          await stake.fill('9999999.99');
          await mirror.locator('.casino-block').waitFor();
          await inspect(width,key+'-invalid');
          await stake.fill('10.00');
        }
        await casino.locator('.casino-play').tap();
        await mirror.locator('.result').waitFor();
        await inspect(width,key+'-result');
        await btn(casino,'Dismiss result').tap();
        await mirror.locator('.result').waitFor({state:'detached'});
      }
    }
    assert.deepEqual(issues,[]);
  } finally { await browser.close(); }
});

test('An earned buffet survives closing the venue and costs zero on redemption',async()=>{
  const browser = await openBrowser({confirmTravelDestination:false});
  try {
    const page = await browser.newPage({viewport,reducedMotion:'reduce'});
    page.setDefaultTimeout(7000);
    await page.goto(entry);
    await btn(page,'Play on one screen').click();
    await page.getByLabel('Starting cash ($)',{exact:true}).fill('5000');
    for (const label of ['Start game','Ready']) await btn(page,label).click();
    const casino = await visitCasino(page);
    await casino.locator('#casino-stake').fill('1000');
    await btn(casino,'Roll dice').click();
    await casino.getByText('Your free buffet is ready.',{exact:true}).waitFor();
    await btn(casino,'Close venue').click();
    const returned = await visitCasino(page);
    await btn(returned,'Buffet').click();
    const balance = returned.locator('.casino-window-cash');
    const cash = await balance.innerText();
    const eat = btn(returned,'Eat at buffet');
    assert.match(await eat.innerText(),/Free/);
    await eat.click();
    await returned.locator('.result').getByText(/casino covered your buffet/i).waitFor();
    assert.equal(await balance.innerText(),cash);
  } finally { await browser.close(); }
});
