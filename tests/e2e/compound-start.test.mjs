import assert from 'node:assert/strict'
import {test} from 'node:test'
import {weekendOutcome,weekendRandom} from '../../packages/game-core/weekend.ts'
import { localTurnNotice, openBrowser } from './browser.mjs'

const entry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/'
const owner = 'Compound Owner'
const neighbor = 'Compound Neighbor'
const buttons = (scope,name)=>scope.getByRole('button',{name,exact:true})
const dialog = (page,name)=>page.getByRole('dialog',{name,exact:true})
const noticeDeck = page=>page.locator('.private-notices')
const hud = page=>page.locator('.hud')
const weekendStory = weekendOutcome(14920,weekendRandom(29,2,1))
const privateResult = new RegExp(RegExp.escape(weekendStory.title)+String.raw`|\$130\.08|\$49\.20|\$7\.87|\$11\.25|Lottery prize|WallyCool Barely Cool Mini Fridge|Almost Instant Noodle Cup|Fridge Door Fusilli`)

async function see(scope,text) {
  await scope.getByText(text,{exact:typeof text === 'string'}).first().waitFor()
}

async function closeVenue(page) {
  const close = buttons(page,'Close venue')
  if (!await close.isVisible()) return
  await close.click()
  await close.waitFor({state:'hidden'})
}

async function visit(page,district,name) {
  await closeVenue(page)
  await page.getByRole('combobox',{name:'Map view',exact:true}).selectOption({label:district})
  await buttons(page,name).click()
  const venue = page.getByRole('region',{name:name+' venue',exact:true})
  const trip = dialog(page,'Travel review')
  await venue.or(trip).first().waitFor()
  if (await trip.isVisible()) {
    await trip.getByRole('radio',{name:'Chauffeur',exact:true}).check()
    await see(trip,/Fare\s*\$0\.00/)
    await buttons(trip,'Confirm trip').click()
  }
  await venue.waitFor()
  const greeting = buttons(venue,'Dismiss greeting')
  if (await greeting.isVisible()) await greeting.click()
  return venue
}

async function buy(page,shop,item,price,quantity=1) {
  await buttons(shop,item.category).click()
  await shop.locator(`[data-item="${item.id}"]`).click()
  if (quantity === 1) await buttons(shop,`Buy ${item.name} for ${item.unit}`).click()
  else {
    await buttons(shop,`Choose quantity for ${item.name}`).click()
    const review = dialog(page,'Review purchase')
    await review.locator('[name="purchase-quantity"]').selectOption(String(quantity))
    await see(review,price)
    await buttons(review,'Confirm purchase').click()
  }
  const receipt = shop.locator('.purchase')
  await see(receipt,item.name === 'Scratch & Sigh Lotto Pack' ? /Results arrive in Week 2/ : new RegExp(item.name))
  assert((await receipt.innerText()).includes(price))
}

async function stores(page) {
  const best = await visit(page,'Retail Park','Best Buyish')
  await buttons(best,'Phones').click()
  await buttons(best,'Buy Fewster Smart for $320.00').click()
  await see(best,/Bought Fewster Smart for \$320\.00/)

  const dave = await visit(page,'Retail Park','Discount Dave’s Appliances')
  await buy(page,dave,{id:'dave-microwave',name:'Mostly Quiet Microwave',category:'Appliances',unit:'$45.00'},'$45.00')
  const wally = await visit(page,'Retail Park','Wallymart')
  await buy(page,wally,{id:'wally-box-dinner',name:'Dinner In a Box',category:'Food',unit:'$16.00'},'$32.00',2)
  await buy(page,wally,{id:'wally-salad',name:'Fridge Door Fusilli',category:'Food',unit:'$14.00'},'$14.00')
  await see(wally.locator('.purchase'),/Food Capacity: 6\/2/)

  await buttons(page,'Phone').click()
  await buttons(page,'Sherwood Prime').click()
  const prime = dialog(page,'Sherwood Prime')
  await prime.locator('[data-delivery-picker="wally-mini-fridge"]').click()
  await buttons(prime,'Place order').click()
  const shipping = dialog(page,'Review package order')
  await see(shipping,'$129.00')
  await see(shipping,'Week 2')
  await buttons(shipping,'Confirm package order').click()
  await see(prime,/Ordered WallyCool Barely Cool Mini Fridge for Week 2/)
  await buttons(prime,'Back to Phone').click()

  await buttons(page,'Puber Eats').click()
  const food = dialog(page,'Puber Eats')
  await food.getByRole('combobox',{name:'Menu',exact:true}).selectOption({label:'Groceries'})
  await food.locator('[data-delivery-picker="wally-noodles"]').click()
  await buttons(food,'Order Weekly').click()
  const weekly = dialog(page,'Review weekly order')
  await see(weekly,'$6.80')
  await see(weekly,'Week 2')
  await buttons(weekly,'Confirm weekly order').click()
  await see(food,/Weekly order: Almost Instant Noodle Cup.*Week 2.*Prepaid \$6\.80/s)
  await buttons(food,'Back to Phone').click()
  await buttons(page,'Close Phone').click()
}

async function neutralReady(page,nextSeat) {
  await buttons(page,'End Week').click()
  await localTurnNotice(page, nextSeat).waitFor()
  assert.equal(await noticeDeck(page).count(),0)
  assert.equal(await hud(page).count(),0)
  assert.doesNotMatch(await page.locator('main#board').innerText(),privateResult)
  await buttons(page,'Ready').click()
}

function notice(page,name) {
  return noticeDeck(page).getByRole('complementary',{name,exact:true})
}

test('one private Ready settles the compound weekly start exactly once', {timeout:95_000}, async ()=>{
  const browser = await openBrowser()
  try {
    const page = await browser.newPage({
      viewport:{width:1366,height:768},reducedMotion:'reduce',ignoreHTTPSErrors:new URL(entry).protocol === 'https:',
    })
    page.setDefaultTimeout(9_000)
    const errors = []
    page.on('pageerror',error=>errors.push(error.message))
    await page.goto(entry)
    await buttons(page,'Play on one screen').click()
    await page.getByRole('combobox',{name:'Players',exact:true}).selectOption('2')
    await page.getByLabel('Player 1',{exact:true}).fill(owner)
    await page.getByLabel('Player 2',{exact:true}).fill(neighbor)
    await page.getByLabel('Starting cash ($)',{exact:true}).fill('700')
    await page.getByLabel('Town seed',{exact:true}).fill('29')
    await page.getByRole('combobox',{name:'Starting home',exact:true}).selectOption('gated')
    await page.getByRole('combobox',{name:'Starting transport',exact:true}).selectOption('career')
    await page.getByRole('checkbox',{name:'Advanced food mode',exact:true}).check()
    await buttons(page,'Start game').click()
    await buttons(page,'Ready').click()

    await buttons(page,'Phone').click()
    await buttons(page,'Game Settings').click()
    const settings = dialog(page,'Game Settings')
    await settings.getByRole('checkbox',{name:'Auto Eat',exact:true}).uncheck()
    await buttons(settings,'Back to Phone').click()
    await buttons(page,'Close Phone').click()
    await stores(page)
    const dollar = await visit(page,'West End','Dollarish')
    await buy(page,dollar,{id:'dollar-beans',name:'Beans and Rocks',category:'Single cans',unit:'$4.00'},'$4.00')
    const corner = await visit(page,'Main Street','Corner Stop Convenience')
    await buy(page,corner,{id:'scratch-ticket',name:'Scratch & Sigh Lotto Pack',category:'Entertainment',unit:'$100.00'},'$100.00')
    await see(hud(page),'$49.20')
    assert.equal(await noticeDeck(page).count(),0)

    await neutralReady(page,neighbor)
    await see(hud(page),'$700.00')
    assert.equal(await noticeDeck(page).count(),0)
    assert.doesNotMatch(await page.locator('main#board').innerText(),privateResult)
    await neutralReady(page,owner)

    await see(hud(page),'$130.08')
    await see(hud(page),'53h')
    assert.equal(await noticeDeck(page).count(),1)
    const weekend = notice(page,'What You Did This Weekend')
    await see(weekend,weekendStory.title)
    await see(weekend,'$7.87')
    assert.equal(await noticeDeck(page).locator('aside').count(),1)
    await buttons(weekend,'Dismiss weekend').click()
    const hours = notice(page,'Hours Lost')
    await see(hours,/You lost 6 hours this week/)
    await buttons(hours,'Dismiss hours notice').click()
    const repair = notice(page,'Appliance repair notice')
    await see(repair,'Mostly Quiet Microwave broke down. Paid $11.25 automatically to repair it.')
    await buttons(repair,'Dismiss repair notice').click()
    const spoiled = notice(page,'Food spoiled')
    await see(spoiled,'Fridge Door Fusilli · 2 meals')
    await see(spoiled,/Cold storage after spoilage\s*4\/4/)
    await buttons(spoiled,'Dismiss spoilage notice').click()
    const delivered = notice(page,'Delivery and phone notices')
    await see(delivered,'Delivered WallyCool Barely Cool Mini Fridge.')
    await see(delivered,'Delivered Almost Instant Noodle Cup to your food storage. Food above capacity spoils next week.')
    assert.equal(await delivered.getByRole('region',{name:'Missed Deliveries'}).count(),0)
    await buttons(delivered,'Dismiss delivery notice').click()
    const lottery = notice(page,'You Won the Lottery!')
    await see(lottery,'Lottery prize')
    assert.deepEqual(await lottery.locator('dd').allTextContents(),['$100.00','1','$100.00'])
    await buttons(lottery,'Dismiss lottery result').click()
    await see(hud(page),'$130.08')
    assert.equal(await noticeDeck(page).count(),0)
    const home = await visit(page,'Campus & Civic','Gated Community Apartments')
    await buttons(home,'My Belongings').click()
    const belongings = page.getByRole('region',{name:'My Belongings',exact:true})
    await buttons(belongings,'Food').click()
    await see(belongings,/Cold storage\s*5\/4/)
    await see(belongings,/Pantry\s*1\/4/)
    const foodRows = await belongings.locator('[data-owned]').evaluateAll(rows=>rows.map(row=>[
      row.querySelector('span').textContent,row.querySelector('strong').textContent,
    ]))
    assert.deepEqual(foodRows,[
      ['Dinner In a Box','4 meals · Cold storage'],
      ['Beans and Rocks','1 meal · Pantry'],
      ['Almost Instant Noodle Cup','1 meal · Cold storage'],
    ])
    await buttons(belongings,'Appliances').click()
    await see(belongings,/Mostly Quiet Microwave\s*Installed/)
    await see(belongings,/WallyCool Barely Cool Mini Fridge\s*Installed/)
    await see(hud(page),'$130.08')
    assert.deepEqual(errors,[])
  } finally {
    await browser.close()
  }
})
