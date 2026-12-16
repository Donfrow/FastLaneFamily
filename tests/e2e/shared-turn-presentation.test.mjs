import assert from 'node:assert/strict';
import test from 'node:test';
import {openBrowser} from './browser.mjs';

const lan = process.env.FASTLANE_LAN_URL;
const local = process.env.FASTLANE_WEB_URL ?? lan ?? 'http://127.0.0.1:5173/';
const button = (scope,name) => scope.getByRole('button',{name,exact:true});
const phonePortrait = {width:390,height:844};
const phoneLandscape = {width:844,height:390};
const shortPhoneLandscape = {width:568,height:320};
const tabletLandscape = {width:1024,height:768};
const largeTabletLandscape = {width:1180,height:820};
const desktop = {width:1366,height:768};
const venue = (page,name) => page.getByRole('region',{name:`${name} venue`,exact:true});
const homeName = 'Slum Lord Apartments';
const parkName = 'West End Park';

async function clocks(page,docked) {
  const clock = page.locator('.map-clocks');
  await clock.waitFor();
  assert.equal(await clock.count(),1);
  const position = page.locator(docked ? '.hud + .map-clocks' : '.map-shell > .map-clocks');
  await position.waitFor();
  await clock.getByText('Time',{exact:true}).waitFor();
  const labels = await clock.locator('progress').evaluateAll(bars => bars.map(bar => bar.getAttribute('aria-label')));
  assert.equal(labels.filter(label => label === 'Time used this week').length,1);
  if (docked) {
    const box = await clock.boundingBox();
    const hud = await page.locator('.hud').boundingBox();
    const map = await page.locator('.map-frame').boundingBox();
    assert(box.y >= hud.y+hud.height-1);
    assert(box.y+box.height <= map.y+1);
  }
}

async function startLocal(page) {
  await page.goto(local);
  await button(page,'Play on one screen').click();
  await page.getByRole('textbox',{name:'Player 1',exact:true}).fill('Layout Cedar');
  await page.getByRole('textbox',{name:'Player 2',exact:true}).fill('Layout Maple');
  await button(page,'Start game').click();
  await button(page,'Ready').click();
}

async function travel(page,name,direction) {
  await button(page,name).tap();
  const review = page.getByRole('dialog',{name:'Travel review',exact:true});
  await review.getByRole('radio',{name:'Walk',exact:true}).check();
  await button(review,'Confirm trip').tap();
  if (direction) {
    await page.waitForFunction(({name,direction}) => {
      const transit = document.querySelector('.transit');
      const pawn = document.querySelector('[data-pawn="1"]');
      const sprite = pawn?.querySelector('.portrait-pawn');
      if (!transit?.textContent.includes(name) || pawn.dataset.facing !== direction || !sprite) return false;
      const transform = getComputedStyle(sprite).transform;
      return Math.sign(new DOMMatrixReadOnly(transform === 'none' ? undefined : transform).a) ===
        (direction === 'left' ? -1 : 1);
    },{name,direction},{timeout:5_000});
  }
  const panel = venue(page,name);
  await panel.waitFor();
  return panel;
}

async function centered(page,panel,size) {
  await page.setViewportSize(size);
  await page.waitForFunction(({width,height}) => innerWidth === width && innerHeight === height,size);
  const [outer,header,footer,window] = await Promise.all([
    page.locator('.map-viewport').boundingBox(),
    page.locator('.map-header').boundingBox(),
    page.locator('.map-end-actions').boundingBox(),
    panel.boundingBox(),
  ]);
  assert(window.x >= outer.x-1 && window.y >= outer.y-1);
  assert(window.x+window.width <= outer.x+outer.width+1);
  assert(window.y+window.height <= outer.y+outer.height+1);
  assert(Math.abs(window.x+window.width/2-outer.x-outer.width/2) <= 4,'The window stays horizontally centered');
  const playfieldTop = header.y+header.height;
  const playfieldBottom = footer.y;
  if (size.height > 360) {
    assert(window.y >= playfieldTop-1 && window.y+window.height <= playfieldBottom+1);
  } else {
    const end = await button(page,'End Week').boundingBox();
    assert(window.x+window.width <= end.x+1 || window.y+window.height <= end.y+1,'End Week stays exposed');
    await button(panel,'Eat From Garbage').tap({trial:true});
  }
  assert(Math.abs(window.y+window.height/2-outer.y-outer.height/2) <= 8,
    `The window stays vertically centered at ${size.width}×${size.height} (${JSON.stringify({window,outer})})`);
  await button(panel,'Close venue').waitFor();
}

test('touch layouts dock one clock and center park and apartment windows while pawns face each direction',{
  timeout:60_000,
},async() => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({viewport:largeTabletLandscape,isMobile:true,hasTouch:true,ignoreHTTPSErrors:true});
    page.setDefaultTimeout(8_000);
    await startLocal(page);
    await clocks(page,true);
    await page.getByRole('combobox',{name:'Map view',exact:true}).selectOption({label:'West End'});
    const shop = await travel(page,'Dollarish','right');
    await button(shop,'Close venue').tap();
    const home = await travel(page,homeName,'left');
    for (const size of [tabletLandscape,phoneLandscape,shortPhoneLandscape,phonePortrait]) await centered(page,home,size);
    await button(home,'Close venue').tap();
    await home.waitFor({state:'hidden'});
    const park = await travel(page,parkName);
    for (const size of [phonePortrait,shortPhoneLandscape,phoneLandscape,tabletLandscape]) await centered(page,park,size);
    await button(park,'Close venue').tap();
    await park.waitFor({state:'hidden'});
    await clocks(page,true);

    const wide = await browser.newPage({viewport:desktop,ignoreHTTPSErrors:true});
    await startLocal(wide);
    await clocks(wide,false);
  } finally {
    await browser.close();
  }
});

test('legacy two-browser and simultaneous controllers share the same touch and desktop clocks',{
  timeout:45_000,skip:!lan && 'Set FASTLANE_LAN_URL to a running game',
},async() => {
  const browser = await openBrowser();
  try {
    const baseURL = new URL(lan).origin;
    const compact = {baseURL,ignoreHTTPSErrors:true,viewport:tabletLandscape,isMobile:true,hasTouch:true};
    const wide = {baseURL,ignoreHTTPSErrors:true,viewport:desktop};
    const post = async (page,path,data,status) => {
      const response = await page.request.post(path,{data,headers:{Origin:baseURL}});
      assert.equal(response.status(),status);
      return (await response.json()).snapshot;
    };
    const [legacy,other,host,sim] = await Promise.all([compact,wide,wide,compact].map(options => browser.newPage(options)));
    const old = await post(legacy,'/api/rooms',{mode:'turn-based',name:'Old Cedar'},201);
    await post(other,'/api/join',{code:old.code,name:'Old Maple'},201);
    await post(legacy,'/api/host/start',{},200);
    await Promise.all([legacy.goto('/network'),other.goto('/network')]);
    await clocks(legacy,true);
    await button(legacy,'End Week').click();
    await clocks(other,false);

    const together = await post(host,'/api/rooms',{mode:'simultaneous',capacity:1},201);
    await post(sim,'/api/join',{code:together.code,name:'Sync Cedar'},201);
    await post(host,'/api/host/start',{},200);
    await sim.goto('/network');
    await clocks(sim,true);
  } finally {
    await browser.close();
  }
});
