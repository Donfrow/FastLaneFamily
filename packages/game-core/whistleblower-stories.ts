import town from './town-data.json' with {type:'json'}

type Story = {
  venues: readonly string[]
  headline: (name:string, business:string) => string
}

const counters = ['poutine','tavern','pizza','tom','cinema','casino']
const shops = ['dollar','pawn','liquor','corner','threads','south-market','wally','best','dave','bulk','bud']
const industrial = ['leaky','box-factory','cracker-factory','hernias-lumber','warehouse']
const offices = ['bank','news','employment','uni','techno','hospital','library']
const grounds = ['slum','gated','west-park','river-park']

// Use the location's display name. Several internal IDs predate the current storefront.
export const workplaceStories: readonly Story[] = [
  {venues:counters, headline:(name,site)=>name+' Accused of Selling Ice by the Cube at '+site},
  {venues:counters, headline:(name,site)=>site+' Receipts Link '+name+' to a Napkin Rental Scheme'},
  {venues:['poutine'], headline:(name,site)=>name+' Suspected of Selling '+site+' Gravy as Motor Oil'},
  {venues:['pizza','tom'], headline:(name,site)=>name+' Accused of Brewing One Bean per Pot at '+site},
  {venues:shops, headline:(name,site)=>name+' Accused of Selling Both Halves of a Two-for-One at '+site},
  {venues:shops, headline:(name,site)=>site+' Audit Finds Every Refund Went to '+name},
  {venues:['corner','south-market','wally','bulk'], headline:(name,site)=>name+' Linked to Thumb on Produce Scale at '+site},
  {venues:['best','dave','pawn'], headline:(name,site)=>name+' Accused of Selling Warranties on Warranties at '+site},
  {venues:industrial, headline:(name,site)=>name+' Suspected of Shipping Empty Pallets Back and Forth at '+site},
  {venues:industrial, headline:(name,site)=>name+' Accused of Running a Forklift Derby at '+site},
  {venues:['box-factory'], headline:(name,site)=>site+' Audit Links '+name+' to Missing Corners'},
  {venues:['cracker-factory'], headline:(name,site)=>site+' Tip Links '+name+' to Black Market in Crumbs'},
  {venues:offices, headline:(name,site)=>name+' Accused of Billing '+site+' for Meetings Held in Dreams'},
  {venues:offices, headline:(name,site)=>site+' Records Show '+name+' Approved Own Raise in Pencil'},
  {venues:['hospital','employment','bank'], headline:(name,site)=>name+' Suspected of Auctioning the Next Number in Line at '+site},
  {venues:grounds, headline:(name,site)=>name+' Accused of Charging for Shade at '+site},
  {venues:grounds, headline:(name,site)=>site+' Tip Links '+name+' to Fresh Paint on Dead Grass'},
  {venues:['slum','gated'], headline:(name,site)=>name+' Suspected of Listing a Broom Closet as a Studio at '+site},
  {venues:['bare','cinema','casino','tavern'], headline:(name,site)=>name+' Accused of Selling VIP Access to the Exit at '+site},
  {venues:['bare','cinema','casino','tavern'], headline:(name,site)=>site+' Guest List Allegedly Names '+name+' 400 Times'},
]

export function workplaceHeadlines(venue:string) {
  const site = town.locations.find(location=>location.id === venue)
  if (!site) return []
  return workplaceStories.filter(story=>story.venues.includes(venue))
    .map(story=>(name:string)=>story.headline(name,site.name))
}
