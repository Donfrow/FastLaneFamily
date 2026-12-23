import assert from 'node:assert/strict';
import test from 'node:test';
import {closeWeeklyUpdates,openBrowser} from './browser.mjs';

const entry = process.env.FASTLANE_LAN_URL;
const names = ['Device Cedar','Device Maple','Device Juniper'];
const button = (scope,name) => scope.getByRole('button',{name,exact:true});
const cast = page => page.frameLocator('iframe[data-turn-cast]');
const hud = scope => scope.locator('.hud.private');

async function session(page) {
  const reply = await page.request.get('/api/session');
  assert(reply.ok());
  return (await reply.json()).snapshot;
}

async function join(page,code,name) {
  await page.goto('/network');
  await page.getByLabel('Room code',{exact:true}).fill(code);
  await button(page,'Find room').click();
  await page.getByRole('textbox',{name:'Player name',exact:true}).fill(name);
  await button(page,'Join room').click();
}

async function create(page,hidden) {
  await page.goto('/');
  await page.getByRole('link',{name:'Take Turns with Different Devices',exact:true}).click();
  await button(page,'With a TV').waitFor();
  await button(page,'Without a TV').click();
  await page.getByRole('heading',{name:'Take turns without a TV',exact:true}).waitFor();
  await button(page,'Player capacity').tap();
  const capacity = page.locator('.touch-select-options');
  assert.deepEqual(await capacity.getByRole('button').allTextContents(),['2','3','4','5','6']);
  await button(capacity,hidden ? '2' : '3').tap();
  await page.getByRole('textbox',{name:'Player name',exact:true}).fill(names[0]);
  const privacy = page.getByRole('checkbox',{name:'Hide player turns',exact:true});
  assert.equal(await privacy.isChecked(),false);
  if (hidden) await privacy.check();
  const created = page.waitForResponse(response => new URL(response.url()).pathname === '/api/rooms');
  await button(page,'Create room').click();
  const result = await created;
  assert.equal(result.status(),201);
  const {snapshot} = await result.json();
  assert.equal(snapshot.mode,'device-turns');
  assert.equal(snapshot.hidePlayerTurns,hidden);
  assert.equal(snapshot.role,'player');
  assert.equal(snapshot.seat,1);
  assert.equal(snapshot.manager,true);
  return snapshot.code;
}

async function active(page,name) {
  const end = button(page,'End Week');
  await closeWeeklyUpdates(page);
  const next = button(page.locator('.newspaper-reader'),'Close newspaper');
  if (await next.isVisible()) await next.click();
  await hud(page).getByText(name,{exact:true}).waitFor();
  await end.waitFor();
}

async function waiting(page,name,hidden) {
  await page.getByText(`${name} is playing their turn.`,{exact:true}).waitFor();
  assert.equal(await page.locator('.map-frame, .hud.private, iframe[data-turn-cast]').count(),0);
  assert.equal(await button(page,'Watch turn').count(),hidden ? 0 : 1);
}

test('players share turns without a TV, opt in to watch and keep creator management after handoff',{
  timeout:70_000,skip:!entry && 'Set FASTLANE_LAN_URL to a running game',
},async() => {
  const browser = await openBrowser();
  try {
    const baseURL = new URL(entry).origin;
    const options = {baseURL,ignoreHTTPSErrors:true,viewport:{width:1024,height:768},isMobile:true,hasTouch:true};
    const [first,second,third] = await Promise.all(names.map(() => browser.newPage(options)));
    const code = await create(first,false);
    await join(second,code,names[1]);
    await join(third,code,names[2]);
    for (const name of names) await first.getByText(name,{exact:false}).first().waitFor();
    assert.equal((await session(second)).seat,2);
    assert.equal((await session(third)).seat,3);
    await button(first,'Start game').click();
    await active(first,names[0]);
    await waiting(second,names[0],false);
    await waiting(third,names[0],false);
    assert(await first.evaluate(() => matchMedia('(pointer: coarse)').matches));
    assert.equal(await first.locator('.map-clocks').count(),1);
    assert.equal(await first.locator('.hud + .map-clocks').count(),1,'Landscape touch tablet uses the dock');

    await button(third,'Watch turn').click();
    await hud(cast(third)).getByText(names[0],{exact:true}).waitFor();
    assert.equal(await cast(third).locator('#board').getAttribute('inert'),'');
    assert.equal(await cast(third).locator('.map-clocks').count(),1);
    assert.equal(await cast(third).locator('.hud + .map-clocks').count(),1);
    const request = await third.request.post('/api/action',{
      headers:{Origin:baseURL},
      data:{command:{type:'endWeek',id:'watch-does-not-act',seat:(await session(third)).seat,week:1}},
    });
    assert(!request.ok() || (await request.json()).receipt.ok === false);
    await button(third,'Stop watching').click();
    await waiting(third,names[0],false);

    await button(first,'End Week').click();
    await active(second,names[1]);
    await button(first,'Room controls').click();
    const manager = first.getByRole('dialog',{name:'Room controls',exact:true});
    await button(manager,`Kick player ${names[1]}`).waitFor();
    await button(manager,`Kick player ${names[2]}`).waitFor();
    await button(manager,'Close room controls').click();
    await button(second,'End Week').click();
    await active(third,names[2]);
    await button(third,'End Week').click();
    await active(first,names[0]);
    assert.equal((await session(first)).game.week,2);
  } finally {
    await browser.close();
  }
});

test('hidden device turns show whose turn it is without mounting a board or offering Watch',{
  timeout:40_000,skip:!entry && 'Set FASTLANE_LAN_URL to a running game',
},async() => {
  const browser = await openBrowser();
  try {
    const options = {baseURL:new URL(entry).origin,ignoreHTTPSErrors:true,viewport:{width:430,height:800},isMobile:true,hasTouch:true};
    const [first,second] = await Promise.all([browser.newPage(options),browser.newPage(options)]);
    const code = await create(first,true);
    await join(second,code,names[1]);
    await button(first,'Start game').click();
    await active(first,names[0]);
    assert.deepEqual(await first.locator('[data-pawn]').evaluateAll(pawns => pawns.map(pawn => pawn.dataset.pawn)),['1']);
    await waiting(second,names[0],true);
    const hidden = await session(second);
    assert.equal(hidden.player,null);
    assert.deepEqual(Object.keys(hidden.game).sort(),['active','phase','week','winners']);
    await button(first,'End Week').click();
    await active(second,names[1]);
    await waiting(first,names[1],true);
    await button(first,'Room controls').click();
    await button(first.getByRole('dialog',{name:'Room controls',exact:true}),`Kick player ${names[1]}`).waitFor();
  } finally {
    await browser.close();
  }
});
