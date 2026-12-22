/** The city and TV use the original landscape, sprites and bridges. Replace
 * obsolete spurs with grass, then tile streets from the same VGA terrain. */
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import original from '../apps/web/map-data.json' with {type:'json'}
import {gridRoads} from '../packages/game-core/grid.ts'
import {sheet,save,markStreets} from './draw-districts.mjs'

const [width,height]=original.city.size
const terrain=sheet('city-map-terrain','')
const pixels=Uint32Array.from({length:width*height},(_,i)=>terrain(i%width,Math.floor(i/width)))
const percent=(x,y)=>[100*x/width,100*y/height]
const coords=Object.fromEntries(Object.entries(original.city.points).map(([k,[x,y]])=>
  [k,[Math.round(x*width/100),Math.round(y*height/100)]]))

Object.assign(coords,{
  wally:[836,341],best:[926,341],
  'west-bw':[33,625],'west-park':[119,625],'west-be':[206,625],
  'main-mw':[302,401],threads:[397,401],news:[620,401],'main-me':[718,401],
  cinema:[397,481],bank:[620,481],
  'south-mw':[302,566],'south-market':[397,566],bare:[620,566],'south-me':[718,566],
  employment:[397,652],casino:[620,652],
  'campus-nw':[343,144],gated:[398,144],uni:[458,144],techno:[518,144],hospital:[578,144],'campus-ne':[632,144],
  'campus-sw':[343,204],library:[382,204],'campus-link':[421,204],pizza:[534,204],'campus-se':[632,204],
  'campus-bw':[343,253],'campus-bottom':[421,253],'river-park':[534,253],'campus-be':[632,253],
  'retail-sw':[790,397],tom:[827,397],'retail-freight':[864,397],bulk:[963,397],'retail-se':[1057,397],
  'retail-bw':[790,446],'retail-bottom':[864,446],bud:[963,446],'retail-be':[1057,446],
})
// Leave the full height of the Corner Stop and Poutine roofs clear.
for (const [key,point] of Object.entries(coords)) {
  if (key.startsWith('campus-') || ['gated','uni','techno','hospital','library','pizza','river-park'].includes(key)) point[1]-=30
}
const points={}
const pieces=[]
const lots={}
const moved={
  'west-park':1,threads:.89,news:.84,cinema:.81,bank:.97,
  'south-market':1,employment:1,casino:1,bare:1,
  gated:1,uni:1,techno:1,hospital:1,library:.9,pizza:.92,'river-park':1,
  tom:.91,bulk:.87,bud:.8,
}
for(const piece of original.city.pieces) {
  const key=piece.sprite.split('/').at(-1).replace(/^city-/,'').replace(/\.png$/,'')
  const scale=moved[key]??1
  const [x,y]=coords[key]
  const w=piece.box[2]*scale,h=piece.box[3]*scale
  const [cx,base]=percent(x,y-(moved[key]?10:14))
  lots[key]=[cx,base-h/2,w,h]
  pieces.push({sprite:piece.sprite,box:[cx-w/2,base-h,w,h]})
}
function grass(x0,y0,x1,y1) {
  for(let y=y0;y<=y1;y++) for(let x=x0;x<=x1;x++) {
    const dither=(x*137+y*71+x*y*17)%29
    pixels[y*width+x]=terrain(235+(x+Math.floor(y/37)*19+dither%4)%43,364+(y+dither%3)%37)
  }
}
// Clear the former short access roads and the old campus courtyard.
grass(222,443,285,491)
grass(46,495,193,612)
grass(334,49,660,263)
grass(661,151,723,197)
grass(344,508,447,552)
grass(579,505,676,552)
grass(803,409,1045,436)
const segments=[]
const existing=[]
for(const {a,b,id,kind} of gridRoads) {
  const [x,y]=coords[a], [u,v]=coords[b]
  points[a]=percent(x,y)
  points[b]=percent(u,v)
  assert((x===u)!==(y===v),id)
  const bounds=[Math.min(x,u),Math.min(y,v),Math.max(x,u),Math.max(y,v)]
  // Keep original pavement, lights and street furniture on unchanged blocks.
  const retained=kind==='bridge' ||
    (y===v && [321,341,446,471,481,527,587,652].includes(y)) ||
    (x===u && ([302,718,991,790,1057].includes(x) || (x===864 && Math.min(y,v)>=446))) ||
    (x===u && (x===33 || x===206) && y<471)
  if(retained) existing.push(bounds)
  else segments.push(bounds)
}
// Two passes keep the pavement continuous through intersections.
for(const radius of [10,6]) for(const [a,b,c,d] of segments) {
  for(let y=b-radius;y<=d+radius;y++) for(let x=a-radius;x<=c+radius;x++){
    if(existing.some(([l,t,r,f])=>x>=l-6 && x<=r+6 && y>=t-6 && y<=f+6)) continue
    const horizontal=b===d
    const side=horizontal?y-b:x-a
    const along=horizontal?x:y
    const edge=Math.max(a-x,x-c,b-y,y-d)
    const color=radius===10
      ? terrain(518+along%38,481+edge+3)
      : terrain(518+along%36,481+side)
    pixels[y*width+x]=color
  }
}
// Remove the old sampled paint on both retained roads and new tiles before
// marking the continuous grid. Keep the sidewalks and bridge rails intact.
const streets=[...existing,...segments]
for(const [a,b,c,d] of streets) {
  const vertical=a===c
  for(let i=vertical?b:a;i<=(vertical?d:c);i++) {
    const center=vertical ? i*width+a : b*width+i
    for(let j=-3;j<=3;j++) {
      const p=center+j*(vertical?1:width)
      if((pixels[p]>>16)>105) pixels[p]=terrain(520+i%30,477)
    }
  }
}
markStreets(pixels,width,streets,8)
assert.equal(Object.keys(lots).length,34)
for(const key of Object.keys(lots)) assert(points[key],key)
const frame={size:[width,height],background:'grid/city.png',points,lots,pieces}
save('city',width,pixels,height)
writeFileSync('apps/web/city-grid.json',JSON.stringify(frame,null,2)+'\n')
