import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { openBrowser } from './browser.mjs';

const localEntry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const lanEntry = process.env.FASTLANE_LAN_URL;
const output = process.env.FASTLANE_QA_AX;
const first = 'QA AX Cedar';
const second = 'QA AX Maple';
const poutine = 'Poutine Palace';
const options = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce', ignoreHTTPSErrors: true };
const button = (page, name) => page.getByRole('button', { name, exact: typeof name === 'string' });
const role = node => node.role?.value;
const name = node => node.name?.value ?? '';
const property = (node, key) => node.properties?.find(entry => entry.name === key)?.value.value;

async function examiner(page, variant, version) {
  const session = await page.context().newCDPSession(page);
  await session.send('Accessibility.enable');
  return async label => {
    const { nodes } = await session.send('Accessibility.getFullAXTree');
    const visible = nodes.filter(node => !node.ignored);
    if (output) {
      await mkdir(output, { recursive: true });
      const recording = visible.map(node => ({
        id: node.nodeId, parent: node.parentId, role: role(node), name: name(node), description: node.description?.value,
        state: Object.fromEntries(['focused', 'live', 'atomic', 'modal', 'checked', 'disabled']
          .filter(key => property(node, key) !== undefined).map(key => [key, property(node, key)])),
      }));
      const json = JSON.stringify({ chromium: version, checkpoint: label, nodes: recording }, null, 2);
      await writeFile(join(output, `${variant}-${label}.json`), json.replace(/(Room )\b[A-Z0-9]{6}\b/g, '$1[code]'));
    }
    return visible;
  };
}

function find(nodes, expectedRole, expectedName) {
  return nodes.find(node => role(node) === expectedRole && (expectedName instanceof RegExp ? expectedName.test(name(node)) : name(node) === expectedName));
}

function requireNode(nodes, expectedRole, expectedName) {
  const node = find(nodes, expectedRole, expectedName);
  assert(node, `AX ${expectedRole} ${expectedName} missing`);
  return node;
}

function focused(node) {
  assert.equal(property(node, 'focused'), true, `${role(node)} ${name(node)} does not have accessibility focus`);
}

function requirePrivateControlsAbsent(nodes, outgoing) {
  for (const label of ['End Week', 'Work shift', 'Phone', poutine]) assert(!find(nodes, 'button', label), `AX exposes ${label} to an inactive seat`);
  for (const node of nodes) {
    assert(!/^(Cash|Hours|Meals this week)\s*$|1,?981\.00|Garden Salad Poutine/.test(name(node)), `AX exposes private data: ${name(node)}`);
  }
  if (outgoing) assert(!find(nodes, 'heading', `Pass to ${outgoing}`));
}

async function touchSized(...targets) {
  for (const target of targets) {
    const box = await target.boundingBox();
    assert(box && box.width >= 39.98 && box.height >= 39.98, `touch target smaller than 40 CSS px: ${JSON.stringify(box)}`);
  }
}

async function ready(page, inspect, player, checkpoint) {
  const startsWeek = player === first;
  const heading = startsWeek ? `Week 1 - ${player}` : `Pass to ${player}`;
  await page.getByRole('heading', { name: heading, exact: true }).waitFor();
  const nodes = await inspect(checkpoint);
  requireNode(nodes, 'region', startsWeek ? 'Start of week' : 'Pass the device');
  const action = requireNode(nodes, 'button', 'Ready');
  focused(action);
  assert.equal(action.description?.value, startsWeek ? heading : `${heading} Week 1`);
  requirePrivateControlsAbsent(nodes);
  await touchSized(button(page, 'Ready'));
}

async function buyMeal(page, inspect) {
  const shop = page.getByRole('region', { name: `${poutine} venue`, exact: true });
  await shop.waitFor();
  await button(shop, /^Garden Salad Poutine/).tap();
  const buy = button(shop, /^Buy Garden Salad Poutine/);
  await touchSized(buy);
  requireNode(await inspect('priced-purchase-action'), 'button', 'Buy Garden Salad Poutine for $19.00');
  await buy.tap();
  assert.equal(await page.getByRole('dialog',{name:'Review purchase'}).count(),0);
  await page.getByText(/Bought Garden Salad Poutine/).first().waitFor();
  const nodes = await inspect('purchase-receipt');
  const receipt = nodes.find(node => role(node) === 'status' && property(node, 'live') === 'polite' && property(node, 'atomic') === true &&
    nodes.some(child => child.parentId === node.nodeId && /Garden Salad Poutine/.test(name(child))));
  assert(receipt, 'The purchase message must be in its own polite, atomic AX status node');
  await button(shop, 'Close venue').tap();
}

test('Chrome AX exposes local Ready, genuinely modal fare, touch actions and private receipt', { timeout: 90_000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage(options);
    page.setDefaultTimeout(10_000);
    const inspect = await examiner(page, 'local', browser.version());
    await page.goto(localEntry);
    await button(page, 'Play on one screen').tap();
    await page.getByRole('textbox', { name: 'Player 1', exact: true }).fill(first);
    await page.getByRole('textbox', { name: 'Player 2', exact: true }).fill(second);
    await button(page, 'Start game').tap();
    await ready(page, inspect, first, 'first-ready');
    await page.keyboard.press('Enter');
    await button(page, 'End Week').waitFor();
    const active = await inspect('first-active');
    requireNode(active, 'button', 'End Week');
    requireNode(active, 'StaticText', /^Cash\s*$/);
    await touchSized(button(page, 'End Week'));

    await page.getByRole('combobox', { name: 'Map view' }).selectOption({ label: 'Main Street' });
    await button(page, poutine).tap();
    const dialog = page.getByRole('dialog', { name: 'Travel review' });
    await dialog.waitFor();
    const fare = await inspect('fare-review');
    const modal = requireNode(fare, 'dialog', 'Travel review');
    assert.equal(property(modal, 'modal'), true);
    requireNode(fare, 'heading', `Travel to ${poutine}`);
    assert.equal(String(property(requireNode(fare, 'radio', 'Walk'), 'checked')), 'true');
    focused(requireNode(fare, 'button', 'Cancel'));
    assert(!find(fare, 'button', poutine), 'Map control must be unavailable while fare is modal');
    await touchSized(button(dialog, 'Close travel review'), button(dialog, 'Cancel'), button(dialog, 'Confirm trip'));
    for (const key of ['Tab', 'Shift+Tab']) {
      for (let step = 0; step < 8; step++) {
        await page.keyboard.press(key);
        assert(await dialog.evaluate(element => element.contains(document.activeElement)), `${key} left travel review`);
      }
    }
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    focused(requireNode(await inspect('fare-cancelled'), 'button', poutine));
    await button(page, poutine).tap();
    await button(dialog, 'Confirm trip').tap();
    await buyMeal(page, inspect);
    await button(page, 'End Week').tap();
    await ready(page, inspect, second, 'second-ready');
    await button(page, 'Ready').tap();
    await button(page, 'End Week').waitFor();
    const other = await inspect('second-active');
    requireNode(other, 'StaticText', /\$2,?000\.00/);
    assert(!other.some(node => /1,?981\.00|Garden Salad Poutine/.test(name(node))));
  } finally {
    await browser.close();
  }
});

test('Chrome AX announces alternating LAN waiting and active turns without exposing other controls', { timeout: 90_000, skip: !lanEntry && 'Set FASTLANE_LAN_URL to exercise actual controller sessions' }, async () => {
  const browser = await openBrowser();
  const creator = await browser.newPage(options);
  const joiner = await browser.newPage(options);
  creator.setDefaultTimeout(10_000);
  joiner.setDefaultTimeout(10_000);
  let joined = false;
  try {
    const inspectCreator = await examiner(creator, 'lan-creator', browser.version());
    const inspectJoiner = await examiner(joiner, 'lan-joiner', browser.version());
    await creator.goto(new URL('/', lanEntry).href);
    await creator.getByRole('link', { name: 'Take turns on two browsers' }).tap();
    await creator.getByLabel('Player name', { exact: true }).fill(first);
    const createResponse = creator.waitForResponse(response => new URL(response.url()).pathname === '/api/rooms');
    await button(creator, 'Create room').tap();
    const { snapshot } = await (await createResponse).json();
    await joiner.goto(new URL('/', lanEntry).href);
    await joiner.getByRole('link', { name: 'Join with a room code' }).tap();
    await joiner.getByLabel('Room code', { exact: true }).fill(snapshot.code);
    await button(joiner, 'Find room').tap();
    await joiner.getByLabel('Player name', { exact: true }).fill(second);
    await button(joiner, 'Join room').tap();
    await joiner.getByRole('heading', { name: 'Waiting for host to start' }).waitFor();
    joined = true;
    await button(creator, 'Start game').tap();

    async function verifyTurn(active, inspectActive, sittingOut, inspectWaiting, player, label) {
      await sittingOut.getByRole('heading', { name: `Waiting for ${player}` }).waitFor();
      await active.getByText('Your turn', { exact: true }).waitFor();
      const waiting = await inspectWaiting(`${label}-waiting`);
      requireNode(waiting, 'region', 'Player waiting area');
      focused(requireNode(waiting, 'heading', `Waiting for ${player}`));
      requirePrivateControlsAbsent(waiting);
      assert(!find(waiting, 'button', 'Ready'));
      const playersTurn = await inspectActive(`${label}-active`);
      const announcement = playersTurn.find(node => role(node) === 'status' && property(node, 'focused') === true &&
        playersTurn.some(child => child.parentId === node.nodeId && name(child) === 'Your turn'));
      assert(announcement, 'Active controller needs focused AX status containing Your turn');
      assert.equal(property(announcement, 'live'), 'polite');
      requireNode(playersTurn, 'button', 'End Week');
      requireNode(playersTurn, 'StaticText', /\$2,?000\.00/);
    }

    await verifyTurn(creator, inspectCreator, joiner, inspectJoiner, first, 'first-turn');
    await creator.getByRole('combobox', { name: 'Map view' }).selectOption({ label: 'Main Street' });
    await button(creator, poutine).tap();
    await button(creator, 'Confirm trip').tap();
    await buyMeal(creator, inspectCreator);
    requirePrivateControlsAbsent(await inspectJoiner('private-purchase-while-waiting'));
    await button(creator, 'End Week').tap();
    await verifyTurn(joiner, inspectJoiner, creator, inspectCreator, second, 'second-turn');
  } finally {
    try {
      if (joined) {
        const kick = button(creator, `Kick player ${second}`);
        if (!(await kick.isVisible()) && await button(creator, 'Room controls').isVisible()) await button(creator, 'Room controls').tap();
        if (await kick.isVisible()) {
          await kick.tap();
          await button(creator, 'Confirm kick').tap();
          await joiner.getByText(/You were removed by the host/).waitFor({ timeout: 6_000 });
        }
      }
    } finally {
      await browser.close();
    }
  }
});
