import {escape} from './ui-assets.ts'
import {action} from './ui-controls.ts'

export type PendingRejoin = {id:string;seat:number;name:string}

export function rejoinControls(requests:PendingRejoin[],busy = false) {
  if (!requests.length) return ''
  const rows = requests.map(({id,seat,name}) =>
    `<li><div>Restore ${escape(name)} · Seat ${seat}</div>${action('approve:'+escape(id),`Approve Seat ${seat}`,busy ? 'disabled' : '')}</li>`)
  return `<section aria-label="Rejoin requests"><h3>Rejoin requests</h3><ul>${rows.join('')}</ul></section>`
}
