import assert from 'node:assert/strict'
import {test} from 'node:test'
import {openBrowser} from './browser.mjs'

// Source-level component fixture. Run against npm run dev so the templates are importable.
const entry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/'

test('the Hours Lost clock stays complete and centered on narrow phones', async () => {
  const browser = await openBrowser()
  try {
    for (const [width,height] of [[320,568],[390,844]]) {
      const page = await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true})
      await page.goto(entry)
      await page.locator('#board').waitFor()
      await page.evaluate(async () => {
        const {playerNotices} = await import('/food-view.ts')
        const {weekStartView} = await import('/week-start-view.ts')
        const player = {cbcNotices:[],housing:{rent:null},turnStartHours:{losses:[{minutes:30,reason:'because of hunger'}]}}
        document.querySelector('#board').innerHTML = weekStartView(3,playerNotices(player,true,false),'Brent')
      })
      const dialog = page.getByRole('dialog',{name:'Weekly updates'})
      const clock = dialog.locator('.hours-card img')
      await clock.waitFor({timeout:3000})
      const image = await clock.evaluate(async img => {
        await img.decode()
        const rect = img.getBoundingClientRect()
        const body = img.closest('.weekly-notice-page')
        const bounds = body.getBoundingClientRect()
        return {
          width:rect.width,height:rect.height,ratio:img.naturalWidth/img.naturalHeight,
          centered:Math.abs(rect.left+rect.right-bounds.left-bounds.right) < 2,
          fits:rect.top >= bounds.top && rect.bottom <= bounds.bottom &&
            rect.bottom <= innerHeight && body.scrollWidth === body.clientWidth &&
            rect.bottom <= img.nextElementSibling.getBoundingClientRect().top,
        }
      })
      assert(image.width >= Math.min(width - 80,295) && image.centered && image.fits,JSON.stringify(image))
      assert(Math.abs(image.width-image.height*image.ratio) < 1)
      assert.equal(await dialog.locator('button').count(),1)
      const close = await dialog.locator('.close').boundingBox()
      assert(close.width >= 44 && close.height >= 44 && close.x + close.width <= width)
      await page.close()
    }
  } finally {
    await browser.close()
  }
})

test('all week-start cards use readable projected text and fit the TV', async () => {
  const browser = await openBrowser()
  try {
    for (const [width,height] of [[1280,720],[1920,1080]]) {
      const page = await browser.newPage({viewport:{width,height}})
      await page.goto(entry)
      await page.locator('#board').waitFor()
      const results = await page.evaluate(async () => {
        const {playerNotices} = await import('/food-view.ts')
        const {weekStartView} = await import('/week-start-view.ts')
        const {default:projection} = await import('/tv-venue.css?inline')
        const styles = document.createElement('style')
        styles.textContent = projection
        document.head.append(styles)
        const board = document.querySelector('#board')
        board.inert = true
        // Match the desktop canvas fitted by turnCastViewer with room for the TV header.
        const height = innerHeight - 80
        const scale = Math.min(1,innerWidth/1440,height/850)
        board.style.width = Math.ceil(innerWidth/scale)+'px'
        board.style.height = Math.ceil(height/scale)+'px'
        board.style.setProperty('--tv-venue-text',Math.max(22,20/scale)+'px')
        const message = 'CBC found no grounds for the story.'
        const cbc = {title:'Your Tip About Brent',detail:message}
        const player = {
          name:'Brent',portrait:'brent',startedWeek:3,home:'slum',dismissedWeeklyNotices:{},
          weekend:{title:'Riverside Park',detail:'You had a picnic in the park.',charge:12},
          cbcNotices:[cbc],lastingDamage:4,housing:{rent:100,dueWeek:3,notices:[{title:'Rent',detail:'Rent paid.'}]},
          chauffeurUnavailable:true,turnStartHours:{losses:[{minutes:30,reason:'because of hunger'}]},
          food:{repairNotice:'Fridge repaired.',spoiled:[{name:'Fish',quantity:1}]},
          employmentNotices:[{message:'You were hired.'}],bank:{notices:['Interest paid.']},
          pawn:{notices:['Loan renewed.']},delivery:{notices:[{kind:'food',message:'Order missed.',outcome:'missed'}]},
          retail:{notices:['Purchase complete.']},lotteryResult:{prize:1200,cost:100,count:1},
        }
        const kinds = ['weekend','cbc','health','rent','chauffeur','hours','repair','food',
          'housing','employment','bank','pawn','delivery','retail','lottery']
        return [...kinds,'long'].map(kind => {
          if (kind === 'long') {
            player.dismissedWeeklyNotices.cbc = false
            player.cbcNotices = Array(18).fill(cbc)
          }
          board.innerHTML = weekStartView(3,playerNotices(player,true,false))
          player.dismissedWeeklyNotices[kind] = true
          const body = board.querySelector('.weekly-notice-page')
          const title = board.querySelector('.weekly-notice-card h2')
          const panel = board.querySelector('.week-start-panel')
          const pixels = node => parseFloat(getComputedStyle(node).fontSize)*scale
          return {
            kind,title:title.textContent,heading:pixels(title),
            smallest:Math.min(...[...body.querySelectorAll('p,h3,h4,h5,li,dd,dt')].map(pixels)),
            fits:!panel.querySelector('footer, [data-action=acknowledge-week]') &&
              panel.offsetHeight <= board.clientHeight && panel.offsetWidth <= board.clientWidth &&
              panel.scrollHeight === panel.clientHeight && body.scrollWidth === body.clientWidth,
            overflow:body.scrollHeight > body.clientHeight,scrollable:getComputedStyle(body).overflowY,
          }
        })
      })
      assert.equal(new Set(results.map(row => row.title)).size,15)
      for (const row of results) {
        const label = width+' '+JSON.stringify(row)
        assert(row.fits && row.heading >= 23.99 && row.smallest >= 19.99 && Number.isFinite(row.smallest),label)
        assert.equal(row.overflow,row.kind === 'long',label)
        if (row.overflow) assert.equal(row.scrollable,'auto',label)
      }
      await page.close()
    }
  } finally {
    await browser.close()
  }
})
