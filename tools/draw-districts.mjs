/** Bake a district out of the town's original pixel tiles and its new road graph.
 * No runtime canvas or image library. Node 24, run from the project root.
 */
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {inflateSync,deflateSync,crc32} from 'node:zlib'

const root='assets/graphics/map/'
const u32=n=>{const b=Buffer.alloc(4);b.writeUInt32BE(n);return b}
function chunk(kind,bytes) {
  const body=Buffer.concat([Buffer.from(kind),bytes])
  return Buffer.concat([u32(bytes.length),body,u32(crc32(body))])
}

// All source tile sheets in this repository use 1080x710 non-interlaced RGBA.
export function sheet(name,folder='district-backgrounds/') {
  const b=readFileSync(root+folder+name+'.png')
  if (b.readUInt32BE(16)!==1080 || b.readUInt32BE(20)!==710 ||
      b[24]!==8 || b[25]!==6 || b[28]!==0) throw Error('Unexpected sheet '+name)
  const blocks=[]
  for(let i=8;i<b.length;) {
    const len=b.readUInt32BE(i)
    if(b.toString('ascii',i+4,i+8)==='IDAT') blocks.push(b.subarray(i+8,i+8+len))
    i+=12+len
  }
  const raw=inflateSync(Buffer.concat(blocks))
  const stride=4321
  for(let y=0;y<710;y++) {
    const start=y*stride,filter=raw[start]
    for(let i=start+1;i<start+stride;i++) {
      const a=i>start+4 ? raw[i-4]:0
      const c=y && i>start+4 ? raw[i-stride-4]:0
      const d=y ? raw[i-stride]:0
      const pa=Math.abs(d-c),pb=Math.abs(a-c),pc=Math.abs(a+d-2*c)
      const paeth=pa<=pb && pa<=pc ? a : pb<=pc ? d : c
      raw[i]+=filter===0 ? 0 : filter===1 ? a : filter===2 ? d : filter===3 ? (a+d)>>1 : paeth
    }
  }
  return (x,y)=>raw.readUIntBE(y*stride+1+x*4,3)
}
const main=sheet('main'), park=sheet('campus'), south=sheet('night')
const mirror=(n,size)=>Math.min(n%(2*size),2*size-1-n%(2*size))

// A shared indexed palette keeps all six districts visually consistent.
const asphalt=[0x353648,0x3f4054,0x414258,0x434459,0x45465a,0x4a4959,0x434259,0xb5a399]
const curb=[0x765051,0xffdfa6,0xeab88c,0xf7ce9f,0xb08065,0xd79f7d,0xffebbd]
const paving=[0x72666a,0x8c8180,0x938988,0x9b9290,0xb8aaa0,0xf5bf42,0xffdf77]
const palette=[...asphalt,...curb,...paving]
const rgb=c=>[c>>16,c>>8&255,c&255]
const samples=[]
for(const source of [main,park,south]) {
  for(let y=0;y<710;y+=5) for(let x=0;x<1080;x+=5) samples.push(rgb(source(x,y)))
}
function split(points,count) {
  if(count===1) {
    const avg=[0,1,2].map(i=>Math.round(points.reduce((a,p)=>a+p[i],0)/points.length))
    palette.push((avg[0]<<16)|(avg[1]<<8)|avg[2])
    return
  }
  const ranges=[0,1,2].map(i=>{
    let min=255,max=0
    for(const p of points){min=Math.min(p[i],min);max=Math.max(p[i],max)}
    return max-min
  })
  const axis=ranges.indexOf(Math.max(...ranges))
  points.sort((a,b)=>a[axis]-b[axis])
  const mid=points.length>>1
  split(points.slice(0,mid),count>>1)
  split(points.slice(mid),count-(count>>1))
}
split(samples,256-palette.length)
const colors=palette.map(rgb)
const cached=new Map(palette.map((c,i)=>[c,i]))
function index(c) {
  if(cached.has(c)) return cached.get(c)
  const [r,g,b]=rgb(c)
  let score=Infinity,best
  for(let i=0;i<256;i++) {
    const p=colors[i],s=(r-p[0])**2+2*(g-p[1])**2+(b-p[2])**2
    if(s<score){score=s;best=i}
  }
  cached.set(c,best)
  return best
}
export function save(id,size,pixels,height=size) {
  const lines=Buffer.alloc((size+1)*height)
  for(let i=0;i<pixels.length;i++) lines[i+1+Math.floor(i/size)]=index(pixels[i])
  mkdirSync(root+'grid',{recursive:true})
  writeFileSync(root+'grid/'+id+'.png',Buffer.concat([
    Buffer.from('89504e470d0a1a0a','hex'),
    chunk('IHDR',Buffer.concat([u32(size),u32(height),Buffer.from([8,3,0,0,0])])),
    chunk('PLTE',Buffer.from(colors.flat())),
    chunk('IDAT',deflateSync(lines,{level:9})),chunk('IEND',Buffer.alloc(0))
  ]))
}

const groves=[
  [main,64,21,84,98],[main,35,363,92,95],[main,57,466,62,66],
  [main,47,281,82,69],[main,148,0,62,68],
  [park,39,252,69,73],[park,201,500,106,84],[park,58,60,72,90],
  [park,886,372,127,122],[south,10,182,107,105],[south,650,65,72,69],
]
const shrubs=[
  [main,14,668,33,29],[park,64,536,29,28],[park,51,496,47,34],
  [park,57,451,48,34],[park,930,493,53,32],[south,12,296,36,31],
  [south,689,130,36,28],[main,210,10,33,25],[park,740,328,27,30],
]

// All streets use the same dash phase through storefront stops. Only leave
// gaps where streets actually meet, including the corners at the outer roads.
export function markStreets(data,width,streets,clearance) {
  const ends=new Map()
  for(const [a,b,c,d] of streets) {
    for(const key of [b*width+a,d*width+c])
      ends.set(key,(ends.get(key)??0) | (a===c ? 1 : 2))
  }
  for(const [a,b,c,d] of streets) {
    const vertical=a===c
    const low=vertical?b:a, high=vertical?d:c
    const start=low+(ends.get(b*width+a)===3 ? clearance : 0)
    const end=high-(ends.get(d*width+c)===3 ? clearance : 0)
    for(let i=start;i<=end;i++) {
      if(i%22>=12) continue
      const index=vertical ? i*width+a : b*width+i
      for(let j=-2;j<2;j++) data[index+j*(vertical?1:width)]=curb[1]
    }
  }
}

export function drawDistrict(id,frame,segments,walks=[]) {
  const [size,height]=frame.size
  if(size!==height) throw Error('District must be square')
  const px=n=>Math.round(n*size/100)
  const data=new Uint32Array(size*size)
  let seed=crc32(Buffer.from(id))
  function rnd(max){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*max)}
  const left=id==='retail'||id==='industry'
  const water=id!=='west'
  const depth=px(id==='campus'?5:12)
  const dy=rnd(340),dx=rnd(500)
  for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
    const shore=left?x:size-1-x
    const turf=main(255+mirror(x+dx,544),227+mirror(y+dy,390))
    data[y*size+x]=water && shore<depth+14
      ? main(944+depth-shore,345+mirror(y+dy,350)) : turf
  }
  const reserved=Object.values(frame.lots).map(([x,y,w,h])=>
    [px(x-w/2)-6,px(y-h/2)-6,px(x+w/2)+6,px(y+h/2)+12])
  function bounds([[a,b],[c,d]]) {
    if(Math.abs(a-c)>.001 && Math.abs(b-d)>.001) throw Error('Diagonal '+[a,b,c,d])
    return [px(Math.min(a,c)),px(Math.min(b,d)),px(Math.max(a,c)),px(Math.max(b,d))]
  }
  const streets=segments.map(bounds)
  for(const [x,y,u,v] of streets) reserved.push([x-18,y-18,u+18,v+18])
  const paths=walks.flatMap(({points,kind})=>points.slice(1).map((end,i)=>{
    const [a,b,c,d]=bounds([points[i],end])
    const depot=kind==='depot'
    const radius=px(depot?4.5:1.2)
    const pad=radius+3
    reserved.push([a-pad,b-pad,c+pad,d+pad])
    return {a,b,c,d,radius,depot}
  }))
  // Prioritize canopies in large clearings. Leave room for store fronts, labels and roads.
  for(const [tiles,max,tries] of [[groves,22,300],[shrubs,62,450]]) {
    let placed=0
    for(let n=0;n<tries && placed<max;n++){
      const [source,u,v,w,h]=tiles[rnd(tiles.length)]
      const x=rnd(size-w),y=rnd(size-h)
      if(water && (left ? x : size-x-w)<depth+18) continue
      if(reserved.some(([a,b,c,d])=>x<c && y<d && x+w>a && y+h>b)) continue
      reserved.push([x,y,x+w,y+h])
      placed++
      for(let j=0;j<h;j++) for(let i=0;i<w;i++) {
        if(Math.min(i,j,w-i-1,h-j-1)>=rnd(5)) data[(y+j)*size+x+i]=source(u+i,v+j)
      }
    }
  }
  // Paint edging first, then a continuous running bond through path bends.
  for(const edge of [true,false]) for(const {a,b,c,d,radius,depot} of paths) {
    const r=edge?radius:radius-2
    for(let y=Math.max(0,b-r);y<=Math.min(size-1,d+r);y++)
      for(let x=Math.max(0,a-r);x<=Math.min(size-1,c+r);x++){
        let color
        if(edge) {
          color=x===a-r || y===b-r ? curb[6] : curb[0]
        } else if(depot) {
          const side=Math.abs(a===c?x-a:y-b)
          const along=a===c?y:x
          const marking=side>=r-5 && side<=r-2 && (along+side)%16<9
          color=marking ? paving[side===r-5?6:5] :
            x%24===0 || y%24===0 ? paving[0] :
            x%24===1 || y%24===1 ? paving[4] : paving[1+rnd(3)]
        } else {
          const row=Math.floor(y/5)
          const offset=(x+row%2*5)%10
          color=y%5===4 || offset===9 ? curb[4] :
            y%5===0 || offset===0 ? curb[6] : curb[1+(row+Math.floor((x+row%2*5)/10))%3]
        }
        data[y*size+x]=color
      }
  }
  // Paint the union of the roads in layers so intersections have open asphalt.
  for(const radius of [15,10]) for(const [a,b,c,d] of streets) {
    for(let y=Math.max(0,b-radius);y<=Math.min(size-1,d+radius);y++)
      for(let x=Math.max(0,a-radius);x<=Math.min(size-1,c+radius);x++){
        const along=a===c ? y:x
        const edge=Math.max(a-x,x-c,b-y,y-d)
        if(radius===15) data[y*size+x]=curb[edge===15?4:edge===11?0:along%10===0?5:edge===14?6:1+rnd(3)]
        else data[y*size+x]=asphalt[(a===c?Math.abs(x-a):Math.abs(y-b))===10?0:1+rnd(6)]
      }
  }
  if(water && id!=='campus') {
    const bridge=segments.flat().find(([x])=>x===(left?0:100))?.[1]
    if(bridge===undefined) throw Error('Missing waterfront exit for '+id)
    for(let j=-15;j<=19;j++) for(let i=0;i<=depth+9;i++) {
      const x=left?i:size-i-1
      data[(px(bridge)+j)*size+x]=main(943+depth+9-i,218+j)
    }
  }
  markStreets(data,size,streets,12)
  save(id,size,data)
}
