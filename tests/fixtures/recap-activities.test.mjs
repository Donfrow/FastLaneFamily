import assert from 'node:assert/strict'
import test from 'node:test'
import {apply, beginWeek, createMatch, projectPlayer, projectPublic} from '../../packages/game-core/index.ts'

function game(seed = 42) {
  let state = beginWeek(createMatch({names:['Owner','Neighbor'],mode:'simultaneous',seed}))
  let nextId = 1
  return {
    get state() { return state },
    get owner() { return state.seats[0] },
    at(location) { state.seats[0].location = location },
    player() { return projectPlayer(state,1) },
    send(action, {seat = 1, ok = true} = {}) {
      const command = {id:`action-${nextId++}`,seat,week:state.week,quoteVersion:projectPlayer(state,seat)?.version,...action}
      const result = apply(state,command,0)
      assert.equal(result.receipt.ok,ok,result.receipt.message)
      if (!ok) assert.equal(result.state,state)
      state = result.state
      if (ok) assert.deepEqual(apply(state,command,0),result)
      return result.receipt
    },
    rollover() {
      this.send({type:'endWeek'},{seat:2})
      state = beginWeek(state)
    },
  }
}

test('study recap keeps book subjects, latest course levels and separate committed caffeine and book savings', () => {
  const play = game()
  play.at('tom')
  play.send({type:'buy',item:'double-trouble'})
  play.at('library')
  assert.match(play.send({type:'buy',item:'book-web'}).message,/Studied Web Development/)
  play.at('uni')
  play.send({type:'studyCourse',course:'course-data-structures'},{ok:false})
  assert.equal(play.owner.retail.weekly.studyMinutesSaved,60)
  const charges = [1,2,3].map(() => play.send({type:'studyCourse',course:'book-web'}).amount)
  assert.deepEqual(charges,[6000,0,0])
  assert.equal(play.send({type:'studyCourse',course:'course-programming'}).amount,6000)
  play.send({type:'endWeek'})
  const {recap} = play.player()
  assert.deepEqual(recap.booksStudied,['Web Development'])
  assert.deepEqual(recap.coursesStudied,{
    'book-web':{subject:'Web Development',progress:3,levels:3},
    'course-programming':{subject:'Programming Fundamentals',progress:1,levels:3},
  })
  assert.equal(recap.tuition,12000)
  assert.equal(recap.caffeineMinutesSaved,180)
  assert.equal(recap.bookMinutesSaved,180)
  assert.doesNotMatch(JSON.stringify(projectPublic(play.state)),/booksStudied|coursesStudied|MinutesSaved/)
  play.rollover()
  play.send({type:'endWeek'})
  assert.equal(play.player().recap.caffeineMinutesSaved,undefined)
  assert.equal(play.player().recap.booksStudied,undefined)
})

test('film recap keeps both watched titles and the applied gain at the Happiness cap', () => {
  const play = game()
  play.at('cinema')
  play.owner.happiness = 99.25
  const [first,second] = play.player().services.films
  play.send({type:'watchFilm',poster:'no-such-film'},{ok:false})
  assert.equal(play.send({type:'watchFilm',poster:first.poster}).amount,first.price)
  assert.equal(play.player().happiness,100)
  assert.equal(play.send({type:'watchFilm',poster:second.poster}).amount,second.price)
  play.send({type:'endWeek'})
  const {recap} = play.player()
  assert.equal(recap.purchases,first.price+second.price)
  assert.deepEqual(recap.filmsWatched,[{title:first.title,happiness:.75},{title:second.title,happiness:0}])
  const restored = JSON.parse(JSON.stringify(play.state))
  assert.deepEqual(projectPlayer(restored,1).recap.filmsWatched,recap.filmsWatched)
  assert.equal(projectPlayer(restored,2).recap,undefined)
  assert.doesNotMatch(JSON.stringify(projectPublic(restored)),/filmsWatched|happiness/)
})

test('manual discard and next-start spoilage have separate attributed weeks and exact item quantities', () => {
  const play = game()
  play.send({type:'setAutoEat',enabled:false})
  play.at('wally')
  play.send({type:'buy',item:'wally-salad',quantity:2})
  play.send({type:'buy',item:'wally-box-dinner',quantity:2})
  play.at(play.owner.home)
  const fusilli = play.player().food.stock[0]
  play.send({type:'discardStock',entry:fusilli.id})
  play.send({type:'endWeek'})
  assert.deepEqual(play.player().recap.foodDiscarded,{'wally-salad':{name:fusilli.item.name,quantity:1}})
  assert.equal(play.player().recap.foodSpoiled,undefined)

  play.rollover()
  assert.equal(play.player().food.coldUsed,2)
  const losses = [{name:'Dinner In a Box',quantity:4},{name:fusilli.item.name,quantity:1}]
  assert.deepEqual(play.player().food.spoiled,losses)
  assert.deepEqual(play.player().ledger.foodSpoiled,losses)
  assert.equal(play.player().ledger.foodDiscarded,undefined)
  play.send({type:'endWeek'})
  assert.deepEqual(play.player().recap.foodSpoiled,losses)
  play.rollover()
  assert.deepEqual(play.player().food.spoiled,[])
  assert.equal(play.player().ledger.foodSpoiled,undefined)
  assert.deepEqual(play.player().recap.foodSpoiled,losses)
})

test('club recap preserves role, time, paid tip and dismissal separately from ordinary shift wages', () => {
  const play = game(1)
  play.at('poutine')
  const kitchen = play.send({type:'work'})
  play.at('bare')
  play.owner.job = 'bare:dancer'
  play.owner.retail.clothes['threads-business'] = [7]
  play.owner.health = 65
  const shift = play.send({type:'workClub'})
  assert.match(shift.message,/dismissed you/)
  assert.equal(play.player().job,'unemployed')
  play.send({type:'endWeek'})
  const {recap} = play.player()
  assert.equal(recap.wages,kitchen.amount+shift.amount)
  assert.equal(recap.minutesWorked,960)
  assert.equal(recap.tips,1539)
  assert.deepEqual(recap.clubWork,{roles:{'bare:dancer':480},tips:1539,fatigueMinutes:96,dismissals:['bare:dancer']})
  play.rollover()
  assert(play.player().turnStartHours.losses.some(loss => /late shifts/.test(loss.reason) && loss.minutes === 96))
  assert.deepEqual(play.player().recap.clubWork,recap.clubWork)
  assert.doesNotMatch(JSON.stringify(projectPublic(play.state)),/clubWork|fatigueMinutes|dismissals/)
  play.send({type:'endWeek'})
  assert.equal(play.player().recap.clubWork,undefined)
})
