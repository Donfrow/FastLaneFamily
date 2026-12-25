import {locations,jobs} from '../../packages/game-core/index.ts'
import {escape} from './ui-assets.ts'
import {action} from './ui-controls.ts'
import type {Player} from './venue-view.ts'
import './phone-destinations.css'

const groups:Record<string,string[]> = {
  Food:['corner','poutine','south-market','liquor','pizza','tom','tavern','wally','bulk','dollar','casino'],
  Electronics:['best','wally','dave','bulk','pawn'],
  Travel:['wally','bulk','dave'],
  Shopping:['corner','dollar','pawn','wally','threads','best','dave','bulk','bud','liquor','south-market'],
  Entertainment:['casino','cinema','bare','tavern','west-park','river-park'],
  Housing:['slum','gated','west-park'],
  Services:['hospital','employment','bank','news','library','uni'],
  Work:[...new Set(Object.values(jobs).map(job=>job.venue))],
}
const ordered = [...locations].sort((a,b)=>a.name.localeCompare(b.name))

export function destinations(player:Player,category:string,back:string) {
  const options = ['All',...Object.keys(groups)].map(name=>
    `<option${category === name ? ' selected' : ''}>${name}</option>`).join('')
  const buttons = ordered.filter(place=>category === 'All' || groups[category]?.includes(place.id))
    .map(({name,id})=>{
      const labels = [id === player.location && 'Here',id === player.home && 'Home',id === jobs[player.job]?.venue && 'Work']
      return action('phone-destination',escape([name,...labels.filter(Boolean)].join(' · ')),`data-go="${escape(id)}"`)
    })
  return `<label>Category <select name="destination-category">${options}</select></label>
    <div class="phone-destinations">${buttons.join('')}</div>${action(back,'Back to Phone')}`
}
