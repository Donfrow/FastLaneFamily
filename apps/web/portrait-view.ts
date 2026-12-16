import {portraits,portraitForSeat} from '../../packages/game-core/index.ts'
import {asset,escape} from './ui-assets.ts'
import './worker-portraits.css'

type Bust = {skin:string;shade:string;hair:string;style:string;shirt:string;hairHighlight?:string}
const procedural:Record<string,Bust> = {
  beanie:{skin:'#edb888', shade:'#b96b59', hair:'#51334c', style:'cap', shirt:'#58bfb1'},
  braids:{skin:'#ab684b', shade:'#763e40', hair:'#332337', style:'braids', shirt:'#db668f'},
  curls:{skin:'#ecc58d', shade:'#c07b57', hair:'#e3a655', style:'curls', shirt:'#c68850'},
  cap:{skin:'#98634b', shade:'#613a3a', hair:'#403449', style:'visor', shirt:'#6693da'},
  bob:{skin:'#d89d7c', shade:'#a85557', hair:'#764269', style:'bob', shirt:'#a67cdb'},
  crop:{skin:'#c18666', shade:'#864d4f', hair:'#c9c5d6', style:'crop', shirt:'#86ab69'},
}
// The idle game sprite uses the illustrated appearances' frozen V1 colors.
const illustrated:Record<string,Bust> = {
  brent:{skin:'#ce9978', shade:'#966452', hair:'#544641', style:'crop', shirt:'#394b58'},
  brad:{skin:'#cda788', shade:'#936c5e', hair:'#77706b', style:'crop', shirt:'#313b56'},
  cali:{skin:'#d29b7f', shade:'#a56660', hair:'#405c62', style:'bob', shirt:'#73354b'},
  'blue-hoodie':{skin:'#e0ae90', shade:'#a76c58', hair:'#5b4536', hairHighlight:'#8e7052', style:'curls', shirt:'#24375f'},
  lei:{skin:'#d6a07e', shade:'#995f4b', hair:'#2d2420', style:'bob', shirt:'#76736c'},
  grandma:{skin:'#edbaa0', shade:'#ac776e', hair:'#bec4cc', style:'bob', shirt:'#4b596b'},
  mason:{skin:'#e7a47b', shade:'#a86850', hair:'#271a21', hairHighlight:'#654036', style:'crop', shirt:'#76462e'},
}
const busts = new Map<string,string>()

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
  const design = illustrated[id] ?? procedural[id]
  if (!design) return ''
  const canvas = document.createElement('canvas')
  canvas.width = 192
  canvas.height = 128
  paintVgaPlayerFigure(canvas,design,costumeId ? wardrobe[costumeId] : [design.shirt,'#e1c7a3'])
  const url = canvas.toDataURL()
  figures.set(key,url)
  return url
}

function paintVgaPlayerFigure(canvas:HTMLCanvasElement, person:Bust, [shirt,accent,accessory]:Costume) {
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

function portraitUrl(id:string, sprite:string | undefined) {
  if (sprite) return asset('graphics/portraits/'+sprite)
  const cached = busts.get(id)
  if (cached) return cached
  const design = procedural[id]
  if (!design) return ''
  const canvas = document.createElement('canvas')
  canvas.width = 192
  canvas.height = 128
  paintVgaPlayerBust(canvas,design)
  const url = canvas.toDataURL()
  busts.set(id,url)
  return url
}

export function portraitImage(id:string | undefined, context:'setup'|'hud'|'pawn'|'roster'|'worker'|'lottery', alt = '', outfit?:string) {
  const item = portraits.find(portrait => portrait.id === (id || portraitForSeat(1))) ?? portraits[0]
  const isWorker = context === 'worker'
  const costumeId = outfit?.replace(/^costume-/,'')
  const equipped = costumeId && Object.hasOwn(wardrobe,costumeId) ? costumeId : undefined
  const figure = context === 'pawn' || equipped ? figureUrl(item.id,equipped) : ''
  const src = figure || portraitUrl(item.id, 'sprite' in item ? item.sprite : undefined)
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

// Draw a transparent appearance using the frozen V1 bust geometry.
function paintVgaPlayerBust(canvas: HTMLCanvasElement, {skin,shade,hair,style,shirt}: Bust) {
  const context=canvas.getContext('2d');
  if (!context) return
  context.scale(3,3);
  const ink='#302435';
  const shine='#eed3aa';
  const polygon=(color: string, points: [number, number][])=>{
    context.fillStyle=color;
    context.beginPath();
    context.moveTo(...points[0]);
    for (const point of points.slice(1)) context.lineTo(...point);
    context.closePath();
    context.fill();
  };
  const rect=(x: number,y: number,w: number,h: number,color: string)=>{
    context.fillStyle=color;
    context.fillRect(x,y,w,h);
  };

  polygon(ink,[[10,43],[10,40],[16,35],[25,32],[25,28],[20,22],[19,14],[20,8],[24,4],[29,2],[36,2],[42,6],[45,12],[44,22],[40,28],[39,32],[49,35],[54,40],[54,43]]);
  polygon(shirt,[[12,43],[13,40],[18,36],[26,33],[38,33],[47,36],[51,39],[52,43]]);
  polygon('#251a305c',[[12,43],[14,40],[20,37],[23,42],[40,42],[44,37],[50,40],[52,43]]);
  polygon(shade,[[26,25],[39,25],[38,33],[42,35],[37,39],[29,39],[23,35],[26,33]]);
  polygon(skin,[[27,11],[36,9],[41,12],[42,17],[44,17],[43,22],[41,23],[40,28],[36,31],[29,31],[25,29],[23,24],[21,23],[20,18],[23,17],[23,13]]);
  polygon(shade,[[22,19],[24,20],[25,25],[28,28],[32,29],[39,27],[37,30],[34,32],[29,31],[25,29],[23,24],[21,22]]);
  polygon('#ffdda94f',[[27,13],[38,12],[41,14],[38,15],[34,15],[34,19],[32,21],[31,19],[30,16],[26,16]]);
  rect(26,17,4,1,hair);
  rect(35,17,4,1,hair);
  rect(27,19,3,1,shine);
  rect(36,19,3,1,shine);
  rect(28,19,1,2,ink);
  rect(37,19,1,2,ink);
  rect(32,22,3,2,shade);
  rect(30,26,6,1,'#783f4c');
  rect(32,27,3,1,'#f1c69c');

  polygon(hair,[[21,18],[20,12],[22,7],[27,4],[36,3],[40,5],[44,10],[43,17],[40,15],[39,11],[36,9],[30,11],[26,10],[24,15],[23,18]]);
  rect(25,7,8,1,'#ffe0ae52');
  rect(29,5,7,1,'#ffe0ae36');
  if (style==='cap' || style==='visor') {
    polygon(ink,[[19,13],[20,6],[25,2],[34,1],[41,4],[44,9],[48,11],[48,14],[40,15],[34,13]]);
    polygon(shirt,[[21,11],[22,6],[26,3],[34,2],[40,5],[42,10],[47,12],[46,13],[40,13],[33,11]]);
    rect(25,6,10,2,'#d1f5d98c');
  } else if (style==='bob' || style==='braids') {
    const bottom=style==='braids'?36:29;
    polygon(hair,[[21,11],[24,13],[23,23],[25,bottom-2],[20,bottom],[17,bottom-2],[18,22],[19,14]]);
    polygon(hair,[[42,11],[45,14],[46,23],[47,bottom-2],[43,bottom],[40,bottom-2],[42,22]]);
    rect(19,20,2,5,'#ffe0ae52');
    if (style==='braids') {
      rect(19,33,5,1,shirt);
      rect(42,33,5,1,shirt);
    }
  } else if (style==='curls') {
    for (const [x,y] of [[19,7],[23,3],[29,1],[35,1],[40,4],[43,8]]) {
      rect(x,y,5,5,hair);
      rect(x+1,y,3,1,shine);
    }
  }
}
