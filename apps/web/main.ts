import './style.css'
import './venue-finishes.css'
import './employment-office.css'
import './retail-store.css'
import './vga-chrome.css'
import './mobile-venues.css'
import {installTouchSelects} from './touch-select.ts'
import {defaultRelease,setRelease} from './release.ts'

setRelease(defaultRelease)

if (location.pathname === '/display' || location.pathname === '/display/') {
  void import('./display.ts')
} else {
  installTouchSelects(document.querySelector<HTMLElement>('#board')!)
  if (location.pathname === '/network' || location.pathname === '/network/') void import('./network-play.ts')
  else void import('./local.ts')
}
