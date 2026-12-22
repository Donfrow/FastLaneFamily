import {districts} from '../../packages/game-core/index.ts'
import {escape} from './ui-assets.ts'
import './district-links.css'

type Edge = 'north' | 'east' | 'south' | 'west'
type Exit = [district:string, road:string, edge:Edge, approach?:'east' | 'west']
const exits:Readonly<Record<string,readonly Exit[]>> = {
  west:[['main','ring-west','east']],
  main:[['west','west-ne','west'],['campus','campus-link','north'],['retail','retail-nw','east'],
    ['night','south-sw','south','west'],['night','south-se','south','east']],
  night:[['main','main-sw','north','west'],['main','main-se','north','east'],['industry','industry-corner','east']],
  campus:[['main','main-campus','south']],
  retail:[['main','ring-east','west'],['industry','industry-upper-west','south']],
  industry:[['retail','retail-freight','north'],['night','south-se','west']],
}
const gridExits:Record<string,string> = {
  'campus-link':'campus-bottom', 'retail-freight':'retail-bottom',
  'south-sw':'south-mw', 'south-se':'south-me',
}
const names = new Map(districts.map(({id,name}) => [id,name]))
const compactNames:Readonly<Record<string,string>> = {
  west:'West',main:'Main',night:'South',campus:'Campus',retail:'Retail',industry:'Industrial',
}
// The title positions sit in open areas of the frozen VGA City Map.
const cityTitles:Readonly<Record<string,readonly [number,number]>> = {
  west:[14,32.5],main:[50,53],night:[47,76],campus:[49,8],retail:[86.5,53.5],industry:[94,69],
}
const arrows:Record<Edge,string> = {north:'↑',east:'→',south:'↓',west:'←'}

export function districtLinks(map:string, points:Readonly<Record<string,readonly number[]>>) {
  if (map === 'city') {
    const links = districts.map(({id,name}) => {
      const [x,y] = points['main-mw'] && id==='retail' ? [86.5,31] : cityTitles[id]
      return `<button type="button" data-camera="${id}" aria-label="Show ${escape(name)}"
        title="${escape(name)}" style="--district-x:${x}%;--district-y:${y}%">
        <span class="district-sign-name">${escape(name)}</span><span class="district-sign-short">${compactNames[id]}</span></button>`
    })
    return `<nav class="city-district-links" aria-label="Town districts">${links.join('')}</nav>`
  }
  const roads = exits[map]
  if (!roads) return ''
  const links = roads.map(([district,road,edge,approach]) => {
    const [x,y] = points[road] ?? points[gridExits[road]]
    const lateral = edge === 'east' || edge === 'west'
    const position = lateral ? y : x
    const name = names.get(district)!
    const label = `Show ${name}${approach ? ` via the ${approach} road` : ''}`
    return `<button type="button" class="district-sign" data-camera="${district}" data-edge="${edge}"${approach ? ` data-approach="${approach}"` : ''} ${lateral && y >= 80 ? 'data-lower-exit' : ''} style="--exit-position:${position}%"
      aria-label="${escape(label)}" title="${escape(label)}"><span aria-hidden="true">${arrows[edge]}</span>
      <span class="district-sign-name">${escape(name)}</span><span class="district-sign-short">${compactNames[district]}</span></button>`
  })
  return `<nav class="district-signs" aria-label="Connected districts">${links.join('')}</nav>`
}
