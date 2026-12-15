'use strict';

const vgaAppearances = [
  {id:'brent', name:'Brent', skin:'#ce9978', shade:'#966452', hair:'#544641', style:'crop', shirt:'#394b58', portraitSrc:'./location-art/player-portraits/brent-illustrated.png'},
  {id:'brad', name:'Brad', skin:'#cda788', shade:'#936c5e', hair:'#77706b', style:'crop', shirt:'#313b56', portraitSrc:'./location-art/player-portraits/brad-illustrated.png'},
  {id:'cali', name:'Cali', skin:'#d29b7f', shade:'#a56660', hair:'#405c62', style:'bob', shirt:'#73354b', portraitSrc:'./location-art/player-portraits/cali-illustrated.png'},
  {id:'blue-hoodie', name:'Colton', skin:'#e0ae90', shade:'#a76c58', hair:'#5b4536', hairHighlight:'#8e7052', style:'curls', shirt:'#24375f', portraitSrc:'./location-art/player-portraits/blue-hoodie-illustrated.png'},
  {id:'lei', name:'Lei', skin:'#d6a07e', shade:'#995f4b', hair:'#2d2420', style:'bob', shirt:'#76736c', portraitSrc:'./location-art/player-portraits/lei-illustrated.png'},
  {id:'grandma', name:'Grandma', skin:'#edbaa0', shade:'#ac776e', hair:'#bec4cc', style:'bob', shirt:'#4b596b', portraitSrc:'./location-art/player-portraits/grandma-illustrated.png'},
  {id:'beanie', name:'Teal Beanie', skin:'#edb888', shade:'#b96b59', hair:'#51334c', style:'cap', shirt:'#58bfb1'},
  {id:'braids', name:'Rose Braids', skin:'#ab684b', shade:'#763e40', hair:'#332337', style:'braids', shirt:'#db668f'},
  {id:'curls', name:'Golden Curls', skin:'#ecc58d', shade:'#c07b57', hair:'#e3a655', style:'curls', shirt:'#c68850'},
  {id:'cap', name:'Denim Cap', skin:'#98634b', shade:'#613a3a', hair:'#403449', style:'visor', shirt:'#6693da'},
  {id:'bob', name:'Plum Bob', skin:'#d89d7c', shade:'#a85557', hair:'#764269', style:'bob', shirt:'#a67cdb'},
  {id:'crop', name:'Silver Crop', skin:'#c18666', shade:'#864d4f', hair:'#c9c5d6', style:'crop', shirt:'#86ab69'},
];

const vgaWardrobe = {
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
};

const vgaRideCars = [
  {id:'hatchback', body:'#c75245', trim:'#ffad79', roof:[17,17,25]},
  {id:'sedan', body:'#c3953e', trim:'#ffe19a', roof:[20,15,24]},
  {id:'suv', body:'#4c73a1', trim:'#a0cbd1', roof:[14,12,30]},
];
const vgaTownCars = [
  {id:'town-car', body:'#3d3a55', trim:'#e4cf9e', roof:[15,14,33], luxury:true},
  {id:'executive-sedan', body:'#573950', trim:'#f1dca4', roof:[15,14,33], luxury:true},
];

const VGA_SPRITE_WIDTH=64;
const VGA_SPRITE_HEIGHT=40;

function createVgaPlayerPortrait(appearance) {
  const person=vgaAppearances.find(({id})=>id===appearance)??vgaAppearances[0];
  const portrait=document.createElement(person.portraitSrc?'img':'canvas');
  portrait.className='vga-player-bust';
  portrait.width=192;
  portrait.height=128;
  portrait.setAttribute('aria-hidden','true');
  if (person.portraitSrc) {
    portrait.alt='';
    portrait.src=person.portraitSrc;
  } else {
    paintVgaPlayerBust(portrait,person);
  }
  return portrait;
}

function paintVgaPlayerBust(canvas,{skin,shade,hair,style,shirt}) {
  const context=canvas.getContext('2d');
  context.scale(3,3);
  const ink='#302435';
  const shine='#eed3aa';
  const polygon=(color,points)=>{
    context.fillStyle=color;
    context.beginPath();
    context.moveTo(...points[0]);
    for (const point of points.slice(1)) context.lineTo(...point);
    context.closePath();
    context.fill();
  };
  const rect=(x,y,w,h,color)=>{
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

function paintVgaPortrait(canvas,{appearance,outfit,mode='idle',frame=0,elapsed=0,vehicle,scene=true}={}) {
  const context=canvas.getContext('2d');
  const person=vgaAppearances.find(({id})=>id===appearance)??vgaAppearances[0];
  const costume=vgaWardrobe[outfit?.replace(/^costume-/,'')];
  const [shirt,accent,accessory]=costume??[person.shirt,'#e1c7a3',null];
  const {skin,shade,hair,style}=person;
  const ink='#30202b', shoe='#584052', gold='#f6d990';
  const rect=(x,y,width,height,color)=>{
    context.fillStyle=color;
    context.fillRect(x,y,width,height);
  };
  context.clearRect(0,0,canvas.width,canvas.height);
  if (scene) {
    rect(0,0,64,40,'#77894e');
    rect(0,8,64,19,'#52733f');
    rect(0,21,64,7,'#657a3d');
    const verge=Math.floor(elapsed/90)%22;
    for (let x=-verge-6;x<64;x+=22) {
      rect(x+5,12,4,12,'#604637');
      rect(x+1,6,12,11,'#3e5538');
      rect(x+3,3,8,12,'#6f833e');
      rect(x,9,5,4,'#8f9c48');
      rect(x+4,4,5,3,'#bbc156');
      rect(x+8,12,6,4,'#506738');
      rect(x+12,23,6,2,'#9b9c54');
      rect(x+16,21,2,1,'#e7c67f');
    }
    rect(0,27,64,2,'#dfb581');
    rect(0,29,64,2,'#956759');
    rect(0,31,64,9,'#443740');
    rect(0,38,64,2,'#695150');
    const road=Math.floor(elapsed/38);
    for (let x=-(road%8);x<64;x+=8) rect(x,28,1,2,'#a77861');
    for (let x=-(road%16);x<64;x+=16) rect(x,37,8,1,'#e3b366');
  }

  const shadow=(x,width)=>{
    rect(x+3,35,width-6,2,'#251d2d99');
    rect(x,36,width,1,'#251d2d66');
  };
  const wheel=(x,y,size)=>{
    rect(x+1,y,size-2,size,ink);
    rect(x,y+1,size,size-2,ink);
    rect(x+2,y+2,size-4,size-4,'#7b777a');
    rect(x+3,y+3,size-6,size-6,'#4a404c');
    rect(x+2+frame,y+2,2,1,'#dfc5ac');
    rect(x+Math.floor(size/2),y+Math.floor(size/2),1,1,'#cab4a5');
  };

  if (mode==='rideshare' || mode==='chauffeur') {
    const car=vehicle??(mode==='chauffeur'?vgaTownCars[0]:vgaRideCars[0]);
    const [roofX,roofY,roofWidth]=car.roof;
    const y=roofY+frame, left=car.luxury?4:8, width=car.luxury?56:48;
    const roofBottom=25+frame;
    shadow(left,width);
    rect(roofX+3,y,roofWidth-7,roofBottom-y,ink);
    rect(roofX,y+3,roofWidth,roofBottom-y-2,ink);
    rect(roofX+4,y+1,roofWidth-9,2,car.trim);
    rect(roofX+2,y+4,roofWidth-5,roofBottom-y-4,'#78959a');
    rect(roofX+3,y+4,roofWidth-7,1,'#c6ced0');
    rect(roofX+4,y+5,5,4,hair);
    rect(roofX+6,y+6,4,3,skin);
    rect(roofX+4,y+9,7,2,shirt);
    rect(roofX+Math.floor(roofWidth/2),y+3,2,roofBottom-y-2,ink);
    rect(left+2,24+frame,width-5,3,ink);
    rect(left,27+frame,width,6,ink);
    rect(left+2,26+frame,width-4,6,car.body);
    rect(left+2,26+frame,width-5,1,car.trim);
    rect(left+3,31+frame,width-6,1,'#362734');
    rect(left+3,28+frame,2,2,'#dc5559');
    rect(left+width-6,28+frame,4,2,'#fff1b4');
    rect(left+Math.floor(width*.57),28+frame,3,1,car.trim);
    if (car.luxury) {
      rect(left+1,32+frame,width-2,1,'#c8b5a5');
      rect(left+width-2,29+frame,1,3,gold);
    }
    wheel(left+7,28,9);
    wheel(left+width-16,28,9);
    return;
  }

  const bike=mode==='bike';
  const scooter=mode==='scooter';
  const riding=bike || scooter;
  const x=riding?21:23;
  const y=(bike?2:3)+(mode==='idle'?0:frame);
  shadow(riding?8:21,riding?48:23);
  if (bike) {
    wheel(9,23,13);
    wheel(42,23,13);
    rect(15,29,34,2,'#8d563f');
    rect(18,28,27,2,'#e9ad65');
    rect(23,25,2,8,gold);
    rect(39,20,2,10,'#e9ad65');
    rect(22,23,7,2,ink);
  } else if (scooter) {
    wheel(12,30,7);
    wheel(45,30,7);
    rect(14,31,33,3,ink);
    rect(16,31,30,1,'#91bd8d');
    rect(44,20,2,13,'#709b7f');
    rect(45,21,1,8,'#b1d5a4');
  }
  if (riding) rect(39,19,8,2,ink);

  // Warm edges and stepped highlights echo the board's sunlit pixel art.
  rect(x+3,y+2,13,11,ink);
  rect(x+5,y+1,9,3,ink);
  rect(x+5,y+4,10,8,skin);
  rect(x+13,y+7,4,3,skin);
  rect(x+8,y+12,6,2,shade);
  rect(x+5,y+10,4,2,shade);
  rect(x+11,y+6,3,1,'#e0a37d');
  rect(x+13,y+8,2,1,ink);
  rect(x+12,y+11,3,1,shade);
  rect(x+4,y+2,10,4,hair);
  rect(x+3,y+5,4,4,hair);
  if (style==='braids' || style==='bob') {
    rect(x+2,y+6,4,style==='braids'?12:8,hair);
    rect(x+3,y+10,2,1,'#89636b');
    if (style==='braids') rect(x+3,y+16,3,1,accent);
  }
  if (style==='curls') {
    rect(x+2,y+3,4,5,hair);
    rect(x+6,y,7,2,hair);
    rect(x+7,y+2,4,1,person.hairHighlight??gold);
  }
  if (style==='crop') rect(x+5,y+3,6,1,'#e6d6cf');
  if (style==='cap' || style==='visor') {
    rect(x+4,y,11,5,ink);
    rect(x+5,y+1,9,3,shirt);
    rect(x+7,y+1,5,1,accent);
    rect(x+11,y+4,style==='visor'?8:5,1,shirt);
  }
  if (accessory==='hat' || accessory==='helmet' || accessory==='crown') {
    rect(x+3,y,13,5,ink);
    rect(x+4,y+1,11,3,accessory==='crown'?'#f5cd54':shirt);
    rect(x+1,y+4,17,2,accent);
    if (accessory==='crown') {
      rect(x+5,y-1,2,3,gold);
      rect(x+10,y-1,2,3,gold);
      rect(x+14,y-1,2,3,gold);
    }
  }
  if (accessory==='cape') {
    rect(x+1,y+16,5,11,ink);
    rect(x-1,y+19,5,7,accent);
  }
  const frontFoot=x+(riding?12+frame*3:frame?13:10);
  const backFoot=x+(riding?8-frame*2:frame?4:6);
  rect(backFoot,y+24,5,8,ink);
  rect(backFoot+1,y+24,3,6,'#6e5e60');
  rect(frontFoot,y+24,5,riding?7:8,ink);
  rect(frontFoot+1,y+25,3,5,shoe);
  rect(frontFoot,y+30,7,2,ink);
  rect(frontFoot+1,y+30,5,1,'#9d7866');
  rect(x+4,y+14,13,12,ink);
  rect(x+6,y+15,10,9,shirt);
  rect(x+7,y+15,6,1,accent);
  rect(x+7,y+21,7,1,'#30202b55');
  rect(x+7,y+24,9,1,'#30202b99');
  if (accessory==='tie') rect(x+11,y+16,2,6,accent);
  if (accessory==='plaid' || accessory==='shine') {
    rect(x+8,y+17,2,2,accent);
    rect(x+13,y+20,2,2,accent);
  }
  const wrist=x+(riding?20:frame?16:14);
  rect(x+13,y+16,riding?9:5,4,ink);
  rect(x+14,y+17,riding?6:3,2,shirt);
  rect(wrist,y+19,3,3,skin);
  rect(wrist+1,y+21,2,1,shade);
}
