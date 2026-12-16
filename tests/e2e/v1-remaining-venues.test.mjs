import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {openRooms} from '../../apps/server/rooms.mjs';
import {apply,beginWeek} from '../../packages/game-core/index.ts';
import {initialNewsDesk} from '../../packages/game-core/news.ts';
import {openBrowser,screenshot} from './browser.mjs';
import {openSeededLan} from './seeded-lan.mjs';

const entry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const lan = process.env.FASTLANE_LAN_URL;
const desktop = {viewport:{width:1366,height:768},reducedMotion:'reduce',ignoreHTTPSErrors:true};
const names = ['QA Vista Cedar','QA Vista Maple'];
const btn = (scope,name) => scope.getByRole('button',{name,exact:typeof name==='string'});
const dlg = (page,name) => page.getByRole('dialog',{name,exact:true});
const scene = (page,name) => page.getByRole('region',{name:name+' venue',exact:true});
const hud = page=>page.locator('.hud');
const cashPattern = /Cash\s*\$([\d,]+\.\d{2})/;

async function start(page,players = 1) {
  page.setDefaultTimeout(10_000);
  await page.goto(entry);
  await btn(page,'Play on one screen').click();
  await page.getByRole('combobox',{name:'Players',exact:true}).selectOption(String(players));
  for (let index=0;index<players;index++) await page.getByLabel(`Player ${index+1}`,{exact:true}).fill(names[index]);
  await page.getByLabel('Town seed',{exact:true}).fill('42');
  await btn(page,'Start game').click();
  await btn(page,'Ready').click();
}

async function close(page) {
  const exit=btn(page,'Close venue');
  if (await exit.isVisible()) {
    await exit.click();
    await exit.waitFor({state:'hidden'});
  }
}

async function visit(page,district,name) {
  await close(page);
  await page.getByRole('combobox',{name:'Map view',exact:true}).selectOption({label:district});
  await btn(page,name).click();
  const view=scene(page,name);
  const route=dlg(page,'Travel review');
  await route.or(view).first().waitFor();
  if (await route.isVisible()) await btn(route,'Confirm trip').click();
  await view.waitFor();
  const greeting=btn(view,'Dismiss greeting');
  if (await greeting.isVisible()) await greeting.click();
  return view;
}

async function state(page) {
  const text=await hud(page).innerText();
  const money=text.match(cashPattern);
  const time=text.match(/Hours\s*(?:(\d+)h)?\s*(?:(\d+)m)?/);
  assert(money && time,text);
  return {cash:Math.round(Number(money[1].replaceAll(',',''))*100),minutes:Number(time[1]??0)*60+Number(time[2]??0)};
}

async function art(page,image,reference) {
  const source=await image.evaluate(async i=>{await i.decode(); return i.currentSrc;});
  const response=await page.request.get(source);
  assert(response.ok(),source);
  assert.deepEqual(await response.body(),await readFile(new URL(`../../reference/v1/location-art/${reference}.png`,import.meta.url)));
}

async function rawTap(page,control) {
  const point=await control.evaluate(node=>{
    const {x,y,width,height}=node.getBoundingClientRect();
    for (const dx of [.5,.2,.8]) for (const dy of [.5,.2,.8]) {
      const cx=x+dx*width,cy=y+dy*height;
      if (node.contains(document.elementFromPoint(cx,cy))) return {cx,cy};
    }
    return null;
  });
  assert(point,'Scenery has an exposed touch area');
  await page.touchscreen.tap(point.cx,point.cy);
}

async function settings(page) {
  await btn(page,'Phone').click();
  await btn(dlg(page,'Phone'),'Game Settings').click();
  return dlg(page,'Game Settings');
}

async function settingsBack(page) {
  await btn(dlg(page,'Game Settings'),'Back to Phone').click();
  await btn(dlg(page,'Phone'),'Close Phone').click();
}

test('Both public parks show frozen scenery, ordered park actions, and private dismissible results', {timeout:70_000},async () => {
  const browser=await openBrowser({confirmTravelDestination:false,showStatInfo:true});
  try {
    const page=await browser.newPage({...desktop,hasTouch:true});
    await start(page);
    const west=await visit(page,'West End','West End Park');
    assert.equal(await btn(west,'My Belongings').count(),0);
    assert.match(await west.innerText(),/chance of a mugging.*Lose up to \$/s);
    let menu=await settings(page);
    await menu.getByRole('checkbox',{name:'Show stat info',exact:true}).uncheck();
    await settingsBack(page);
    assert.match(await west.innerText(),/risk of mugging here/i);
    assert.doesNotMatch(await west.innerText(),/chance of a mugging|Lose up to/);
    const cases=[
      [west,'west-end-park-worn',/West End Park.*patchy grass/i],
      [null,'riverside-park',/Riverside Park/i],
    ];
    for (const [park,filename,label] of cases) {
      const panel=park ?? await visit(page,'Campus & Civic','Riverside Park');
      if (!park) assert.match(await panel.innerText(),/no mugging risk/i);
      const scenery=panel.getByRole('img',{name:label});
      await art(page,scenery,filename);
      assert.equal(await panel.locator('[data-employee-portrait], .greeting').count(),0);
      assert.equal(await panel.getByRole('navigation',{name:'Categories'}).count(),0);
      const find=btn(panel,'Eat From Garbage');
      const relax=btn(panel,'Relax');
      assert(await btn(panel,'Relax for the rest of the week').isVisible());
      assert(await find.evaluate(el=>el.compareDocumentPosition(el.closest('.venue').querySelector('button[data-action="relax"]')) & Node.DOCUMENT_POSITION_FOLLOWING));
      const [artBox,actionsBox]=await Promise.all([scenery.boundingBox(),find.boundingBox()]);
      assert(actionsBox.y+actionsBox.height/2>=artBox.y+artBox.height/2);
      assert(actionsBox.x<artBox.x+artBox.width/2);
      const before=await state(page);
      await find.click();
      const result=panel.locator('.result');
      await result.waitFor();
      assert.deepEqual(await state(page),{cash:before.cash,minutes:before.minutes-30});
      const resultBox=await result.boundingBox();
      assert(resultBox.x>=artBox.x+artBox.width/2);
      await art(page,panel.getByRole('img',{name:'Garbage can',exact:true}),'garbage-can');
      if (park) await btn(panel,'Dismiss result').click();
      else await rawTap(page,btn(panel,'Dismiss park result'));
      await result.waitFor({state:'hidden'});
      assert.deepEqual(await state(page),{cash:before.cash,minutes:before.minutes-30});
      const rested=await state(page);
      await relax.click();
      await panel.getByText(/Relaxed|mugged/i).last().waitFor();
      const after=await state(page);
      assert.equal(after.minutes,rested.minutes-480);
      assert(after.cash<=rested.cash);
      if (!park) {
        assert.equal(after.cash,rested.cash);
        const full=btn(panel,'Relax for the rest of the week');
        await full.click();
        assert.deepEqual(await state(page),{cash:after.cash,minutes:0});
        assert(await panel.isVisible());
        assert(await full.isDisabled());
      }
      await screenshot(page,filename+'-actions.png');
    }
  } finally {
    await browser.close();
  }
});

function preparedRoom({seed=42,startingCash=200000} = {}) {
  const authority=openRooms(':memory:',{changed:()=>{},grace:30_000,briefing:300});
  const now=Date.now();
  const {room,token:host}=authority.create({capacity:2,seed,startingCash,mode:'simultaneous'},now);
  const players=names.map(name=>{
    const {seat,token}=authority.join(room,name,undefined,now);
    authority.setPresence(room,seat,true,now);
    return token;
  });
  authority.start(room,now);
  room.match=beginWeek(room.match);
  room.briefingUntil=null;
  return {room,players,host,now};
}

function advanceSaved(fixture,week) {
  const {room,now}=fixture;
  while (room.match.week<week) {
    for (const seat of [1,2]) {
      const settlement=apply(room.match,{type:'endWeek',id:`settle-${room.match.week}-${seat}`,week:room.match.week,seat},now);
      assert(settlement.receipt.ok,settlement.receipt.message);
      room.match=settlement.state;
    }
    room.match=beginWeek(room.match);
  }
}

async function connect(browser,authority,fixture,token,settings={}) {
  const page=await browser.newPage({...desktop,...settings,baseURL:authority.baseURL});
  page.setDefaultTimeout(10_000);
  await page.context().addCookies([{url:authority.baseURL,name:'flf_session',value:`${fixture.room.code}.${token}`,httpOnly:true}]);
  await page.goto('/network');
  return page;
}

async function session(page) {
  const reply=await page.request.get('/api/session');
  assert(reply.ok());
  return (await reply.json()).snapshot;
}

async function clearNotices(page) {
  for (const label of ['Dismiss rent notice','Dismiss housing notice','Dismiss weekend','Dismiss hours notice','Dismiss employment update','Dismiss CBC news']) {
    const dismiss=btn(page,label);
    if (await dismiss.isVisible()) await dismiss.click();
  }
}

test('An evicted seat uses the real campsite scene, separate preview, and neutral private belongings', {timeout:65_000},async () => {
  const fixture=preparedRoom({startingCash:0});
  advanceSaved(fixture,11);
  assert.equal(fixture.room.match.seats[0].home,'west-park');
  const authority=await openSeededLan(fixture.room);
  const browser=await openBrowser({confirmTravelDestination:false});
  try {
    const owner=await connect(browser,authority,fixture,fixture.players[0],{viewport:{width:390,height:844},hasTouch:true,isMobile:true});
    await btn(owner,'End Week').waitFor();
    await clearNotices(owner);
    await btn(owner,'Go Home').tap();
    const camp=scene(owner,'West End Park');
    await camp.waitFor();
    await art(owner,camp.getByRole('img',{name:/canvas tent/i}),'west-end-park-camp');
    assert.match(await camp.innerText(),/No power at West End Park/);
    assert.equal(await camp.locator('.greeting,.home-computer').count(),0);
    const before=await session(owner);
    await btn(camp,'My Belongings').tap();
    const items=owner.getByRole('region',{name:'My Belongings',exact:true});
    for (const [label,empty] of [['Food','Nothing in food yet.'],['Appliances','Nothing in appliances yet.'],['Entertainment','Nothing in entertainment yet.']]) {
      await btn(items,label).tap();
      assert(await items.getByText(empty,{exact:true}).isVisible());
    }
    await btn(items,'Back to camp').tap();
    await camp.waitFor();
    await btn(camp,'Eat From Garbage').tap();
    const result=camp.locator('.camp-result');
    await result.waitFor();
    const garbage=camp.getByRole('img',{name:'Garbage can',exact:true});
    await art(owner,garbage,'garbage-can');
    const [image,words]=await Promise.all([garbage.boundingBox(),result.locator('.result').boundingBox()]);
    assert(image.y+image.height<=words.y+1,'The art sits above the receipt in the result rail');
    await rawTap(owner,btn(camp,'Dismiss park result'));
    await result.waitFor({state:'hidden'});
    const after=await session(owner);
    assert.equal(after.player.minutes,before.player.minutes-30);
    assert.equal(after.player.cash,before.player.cash);
    assert.equal(after.player.location,'west-park');
    assert.equal(after.player.housing.powered,false);
    await screenshot(owner,'park-camp-belongings-return.png');
  } finally {
    await browser.close();
    await authority.close();
  }
});

test('Warehouse closure preserves physical scenery for a former occupant and denies new travel and work', {timeout:75_000},async () => {
  const fixture=preparedRoom({seed:465,startingCash:500000});
  advanceSaved(fixture,7);
  // Drive the original closure and lost job through real weekly settlement first.
  fixture.room.match.seats[0].location='warehouse';
  fixture.room.match.seats[0].job='warehouse:picker';
  advanceSaved(fixture,8);
  const {room}=fixture;
  assert(room.match.town.warehouseClosed);
  assert.deepEqual([room.match.seats[0].location,room.match.seats[0].job],['slum','unemployed']);
  // Exercise reopening a saved location from inside the closed building without fabricating a new legal trip.
  room.match.seats[0].location='warehouse';
  const authority=await openSeededLan(room);
  const browser=await openBrowser({confirmTravelDestination:false});
  try {
    const [owner,peer,host]=await Promise.all([...fixture.players,fixture.host].map(token=>connect(browser,authority,fixture,token)));
    await Promise.all([owner,peer].map(page=>btn(page,'End Week').waitFor()));
    const before=(await session(owner)).player;
    await clearNotices(owner);
    await btn(owner,'Current Location').click();
    const building=scene(owner,'Fulfillment Centre #4');
    await building.waitFor();
    assert.notEqual(await building.getAttribute('data-warehouse-closed'),null);
    assert.match(await building.innerText(),/Fulfillment Centre #4 has permanently closed\./);
    await art(owner,building.locator('.portrait-background'),'warehouse-background');
    assert.equal(await building.locator('[data-employee-portrait],[data-worker-portrait],[data-employee-mouth],.greeting').count(),0);
    assert.equal(await btn(building,/^Work/).count(),0);
    assert.equal(await btn(owner,'Go to Work').isDisabled(),true);
    assert.deepEqual((await session(owner)).player,before);
    const prior=(await session(peer)).player;
    await peer.getByRole('combobox',{name:'Map view',exact:true}).selectOption({label:'Industrial'});
    const destination=btn(peer,'Fulfillment Centre #4');
    if (await destination.isEnabled()) await destination.click();
    assert.equal(await scene(peer,'Fulfillment Centre #4').count(),0);
    assert.deepEqual((await session(peer)).player,prior);
    const publicView=await session(host);
    assert.equal(publicView.game.town.warehouseClosed,true);
    assert.doesNotMatch(JSON.stringify(publicView),/"(?:cash|minutes|ledger|career)"\s*:/);
    assert.equal(await building.count(),1);
  } finally {
    await browser.close();
    await authority.close();
  }
});

test('Apartment resident and visitor show different frozen scenes and the visitor can sign the quoted lease directly', {timeout:65_000},async () => {
  const browser=await openBrowser({confirmTravelDestination:false});
  try {
    const page=await browser.newPage(desktop);
    await start(page);
    await btn(page,'Go Home').click();
    const residence=scene(page,'Slum Lord Apartments');
    await residence.waitFor();
    await art(page,residence.locator('img.apartment-image'),'slum-apartments-interior');
    assert(await btn(residence,'My Belongings').isVisible());
    assert(await btn(residence,'Relax').isEnabled());
    assert.equal(await btn(residence,'Rent Unit').count(),0);
    assert.equal(await residence.locator('[data-employee-portrait],.greeting').count(),0);
    const menu=await settings(page);
    await menu.getByRole('checkbox',{name:'Show action times',exact:true}).uncheck();
    await settingsBack(page);
    assert(await residence.isVisible());
    await btn(residence,'My Belongings').click();
    const belongings=page.getByRole('region',{name:'My Belongings',exact:true});
    for (const category of ['Food','Appliances','Entertainment']) assert(await btn(belongings,category).isVisible());
    await btn(belongings,'Appliances').click();
    assert(await belongings.getByText('Basic fridge',{exact:true}).isVisible());
    await btn(belongings,'Back to apartment').click();
    const visitor=await visit(page,'Campus & Civic','Gated Community Apartments');
    await art(page,visitor.locator('img.apartment-image'),'gated-community-exterior');
    assert.equal(await btn(visitor,'My Belongings').count(),0);
    assert.equal(await btn(visitor,'Relax').count(),0);
    assert.equal(await visitor.locator('[data-employee-portrait],.greeting').count(),0);
    await visitor.getByText('Rental terms',{exact:true}).waitFor();
    const quote=btn(visitor,/^Rent Unit/);
    const amount=(await visitor.innerText()).match(/\$([\d,]+\.\d{2})/);
    assert(amount,'The visitor sees a specific rental quote');
    const prior=await state(page);
    await quote.click();
    assert.equal(await dlg(page,'Review lease').count(),0);
    await visitor.getByText(/Move to Gated Community Apartments in Week 4/).first().waitFor();
    assert.equal((await state(page)).minutes,prior.minutes);
    assert.equal((await state(page)).cash,prior.cash-Math.round(Number(amount[1].replaceAll(',',''))*100));
    assert(await quote.isDisabled());
    await screenshot(page,'housing-visitor-terms-committed.png');
  } finally {
    await browser.close();
  }
});

test('Club stage shows before cover and direct cover, relaxation, and work keep their exact terms', {timeout:75_000},async () => {
  const browser=await openBrowser({confirmTravelDestination:false});
  try {
    const page=await browser.newPage(desktop);
    await start(page);
    const name='Bare Necessities Strip Club';
    let club=await visit(page,'South End',name);
    const stage=club.getByRole('img',{name:'Bare Necessities stage',exact:true});
    await stage.waitFor();
    assert.equal(await stage.getAttribute('data-stage-motion'),'rest');
    await art(page,stage.locator('img.club-stage-backdrop'),'bare-necessities-stage');
    const cover=club.locator('button[data-club-action="cover"]');
    const relax=club.locator('button[data-club-action="relax"]');
    assert.equal(await btn(club,'Work shift').count(),0);
    assert(await relax.isDisabled());
    assert.match(await cover.innerText(),/\$5\.00/);
    const before=await state(page);
    await cover.click();
    assert.equal(await dlg(page,'Review club cover').count(),0);
    await club.getByText(/Cover paid for this visit|Paid the cover for this visit/).first().waitFor();
    assert.deepEqual(await state(page),{cash:before.cash-500,minutes:before.minutes});
    assert.match(await relax.innerText(),/\$10\.00/);
    await relax.click();
    assert.equal(await dlg(page,'Review club relaxation').count(),0);
    await club.getByText(/Paid to watch the show/).first().waitFor();
    assert.deepEqual(await state(page),{cash:before.cash-1500,minutes:before.minutes-480});

    const office=await visit(page,'South End','Employment Office');
    await btn(office,`Apply for Dancer at ${name}`).click();
    await office.getByText(/Hired as Dancer/).first().waitFor();
    club=await visit(page,'South End',name);
    assert(await club.locator('button[data-club-action="cover"]').isVisible());
    const shift=btn(club,'Work shift');
    assert(await shift.isEnabled());
    const starting=await state(page);
    await shift.click();
    assert.equal(await dlg(page,'Review club work').count(),0);
    await club.getByText(/Worked as Dancer/).first().waitFor();
    const worked=await state(page);
    assert.equal(worked.minutes,starting.minutes-480);
    assert(worked.cash>=starting.cash+11200);
    await screenshot(page,'club-direct-work.png');
  } finally {
    await browser.close();
  }
});

test('A workplace exposes only held roles and pays a real eligible shift', {timeout:75_000},async () => {
  const browser=await openBrowser({confirmTravelDestination:false});
  try {
    const page=await browser.newPage(desktop);
    await start(page,2);
    const name='Box Factory';
    let factory=await visit(page,'Industrial',name);
    assert.equal(await factory.getAttribute('data-workplace-venue'),'box-factory');
    assert.match(await factory.locator('.workplace-context').innerText(),/Employment Office/);
    assert.equal(await factory.locator('[data-workplace-role]').count(),0);
    assert.equal(await btn(factory,'Work shift').count(),0);
    const office=await visit(page,'South End','Employment Office');
    await btn(office,'Apply for Box Folder at Box Factory').click();
    await office.getByText(/Hired as Box Folder/).first().waitFor();
    factory=await visit(page,'Industrial',name);
    const role=factory.locator('[data-workplace-role="box-factory:folder"]');
    assert(await role.isVisible());
    assert.match(await role.innerText(),/Box Folder.*\$10\.25/s);
    assert.equal(await factory.locator('[data-workplace-role]').count(),1);
    await role.click();
    assert.equal(await role.getAttribute('aria-expanded'),'true');
    const inspector=factory.locator('.workplace-role-inspector');
    assert.match(await inspector.innerText(),/Box Folder.*\$10\.25/s);
    assert.equal(await inspector.locator('.job-description').count(),0);
    const beforePreference=await state(page);
    const menu=await settings(page);
    await menu.getByRole('checkbox',{name:'Show job descriptions',exact:true}).check();
    await settingsBack(page);
    assert.equal(await role.getAttribute('aria-expanded'),'true');
    assert(await inspector.locator('.job-description').isVisible());
    assert.deepEqual(await state(page),beforePreference);
    assert(await btn(factory,'Work shift').isEnabled());
    const pay=await state(page);
    await btn(factory,'Work shift').click();
    await factory.getByText(/earned \$82\.00/).first().waitFor();
    assert.deepEqual(await state(page),{cash:pay.cash+8200,minutes:pay.minutes-480});
  } finally {
    await browser.close();
  }
});

test('CBC target and eligibility gates precede a direct, exact-time submission', {timeout:70_000},async () => {
  const browser=await openBrowser({confirmTravelDestination:false});
  try {
    const page=await browser.newPage(desktop);
    await start(page,2);
    const news=await visit(page,'Main Street','Cry Blame Compensate News');
    const press=news.getByRole('region',{name:'Press Desk',exact:true});
    await press.waitFor();
    const before=await state(page);
    assert.equal(await press.locator('[data-news-action="cbcCorrection"]').count(),0);
    const story=press.locator('[data-news-action="cbcRival"]');
    await story.click();
    const details=news.locator('.press-desk-inspector');
    assert(await details.getByRole('heading',{name:'Sell a Story About Another Player',exact:true}).isVisible());
    await btn(details,'Close item details').click();
    assert.equal(await details.count(),0);
    assert(await story.evaluate(node=>node===document.activeElement));
    const submit=news.locator('[data-news-submit="cbcRival"]');
    assert(await submit.isEnabled());
    assert.equal(await submit.innerText(),'Sell Story');
    await submit.click();
    const result=news.locator('.press-desk-inspector.result');
    await result.getByText("Who's the story about?",{exact:true}).waitFor();
    assert.deepEqual(await state(page),before);
    await btn(result,'Close action result').click();
    assert.equal(await result.count(),0);
    const target=news.getByRole('combobox',{name:'Player',exact:true});
    assert.deepEqual(await target.locator('option').allTextContents(),['Choose player',names[1]]);
    await target.selectOption({label:names[1]});
    assert.deepEqual(await state(page),before);
    assert(await submit.isEnabled());
    await submit.click();
    assert.equal(await dlg(page,'Review CBC submission').count(),0);
    await result.getByText(/CBC accepted your tip for investigation/).first().waitFor();
    assert.deepEqual(await state(page),{cash:before.cash,minutes:before.minutes-2400});
    assert(await submit.isDisabled());
  } finally {
    await browser.close();
  }
});

test('CBC offers Correction only to an eligible player and holds the last-hour result until exit',{timeout:55_000},async()=>{
  const fixture=preparedRoom();
  const match=fixture.room.match;
  const incident={id:1,venue:'slum',title:'Slum Lord Apartments in the news',through:3};
  match.newsDesk={...initialNewsDesk(),cases:[incident],activeCaseId:incident.id,nextCaseId:2};
  match.seats[0].location='news';
  match.seats[0].minutes=60;
  match.seats[1].home='gated';
  match.seats[1].location='news';
  const authority=await openSeededLan(fixture.room);
  const browser=await openBrowser({confirmTravelDestination:false});
  try {
    const [owner,peer]=await Promise.all(fixture.players.map(token=>connect(browser,authority,fixture,token)));
    const [desk,other]=await Promise.all([owner,peer].map(page=>visit(page,'Main Street','Cry Blame Compensate News')));
    const correction=desk.locator('[data-news-action="cbcCorrection"]');
    const submit=desk.locator('[data-news-submit="cbcCorrection"]');
    assert.equal(await correction.innerText(),'Demand a Correction');
    assert.equal(await submit.innerText(),'Demand correction · 1h');
    assert.equal(await other.locator('[data-news-action="cbcCorrection"]').count(),0);
    await correction.click();
    const details=desk.locator('.press-desk-inspector');
    await details.getByText(/CBC could shorten coverage of Slum Lord Apartments or make it last longer/).waitFor();
    await btn(details,'Close item details').click();
    assert(await correction.evaluate(node=>node===document.activeElement));
    const before=(await session(owner)).player;
    const response=owner.waitForResponse(reply=>new URL(reply.url()).pathname==='/api/action' &&
      reply.request().postDataJSON()?.command?.type==='cbcCorrection');
    await submit.click();
    const reply=await response;
    const applied=await reply.json();
    assert(applied.receipt.ok,applied.receipt.message);
    const after=applied.snapshot.player;
    assert.equal(before.minutes,60);
    assert.deepEqual([after.cash,after.minutes,after.phase],[before.cash,0,'playing']);
    const result=desk.locator('.press-desk-inspector.result');
    await result.getByRole('heading',{name:'Demand a Correction',exact:true}).waitFor();
    await result.getByText(/Coverage of Slum Lord Apartments was (shortened|extended) by one week/).waitFor();
    assert.equal(await other.locator('.press-desk-inspector.result').count(),0);
    const replay=await owner.request.post('/api/action',{headers:{Origin:authority.baseURL},data:reply.request().postDataJSON()});
    assert.deepEqual((await replay.json()).receipt,applied.receipt);
    assert.equal((await session(owner)).player.minutes,after.minutes);
    assert.equal(await correction.count(),0);
    await btn(result,'Close action result').click();
    await result.waitFor({state:'hidden'});
    assert(await desk.isVisible());
    assert.equal((await session(owner)).player.phase,'playing');
    const leaving=owner.waitForResponse(response=>new URL(response.url()).pathname==='/api/action' &&
      response.request().postDataJSON()?.command?.type==='closeVenue');
    await btn(desk,'Close venue').click();
    const closed=await (await leaving).json();
    assert.equal(closed.receipt.settled,true);
    await desk.waitFor({state:'hidden'});
    assert.equal((await session(owner)).player.phase,'finished');
  } finally {
    await browser.close();
    await authority.close();
  }
});
