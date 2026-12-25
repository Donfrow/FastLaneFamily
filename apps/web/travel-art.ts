import {portraits} from '../../packages/game-core/index.ts'
import {asset} from './ui-assets.ts'
import './worker-portraits.css'
import './travel-art.css'

// The worker silhouettes supply the outside hairline. A second mask cuts
// away the original shirt at the jaw while keeping longer locks at the sides.
// Values are percentages of the original 3:2 illustrations.
const crops:Record<string,[center:number,chin:number,jaw?:string]> = {
  brent:[50,67],
  brad:[49,71,'62% 55%,59% 63%,54% 70%,49% 71%,43% 69%,38% 62%,36% 55%'],
  cali:[49,63,'69% 65%,61% 65%,60% 54%,58% 57%,55% 60.5%,52% 62.5%,50% 63%,47% 63%,44% 61.5%,41% 58%,39.5% 55%,39% 64%,29% 64%'],
  'blue-hoodie':[50,70,'63% 56%,61% 61%,55% 68%,51% 70%,47% 70%,40% 64%,36% 57%'],
  lei:[49,64,'70% 71%,68% 72%,65% 72.5%,63% 72%,63.5% 73%,60% 74%,58% 74%,57% 73%,58% 55%,55% 59%,52% 62.5%,49% 64%,46% 63%,42% 60%,41% 58%,43% 73%,41% 74.5%,38% 74%,35% 73%,35.5% 72%,32% 73%,29% 72.5%,26% 71%'],
  grandma:[46,67,'72% 61%,63% 66%,57% 68%,55% 67%,51% 67%,43% 67%,37% 61%,39% 68%,35% 73%,31% 72%,26% 69%'],
  mason:[49,66,'62% 53%,60% 57.5%,57% 61.5%,54% 64%,51% 66%,48% 66%,45% 65%,41% 62%,38% 57%,37% 53%'],
  beanie:[50,68],
  cap:[49,68],
  curls:[50,62,'75% 69%,59% 73%,58% 54%,55% 60%,51% 62%,47% 62%,42% 58%,40% 53%,41% 72%,27% 70%'],
  braids:[49,62,'73% 69%,72% 75%,70% 78%,69% 74%,67% 78%,65% 79%,65% 75%,62% 78%,60% 78%,61% 74%,58% 76%,55% 75%,58% 59%,58% 55%,54% 60%,51% 62%,48% 62%,45% 60%,41% 56%,41% 64%,39% 67%,36% 64%'],
  crop:[50,66],
  bob:[50,65,'72% 64%,58% 64%,58% 59%,53% 65%,47% 65%,42% 60%,42% 64%,28% 64%'],
}

export function travelHead(id:string,chinY:number,headHeight:number) {
  const portrait = portraits.find(p=>p.id===id) ?? portraits[0]
  const [center,chin,jaw] = crops[portrait.id] ?? [50,67]
  // Lay the full resolution portrait out once, directly in the final frame.
  // The reference coordinates are 128 by 96, regardless of physical screen size.
  const height = headHeight*100/(chin-2)
  const width = height*1.5
  const cut = jaw ?? `63% 54%,60% ${chin-7}%,54% ${chin-1}%,51% ${chin}%,47% ${chin}%,44% ${chin-1}%,39% ${chin-7}%,36% 54%`
  const box = `width:${100*width/128}%;height:${100*height/96}%;left:${50-center*width/128}%;top:${(100*chinY-chin*height)/96}%`
  return `<span aria-hidden="true" class="travel-head" style="${box}"><span style="clip-path:polygon(0 0,100% 0,100% 50%,${cut},0 50%)"><img class="portrait-worker" data-portrait-id="${portrait.id}" alt="" src="${asset('graphics/portraits/'+portrait.sprite)}"></span></span>`
}
