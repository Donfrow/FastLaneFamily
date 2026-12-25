import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { openBrowser } from './browser.mjs';

const entry = process.env.FASTLANE_LAN_URL;
const { districts, locations } = JSON.parse(await readFile(
  new URL('../../packages/game-core/town-data.json', import.meta.url), 'utf8',
));
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const primary = [
  '.retail-item-title', '.retail-buy', '.course-title', '[data-study]', '.bank-buttons button',
  '.treatment-card button', '.press-desk-card button', '.tv-office-selection strong', '.casino-floor button',
  '.club-services button', '.apartment-info button', '.park-controls button', '.workplace-context',
  '.venue-actions button', '.catalog > p',
].join(',');

async function inspectVenue(tv, id) {
  const iframe = tv.locator('iframe[data-turn-cast][data-tv-projection]');
  const mirror = tv.frameLocator('iframe[data-turn-cast][data-tv-projection]');
  const venue = mirror.locator(`#board > .venue[data-venue="${id}"]`);
  await venue.waitFor();
  const scale = await iframe.evaluate(node => new DOMMatrix(getComputedStyle(node).transform).a);
  return venue.evaluate((node, { scale, primary }) => {
    const map = node.ownerDocument.querySelector('.map-frame').getBoundingClientRect();
    const box = node.getBoundingClientRect();
    const pixelSize = element => parseFloat(getComputedStyle(element).fontSize) * scale;
    const foregrounds = [...node.querySelectorAll(primary)].filter(element =>
      element.getClientRects().length && element.textContent.trim() && pixelSize(element) > 0,
    );
    return {
      width: box.width / map.width,
      fits: box.left >= map.left - 1 && box.right <= map.right + 1 &&
        box.top >= map.top - 1 && box.bottom <= map.bottom + 1,
      centered: Math.abs(box.left + box.width / 2 - map.left - map.width / 2) <= 2,
      heading: pixelSize(node.querySelector('h2')),
      controls: foregrounds.map(element => ({
        text: element.textContent.trim(), pixels: pixelSize(element),
      })),
    };
  }, { scale, primary });
}

async function withTurnCast(browser, baseURL, run, gameVersion) {
  const options = { baseURL, ignoreHTTPSErrors: true, reducedMotion: 'reduce' };
  const hostContext = await browser.newContext(options);
  const phoneContext = await browser.newContext({
    ...options, viewport: { width: 430, height: 800 }, isMobile: true, hasTouch: true,
  });
  const peerContext = await browser.newContext(options);
  try {
    const host = await hostContext.newPage();
    const phone = await phoneContext.newPage();
    const tv = await hostContext.newPage();
    await tv.setViewportSize({ width: 1280, height: 720 });
    const post = (context, path, data) => context.request.post(path, { headers: { Origin: baseURL }, data });
    const created = await post(hostContext, '/api/rooms', {
      capacity: 2, mode: 'turn-cast', gameVersion, transportProfile: 'career', openingProfile: 'guided', initialScene: 'clear', seed: 42,
    });
    assert.equal(created.status(), 201);
    const { snapshot: { code } } = await created.json();
    assert.equal((await post(phoneContext, '/api/join', { code, name: 'TV Viewer' })).status(), 201);
    assert.equal((await post(peerContext, '/api/join', { code, name: 'Peer' })).status(), 201);
    assert((await post(hostContext, '/api/host/display', {})).ok());
    await Promise.all([host.goto('/network'), phone.goto('/network'), tv.goto('/display')]);
    await button(host, 'Start game').click();
    return await run(phone, tv);
  } finally {
    await Promise.all([hostContext.close(), phoneContext.close(), peerContext.close()]);
  }
}

async function pick(phone, scope, name, choice) {
  await button(scope, name).tap();
  await button(phone.getByRole('dialog', { name, exact: true }), choice).tap();
}

async function visit(phone, location) {
  const district = districts.find(candidate => candidate.id === location.district);
  await pick(phone, phone, 'Map view', district.name);
  await button(phone, location.name).tap();
  const venue = phone.getByRole('region', { name: location.name + ' venue', exact: true });
  const travel = phone.getByRole('dialog', { name: 'Travel review', exact: true });
  await venue.or(travel).first().waitFor();
  if (await travel.isVisible()) {
    await travel.getByRole('radio', { name: 'Chauffeur', exact: true }).check();
    await button(travel, 'Confirm trip').tap();
  }
  await venue.waitFor();
  return venue;
}

async function checkPortraitVenue(venue) {
  const layout = await venue.evaluate(node => {
    const board = node.closest('#board');
    const meters = board.querySelector(':scope > .map-clocks').getBoundingClientRect();
    const box = node.getBoundingClientRect();
    const gutter = parseFloat(getComputedStyle(node).getPropertyValue('--venue-gutter')) || 0;
    const reachable = element => {
      const r = element.getBoundingClientRect();
      return r.width > 0 && r.height > 0 &&
        element.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    };
    return {
      gutter, gaps: [box.top - meters.bottom, innerHeight - box.bottom, box.left, innerWidth - box.right],
      phone: reachable(board.querySelector('.hud .map-hud-phone button')),
      close: reachable(node.querySelector('.panel-header .close')),
      exposed: [...board.querySelectorAll('.map-viewport button')].filter(reachable).length,
    };
  });
  assert(layout.gaps.every(gap => Math.abs(gap - layout.gutter) <= 1) && layout.phone && layout.close &&
    layout.exposed === 0, JSON.stringify(layout));
}

async function auditDistrict(browser, baseURL, district) {
  return withTurnCast(browser, baseURL, async (phone, tv) => {
    const visited = new Set();
    for (const location of locations.filter(place => place.district === district.id)) {
      try {
        const venue = await visit(phone, location);
        const measured = await inspectVenue(tv, location.id);
        const bubble = venue.locator('.greeting');
        const cast = tv.frameLocator('iframe[data-turn-cast][data-tv-projection]')
          .locator(`[data-venue="${location.id}"] .greeting`);
        if (['slum', 'gated', 'west-park', 'river-park'].includes(location.id)) {
          assert.equal(await bubble.count(), 0);
          assert.equal(await cast.count(), 0);
        } else {
          await cast.waitFor({timeout:4000});
          assert.equal(await cast.locator('span').innerText(), await bubble.locator('span').innerText());
          const scale = await tv.locator('iframe[data-turn-cast]').evaluate(frame =>
            new DOMMatrix(getComputedStyle(frame).transform).a);
          const readable = await cast.evaluate((el,scale)=>{
            const box = el.getBoundingClientRect();
            const venue = el.closest('.venue').getBoundingClientRect();
            const portrait = el.closest('.portrait')?.getBoundingClientRect();
            const tail = getComputedStyle(el,'::before');
            const y = box.top + el.clientTop + parseFloat(tail.top) + parseFloat(tail.height)/2;
            return parseFloat(getComputedStyle(el.querySelector('span')).fontSize)*scale >= 19.9 &&
              box.left>=venue.left && box.right<=venue.right && box.top>=venue.top && box.bottom<=venue.bottom &&
              (!portrait || Math.abs(y-portrait.top-portrait.height/2)*scale <= 3);
          },scale);
          assert(readable,'TV bubble should fit the venue and point at the speaker');
          if (await venue.getAttribute('data-workplace-venue')) {
            assert(await cast.evaluate(el => {
              const rail = el.closest('.right-rail');
              return rail && rail.clientWidth >= rail.closest('.venue-content').clientWidth * .25;
            }), 'TV workplace portraits should use the retail rail width');
          }
          assert(await bubble.evaluate(el=>{
            const rect = el.getBoundingClientRect();
            return parseFloat(getComputedStyle(el.querySelector('span')).fontSize)>=15 &&
              [[5,5],[rect.width/2,rect.height/2],[5,rect.height-5]].every(([x,y])=>
                el.contains(document.elementFromPoint(rect.left+x,rect.top+y)));
          }),'The entire bubble should intercept taps');
          await button(venue,'Dismiss greeting').waitFor();
          if (location.id==='corner') await bubble.tap({position:{x:5,y:5}});
          else await bubble.locator('span').tap();
          await Promise.all([bubble,cast].map(el=>el.waitFor({state:'hidden',timeout:2500})));
        }
        await checkPortraitVenue(venue);
        assert(measured.fits && measured.centered && measured.width >= .9, JSON.stringify(measured));
        assert(measured.heading >= 23, JSON.stringify(measured));
        assert(measured.controls.length > 0 && measured.controls.every(control => control.pixels >= 18),
          JSON.stringify(measured.controls));
        visited.add(location.id);
        await button(venue, 'Close venue').tap();
        await venue.waitFor({ state: 'hidden' });
      } catch (error) {
        throw new Error(`${location.name} (${location.id}): ${error.message}`, { cause: error });
      }
    }
    return visited;
  });
}

test('TV shows the selected business and job level without clipping', {
  timeout: 45_000, skip: !entry && 'Set FASTLANE_LAN_URL to a running FastLaneFamily server',
}, async () => {
  const browser = await openBrowser();
  try {
    await withTurnCast(browser, new URL(entry).origin, async (phone, tv) => {
      phone.setDefaultTimeout(8000);
      const venue = await visit(phone, locations.find(place => place.id === 'employment'));
      await button(venue, 'Dismiss greeting').tap();
      const mirror = tv.frameLocator('iframe[data-turn-cast][data-tv-projection]');
      const summary = mirror.locator('.tv-office-selection');
      await summary.getByText('All businesses').waitFor({timeout:5000});
      await pick(phone, venue, 'Business', 'Leaky Valve Chemical');
      await pick(phone, venue, 'Job level', 'Management');
      await summary.getByText('Management').waitFor({timeout:5000});
      assert.deepEqual(await summary.locator('strong').allTextContents(), ['Leaky Valve Chemical', 'Management']);
      assert.equal(await mirror.locator('#office-business-label').isVisible(), false);
      assert(await summary.evaluate(node => {
        const rail = node.closest('.rail').getBoundingClientRect();
        const box = node.getBoundingClientRect();
        return box.left >= rail.left && box.right <= rail.right && box.top >= rail.top &&
          box.bottom <= rail.bottom && node.scrollWidth <= node.clientWidth;
      }));
    });
  } finally {
    await browser.close();
  }
});

test('every town location uses the readable TV venue layout', {
  timeout: 240_000, skip: !entry && 'Set FASTLANE_LAN_URL to a running FastLaneFamily server',
}, async () => {
  const browser = await openBrowser();
  try {
    const visits = [];
    for (let index = 0; index < districts.length; index += 3) {
      visits.push(...await Promise.all(districts.slice(index, index + 3)
        .map(district => auditDistrict(browser, new URL(entry).origin, district))));
    }
    assert.deepEqual(new Set(visits.flatMap(visited => [...visited])), new Set(locations.map(place => place.id)));
  } finally {
    await browser.close();
  }
});

test('TV store previews fill the available width and stay readable through purchase', {
  timeout: 60_000, skip: !entry && 'Set FASTLANE_LAN_URL to a running FastLaneFamily server',
}, async () => {
  const browser = await openBrowser();
  try {
    for (const [version, store, item] of [['2.3', 'pizza', 'high-ground-signature'], ['2.4', 'corner', 'corner-beans']]) {
      await withTurnCast(browser, new URL(entry).origin, async (phone, tv) => {
        const venue = await visit(phone, locations.find(place => place.id === store));
        const offset = await venue.locator('.portrait .greeting').evaluate((bubble, mouth) => {
          const portrait = bubble.parentElement;
          const tail = getComputedStyle(bubble, '::before');
          const tip = bubble.getBoundingClientRect().top + bubble.clientTop + parseFloat(tail.top) + .7 * parseFloat(tail.height);
          return tip - portrait.getBoundingClientRect().top - portrait.clientHeight * mouth;
        }, store === 'pizza' ? .58 : .45);
        assert(Math.abs(offset) < 2, 'Phone speech should point at the speaking layer');
        await button(venue, 'Dismiss greeting').tap();
        const cast = tv.frameLocator('iframe[data-turn-cast][data-tv-projection]').locator('.retail-venue');
        const art = cast.locator('.right-rail-details > .item-art');
        const idle = await art.evaluate(async image => {
          await image.decode();
          return image.clientHeight / ((image.parentElement.clientWidth - 10) * image.naturalHeight / image.naturalWidth);
        });
        assert(idle >= .95, 'TV rotation should use a full-size preview');
        await venue.locator(`.retail-item-title[data-item="${item}"]`).tap();
        await cast.locator('.retail-inspector').waitFor();
        const preview = await art.evaluate(async image => {
          await image.decode();
          const panel = image.parentElement;
          const body = panel.querySelector('.retail-inspector-body');
          return {
            height: image.clientHeight,
            expected: (panel.clientWidth - 10) * image.naturalHeight / image.naturalWidth,
            description: body.clientHeight,
          };
        });
        assert(preview.height >= preview.expected * .95 && preview.description > 0, JSON.stringify(preview));
        await venue.locator(`[data-buy-item="${item}"]`).tap();
        await cast.locator('.purchase').waitFor();
        assert(preview.height >= await art.evaluate(image => image.clientHeight) - 1);
      }, version);
    }
  } finally {
    await browser.close();
  }
});

test('large TV categories keep their height when a store receipt appears', {
  timeout: 60_000, skip: !entry && 'Set FASTLANE_LAN_URL to a running FastLaneFamily server',
}, async () => {
  const browser = await openBrowser();
  try {
    for (const store of ['corner', 'dollar']) {
      await withTurnCast(browser, new URL(entry).origin, async (phone, tv) => {
        await tv.setViewportSize({ width: 1280, height: 600 });
        const venue = await visit(phone, locations.find(place => place.id === store));
        await button(venue, 'Dismiss greeting').tap();
        await tv.locator('select[data-tv-option=scale]').selectOption('Extra Large', { force: true });
        const cast = tv.frameLocator('iframe[data-turn-cast][data-tv-projection]').locator('.retail-venue');
        const filters = cast.locator('.retail-filters');
        const heights = () => filters.locator('button').evaluateAll(rows => rows.map(row => row.clientHeight));
        await filters.waitFor();
        const before = await heights();
        assert(before.length > 0);
        await venue.locator(`[data-buy-item="${store}-beans"]`).tap();
        await cast.locator('.purchase').waitFor();
        assert.deepEqual(await heights(), before, store);
        assert(await filters.evaluate(nav => nav.scrollHeight <= nav.clientHeight + 1 &&
          [...nav.querySelectorAll('button')].every(row => row.scrollHeight <= row.clientHeight + 1)), store);
        assert(await cast.locator('.purchase').evaluate(el => el.clientHeight >= parseFloat(getComputedStyle(el).lineHeight)));
      }, '2.4');
    }
  } finally {
    await browser.close();
  }
});

test('a purchase starts a fresh seven-second bubble on the phone and TV', {
  timeout: 45_000, skip: !entry && 'Set FASTLANE_LAN_URL to a running FastLaneFamily server',
}, async () => {
  const browser = await openBrowser();
  try {
    await withTurnCast(browser, new URL(entry).origin, async (phone, tv) => {
      const venue = await visit(phone, locations.find(place => place.id === 'pizza'));
      const bubble = venue.locator('.greeting');
      const cast = tv.frameLocator('iframe[data-turn-cast][data-tv-projection]').locator('.venue .greeting');
      await cast.waitFor();
      const welcome = await bubble.locator('span').innerText();
      await phone.waitForTimeout(2500);
      await venue.locator('[data-buy-item="high-ground-signature"]').tap();
      await venue.locator('.purchase').waitFor();
      const reply = await bubble.locator('span').innerText();
      assert.notEqual(reply,welcome);
      await cast.getByText(reply,{exact:true}).waitFor();
      const started = Date.now();
      await Promise.all([bubble,cast].map(el=>el.waitFor({state:'hidden',timeout:9000})));
      assert(Date.now()-started>5500,'The original greeting deadline must not clear a newer reply');
      assert(await venue.locator('.purchase').isVisible());
    });
  } finally {
    await browser.close();
  }
});

async function assertReadableDialog(tv, name, action) {
  const iframe = tv.locator('iframe[data-turn-cast][data-tv-projection]');
  const mirror = tv.frameLocator('iframe[data-turn-cast][data-tv-projection]');
  const dialog = mirror.getByRole('dialog', { name, exact: true });
  await dialog.waitFor();
  const control = button(dialog, action);
  await control.waitFor();
  const scale = await iframe.evaluate(node => new DOMMatrix(getComputedStyle(node).transform).a);
  const frame = await iframe.boundingBox();
  const box = await dialog.boundingBox();
  const map = await mirror.locator('.map-frame').boundingBox();
  assert(box.x >= frame.x - 1 && box.y >= frame.y - 1 &&
    box.x + box.width <= frame.x + frame.width + 1 && box.y + box.height <= frame.y + frame.height + 1, name);
  assert(Math.abs(box.x + box.width / 2 - map.x - map.width / 2) <= 2, `${name} centers on the map`);
  const size = await control.evaluate(node => parseFloat(getComputedStyle(node).fontSize));
  assert(size * scale >= 19, `${name} / ${action} measured ${size * scale}px`);
  const headingSize = await dialog.getByRole('heading', { name, exact: true })
    .evaluate(node => parseFloat(getComputedStyle(node).fontSize));
  assert(headingSize * scale >= 23, `${name} heading measured ${headingSize * scale}px`);
}

test('secondary location screens and a bank confirmation are readable on TV', {
  timeout: 90_000, skip: !entry && 'Set FASTLANE_LAN_URL to a running FastLaneFamily server',
}, async () => {
  const browser = await openBrowser();
  try {
    await withTurnCast(browser, new URL(entry).origin, async (phone, tv) => {
      const location = id => locations.find(place => place.id === id);
      const library = await visit(phone, location('library'));
      await button(library,'Dismiss greeting').tap();
      assert.equal(await library.locator('option').filter({hasText:'Job Applications'}).count(),0);
      await pick(phone, library, 'Library services', 'Online Payments');
      const payments = phone.getByRole('dialog', { name: 'Online Payments', exact: true });
      await assertReadableDialog(tv, 'Online Payments', 'Back to Library');
      await button(payments, 'Close online payments').tap();
      await button(library, 'Close venue').tap();
      await library.waitFor({ state: 'hidden' });

      const bank = await visit(phone, location('bank'));
      await button(bank,'Dismiss greeting').tap();
      await bank.getByLabel('Amount ($)', { exact: true }).fill('25');
      await button(bank, 'Deposit').tap();
      await assertReadableDialog(tv, 'Review deposit', 'Confirm deposit');
      await button(phone.getByRole('dialog', { name: 'Review deposit' }), 'Cancel').tap();
    });
  } finally {
    await browser.close();
  }
});

test('phone destinations and delivery checkout are readable on TV', {
  timeout: 90_000, skip: !entry && 'Set FASTLANE_LAN_URL to a running FastLaneFamily server',
}, async () => {
  const browser = await openBrowser();
  try {
    await withTurnCast(browser, new URL(entry).origin, async (phone, tv) => {
      phone.setDefaultTimeout(8000);
      tv.setDefaultTimeout(8000);
      const store = await visit(phone, locations.find(place => place.id === 'best'));
      await button(store,'Dismiss greeting').tap();
      await pick(phone, store, 'Category', 'Phones');
      await button(store.locator('.catalog'), /^Fewster Smart/).tap();
      await button(store, /^Buy Fewster Smart for /).tap();
      await store.getByText(/Bought Fewster Smart/).first().waitFor();
      await button(store, 'Close venue').tap();
      await store.waitFor({ state: 'hidden' });
      await button(phone, 'Phone').tap();
      const menu = phone.getByRole('dialog', { name: 'Phone', exact: true });

      assert.equal(await button(menu,'Job Applications').count(),0);
      await button(menu,'Go to').tap();
      const directory = phone.getByRole('dialog',{name:'Go to',exact:true});
      await pick(phone,directory,'Category','Travel');
      const mirror = tv.frameLocator('iframe[data-turn-cast][data-tv-projection]');
      await mirror.locator('.phone-destinations [data-go="wally"]').waitFor();
      await mirror.locator('.phone-destinations [data-go="bank"]').waitFor({state:'detached'});
      await button(directory,'Back to Phone').tap();

      for (const { app, item, order, review, confirm } of [
        { app: 'Puber Eats', item: /^Garden Salad Poutine/, order: 'Order Now',
          review: 'Review food order', confirm: 'Confirm order' },
        { app: 'Sherwood Prime', item: /^WallyCool Barely Cool Mini Fridge/, order: 'Place order',
          review: 'Review package order', confirm: 'Confirm package order' },
      ]) {
        await button(menu, app).tap();
        const delivery = phone.getByRole('dialog', { name: app, exact: true });
        await delivery.getByRole('button', { name: item }).tap();
        await assertReadableDialog(tv, app, order);
        await button(delivery, order).tap();
        await assertReadableDialog(tv, review, confirm);
        const checkout = phone.getByRole('dialog', { name: review, exact: true });
        await button(checkout, 'Cancel').tap();
        await checkout.waitFor({ state: 'hidden' });
        await button(delivery, 'Back to Phone').tap();
      }
    });
  } finally {
    await browser.close();
  }
});
