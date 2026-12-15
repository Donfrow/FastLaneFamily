'use strict';

function roadClosureStripe(road,[start,end]) {
  const alongRoad=fraction=>start.map((value,index)=>value+(end[index]-value)*fraction);
  // These approaches end at the closed venue and join open streets at the start.
  if (road===edgeId('ring-west','corner')) return [alongRoad(0.4),end];
  if (road===edgeId('industry-lower-east','warehouse')) return [alongRoad(0.25),end];
  // Keep the stripe clear of the open roads that meet the closure at either end.
  return [alongRoad(0.25),alongRoad(0.75)];
}

function createRoadProtesters(map) {
  const crowd=document.createElement('div');
  crowd.className='road-protesters';
  crowd.setAttribute('aria-hidden','true');
  crowd.hidden=true;
  const frames=document.createElement('canvas');
  paintProtesterFrames(frames);
  crowd.append(frames);
  map.append(crowd);

  return function placeRoadProtesters(position,workplace) {
    const stop=workplace && document.getElementById(`stop-${workplace}`);
    if (stop && !stop.hidden) {
      const board=map.getBoundingClientRect();
      const lot=stop.getBoundingClientRect();
      if (board.width && board.height && lot.width && lot.height) {
        const x=(lot.left+lot.width/2-board.left)/board.width*100;
        const bottom=(lot.bottom-board.top)/board.height*100;
        const below=bottom<88;
        const y=below?bottom:(lot.top-board.top)/board.height*100;
        position=[x,y,below];
      }
    }
    crowd.hidden=!position;
    if (!position) return;
    const [x,y,belowMarker]=position;
    crowd.style.left=`${x}%`;
    crowd.style.top=`${y}%`;
    crowd.toggleAttribute('data-below-marker',Boolean(belowMarker));
  };
}
