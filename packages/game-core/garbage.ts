import ratings from './garbage-health.json' with {type:'json'}
import {catalog} from './inventory.ts'
import {consumeRetailItem,type RetailOwner} from './retail.ts'

type Find = {id?:string;name:string;health:number}
type Profile = {chance:number;exposure?:number;healthyChance?:number;foods?:Find[];items?:string[]}
const park = {chance:0.65,foods:[{name:'a picnic sandwich',health:1},{name:'a bruised apple',health:2}]}
const home = {chance:0.55,foods:[{name:'a leftover sandwich',health:1},{name:'cold pizza',health:-1}]}
const profiles:Record<string,Profile> = {
  poutine:{chance:1},pizza:{chance:1},tom:{chance:1},corner:{chance:1},dollar:{chance:1},
  tavern:{chance:1,foods:[{name:'a tavern burger',health:-1},{name:'bar fries',health:-2}]},
  bulk:{chance:1,items:['bulk-fruit']},
  casino:{chance:1,foods:[{name:'a buffet slider',health:-1},{name:'a buffet fruit cup',health:2}]},
  bare:{chance:1,foods:[{name:'bar pretzels',health:-1},{name:'a tray of nachos',health:-2}]},
  hospital:{chance:1,exposure:0.45,healthyChance:0.80,foods:[{name:'a fruit and yogurt cup',health:2},{name:'a sealed pack of crackers',health:0}]},
  bud:{chance:1,items:['kush-gummies','bud-brownie','brent-magic-cookie']},
  wally:{chance:0.50,exposure:0.30,items:['wally-box-dinner','wally-salad']},
  'south-market':{chance:0.55,exposure:0.30,items:['market-staples','market-greens','market-trout','market-fruit']},
  'west-park':park,'river-park':park,slum:home,gated:home,
  cinema:{chance:0.65,foods:[{name:'a tub of popcorn',health:-1},{name:'a pack of movie candy',health:-2}]},
  uni:{chance:0.70,foods:[{name:'a cafeteria wrap',health:2},{name:'a slice of cafeteria pizza',health:-1}]},
  leaky:{chance:0.25,exposure:0.60,foods:[{name:'a break-room sandwich',health:0},{name:'a vending-machine snack',health:-1}]},
}
const empty = ['You found nothing to eat.','You found only empty wrappers.','A seagull got there first.',
  'You found nothing edible. You smell worse than when you started.']
const garbageHealth:Readonly<Record<string,number>> = ratings

export function garbageProfile(venue:string, balanced = false) {
  const profile = profiles[venue] ?? {chance:0.20}
  return {...profile,chance:balanced ? Math.min(0.65,profile.chance) : profile.chance,exposure:profile.exposure ?? 0.25}
}

function foodOptions(venue:string, profile:Profile):Find[] {
  if (profile.foods) return profile.foods
  const {items} = profile
  const options = catalog(venue).filter(item=>items ? items.includes(item.id) :
    (item.kind === 'meal' || item.kind === 'pantry') && item.category !== 'Pet food')
  return options.length ? options.map(item=>({id:item.id,name:item.name,health:item.health ?? garbageHealth[item.id] ?? 0})) :
    [{name:'a packet of crackers',health:0}]
}

export function resolveGarbage(owner:RetailOwner, random:()=>number, balanced = false) {
  const venue = owner.location
  const profile = garbageProfile(venue,balanced)
  const search = random()
  if (search >= profile.chance) {
    const index = Math.floor((search-profile.chance)/(1-profile.chance)*empty.length)
    return {found:false,message:empty[index]}
  }
  const outcome = random()
  if (outcome < 0.05) {
    owner.lastingDamage = Math.min(100,(owner.lastingDamage ?? 0)+25)
    owner.health = Math.max(0,Math.min(100-owner.lastingDamage,owner.health-25))
    return {found:!balanced,message:`You scavenged a used prophylactic and feel queasy. Health recovery is limited to ${100-owner.lastingDamage}% until you see a doctor.`}
  }
  const options = foodOptions(venue,profile)
  const roll = (outcome-0.05)/0.95
  const index = profile.healthyChance === undefined ? Math.floor(roll*options.length) : Number(roll >= profile.healthyChance)
  const item = options[index]
  const before = owner.health
  if (item.health <= 0) consumeRetailItem(owner,{id:`garbage-${venue}-${item.id ?? index}`,name:item.name,kind:'meal',price:0,
    health:item.health,healthExposure:profile.exposure})
  const lost = Number((before-owner.health).toFixed(2))
  const food = item.id ? `discarded ${item.name}` : item.name
  return {found:true,message:`You scavenged and ate ${food}.${lost > 0 ? ` Health fell by ${lost} points.` : ''}`}
}
