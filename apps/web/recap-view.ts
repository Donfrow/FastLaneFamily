import {duration,jobs,locationById,money,type projectPlayer} from '../../packages/game-core/index.ts'
import {bankRecap} from './bank-view.ts'
import {housingRecap} from './housing-view.ts'
import {muggingRecap} from './relax-view.ts'
import {lotteryRecap} from './turn-notice-view.ts'
import {weekendRecap} from './weekend-view.ts'
import {escape} from './ui-assets.ts'

type Recap = NonNullable<ReturnType<typeof projectPlayer>>['recap']
const row = (label:string,value:string|number) => `<dt>${label}</dt><dd>${escape(value)}</dd>`
const recordedMoney = (label:string,amount:number|undefined) =>
  typeof amount === 'number' && amount > 0 ? row(label,money(amount)) : ''
const healthText = (value:number) => String(Number(value.toFixed(2)))

function signed(amount:number,format:(value:number)=>string) {
  const sign = amount < 0 ? '−' : amount > 0 ? '+' : ''
  return sign+format(Math.abs(amount))
}

function injuryRows(recap:NonNullable<Recap>) {
  return (recap.workInjuries ?? []).map(({job,message,healthLost}) => {
    const role = jobs[job]
    const venue = role && locationById.get(role.venue)?.name
    const context = [role?.title,venue].filter(Boolean).join(' at ')
    const loss = healthText(healthLost)
    return row('Work injury',context ? context+' · '+message : message)
      +(healthLost > 0 ? row('Health lost to injury',loss === '0' ? 'Less than 0.01' : '−'+loss) : '')
  }).join('')
}

function deliveryRows(recap:NonNullable<Recap>) {
  const {foodDeliveryRefunds = 0,packageDeliveryRefunds = 0,deliveryRefunds = 0,failedMealDeliveries = 0} = recap
  const unclassified = deliveryRefunds-foodDeliveryRefunds-packageDeliveryRefunds
  return (failedMealDeliveries > 0
    ? row('Meal delivery',failedMealDeliveries+' '+(failedMealDeliveries === 1 ? 'order' : 'orders')+' never arrived') : '')
    +recordedMoney('Puber Eats refunds',foodDeliveryRefunds)
    +recordedMoney('Package refunds',packageDeliveryRefunds)
    +recordedMoney('Delivery refunds',unclassified)
}

function bankIncidentRows(incident:NonNullable<Recap>['bankIncident']) {
  if (!incident) return ''
  return row('Bank incident',incident.message)
    +recordedMoney('Savings lost in bank incident',incident.savingsLost)
    +(incident.shareLost ? row('Share lost in bank incident',`1 ${incident.shareLost} share`) : '')
}

function studyRows(recap:NonNullable<Recap>) {
  const courses = Object.values(recap.coursesStudied ?? {})
  const completed = courses.filter(course => course.progress === course.levels)
  const inProgress = courses.filter(course => course.progress < course.levels)
  const courseList = (entries:typeof courses) => entries.map(({subject,progress,levels})=>`${subject} ${progress}/${levels}`).join(', ')
  return (recap.booksStudied?.length ? row('Subjects studied from books',recap.booksStudied.join(', ')) : '')
    +(inProgress.length ? row('Course progress',courseList(inProgress)) : '')
    +(completed.length ? row('Courses completed',courseList(completed)) : '')
    +(recap.caffeineMinutesSaved ? row('Caffeine study savings',duration(recap.caffeineMinutesSaved)) : '')
    +(recap.bookMinutesSaved ? row('Matching book study savings',duration(recap.bookMinutesSaved)) : '')
}

function filmRows(films:NonNullable<Recap>['filmsWatched']) {
  if (!films?.length) return ''
  const happiness = films.reduce((total,film) => total+film.happiness,0)
  return row('Cinemeh films',films.map(({title}) => title).join(', '))
    +row('Cinema Happiness',signed(happiness,healthText))
}

function foodChangeRow(label:string, changes:{name:string;quantity:number}[]) {
  if (!changes.length) return ''
  return row(label,changes.map(({name,quantity}) => `${name} · ${quantity} ${quantity === 1 ? 'meal' : 'meals'}`).join(', '))
}

function clubRows(work:NonNullable<Recap>['clubWork']) {
  if (!work) return ''
  const jobTitle = (job:string) => jobs[job]?.title ?? job
  const roles = Object.entries(work.roles).map(([job,minutes])=>`${jobTitle(job)} · ${duration(minutes)}`)
  return row('Club jobs worked',roles.join(', '))
    +recordedMoney('Club tips included in wages',work.tips)
    +(work.fatigueMinutes ? row('Late shifts',`Next week −${duration(work.fatigueMinutes)}`) : '')
    +(work.dismissals.length ? row('Club dismissals',work.dismissals.map(jobTitle).join(', ')) : '')
}

export function weeklyRecapBody(recap:Recap) {
  if (!recap) return '<p>No completed week yet.</p>'
  const location = recap.endedAt && locationById.get(recap.endedAt)?.name
  const destination = recap.endedEnRouteTo && locationById.get(recap.endedEnRouteTo)?.name
  const storage = recap.foodStorage
  const casino = recap.casino
  const health = healthText(recap.health)
  const priorHealth = recap.healthBeforeSettlement === undefined ? undefined : healthText(recap.healthBeforeSettlement)
  const foodHealth = Number(recap.mealHealthChange?.toFixed(2) ?? 0)
  return `<p>Week ${recap.week}</p><dl>
    ${row('Cash',money(recap.cash))}
    ${row('Purchases',money(recap.purchases))}
    ${recordedMoney('Food purchases',recap.foodPurchases)}
    ${recordedMoney('Other shopping',recap.shoppingPurchases)}
    ${recordedMoney('Phone plan and repairs',recap.phoneSpending)}
    ${row('Fares',money(recap.fares))}
    ${recordedMoney('Chauffeur fees included in fares',recap.chauffeurFees)}
    ${recap.chauffeurFees ? recordedMoney('Rideshare fares',recap.rideshareFares) : ''}
    ${row('Wages',money(recap.wages))}
    ${recordedMoney('Tips included in wages',(recap.tips ?? 0)-(recap.clubWork?.tips ?? 0))}
    ${typeof recap.minutesWorked === 'number' ? row('Hours worked',duration(recap.minutesWorked)) : ''}
    ${destination ? row('Ended at','En route to '+destination) : location ? row('Ended at',location) : ''}
    ${row('Meals',recap.mealsRequired === undefined ? recap.meals : recap.meals+'/'+recap.mealsRequired)}
    ${storage ? row('Cold storage',storage.coldUsed+'/'+storage.coldCapacity)+row('Pantry',storage.pantryUsed+'/'+storage.pantryCapacity) : ''}
    ${foodChangeRow('Food discarded',Object.values(recap.foodDiscarded ?? {}))}
    ${foodChangeRow('Food spoiled',recap.foodSpoiled ?? [])}
    ${row('Health',health)}
    ${foodHealth ? row('Health from food',signed(foodHealth,String)) : ''}
    ${priorHealth !== undefined && priorHealth !== health ? row('Health at settlement',priorHealth+' → '+health) : ''}
    ${injuryRows(recap)}
    ${housingRecap(recap)}
    ${recordedMoney('Tuition',recap.tuition)}
    ${studyRows(recap)}
    ${deliveryRows(recap)}
    ${recordedMoney('Pawn advances',recap.pawnAdvances)}
    ${recordedMoney('Pawn shop sales',recap.pawnSales)}
    ${recordedMoney('Pawn ticket redemptions',recap.pawnRedemptions)}
    ${recordedMoney('Savings interest',recap.savingsInterest)}
    ${recordedMoney('Loan interest',recap.loanInterest)}
    ${bankIncidentRows(recap.bankIncident)}
    ${casino?.plays ? row('Casino wagers',casino.plays)+row('Casino net',signed(casino.net,money)) : ''}
    ${filmRows(recap.filmsWatched)}
    ${clubRows(recap.clubWork)}
    ${muggingRecap(recap.muggingLosses)}
    ${weekendRecap(recap.weekendSpending)}
    ${lotteryRecap(recap.prizes)}
    ${recordedMoney('Family gift',recap.familyGift)}
    ${recordedMoney('CBC viewer donations',recap.cbcDonations)}
    ${recordedMoney('Emergency cash',recap.recoveryAid)}
    ${recordedMoney('Laundry day cash',recap.laundryCash)}
    ${bankRecap(recap.bank)}
  </dl>`
}
