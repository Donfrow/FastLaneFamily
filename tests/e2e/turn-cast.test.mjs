import assert from 'node:assert/strict';
import test from 'node:test';
import {openBrowser} from './browser.mjs';

const entry = process.env.FASTLANE_LAN_URL;
const button = (scope,name) => scope.getByRole('button',{name,exact:typeof name === 'string'});
const mirror = page => page.frameLocator('iframe[data-turn-cast]');
const hud = scope => scope.locator('.hud.private');
const modes = {name:'Take Turns with Different Devices',exact:true};
const names = ['Cast Cedar','Cast Maple'];

function castPackets(page) {
  const received = [];
  page.on('websocket',socket => {
    if (new URL(socket.url()).pathname !== '/live') return;
    socket.on('framereceived',({payload}) => {
      const packet = JSON.parse(String(payload));
      if (packet.type === 'cast' && packet.frame) received.push(packet.frame);
    });
  });
  return received;
}

async function active(page,name) {
  const start = button(page,'Start Week');
  const end = button(page,'End Week');
  await start.or(end).first().waitFor();
  if (await start.isVisible()) await start.click();
  await end.waitFor();
  await hud(page).getByText(name,{exact:true}).waitFor();
}

async function waiting(page,name) {
  await page.getByText(`${name} is playing their turn.`,{exact:true}).waitFor();
  assert.equal(await hud(page).count(),0);
  assert.equal(await page.locator('.map-frame').count(),0,'The waiting screen does not show the active board');
  assert.equal(await page.locator('iframe[data-turn-cast]').count(),0);
}

async function watched(page,name) {
  await hud(mirror(page)).getByText(name,{exact:true}).waitFor();
  assert.equal(await hud(mirror(page)).getByText(names.find(player => player !== name),{exact:true}).count(),0);
}

test('the TV mirrors the active controller and waiting players choose whether to watch', {
  timeout:110_000,skip:!entry && 'Set FASTLANE_LAN_URL to a running FastLaneFamily server',
},async () => {
  const browser = await openBrowser();
  try {
    const baseURL = new URL(entry).origin;
    const options = {baseURL,ignoreHTTPSErrors:true};
    const host = await browser.newPage({...options,viewport:{width:1366,height:768}});
    const one = await browser.newPage({...options,viewport:{width:430,height:800},isMobile:true,hasTouch:true});
    const two = await browser.newPage({...options,viewport:{width:600,height:800},isMobile:true,hasTouch:true});
    const packets = castPackets(two);
    const post = (page,path,data) => page.request.post(path,{data,headers:{Origin:baseURL}});

    await host.goto('/');
    await host.getByRole('link',modes).click();
    await button(host,'Without a TV').waitFor();
    await button(host,'With a TV').click();
    const creation = host.waitForResponse(response => new URL(response.url()).pathname === '/api/rooms');
    await button(host,'Create room').click();
    const {snapshot:room} = await (await creation).json();
    assert.equal(room.mode,'turn-cast');
    assert.equal(room.role,'host');
    assert.equal((await post(host,'/api/host/start',{})).status(),409);

    for (const [page,name] of [[one,names[0]],[two,names[1]]]) {
      await page.goto('/network');
      await page.getByLabel('Room code',{exact:true}).fill(room.code);
      await button(page,'Find room').click();
      await page.getByLabel('Player name',{exact:true}).fill(name);
      await button(page,'Join room').click();
      await page.getByText('Waiting for host to start',{exact:true}).waitFor();
    }

    await button(host,'Enable TV display').click();
    const openDisplay = host.context().waitForEvent('page');
    await host.getByRole('link',{name:'Open TV display',exact:true}).click();
    const tv = await openDisplay;
    await tv.getByRole('heading',{name:`Room ${room.code}`,exact:true}).waitFor();
    await button(host,'Start game').click();
    await active(one,names[0]);
    await waiting(two,names[0]);
    await watched(host,names[0]);
    await watched(tv,names[0]);
    assert.deepEqual(packets,[],'Opt-out seat receives no active presentation packets');

    const narrowControls = '(max-width: 720px), (max-height: 520px)';
    assert(await one.evaluate(query => matchMedia(query).matches,narrowControls));
    assert(!await hud(mirror(tv)).evaluate((element,query) =>
      element.ownerDocument.defaultView.matchMedia(query).matches,narrowControls));
    const tvMap = mirror(tv).locator('.map-frame');
    assert.match(await tvMap.evaluate(element => getComputedStyle(element).backgroundImage),/\/assets\/[^"]+\.png/);
    assert.equal(await mirror(tv).locator('#board').getAttribute('inert'),'');
    const playerBarSize = await hud(one).evaluate(element => parseFloat(getComputedStyle(element).fontSize));
    const tvBarSize = await hud(mirror(tv)).evaluate(element => parseFloat(getComputedStyle(element).fontSize));
    assert(tvBarSize > playerBarSize,'The TV uses desktop typography for a phone controller');
    assert.equal(await one.locator('.map-clocks').count(),1);
    assert.equal(await one.locator('.hud + .map-clocks').count(),1);
    assert.equal(await mirror(tv).locator('.map-clocks').count(),1);
    assert.equal(await mirror(tv).locator('.map-shell > .map-clocks').count(),1);

    const denyHost = await post(host,'/api/action',{command:{id:'host-attempt',type:'endWeek',seat:1,week:1}});
    assert.equal(denyHost.status(),403);
    const denyInactive = await post(two,'/api/action',{command:{id:'waiting-attempt',type:'endWeek',seat:2,week:1}});
    assert(!denyInactive.ok() || (await denyInactive.json()).receipt.ok === false);

    await button(two,'Watch turn').click();
    await watched(two,names[0]);
    assert(packets.some(frame => frame.seat === 1));
    assert(await hud(mirror(two)).evaluate((element,query) =>
      element.ownerDocument.defaultView.matchMedia(query).matches,narrowControls));
    const beforeWatchClick = await two.request.get('/api/session').then(response => response.json());
    const mirroredEndWeek = mirror(two).locator('[data-action="end"]');
    const box = await mirroredEndWeek.boundingBox();
    assert(box,'The cast still displays the active player’s End Week control');
    await two.mouse.click(box.x+box.width/2,box.y+box.height/2);
    const afterWatchClick = await two.request.get('/api/session').then(response => response.json());
    assert.equal(afterWatchClick.snapshot.game.active,beforeWatchClick.snapshot.game.active);

    await one.getByRole('combobox',{name:'Map view',exact:true}).selectOption({label:'Main Street'});
    await button(one,'Poutine Palace').click();
    const review = page => mirror(page).locator('[aria-label="Travel review"]');
    await Promise.all([host,tv,two].map(page => review(page).waitFor()));
    const trip = one.getByRole('dialog',{name:'Travel review',exact:true});
    await trip.getByRole('radio',{name:'Walk',exact:true}).check();
    await button(trip,'Confirm trip').click();
    await Promise.all([host,tv,two].map(page =>
      mirror(page).getByText('Traveling to Poutine Palace',{exact: false}).first().waitFor()));
    const venueLabel = '[aria-label="Poutine Palace venue"]';
    const venue = one.locator(venueLabel);
    await venue.waitFor();
    await Promise.all([host,tv,two].map(page => mirror(page).locator(venueLabel).waitFor()));
    const background = mirror(tv).locator(`${venueLabel} .portrait-background`);
    await background.evaluate(image => image.decode());
    assert(await background.evaluate(image => image.naturalWidth > 0));
    const dismiss = button(venue,'Dismiss greeting');
    if (await dismiss.isVisible()) await dismiss.click();
    await button(venue,/^Garden Salad Poutine/).click();
    for (const page of [host,tv,two]) {
      await mirror(page).locator(`${venueLabel} .item-art[alt="Garden Salad Poutine"]`).waitFor();
    }
    await button(venue,/^Buy Garden Salad Poutine/).click();
    for (const page of [host,tv,two]) {
      await mirror(page).getByText(/Bought Garden Salad Poutine for \$19\.00/).first().waitFor();
    }

    await button(two,'Stop watching').click();
    await waiting(two,names[0]);
    const afterOptOut = packets.length;
    await button(venue,'Close venue').click();
    await mirror(host).locator(venueLabel).waitFor({state:'hidden'});
    assert.equal(packets.length,afterOptOut,'Opting out stops subsequent cast updates');

    await one.getByRole('combobox',{name:'Map view',exact:true}).selectOption({label:'Campus & Civic'});
    await button(one,'Bovine University').click();
    await button(trip,'Confirm trip').click();
    const campus = one.getByRole('region',{name:'Bovine University venue',exact:true});
    await button(campus,'Technology').click();
    await button(campus,'Show education tree').click();
    const tree = mirror(tv).locator('canvas.course-links:not([hidden])');
    await tree.waitFor();
    assert(await tree.evaluate(canvas => canvas.width > 0 && canvas.height > 0 &&
      canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data.some((alpha,index) => index % 4 === 3 && alpha > 0)),
    'The TV redraws prerequisite lines for its own venue layout');
    await button(campus,'Close venue').click();

    await button(one,'End Week').click();
    await waiting(one,names[1]);
    await active(two,names[1]);
    await watched(host,names[1]);
    await watched(tv,names[1]);
    assert.equal(await mirror(tv).locator(venueLabel).count(),0,'A handoff clears the previous venue');

    await two.reload();
    await active(two,names[1]);
    await watched(tv,names[1]);
    await button(two,'End Week').click();
    await active(one,names[0]);
    await watched(tv,names[0]);
    await waiting(two,names[0]);
    assert.equal((await (await one.request.get('/api/session')).json()).snapshot.game.week,2);
  } finally {
    await browser.close();
  }
});
