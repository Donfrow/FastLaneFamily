import assert from 'node:assert/strict';
import test from 'node:test';
import {openBrowser} from './browser.mjs';

const entry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const button = (scope,name)=>scope.getByRole('button',{name,exact:true});
const dialog = (page,name)=>page.getByRole('dialog',{name,exact:true});
const seats = ['Cedar','Maple','Juniper','Birch','Ash','Willow'];

async function ready(page,name,week,portrait) {
  const first = name === seats[0];
  const gate = page.getByRole('region',{name:first ? 'Start of week' : 'Pass the device',exact:true});
  await gate.getByRole('heading',{name:first ? `Week ${week} - ${name}` : `Pass to ${name}`,exact:true}).waitFor();
  assert.match(await gate.innerText(),new RegExp(`Week ${week}\\b`));
  const board = page.locator('#board');
  assert.equal(await board.locator('.private').count(),0);
  assert.doesNotMatch(await board.textContent(),/\$[\d,.]+|Savings balance|Confirmed deposit/);
  const readyButton = button(gate,'Ready');
  await readyButton.focus();
  await page.keyboard.press('Enter');
  const controls = page.locator('.hud[aria-label="Player controls"]');
  await controls.getByText(name,{exact:true}).waitFor();
  for (const other of seats.filter(seat=>seat!==name)) assert.equal(await controls.getByText(other,{exact:true}).count(),0);
  assert.equal(await controls.locator('img.portrait-hud').getAttribute('data-portrait-id'),portrait);
}

async function bank(page) {
  for (const name of ['Dismiss weekend','Dismiss hours notice','Dismiss health update']) {
    const dismiss = button(page,name);
    if (await dismiss.isVisible()) await dismiss.click();
  }
  await page.getByRole('combobox',{name:'Map view',exact:true}).selectOption({label:'Main Street'});
  await button(page,'Trusty Dollars Bank').click();
  const bank = page.getByRole('region',{name:'Trusty Dollars Bank venue',exact:true});
  const travel = dialog(page,'Travel review');
  await travel.or(bank).first().waitFor();
  if (await travel.isVisible()) {
    await travel.getByRole('radio',{name:'Walk',exact:true}).check();
    await button(travel,'Confirm trip').click();
  }
  await bank.waitFor();
  const greeting = button(bank,'Dismiss greeting');
  if (await greeting.isVisible()) await greeting.click();
  return bank;
}

test('six shared device seats retain their portraits and personal transactions across two Ready rounds',{timeout:150_000},async()=>{
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ignoreHTTPSErrors:true,viewport:{width:1366,height:768},reducedMotion:'reduce'});
    await page.goto(entry);
    await button(page,'Play on one screen').click();
    await page.locator('#setup select[name="count"]').selectOption('6');
    const portraits = [];
    for (const [index,name] of seats.entries()) {
      await page.getByRole('textbox',{name:`Player ${index+1}`,exact:true}).fill(name);
      portraits.push(await page.getByLabel(`Player ${index+1} portrait`,{exact:true}).inputValue());
    }
    assert.equal(new Set(portraits).size,6);
    await button(page,'Start game').click();
    for (const week of [1,2]) {
      for (const [index,name] of seats.entries()) {
        await ready(page,name,week,portraits[index]);
        const branch = await bank(page);
        const amount = (index+1)*200;
        if (week===1) {
          await branch.getByLabel('Amount ($)',{exact:true}).fill(amount.toFixed(2));
          await button(branch,'Deposit').click();
          await button(dialog(page,'Review deposit'),'Confirm deposit').click();
        }
        const interest = await branch.getByText(/savings rate is /).innerText();
        const rate = Number(interest.match(/([\d.]+)%/)[1]);
        const balance = week===1 ? amount : Math.round(amount*100+amount*rate)/100;
        await branch.getByText(`Savings balance $${balance.toFixed(2)}`,{exact:false}).first().waitFor();
        await button(branch,'Stock Exchange').click();
        await branch.locator('[data-stock="WALY"]').click();
        if (week===1) {
          await branch.getByLabel('Share quantity',{exact:true}).fill(String(index+1));
          await button(branch,'Buy shares').click();
          const purchase = dialog(page,'Review share purchase');
          await purchase.getByText(`$${((index+1)*35).toFixed(2)}`,{exact:true}).first().waitFor();
          await button(purchase,'Confirm buy shares').click();
        }
        await branch.getByText(`Shares owned ${index+1}`,{exact:true}).waitFor();
        await button(branch,'Close venue').click();
        await button(page,'End Week').click();
      }
    }
    await page.getByRole('heading',{name:'Week 3 - Cedar',exact:true}).waitFor();
    assert.match(await page.getByRole('region',{name:'Start of week'}).innerText(),/Week 3/);
  } finally {
    await browser.close();
  }
});
