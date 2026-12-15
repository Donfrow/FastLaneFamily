import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { openBrowser } from './browser.mjs';

const entry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const readJson = async path => JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8'));
const town = await readJson('../../packages/game-core/town-data.json');
const registry = await readJson('../fixtures/v1-registry.json');
const venues = new Map(town.locations.map(location => [location.id, {
  name: location.name, district: town.districts.find(district => district.id === location.district).name,
}]));
const items = new Map(registry.storeItems.filter(item => item.id !== 'cbc-newspaper').map(item => [item.id, item]));
const first = 'QA Retail Cedar';
const second = 'QA Retail Maple';
const btn = (scope, name) => scope.getByRole('button', { name, exact: typeof name === 'string' });
const dlg = (page, name) => page.getByRole('dialog', { name, exact: true });
const stockPreview = shop => shop.locator('.right-rail img.item-art');
const money = dollars => '$' + dollars.toFixed(2);
const sizes = {
  desktop: { width: 1366, height: 768 }, portrait: { width: 390, height: 844 },
  narrow: { width: 320, height: 700 }, landscape: { width: 844, height: 390 },
};

async function see(scope, text) {
  await scope.getByText(text, { exact: typeof text === 'string' }).first().waitFor();
}

async function start(page, { players = 1, cash = '2000', chauffeur = false, seed } = {}) {
  page.setDefaultTimeout(8_000);
  await page.goto(entry);
  await btn(page, 'Play on one screen').click();
  await page.getByRole('combobox', { name: 'Players', exact: true }).selectOption(String(players));
  await page.getByLabel('Starting cash ($)', { exact: true }).fill(cash);
  if (seed !== undefined) await page.getByLabel('Town seed',{exact:true}).fill(String(seed));
  await page.getByLabel('Player 1', { exact: true }).fill(first);
  if (players === 2) await page.getByLabel('Player 2', { exact: true }).fill(second);
  if (chauffeur) await page.getByRole('combobox', { name: 'Starting transport', exact: true }).selectOption('career');
  await btn(page, 'Start game').click();
  await btn(page, 'Ready').click();
}

async function visit(page, id, { pointer = 'click', chauffeur = false, keyboardDestination = false } = {}) {
  const { district, name } = venues.get(id);
  for (const label of ['Dismiss weekend', 'Dismiss hours notice', 'Dismiss housing notice']) {
    const notice = btn(page, label);
    if (await notice.isVisible()) await notice.click();
  }
  await page.getByRole('combobox', { name: 'Map view', exact: true }).selectOption({ label: district });
  const destination = btn(page, name);
  if (keyboardDestination) await destination.press('Enter');
  else await destination[pointer]();
  const shop = page.getByRole('region', { name: name + ' venue', exact: true });
  const travel = dlg(page, 'Travel review');
  await shop.or(travel).first().waitFor();
  if (await travel.isVisible()) {
    if (chauffeur) await travel.getByRole('radio', { name: 'Chauffeur', exact: true }).check();
    await btn(travel, 'Confirm trip')[pointer]();
  }
  await shop.waitFor();
  const greeting = btn(shop, 'Dismiss greeting');
  if (await greeting.isVisible()) await greeting[pointer]();
  return shop;
}

async function close(shop, pointer = 'click') {
  await btn(shop, 'Close venue')[pointer]();
  await shop.waitFor({ state: 'hidden' });
}

async function cash(page) {
  const value = (await page.locator('.hud').innerText()).match(/Cash\s*\$([\d,]+\.\d{2})/);
  assert(value);
  return Math.round(Number(value[1].replaceAll(',', '')) * 100);
}

async function art(page, image, path) {
  await image.evaluate(loaded => loaded.decode());
  const url = new URL(await image.getAttribute('src'),page.url());
  let bytes;
  if (url.protocol === 'data:') {
    assert(url.href.startsWith('data:image/png;base64,'));
    bytes = Buffer.from(url.href.slice('data:image/png;base64,'.length),'base64');
  } else {
    const response = await page.request.get(url.href);
    assert(response.ok());
    bytes = await response.body();
  }
  assert.deepEqual(bytes,await readFile(new URL('../../reference/v1/'+path.replace(/^\.\//,''),import.meta.url)));
}

async function receiptLayout(shop) {
  const receipt = shop.locator('.rail .purchase');
  await receipt.waitFor();
  const layout = await receipt.evaluate(node => {
    const rail = node.closest('.rail');
    const categories = rail.querySelector('nav[aria-label="Categories"]');
    const actions = rail.querySelector('.venue-actions');
    const after = (a, b) => Boolean(a && b && a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    return { afterCategories: after(categories, node), beforeActions: after(node, actions), background: getComputedStyle(node).backgroundColor };
  });
  assert(layout.afterCategories && layout.beforeActions, JSON.stringify(layout));
  assert.match(layout.background, /^rgb\(/, 'Receipt has an opaque background');
  return receipt;
}

async function buy(page, shop, itemId, { pointer = 'click', rotate, checkArt = true } = {}) {
  const item = items.get(itemId);
  await btn(shop, item.category)[pointer]();
  const row = shop.locator('[data-item="' + itemId + '"]');
  const checkout = buyControl(shop,item);
  assert.equal(await checkout.innerText(), money(item.price));
  if (await row.getAttribute('aria-pressed') !== 'true') await row[pointer]();
  assert.equal(await row.getAttribute('aria-pressed'), 'true');
  assert.equal(await row.getByRole('img').count(), 0);
  const image = stockPreview(shop);
  assert.equal(await image.getAttribute('alt'), item.name);
  if (checkArt) await art(page, image, item.artPath);
  const before = await cash(page);
  if (rotate) {
    await page.setViewportSize(rotate);
    assert.equal(await checkout.innerText(), money(item.price));
    assert.equal(await row.getAttribute('aria-pressed'), 'true');
    assert.equal(await image.getAttribute('alt'), item.name);
  }
  await checkout[pointer]();
  assert.equal(await dlg(page, 'Review purchase').count(),0);
  const result = await receiptLayout(shop);
  const receiptName = item.id === 'book-web' ? 'Studied Web Development' : item.name;
  assert((await result.innerText()).includes(receiptName));
  assert((await result.innerText()).includes(money(item.price)));
  assert.equal(await cash(page), before - item.price * 100);
  assert.equal(await image.getAttribute('alt'), item.name, 'Checkout preserves the purchased preview');
}

async function selectProduct(page,shop,item,{pointer = 'click'} = {}) {
  await btn(shop,item.category)[pointer]();
  const row = shop.locator(`[data-item="${item.id}"]`);
  if (await row.getAttribute('aria-pressed') !== 'true') await row[pointer]();
  assert.equal(await row.getAttribute('aria-pressed'),'true');
  assert.equal(await buyControl(shop,item).innerText(),money(item.price));
  const image = stockPreview(shop);
  assert.equal(await image.getAttribute('alt'),item.name);
  await art(page,image,item.artPath);
  return {row,image,details:shop.locator('.item-details')};
}

const buyControl = (shop,item)=>btn(shop,'Buy '+item.name+' for '+money(item.price));
const choices = (shop,item,kind)=>btn(shop,'Choose '+kind+' for '+item.name);

async function choosePackAndBuy(page,shop,item,{select,choice,total,receipt}) {
  await selectProduct(page,shop,item);
  const before = await cash(page);
  if (select) {
    await choices(shop,item,select.includes('quantity') ? 'quantity' : 'grocery pack').click();
    const review = dlg(page,'Review purchase');
    await review.locator(select).selectOption(String(choice));
    await see(review,money(total));
    await btn(review,'Confirm purchase').click();
  } else {
    await buyControl(shop,item).click();
    assert.equal(await dlg(page,'Review purchase').count(),0);
  }
  const result = await receiptLayout(shop);
  assert.match(await result.innerText(),receipt);
  assert.equal(await cash(page),before-Math.round(total*100));
}

test('supermarket food previews and pack receipts preserve exact pantry and cold storage', {timeout:65_000}, async ()=>{
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({viewport:sizes.desktop,ignoreHTTPSErrors:true,reducedMotion:'reduce'});
    await start(page,{chauffeur:true});
    for (const id of ['wally','bulk','south-market']) {
      const shop = await visit(page,id,{chauffeur:true});
      const groceries = registry.storeItems.filter(item=>item.venue===id && ['cold','pantry'].includes(item.kind));
      assert(groceries.length>0,id);
      for (const item of groceries) {
        const {details} = await selectProduct(page,shop,item);
        const storage = item.canned || item.bulkPantry ? /\d+\/\d+ Pantry space/ : /Food Capacity: \d+\/\d+/;
        const count = item.foodWeeks ?? 1;
        const words = await details.innerText();
        assert.match(words,new RegExp(`Covers ${count} weeks?\\b`),item.id);
        assert.match(words,storage,item.id);
      }
      if (id === 'wally') {
        await choosePackAndBuy(page,shop,items.get('wally-box-dinner'),{
          select:'[name="purchase-quantity"]',choice:2,total:32,
          receipt:/Bought 2 × Dinner In a Box for \$32\.00.*Saved 4 meals in cold storage.*4\/2/,
        });
      } else if (id === 'bulk') {
        await choosePackAndBuy(page,shop,items.get('bulk-staples'),{
          total:72,receipt:/\$72\.00.*Stored in your pantry.*Added 4 meals.*4\/4/,
        });
        const peaches = items.get('bulk-peaches');
        const {details} = await selectProduct(page,shop,peaches);
        assert.match(await details.innerText(),/Covers 4 weeks.*4\/4 Pantry space.*Finish your existing bulk pantry pack first/s);
        assert(await buyControl(shop,peaches).isDisabled());
        await choosePackAndBuy(page,shop,items.get('bulk-fruit'),{
          total:54,receipt:/\$54\.00.*Saved 6 meals in cold storage.*10\/2/,
        });
      } else {
        const petFood = items.get('market-cat-food');
        const before = await cash(page);
        const {details} = await selectProduct(page,shop,petFood);
        assert.match(await details.innerText(),/4\/4 Pantry space.*Pantry is full/s);
        assert(await buyControl(shop,petFood).isDisabled());
        assert.equal(await cash(page),before);
        const staples = items.get('market-staples');
        await selectProduct(page,shop,staples);
        await choices(shop,staples,'grocery pack').click();
        const pack = dlg(page,'Review purchase').getByRole('combobox',{name:'Grocery pack'});
        assert.deepEqual(await pack.locator('option').allTextContents(),[
          '1 meal · $12.00','2 meals · $24.00','4 meals · $48.00',
        ]);
        await btn(dlg(page,'Review purchase'),'Cancel').click();
        await choosePackAndBuy(page,shop,staples,{
          select:'[name="purchase-pack"]',choice:4,total:48,
          receipt:/\$48\.00.*Saved 4 meals in cold storage.*14\/2/,
        });
      }
      await close(shop);
    }
  } finally {
    await browser.close();
  }
});

test('electronics and appliance previews survive Settings and rotation at both equipment stores', {timeout:60_000}, async ()=>{
  const browser = await openBrowser({showStatInfo:true});
  try {
    const page = await browser.newPage({viewport:sizes.portrait,hasTouch:true,isMobile:true,ignoreHTTPSErrors:true,reducedMotion:'reduce'});
    await start(page,{chauffeur:true});
    const showStats = async (enabled)=>{
      await btn(page,'Phone').tap();
      await btn(page,'Game Settings').tap();
      const settings = dlg(page,'Game Settings');
      await settings.getByRole('checkbox',{name:'Show stat info',exact:true}).setChecked(enabled);
      await btn(settings,'Back to Phone').tap();
      await btn(page,'Close Phone').tap();
    };
    for (const [id,pinned] of [['best','best-desktop'],['dave','dave-large-freezer']]) {
      const shop = await visit(page,id,{pointer:'tap',chauffeur:true});
      for (const item of registry.storeItems.filter(item=>item.venue===id && item.kind==='appliance')) {
        const {details} = await selectProduct(page,shop,item,{pointer:'tap'});
        const expected = item.capacity ? new RegExp(`Capacity for ${item.capacity} meals`)
          : item.slot === 'computer' ? /Apply for jobs, place orders, and use online banking/
          : item.slot === 'tv' ? /Displays on your home TV stand/ : /Auto Eat adds 1 Health per meal/;
        assert.match(await details.innerText(),expected,item.id);
        await see(details,Math.round((item.breakChance ?? 0)*100)+'% weekly break chance');
      }
      if (id === 'best') {
        await btn(shop,'Phones').tap();
        for (const model of registry.storeItems.filter(item=>item.venue===id && item.kind==='phone')) {
          const phone = shop.locator(`[data-item="${model.id}"]`);
          await phone.tap();
          assert.equal(await buyControl(shop,model).innerText(),money(model.price));
          const preview = stockPreview(shop);
          assert.equal(await preview.getAttribute('alt'),model.name);
          await art(page,preview,model.artPath);
          const details = await shop.locator('.item-details').innerText();
          assert.match(details,model.id === 'fewster-smart' ? /Connects to Puber Eats and Sherwood Prime/ : /Connects to Sherwood Prime/);
          assert.match(details,/Renews every four weeks at the current plan price of \$\d+\.\d{2}/i);
        }
      }
      const item = items.get(pinned);
      const {row,image,details} = await selectProduct(page,shop,item,{pointer:'tap'});
      const before = await cash(page);
      const original = await details.innerText();
      const source = await image.getAttribute('src');
      await showStats(false);
      assert.doesNotMatch(await details.innerText(),/weekly break chance/);
      assert.equal(await row.getAttribute('aria-pressed'),'true');
      assert.equal(await image.getAttribute('src'),source);
      await showStats(true);
      assert.equal(await row.getAttribute('aria-pressed'),'true');
      assert.equal(await image.getAttribute('src'),source);
      assert.equal(await details.innerText(),original);
      await choices(shop,item,'quantity').tap();
      const review = dlg(page,'Review purchase');
      const words = await review.innerText();
      await page.setViewportSize(sizes.landscape);
      assert.equal(await review.innerText(),words);
      assert.equal(await row.getAttribute('aria-pressed'),'true');
      assert.equal(await image.getAttribute('src'),source);
      await btn(review,'Cancel').tap();
      assert.equal(await row.getAttribute('aria-pressed'),'true');
      assert.equal(await image.getAttribute('alt'),item.name);
      assert.equal(await cash(page),before);
      await close(shop,'tap');
      await page.setViewportSize(sizes.portrait);
    }
  } finally {
    await browser.close();
  }
});

test('convenience food, vitamins and durable previews clear their selection after a garbage result', {timeout:45_000}, async ()=>{
  const browser = await openBrowser({showStatInfo:true});
  try {
    const page = await browser.newPage({viewport:sizes.portrait,hasTouch:true,isMobile:true,ignoreHTTPSErrors:true,reducedMotion:'reduce'});
    await start(page,{chauffeur:true,seed:2});
    for (const [id,ids,healthBefore,healthAfter] of [
      ['corner',['corner-beans','corner-vitamins','playing-cards'],75,81],
      ['dollar',['dollar-beans','dollar-vitamins','dollar-board-game'],60.75,64.75],
    ]) {
      const shop = await visit(page,id,{pointer:'tap',chauffeur:true});
      const [food,vitamin,durable] = ids.map(id=>items.get(id));
      const {details} = await selectProduct(page,shop,food,{pointer:'tap'});
      assert.match(await details.innerText(),/Covers 1 week.*Pantry space/s);
      const {row,image} = await selectProduct(page,shop,durable,{pointer:'tap'});
      const source = await image.getAttribute('src');
      const before = await cash(page);
      await btn(shop,'Eat From Garbage').tap();
      const result = shop.locator('.right-rail .retail-action-result');
      await result.waitFor();
      assert.equal(await shop.locator('.right-rail img.item-art').count(),1);
      assert.equal(await image.getAttribute('alt'),'Garbage can');
      await art(page,image,'./location-art/garbage-can.png');
      assert.equal(await shop.getByRole('img',{name:durable.name,exact:true}).count(),0);
      await btn(result,'Dismiss result').tap();
      assert.notEqual(await image.getAttribute('src'),source);
      assert.equal(await row.getAttribute('aria-pressed'),'false');
      assert.equal(await shop.locator('.retail-inspector').isVisible(),false);
      assert.equal(await cash(page),before);
      const health = await selectProduct(page,shop,vitamin,{pointer:'tap'});
      assert((await health.details.innerText()).includes(vitamin.description));
      await see(health.details,`Health ${healthBefore}% → ${healthAfter}%`);
      await buy(page,shop,vitamin.id,{pointer:'tap',checkArt:false});
      await see(health.details,new RegExp(`Health ${String(healthAfter).replace('.','\\.')}% →`));
      await close(shop,'tap');
    }
  } finally {
    await browser.close();
  }
});

const cohorts = [
  ['Main Street', ['threads-casual', 'garden-poutine', 'tavern-back-booth-chicken', 'corner-beans']],
  ['Retail Park groceries and electronics', ['rehydrated-donut', 'wally-box-dinner', 'giant-teddy', 'best-laptop']],
  ['Appliances, bars and food', ['dave-microwave', 'kush-gummies', 'hops-lager', 'dollar-beans']],
  ['Library, civic coffee and market', ['book-web', 'high-ground-sixty-six', 'market-fruit']],
];

for (const [label, samples] of cohorts) {
  test('Representative checkouts at ' + label, { timeout: 85_000 }, async () => {
    const browser = await openBrowser();
    try {
      const page = await browser.newPage({ hasTouch: true, viewport: sizes.desktop, ignoreHTTPSErrors: true, reducedMotion: 'reduce' });
      await start(page, { chauffeur: true });
      for (const [index, id] of samples.entries()) {
        const pointer = index === 0 ? 'click' : 'tap';
        await page.setViewportSize([sizes.desktop, sizes.narrow, sizes.portrait, sizes.landscape][index]);
        const shop = await visit(page, items.get(id).venue, {
          pointer, chauffeur: true, keyboardDestination: index === 1 && id === 'garden-poutine',
        });
        try {
          await buy(page, shop, id, { pointer, rotate: index === 1 ? sizes.landscape : undefined });
        } catch (error) {
          throw Error('Checkout for ' + id + ' at ' + label + ' failed. Visible venue: ' + (await shop.innerText()).slice(0, 1400), { cause: error });
        }
        await close(shop, pointer);
      }
    } finally {
      await browser.close();
    }
  });
}

test('Cinemeh sells its concession stock alongside the movie lineup', { timeout: 30_000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: sizes.desktop, ignoreHTTPSErrors: true, reducedMotion: 'reduce' });
    await start(page);
    const cinema = await visit(page, 'cinema');
    const films = cinema.locator('[data-service-option]');
    const lineup = await films.evaluateAll(rows=>rows.map(row=>row.dataset.serviceOption));
    assert.equal(lineup.length,5);
    const genres = new Map(registry.films.map(film=>[film.poster,film.genre]));
    const genreOrder = [...new Set(lineup.map(id=>genres.get(id)))];
    assert.deepEqual(await cinema.getByRole('navigation',{name:'Categories',exact:true}).getByRole('button').allTextContents(),
      ['All',...genreOrder,'Concessions']);
    assert.equal(await btn(cinema,'All').getAttribute('aria-pressed'),'true');
    assert.equal(await cinema.locator('[data-item]').count(),3);
    assert(await cinema.locator('[data-item="cinemeh-popcorn"]').isVisible());
    await buy(page, cinema, 'cinemeh-popcorn');
    const genre = genres.get(lineup[0]);
    assert(genre);
    await btn(cinema,genre).click();
    assert.deepEqual(await films.evaluateAll(rows=>rows.map(row=>row.dataset.serviceOption)),lineup.filter(id=>genres.get(id)===genre));
    assert.equal(await cinema.locator('[data-item="cinemeh-popcorn"]').count(),0);
    assert.equal(await cinema.getByRole('img', { name: 'Movie Popcorn', exact: true }).count(), 0);
    assert(await stockPreview(cinema).evaluate(image => image.alt && image.alt !== 'Movie Popcorn'));
    await btn(cinema,'All').click();
    assert.deepEqual(await films.evaluateAll(rows=>rows.map(row=>row.dataset.serviceOption)),lineup);
    assert(await cinema.locator('[data-item="cinemeh-popcorn"]').isVisible());
  } finally {
    await browser.close();
  }
});

async function belongings(page, home) {
  await btn(home, 'My Belongings').click();
  const panel = page.getByRole('region', { name: 'My Belongings', exact: true });
  await panel.waitFor();
  assert.equal(await panel.getAttribute('data-venue'), 'belongings');
  assert.equal(await panel.locator('.apartment-image, .home-prop, .home-computer').count(), 0);
  assert.equal(await btn(panel, 'All').getAttribute('aria-pressed'), 'true');
  for (const name of ['Food', 'Appliances', 'Entertainment']) assert(await btn(panel, name).isVisible());
  return panel;
}

async function assertApplianceRows(panel, model, installed, spares) {
  const rows = panel.getByRole('button', { name: new RegExp('^' + model) });
  const statuses = await rows.evaluateAll(matches => matches.map(row => row.querySelector('strong').textContent.trim()).sort());
  assert.deepEqual(statuses, [...Array(installed).fill('Installed'), ...Array(spares).fill('Spare')]);
}

test('Apartment inventory tracks installed appliance art separately from spare copies and visitor view', { timeout: 90_000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: sizes.desktop, ignoreHTTPSErrors: true, reducedMotion: 'reduce' });
    await start(page, { players: 2, cash: '4000' });
    const dave = await visit(page, 'dave');
    await buy(page, dave, 'dave-computer');
    await buy(page, dave, 'dave-computer', { checkArt: false });
    await close(dave);
    const home = await visit(page, 'slum');
    await art(page, btn(home, 'Use Refurbished Desk Brick').locator('img'), items.get('dave-computer').artPath);
    const lower = await belongings(page, home);
    await btn(lower, 'Appliances').click();
    await assertApplianceRows(lower, 'Refurbished Desk Brick', 1, 1);
    await btn(lower, 'Back to apartment').click();
    await close(home);

    const best = await visit(page, 'best');
    for (const id of ['best-desktop', 'best-tv', 'best-tv']) await buy(page, best, id);
    await close(best);
    const supermarket = await visit(page,'wally');
    for (const id of ['wally-box-dinner','wally-paperback']) await buy(page,supermarket,id);
    await close(supermarket);
    const discount = await visit(page,'dollar');
    await buy(page,discount,'dollar-beans');
    await close(discount);
    const furnished = await visit(page, 'slum');
    const computer = btn(furnished, 'Use Beige Behemoth 9000');
    await art(page, computer.locator('img'), items.get('best-desktop').artPath);
    assert.equal(await btn(furnished, 'Use Refurbished Desk Brick').count(), 0);
    const tv = furnished.getByRole('img', { name: 'Channel Hopper CRT on the TV stand', exact: true });
    assert.equal(await tv.count(), 1);
    await art(page, tv, items.get('best-tv').artPath);
    const owned = await belongings(page, furnished);
    await btn(owned, 'Appliances').click();
    await assertApplianceRows(owned, 'Refurbished Desk Brick', 0, 2);
    await assertApplianceRows(owned, 'Beige Behemoth 9000', 1, 0);
    await assertApplianceRows(owned, 'Channel Hopper CRT', 1, 1);
    await btn(owned, /^Beige Behemoth 9000/).click();
    await art(page, stockPreview(owned), items.get('best-desktop').artPath);
    await btn(owned,'Food').click();
    assert.equal(await stockPreview(owned).count(),0);
    for (const id of ['dollar-beans','wally-box-dinner']) {
      const item = items.get(id);
      const row = btn(owned,new RegExp('^'+item.name));
      await row.click();
      assert.match(await row.innerText(),id === 'dollar-beans' ? /Pantry/i : /Cold/i);
      await art(page,stockPreview(owned),item.artPath);
    }
    await btn(owned,'Entertainment').click();
    assert.equal(await stockPreview(owned).count(),0);
    await btn(owned,/^The Last Checkout/).click();
    await art(page,stockPreview(owned),items.get('wally-paperback').artPath);
    assert.equal(await btn(owned,'Equipment').count(),0);
    await btn(owned, 'Back to apartment').click();
    await close(furnished);

    const visiting = await visit(page, 'gated');
    await art(page, visiting.getByRole('img', { name: /Stone pillars and an iron gate/ }), 'location-art/gated-community-exterior.png');
    assert.equal(await btn(visiting, 'My Belongings').count(), 0);
    assert.equal(await visiting.locator('.home-computer,.home-prop').count(), 0);
    const before = await cash(page);
    await btn(visiting,'Rental terms').click();
    const lease = visiting.getByRole('complementary',{name:'Rental terms'});
    await see(visiting, /Due now \$1300\.00/);
    await lease.getByRole('button', { name: /dismiss|close/i }).click();
    await lease.waitFor({ state: 'hidden' });
    assert.equal(await cash(page), before);
    assert(await visiting.isVisible());
    await btn(page, 'End Week').click();
    await see(page, 'Pass to ' + second);
    assert.doesNotMatch(await page.locator('main#board').textContent(), /Beige Behemoth|Channel Hopper|Refurbished Desk Brick|My Belongings/);
    await btn(page, 'Ready').click();
    const emptyHome = await visit(page, 'slum');
    assert.equal(await emptyHome.locator('.home-prop,.home-computer').count(), 0);
    const empty = await belongings(page, emptyHome);
    await btn(empty, 'Food').click();
    await see(empty, 'Nothing in food yet.');
    await btn(empty, 'Appliances').click();
    await see(empty, 'Basic fridge');
    assert.equal(await empty.locator('[data-owned]').count(), 1);
    await btn(empty, 'Entertainment').click();
    await see(empty, 'Nothing in entertainment yet.');
  } finally {
    await browser.close();
  }
});

test('An evicted resident enters the same neutral belongings panel from the park campsite', { timeout: 75_000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: sizes.portrait, hasTouch: true, ignoreHTTPSErrors: true, reducedMotion: 'reduce' });
    await start(page, { cash: '0' });
    for (let week = 2; week <= 11; week++) {
      await btn(page, 'End Week').tap();
      await btn(page, 'Ready').tap();
      await see(page.locator('.hud'), 'Week ' + week);
    }
    const park = await visit(page, 'west-park', { pointer: 'tap' });
    await see(park, 'No power at West End Park.');
    await park.getByRole('img', { name: /canvas tent/ }).evaluate(image => image.decode());
    const panel = await belongings(page, park);
    await btn(panel, 'Food').tap();
    await see(panel, 'Nothing in food yet.');
    await btn(panel, 'Appliances').tap();
    await see(panel, 'Nothing in appliances yet.');
    await btn(panel, 'Entertainment').tap();
    await see(panel, 'Nothing in entertainment yet.');
    await btn(panel, 'Back to camp').tap();
    await see(park, 'No power at West End Park.');
    await btn(park, 'Eat From Garbage').tap();
    const result = park.getByRole('complementary', { name: 'Eat From Garbage', exact: true });
    await result.waitFor();
    const scenery = btn(park, 'Dismiss park result');
    const point = await scenery.evaluate(button => {
      const box = button.getBoundingClientRect();
      for (let y = 1; y < 20; y++) {
        for (let x = 1; x < 20; x++) {
          const coords = [box.left + box.width * x / 20, box.top + box.height * y / 20];
          if (button.contains(document.elementFromPoint(...coords))) return coords;
        }
      }
      return null;
    });
    assert(point, 'Camp scenery has an exposed touch target');
    await page.touchscreen.tap(...point);
    await result.waitFor({ state: 'hidden' });
    assert(await park.isVisible());
  } finally {
    await browser.close();
  }
});
