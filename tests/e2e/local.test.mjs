import assert from 'node:assert/strict';
import { test } from 'node:test';
import { milestone } from '../fixtures/local-playable.mjs';
import { browserDiagnostics, openBrowser, screenshot } from './browser.mjs';

const entry = process.env.FASTLANE_WEB_URL ?? 'http://localhost:5173/';
const fareText = dollars(milestone.route.fare);
const mealText = dollars(milestone.purchase.price);

function dollars(cents) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100);
}

function selector(page) {
  return {
    board: page.getByRole('main', { name: /city map/i }),
    startLocal: page.getByRole('button', { name: 'Play on one screen', exact: true }),
    start: page.getByRole('button', { name: /^start game$/i }),
    ready: page.getByRole('button', { name: /^ready$/i }),
    end: page.getByRole('button', { name: /^end week$/i }),
    mapView: page.getByRole('combobox', { name: /^map view$/i }),
    destination: page.getByRole('button', { name: milestone.destination, exact: true }),
    rideshare: page.getByRole('radio', { name: /rideshare/i }),
    confirmTrip: page.getByRole('button', { name: /^confirm trip$/i }),
    cancel: page.getByRole('button', { name: /^cancel$/i }),
    item: page.getByRole('button', { name: /^Garden Salad Poutine/i }),
    buy: page.getByRole('button', { name: /^buy Garden Salad Poutine/i }),
    work: page.getByRole('button', { name: 'Work shift', exact: true }),
  };
}

test('One-screen setup uses the available height before it needs to scroll', async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 840 }, ignoreHTTPSErrors: true });
    await page.goto(entry);
    const { startLocal, start, ready } = selector(page);
    await startLocal.click();
    const setup = page.locator('.overlay').filter({ has: page.locator('#setup') });
    const dimensions = () => setup.evaluate(panel => {
      const panelBounds = panel.getBoundingClientRect();
      const startBounds = panel.querySelector('button[type="submit"]').getBoundingClientRect();
      return {
        topMargin: panelBounds.top,
        bottomMargin: window.innerHeight - panelBounds.bottom,
        height: panel.clientHeight,
        contentHeight: panel.scrollHeight,
        startInside: startBounds.top >= panelBounds.top && startBounds.bottom <= panelBounds.bottom,
      };
    });
    const desktop = await dimensions();
    assert.equal(desktop.height, desktop.contentHeight, JSON.stringify(desktop));
    assert(desktop.startInside);
    assert(desktop.topMargin >= 12 && desktop.bottomMargin >= 12);

    await page.getByRole('combobox', { name: 'Players', exact: true }).selectOption('6');
    await page.setViewportSize({ width: 740, height: 360 });
    const compact = await dimensions();
    assert(compact.height < compact.contentHeight);
    assert(compact.topMargin >= 12 && compact.topMargin <= 24);
    assert(compact.bottomMargin >= 12 && compact.bottomMargin <= 24);
    await start.focus();
    assert((await dimensions()).startInside);
    await page.keyboard.press('Enter');
    await show(ready);
  } finally {
    await browser.close();
  }
});

test('The local week opens with a public notice and later seats still pass the device', async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ ignoreHTTPSErrors: true, reducedMotion: 'reduce' });
    await page.goto(entry);
    const { startLocal, start, ready, end } = selector(page);
    await startLocal.click();
    await page.getByRole('textbox', { name: 'Player 1', exact: true }).fill('Cedar');
    await page.getByRole('textbox', { name: 'Player 2', exact: true }).fill('Maple');
    await start.click();
    const notice = page.getByRole('region', { name: 'Start of week', exact: true });
    for (const week of [1, 2]) {
      const heading = notice.getByRole('heading', { name: `Week ${week} - Cedar`, exact: true });
      await show(heading);
      assert.doesNotMatch(await notice.innerText(), /Cedar goes first|Pass to Cedar/);
      assert.equal(await page.getByRole('region', { name: 'Pass the device', exact: true }).count(), 0);
      assert.equal(await page.locator('#board .private').count(), 0);
      assert(await ready.evaluate(button => button === document.activeElement));
      if (week === 2) break;
      await heading.click();
      assert(await notice.isVisible());
      await page.locator('.map-frame').click({ position: { x: 10, y: 10 } });
      await show(page.locator('.hud').getByText('Cedar', { exact: true }));
      assert.deepEqual(await page.locator('[data-pawn]').evaluateAll(pawns => pawns.map(pawn => pawn.dataset.pawn)), ['1']);
      const headerStyle = await page.locator('.map-header').evaluate(header => {
        const boxes = [...header.querySelectorAll('.map-status > span')].map(box => {
          const style = getComputedStyle(box);
          return { background: style.backgroundColor, border: style.borderTopWidth };
        });
        const terrain = getComputedStyle(header.parentElement, '::before').backgroundImage;
        const map = getComputedStyle(header.parentElement.querySelector('.map-frame')).backgroundImage;
        return { background: getComputedStyle(header).backgroundColor, boxes, terrain, map };
      });
      assert.equal(headerStyle.background, 'rgba(0, 0, 0, 0)');
      assert.notEqual(headerStyle.terrain, 'none');
      assert.equal(headerStyle.terrain, headerStyle.map);
      assert.equal(headerStyle.boxes.length, 2);
      assert(headerStyle.boxes.every(box => box.background !== headerStyle.background && box.border === '1px'));
      await end.click();
      await show(page.getByRole('region', { name: 'Pass the device', exact: true })
        .getByRole('heading', { name: 'Pass to Maple', exact: true }));
      await ready.click();
      assert.deepEqual(await page.locator('[data-pawn]').evaluateAll(pawns => pawns.map(pawn => pawn.dataset.pawn)), ['2']);
      await end.click();
    }
  } finally {
    await browser.close();
  }
});

async function show(locator) {
  await locator.waitFor({ state: 'visible', timeout: 8_000 });
}

async function contains(page, text) {
  await show(page.getByText(text, { exact: false }).first());
}

async function bodyText(page) {
  return page.locator('body').innerText();
}

async function state(page) {
  const display = await bodyText(page);
  const cash = display.match(/Cash\s*:?\s*\$([\d,]+\.\d{2})/i);
  const hours = display.match(/Hours\s*:?\s*(?:(\d+)h(?:\s+(\d+)m)?|(\d+)m)/i);
  const meals = display.match(/Meals(?: this week)?\s*:?\s*(\d+)\/(\d+)/i);
  assert(cash && hours && meals, `Private HUD should expose cash, hours, and a meal counter. Observed\n${display}`);
  return { cash: Math.round(Number(cash[1].replaceAll(',', '')) * 100),
    hours: Number(hours[1] ?? 0) + Number(hours[2] ?? hours[3] ?? 0) / 60, meals: Number(meals[1]) };
}

async function assertHandoff(page, name, week) {
  const ui = selector(page);
  await show(ui.ready);
  const firstGateText = await bodyText(page);
  const handoff = page.getByRole('region', { name: 'Pass the device', exact: true });
  if (await handoff.count()) await show(handoff.getByRole('heading', { name: `Pass to ${name}`, exact: true }));
  else await show(page.getByRole('region', { name: 'Start of week', exact: true }).getByRole('heading', { name: `Week ${week} - ${name}`, exact: true }));
  assert.match(firstGateText, new RegExp(`Week\\s+${week}\\b`, 'i'));
  const inspection = await page.evaluate(publicBriefing => ({
    rendered: document.body.innerText,
    dom: document.body.textContent,
    announcements: [...document.querySelectorAll('[aria-live],[role="status"],[role="alert"]')]
      .map(element => element.textContent).join(' '),
    focus: document.activeElement?.textContent?.trim() ?? '',
    paused: [...document.querySelectorAll('audio'), ...(window.testAudioInstances ?? [])]
      .every(element => element.paused || (publicBriefing && /\/cbcnews(?:[.-])/i.test(element.src))),
  }), /Main Street protest/i.test(firstGateText));
  for (const [layer, value] of Object.entries(inspection)) {
    if (layer === 'paused') continue;
    assert.doesNotMatch(value, /\$[\d,.]+|Meals this week|Garden Salad Poutine|Purchase confirmed|Week recap/i,
      `Previous private information in ${layer}`);
  }
  assert(inspection.paused, 'Audio elements should be paused at the Ready gate');
  assert(!await ui.end.isVisible(), 'End Week should be unavailable before Ready');
  await page.keyboard.press('Escape');
  assert(await ui.ready.isVisible(), 'Escape must not bypass the Ready gate');
}

async function inspectPanel(map, panel, orientation) {
  const [board, sheet, hud, viewport, endWeek] = await Promise.all([
    map.boundingBox(), panel.boundingBox(), map.locator('.hud').boundingBox(),
    map.locator('.map-viewport').boundingBox(), map.locator('.map-end-actions').boundingBox(),
  ]);
  assert(board && sheet && hud && viewport && endWeek, 'Map, panel, and player controls must be laid out');
  const boardBottom = board.y + board.height;
  const hudBottom = hud.y + hud.height;
  const bottomMargin = boardBottom - sheet.y - sheet.height;
  assert(sheet.x >= board.x - 1 && sheet.y >= board.y - 1, 'Panel should start inside the map');
  assert(sheet.x + sheet.width <= board.x + board.width + 1, 'Panel should fit the map width');
  assert(bottomMargin >= 10, 'Panel should leave a bottom margin');
  assert(sheet.y >= hudBottom + 10, 'Panel should leave the player controls accessible');
  if (orientation === 'portrait') {
    const dockGap = endWeek.y - sheet.y - sheet.height;
    assert(dockGap >= 4 && dockGap <= 30, 'Portrait panel should stay near the End Week dock with a small gap');
    assert(sheet.y - hudBottom >= 30, 'Portrait panel should leave a visible map strip below the player controls');
  } else if (orientation === 'landscape') {
    const side = Math.min(sheet.x - board.x, board.x + board.width - sheet.x - sheet.width);
    assert(side <= 16, 'Short landscape panel should align with a map side');
    assert(board.width - sheet.width >= 90, 'Short landscape should leave exposed destinations');
  } else {
    assert(Math.abs(sheet.x + sheet.width / 2 - board.x - board.width / 2) <= 12, 'Desktop venue is centered across the map');
    assert(Math.abs(sheet.y + sheet.height / 2 - board.y - board.height / 2) <= 2,
      'Desktop venue is vertically centered on the screen');
  }
}

async function tapTwice(locator, activate) {
  const original = await locator.elementHandle();
  assert(original, 'A confirmation should be mounted before activation');
  try {
    await activate(locator);
    await original.evaluate(button => button.click());
  } finally {
    await original.dispose();
  }
}

async function setup(page, activate) {
  const ui = selector(page);
  await activate(ui.startLocal);
  for (const [index, name] of milestone.players.entries()) {
    await page.getByRole('textbox', { name: new RegExp(`Player ${index + 1}`, 'i') }).fill(name);
  }
  await activate(ui.start);
  return ui;
}

async function testTurn(page, ui, activate, week, index, touch) {
  const travel = week === 2 ? { fare: 2200, hours: 4.5 } : milestone.route;
  const player = milestone.players[index];
  await assertHandoff(page, player, week);
  await tapTwice(ui.ready, activate);
  await show(ui.end);
  assert(await ui.end.evaluate(element => !!element.closest('#board')), 'End Week belongs inside the VGA map');
  const initial = await state(page);
  assert.equal(initial.meals, 0, 'At a fresh week or seat, the meal ledger is empty');
  const gain = milestone.shift.wage - milestone.purchase.price - milestone.route.fare;
  const weekendCost = week === 2 ? milestone.weekTwoWeekendSpending[index] : 0;
  assert.deepEqual(initial, { ...milestone.start, cash: milestone.start.cash + (week - 1) * gain - weekendCost, meals: 0 });
  if (week === 2) {
    await activate(page.getByRole('button', { name: /^Phone$/i }));
    await activate(page.getByRole('button', { name: /^Previous Week Recap$/i }));
    const recap = page.getByRole('dialog', { name: /^Previous Week Recap$/i });
    const recorded = await recap.innerText();
    for (const [label, cents] of [['Purchases', milestone.purchase.price], ['Fares', milestone.route.fare], ['Wages', milestone.shift.wage]]) {
      assert(recorded.replace(/\s+/g, ' ').includes(`${label} ${dollars(cents)}`), `${label} appears once at the expected amount in the seat recap`);
    }
    await activate(recap.getByRole('button', { name: /^Back to Phone$/i }));
    await activate(page.getByRole('dialog', { name: /^Phone$/i }).getByRole('button', { name: /^Close Phone$/i }));
  }

  if (touch) await ui.mapView.selectOption({ label: 'Main Street' });
  await activate(ui.destination);
  await activate(ui.rideshare);
  await show(ui.confirmTrip);
  await contains(page, dollars(travel.fare));
  if (week === 1 && index === 0) {
    await activate(ui.cancel);
    assert.deepEqual(await state(page), initial, 'Canceled travel review makes no change');
    await activate(ui.destination);
    await activate(ui.rideshare);
  }
  if (touch && week === 1 && index === 0) {
    await page.setViewportSize(milestone.layouts.landscape);
    await show(ui.confirmTrip);
    await contains(page, fareText);
    assert.deepEqual(await state(page), initial, 'Rotation keeps the quote uncommitted');
    await screenshot(page, 'local-landscape-travel.png');
  }
  await tapTwice(ui.confirmTrip, activate);
  try {
    await show(ui.item);
  } catch (error) {
    throw Error(`Poutine did not open after travel for Week ${week}, ${player}. Browser displayed ${(await bodyText(page)).slice(0, 1500)}`, { cause: error });
  }
  const panel = page.getByRole('region', { name: `${milestone.destination} venue` });
  await inspectPanel(ui.board, panel, touch ? (week === 1 && index === 0 ? 'landscape' : 'portrait') : 'desktop');
  const afterTrip = {
    ...initial, cash: initial.cash - travel.fare, hours: initial.hours - travel.hours,
  };
  assert.deepEqual(await state(page), afterTrip, 'Trip charges the quoted fare and time once');

  const greet = panel.getByRole('button', { name: 'Dismiss greeting' });
  if (await greet.isVisible()) await activate(greet);
  await activate(ui.item);
  await show(ui.buy);
  assert.equal((await ui.buy.innerText()).trim(), mealText);
  assert.deepEqual(await state(page), afterTrip, 'Inspecting a product does not submit checkout');
  if (touch && week === 1 && index === 0) {
    await page.setViewportSize(milestone.layouts.portrait);
    await show(ui.buy);
    assert.deepEqual(await state(page), afterTrip, 'Rotation does not submit checkout');
    await screenshot(page, 'local-portrait-checkout.png');
  }
  await tapTwice(ui.buy, activate);
  assert.equal(await page.getByRole('dialog', { name: 'Review purchase', exact: true }).count(), 0);
  const afterMeal = { ...afterTrip, cash: afterTrip.cash - milestone.purchase.price, meals: 1 };
  assert.deepEqual(await state(page), afterMeal, 'Purchase charges exactly once and records one meal');
  await inspectPanel(ui.board, panel, touch ? 'portrait' : 'desktop');
  await screenshot(page, touch ? 'local-portrait-receipt.png' : 'local-desktop-receipt.png');

  await activate(ui.work);
  const expected = { ...afterMeal, cash: afterMeal.cash + milestone.shift.wage, hours: afterMeal.hours - milestone.shift.hours };
  assert.deepEqual(await state(page), expected, 'Work credits the shift and spends the advertised hours');
  await tapTwice(ui.end, activate);
}

for (const touch of [false, true]) {
  test(`V2 browser entry completes two local weeks with ${touch ? 'touch and rotation' : 'desktop input'}`, { timeout: 80_000 }, async () => {
    const browser = await openBrowser();
    try {
      const page = await browser.newPage({
        hasTouch: touch, isMobile: touch, reducedMotion: 'reduce',
        ignoreHTTPSErrors: new URL(entry).protocol === 'https:',
        viewport: touch ? milestone.layouts.portrait : milestone.layouts.desktop,
      });
      const diagnostics = browserDiagnostics(page);
      page.setDefaultTimeout(8_000);
      await page.addInitScript(() => {
        const NativeAudio = window.Audio;
        window.testAudioInstances = [];
        window.Audio = function (src) {
          const instance = new NativeAudio(src);
          window.testAudioInstances.push(instance);
          return instance;
        };
      });
      const activate = touch ? locator => locator.tap() : locator => locator.click();
      await page.goto(entry);
      const ui = await setup(page, activate);
      for (const week of [1, 2]) {
        for (const index of [0, 1]) {
          await testTurn(page, ui, activate, week, index, touch);
        }
      }
      await assertHandoff(page, milestone.players[0], 3);
      assert.deepEqual(diagnostics.errors, [], 'No failed browser resources or runtime exceptions');
    } finally {
      await browser.close();
    }
  });
}

test('V2 map keeps themed venues, the phone return path, and last-hour behavior', { timeout: 60_000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: milestone.layouts.desktop, reducedMotion: 'reduce', ignoreHTTPSErrors: new URL(entry).protocol === 'https:' });
    page.setDefaultTimeout(6_000);
    const diagnostics = browserDiagnostics(page);
    await page.goto(entry);
    const ui = await setup(page, locator => locator.click());
    await ui.ready.click();

    const goto = async (label, selectMode = false) => {
      await page.getByRole('button', { name: label, exact: true }).click();
      if (selectMode) await ui.rideshare.check();
      await ui.confirmTrip.click();
      const panel = page.getByRole('region', { name: `${label} venue` });
      await show(panel);
      return panel;
    };

    const dollar = await goto('Dollarish');
    await inspectPanel(ui.board, dollar, 'desktop');
    const bins = dollar.getByRole('navigation', { name: 'Categories' });
    await show(bins);
    const clerk = dollar.getByRole('img', { name: /Dollarish cashier/i });
    await show(clerk);
    assert(await clerk.evaluate(image => image.complete && image.naturalWidth > 0));
    assert.equal(await dollar.locator('.portrait img').count(), 3, 'Backdrop, portrait and mouth are separate layers');
    assert(await dollar.locator('.mouth').isHidden(), 'Reduced motion suppresses the speaking layer');
    await dollar.getByRole('button', { name: 'Dismiss greeting' }).click();
    assert.equal(await dollar.getByRole('button', { name: 'Dismiss greeting' }).count(), 0);

    const beans = dollar.getByRole('button', { name: /^Beans and Rocks/i });
    await beans.click();
    await dollar.getByRole('button', { name: /Buy Beans and Rocks/i }).click();
    const receipt = dollar.getByText(/Bought 1 week of food of Beans and Rocks for \$4\.00.*pantry/i);
    await show(receipt);
    const [categoryBox, receiptBox, actionBox] = await Promise.all([
      bins.boundingBox(), receipt.boundingBox(), dollar.getByRole('button', { name: 'Eat From Garbage' }).boundingBox(),
    ]);
    assert(receiptBox.y >= categoryBox.y + categoryBox.height - 1 && receiptBox.y <= actionBox.y,
      'Purchase receipt is below categories and above the eligible actions');
    await screenshot(page, 'local-dollarish-desktop.png');

    await page.getByRole('button', { name: 'Phone', exact: true }).click();
    await page.getByRole('button', { name: 'Game Settings', exact: true }).click();
    await show(page.getByRole('dialog', { name: 'Game Settings' }));
    assert(await page.locator('.venue[data-venue="dollar"]').isVisible(), 'Venue remains visible behind the Phone');
    assert.equal(await page.getByRole('dialog',{name:'Game Settings'}).getAttribute('aria-modal'),'true');
    await page.getByRole('button',{name:'Close Game Settings'}).focus();
    await page.keyboard.press('Shift+Tab');
    assert(await page.getByRole('button',{name:'Back to Phone'}).evaluate(button => document.activeElement === button));
    await page.getByRole('button', { name: 'Back to Phone' }).click();
    await page.getByRole('button', { name: 'Close Phone' }).click();
    assert.equal(await beans.getAttribute('aria-pressed'), 'true');
    await show(receipt);

    const visibleLink = await page.locator('.destination').evaluateAll(buttons => buttons.find(button => {
      if (button.dataset.go === 'dollar') return false;
      const { x, y, width, height } = button.getBoundingClientRect();
      return width && height && button.contains(document.elementFromPoint(x + width / 2, y + height / 2));
    })?.getAttribute('aria-label'));
    assert(visibleLink, 'At least one map destination stays exposed outside the venue');
    await page.getByRole('button', { name: visibleLink, exact: true }).click();
    await show(ui.confirmTrip);
    await ui.cancel.click();
    await show(receipt);

    await dollar.getByRole('button', { name: 'Close venue' }).click();
    const corner = await goto('Corner Stop Convenience');
    await show(corner.getByRole('img', { name: /Corner Stop clerk/i }));
    await screenshot(page, 'local-corner-stop-desktop.png');
    await corner.getByRole('button', { name: 'Close venue' }).click();

    const poutine = await goto(milestone.destination, true);
    if (await poutine.getByRole('button', { name: 'Dismiss greeting' }).isVisible()) {
      await poutine.getByRole('button', { name: 'Dismiss greeting' }).click();
    }
    while ((await state(page)).hours > 0) await ui.work.click();
    assert(await poutine.isVisible(), 'The last paid shift leaves the venue open');
    assert(await ui.work.isDisabled(), 'Additional work is disabled when time is exhausted');
    await ui.item.click();
    const before = await state(page);
    await ui.buy.click();
    assert.deepEqual(await state(page), { ...before, cash: before.cash - milestone.purchase.price, meals: before.meals + 1 });
    await poutine.getByRole('button', { name: 'Close venue' }).click();
    await assertHandoff(page, milestone.players[1], 1);
    assert.deepEqual(diagnostics.errors, []);
  } finally {
    await browser.close();
  }
});
