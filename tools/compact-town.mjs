import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {gridRoads} from '../packages/game-core/grid.ts'
import original from '../apps/web/map-data.json' with {type:'json'}

// [street x, street y, optional storefront width] in percent.
// Adjacent districts share one edge, clipped at the frame boundary.
const plans = {
  west: {
    'west-nw':[8,32],slum:[28,32,31],dollar:[64,32,31],'west-ne':[83,32],'ring-west':[100,32],
    'west-sw':[8,61],pawn:[27,61,28],liquor:[62,61,27],'west-se':[83,61],
    'west-bw':[8,90],'west-park':[46,90,30],'west-be':[83,90],
  },
  main: {
    'west-ne':[0,31],'ring-west':[7,31],corner:[22,31,20],'main-campus':[36,31],
    'campus-bottom':[36,0],poutine:[49,31,20],tavern:[71,31,19],'main-ne':[83,31],
    'ring-east':[83,34],'retail-nw':[100,34],
    'main-mw':[7,60],threads:[27,60,27],news:[63,60,21],'main-me':[83,60],
    'main-sw':[7,89],cinema:[27,89,26],bank:[63,89,28],'main-se':[83,89],
    'south-mw':[7,100],'south-me':[83,100],
  },
  night: {
    'main-sw':[8,0],'main-se':[84,0],'south-mw':[8,49],'south-market':[28,49,32],
    bare:[64,49,31],'south-me':[84,49],
    'south-sw':[8,84],employment:[28,84,31],casino:[64,84,32],
    'south-se':[84,84],'industry-corner':[100,84],
  },
  campus: {
    'campus-nw':[5,32],gated:[17,32,18],uni:[37,32,18],techno:[58,32,19],
    hospital:[78,32,17],'campus-ne':[90,32],
    'campus-sw':[5,62],library:[25,62,30],'campus-link':[47,62],
    pizza:[68,62,29],'campus-se':[90,62],
    'campus-bw':[5,89],'campus-bottom':[47,89],'river-park':[69,89,21],'campus-be':[90,89],
    'main-campus':[47,100],
  },
  retail: {
    'ring-east':[0,34],'retail-nw':[17,34],wally:[31,34,23],best:[56,34,22],
    dave:[81,34,23],'retail-ne':[95,34],
    'retail-sw':[17,62],tom:[33,62,26],'retail-freight':[47,62],
    bulk:[70,62,35],'retail-se':[95,62],
    'retail-bw':[17,89],'retail-bottom':[47,89],bud:[70,89,26],'retail-be':[95,89],
    'industry-upper-west':[47,100],
  },
  industry: {
    'retail-bottom':[17,0],'industry-upper-west':[17,32],'hernias-lumber':[45,32,33],
    'industry-upper-east':[74,32],'industry-middle-west':[17,61],
    'cracker-factory':[45,61,28],'industry-middle-east':[74,61],
    'south-se':[0,91],'industry-corner':[17,91],leaky:[31,91,21],
    'box-factory':[55,91,20],'industry-lower-east':[74,91],warehouse:[87,91,21],
  },
}

const atlas={}
const render=process.argv.includes('--geometry-only') ? null : (await import('./draw-districts.mjs')).drawDistrict
if(render) await import('./grid-city.mjs')
const drawn=new Set()
for(const [id,nodes] of Object.entries(plans)) {
  const old=original[id]
  const points=Object.fromEntries(Object.entries(nodes).map(([key,[x,y]])=>[key,[x,y]]))
  const lots={}
  const pieces=Object.keys(old.lots).map(key=>{
    const [x,y,width]=nodes[key]
    const base=y-2.1
    const sprite=old.pieces.find(p=>p.sprite.endsWith('/'+id+'-'+key+'.png') || p.sprite.endsWith('/'+key+'.png')).sprite
    const png=readFileSync('assets/graphics/map/'+sprite)
    const height=+(width*png.readUInt32BE(20)/png.readUInt32BE(16)).toFixed(4)
    assert(width>0 && base>height && x-width/2>0 && x+width/2<100,key)
    lots[key]=[x,base-height/2,width,height]
    return {sprite,box:[x-width/2,base-height,width,height]}
  })
  const segments=[]
  for(const {a,b,id:edge} of gridRoads) {
    const from=points[a],to=points[b]
    if(!from || !to) continue
    assert((from[0]===to[0]) !== (from[1]===to[1]),edge)
    for(const [key,[x,y,w,h]] of Object.entries(lots)){
      const dx=Math.max(0,Math.min(from[0],to[0])-x,x-Math.max(from[0],to[0]))
      const dy=Math.max(0,Math.min(from[1],to[1])-y,y-Math.max(from[1],to[1]))
      assert(dx>=w/2+2.09 || dy>=h/2+2.09,edge+' crosses '+key)
    }
    segments.push([from,to])
    drawn.add(edge)
  }
  const frame={size:[720,720],background:'grid/'+id+'.png',points,lots,pieces}
  atlas[id]=frame
  if(render) await render(id,frame,segments)
}
assert.equal(drawn.size,gridRoads.length)
writeFileSync('apps/web/districts-grid.json',JSON.stringify(atlas,null,2)+'\n')
