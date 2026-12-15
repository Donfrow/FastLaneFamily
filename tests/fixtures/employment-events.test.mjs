import assert from 'node:assert/strict'
import test from 'node:test'
import {apply,beginWeek,createMatch,projectPlayer,projectPublic} from '../../packages/game-core/index.ts'
import courses from '../../packages/game-core/education-data.json' with {type:'json'}

const modes = ['local','turn-based','simultaneous']

function runtime(mode,seed) {
  let state = createMatch({names:['Affected owner','Comparison owner'],mode,seed,startingCash:500000,careerTime:'standard'})
  let serial = 0
  const view = seat => projectPlayer(state,seat)
  function send(seat,action,ok = true) {
    const command = {id:'business-event-' + ++serial,seat,week:state.week,
      quoteVersion:state.seats[seat-1].version,...action}
    const result = apply(state,command,0)
    assert.equal(result.receipt.ok,ok,result.receipt.message)
    if (ok) assert.deepEqual(apply(result.state,command,0),result)
    else assert.equal(result.state,state)
    state = result.state
    return result.receipt
  }
  return {
    get state() { return state },
    owner(seat) { return state.seats[seat-1] },
    view,send,
    start(seat) {
      if (mode === 'local') {
        assert.equal(view(1),null)
        assert.equal(view(2),null)
        send(seat,{type:'ready'})
      } else if (seat === 1) {
        state = beginWeek(JSON.parse(JSON.stringify(state)))
      }
      assert(view(seat))
    },
    end(seat) {
      send(seat,{type:'endWeek'})
      if (seat === 2) state = JSON.parse(JSON.stringify(state))
    },
    at(seat,location) { this.owner(seat).location = location },
    offer(seat,id) {
      const offer = view(seat).career.offers.find(row=>row.id === id)
      assert(offer,id)
      return offer
    },
    office(seat,id) {
      return send(seat,{type:'applyJob',job:id,vacancyVersion:this.offer(seat,id).version})
    },
  }
}

test('private work availability and execution agree when a workplace protest closes a shift',()=>{
  for (const mode of modes) {
    const game = runtime(mode,42)
    game.start(1)
    game.at(1,'poutine')
    assert.equal(game.view(1).workBlocked,undefined)
    game.state.town.events.workplaceProtest = {venue:'poutine'}
    const blocked = game.view(1).workBlocked
    assert.match(blocked,/Poutine Palace is closed this week due to a protest/)
    assert.equal(game.send(1,{type:'work'},false).message,blocked)
    assert.equal(game.send(1,{type:'workForWeek'},false).message,blocked)
    assert.equal(JSON.stringify(projectPublic(game.state)).includes('workBlocked'),false)
  }
})

test('Dollarish public quick apply stays unavailable through an actual Stockroom layoff freeze', () => {
  const g = runtime('simultaneous',226)
  const vacancy = 'dollar:stock'
  g.start(1)
  assert.equal(projectPublic(g.state).town.vacancy.available,true)
  g.start(2)
  g.at(2,'employment')
  assert.equal(g.office(2,vacancy).hired,true)
  assert.equal(projectPublic(g.state).town.vacancy.available,false)
  g.end(1)
  g.end(2)

  for (const week of [2,3,4]) {
    g.start(1)
    g.start(2)
    assert.equal(g.state.week,week)
    assert.equal(g.state.careerLocks[vacancy],3)
    assert.equal(g.state.town.vacancy.available,true)
    assert.equal(projectPublic(g.state).town.vacancy.available,week === 4)
    assert.equal(g.view(2).job,'unemployed')
    if (week === 2) assert(g.view(2).employmentNotices.some(notice=>notice.job === vacancy && notice.kind === 'dismissed'))
    g.at(1,'employment')
    assert.equal(g.offer(1,vacancy).available,week === 4)
    g.end(1)
    g.end(2)
  }
})

for (const mode of modes) {
  test(mode + ' seed 49 isolates a three-week market freeze and rehires on the first reopened week', () => {
    const g = runtime(mode,49)
    const affected = 'bank:queue'
    const alternate = 'dollar:stock'
    for (let week = 1; week <= 6; week++) {
      assert.equal(g.state.week,week)
      g.start(1)
      if (week === 1) {
        g.at(1,'employment')
        assert.equal(g.office(1,affected).hired,true)
      }
      if (week === 2) {
        g.at(1,'bank')
        assert.equal(g.send(1,{type:'work'}).amount,8600)
      }
      if (week >= 3) {
        g.at(1,'employment')
        const owner = g.view(1)
        const inFreeze = week <= 5
        if (inFreeze) assert.deepEqual(projectPublic(g.state).eventNews,g.state.town.events.news)
        const offer = g.offer(1,affected)
        assert.equal(offer.available,!inFreeze)
        assert.equal(offer.blocked,inFreeze ? 'Hiring is temporarily frozen through Week 5.' : undefined)
        assert.equal(g.state.careerLocks[affected],5)
        assert.equal(g.state.careerLocks[alternate],undefined)
        assert.equal(owner.job,'unemployed')
        const notices = owner.employmentNotices.filter(notice=>notice.job === affected && notice.kind === 'dismissed')
        assert.equal(notices.length,week === 3 ? 1 : 0)
        if (week === 3) {
          assert.match(notices[0].message,/laid off.*Week 5/i)
          assert.equal(owner.recap.wages,8600)
          assert.equal(g.state.town.events.market.kind,'market crash')
        }
        if (week === 4) g.owner(1).minutes = 60
        const beforeFiling = g.view(1)
        const filed = g.office(1,affected)
        assert.equal(filed.hired,!inFreeze)
        assert.equal(g.view(1).cash,beforeFiling.cash)
        assert.equal(beforeFiling.minutes-g.view(1).minutes,Math.min(beforeFiling.minutes,120))
        if (inFreeze) assert.match(filed.message,/Hiring is temporarily frozen through Week 5\./)
        if (week === 4) {
          assert.equal(g.owner(1).actionCarryover,60)
          assert.match(filed.message,/1h carries into next week/)
        }
        if (week === 5) assert(owner.turnStartHours.losses.some(loss=>loss.reason === 'due to last week’s job application' && loss.minutes === 60))
        assert.equal(g.view(1).job,inFreeze ? 'unemployed' : affected)
        assert.doesNotMatch(JSON.stringify(projectPublic(g.state)),/laid off|employmentNotices|Queue Clerk|careerLocks/)
      }
      g.end(1)

      g.start(2)
      if (week === 1) {
        g.at(2,'employment')
        assert.equal(g.office(2,alternate).hired,true)
      }
      const comparison = g.view(2)
      assert.equal(comparison.job,alternate)
      assert(!comparison.employmentNotices.some(notice=>notice.job === affected))
      if (week >= 3 && week <= 5) {
        g.at(2,'employment')
        assert.equal(g.offer(2,affected).available,false)
      }
      g.end(2)
    }
  })

  test(mode + ' seed 37 targets one Tech Bros role and honors the scandal hiring exception through Week 4', () => {
    const g = runtime(mode,37)
    const architect = 'techno:architect'
    const programmer = 'techno:programmer'
    // Position an already hired senior incumbent and an existing programmer with the exact emergency experience.
    g.owner(1).job = architect
    g.owner(2).job = programmer
    g.owner(2).workHistory = [{job:programmer,week:1,minutes:1440}]
    g.owner(2).education.levels = Object.fromEntries(courses.courses.filter(course=>course.track === 'technology')
      .map(({id,levels})=>[id,levels]))
    for (let week = 1; week <= 5; week++) {
      g.start(1)
      if (week === 2) {
        assert.equal(g.view(1).job,'unemployed')
        assert(g.view(1).employmentNotices.some(notice=>notice.job === architect && notice.kind === 'dismissed' &&
          /after the scandal/.test(notice.message)))
        assert.equal(g.state.careerLocks?.[architect],undefined)
        assert.equal(g.state.town.events.civic.jobId,architect)
        assert.match(projectPublic(g.state).town.news.title,/Customer Data Scandal/)
        assert.doesNotMatch(JSON.stringify(projectPublic(g.state)),/lost your job|techno:architect|employmentNotices/)
      }
      g.end(1)

      g.start(2)
      g.at(2,'employment')
      const offer = g.offer(2,architect)
      const emergency = g.state.emergencyOpenings?.[architect]
      if (week >= 2 && week <= 4) {
        assert.equal(emergency.through,4)
        assert.deepEqual(offer.experience,[{line:'Lead Programmer 24/24 h',met:true}])
        assert.equal(g.state.emergencyOpenings[programmer],undefined)
      } else {
        assert.equal(emergency,undefined)
        assert.deepEqual(offer.experience,[{line:'Lead Programmer 0/40 h',met:false}])
      }
      if (week === 2) {
        assert.equal(g.view(2).job,programmer)
        assert(!g.view(2).employmentNotices.some(notice=>notice.kind === 'dismissed'))
        assert.equal(offer.available,true)
        assert.match(g.office(2,architect).message,/review your application next week/)
      }
      if (week === 3) {
        assert.equal(g.view(2).job,architect)
        assert(g.view(2).employmentNotices.some(notice=>notice.job === architect && notice.kind === 'hired'))
      }
      g.end(2)
    }
  })
}
