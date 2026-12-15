'use strict';

const clerkApplianceQuips={
  fridge:'Finally, a place for leftovers to become a science project.',
  freezer:'For leftovers you plan to see again in six months.',
  microwave:'It specializes in cold middles and surprisingly hot plates.',
  stove:'Your smoke alarm just got a reason to practice.',
  computer:'It comes with a power cord and a surprising number of updates.'
};

const clerkPurchaseQuips={
  food:[
    'Save room for dessert. That’s where we make our money.',
    'The first bite is the best. After that, you’re on your own.',
    'Your taste buds can thank me later. Preferably after my shift.'
  ],
  drink:[
    'First sip’s on you. The questionable decisions after that are also on you.',
    'We fill the cup right up to the part where you spill it.',
    'Take a sip before you trust the description.'
  ],
  petFood:[
    'If your pet likes it, I expect a five-paw review.',
    'Let your pet do the taste test. They’re the expert here.'
  ],
  appliance:[
    'The box makes assembly look like a two-person job. It is.',
    'Keep the manual. It makes a great coaster until you need it.'
  ],
  general:[
    'Good choice. I was about to suggest the one next to it.',
    'I’ll tell inventory we finally found where that belongs.',
    'You can tell your friends this was an informed decision.'
  ]
};

function clerkPurchaseQuip(item) {
  const edible=['meal','pantry','cold','treat','vitamin'].includes(item.kind);
  const category=item.kind==='appliance'?'appliance'
    :edible && /pet food/i.test(item.category)?'petFood'
    :edible && (item.alcohol || item.caffeine || item.dineInTicks)?'drink'
    :edible?'food':'general';
  const lines=clerkPurchaseQuips[category];
  return (category==='appliance' && clerkApplianceQuips[item.slot]) || lines[Math.floor(Math.random()*lines.length)];
}

const newspaperTemplate={
  masthead:'THE CBC TOWN EDITION',
  headline:'Town council approves a second traffic cone',
  deck:'Public works calls it a two-point safety plan.',
  columns:[
    'Council voted to buy a second traffic cone after staff confirmed the first could only stand in one place at a time.',
    'The cones will take turns guarding the pothole outside town hall. A third remains under study.'
  ]
};

function drawNewspaperIllustration(context) {
  function shape(points,color) {
    context.fillStyle=color;
    context.beginPath();
    for (const [index,[x,y]] of points.entries()) {
      if (index===0) context.moveTo(x,y);
      else context.lineTo(x,y);
    }
    context.closePath();
    context.fill();
  }

  context.save();
  context.beginPath();
  context.rect(42,348,636,252);
  context.clip();
  const sky=context.createLinearGradient(0,348,0,600);
  sky.addColorStop(0,'#d6d1c2');
  sky.addColorStop(1,'#8d8b80');
  context.fillStyle=sky;
  context.fillRect(42,348,636,252);

  shape([[42,435],[133,423],[198,427],[260,405],[355,427],[444,412],[534,429],[678,416],[678,600],[42,600]],'#aaa89b');
  shape([[22,600],[324,431],[402,431],[702,600]],'#5d6060');
  shape([[337,600],[365,431],[371,431],[380,600]],'#96968c');

  function cone(x,y,scale) {
    context.save();
    context.translate(x,y);
    context.scale(scale,scale);
    shape([[-31,1],[28,-5],[63,9],[18,20],[-41,12]],'#474b4c');
    shape([[-37,-2],[31,-2],[40,8],[-42,8]],'#292d2e');
    shape([[-25,-3],[-6,-92],[8,-92],[27,-3]],'#8a8c81');
    shape([[1,-92],[8,-92],[27,-3],[3,-3]],'#6b7069');
    shape([[-14,-55],[15,-55],[19,-36],[-19,-36]],'#e1ded0');
    context.restore();
  }

  cone(407,498,.74);
  cone(309,559,1.24);
  context.fillStyle='rgba(32,39,39,.15)';
  for (let y=350;y<600;y+=4) {
    for (let x=43+(y%3);x<678;x+=4) context.fillRect(x,y,1,1);
  }
  context.restore();
}

function newspaperIllustration() {
  const canvas=document.createElement('canvas');
  canvas.width=636;
  canvas.height=252;
  const context=canvas.getContext('2d');
  context.translate(-42,-348);
  drawNewspaperIllustration(context);

  const image=document.createElement('img');
  image.alt='Two traffic cones standing in a road';
  image.width=canvas.width;
  image.height=canvas.height;
  image.src=canvas.toDataURL('image/png');
  return image;
}

function newspaperFrontPage(week,headlines) {
  const page=document.createElement('article');
  page.className='newspaper-front-page';
  page.setAttribute('aria-label',`The CBC Town Edition, Week ${week}`);
  const appendText=(parent,tag,className,text)=>{
    const element=document.createElement(tag);
    if (className) element.className=className;
    element.textContent=text;
    parent.append(element);
  };

  appendText(page,'p','newspaper-front-masthead',newspaperTemplate.masthead);
  const folio=document.createElement('div');
  folio.className='newspaper-front-folio';
  appendText(folio,'span','','Local News');
  appendText(folio,'span','',`Week ${week}`);
  page.append(folio);
  appendText(page,'h3','newspaper-front-headline',headlines?.[0] ?? newspaperTemplate.headline);

  if (!headlines) {
    appendText(page,'p','newspaper-front-deck',newspaperTemplate.deck);
    page.append(newspaperIllustration());
    appendText(page,'p','newspaper-front-byline','By the Town Desk');
    const columns=document.createElement('div');
    columns.className='newspaper-front-columns';
    for (const column of newspaperTemplate.columns) appendText(columns,'p','',column);
    page.append(columns);
  } else {
    for (const headline of headlines.slice(1)) appendText(page,'h3','newspaper-front-secondary',headline);
  }
  return page;
}

function visibleMapBounds() {
  const map=$('map-world');
  const bounds=map.getBoundingClientRect();
  const atlas=map.closest('.atlas')?.getBoundingClientRect() ?? bounds;
  const viewport=window.visualViewport;
  const x=viewport?.offsetLeft ?? 0;
  const y=viewport?.offsetTop ?? 0;
  const left=Math.max(x,bounds.left,atlas.left);
  const right=Math.min(x+(viewport?.width ?? document.documentElement.clientWidth),bounds.right,atlas.right);
  const top=Math.max(y,bounds.top,atlas.top);
  const bottom=Math.min(y+(viewport?.height ?? document.documentElement.clientHeight),bounds.bottom,atlas.bottom);
  return {left,right,top,bottom};
}

function placeNewspaperOnMap(dialog) {
  const map=$('map-world');
  const reposition=()=>{
    const {left,right,top,bottom}=visibleMapBounds();
    const width=right-left;
    const height=bottom-top;
    if (width<96 || height<96) {
      for (const property of ['x','y','width','height']) dialog.style.removeProperty(`--paper-map-${property}`);
      return;
    }
    dialog.style.setProperty('--paper-map-x',`${(left+right)/2}px`);
    dialog.style.setProperty('--paper-map-y',`${(top+bottom)/2}px`);
    dialog.style.setProperty('--paper-map-width',`${width}px`);
    dialog.style.setProperty('--paper-map-height',`${height}px`);
  };
  const {top,bottom}=visibleMapBounds();
  if (bottom-top<Math.min(340,map.clientHeight,document.documentElement.clientHeight-16)) {
    map.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
  }
  reposition();
  const observer=new ResizeObserver(reposition);
  observer.observe(map);
  const events=new AbortController();
  const {signal}=events;
  window.addEventListener('resize',reposition,{signal});
  window.addEventListener('scroll',reposition,{signal,capture:true,passive:true});
  window.visualViewport?.addEventListener('resize',reposition,{signal});
  window.visualViewport?.addEventListener('scroll',reposition,{signal,passive:true});
  dialog.addEventListener('close',()=>{
    observer.disconnect();
    events.abort();
  },{once:true});
}

function closePurchaseResult() {
  const dialog=document.getElementById('purchase-result');
  if (!dialog) return;
  dialog.close();
  dialog.remove();
}

function showPurchaseResult(kind,title,content) {
  closePurchaseResult();
  const opener=document.activeElement;
  const dialog=document.createElement('dialog');
  dialog.id='purchase-result';
  dialog.dataset.kind=kind;
  dialog.setAttribute('closedby','any');
  dialog.setAttribute('aria-labelledby','purchase-result-title');

  const header=document.createElement('header');
  const heading=document.createElement('h2');
  heading.id='purchase-result-title';
  heading.textContent=title;
  const form=document.createElement('form');
  form.method='dialog';
  const close=document.createElement('button');
  close.type='submit';
  close.autofocus=true;
  close.setAttribute('aria-label','Close');
  close.textContent='×';
  close.addEventListener('keydown',event=>{
    if (event.repeat) event.preventDefault();
  });
  form.append(close);
  header.append(heading,form);
  dialog.append(header,content);
  dialog.addEventListener('keydown',event=>{
    if (event.key!=='Escape' || event.defaultPrevented) return;
    event.preventDefault();
    if (!event.repeat) dialog.close();
  });
  dialog.addEventListener('close',()=>{
    // A match reset removes the receipt itself without restoring old focus.
    if (!dialog.isConnected) return;
    dialog.remove();
    const shop=document.getElementById('shop-dialog');
    const fallback=shop?.open
      ? shop.querySelector('[data-details-item="cbc-newspaper"], form button')
      : document.getElementById('rest');
    const available=opener!==document.body && opener?.getClientRects().length && !opener.matches(':disabled');
    (available?opener:fallback)?.focus({preventScroll:true});
  });
  document.body.append(dialog);
  if (kind==='newspaper') placeNewspaperOnMap(dialog);
  dialog.showModal();
  return dialog;
}

function showPurchasedNewspaper(week) {
  const headline=roundHeadline(week);
  showPurchaseResult('newspaper','Newspaper',newspaperFrontPage(week,headline?[headline]:undefined));
}

function createLotteryRain() {
  const rain=document.createElement('div');
  rain.className='lottery-rain';
  rain.setAttribute('aria-hidden','true');
  for (let index=0;index<12;index++) {
    const bill=document.createElement('span');
    bill.style.setProperty('--x',`${7+index*7.7}%`);
    bill.style.setProperty('--delay',`${index%4*135}ms`);
    bill.style.setProperty('--tilt',`${index%2?19:-24}deg`);
    rain.append(bill);
  }
  return rain;
}
