import town from './town-data.json' with {type:'json'}
import {gridRoads} from './grid.ts'

type RoadScene = keyof typeof town.scenes
type MarketKind = 'inflation' | 'deflation' | 'market crash'
type Severity = 'Mild' | 'Moderate' | 'Severe'
type News = {title:string; info:string}
type Random = ()=>number
type CompanyScandal = {headline:string; venue:string; jobId:string; relatedJobs:string[]}
type SlumStory = {headline:string; venue:'slum'; residentDelayMinutes?:number}
type CivicEvent = CompanyScandal | SlumStory

const roadIds = new Set(town.roads.map(road => road.id))
const gridRoadIds = new Set(gridRoads.map(road => road.id))
const legacyBridges:Record<string,string> = {
  'ring-east:wally':'retail-nw:ring-east',
  'retail-freight:ring-se':'industry-corner:south-se',
}

function workplaceApproach(venue:string, grid = false) {
  const roads = grid ? gridRoads : town.roads
  return (roads.find(road => road.b === venue) ?? roads.find(road => road.a === venue))?.id
}

// In saved weeks, close the actual bridge or the current approach to the protested venue.
export function currentRoadClosures(closed:string[], protest?:Partial<NonNullable<RoundEvents['workplaceProtest']>>, grid = false) {
  const ids = grid ? gridRoadIds : roadIds
  return [...new Set(closed.flatMap(road => {
    if (ids.has(road)) return [road]
    const current = road === protest?.road && protest.venue ? workplaceApproach(protest.venue,grid)
      : Object.hasOwn(legacyBridges,road) ? legacyBridges[road] : undefined
    return current ? [current] : []
  }))]
}

const marketTypes:readonly {kind:MarketKind;weight:number;changes:number[];layoffs?:number[];headlines:string[]}[] = [
  {kind:'inflation',weight:0.45,changes:[6,14,24],headlines:[
    'Fuel Delay Drives Up Freight Costs',
    'Early Frost Gives Lettuce a Luxury Price Tag',
    'Bridge Detour Drives Up Delivery Costs',
    'Box Shortage Pushes Up Prices',
  ]},
  {kind:'deflation',weight:0.35,changes:[-5,-12,-20],headlines:[
    'Double Orders Send Stores Into Clearance',
    'Record Harvest Brings Produce Prices Down',
    'Cancelled Festival Prompts a Fire Sale',
    'New Freight Route Cuts Delivery Costs',
  ]},
  {kind:'market crash',weight:0.20,changes:[-8,-16,-25],layoffs:[8,22,45],headlines:[
    'Leaky Valve Loses Major Contract. Shares Fall',
    'Major Borrower Folds. Trusty Dollars Freezes Lending',
    "Pension Fund's Poutine Fails to Bring the Gravy. Retirement Savings Crash",
    'Retail Merger Collapses After Chains Spend Expected Savings',
    'Town Insurer Folds. Storefronts Close',
    'Fulfillment Centre Loses Major Client. Suppliers Pull Back',
  ]},
]

const severities:readonly {name:Severity;weight:number;weeks:number;spread:number}[] = [
  {name:'Mild',weight:0.65,weeks:1,spread:3},
  {name:'Moderate',weight:0.25,weeks:2,spread:4},
  {name:'Severe',weight:0.10,weeks:3,spread:5},
]

const slumStories:readonly SlumStory[] = [
  {headline:'Drug Raid at Slum Lord Apartments',venue:'slum',residentDelayMinutes:120},
  {headline:'Police Search Slum Lord Apartments',venue:'slum'},
  {headline:'Police Investigate Homicide at Slum Lord Apartments',venue:'slum'},
]

const companyScandals:readonly CompanyScandal[] = [
  {headline:'Leaky Valve Plant Director Resigns After River Spill',venue:'leaky',jobId:'leaky:director',
    relatedJobs:['leaky:engineer','leaky:maintenance','warehouse:director','bulk:operations-manager']},
  {headline:'Leaky Valve Ousts Production Chief After River Chemical Dumping Inquiry',venue:'leaky',jobId:'leaky:superintendent',
    relatedJobs:['leaky:instruments','warehouse:operations-manager','bulk:operations-manager']},
  {headline:'Tech Bros VP Resigns After Price-Fixing Investigation',venue:'techno',jobId:'techno:vp',
    relatedJobs:['techno:platform','techno:budget','warehouse:director','leaky:director']},
  {headline:'Tech Bros Ousts Software Architect After Customer Data Scandal',venue:'techno',jobId:'techno:architect',
    relatedJobs:['techno:programmer','techno:platform','techno:automation','leaky:instruments']},
  {headline:'Fulfillment #4 Director Steps Down After Fatal Accident and Maintenance Review',venue:'warehouse',jobId:'warehouse:director',
    relatedJobs:['warehouse:supervisor','bulk:operations-manager','bulk:general-manager','leaky:superintendent']},
  {headline:'Fulfillment #4 Fires Operations Manager After Worker Injuries',venue:'warehouse',jobId:'warehouse:operations-manager',
    relatedJobs:['warehouse:dispatcher','bulk:depot-supervisor','bulk:operations-manager','leaky:maintenance']},
  {headline:'Please Wait General Administrator Resigns After Patient Death Review',venue:'hospital',jobId:'hospital:administrator',
    relatedJobs:['hospital:finance','hospital:physician','bulk:operations-manager','gated:operations']},
  {headline:'Please Wait General Administrator Dismissed After Records Inquiry',venue:'hospital',jobId:'hospital:administrator',
    relatedJobs:['hospital:billing','hospital:finance','employment:adviser','gated:operations']},
]

const fillerHeadlines = [
  'Man Ignores Four Fraud Alerts, Asks Bank Why It Stopped at Four',
  'Stove Left On All Afternoon. Manufacturer Asked Where It Was',
  'Buyer Takes Home As-Is Fridge, Says Working Was Implied',
  'Family Skips Fine Print, Shocked to Find It Was Doing Something',
  'Student Misses Every Lecture, Asks University to Explain Absence of Knowledge',
  'Diner Ignores Expiry Date. Poutine Palace Asked to Defend the Calendar',
  'Casino Patron Bets Rent Money, Requests a Landlord Comp',
  'Driver Passes Road Closed Sign, Enters River. Carmaker Asked About Boat Mode',
  'Tenant Calls Sixth Missed Rent Payment an Administrative Detail',
  'Caller Promises Free Money. Customer Shares PIN, Demands Bank Explain Who Fell for It',
  'Man Parks Across Two Spaces. Town Faulted for Painting Lines Too Close',
  'Council Adds Third Sign to Explain First Two Signs',
  'Resident Reports Stolen Bicycle. Police Find It on His Roof Rack',
  'Neighbour Objects to Bakery Smell, Files Complaint Over Breakfast',
  'Library Patron Fined for Late Book, Says Plot Was Moving Slowly',
  'Town Expands Pothole Reporting App After Hole Swallows Test Phone',
]

const roadScenes = [
  {id:'protest',weight:45},
  {id:'bridge',weight:35},
  {id:'picket',weight:20},
] as const

// Only the street closes. Keep the original scene in the rotation for seed 5, week 2.
const gridProtests = [
  {closed:['bank:cinema'],title:'Bank Customers Protest Fee for Complaining',
    info:'The street between Trusty Dollars Bank and Cinemeh is blocked. Both are open. Detour past Threads and CBC.'},
  {closed:['techno:uni'],title:'Students Demand an Unsubscribe Button',
    info:'Protesters block the road between Bovine University and Techno Bros. Both are open. Go via the library and High Ground Coffee.'},
  {closed:['news:threads'],title:'Garment Workers Demand Better Coverage',
    info:'The road between Threads and CBC is blocked. Both are open. Go around via Cinemeh and the bank.'},
  {closed:['liquor:pawn'],title:'Bottle Refund Rally Brings Traffic to a Stop',
    info:'The street between Pawn Again and Hops and Scotch is blocked. Both are open. Detour past West End Park.'},
  {closed:['casino:employment'],title:'Dealers Demand a Better Hand',
    info:'The road between the Employment Office and Lucky Strike Casino is blocked. Both are open. Go around via Knechtel’s Market.'},
  {closed:['bulk:retail-freight'],title:'Bulkco Workers Want Breaks in Bulk',
    info:'Bulkco is open, but the west approach is blocked. Come from the east via Discount Dave’s or Budtenders.'},
  town.scenes.protest,
  {closed:['cracker-factory:industry-middle-west'],title:'Cracker Workers Rally for More Dough',
    info:'The Cracker Factory is open, but the west approach is blocked. Come from the east via the lumber yard or Box Factory.'},
]

const warehouseVenue = 'warehouse'
export const warehouseClosureChance = 1 - Math.pow(0.90,1 / (50 - 8 + 1))
const warehouseClosureHeadline = 'Fulfillment #4 Closes After Union Vote'

export type MarketEpisode = {
  kind:MarketKind; severity:Severity; percent:number; headline:string
  startWeek:number; endWeek:number; layoffChance:number
}

export type RoundEvents = {
  week:number
  market:MarketEpisode|null
  roadScene:RoadScene
  civic:CivicEvent|null
  warehouseClosed:boolean
  warehouseClosedThisWeek:boolean
  workplaceProtest?:{venue:string; road?:string}
  closed:string[]
  news:News|null
  briefing:News|null
  publicEvent:'market'|'road'|'civic'|'warehouse'|null
}

type EventOptions = {
  grid?:boolean
  forceRoad?:Exclude<RoadScene,'clear'>
  initialScene?:RoadScene
  random?:Random
}

type Player = {id:number;home:string;job:string}
type JobLoss = {job:string;reason:'warehouse'|'scandal'|'market';message:string;closedThrough?:number}

function chooseWeighted<T extends {weight:number}>(choices:readonly T[], fraction:number) {
  const target = fraction * choices.reduce((sum,{weight}) => sum+weight,0)
  let cumulative = 0
  for (const choice of choices) {
    cumulative += choice.weight
    if (target < cumulative) return choice
  }
  return choices[choices.length-1]
}

const choose = <T>(choices:readonly T[], random:Random) => choices[Math.floor(random() * choices.length)]

function roll(seed:number, week:number, draw:number) {
  let value = seed ^ Math.imul(week,0x9e3779b1) ^ Math.imul(draw+1,0x85ebca6b)
  value = Math.imul(value ^ (value >>> 16),0x7feb352d)
  value = Math.imul(value ^ (value >>> 15),0x846ca68b)
  return ((value ^ (value >>> 16)) >>> 0) / 0x100000000
}

function varyMarketPoints(base:number, spread:number, random:Random) {
  return base + Math.floor(random() * (2 * spread + 1)) - spread
}

export function rollMarketWeek(week:number, previous:MarketEpisode|null, random:Random):MarketEpisode|null {
  if (week <= 1) return null
  if (previous && previous.endWeek >= week) return previous
  if (random() >= 0.05) return null
  const event = chooseWeighted(marketTypes,random())
  const severity = chooseWeighted(severities,random())
  const tier = severities.indexOf(severity)
  const percent = varyMarketPoints(event.changes[tier],severity.spread,random)
  const layoffChance = event.layoffs ? varyMarketPoints(event.layoffs[tier],severity.spread,random) / 100 : 0
  return {
    kind:event.kind,severity:severity.name,percent,headline:choose(event.headlines,random),
    startWeek:week,endWeek:week + severity.weeks - 1,layoffChance,
  }
}

export function marketPrice(baseCents:number, market:MarketEpisode|null|undefined, fixed=false) {
  return fixed || !market ? Math.round(baseCents) : Math.round(Math.round(baseCents) * (100 + market.percent) / 100)
}

function rollCivicEvent(warehouseClosed:boolean, random:Random):CivicEvent|null {
  if (random() >= 0.05) return null
  if (random() < 0.4) return {...choose(slumStories,random)}
  const choices = companyScandals.filter(story => !warehouseClosed || story.venue !== warehouseVenue)
  const event = choose(choices,random)
  return {...event,relatedJobs:[...event.relatedJobs]}
}

function rollRoadScene(previous:RoadScene, warehouseClosed:boolean, random:Random):RoadScene {
  if (previous !== 'clear' || random() >= 0.06) return 'clear'
  const choices = roadScenes.filter(({id}) => !warehouseClosed || id !== 'picket')
  return chooseWeighted(choices,random()).id
}

function closures(scene:RoadScene, warehouseClosed:boolean, workplaceRoad?:string, sceneRoads = town.scenes[scene].closed) {
  return [...new Set([
    ...sceneRoads,
    ...(warehouseClosed ? town.scenes.picket.closed : []),
    ...(workplaceRoad ? [workplaceRoad] : []),
  ])]
}

function roadNews(scene:Exclude<RoadScene,'clear'>):News {
  const {title,info} = town.scenes[scene]
  return {title:scene === 'picket' ? 'Picket Blocks Access to Fulfillment Centre #4' : title,info}
}

function eventWeek(week:number, previous:RoundEvents|undefined, options:EventOptions, random:Random):RoundEvents {
  if (week === 1) {
    const roadScene = options.initialScene ?? 'clear'
    const news = roadScene === 'clear' ? null : roadNews(roadScene)
    return {week,market:null,roadScene,civic:null,warehouseClosed:false,warehouseClosedThisWeek:false,
      closed:closures(roadScene,false),news,briefing:news,publicEvent:news ? 'road' : null}
  }
  const forced = options.forceRoad
  const market = forced ? null : rollMarketWeek(week,previous?.market ?? null,random)
  const warehouseClosedPreviously = previous?.warehouseClosed ?? false
  const warehouseClosedThisWeek = !forced && !market && week >= 8 &&
    !warehouseClosedPreviously && random() < warehouseClosureChance
  const warehouseClosed = warehouseClosedPreviously || warehouseClosedThisWeek
  const roadScene = forced ?? (market || warehouseClosedThisWeek ? 'clear' :
    rollRoadScene(previous?.roadScene ?? 'clear',warehouseClosed,random))
  const civic = market || warehouseClosedThisWeek || roadScene !== 'clear' ? null : rollCivicEvent(warehouseClosed,random)
  const protest = options.grid && !forced && roadScene === 'protest' ? choose(gridProtests,random) : undefined
  let news:News|null = null
  let publicEvent:RoundEvents['publicEvent'] = null
  if (market) {
    publicEvent = 'market'
    const change = market.percent > 0 ? '+' + market.percent : String(market.percent)
    news = {title:market.headline,info:market.severity + ' ' + market.kind + '. Current prices ' + change + '% through Week ' + market.endWeek + '.'}
  } else if (warehouseClosedThisWeek) {
    publicEvent = 'warehouse'
    news = {title:warehouseClosureHeadline,info:'Fulfillment Centre #4 and its service road have closed permanently.'}
  } else if (roadScene !== 'clear') {
    publicEvent = 'road'
    news = protest ? {title:protest.title,info:protest.info} : roadNews(roadScene)
  } else if (civic) {
    publicEvent = 'civic'
    news = {title:civic.headline,info:'jobId' in civic ? 'An emergency job opening followed the scandal.' :
      'Police were reported at Slum Lord Apartments.'}
  }
  return {week,market,roadScene,civic,warehouseClosed,warehouseClosedThisWeek,closed:closures(roadScene,warehouseClosed,undefined,protest?.closed),
    news,briefing:market && market.startWeek !== week ? null : news,publicEvent}
}

export function prepareEventWeek(seed:number, week:number, previous?:RoundEvents, options:EventOptions = {}):RoundEvents {
  if (!Number.isSafeInteger(week) || week < 1) throw new RangeError('Expected a positive whole week.')
  if (previous?.week === week) return previous
  let current = previous && previous.week < week ? previous : undefined
  for (let next = (current?.week ?? 0) + 1; next <= week; next++) {
    let draw = 0
    const optionsForWeek = {
      grid:options.grid,
      initialScene:options.initialScene,
      forceRoad:next === week ? options.forceRoad : undefined,
    }
    const random = next === week && options.random ? options.random : () => roll(seed ^ 0x243f6a88,next,draw++)
    current = eventWeek(next,current,optionsForWeek,random)
  }
  return current!
}

export function exchangeEventAdjustment(events:RoundEvents, venue?:string) {
  const {market,civic,week} = events
  let change = civic?.venue && civic.venue === venue ? -18 : 0
  if (market?.startWeek === week) {
    if (market.kind === 'inflation') change += market.percent * 0.25
    if (market.kind === 'deflation') change += market.percent * 0.35
    if (market.kind === 'market crash') change -= Math.max(12,1.2 * Math.abs(market.percent))
  }
  return change
}

export function playerEventEffects(seed:number, events:RoundEvents, player:Player,
  random:Random = () => roll(seed ^ 0x13198a2e,events.week,player.id)) {
  const {market,civic,week} = events
  const notices:string[] = []
  const delayMinutes = civic?.venue === player.home && 'residentDelayMinutes' in civic ? civic.residentDelayMinutes ?? 0 : 0
  if (delayMinutes) notices.push('Police activity at Slum Lord Apartments delayed your week.')
  let jobLoss:JobLoss|undefined
  if (events.warehouseClosed && player.job.startsWith(warehouseVenue + ':')) {
    jobLoss = {job:player.job,reason:'warehouse',message:'You lost your job at Fulfillment Centre #4 after the closure.'}
  } else if (civic && 'jobId' in civic && civic.jobId === player.job) {
    jobLoss = {job:player.job,reason:'scandal',message:'You lost your job after the scandal.'}
  } else if (player.job && market?.startWeek === week && market.layoffChance > 0 && random() < market.layoffChance) {
    jobLoss = {job:player.job,reason:'market',closedThrough:market.endWeek,
      message:'You were laid off. The opening is paused through Week ' + market.endWeek + '.'}
  }
  return {delayMinutes,jobLoss,notices}
}

export function scandalOpening(events:RoundEvents) {
  const {civic,week} = events
  if (civic && 'jobId' in civic) return {job:civic.jobId,relatedJobs:[...civic.relatedJobs],through:week + 2}
}

export function venueEventBlock(events:RoundEvents|undefined, venue:string) {
  if (venue === warehouseVenue && events?.warehouseClosed) return 'Fulfillment Centre #4 has permanently closed.'
  if (events?.workplaceProtest?.venue === venue) {
    const name = town.locations.find(location => location.id === venue)?.name ?? venue
    return name + ' is closed this week due to a protest.'
  }
}

export function withWorkplaceProtest(events:RoundEvents, venue:string, headline:string, previous?:RoundEvents, grid = false) {
  if (events.week < 2 || events.news || events.roadScene !== 'clear' || (previous && previous.roadScene !== 'clear') ||
      venueEventBlock(events,venue) || !town.locations.some(location => location.id === venue)) return events
  const road = workplaceApproach(venue,grid)
  const news = {title:headline,info:'A protest has closed the workplace and its approach this week.'}
  return {...events,workplaceProtest:{venue,road},news,briefing:news,publicEvent:'civic' as const,
    closed:closures(events.roadScene,events.warehouseClosed,road)}
}

export function newspaperHeadline(week:number, news?:News|null) {
  return news?.title || fillerHeadlines[(week - 1) % fillerHeadlines.length]
}

