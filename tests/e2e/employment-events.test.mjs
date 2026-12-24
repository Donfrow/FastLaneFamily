import assert from 'node:assert/strict'
import test from 'node:test'
import { closeWeeklyUpdates, localTurnNotice, openBrowser,browserDiagnostics } from './browser.mjs'

const browserEntry = process.env.FASTLANE_N51_WEB_URL ?? process.env.FASTLANE_WEB_URL
test('real shared-device entry shows the market notice privately and reopens office hiring', {
  skip: !browserEntry && 'Set FASTLANE_N51_WEB_URL or FASTLANE_WEB_URL to a staged or published web entry',timeout:90000,
},async () => {
  const browser = await openBrowser()
  try {
    const page = await browser.newPage({viewport:{width:1366,height:768},reducedMotion:'reduce',
      ignoreHTTPSErrors:new URL(browserEntry).protocol === 'https:'})
    page.setDefaultTimeout(10000)
    const {errors} = browserDiagnostics(page)
    const button = (scope,name) => scope.getByRole('button',{name,exact:true})
    const board = page.locator('main#board')
    const employment = page.getByRole('complementary',{name:'Employment',exact:true})
    let layoff
    const nextSeat = async name => {
      await button(page,'End Week').click()
      await localTurnNotice(page, name).waitFor()
      assert(!/laid off|Queue Clerk/.test(await board.innerText()))
      await button(page,'Ready').click()
      await closeWeeklyUpdates(page,async card=>{
        const message = await card.innerText()
        if (/laid off.*Week 5/i.test(message)) layoff = name
      })
      const paper = button(page,'Close newspaper')
      if (await paper.isVisible()) await paper.click()
      await page.locator('.hud').getByText(name,{exact:true}).waitFor()
    }
    const visit = async (district,name) => {
      await page.getByRole('combobox',{name:'Map view',exact:true}).selectOption({label:district})
      await button(page,name).click()
      await button(page,'Confirm trip').click()
      const venue = page.getByRole('region',{name:name + ' venue',exact:true})
      await venue.waitFor()
      return venue
    }
    const office = async () => {
      const venue = await visit('South End','Employment Office')
      await venue.locator('[data-job="bank:queue"]').click()
      return venue
    }
    const hire = async venue => {
      await button(venue,'Apply for Queue Clerk at Trusty Dollars Bank').click()
      await venue.getByText(/Hired as Queue Clerk/).first().waitFor()
    }

    await page.goto(browserEntry)
    await button(page,'Play on one screen').click()
    await page.getByRole('textbox',{name:'Player 1',exact:true}).fill('Affected owner')
    await page.getByRole('textbox',{name:'Player 2',exact:true}).fill('Comparison owner')
    await page.getByLabel('Town seed',{exact:true}).fill('49')
    await page.getByLabel('Starting cash ($)',{exact:true}).fill('5000')
    await button(page,'Start game').click()
    await button(page,'Ready').click()
    await hire(await office())
    await nextSeat('Comparison owner')
    await nextSeat('Affected owner')
    await nextSeat('Comparison owner')
    await nextSeat('Affected owner')
    assert.equal(layoff,'Affected owner')
    const frozen = await office()
    assert.doesNotMatch(await frozen.locator('.office-job-list').innerText(),/temporarily frozen/)
    await button(frozen,'Apply for Queue Clerk at Trusty Dollars Bank').click()
    await frozen.locator('[data-venue-feedback="application"]').getByText(/temporarily frozen through Week 5/).first().waitFor()
    await button(frozen,'Close venue').click()
    const library = await visit('Campus & Civic','Magic Bullet Book Repository')
    const beforeBrowsing = await page.locator('.hud').innerText()
    await button(library,'Job Applications').click()
    const online = page.getByRole('dialog',{name:'Job Applications',exact:true})
    await online.locator('select[name="hiring-venue"]').selectOption({label:'Trusty Dollars Bank'})
    await button(online,'Queue Clerk at Trusty Dollars Bank').click()
    await online.getByText('Hiring is temporarily frozen through Week 5.',{exact:true}).waitFor()
    assert(await button(online,'Apply online').isDisabled())
    assert.equal(await page.locator('.hud').innerText(),beforeBrowsing)
    await button(online,'Close Job Applications').click()
    await nextSeat('Comparison owner')
    assert.equal(await employment.getByText(/laid off/i).count(),0)
    for (const week of [4,5]) {
      await nextSeat('Affected owner')
      await page.locator('.hud').getByText('Week ' + week,{exact:true}).waitFor()
      assert.equal(await employment.getByText(/laid off/i).count(),0)
      await nextSeat('Comparison owner')
    }
    await nextSeat('Affected owner')
    await page.locator('.hud').getByText('Week 6',{exact:true}).waitFor()
    const reopened = await office()
    assert.equal(await reopened.getByText('Hiring is temporarily frozen through Week 5.',{exact:true}).count(),0)
    await hire(reopened)
    assert.deepEqual(errors,[])
  } finally {
    await browser.close()
  }
})
