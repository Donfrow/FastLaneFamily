import {portraits,portraitForSeat} from '../../packages/game-core/index.ts'
import {asset,escape} from './ui-assets.ts'
import './worker-portraits.css'

type Figure = {skin:string;shade:string;hair:string;style:string;shirt:string;hairHighlight?:string}
const figureDesigns:Record<string,Figure> = {
  beanie:{skin:'#edb888', shade:'#b96b59', hair:'#51334c', style:'cap', shirt:'#267e84'},
  braids:{skin:'#945037', shade:'#763e40', hair:'#332337', style:'braids', shirt:'#db668f'},
  curls:{skin:'#ecc58d', shade:'#c07b57', hair:'#e3a655', style:'curls', shirt:'#c68850'},
  cap:{skin:'#874927', shade:'#613a3a', hair:'#403449', style:'visor', shirt:'#6693da'},
  bob:{skin:'#d89d7c', shade:'#a85557', hair:'#361d32', style:'bob', shirt:'#a67cdb'},
  crop:{skin:'#c18666', shade:'#864d4f', hair:'#302723', hairHighlight:'#b6a69b', style:'crop', shirt:'#86ab69'},
  brent:{skin:'#ce9978', shade:'#966452', hair:'#544641', style:'crop', shirt:'#394b58'},
  brad:{skin:'#cda788', shade:'#936c5e', hair:'#77706b', style:'crop', shirt:'#313b56'},
  cali:{skin:'#d29b7f', shade:'#a56660', hair:'#405c62', style:'bob', shirt:'#73354b'},
  'blue-hoodie':{skin:'#e0ae90', shade:'#a76c58', hair:'#5b4536', hairHighlight:'#8e7052', style:'curls', shirt:'#24375f'},
  lei:{skin:'#d6a07e', shade:'#995f4b', hair:'#2d2420', style:'bob', shirt:'#76736c'},
  grandma:{skin:'#edbaa0', shade:'#ac776e', hair:'#bec4cc', style:'bob', shirt:'#4b596b'},
  mason:{skin:'#e7a47b', shade:'#a86850', hair:'#271a21', hairHighlight:'#654036', style:'crop', shirt:'#76462e'},
  yullia:{skin:'#efba94', shade:'#b97361', hair:'#734632', hairHighlight:'#c58b53', style:'waves', shirt:'#503631'},
  konstantine:{skin:'#edba95', shade:'#b67860', hair:'#80644b', hairHighlight:'#d4b181', style:'swept', shirt:'#844d37'},
}

type Costume = [shirt:string, accent:string, accessory?:'tie'|'plaid'|'hat'|'helmet'|'shine'|'crown'|'cape']
const wardrobe:Record<string,Costume> = {
  'business-bandit':['#66779c','#eee3ce','tie'],
  'sparkly-lumberjack':['#ba4555','#ffb58c','plaid'],
  'tearaway-tuxedo':['#424666','#f6ecdf','tie'],
  'dramatic-pirate':['#6d417d','#f7cf7e','hat'],
  'firemans-fancy':['#c94f40','#ffe267','helmet'],
  'disco-dentist':['#c9e5df','#fff3a0','shine'],
  'glowing-gladiator':['#79de63','#f1dc8a','helmet'],
  'rhinestone-cowboy':['#b27a4b','#fce0ac','hat'],
  'royal-flush':['#a8325c','#ffe17a','crown'],
  'velvet-magician':['#653e86','#d7a3e0','hat'],
  'superhero-disguise':['#4985ce','#ff7359','cape'],
  'sequin-safari':['#a9aa60','#f5e5ac','helmet'],
  'glitter-astronaut':['#d2d7f8','#90e7e8','helmet'],
  'wrestling-champion':['#a54189','#fadb6c','cape'],
  'mad-scientist':['#d3e5ce','#68d39a','shine'],
  'mirror-ball-matador':['#c53e59','#fbc777','cape'],
  'medieval-minstrel':['#538f71','#e7bb74','hat'],
  'fancy-chef':['#e9dfd2','#ea7e76','hat'],
  'deep-sea-dazzler':['#b18447','#e8cf89','helmet'],
  'sexy-sasquatch':['#97704e','#cfb078','plaid'],
}
const figures = new Map<string,string>()

function figureUrl(id:string, costumeId?:string) {
  const key = costumeId ? id+':'+costumeId : id
  const cached = figures.get(key)
  if (cached) return cached
  const design = figureDesigns[id]
  if (!design) return ''
  const canvas = document.createElement('canvas')
  canvas.width = 192
  canvas.height = 128
  paintVgaPlayerFigure(canvas,design,costumeId ? wardrobe[costumeId] : [design.shirt,'#e1c7a3'])
  const url = canvas.toDataURL()
  figures.set(key,url)
  return url
}

function paintVgaPlayerFigure(canvas:HTMLCanvasElement, person:Figure, [shirt,accent,accessory]:Costume) {
  const context = canvas.getContext('2d')
  if (!context) return
  context.scale(3,3)
  const {skin,shade,hair,style} = person
  const ink='#30202b', shoe='#584052', gold='#f6d990'
  const x=23, y=3
  const rect=(x:number,y:number,width:number,height:number,color:string)=>{
    context.fillStyle=color
    context.fillRect(x,y,width,height)
  }
  rect(x+6,y+32,12,1,'#251d2d80')
  // Warm edges and stepped highlights echo the board's sunlit pixel art.
  rect(x+3,y+2,13,11,ink)
  rect(x+5,y+1,9,3,ink)
  rect(x+5,y+4,10,8,skin)
  rect(x+13,y+7,4,3,skin)
  rect(x+8,y+12,6,2,shade)
  rect(x+5,y+10,4,2,shade)
  rect(x+11,y+6,3,1,'#e0a37d')
  rect(x+13,y+8,2,1,ink)
  rect(x+12,y+11,3,1,shade)
  rect(x+4,y+2,10,4,hair)
  rect(x+3,y+5,4,4,hair)
  if (style==='braids' || style==='bob') {
    rect(x+2,y+6,4,style==='braids'?12:8,hair)
    rect(x+3,y+10,2,1,'#89636b')
    if (style==='braids') rect(x+3,y+16,3,1,accent)
  }
  if (style==='curls') {
    rect(x+2,y+3,4,5,hair)
    rect(x+6,y,7,2,hair)
    rect(x+7,y+2,4,1,person.hairHighlight??gold)
  }
  if (style==='crop') rect(x+5,y+3,6,1,person.hairHighlight??'#e6d6cf')
  if (style==='waves') {
    const glint = person.hairHighlight??gold
    rect(x+2,y+5,5,10,hair)
    rect(x+1,y+12,4,5,hair)
    rect(x+2,y+17,3,2,hair)
    rect(x+5,y+3,5,1,glint)
    rect(x+4,y+6,1,5,glint)
    rect(x+3,y+11,1,3,glint)
    rect(x+2,y+14,1,2,glint)
  }
  if (style==='swept') {
    rect(x+7,y+1,8,2,hair)
    rect(x+12,y,3,1,hair)
    rect(x+7,y+3,4,1,person.hairHighlight??gold)
    rect(x+11,y+2,4,1,person.hairHighlight??gold)
    rect(x+11,y+5,3,1,skin)
  }
  if (style==='cap' || style==='visor') {
    rect(x+4,y,11,5,ink)
    rect(x+5,y+1,9,3,shirt)
    rect(x+7,y+1,5,1,accent)
    rect(x+11,y+4,style==='visor'?8:5,1,shirt)
  }
  if (accessory==='hat' || accessory==='helmet' || accessory==='crown') {
    rect(x+3,y,13,5,ink)
    rect(x+4,y+1,11,3,accessory==='crown'?'#f5cd54':shirt)
    rect(x+1,y+4,17,2,accent)
    if (accessory==='crown') {
      rect(x+5,y-1,2,3,gold)
      rect(x+10,y-1,2,3,gold)
      rect(x+14,y-1,2,3,gold)
    }
  }
  if (accessory==='cape') {
    rect(x+1,y+16,5,11,ink)
    rect(x-1,y+19,5,7,accent)
  }
  const frontFoot=x+10
  const backFoot=x+6
  rect(backFoot,y+24,5,8,ink)
  rect(backFoot+1,y+24,3,6,'#6e5e60')
  rect(frontFoot,y+24,5,8,ink)
  rect(frontFoot+1,y+25,3,5,shoe)
  rect(frontFoot,y+30,7,2,ink)
  rect(frontFoot+1,y+30,5,1,'#9d7866')
  rect(x+4,y+14,13,12,ink)
  rect(x+6,y+15,10,9,shirt)
  rect(x+7,y+15,6,1,accent)
  if (style==='waves' && !accessory) {
    rect(x+7,y+13,7,3,shirt)
    for (const rib of [8,10,12]) rect(x+rib,y+13,1,2,'#ad7b59')
  }
  rect(x+7,y+21,7,1,'#30202b55')
  rect(x+7,y+24,9,1,'#30202b99')
  if (accessory==='tie') rect(x+11,y+16,2,6,accent)
  if (accessory==='plaid' || accessory==='shine') {
    rect(x+8,y+17,2,2,accent)
    rect(x+13,y+20,2,2,accent)
  }
  const wrist=x+14
  rect(x+13,y+16,5,4,ink)
  rect(x+14,y+17,3,2,shirt)
  rect(wrist,y+19,3,3,skin)
  rect(wrist+1,y+21,2,1,shade)
}

export function portraitImage(id:string | undefined, context:'setup'|'hud'|'pawn'|'roster'|'worker'|'lottery', alt = '', outfit?:string) {
  const item = portraits.find(portrait => portrait.id === (id || portraitForSeat(1))) ?? portraits[0]
  const isWorker = context === 'worker'
  const costumeId = outfit?.replace(/^costume-/,'')
  const equipped = costumeId && Object.hasOwn(wardrobe,costumeId) ? costumeId : undefined
  const figure = context === 'pawn' || equipped ? figureUrl(item.id,equipped) : ''
  const src = figure || asset('graphics/portraits/'+item.sprite)
  const dressed = Boolean(figure && equipped)
  const worker = isWorker ? ' data-worker-portrait' : ''
  const outfitClass = dressed ? ' portrait-outfit' : ''
  const outfitData = dressed ? ` data-portrait-outfit="costume-${costumeId}"` : ''
  return `<img class="player-portrait portrait-${context}${outfitClass}" src="${src}" alt="${escape(alt)}" data-portrait-id="${escape(item.id)}"${worker}${outfitData} width="192" height="128">`
}

export function portraitName(id:string | undefined) {
  return portraits.find(item => item.id === id)?.name ?? ''
}

export function workerPortraitImage(id:string | undefined) {
  return id ? portraitImage(id,'worker',portraitName(id)+' at work') : ''
}

export function portraitOptions(selected:string, taken:ReadonlySet<string> = new Set()) {
  return portraits.map(({id,name}) => `<option value="${id}"${id === selected ? ' selected' : ''}${taken.has(id) ? ' disabled' : ''}>${escape(name)}</option>`).join('')
}
