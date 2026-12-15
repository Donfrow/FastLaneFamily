import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {test} from 'node:test'
import {openBrowser} from './browser.mjs'

const entry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/'
const town = JSON.parse(await readFile(new URL('../../packages/game-core/town-data.json',import.meta.url),'utf8'))
const finishes = {
  poutine:['poutine-palace-sign','poutine-palace-brick','poutine-palace-counter'],
  tom:['tom-hurtins-sign','tom-hurtins-brick','tom-hurtins-slate'],
  pizza:['high-ground-coffee-sign','high-ground-coffee-brick','high-ground-coffee-wood'],
  wally:['wallymart-sign','wallymart-brick','wallymart-shelf'],
  best:['best-buyish-sign','best-buyish-wall','best-buyish-shelf'],
  dave:['dented-daves-sign','dented-daves-wall','dented-daves-shelf'],
  bud:['budtenders-sign','budtenders-wall','budtenders-shelf'],
  tavern:['bjs-tavern-sign','bjs-tavern-panel','bjs-tavern-oak'],
  'south-market':[null,'poutine-palace-brick'],
  news:['poutine-palace-brick'],
}
const surfaces = ['.panel-header','.rail','.catalog']
const button = (scope,name)=>scope.getByRole('button',{name,exact:true})

async function inspectTexture(page,scope,name) {
  const urls = await scope.evaluate(surface=>[...getComputedStyle(surface).backgroundImage.matchAll(/url\("([^"]+)"\)/g)].map(match=>match[1]))
  assert.equal(urls.length,1,name)
  const url = new URL(urls[0],page.url())
  const bytes = url.protocol === 'data:' ? Buffer.from(url.href.split(',')[1],'base64') : await (await page.request.get(url.href)).body()
  const source = await readFile(new URL(`../../reference/v1/location-art/${name}.png`,import.meta.url))
  assert(bytes.equals(source),name)
  const decoded = await page.evaluate(async src=>{
    const image = new Image()
    image.src = src
    await image.decode()
    return image.naturalWidth > 0 && image.naturalHeight > 0
  },url.href)
  assert(decoded,name)
}

function luminance(cssColor) {
  const [red,green,blue] = cssColor.match(/[\d.]+/g).slice(0,3).map(value=>{
    const channel = Number(value)/255
    return channel <= 0.04045 ? channel/12.92 : ((channel+0.055)/1.055)**2.4
  })
  return 0.2126*red+0.7152*green+0.0722*blue
}

async function assertContrast(locator,label) {
  const colors = await locator.evaluate(element=>{
    const ink = getComputedStyle(element).color
    let surface = getComputedStyle(element).backgroundColor
    let layer = element.parentElement
    while (surface === 'rgba(0, 0, 0, 0)' && layer) {
      surface = getComputedStyle(layer).backgroundColor
      layer = layer.parentElement
    }
    return {ink,surface}
  })
  const rates = [luminance(colors.ink),luminance(colors.surface)].sort((a,b)=>b-a)
  const ratio = (rates[0]+0.05)/(rates[1]+0.05)
  assert(ratio >= 4.5,label+` contrast ${ratio.toFixed(2)}`)
}

test('original venue finishes decode and keep catalog, actions and purchase text readable', {timeout:110_000}, async ()=>{
  const browser = await openBrowser()
  try {
    for (const [index,[id,names]] of Object.entries(finishes).entries()) {
      const touch = index%2 === 1
      const page = await browser.newPage({
        viewport:touch ? {width:390,height:844} : {width:1366,height:768},
        hasTouch:touch,isMobile:touch,reducedMotion:'reduce',ignoreHTTPSErrors:new URL(entry).protocol === 'https:',
      })
      page.setDefaultTimeout(12_000)
      try {
        const press = control=>touch ? control.tap() : control.click()
        const location = town.locations.find(location=>location.id === id)
        const district = town.districts.find(district=>district.id === location.district)
        await page.goto(entry)
        for (const name of ['Play on one screen','Start game','Ready']) await press(button(page,name))
        await page.getByRole('combobox',{name:'Map view'}).selectOption({label:district.name})
        await press(button(page,location.name))
        await press(page.getByRole('radio',{name:'Rideshare'}))
        await press(button(page,'Confirm trip'))
        const venue = page.getByRole('region',{name:location.name+' venue',exact:true})
        await venue.waitFor()
        const greeting = button(venue,'Dismiss greeting')
        if (await greeting.isVisible()) await press(greeting)
        for (const [surface,name] of names.entries()) {
          if (name) await inspectTexture(page,venue.locator(surfaces[surface]),name)
        }

        for (const state of ['true','false']) {
          const category = venue.locator(`.rail nav [aria-pressed="${state}"]`).first()
          if (await category.isVisible()) await assertContrast(category,id+' category '+state)
        }
        const row = venue.locator('.retail-item').first()
        const item = row.locator('.retail-item-title')
        if (await item.isVisible()) {
          const price = row.locator('.retail-buy')
          await assertContrast(item,id+' item')
          await assertContrast(price,id+' price')
          await press(item)
          await assertContrast(item,id+' selected item')
          await assertContrast(price,id+' selected price')
        }
        if (id === 'poutine') {
          await press(venue.locator('[data-item="garden-poutine"]'))
          await press(button(venue,'Buy Garden Salad Poutine for $19.00'))
          const receipt = venue.locator('.purchase')
          await receipt.getByText(/Bought Garden Salad Poutine for \$19\.00/).waitFor()
          assert.equal(await receipt.evaluate(node=>getComputedStyle(node).backgroundColor),'rgb(34, 41, 52)')
          await assertContrast(receipt,id+' desktop receipt')
          await page.setViewportSize({width:390,height:844})
          await assertContrast(receipt,id+' portrait receipt')
        }
      } finally {
        await page.close()
      }
    }
  } finally {
    await browser.close()
  }
})
