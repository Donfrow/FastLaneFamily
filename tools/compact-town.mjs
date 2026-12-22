// Run from the project root with node tools/compact-town.mjs.
// Coordinates are road centres in percent. The optional third number is the
// storefront width. A separate frontage [x,baseY,...walk bends] places
// shops on the opposite sidewalk without changing route nodes or costs.
import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {roads} from '../packages/game-core/index.ts'
import original from '../apps/web/map-data.json' with {type:'json'}

const plans = {
  west: {
    nodes:{
      'west-nw':[8,32],slum:[28,32,31],dollar:[64,32,31],'west-ne':[83,32],'ring-west':[100,32],
      'west-sw':[8,61],pawn:[27,61,28],liquor:[62,61,27],'west-se':[83,61],
      'west-park':[49,89,26],
    },
    bends:[['west-se','west-park',[83,89]]],
    parkEdge:'west-park:west-se',
  },
  main: {
    nodes:{
      'west-ne':[0,31],'ring-west':[7,31],corner:[22,31,20],'main-campus':[36,31],
      'campus-link':[36,0],poutine:[49,31,20],tavern:[71,31,19],'main-ne':[83,31],
      'ring-east':[83,34],'retail-nw':[100,34],
      'main-sw':[7,59],threads:[20,59,21],cinema:[33,89,21],bank:[57,89,21],
      news:[70,59,21],'main-se':[83,59],'south-sw':[7,100],'south-se':[83,100],
    },
    bends:[['threads','cinema',[20,89]],['bank','news',[70,89]]],
  },
  night: {
    nodes:{
      'main-sw':[8,0],'main-se':[84,0],'south-sw':[8,59],'south-market':[21,59,21],
      employment:[34,89,21],casino:[58,89,21],bare:[71,59,21],
      'south-se':[84,59],'industry-corner':[100,59],
    },
    bends:[['south-market','employment',[21,89]],['casino','bare',[71,89]]],
  },
  campus: {
    nodes:{
      'campus-nw':[5,32],gated:[17,32,18],uni:[37,32,18],techno:[58,32,19],
      hospital:[78,32,17],'campus-ne':[90,32],
      'campus-park-junction':[90,63],'river-park':[71,91,21],
      'campus-sw':[5,64],library:[25,64,30],'campus-link':[47,64],
      pizza:[68,64,29],'campus-se':[90,64],'main-campus':[47,100],
    },
    bends:[['campus-park-junction','river-park',[92,63],[92,91]]],
    parkEdge:'campus-park-junction:river-park',
  },
  retail: {
    nodes:{
      'ring-east':[0,34],'retail-nw':[17,34],wally:[31,34,23],best:[56,34,22],
      dave:[81,34,23],'retail-ne':[95,34],
      'retail-sw':[17,64],tom:[33,64,26],'retail-freight':[47,64],
      'industry-upper-west':[47,100],bulk:[69,64,35],bud:[90,64,29],'retail-se':[95,64],
    },
    frontage:{bud:[69,87,[90,89]]},
  },
  industry: {
    nodes:{
      'retail-freight':[17,0],'industry-upper-west':[17,32],'hernias-lumber':[45,32,33],
      'industry-upper-east':[68,32],'industry-middle-west':[17,61],
      'cracker-factory':[45,61,28],'industry-middle-east':[68,61],
      'south-se':[0,91],'industry-corner':[17,91],leaky:[31,91,21],
      'box-factory':[55,91,20],'industry-lower-east':[68,91],warehouse:[83,91,24],
    },
    frontage:{warehouse:[83,59]},
  },
}

const atlas={}
const render=process.argv.includes('--geometry-only') ? null : (await import('./draw-districts.mjs')).drawDistrict
for(const [id,{nodes,bends=[],frontage={},parkEdge}] of Object.entries(plans)) {
  const old=original[id]
  const points=Object.fromEntries(Object.entries(nodes).map(([key,[x,y]])=>[key,[x,y]]))
  assert.deepEqual(Object.keys(points).sort(),Object.keys(old.points).sort(),id)
  const paths=Object.fromEntries(bends.map(([a,b,...via])=>a<b ? [a+':'+b,via] : [b+':'+a,via.reverse()]))
  const lots={}
  const walks=[]
  const pieces=Object.keys(old.lots).map(key=>{
    const [stop,y,width]=nodes[key]
    const [x,base,...via]=frontage[key] ?? [stop,y-2.1]
    const sprite=old.pieces.find(p=>p.sprite.endsWith('/'+id+'-'+key+'.png') || p.sprite.endsWith('/'+key+'.png')).sprite
    const png=readFileSync('assets/graphics/map/'+sprite)
    const height=+(width*png.readUInt32BE(20)/png.readUInt32BE(16)).toFixed(4)
    if(frontage[key]) walks.push({
      kind:key==='warehouse'?'depot':'shop',
      points:[points[key],...via,[x,base+2]],
    })
    assert(width>0 && base>height && x-width/2>0 && x+width/2<100,key)
    lots[key]=[x,base-height/2,width,height]
    return {sprite,box:[x-width/2,base-height,width,height]}
  })
  const segments=[]
  for(const {a,b,id:edge} of roads) {
    if(!points[a] || !points[b]) continue
    const via=paths[edge] ?? []
    const chain=[points[a],...(a<b?via:via.toReversed()),points[b]]
    if(edge===parkEdge) {
      walks.push({kind:'park',points:chain})
      continue
    }
    assert(via.length<=1,edge+" has an unnecessary detour")
    for(let i=1;i<chain.length;i++){
      const from=chain[i-1],to=chain[i]
      assert((from[0]===to[0]) !== (from[1]===to[1]),edge)
      for(const [key,[x,y,w,h]] of Object.entries(lots)){
        const dx=Math.max(0,Math.min(from[0],to[0])-x,x-Math.max(from[0],to[0]))
        const dy=Math.max(0,Math.min(from[1],to[1])-y,y-Math.max(from[1],to[1]))
        assert(dx>=w/2+2.09 || dy>=h/2+2.09,edge+' crosses '+key)
      }
      segments.push([from,to])
    }
  }
  const frame={size:[720,720],background:'v23/'+id+'.png',points,paths,lots,pieces}
  atlas[id]=frame
  if(render) await render(id,frame,segments,walks)
}
writeFileSync('apps/web/districts-v23.json',JSON.stringify(atlas,null,2)+'\n')
