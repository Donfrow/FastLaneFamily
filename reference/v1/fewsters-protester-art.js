'use strict';

function paintProtesterFrames(canvas) {
  const frameWidth=27;
  const frameHeight=17;
  const lifts=[0,1,2,1];
  const ink='#241d32';
  const boots='#172537';
  const wood='#876042';
  // Use the storefront ramps for the clothes and sunlit wooden placards.
  const people=[
    {x:2,feet:16,signX:0,signY:3,pole:1,
      skin:['#d98663','#ffbf7d'],head:['#442722','#a54a34'],
      coat:['#693e52','#bb6259','#e88f66'],sign:['#ffe5aa','#82495c']},
    {x:11,feet:15,signX:11,signY:2,pole:15,
      skin:['#935853','#d98663'],head:['#27485c','#609a9c'],
      coat:['#35636d','#519b89','#8cc3a5'],sign:['#ffce78','#783b35']},
    {x:20,feet:16,signX:21,signY:3,pole:25,
      skin:['#ad7051','#f4c89b'],head:['#936341','#efbb54'],
      coat:['#384764','#596f9c','#87a4bd'],sign:['#fff1c5','#41647d']}
  ];
  canvas.width=frameWidth*lifts.length;
  canvas.height=frameHeight;
  const ctx=canvas.getContext('2d');
  function pixel(x,y,width,height,color) {
    ctx.fillStyle=color;
    ctx.fillRect(x,y,width,height);
  }

  function drawPerson(person,lift) {
    const {x,feet,signX,signY,pole,skin,head,coat,sign}=person;
    const shoulder=feet-6;
    const hand=shoulder-lift;
    const signTop=signY-lift;

    pixel(x,feet,7,1,'#17253780');
    pixel(x+1,feet-3,1,3,boots);
    pixel(x+3,feet-3,1,3,boots);
    pixel(x,feet-1,2,1,ink);
    pixel(x+3,feet-1,2,1,ink);

    // Light the tops and left edges, like the façades on the board.
    pixel(x,shoulder,5,3,coat[0]);
    pixel(x+1,shoulder,3,3,coat[1]);
    pixel(x,shoulder,3,1,coat[2]);
    pixel(x+1,shoulder-3,3,3,skin[0]);
    pixel(x+1,shoulder-2,2,2,skin[1]);
    pixel(x+1,shoulder-4,3,1,head[1]);
    pixel(x+3,shoulder-3,1,2,head[0]);
    pixel(x+1,shoulder-3,2,1,head[0]);

    const elbow=pole<x?x:x+4;
    pixel(Math.min(elbow,pole),shoulder+1,Math.abs(elbow-pole)+1,1,coat[0]);
    pixel(pole,hand,1,shoulder-hand+1,coat[1]);
    pixel(pole,signTop+4,1,hand-signTop-4,wood);
    pixel(pole,hand,1,1,skin[1]);

    pixel(signX,signTop,5,1,'#fff4d5');
    pixel(signX,signTop+1,6,3,ink);
    pixel(signX,signTop+1,5,2,sign[0]);
    pixel(signX+1,signTop+1,3,1,sign[1]);
    pixel(signX,signTop+3,5,1,wood);
  }

  for (let frame=0;frame<lifts.length;frame++) {
    ctx.save();
    ctx.translate(frame*frameWidth,0);
    people.forEach((person,index)=>drawPerson(person,lifts[(frame+index)%lifts.length]));
    ctx.restore();
  }
}
