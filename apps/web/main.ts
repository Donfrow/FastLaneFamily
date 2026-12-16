import './style.css'
import './venue-finishes.css'
import './employment-office.css'
import './retail-store.css'
import './vga-chrome.css'

if (location.pathname === '/display' || location.pathname === '/display/') {
  void import('./display.ts')
} else if (location.pathname === '/network' || location.pathname === '/network/') {
  void import('./lan.ts')
} else {
  void import('./local.ts')
}
