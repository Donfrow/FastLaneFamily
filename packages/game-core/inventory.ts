import source from './food-data.json' with { type: 'json' }
import {housingPowered} from './housing.ts'
import {money} from './currency.ts'
import type {RetailItem} from './retail.ts'

type Storage = 'cold' | 'pantry'
type ApplianceSlot = 'fridge' | 'freezer' | 'microwave' | 'stove' | 'computer' | 'tv'

export type Product = RetailItem & {
  id: string
  name: string
  category: string
  price: number
  kind: 'meal' | 'pantry' | 'cold' | 'appliance' | 'gear' | 'treat' | 'vitamin' | 'book' | 'lotto' | 'newspaper' | 'phone'
  diet: number
  happiness: number
  description: string
  artPath?: string
  storage?: Storage
  quantity?: number
  slot?: ApplianceSlot
  capacity?: number
  breakChance?: number
  noDelivery?: boolean
}

const offers = source as Record<string, Product[]>
const products = new Map(Object.values(offers).flat().map(item => [item.id, item]))
export const catalog = (venue: string) => offers[venue] ?? []
export const productById = (id:string) => products.get(id)
export const quickGroceryPackSizes = [1,2,4] as const
export type GroceryPack = typeof quickGroceryPackSizes[number]
export const isGroceryPack = (value:unknown):value is GroceryPack => quickGroceryPackSizes.some(count=>count===value)
const shopQuantityCap = 10

export function isShopQuantity(value:unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 1 && value <= shopQuantityCap
}

type FoodPack = {id:number; item:Product; remaining:number}
type Condition = 'working' | 'broken' | 'damaged'
export type ApplianceCopy = {id:number; item:Product; paidPrice?:number; condition?:Condition; repairCost?:number}
type SpoiledFood = {name:string; quantity:number}
type SpoilageStorage = {coldUsed:number; coldCapacity:number}
export type Inventory = {
  autoEat: boolean
  nextId: number
  stock: FoodPack[]
  appliances: ApplianceCopy[]
  spoiled: SpoiledFood[]
  spoilage?: SpoilageStorage
  fridgeOutOfService?: boolean
  breakdown?: {copy:number; week:number; repairCost?:number}
  repairNotice?: string
}

export type InventoryOwner = {home:string; inventory?:Inventory; pantry?:Product[]}
export const pantryCapacity = 4
const basicFridge = 2

export function inventoryFor(owner: InventoryOwner): Inventory {
  if (owner.inventory) return owner.inventory
  // The playable slice saved one old product object per pantry purchase.
  const stock = (owner.pantry ?? []).map((legacy, index) => ({
    id:index + 1, item:products.get(legacy.id) ?? {...legacy, storage:'pantry' as const}, remaining:1,
  }))
  return { autoEat:true, nextId:stock.length + 1, stock, appliances:[], spoiled:[] }
}

export function prepareInventory(owner: InventoryOwner) {
  const inventory = owner.inventory ??= inventoryFor(owner)
  delete owner.pantry
  return inventory
}

const powered = (owner: InventoryOwner) => housingPowered(owner.home)

function installed(inventory:Inventory, slot:ApplianceSlot) {
  let chosen:ApplianceCopy | undefined
  for (const copy of inventory.appliances) {
    if (copy.item.slot !== slot || (copy.condition && copy.condition !== 'working')) continue
    const difference = (copy.item.capacity ?? 0) - (chosen?.item.capacity ?? 0)
    if (!chosen || difference > 0 || (difference === 0 && copy.item.price > chosen.item.price)) chosen = copy
  }
  return chosen
}

export function canCook(owner:InventoryOwner) {
  const inventory = inventoryFor(owner)
  return powered(owner) && Boolean(installed(inventory,'microwave') || installed(inventory,'stove'))
}

export function hasHomeComputer(owner:InventoryOwner & {location:string}) {
  return owner.location === owner.home && powered(owner) && Boolean(installed(inventoryFor(owner),'computer'))
}

export function storageOf(item: Product): Storage {
  return item.storage ?? 'cold'
}

export function storageUsed(inventory: Inventory, storage: Storage) {
  return inventory.stock.reduce((sum, entry) => sum + (storageOf(entry.item) === storage ? entry.remaining : 0), 0)
}

export function shopQuantityLimit(item:Product, inventory?:Inventory) {
  if (item.dineInTicks || item.bulkPantry || item.id === 'market-staples') return 1
  if (item.kind === 'appliance') return shopQuantityCap
  if ((item.kind !== 'pantry' && item.kind !== 'cold') || item.id.startsWith('bulk-')) return 1
  if (!inventory || storageOf(item) !== 'pantry') return shopQuantityCap
  const free = pantryCapacity - storageUsed(inventory,'pantry')
  return Math.max(0,Math.min(shopQuantityCap,Math.floor(free/(item.quantity ?? 1))))
}

function capacity(owner: InventoryOwner, inventory: Inventory) {
  if (!powered(owner)) return basicFridge
  return (installed(inventory,'fridge')?.item.capacity ?? (inventory.fridgeOutOfService ? 0 : basicFridge)) + (installed(inventory,'freezer')?.item.capacity ?? 0)
}

export function foodProjection(owner: InventoryOwner, advanced: boolean) {
  const inventory = inventoryFor(owner)
  return {
    advanced, autoEat:inventory.autoEat, stock:inventory.stock, spoiled:inventory.spoiled, spoilage:inventory.spoilage,
    repairNotice:inventory.repairNotice, fridgeOutOfService:inventory.fridgeOutOfService ?? false,
    appliances:inventory.appliances.map(copy => ({
      ...copy, condition:copy.condition ?? 'working', repairCost:copy.condition && copy.condition !== 'working'
        ? copy.repairCost ?? repairQuote(copy.item) : undefined,
      installed:powered(owner) && !!copy.item.slot && installed(inventory,copy.item.slot)?.id === copy.id,
    })),
    coldUsed:storageUsed(inventory,'cold'), coldCapacity:capacity(owner,inventory),
    pantryUsed:storageUsed(inventory,'pantry'), pantryCapacity,
  }
}

export function storeFood(inventory:Inventory, item:Product) {
  inventory.stock.push({ id:inventory.nextId++, item, remaining:item.quantity ?? 1 })
}

export function storeAppliance(owner:InventoryOwner, item:Product, source?:Omit<ApplianceCopy,'item'|'id'> & {id?:number}, price?:RepairPrice) {
  const inventory = prepareInventory(owner)
  const id = source?.id ?? inventory.nextId
  inventory.nextId = Math.max(inventory.nextId,id+1)
  const copy = {...source,id,item}
  if (copy.condition && copy.condition !== 'working') copy.repairCost ??= repairQuote(item,price)
  inventory.appliances.push(copy)
  const equipped = powered(owner) && !!item.slot && installed(inventory,item.slot)?.id === id
  if (equipped && item.slot === 'fridge') inventory.fridgeOutOfService = false
  return equipped
}

export function storePurchasedAppliances(owner:InventoryOwner, item:Product, count:number, total:number) {
  const basis = Math.floor(total/count)
  const remainingCents = total%count
  let installed = false
  for (let index = 0; index < count; index++) {
    const paidPrice = basis + (index < remainingCents ? 1 : 0)
    const equipped = storeAppliance(owner,item,{paidPrice})
    installed ||= equipped
  }
  return installed
}

type RepairOwner = InventoryOwner & {cash:number}
type RepairPrice = (base:number) => number
const applianceSlots:ApplianceSlot[] = ['fridge','freezer','microwave','stove','computer']
const repairQuote = (item:Product,price:RepairPrice = base=>base) => Math.round(price(item.price)*(item.id.startsWith('dave-') ? 25 : 15)/100)

export function selectBreakdown(owner:InventoryOwner, week:number, random:()=>number, price?:RepairPrice) {
  if (!powered(owner)) return false
  const inventory = prepareInventory(owner)
  for (const slot of applianceSlots) {
    const copy = installed(inventory,slot)
    const failureRate = copy && (products.get(copy.item.id) ?? copy.item).breakChance
    if (!copy || !failureRate || random() >= failureRate) continue
    inventory.breakdown = {copy:copy.id,week,repairCost:repairQuote(copy.item,price)}
    return true
  }
  return false
}

export function settleApplianceRepair(owner:RepairOwner, week:number, remainingBudget:number) {
  const inventory = prepareInventory(owner)
  const incident = inventory.breakdown
  delete inventory.breakdown
  delete inventory.repairNotice
  if (incident?.week !== week || !powered(owner)) return 0
  const copy = inventory.appliances.find(option => option.id === incident.copy)
  if (!copy?.item.slot || installed(inventory,copy.item.slot) !== copy) return 0
  const cost = incident.repairCost ?? repairQuote(copy.item)
  const budget = Math.min(owner.cash,remainingBudget)
  if (cost <= budget) {
    owner.cash -= cost
    inventory.repairNotice = `${copy.item.name} broke down. Paid ${money(cost)} automatically to repair it.`
    return cost
  }
  copy.condition = 'broken'
  copy.repairCost = cost
  if (copy.item.slot === 'fridge') inventory.fridgeOutOfService = true
  inventory.repairNotice = `${copy.item.name} broke down. Repair it for ${money(cost)} in My Belongings.`
  return 0
}

export function repairAppliance(owner:RepairOwner, id:number) {
  const inventory = prepareInventory(owner)
  const copy = inventory.appliances.find(option => option.id === id)
  if (!copy?.condition || copy.condition === 'working') return {ok:false,message:'That appliance does not need repair.'}
  const amount = copy.repairCost ?? repairQuote(copy.item)
  if (owner.cash < amount) return {ok:false,message:`You need ${money(amount)} to repair that appliance.`}
  const active = copy.item.slot && installed(inventory,copy.item.slot)
  owner.cash -= amount
  copy.condition = 'working'
  delete copy.repairCost
  if (active && (active.item.capacity ?? 0) === (copy.item.capacity ?? 0) && active.item.price === copy.item.price) {
    const repairedIndex = inventory.appliances.indexOf(copy)
    const activeIndex = inventory.appliances.indexOf(active)
    if (repairedIndex < activeIndex) {
      inventory.appliances.splice(repairedIndex,1)
      inventory.appliances.splice(activeIndex,0,copy)
    }
  }
  if (copy.item.slot === 'fridge') inventory.fridgeOutOfService = false
  return {ok:true,amount,message:`Repaired ${copy.item.name} for ${money(amount)}.`}
}

export function useStock(inventory: Inventory, entry: FoodPack, quantity = 1) {
  entry.remaining -= quantity
  if (!entry.remaining) inventory.stock.splice(inventory.stock.indexOf(entry),1)
}

export function trimColdStock(owner: InventoryOwner) {
  const inventory = prepareInventory(owner)
  inventory.spoiled = []
  delete inventory.spoilage
  const coldCapacity = capacity(owner,inventory)
  let excess = storageUsed(inventory,'cold') - coldCapacity
  if (excess <= 0) return
  const losses = new Map<string,SpoiledFood>()
  for (let index = inventory.stock.length - 1; index >= 0 && excess > 0; index--) {
    const entry = inventory.stock[index]
    if (storageOf(entry.item) !== 'cold') continue
    const quantity = Math.min(excess,entry.remaining)
    const prior = losses.get(entry.item.id)
    if (prior) prior.quantity += quantity
    else losses.set(entry.item.id,{name:entry.item.name,quantity})
    useStock(inventory,entry,quantity)
    excess -= quantity
  }
  inventory.spoiled = [...losses.values()]
  inventory.spoilage = {coldUsed:storageUsed(inventory,'cold'),coldCapacity}
}

export function loseParkBelongings(owner: InventoryOwner, random: ()=>number) {
  const inventory = prepareInventory(owner)
  const losses:string[] = []
  const survives = ({item}: {item:Product}) => {
    if (random() >= 0.8) return true
    losses.push(item.name)
    return false
  }
  inventory.appliances = inventory.appliances.filter(survives)
  inventory.stock = inventory.stock.filter(survives)
  return losses
}

