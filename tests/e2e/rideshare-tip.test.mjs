import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openBrowser } from './browser.mjs';

const localUrl = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const networkUrl = process.env.FASTLANE_LAN_URL;
const options = { viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce', ignoreHTTPSErrors: true };
const button = (scope,name) => scope.getByRole('button',{name,exact:true});
const dialog = (page,name) => page.getByRole('dialog',{name,exact:true});

async function missPickup(page) {
  await page.getByRole('combobox',{name:'Map view'}).selectOption({label:'West End'});
  await button(page,'Dollarish').click();
  const review = dialog(page,'Travel review');
  await review.getByRole('radio',{name:'Rideshare',exact:true}).check();
  await review.getByText('$6.60',{exact:true}).waitFor();
  await review.locator('select[name="rideshare-tip"]').selectOption('0');
  await review.getByText(/75% pickup chance/).waitFor();
  await review.getByText('$6.00',{exact:true}).waitFor();
  await button(review,'Confirm trip').click();
  const missed = dialog(page,'Your ride never showed up');
  await missed.getByText(/No driver accepted/).waitFor();
  const illustration = missed.getByRole('img',{name:'A dark silhouette waits beside an empty curb at dusk'});
  await illustration.waitFor();
  await page.waitForFunction(() => {
    const image = document.querySelector('.missed-rideshare-notice img');
    return image?.complete && image.naturalWidth > 0;
  });
  assert.match(await missed.innerText(),/30 minutes/);
  assert.match(await page.locator('.hud').innerText(),/\$2,?000\.00/);
  return {missed,review};
}

test('Shared-device riders can dismiss a missed pickup and choose another travel mode', {timeout:45000}, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage(options);
    page.setDefaultTimeout(12000);
    await page.goto(localUrl);
    await button(page,'Play on one screen').click();
    await page.getByLabel('Town seed',{exact:true}).fill('5');
    await page.getByLabel('Player 1',{exact:true}).fill('First Rider');
    await page.getByLabel('Player 2',{exact:true}).fill('Second Rider');
    await button(page,'Start game').click();
    await button(page,'Ready').click();
    const {missed,review} = await missPickup(page);
    await page.setViewportSize({width:390,height:844});
    await missed.getByRole('img').waitFor();
    await button(missed,'Choose another travel mode').click();
    assert.equal(await review.getByRole('radio',{name:'Walk',exact:true}).isChecked(),true);
    await button(review,'Cancel').click();
    await review.waitFor({state:'hidden'});
  } finally {
    await browser.close();
  }
});

for (const mode of ['simultaneous','turn-based','turn-cast','device-turns']) {
  test(`Rideshare tips and missed-pickup retry work in ${mode} rooms`,{timeout:45000,skip:!networkUrl},async () => {
    const origin = new URL(networkUrl).origin;
    const browser = await openBrowser();
    const post = async (page,path,data,status) => {
      const response = await page.request.post(origin+path,{headers:{Origin:origin},data});
      assert.equal(response.status(),status,await response.text());
      return response.json();
    };
    try {
      const [creator,peer] = await Promise.all([browser.newPage(options),browser.newPage(options)]);
      const {snapshot:room} = await post(creator,'/api/rooms',{mode,capacity:2,name:'First Rider',seed:5},201);
      const rider = room.role === 'player' ? creator : await browser.newPage(options);
      if (rider !== creator) await post(rider,'/api/join',{code:room.code,name:'First Rider'},201);
      await post(peer,'/api/join',{code:room.code,name:'Second Rider'},201);
      await post(creator,'/api/host/start',{},200);
      rider.setDefaultTimeout(12000);
      await rider.goto(origin+'/network');
      await button(rider,'End Week').waitFor();
      const {missed,review} = await missPickup(rider);
      const session = async () => (await (await rider.request.get(origin+'/api/session')).json()).snapshot.player;
      const waited = await session();
      assert.equal(waited.location,'slum');
      assert.equal(waited.cash,200000);
      assert.equal(waited.minutes,3570);
      await button(missed,'Retry with 10% tip').click();
      await review.getByText('$6.60',{exact:true}).waitFor();
      await button(review,'Confirm trip').click();
      await rider.getByRole('region',{name:'Dollarish venue',exact:true}).waitFor();
      const arrived = await session();
      assert.equal(arrived.location,'dollar');
      assert.equal(arrived.cash,199340);
    } finally {
      await browser.close();
    }
  });
}
