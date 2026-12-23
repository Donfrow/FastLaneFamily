import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openRooms } from '../../apps/server/rooms.mjs';
import { apply, beginWeek, createMatch, projectPlayer, projectPublic, quoteTravel } from '../../packages/game-core/index.ts';
import { initialHiring } from '../../packages/game-core/hiring.ts';
import { closeWeeklyUpdates, openBrowser } from './browser.mjs';
import { openSeededLan } from './seeded-lan.mjs';

const entry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const press = (scope, name) => scope.getByRole('button', { name, exact: typeof name === 'string' });
const travel = 'jones-travel';
const venueMusic = 'poutinepalace';
const effect = 'sfx_(buy|work|rentdue|hourslost)';
const privateCue = `${travel}|${venueMusic}|${effect}|weekend`;
const audioFixtures = { viewport: { width: 1366, height: 768 }, ignoreHTTPSErrors: true, reducedMotion: 'reduce' };

async function instrument(page) {
  page.setDefaultTimeout(12_000);
  await page.addInitScript(() => {
    window.qaAudio = [];
    window.qaPlayedAudio = [];
    const NativeAudio = window.Audio;
    window.Audio = class extends NativeAudio {
      constructor(...args) {
        super(...args);
        window.qaAudio.push(this);
        this.addEventListener('playing',() => window.qaPlayedAudio.push(this.currentSrc || this.src));
      }
    };
  });
}

async function waitForLive(page, source) {
  await page.waitForFunction(source => window.qaAudio.some(audio => new RegExp(source).test(audio.currentSrc) &&
    !audio.paused && audio.currentTime > 0.04 && Number.isFinite(audio.duration) && audio.duration > 0), source);
}

async function count(page, source) {
  return page.evaluate(source => window.qaAudio.filter(audio => new RegExp(source).test(audio.currentSrc || audio.src)).length, source);
}

async function quiet(page, source) {
  const playing = await page.evaluate(source => window.qaAudio.map(audio => ({ source: audio.currentSrc || audio.src, paused: audio.paused }))
    .filter(audio => new RegExp(source).test(audio.source) && !audio.paused).map(audio => audio.source), source);
  assert.deepEqual(playing, [], `Paused category or prior player is audible: ${source}`);
}

async function configure(page, options) {
  await press(page, 'Phone').click();
  await press(page, 'Game Settings').click();
  const panel = page.getByRole('dialog', { name: 'Game Settings' });
  const music = panel.getByRole('checkbox', { name: 'Play music' });
  const effects = panel.getByRole('checkbox', { name: 'Enable sound effects' });
  if (options.music !== undefined) await music.setChecked(options.music);
  if (options.effects !== undefined) await effects.setChecked(options.effects);
  assert.equal(await music.isChecked(), options.expectedMusic);
  assert.equal(await effects.isChecked(), options.expectedEffects);
  await press(panel, 'Back to Phone').click();
  await press(page, 'Close Phone').click();
}

test('Chrome independently suppresses music or effects across trips, receipts, private notices and the next briefing', { timeout: 100_000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage(audioFixtures);
    await instrument(page);
    await page.goto(entry);
    await press(page, 'Play on one screen').click();
    await page.getByRole('combobox', { name: 'Opening profile' }).selectOption('guided');
    await page.getByLabel('Town seed').fill('5');
    await waitForLive(page, 'introtheme');
    await press(page, 'Start game').click();
    await press(page, 'Ready').click();
    await configure(page, { effects: false, expectedEffects: false, expectedMusic: true });
    await page.getByRole('combobox', { name: 'Map view' }).selectOption({ label: 'Main Street' });
    await press(page, 'Poutine Palace').click();
    await page.getByRole('radio', { name: 'Rideshare' }).check();
    await press(page, 'Confirm trip').click();
    await waitForLive(page, travel);
    const cafe = page.getByRole('region', { name: 'Poutine Palace venue' });
    await cafe.waitFor();
    const greeting = press(cafe, 'Dismiss greeting');
    if (await greeting.isVisible()) await greeting.click();
    await waitForLive(page, venueMusic);
    await press(cafe, /^Garden Salad Poutine/).click();
    await press(cafe, /^Buy Garden Salad Poutine/).click();
    await cafe.getByText(/Bought Garden Salad Poutine/).waitFor();
    assert.equal(await count(page, 'sfx_buy'), 0, 'Disabled effects must not emit a purchase sound');
    await waitForLive(page, venueMusic);

    await configure(page, { music: false, effects: true, expectedMusic: false, expectedEffects: true });
    await quiet(page, `${venueMusic}|${travel}`);
    await press(cafe, /^Work shift/).click();
    await waitForLive(page, 'sfx_work');
    await quiet(page, `${venueMusic}|${travel}`);
    await press(page, 'End Week').click();
    await page.getByRole('heading', { name: 'Pass to Player 2' }).waitFor();
    await quiet(page, privateCue);
    await press(page, 'Ready').click();
    await quiet(page, privateCue);
    await configure(page, { music: true, effects: true, expectedMusic: true, expectedEffects: true });
    await press(page, 'End Week').click();
    await press(page, 'Ready').waitFor();
    await quiet(page, 'cbcnews|sfx_news');
    await quiet(page, privateCue);

    await press(page, 'Ready').click();
    const weekend = page.getByRole('complementary', { name: 'What You Did This Weekend' });
    const hours = page.getByRole('complementary', { name: 'Hours Lost' });
    await weekend.waitFor();
    await waitForLive(page, '/weekend[.-]');
    await quiet(page, 'cbcnews|sfx_news');
    await press(weekend, 'Dismiss weekend').click();
    await closeWeeklyUpdates(page);
    const bulletin = page.getByRole('dialog', { name: 'CBC Town Edition' });
    await bulletin.waitFor();
    await waitForLive(page, 'sfx_news');
    assert.equal(await count(page, 'cbcnews'), 0, 'The news alert plays without CBC music');
    await press(bulletin, 'Close newspaper').click();
    await configure(page, { effects: false, expectedMusic: true, expectedEffects: false });
    await press(page, 'End Week').click();
    await page.getByRole('heading', { name: 'Pass to Player 2' }).waitFor();
    await quiet(page, privateCue);
    await press(page, 'Ready').click();
    await weekend.waitFor();
    await waitForLive(page, '/weekend[.-]');
    await press(weekend, 'Dismiss weekend').click();
    await hours.waitFor();
    await quiet(page, 'sfx_hourslost');
    await closeWeeklyUpdates(page);
    await configure(page, { music: false, effects: true, expectedMusic: false, expectedEffects: true });
  } finally {
    await browser.close();
  }
});

for (const [kind, destination, hearsCue] of [['exact arrival', 'Corner Stop Convenience', true], ['partial trip', 'Lucky Strike Casino', true], ['muted partial trip', 'Lucky Strike Casino', false]]) {
  test(`Travel using the last hours plays the finishing cue once and respects Ready and sound settings (${kind})`, { timeout: 45_000 }, async () => {
    const browser = await openBrowser();
    try {
      const page = await browser.newPage(audioFixtures);
      await instrument(page);
      await page.goto(entry);
      await press(page, 'Play on one screen').click();
      await page.getByRole('combobox', { name: 'Opening profile' }).selectOption('guided');
      await page.getByLabel('Town seed', { exact: true }).fill('42');
      await press(page, 'Start game').click();
      await press(page, 'Ready').click();
      if (!hearsCue) await configure(page, { effects: false, expectedEffects: false, expectedMusic: true });

      const camera = page.getByRole('combobox', { name: 'Map view' });
      await camera.selectOption({ label: 'Main Street' });
      await press(page, 'Poutine Palace').click();
      await page.getByRole('radio', { name: 'Rideshare' }).check();
      await press(page, 'Confirm trip').click();
      const cafe = page.getByRole('region', { name: 'Poutine Palace venue' });
      await cafe.waitFor();
      for (let shift = 0; shift < 7; shift++) await press(cafe, /^Work shift/).click();
      await press(cafe, 'Close venue').click();
      assert.match(await page.locator('.map-clock-time progress').getAttribute('aria-valuetext'), /1h\s*30m remaining/);
      await press(page, 'Phone').click();
      await press(page, 'Travel').click();
      const travelApp = page.getByRole('dialog', { name: 'Travel' });
      await travelApp.getByRole('combobox', { name: 'Travel mode' }).selectOption({ label: 'Walk' });
      await press(travelApp, 'Back to Phone').click();
      await press(page, 'Close Phone').click();
      await camera.selectOption({ label: kind === 'exact arrival' ? 'Main Street' : 'City Map' });
      await press(page, destination).click();
      if (kind === 'exact arrival') {
        await press(page, 'Confirm trip').click();
        const venue = page.getByRole('region', { name: destination + ' venue' });
        await venue.waitFor();
        assert.equal(await press(page, 'Ready').count(),0);
        await page.waitForFunction(() => window.qaPlayedAudio.some(source => /sfx_endturn/.test(source)));
        await press(venue, 'Close venue').click();
      }
      await page.getByRole('heading', { name: 'Pass to Player 2' }).waitFor();
      assert.equal(await page.getByRole('region', { name: destination + ' venue' }).count(), 0);
      if (hearsCue) await page.waitForFunction(() => window.qaPlayedAudio.some(source => /sfx_endturn/.test(source)));
      assert.equal(await count(page, 'sfx_endturn'), Number(hearsCue));

      await press(page, 'Ready').click();
      await quiet(page, 'sfx_endturn');
      assert.equal(await count(page, 'sfx_endturn'), Number(hearsCue));
    } finally {
      await browser.close();
    }
  });
}

test('Remote Phone apps pause venue music while the Library terminal preserves it', { timeout: 45_000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage(audioFixtures);
    await instrument(page);
    await page.goto(entry);
    await press(page, 'Play on one screen').click();
    await press(page, 'Start game').click();
    await press(page, 'Ready').click();
    const camera = page.getByRole('combobox', { name: 'Map view' });
    await camera.selectOption({ label: 'Retail Park' });
    await press(page, 'Best Buyish').click();
    await press(page, 'Confirm trip').click();
    const store = page.getByRole('region', { name: 'Best Buyish venue' });
    await store.waitFor();
    const greeting = press(store, 'Dismiss greeting');
    if (await greeting.isVisible()) await greeting.click();
    await press(store, 'Phones').click();
    await press(store.locator('.catalog'), /^Fewster Smart/).click();
    await press(store, /^Buy Fewster Smart for /).click();
    await waitForLive(page, 'bestbuyish');
    await press(page, 'Phone').click();

    const phone = page.getByRole('dialog', { name: 'Phone' });
    for (const app of ['Job Applications', 'Sherwood Prime']) {
      await press(phone, app).click();
      const dialog = page.getByRole('dialog', { name: app, exact: true });
      await dialog.waitFor();
      await quiet(page, 'bestbuyish|' + travel);
      await press(dialog, app === 'Job Applications' ? 'Close Job Applications' : 'Back to Phone').click();
      await waitForLive(page, 'bestbuyish');
    }

    await press(phone, 'Close Phone').click();
    await press(store, 'Close venue').click();
    await camera.selectOption({ label: 'Campus & Civic' });
    await press(page, 'Magic Bullet Book Repository').click();
    await press(page, 'Confirm trip').click();
    const library = page.getByRole('region', { name: 'Magic Bullet Book Repository venue' });
    await waitForLive(page, 'bookdepot');
    await press(library, 'Job Applications').click();
    await page.getByRole('dialog', { name:'Job Applications', exact:true }).waitFor();
    await waitForLive(page, 'bookdepot');
  } finally {
    await browser.close();
  }
});

test('A real online denial from the rules plays only in the affected LAN controller', { timeout: 45_000 }, async () => {
  const job = 'bank:president';
  const match = createMatch({ names: ['Applicant', 'Neighbor'], mode: 'simultaneous', seed: 42 });
  match.week = 2;
  match.seats[0].nextPenalty = 60;
  const hiring = match.seats[0].hiring = initialHiring();
  hiring.pending.push({ job, channel: 'computer', filedWeek: 1, dueWeek: 2, filedVersion: 0, filedHireSerial: 0 });
  const game = beginWeek(match);
  const view = projectPublic(game);
  assert.equal(projectPlayer(game, 1).hiring.results[job].status, 'Denied');
  assert.deepEqual(projectPlayer(game, 2).employmentNotices, []);
  const browser = await openBrowser();
  try {
    const openController = async seat => {
      const page = await browser.newPage(audioFixtures);
      await instrument(page);
      await page.addInitScript(()=>localStorage.setItem('flf-music','off'));
      let current = game;
      const snapshot = {
        type: 'snapshot', role: 'player', mode: game.mode, capacity: 2, code: 'AUD123', revision: 1, serverTime: Date.now(),
        game: view, seats: view.seats.map(({id,name,portrait}) => ({id,name,portrait,presence:'connected'})),
        player: projectPlayer(game, seat), seat,
      };
      await page.route('**/api/session', route => route.fulfill({json:{snapshot}}));
      await page.route('**/api/action', route => {
        const {command} = route.request().postDataJSON();
        const {state,receipt} = apply(current,command,Date.now());
        current = state;
        snapshot.revision++;
        snapshot.player = projectPlayer(current,seat);
        snapshot.game = projectPublic(current);
        return route.fulfill({json:{snapshot,receipt}});
      });
      await page.routeWebSocket('**/live', () => {});
      await page.goto(new URL('/network', entry).href);
      await closeWeeklyUpdates(page,async card=>{
        if (await card.getAttribute('data-weekly-notice') === 'dismiss-hours' && seat === 1) {
          await waitForLive(page,'sfx_hourslost');
          await quiet(page, `${travel}|${venueMusic}|weekend|cbcnews`);
        }
        if (await card.getAttribute('data-weekly-notice') === 'dismiss-employment') {
          await quiet(page,'sfx_hourslost');
          assert.equal(seat,1);
          await card.getByRole('heading', { name: 'Application declined', exact: true }).waitFor();
          await waitForLive(page,'sfx_nojob');
        }
      });
      return page;
    };
    const [owner, peer] = await Promise.all([1, 2].map(openController));
    assert.equal(await owner.evaluate(()=>window.qaPlayedAudio.filter(src=>/sfx_hourslost/.test(src)).length),1);
    assert.equal(await owner.evaluate(()=>window.qaPlayedAudio.filter(src=>/sfx_nojob/.test(src)).length),1);
    assert.equal(await peer.getByRole('heading', { name: 'Application declined', exact: true }).count(), 0);
    assert.equal(await count(peer, 'sfx_nojob'), 0);
    await quiet(owner, 'sfx_nojob');
  } finally {
    await browser.close();
  }
});

for (const [destination, label, district, exact] of [
  ['threads', 'Threads', 'Main Street', true],
  ['casino', 'Lucky Strike Casino', 'South End', false],
]) {
  test(`LAN travel exhaustion is audible only on the finishing controller once (${exact ? 'exact' : 'partial'})`, { timeout: 45_000 }, async () => {
    const rooms = openRooms(':memory:', { grace: 30000, briefing: 300, changed: () => {} });
    const now = Date.now();
    const { room, token: hostToken } = rooms.create({ capacity: 2, mode: 'simultaneous', seed: 42 }, now);
    const tokens = ['Finishing controller', 'Continuing controller'].map(name => {
      const { token, seat } = rooms.join(room, name, undefined, now);
      rooms.setPresence(room, seat, true, now);
      return token;
    });
    rooms.start(room, now);
    room.match = beginWeek(room.match);
    room.briefingUntil = null;
    const seat = room.match.seats[0];
    seat.location = 'poutine';
    const fullTrip = quoteTravel(room.match, seat.id, destination, 'walk');
    seat.minutes = exact ? fullTrip.minutes : fullTrip.minutes - 1;
    const quote = quoteTravel(room.match, seat.id, destination, 'walk');
    assert.deepEqual([quote.minutes, quote.arrives], [seat.minutes, exact]);
    const authority = await openSeededLan(room);
    let browser;
    try {
      browser = await openBrowser({ confirmTravelDestination: false });
      const [owner, peer, host] = await Promise.all([...tokens, hostToken].map(async token => {
        const page = await browser.newPage({ ...audioFixtures, baseURL: authority.baseURL });
        await instrument(page);
        await page.context().addCookies([{
          url: authority.baseURL, name: 'flf_session', value: room.code + '.' + token, httpOnly: true,
        }]);
        await page.goto('/network');
        return page;
      }));
      await Promise.all([owner, peer].map(page => press(page, 'End Week').waitFor()));
      await host.getByRole('heading', { name: `Room ${room.code}`, exact: true }).waitFor();
      await owner.getByRole('combobox', { name: 'Map view' }).selectOption({ label: district });
      await press(owner, label).click();
      const waiting = owner.getByRole('heading', { name: 'Waiting for other players', exact: true });
      if (exact) {
        const venue = owner.getByRole('region', { name: label + ' venue', exact: true });
        await venue.waitFor();
        assert.equal(await waiting.count(), 0);
        const {snapshot:{player}} = await (await owner.request.get('/api/session')).json();
        assert.equal(player.minutes,0);
        assert.equal(player.settleOnVenueExit,true);
        await owner.waitForFunction(() => window.qaPlayedAudio.some(source => /sfx_endturn/.test(source)));
        await press(venue, 'Close venue').click();
      }
      await waiting.waitFor();
      await owner.waitForFunction(() => window.qaPlayedAudio.some(source => /sfx_endturn/.test(source)));
      assert.equal(await count(owner, 'sfx_endturn'), 1);
      assert.equal(await count(peer, 'sfx_endturn'), 0);
      assert.equal(await count(host, 'sfx_endturn'), 0);

      const settled = (await (await owner.request.get('/api/session')).json()).snapshot.player;
      assert.deepEqual([settled.phase, settled.recap.endedByTravel, settled.recap.endedEnRouteTo],
        ['finished', exact ? undefined : true, exact ? undefined : destination]);
      await owner.reload();
      await waiting.waitFor();
      assert.equal(await count(owner, 'sfx_endturn'), 0, 'Reloading a settled week cannot replay its sound');
    } finally {
      try { await browser?.close(); } finally { await authority.close(); }
    }
  });
}
