import assert from 'node:assert/strict';
import test from 'node:test';
import {openBrowser} from './browser.mjs';

const origin=process.env.FASTLANE_LAN_URL;
const options={timeout:55_000,skip:!origin && 'Set FASTLANE_LAN_URL to the compiled authority'};
const connectMessage='Connecting to the host room…';
const authorizeMessage='Open the TV display from the host controls.';
const button=(scope,name)=>scope.getByRole('button',{name,exact:true});
const publicStatus=page=>page.locator('.room-banner[role="status"]');

async function withBrowser(run) {
  const browser=await openBrowser();
  try {
    const baseURL=new URL(origin).origin;
    const make=()=>browser.newPage({baseURL,ignoreHTTPSErrors:true,viewport:{width:1280,height:720},reducedMotion:'reduce'});
    await run(make,{Origin:baseURL});
  } finally {await browser.close();}
}

async function withTv(run) {
  await withBrowser(async(make,headers)=>{
    const [host,driver,tv]=await Promise.all([make(),make(),make()]);
    const driverName='Wave TV Driver';
    const created=await host.request.post('/api/rooms',{headers,data:{mode:'simultaneous',capacity:1,seed:42}});
    assert.equal(created.status(),201);
    const {snapshot:{code}}=await created.json();
    const joined=await driver.request.post('/api/join',{headers,data:{code,name:driverName}});
    assert.equal(joined.status(),201);
    async function grant() {
      const issued=await host.request.post('/api/host/display',{headers,data:{}});
      assert.equal(issued.status(),200);
      const cookies=(await host.context().cookies()).filter(cookie=>cookie.name==='flf_display');
      assert.equal(cookies.length,1);
      return cookies;
    }
    try {
      await tv.context().addCookies(await grant());
      await driver.goto('/network');
      await host.goto('/network');
      await button(host,'Start game').click();
      await button(driver,'End Week').waitFor();
      await run({host,driver,tv,driverName,code,grant});
    } finally {
      const kick=button(host,'Kick player '+driverName);
      if (await kick.isVisible()) {
        await kick.click();
        await button(host,'Confirm kick').click();
        await kick.waitFor({state:'hidden'});
      }
    }
  });
}

async function go(tv,code) {
  await tv.goto('/display');
  await tv.getByRole('heading',{name:`Room ${code}`,exact:true}).waitFor();
}

async function trip(driver) {
  await driver.getByRole('combobox',{name:'Map view'}).selectOption({label:'City Map'});
  await button(driver,'Fulfillment Centre #4').click();
  const review=driver.getByRole('dialog',{name:'Travel review',exact:true});
  await review.getByRole('radio',{name:'Walk',exact:true}).check();
  await button(review,'Confirm trip').click();
}

function replies(tv,status) {
  return tv.waitForResponse(reply=>new URL(reply.url()).pathname==='/api/display' && reply.status()===status);
}

test('E041 repeated unauthorized polling preserves the same neutral status and map nodes',options,async()=>{
  await withBrowser(async(make)=>{
    const tv=await make();
    try {
      await tv.goto('/display');
      await publicStatus(tv).getByText(authorizeMessage,{exact:true}).waitFor();
      const banner=await publicStatus(tv).elementHandle();
      const map=await tv.locator('.map-frame').elementHandle();
      for (let i=0;i<3;i++) await replies(tv,401);
      assert(await banner.evaluate(node=>node.isConnected));
      assert(await map.evaluate(node=>node.isConnected));
      assert.equal(await tv.locator('.room-roster').count(),0);
      assert.equal(await tv.locator('.public-travel-announcer').count(),0);
    } finally {await tv.close();}
  });
});

test('E042 cold TV request failures keep a single connecting status before a genuine authorized snapshot',options,async()=>{
  await withTv(async({tv,code})=>{
    let requests=0;
    let allow=false;
    await tv.route('**/api/display',route=>{
      requests++;
      return allow ? route.continue() : route.abort('failed');
    });
    await tv.goto('/display');
    await publicStatus(tv).getByText(connectMessage,{exact:true}).waitFor();
    const status=await publicStatus(tv).elementHandle();
    await tv.waitForEvent('requestfailed',{predicate:request=>new URL(request.url()).pathname==='/api/display'});
    assert(await status.evaluate(node=>node.isConnected));
    assert(requests>=2);
    allow=true;
    await tv.getByRole('heading',{name:`Room ${code}`,exact:true}).waitFor();
    await tv.locator('[data-public-seat-status]').getByText('Connected',{exact:true}).waitFor();
    assert.equal(await publicStatus(tv).count(),0);
  });
});

test('E043 the clean display announces one authoritative departure and arrival per observed route',options,async()=>{
  await withTv(async({tv,driver,driverName,code})=>{
    await go(tv,code);
    const region=tv.locator('.public-travel-announcer');
    await region.waitFor({state:'attached'});
    await region.evaluate(node=>{
      window.travelSpeech=[];
      new MutationObserver(()=>window.travelSpeech.push(node.textContent.trim())).observe(node,{childList:true});
    });
    await trip(driver);
    await region.getByText(`${driverName} is traveling.`,{exact:true}).waitFor({state:'attached'});
    await region.getByText(`${driverName} finished traveling.`,{exact:true}).waitFor({state:'attached'});
    await replies(tv,200);
    await replies(tv,200);
    assert.deepEqual(await tv.evaluate(()=>window.travelSpeech),[`${driverName} is traveling.`,`${driverName} finished traveling.`]);
    assert.equal(await tv.locator('.hud').count(),0);
  });
});

test('E044 a transient failure after revocation never resurrects the previous roster',options,async()=>{
  await withTv(async({tv,code,grant})=>{
    await go(tv,code);
    const replacement=await grant();
    await publicStatus(tv).getByText(authorizeMessage,{exact:true}).waitFor();
    let allow=false;
    await tv.route('**/api/display',route=>allow ? route.continue() : route.fulfill({status:503,json:{error:'Temporary'}}));
    await publicStatus(tv).getByText(connectMessage,{exact:true}).waitFor();
    await replies(tv,503);
    assert.equal(await tv.locator('.room-roster').count(),0);
    assert.equal(await tv.locator('[data-pawn]').count(),0);
    assert.equal(await tv.locator('.public-travel-announcer').count(),0);
    await tv.context().addCookies(replacement);
    allow=true;
    await tv.getByRole('heading',{name:`Room ${code}`,exact:true}).waitFor();
    await tv.locator('.room-roster [data-seat="1"]').waitFor();
    assert.equal((await tv.request.get('/api/session')).status(),401);
  });
});

test('E045 returning through browser history fetches public travel settled away from the TV page',options,async()=>{
  await withTv(async({tv,driver,code})=>{
    await go(tv,code);
    const initial=await tv.locator('[data-public-location]').textContent();
    assert.match(initial,/Slum Lord/);
    await tv.goto('/');
    await button(tv,'Play on one screen').waitFor();
    await trip(driver);
    await driver.getByRole('region',{name:'Fulfillment Centre #4 venue',exact:true}).waitFor();
    await tv.goBack();
    await tv.getByRole('heading',{name:`Room ${code}`,exact:true}).waitFor();
    await tv.locator('[data-public-location]').getByText('Fulfillment #4',{exact:true}).waitFor();
    assert.equal(await tv.getByRole('button').count(),0);
    await tv.goForward();
    await button(tv,'Play on one screen').waitFor();
    assert.equal(await tv.locator('.room-roster').count(),0);
  });
});
