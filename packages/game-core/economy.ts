import type {Product} from './inventory.ts'

export type EconomyVersion = 2

// Base prices in cents, before market adjustments or service fees.
const balancedPrices: Readonly<Record<string, number>> = {
  // Weekly groceries and pantry emergency options.
  'dollar-beans': 2200,
  'dollar-peaches': 2200,
  'dollar-stew': 2400,
  'dollar-pet-food': 2000,
  'corner-beans': 2400,
  'corner-crackers': 2400,
  'corner-stew': 2600,
  'corner-oats': 3200,
  'corner-pet-food': 2200,
  'wally-noodles': 2200,
  'wally-box-dinner': 4800,
  'wally-salad': 4800,
  'market-staples': 4400,
  'market-fruit': 6200,
  'market-greens': 6400,
  'market-chicken': 6800,
  'market-trout': 7200,
  'market-cat-food': 2200,
  'market-dog-food': 2200,
  'bulk-staples': 8800,
  'bulk-peaches': 8800,
  'bulk-chicken': 12000,
  'bulk-trout': 12800,
  'bulk-fruit': 17400,
  'bulk-pet-food': 8000,

  // These dishes each give a full meal credit, including the cinema snacks.
  'rehydrated-donut': 2700,
  'egg-regret': 2900,
  'tom-chili': 2800,
  'morning-hurt': 3000,
  'soup-sandwich': 3000,
  'boxed-regret': 3500,
  'garden-poutine': 3500,
  'kale-poutine': 3300,
  'poutine-salad': 3200,
  'triple-bypass-poutine': 4100,
  'dessert-poutine': 3200,
  'palace-combo': 2800,
  'lighten-up': 3100,
  'royal-feast': 4900,
  'tavern-back-booth-chicken': 3900,
  'tavern-regulars-burger': 4200,
  'tavern-sunday-roast': 4600,
  'cinemeh-candy-bar': 2700,
  'cinemeh-gummy-bag': 2900,
  'cinemeh-popcorn': 3100,
  'high-ground-burrito': 3000,
  'high-ground-skillet': 3300,
  'high-ground-temple-bowl': 3400,
  'high-ground-side-buns': 3100,
  'high-ground-chewy': 2700,
  'high-ground-solo': 3000,

  // Coffee, treats and supplements do not fill a meal credit.
  'double-trouble': 700,
  'high-ground-sixty-six': 1050,
  'high-ground-size-matters-not': 900,
  'high-ground-hello-there': 1000,
  'high-ground-signature': 1400,
  'high-ground-chosen-cup': 1200,
  'high-ground-strikes-back': 1200,
  'tavern-ginger-ale': 800,
  'tavern-closing-time-lager': 1200,
  'kush-gummies': 1600,
  'bud-brownie': 1400,
  'bud-seltzer': 1100,
  'bud-tonic': 1300,
  'fast-lane-kush': 2000,
  'bud-preroll': 1300,
  'brent-magic-cookie': 4200,
  'hops-lager': 900,
  'hops-pilsner': 1000,
  'hops-ipa': 1300,
  'hops-stout': 1500,
  'hops-red': 1900,
  'hops-white': 1800,
  'hops-whisky': 3500,
  'hops-gin': 3000,
  'dollar-vitamins': 1000,
  'corner-vitamins': 1200,
  'wally-vitamins': 1200,
  'market-vitamins': 1600,
  'bulk-vitamins': 2400,

  // Durable storage, cooking, communications and transportation.
  'dave-mini-fridge': 15000,
  'wally-mini-fridge': 21000,
  'dave-fridge': 30000,
  'best-fridge': 42000,
  'dave-small-freezer': 19000,
  'wally-small-freezer': 23000,
  'best-small-freezer': 28000,
  'dave-large-freezer': 34000,
  'best-large-freezer': 45500,
  'bulk-large-freezer': 52000,
  'dave-microwave': 14000,
  'best-microwave': 23000,
  'dave-stove': 14000,
  'best-stove': 23000,
  'dave-computer': 28000,
  'best-desktop': 56000,
  'budget-cell-phone': 10000,
  'cell-phone': 17500,
  'fewster-smart': 35000,
  bike: 22000,
  bulkcycle: 48000,
  'dave-e-scooter': 28000,
  'e-scooter': 39000,
  'bulk-e-scooter': 48000,

  // Clothing, books and entertainment.
  'threads-casual': 2500,
  'threads-dress': 7500,
  'threads-business': 15000,
  'playing-cards': 1000,
  'wally-paperback': 1600,
  'wally-crosswords': 1000,
  'corner-puzzle': 1600,
  'dollar-colouring': 800,
  'dollar-board-game': 1500,
  'farm-game': 3500,
  'kart-game': 5000,
  'impulse-kayak': 27500,
  'book-accounting': 2100,
  'book-logistics': 2000,
  'book-web': 2400,
  'book-circuits': 2600,
  'book-urban': 1900,
  'book-writing': 1800,
  'book-nutrition': 2200,
  'book-environment': 2300,
}

const costumePrices: Readonly<Record<number, number>> = {4000: 5500, 6500: 8500, 8500: 11500, 12000: 16000}

export function balancedItemPrice(id: string, base: number): number {
  if (id.startsWith('costume-')) return costumePrices[base] ?? base
  return Object.hasOwn(balancedPrices, id) ? balancedPrices[id] : base
}

export function balancedProduct(item:Product):Product {
  const price = balancedItemPrice(item.id,item.price)
  if (item.id === 'kart-game' || item.id === 'farm-game') {
    return {...item,price,use:'computer-game',stackable:false}
  }
  return price === item.price ? item : {...item,price}
}

// Rescale each affected tier from its existing minimum/maximum into its new
// minimum/maximum. This preserves relative pay based on employer and hazards.
const wageBands: Readonly<Record<number, readonly [number, number, number, number]>> = {
  1: [875, 1125, 1150, 1250],
  2: [1138, 1400, 1275, 1450],
  3: [1413, 1600, 1475, 1650],
  4: [1622, 1800, 1675, 1850],
  5: [1833, 2250, 1875, 2200],
  6: [2125, 2360, 2225, 2400],
  7: [2450, 2875, 2425, 2750],
}

export function balancedHourly(tier: number, hourly: number): number {
  const band = wageBands[tier]
  if (!band) return hourly
  const [oldMin, oldMax, newMin, newMax] = band
  const fraction = Math.max(0, Math.min(1, (hourly - oldMin) / (oldMax - oldMin)))
  return Math.round(newMin + fraction * (newMax - newMin))
}
