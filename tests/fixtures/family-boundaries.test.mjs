import assert from 'node:assert/strict'
import test from 'node:test'
import {apply, beginWeek, createMatch, projectPlayer, projectPublic} from '../../packages/game-core/index.ts'
import {retailStudyQuote} from '../../packages/game-core/retail.ts'

function game({names = ['Owner','Neighbor'],seed = 42,...options} = {}) {
  let state = beginWeek(createMatch({names,seed,mode:'simultaneous',advancedFood:true,startingCash:500000,...options}))
  let nextId = 1
  const owner = (seat = 1) => state.seats[seat-1]
  function send(action,{seat = 1,ok = true} = {}) {
    const command = {id:`action-${nextId++}`,seat,week:state.week,quoteVersion:owner(seat).version,...action}
    const result = apply(state,command,0)
    assert.equal(result.receipt.ok,ok,result.receipt.message)
    if (!ok) assert.equal(result.state,state)
    state = result.state
    if (ok) assert.deepEqual(apply(state,command,0),result)
    return result.receipt
  }
  return {
    send,owner,
    get state() { return state },
    player: (seat = 1) => projectPlayer(state,seat),
    buy(location,item,{seat = 1,store} = {}) {
      owner(seat).location = location
      return send({type:'buy',item,...(store ? {store} : {})},{seat})
    },
    nextWeek() {
      for (const seat of state.seats.filter(seat => seat.phase === 'playing')) send({type:'endWeek'},{seat:seat.id})
      state = beginWeek(state)
    },
  }
}

test('first three servings use full, half and quarter effects, while the fourth adds no Health or Happiness', () => {
  const play = game()
  play.owner().health = 70
  play.buy('dollar','dollar-pet-food')
  const risky = play.player().food.stock[0]
  play.buy('poutine','garden-poutine')
  play.buy('poutine','triple-bypass-poutine')
  play.owner().location = play.owner().home
  play.send({type:'eatStock',entry:risky.id})
  play.buy('poutine','garden-poutine')

  assert.deepEqual(play.player().ledger.meals,[4,-2,-3,0])
  assert.equal(play.player().happiness,27)
  assert.equal(play.player().health,70)
  play.send({type:'endWeek'})
  assert.equal(play.player().recap.health,69)
  assert.equal(play.player().recap.mealHealthChange,-1)
  assert.equal(play.player().recap.meals,4)

  const standard = game()
  standard.buy('poutine','lighten-up')
  standard.buy('poutine','garden-poutine')
  assert.deepEqual(standard.player().ledger.meals,[0,2])
})

test('Auto Eat fixes a short week with one cooking bonus whether one or both cooking appliances are installed', () => {
  for (const profile of ['auto-off','uncooked','microwave','both']) {
    const play = game()
    play.buy('bud','kush-gummies')
    play.owner().health = 70
    if (profile === 'auto-off') play.send({type:'setAutoEat',enabled:false})
    if (profile === 'microwave' || profile === 'both') play.buy('best','best-microwave')
    if (profile === 'both') play.buy('best','best-stove')
    play.buy('poutine','garden-poutine')
    play.buy('poutine','triple-bypass-poutine',{store:true})
    assert.deepEqual(play.player().ledger.meals,[4])
    assert.equal(play.player().food.coldUsed,1)
    play.send({type:'endWeek'})

    const {recap} = play.player()
    assert.equal(recap.mealsRequired,2)
    if (profile === 'auto-off') {
      assert.equal(recap.meals,1)
      assert.equal(recap.health,62)
      assert.equal(recap.mealHealthChange,-8)
      assert.equal(recap.foodStorage.coldUsed,1)
      assert.deepEqual(play.owner().nextTimeLosses,[{reason:'because you did not eat enough last week',minutes:360}])
    } else {
      assert.equal(recap.meals,2)
      assert.equal(recap.health,profile === 'uncooked' ? 72 : 73)
      assert.equal(recap.mealHealthChange,profile === 'uncooked' ? 2 : 3)
      assert.equal(recap.foodStorage.coldUsed,0)
      assert.deepEqual(play.owner().nextTimeLosses,[])
    }
  }

  const riskyOnly = game()
  riskyOnly.buy('bud','kush-gummies')
  riskyOnly.owner().health = 70
  riskyOnly.buy('dollar','dollar-pet-food')
  riskyOnly.owner().location = riskyOnly.owner().home
  riskyOnly.send({type:'eatStock',entry:riskyOnly.player().food.stock[0].id})
  riskyOnly.send({type:'endWeek'})
  assert.equal(riskyOnly.player().recap.health,58)
  assert.equal(riskyOnly.player().recap.mealHealthChange,-12)
})

test('cookie purchases repeat only for new commands and produce one 30-hour loss for their owner', () => {
  const play = game({names:['Cookie','Cannabis','Meal']})
  const initial = play.player().cash
  assert.equal(play.buy('bud','brent-magic-cookie').amount,3200)
  assert.equal(play.player().cash,initial-3200)
  assert.equal(play.player().retail.mealsRequired,2)
  assert.equal(play.buy('bud','brent-magic-cookie').amount,3200)
  assert.equal(play.player().cash,initial-6400)
  play.buy('bud','kush-gummies',{seat:2})
  play.buy('poutine','garden-poutine',{seat:3})
  assert.deepEqual([1,2,3].map(seat=>play.player(seat).retail.mealsRequired),[2,2,1])
  play.buy('poutine','lighten-up')
  play.buy('poutine','garden-poutine')
  play.buy('poutine','garden-poutine',{seat:2})
  play.nextWeek()

  assert.deepEqual([1,2,3].map(seat=>play.player(seat).retail.mealsRequired),[1,1,1])
  assert.deepEqual(play.player(1).turnStartHours.losses,[
    {reason:'from napping due to the marijuana you consumed',minutes:1800},
  ])
  assert.deepEqual(play.player(2).turnStartHours.losses,[
    {reason:'because you did not eat enough last week',minutes:360},
  ])
  assert.equal(play.player(3).turnStartHours,undefined)
  assert.deepEqual([1,2,3].map(seat=>play.player(seat).minutes),[1800,3240,3600])
  assert.doesNotMatch(JSON.stringify(projectPublic(play.state)),/marijuana|turnStartHours/)
})

test('coffee strength, book savings, tolerance and recovery follow the frozen weekly boundaries', () => {
  const play = game()
  play.buy('library','book-web')
  play.buy('tom','double-trouble')
  const quote = (base = 480,subject = 'Web Development') => retailStudyQuote(play.owner().retail,base,subject)
  assert.deepEqual(quote(),{minutes:330,bookMinutes:60,coffeeMinutes:90})
  assert.deepEqual(quote(120),{minutes:30,bookMinutes:60,coffeeMinutes:30})
  play.owner().location = 'uni'
  play.send({type:'studyCourse',course:'course-data-structures'},{ok:false})
  assert.equal(play.owner().retail.weekly.coffeeActions,0)
  assert.equal(quote().coffeeMinutes,90)
  for (const savings of [90,60,30]) {
    const before = play.player().minutes
    assert.equal(quote().coffeeMinutes,savings)
    play.send({type:'studyCourse',course:'book-web'})
    assert.equal(before-play.player().minutes,480-60-savings)
  }
  const before = play.player().minutes
  play.send({type:'studyCourse',course:'course-programming'})
  assert.equal(before-play.player().minutes,480-15)
  for (const strength of [60,30,0]) {
    play.buy('tom','double-trouble')
    assert.equal(quote().coffeeMinutes,strength)
    assert.equal(play.owner().retail.weekly.coffeeActions,0)
  }

  play.nextWeek()
  assert.equal(play.player().recap.caffeineMinutesSaved,195)
  assert.equal(play.player().recap.bookMinutesSaved,180)
  assert.equal(play.owner().retail.coffeeStreak,1)
  assert.equal(quote().coffeeMinutes,0)
  play.buy('tom','double-trouble')
  assert.equal(quote().coffeeMinutes,90)
  assert.equal(play.owner().retail.coffeeTolerance,0)
  play.nextWeek()
  assert.equal(play.owner().retail.coffeeStreak,2)
  play.buy('tom','double-trouble')
  assert.equal(play.owner().retail.coffeeTolerance,1)
  assert.equal(quote().coffeeMinutes,85)
  play.nextWeek()
  assert.equal(play.owner().retail.coffeeStreak,3)
  assert.equal(quote().coffeeMinutes,0)
  play.nextWeek()
  assert.equal(play.owner().retail.coffeeStreak,0)
  assert.equal(play.owner().retail.coffeeTolerance,0)
  play.buy('tom','double-trouble')
  assert.equal(quote().coffeeMinutes,90)
})

test('garbage harm survives vitamin and diet recovery until a paid doctor clears it', () => {
  const play = game({seed:51})
  play.owner().location = 'wally'
  play.send({type:'garbage'})
  play.owner().location = 'dollar'
  assert.match(play.send({type:'garbage'}).message,/recovery is limited to 75%/i)
  assert.equal(play.player().health,75)
  play.buy('dollar','dollar-vitamins')
  assert.equal(play.player().health,75)
  play.buy('poutine','garden-poutine')
  assert.deepEqual(play.player().ledger.meals,[0,2])
  play.nextWeek()
  const before = play.player()
  assert.equal(before.health,75)
  assert.equal(before.recap.mealHealthChange,0)
  assert.equal(before.scores.details.healthPenalty,12)
  play.owner().location = 'hospital'
  const doctor = play.send({type:'medicalVisit',treatment:'doctor'})
  assert.equal(doctor.amount,4000)
  assert(doctor.consultation.details.includes('Lasting damage cleared.'))
  assert.equal(play.player().cash,before.cash-4000)
  assert.equal(play.player().health,100)
  assert.equal(play.player().scores.details.healthPenalty,0)
  assert.equal(play.player().scores.current.comfort,before.scores.current.comfort+12)
  assert.doesNotMatch(JSON.stringify(projectPublic(play.state)),/consultation|Lasting damage/)
})
