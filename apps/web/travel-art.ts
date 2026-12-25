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
  // Keep both curls in front of the new shoulders, cutting around the turtleneck.
  yullia:[49.5,65.2,`
    72.9% 70.5%,74.5% 73.6%,71% 71.6%,70% 70.2%,69.6% 72.9%,70.4% 78.4%,70.1% 83%,
    69% 87.6%,69% 82.9%,67.6% 79.7%,68.1% 85.8%,67.6% 90.9%,66.3% 95.3%,66.9% 90.8%,
    66.3% 87.9%,64.6% 84.6%,65% 89.7%,64.1% 93.7%,62.6% 95.9%,63.6% 90.3%,62.6% 87.8%,
    58.9% 83.7%,59.6% 87.6%,56.9% 84.3%,55.5% 87.2%,56.1% 83%,58.2% 76.3%,57.7% 73.9%,
    59.8% 68.2%,61.3% 63.3%,62.4% 56.2%,62.2% 50.8%,61.3% 53.9%,59.7% 56.7%,57.2% 59.8%,
    54.3% 62.5%,51.7% 64.7%,49.5% 65.2%,47% 64.8%,44.7% 63.3%,42.4% 60.5%,40% 57.1%,
    38.4% 53.4%,37.7% 49.3%,38.2% 57.5%,39.6% 65.8%,40.1% 73.1%,41.4% 80.5%,41.2% 86.6%,
    39.8% 91.1%,40.4% 84.7%,39.4% 81%,39.1% 86.8%,38.3% 89.8%,36.2% 92.3%,32.2% 96.4%,
    34.4% 92.2%,36.3% 88.4%,36.5% 86.1%,33.9% 89.4%,31.4% 91.6%,33.2% 88.3%,29% 90.8%,
    27.4% 94.6%,27.6% 90.4%,28.8% 88.3%,26.4% 89.2%,25.1% 92.9%,25.1% 89.6%,26.5% 87.2%,
    29.6% 84%,29.6% 78.9%,27.9% 76.1%,28.7% 79.8%,26.4% 76.8%,25.3% 73.5%`],
  konstantine:[49.4,70.3,'62.6% 50%,62.1% 54%,61.1% 58.6%,60% 61%,57.8% 64.1%,55.2% 67.5%,53.6% 69%,51.4% 70.2%,49% 70.3%,46.6% 69.7%,44.4% 68.1%,41.9% 65.1%,39.8% 61.7%,38.5% 59.3%,37.5% 54.4%,37% 50%'],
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
