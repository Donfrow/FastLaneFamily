import films from './film-data.json' with {type:'json'}
import {money} from './currency.ts'

export type CasinoLedger = {staked:number; net:number; plays:number; compUsed?:boolean; compRedeemed?:boolean; buffetPaid?:boolean; zeroTimeBuffet?:boolean}
type ServicePlayer = {id:number; location:string; cash:number; minutes:number; health:number; happiness:number; lastingDamage?:number;
  ledger:{casino?:CasinoLedger}}
export type ServiceAction =
  | {type:'watchFilm'; poster:string}
  | {type:'medicalVisit'; treatment:'doctor'|'dietician'}
  | {type:'casinoWager'; game:'dice'|'slots'; amount:number}
  | {type:'casinoBuffet'}

export const buffetMeal = {diet:4,happiness:2}
const compTarget = 20000
const balancedCompTarget = 65000
const wagerMinutes = 120
const buffetMinutes = 60
const symbols = ['seven','cherry','bell','bar']
const slotLosses = symbols.flatMap(first => symbols.flatMap(second => symbols.flatMap(third =>
  first === second && second === third ? [] : [[first,second,third]],
)))

function serviceRoll(seed:number,week:number,seat:number,draw:number) {
  let value = seed ^ Math.imul(week,0x319642b3) ^ Math.imul(seat,0x9e3779b1) ^ Math.imul(draw,0x21f0aaad)
  value = Math.imul(value ^ (value >>> 15),0x735a2d97)
  return ((value ^ (value >>> 15)) >>> 0)/4294967296
}

function lineup(seed:number,week:number) {
  const available = [...films]
  // Use the original first-seat draw for the town's shared schedule.
  return Array.from({length:5},(_,index) => available.splice(Math.floor(serviceRoll(seed,week,1,2+index)*available.length),1)[0])
}

function block(player:ServicePlayer,price:number) {
  if (player.cash < price) return `Needs ${money(price)}.`
  if (!player.minutes) return 'No time left this week.'
}

function compAvailable(casino:CasinoLedger|undefined,target:number) {
  return !!casino && !casino.compUsed && casino.staked >= target
}

export function leaveCasino(player:ServicePlayer) {
  const casino = player.ledger.casino
  if (player.location !== 'casino' || !casino) return
  if (casino.compRedeemed) casino.compUsed = true
  delete casino.compRedeemed
  delete casino.buffetPaid
  delete casino.zeroTimeBuffet
}

export function servicesProjection(player:ServicePlayer,seed:number,week:number,priceFor = (base:number)=>base,balanced = false) {
  const {id,location,happiness} = player
  const doctorMinutes = (2+Math.floor(serviceRoll(seed,week,id,1)*7))*30
  const casino = player.ledger.casino
  const goal = priceFor(balanced ? balancedCompTarget : compTarget)
  const buffetPaid = Boolean(casino?.buffetPaid)
  const buffetPrice = buffetPaid || compAvailable(casino,goal) ? 0 : balanced ? priceFor(3800) : 2000
  const doctorPrice = balanced ? 5500 : 4000
  const dieticianPrice = balanced ? 2500 : 2000
  const minimumWager = balanced ? 100 : 1
  return {
    films:location === 'cinema' ? lineup(seed,week).map(film => {
      const price = priceFor(balanced ? 1800 : film.price)
      return {...film,price,happiness:Math.min(film.rating-1,100-happiness),blocked:block(player,price)}
    }) : [],
    medical:location === 'hospital' ? {
      doctor:{price:doctorPrice,minutes:doctorMinutes,blocked:block(player,doctorPrice)},
      dietician:{price:dieticianPrice,minutes:120,blocked:block(player,dieticianPrice)},
    } : null,
    casino:location === 'casino' ? {
      staked:casino?.staked ?? 0, net:casino?.net ?? 0, compUsed:casino?.compUsed ?? false,
      compTarget:goal,buffetPaid,wagerMinutes,minimumWager,wagerBlocked:player.minutes < wagerMinutes ? 'You need 2h for a wager.' : block(player,minimumWager),
      buffet:{price:buffetPrice,minutes:Math.min(buffetMinutes,player.minutes),
        blocked:player.cash < buffetPrice ? `Needs ${money(buffetPrice)}.`
          : !player.minutes && casino?.zeroTimeBuffet ? 'You already had one serving with no time left.' : undefined},
    } : null,
  }
}

export type Consultation = {dialogue:string;details:string[]}
export type FilmAttendance = {title:string; happiness:number}
type Result = {ok:false;message:string} | {
  ok:true; message:string; minutes:number; amount:number; payout?:number; casinoValues?:number[]|string[]; art?:string; consultation?:Consultation;
  film?:FilmAttendance
}

export function serviceResult(player:ServicePlayer, action:ServiceAction, seed:number, week:number, random:()=>number,
  priceFor?: (base:number)=>number,balanced = false):Result {
  const view = servicesProjection(player,seed,week,priceFor,balanced)
  if (action.type === 'watchFilm') {
    const film = view.films.find(film => film.poster === action.poster)
    if (!film) return {ok:false,message:'Choose a film on the Cinemeh lineup.'}
    if (film.blocked) return {ok:false,message:film.blocked}
    player.happiness += film.happiness
    return {ok:true,amount:film.price,minutes:film.minutes,art:film.poster,film:{title:film.title,happiness:film.happiness},
      message:`Watched ${film.title}. Paid ${money(film.price)}. Happiness +${film.happiness}.`}
  }
  if (action.type === 'medicalVisit') {
    const service = view.medical?.[action.treatment]
    if (!service) return {ok:false,message:'Visit Please Wait General for a consultation.'}
    const {price,minutes,blocked} = service
    if (blocked) return {ok:false,message:blocked}
    if (action.treatment === 'doctor') {
      const before = player.health
      const hadLastingDamage = Boolean(player.lastingDamage)
      player.health = 100
      player.lastingDamage = 0
      const message = before === 100 ? 'Your Health was already full.' : 'Your Health is back to full.'
      return {ok:true,amount:price,minutes,art:'doctor',message,consultation:{
        dialogue:before === 100 ? 'Your health looks good. Keep taking care of yourself.' : 'You’re in better shape now. Give yourself a little time to rest.',
        details:[...(before === 100 ? [] : [`Health restored: +${Number((100-before).toFixed(2))} points.`]),
          ...(hadLastingDamage ? ['Lasting damage cleared.'] : [])],
      }}
    }
    const healthy = player.health >= 80
    return {ok:true,amount:price,minutes,art:'dietician',message:'Saw the dietician.',consultation:{
      dialogue:healthy ? 'You’re doing well. There’s room for the occasional treat.' : 'Let’s get a few healthier meals into your week. I have a couple of places in mind.',
      details:[healthy ? 'Your diet is going well. An occasional less healthy meal is fine.' : 'Choose healthier meals this week to help your Health recover.',
        'Lettuce Pretend Poutine Salad (Poutine Palace)', 'Soggy Oats Cup (Corner Stop)'],
    }}
  }
  if (!view.casino) return {ok:false,message:'Visit Lucky Strike for casino activities.'}
  if (action.type === 'casinoBuffet') {
    const {price,minutes,blocked} = view.casino.buffet
    if (blocked) return {ok:false,message:blocked}
    const casino = player.ledger.casino ??= {staked:0,net:0,plays:0}
    const message = price ? `Paid ${money(price)} for buffet access for the rest of this visit. It counts as your weekly meal.`
      : casino.buffetPaid ? 'Your buffet pass covers this serving. It counts as your weekly meal.'
      : 'The casino covered your buffet. It counts as your weekly meal.'
    if (price) casino.buffetPaid = true
    else if (!casino.buffetPaid) casino.compRedeemed = true
    if (!minutes) casino.zeroTimeBuffet = true
    return {ok:true,amount:price,minutes,art:'buffet',message}
  }
  const stake = action.amount
  if (!Number.isSafeInteger(stake) || stake < view.casino.minimumWager || stake > Math.floor(Number.MAX_SAFE_INTEGER/47)) {
    return {ok:false,message:`Enter a valid wager of at least ${money(view.casino.minimumWager)}.`}
  }
  const blocked = view.casino.wagerBlocked ?? block(player,stake)
  if (blocked) return {ok:false,message:blocked}
  const casino = player.ledger.casino ??= {staked:0,net:0,plays:0}
  const goal = view.casino.compTarget
  const wasComped = compAvailable(casino,goal)
  let values:number[]|string[]
  let message:string
  let payout = 0
  if (action.game === 'dice') {
    const dice = Array.from({length:2},()=>Math.floor(random()*6)+1)
    const total = dice[0]+dice[1]
    values = dice
    if (total >= 7) payout = Math.round(stake*16/10)
    message = `${dice[0]} + ${dice[1]} = ${total}`
  } else {
    const draw = random()
    const win = draw < 0.2
    const symbol = draw < 0.1 ? 'seven' : 'cherry'
    values = win ? [symbol,symbol,symbol] : slotLosses[Math.floor((draw-0.2)/0.8*slotLosses.length)]
    if (win) payout = Math.round(stake*47/10)
    message = win ? (symbol === 'seven' ? 'Three sevens' : 'Three cherries') : 'The reels missed'
  }
  if (!Number.isSafeInteger(player.cash-stake+payout) || !Number.isSafeInteger(casino.staked+stake)) {
    return {ok:false,message:'That wager is too large.'}
  }
  casino.staked += stake
  casino.net += payout-stake
  casino.plays++
  const comp = !wasComped && compAvailable(casino,goal) ? ' Free buffet earned. Redeem this week and eat free for that visit.' : ''
  return {ok:true,amount:stake,payout,minutes:wagerMinutes,casinoValues:values,art:action.game,
    message:`${message}. Wagered ${money(stake)}. Payout ${money(payout)}.${comp}`}
}
