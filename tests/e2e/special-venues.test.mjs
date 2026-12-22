import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { openBrowser, screenshot } from './browser.mjs';

const lanOrigin = process.env.FASTLANE_LAN_URL;
const playerName = 'QA Special Venues';
const guestName = 'QA Venue Neighbor';
const casinoName = 'Lucky Strike Casino';
const medicalName = 'Please Wait General';
const btn = (scope, name) => scope.getByRole('button', { name, exact: typeof name === 'string' });

async function snapshot(page) {
  const response = await page.request.get('/api/session');
  assert.equal(response.status(), 200);
  return (await response.json()).snapshot;
}

async function visit(page, district, name, mode) {
  const close = btn(page, 'Close venue');
  if (await close.isVisible()) {
    await close.click();
    await close.waitFor({ state: 'hidden' });
  }
  await page.getByRole('combobox', { name: 'Map view' }).selectOption({ label: district });
  await btn(page, name).click();
  const confirm = btn(page, 'Confirm trip');
  const venue = page.getByRole('region', { name: `${name} venue`, exact: true });
  try {
    await confirm.or(venue).first().waitFor({ timeout: 8_000 });
    if (await confirm.isVisible()) {
      if (mode) await page.getByRole('radio',{name:mode,exact:true}).check();
      await confirm.click();
    }
    await venue.waitFor({ timeout: 8_000 });
  } catch (error) {
    throw Error(`Venue ${name} did not open. Browser displayed ${(await page.locator('main#board').innerText()).slice(0, 1300)}`, { cause: error });
  }
  const greeting = btn(venue, 'Dismiss greeting');
  if (await greeting.isVisible()) await greeting.click();
  return venue;
}

function actionResponse(page, type) {
  return page.waitForResponse(response => new URL(response.url()).pathname === '/api/action' &&
    response.request().postDataJSON()?.command?.type === type, { timeout: 8_000 });
}

async function checkSourceImage(page, img, source) {
  await img.evaluate(image => image.decode());
  const asset = await img.getAttribute('src');
  const reply = await page.request.get(asset);
  assert(reply.ok(), asset);
  assert.deepEqual(await reply.body(), await readFile(new URL(`../../reference/v1/location-art/${source}`, import.meta.url)));
}

const probes = {timeout:95_000,skip:!lanOrigin && 'Set FASTLANE_LAN_URL to an isolated LAN authority'};

async function withRoom(play) {
  const browser = await openBrowser({showActionTimes:true,showStatInfo:true});
  const names = ['QA Leisure Cedar','QA Leisure Maple'];
  let host;
  try {
    const config = {baseURL:new URL(lanOrigin).origin,ignoreHTTPSErrors:true,viewport:{width:1366,height:768},reducedMotion:'reduce'};
    const [hostPage,owner,peer] = await Promise.all([1,2,3].map(()=>browser.newPage(config)));
    host = hostPage;
    for (const page of [host,owner,peer]) page.setDefaultTimeout(10_000);
    await host.goto('/');
    await host.getByRole('link',{name:'Play at the same time',exact:true}).click();
    await host.getByLabel('Player capacity').selectOption('2');
    await host.getByLabel('Town seed',{exact:true}).fill('5');
    await host.getByLabel('Starting cash ($)',{exact:true}).fill('5000');
    await host.getByRole('checkbox',{name:'Advanced food mode',exact:true}).check();
    const created = host.waitForResponse(response=>new URL(response.url()).pathname === '/api/rooms');
    await btn(host,'Create room').click();
    const {snapshot:{code}} = await (await created).json();
    for (const [page,name] of [[owner,names[0]],[peer,names[1]]]) {
      await page.goto('/network');
      await page.getByLabel('Room code',{exact:true}).fill(code);
      await btn(page,'Find room').click();
      await page.getByLabel('Player name',{exact:true}).fill(name);
      await btn(page,'Join room').click();
      await page.getByText('Waiting for host to start',{exact:true}).waitFor();
    }
    await btn(host,'Start game').click();
    await Promise.all([owner,peer].map(page=>btn(page,'End Week').waitFor()));
    await play({host,owner,peer});
  } finally {
    try {
      if (host) for (const name of names) {
        const kick = btn(host,`Kick player ${name}`);
        if (!await kick.isVisible()) continue;
        await kick.click();
        await btn(host,'Confirm kick').click();
        await kick.waitFor({state:'hidden'});
      }
    } finally {
      await browser.close();
    }
  }
}

async function advance(owner,peer,week) {
  await Promise.all([owner,peer].map(page=>btn(page,'End Week').click()));
  await Promise.all([owner,peer].map(async page=>{
    const hud = page.locator('.hud').getByText(`Week ${week}`,{exact:true});
    const start = btn(page.getByRole('dialog',{name:'Start Week',exact:true}),'Start Week');
    await hud.or(start).waitFor();
    if (await start.isVisible()) await start.click();
    await hud.waitFor();
  }));
}

async function dismissNotices(page) {
  for (const label of ['Dismiss weekend','Dismiss hours notice','Dismiss repair notice','Dismiss personal updates']) {
    const close = btn(page,label);
    if (await close.isVisible()) await close.click();
  }
}

test('the market adjusts buffet comp progress and paid and comped visits include repeat servings',probes,async()=>{
  await withRoom(async({host,owner,peer})=>{
    await advance(owner,peer,2);
    await advance(owner,peer,3);
    await dismissNotices(owner);
    const casino = await visit(owner,'South End',casinoName,'Rideshare');
    const book = btn(casino,'Eat at buffet');
    const dollars = cents => (cents/100).toFixed(2);
    const commitBuffet = async (amount,showGain = false) => {
      const before = (await snapshot(owner)).player;
      assert((await book.innerText()).includes(`${amount ? '$'+dollars(amount) : 'Free'} · 1h`));
      const response = actionResponse(owner,'casinoBuffet');
      await book.click();
      const {receipt,snapshot:{player}} = await (await response).json();
      assert(receipt.ok,receipt.message);
      assert.equal(receipt.amount,amount);
      assert.equal(player.cash,before.cash-amount);
      assert.equal(player.minutes,before.minutes-60);
      assert.equal(player.ledger.meals.length,before.ledger.meals.length+1);
      assert.equal(receipt.buffetHappinessGain,Number((player.happiness-before.happiness).toFixed(4)));
      const result = casino.locator('.result');
      await result.getByText(/it counts as your weekly meal/i).waitFor();
      if (showGain) assert.match(await result.innerText(),new RegExp(`Happiness \\+${String(receipt.buffetHappinessGain).replace('.','\\.')}\\.`));
      else assert.doesNotMatch(await result.innerText(),/Happiness/);
      assert.doesNotMatch(JSON.stringify(await snapshot(host)),/buffetHappinessGain/);
      assert.doesNotMatch(JSON.stringify(await snapshot(peer)),/buffetHappinessGain/);
    };
    const wager = async (text,total) => {
      await casino.locator('input[name="service-stake"]').fill(text);
      const response = actionResponse(owner,'casinoWager');
      await btn(casino,'Roll dice').click();
      const {receipt,snapshot:{player}} = await (await response).json();
      assert(receipt.ok,receipt.message);
      assert.equal(receipt.amount,Math.round(Number(text)*100));
      assert.equal(player.ledger.casino.staked,total);
    };
    const opening = await snapshot(owner);
    const initial = opening.player.services.casino;
    const marketFactor = 1+(opening.game.town.marketPercent ?? 0)/100;
    const price = Math.round(3800*marketFactor);
    assert.deepEqual([initial.compTarget,initial.buffet.price],[Math.round(65000*marketFactor),price]);
    await btn(casino,'Buffet').click();
    await commitBuffet(price);
    await commitBuffet(0);
    await visit(owner,'South End',casinoName);
    await btn(casino,'Dice Table').click();
    const belowComp = initial.compTarget-initial.minimumWager;
    await wager(dollars(belowComp),belowComp);
    await casino.locator('.casino-buffet-progress').filter({hasText:`$${dollars(belowComp)} wagered`}).waitFor();
    assert.equal((await snapshot(owner)).player.services.casino.buffet.price,price);
    await wager(dollars(initial.minimumWager),initial.compTarget);
    await btn(casino,'Buffet').click();
    const free = (await snapshot(owner)).player;
    assert.match(await book.innerText(),/Free.*1h/);
    const neighbor = owner.locator('.destination[data-go="employment"]');
    await neighbor.focus();
    await neighbor.press('Enter');
    const journey = owner.getByRole('dialog',{name:'Travel review',exact:true});
    await journey.getByRole('radio',{name:'Rideshare',exact:true}).check();
    await btn(journey,'Cancel').click();
    await casino.waitFor();
    assert.match(await book.innerText(),/Free.*1h/);
    const canceled = (await snapshot(owner)).player;
    assert.deepEqual([canceled.services.casino,canceled.ledger,canceled.cash,canceled.minutes],
      [free.services.casino,free.ledger,free.cash,free.minutes]);
    await btn(casino,'Lucky Slots').click();
    await btn(casino,'Buffet').click();
    const selection = (await snapshot(owner)).player;
    assert.deepEqual([selection.version,selection.cash,selection.minutes,selection.ledger],
      [free.version,free.cash,free.minutes,free.ledger]);
    const showComprehensive = async enabled => {
      await btn(owner,'Phone').click();
      const phone = owner.getByRole('dialog',{name:'Phone',exact:true});
      await btn(phone,'Game Settings').click();
      const settings = owner.getByRole('dialog',{name:'Game Settings',exact:true});
      const comprehensive = settings.getByRole('checkbox',{name:'Show Comprehensive Info',exact:true});
      assert.equal(await comprehensive.isChecked(),!enabled);
      await comprehensive.setChecked(enabled);
      await btn(settings,'Back to Phone').click();
      await btn(phone,'Close Phone').click();
    };
    await showComprehensive(true);
    await commitBuffet(0,true);
    const afterFree = (await snapshot(owner)).player;
    await showComprehensive(false);
    assert.doesNotMatch(await casino.locator('.result').innerText(),/Happiness/);
    await showComprehensive(true);
    assert.match(await casino.locator('.result').innerText(),/Happiness \+0\./);
    assert.deepEqual((await snapshot(owner)).player,afterFree);
    await commitBuffet(0,true);
    await visit(owner,'South End','Employment Office','Rideshare');
    await visit(owner,'South End',casinoName,'Rideshare');
    await btn(casino,'Buffet').click();
    await casino.locator('.casino-buffet-progress').filter({hasText:'Buffet comp ended when you left the casino.'}).waitFor();
    await commitBuffet(price,true);
  });
});

test('vitamin receipts keep the true cap and diet recap separates cooked Auto Eat from a manually eaten indulgence',probes,async()=>{
  await withRoom(async({owner,peer,host})=>{
    const go = (page,district,name) => visit(page,district,name,'Rideshare');
    const buy = async (page,venue,id,{store=false}={}) => {
      const response = actionResponse(page,'buy');
      await venue.locator(`[${store ? 'data-store-item' : 'data-buy-item'}="${id}"]`).click();
      const reply = await response;
      assert.equal(reply.request().postDataJSON().command.item,id);
      const {receipt,snapshot:{player}} = await reply.json();
      assert(receipt.ok,receipt.message);
      return {receipt,player};
    };
    const select = async (venue,category,id) => {
      await btn(venue,category).click();
      await venue.locator(`[data-item="${id}"]`).click();
    };
    const whisky = async page => {
      const venue = await go(page,'West End','Hops and Scotch');
      await select(venue,'Spirits','hops-whisky');
      return venue;
    };
    const vitamin = async (page,venue,id,from,to,cents) => {
      await select(venue,'Vitamins',id);
      const details = venue.locator('.item-details');
      await details.getByText(`Health ${from}% → ${to}%`,{exact:true}).waitFor();
      const prior = (await snapshot(page)).player;
      const {receipt,player} = await buy(page,venue,id);
      assert.equal(prior.health,from);
      assert.equal(player.health,to);
      assert.equal(receipt.amount,cents);
      assert.equal(player.cash,prior.cash-cents);
      assert.match(receipt.message,new RegExp(`^Took .+ Paid \\$${(cents/100).toFixed(2).replace('.','\\.')}\\.$`));
      await venue.locator('.purchase').getByText(receipt.message.replace('. Paid ',' for '),{exact:true}).waitFor();
    };

    const singleExposure = await whisky(owner);
    assert.equal((await buy(owner,singleExposure,'hops-whisky')).player.health,97);
    const corner = await go(owner,'Main Street','Corner Stop Convenience');
    await vitamin(owner,corner,'corner-vitamins',97,100,800);

    const doubleExposure = await whisky(peer);
    await buy(peer,doubleExposure,'hops-whisky');
    assert.equal((await buy(peer,doubleExposure,'hops-whisky')).player.health,94);
    const dave = await go(peer,'Retail Park','Discount Dave’s Appliances');
    await select(dave,'Appliances','dave-microwave');
    await dave.getByText('Auto Eat adds 1 Health per meal with a working stove or microwave.',{exact:true}).waitFor();
    await buy(peer,dave,'dave-microwave');
    const groceries = await go(peer,'Main Street','Corner Stop Convenience');
    await select(groceries,'Pantry','corner-oats');
    await buy(peer,groceries,'corner-oats');
    await go(peer,'West End','Slum Lord Apartments');
    const stocked = (await snapshot(peer)).player;
    assert.equal(stocked.food.autoEat,true);
    assert.equal(stocked.ledger.meals.length,0);
    assert.deepEqual(stocked.food.stock.map(entry=>[entry.item.id,entry.remaining]),[['corner-oats',1]]);
    await advance(owner,peer,2);
    const cooked = (await snapshot(peer)).player;
    assert.deepEqual([cooked.recap.meals,cooked.recap.mealsRequired,cooked.recap.healthBeforeSettlement,
      cooked.recap.mealHealthChange,cooked.health],[1,1,94,5,99]);
    assert.equal(cooked.food.stock.length,0);
    assert.equal(cooked.ledger.meals.length,0);
    assert.equal(cooked.retail.mealsRequired,1);
    assert.equal(cooked.minutes,3600);

    await dismissNotices(owner);
    await dismissNotices(peer);
    const low = await go(owner,'West End','Dollarish');
    await vitamin(owner,low,'dollar-vitamins',92,96,500);
    const buds = await go(peer,'Retail Park','Budtenders');
    await select(buds,'Drinks','bud-seltzer');
    const secondRequirement = await buy(peer,buds,'bud-seltzer');
    assert.equal(secondRequirement.player.retail.mealsRequired,2);
    const poutine = await go(peer,'Main Street','Poutine Palace');
    await select(poutine,'Poutine & salads','triple-bypass-poutine');
    assert.equal((await buy(peer,poutine,'triple-bypass-poutine',{store:true})).player.ledger.meals.length,0);
    const home = await go(peer,'West End','Slum Lord Apartments');
    await btn(home,'My Belongings').click();
    const belongings = peer.getByRole('region',{name:'My Belongings',exact:true});
    await btn(belongings,/^The Triple Bypass/).click();
    await btn(belongings,'Eat').click();
    await belongings.getByText('Ate The Triple Bypass.',{exact:false}).waitFor();
    const indulgent = (await snapshot(peer)).player;
    assert.deepEqual(indulgent.ledger.meals,[-4]);
    assert.equal(indulgent.food.stock.length,0);
    assert.equal(indulgent.retail.mealsRequired,2);
    await advance(owner,peer,3);
    const short = (await snapshot(peer)).player;
    assert.deepEqual([short.recap.meals,short.recap.mealsRequired,short.recap.mealHealthChange],[1,2,-8]);
    assert.equal(short.health,indulgent.health-8);
    assert.deepEqual(short.turnStartHours.losses,[{reason:'because you did not eat enough last week',minutes:360}]);
    assert.equal(short.ledger.meals.length,0);
    assert.equal(short.retail.mealsRequired,1);
    await peer.getByRole('complementary',{name:'Hours Lost',exact:true})
      .getByText('You lost 6 hours this week because you did not eat enough last week.',{exact:true}).waitFor();

    await dismissNotices(owner);
    const repeat = await go(owner,'West End','Dollarish');
    await vitamin(owner,repeat,'dollar-vitamins',88,92,485);
    assert.doesNotMatch(JSON.stringify(await snapshot(host)),/mealHealthChange|turnStartHours|foodPurchases/);
  });
});

test('a last partial stage shift keeps the displayed time, tips and late-work fatigue distinct',probes,async()=>{
  await withRoom(async({owner,peer})=>{
    const office = await visit(owner,'South End','Employment Office','Rideshare');
    await btn(office,'Dancer at Bare Necessities Strip Club').click();
    const hiring = actionResponse(owner,'applyJob');
    await btn(office,'Apply for Dancer at Bare Necessities Strip Club').click();
    assert.equal((await (await hiring).json()).receipt.hired,true);
    const club = await visit(owner,'South End','Bare Necessities Strip Club','Rideshare');
    const before = (await snapshot(owner)).player;
    assert(before.minutes > 480 && before.minutes % 480 !== 0);
    let current = before;
    while (current.minutes > 480) {
      const worked = actionResponse(owner,'workClub');
      await btn(club,'Work shift').click();
      const {receipt,snapshot:{player}} = await (await worked).json();
      assert(receipt.ok,receipt.message);
      assert.equal(player.minutes,current.minutes-480);
      current = player;
    }
    const partial = current.minutes;
    const remaining = [Math.floor(partial/60) ? Math.floor(partial/60)+'h' : '', partial%60 ? partial%60+'m' : ''].filter(Boolean).join(' ');
    const rest = btn(club,'Work rest of week');
    assert.equal(await rest.getAttribute('aria-description'),remaining);
    const inspected = (await snapshot(owner)).player;
    assert.deepEqual([inspected.version,inspected.cash,inspected.minutes,inspected.club.stats,inspected.ledger],
      [current.version,current.cash,current.minutes,current.club.stats,current.ledger]);

    const worked = actionResponse(owner,'workClub');
    await rest.click();
    const {receipt,snapshot:{player}} = await (await worked).json();
    assert(receipt.ok && receipt.exhausted,receipt.message);
    const tip = player.club.stats.tips-current.club.stats.tips;
    assert(tip >= 0 && tip <= current.club.work.tipCap * partial/600);
    assert.equal(receipt.amount,Math.round(partial*1400/60)+tip);
    assert.equal(player.cash,current.cash+receipt.amount);
    assert.equal(player.club.stats.work['bare:dancer'],before.minutes);
    assert.equal(player.ledger.minutesWorked-current.ledger.minutesWorked,partial);
    assert.equal((await snapshot(peer)).player.ledger.tips,undefined);
    await advance(owner,peer,2);
    const next = (await snapshot(owner)).player;
    assert.equal(next.recap.clubWork.fatigueMinutes,before.minutes/5);
    assert.equal(next.recap.clubWork.tips,player.club.stats.tips);
    assert.deepEqual(next.turnStartHours.losses.find(loss=>loss.reason.includes('late shifts')),
      {reason:'while recovering from late shifts last week',minutes:before.minutes/5});
    await owner.getByRole('complementary',{name:'Hours Lost',exact:true})
      .getByText(/while recovering from late shifts last week/).waitFor();
  });
});

test('Deployed casino, Cinemeh and hospital commit their own services and load frozen V1 art', {
  timeout: 95_000,
  skip: !lanOrigin && 'Set FASTLANE_LAN_URL to the deployed LAN origin',
}, async () => {
  const browser = await openBrowser();
  try {
    const baseURL = new URL(lanOrigin).origin;
    const options = { baseURL, ignoreHTTPSErrors: true, viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' };
    const [host, player, guest] = await Promise.all([0, 1, 2].map(() => browser.newPage(options)));
    const errors = [];
    for (const page of [host, player, guest]) {
      page.setDefaultTimeout(8_000);
      page.on('pageerror', error => errors.push(error.message));
    }
    await host.goto(baseURL);
    await host.getByRole('link', { name: 'Play at the same time', exact: true }).click();
    await host.getByLabel('Player capacity').selectOption('2');
    const created = host.waitForResponse(response => new URL(response.url()).pathname === '/api/rooms');
    await btn(host, 'Create room').click();
    const { snapshot: { code } } = await (await created).json();
    for (const [page, name] of [[player, playerName], [guest, guestName]]) {
      await page.goto('/network');
      await page.getByLabel('Room code', { exact: true }).fill(code);
      await btn(page, 'Find room').click();
      await page.getByLabel('Player name', { exact: true }).fill(name);
      await btn(page, 'Join room').click();
      await page.getByText('Waiting for host to start', { exact: true }).waitFor();
    }
    await btn(host, 'Start game').click();
    await Promise.all([player, guest].map(page => btn(page, 'End Week').waitFor()));

    const casino = await visit(player, 'South End', casinoName);
    const review = player.getByRole('dialog', { name: 'Review service', exact: true });
    const before = (await snapshot(player)).player;
    const stake = casino.locator('input[name="service-stake"]');
    const roll = btn(casino, 'Roll dice');
    await stake.fill('0.001');
    assert(await roll.isDisabled());
    await stake.fill('200.00');
    assert.match(await roll.innerText(), /\$200\.00.*2h/);
    assert.equal((await snapshot(player)).player.cash, before.cash);
    assert.equal((await snapshot(player)).player.minutes, before.minutes);
    const wagerResponse = actionResponse(player, 'casinoWager');
    await roll.click();
    const wagerReply = await wagerResponse;
    const wager = await wagerReply.json();
    assert.equal(wager.receipt.ok, true);
    assert.equal(wager.receipt.amount, 20_000);
    assert.equal(wager.receipt.casinoValues.length, 2);
    const dice = wager.receipt.casinoValues;
    assert(dice.every(value => Number.isInteger(value) && value >= 1 && value <= 6));
    const payout = dice[0] + dice[1] >= 7 ? 32_000 : 0;
    assert.equal(wager.receipt.payout, payout);
    assert.equal(wager.snapshot.player.cash, before.cash - 20_000 + payout);
    assert.equal(wager.snapshot.player.minutes, before.minutes - 120);
    const replay = await player.request.post('/api/action', { headers: { Origin: baseURL }, data: wagerReply.request().postDataJSON() });
    assert.deepEqual((await replay.json()).receipt, wager.receipt);
    assert.equal((await snapshot(player)).player.ledger.casino.plays, 1);
    await casino.locator('.casino-buffet-progress').filter({hasText:'Free buffet for the rest of this visit.'}).waitFor();
    await btn(casino, 'Buffet').click();
    const eat = btn(casino, 'Eat at buffet');
    assert.match(await eat.innerText(), /Free.*1h/);
    const buffetResponse = actionResponse(player, 'casinoBuffet');
    await eat.click();
    const buffet = await (await buffetResponse).json();
    assert.equal(buffet.receipt.amount, 0);
    assert.equal(buffet.snapshot.player.minutes, wager.snapshot.player.minutes - 60);
    assert.equal(buffet.snapshot.player.ledger.meals.length, 1);
    await screenshot(player, 'special-venues-casino.png');

    const cinema = await visit(player, 'Main Street', 'Cinemeh');
    const movies = cinema.locator('[data-service-option]');
    assert.equal(await movies.count(), 5);
    const chosen = movies.first();
    const poster = await chosen.getAttribute('data-service-option');
    const title = await chosen.locator('span').innerText();
    await chosen.click();
    await checkSourceImage(player, cinema.getByRole('img', { name: title, exact: true }), `cinemeh-posters/${poster}.png`);
    const beforeFilm = (await snapshot(player)).player;
    const offer = beforeFilm.services.films.find(film => film.poster === poster);
    const pricedFilm = cinema.locator(`[data-film="${poster}"]`);
    assert.equal(await pricedFilm.innerText(), '$' + (offer.price / 100).toFixed(2));
    const watchedResponse = actionResponse(player, 'watchFilm');
    await pricedFilm.click();
    const watched = await (await watchedResponse).json();
    assert.equal(await review.count(), 0);
    assert.equal(watched.receipt.amount, offer.price);
    assert.equal(watched.snapshot.player.minutes, beforeFilm.minutes - offer.minutes);
    assert.equal(watched.snapshot.player.happiness, beforeFilm.happiness + offer.happiness);
    await cinema.getByText(/^Watched /).waitFor();
    await screenshot(player, 'special-venues-original-poster.png');

    const hospital = await visit(player, 'Campus & Civic', medicalName);
    assert.equal(await hospital.locator('[data-employee-portrait="hospital"]').count(), 1);
    const beforeMedical = (await snapshot(player)).player;
    assert.match(await btn(hospital, 'See doctor').innerText(),/\$40\.00/);
    const doctorResponse = actionResponse(player, 'medicalVisit');
    await btn(hospital, 'See doctor').click();
    const doctor = await (await doctorResponse).json();
    assert.equal(doctor.receipt.amount, 4000);
    assert.equal(doctor.snapshot.player.minutes, beforeMedical.minutes - beforeMedical.services.medical.doctor.minutes);
    assert.equal(doctor.snapshot.player.health, 100);
    await checkSourceImage(player, hospital.locator('[data-consultation-portrait="doctor"]'), 'hospital-doctor-v3.png');
    assert.equal(await hospital.locator('[data-employee-mouth="hospital"]').count(), 0);
    assert.equal(await hospital.locator('.portrait-background').count(), 1);
    await screenshot(player, 'special-venues-doctor.png');

    await btn(hospital, 'Dismiss greeting').click();
    assert.match(await btn(hospital, 'See Dietician').innerText(),/\$20\.00.*2h/);
    const dietResponse = actionResponse(player, 'medicalVisit');
    await btn(hospital, 'See Dietician').click();
    const diet = await (await dietResponse).json();
    assert.equal(diet.receipt.amount, 2000);
    assert.equal(diet.snapshot.player.minutes, doctor.snapshot.player.minutes - 120);
    await checkSourceImage(player, hospital.locator('[data-consultation-portrait="dietician"]'), 'hospital-dietician.png');
    assert.doesNotMatch(JSON.stringify(await snapshot(host)), /"(?:casinoValues|happiness|health|minutes|cash|services|film)"\s*:/);
    assert.doesNotMatch(await guest.locator('main#board').textContent(), /Your Health is back to full|Buffet comp earned|Watched /);
    assert.deepEqual(errors, []);

    for (const name of [playerName, guestName]) {
      const kick = btn(host, `Kick player ${name}`);
      await kick.click();
      await btn(host, 'Confirm kick').click();
      await kick.waitFor({ state: 'hidden' });
    }
  } finally {
    await browser.close();
  }
});
