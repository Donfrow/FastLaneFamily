'use strict';

const locationGreetings={
  pawn:['Everything here has a history. Some of it has a receipt.'],
  employment:['Welcome to the Employment Office. Even the stapler is looking for a better job.'],
  casino:[()=>{
    const {ledger,week}=state;
    if (ledger.casinoBuffetCompUsed) return 'Your buffet comp ended when you left. The sliders remember you.';
    if (casinoBuffetCompAvailable(ledger,week)) return casinoBuffetCompQuip;
    return "Welcome to Lucky Strike. The carpet's seen bigger losses.";
  }],
  bank:['Welcome to Trusty Dollars. Please keep all decimal points inside the queue.'],
  news:['Welcome to CBC News. If nothing happened, we’ll ask who’s to blame.'],
  techno:['Welcome to Techno Bros. Even our meetings have meetings.'],
  leaky:[
    'Welcome to Leaky Valve. The name predates the sealant.',
    'That gauge has been frowning all morning.',
    'The pipes hum. Nobody taught them the words.',
    'Even the coffee has a pressure rating.',
    'I filed a report. The report filed a report.',
    'We ran out of arrows halfway down that pipe.',
    'The clipboard has seniority.',
    'Back already? The tanks barely had time to miss you.',
    'The plant tour lost its train of thought at a T-joint.',
    'I used to doodle. Now I draw flowcharts by accident.',
    'The backup pump is enjoying its desk job.',
    'The steam has the corner office.',
    'I collect spare gaskets. It started with one.',
    'That rumble means the pump is awake. I envy it.',
    'Our quiet hours are scheduled for next year.',
    'The pipes have elbows. We still do the lifting.',
    'Nobody puts the spare wrench back. We named it Houdini.',
    'The tank is at capacity. So is the suggestion box.',
    'That gauge always reads normal in the annual report.',
    'Come in. The boiler was doing all the talking.',
  ],
  'box-factory':[
    'Welcome to Box Factory. We like a square deal.',
    'We shipped the suggestion box by mistake.',
    'That stack there is our entire filing system.',
    'The tape dispenser has separation anxiety.',
    'Come in. I just put the kettle in a carton.',
    'The foreman folds his lunch bag on the jig.',
    'We had a ribbon cutting. Used a box cutter.',
    'The prototype is still flat. We call it compact.',
    'Our biggest seller is mostly air.',
    'I tried origami. Made a smaller box.',
    'The roller line has one speed. Aspirational.',
    'Our awards come in nicer boxes than the awards.',
    'I packed myself a lunch. It has corner protectors.',
    'The cartons have more flaps than the building.',
    'The little boxes are all getting promoted to inserts.',
    'We get our boxes delivered in a bigger box.',
    'I blinked on the tour. Missed the entire folding stage.',
    'Somebody drew a window on the break-room wall again.',
    'Turns out the cardboard cutout was covering my shift.',
    'The labels say This Side Up. Good advice around here.',
  ],
  'cracker-factory':[
    'Welcome to Cracker Factory. The floor is lightly salted.',
    'The round crackers are working on their corners.',
    'Every tray comes with a small avalanche.',
    'The ovens are warm. The break room is optimistic.',
    'Any crunch before the first bell is usually my knees.',
    'I spent lunch picking crumbs out of the time clock.',
    'The conveyor keeps moving. It has somewhere to brie.',
    'That baking tray remembers every batch.',
    'The rejected crackers are doing fine as breadcrumbs.',
    'The head baker measures salt by dramatic pause.',
    'The rectangle line made a square. There was a meeting.',
    'The cooling rack is the only thing cooling off.',
    'I used to hear the timer in my sleep. Now I answer it.',
    'We tested a silent cracker. People found it suspicious.',
    'The unsalted line takes criticism with a grain of salt.',
    'I counted every hole in a cracker once. Lost my lunch.',
    'Even my toast comes out dusted with flour.',
    'The crumbs are forming a second shift.',
    'Some days this place smells like a very large toaster.',
    'They put me on quality control. I brought hummus.',
  ],
  'hernias-lumber':[
    "Welcome to Hernia's. The sawdust greets everyone first.",
    'Measure twice. Then go find where you put the pencil.',
    'There are three pencils behind my ear. None of them work.',
    'The crooked boards are improving their posture.',
    'My coat pockets are about a quarter inch of sawdust.',
    'I swept the yard once. Seemed to upset the saw.',
    'That pine stack is showing off again.',
    'I used to keep a tidy bench. Then I got a bench.',
    'The oak creaks louder than I do. Most days.',
    'The lumber has a grain. Follow it better than I do.',
    'My best ruler is the one I lent out.',
    'I counted the rings. That log and I go way back.',
    'The short pile is all my optimistic measurements.',
    "The fir smells great. That's how it gets away with sap.",
    'The yard gets quieter when I take my ears off.',
    'The offcuts make lovely shelves for more offcuts.',
    'I made a stool for breaks. Everybody sets tools on it.',
    'Even the coffee mug has a pencil mark at two inches.',
    'The boards are all straight from here. Stand here.',
    'Come in. I just finished arguing with a knot.',
  ],
  warehouse:[
    'Welcome to Fulfillment #4. The scanner says beep.',
    'The forklift has a favourite aisle. So do I.',
    'Somebody gave the tape gun its own locker.',
    'The carts all pull left. We could run a parade.',
    'Every lost parcel is on the manifest somewhere.',
    'Dock three has been nearly ready since breakfast.',
    'The tracking page knows more about my day than I do.',
    'The loading dock has the biggest door and the worst view.',
    'The routes are optimized. I still walk in circles.',
    'I keep dreaming in tracking numbers.',
    'Aisle eight has two aisle nines. Good luck to both.',
    'The smallest parcel always gets the biggest cart.',
    'That pallet has been around longer than the supervisor.',
    'We alphabetized the barcodes. Took an entire lunch.',
    'The packing peanuts outnumber us again.',
    'I traced a missing box to the desk I was sitting at.',
    'The scanner beeps when I leave. I think it misses me.',
    'I wrote Fragile on my lunch. Still came back flat.',
    'My coffee is out for delivery. Expected by end of day.',
    'The returns bin is bigger on the inside.',
  ],
  library:[
    'Welcome. The dust jackets are doing their best.',
    "Come in. I've left off halfway through a sentence.",
    "Browse away. The index won't take it personally.",
    'The small talk here is mostly in the footnotes.',
    'The accounting shelf is where I go to feel reckless.',
    'The logistics books were hard to get out of the box.',
    'The web textbook has a gripping loading screen.',
    'Electronics is between Technology and mild concern.',
    'Urban Planning has a whole chapter on that corner.',
    'The writing books are full of constructive criticism.',
    'The nutrition shelf calls my lunch an anecdote.',
    'The duck on that cover declined to write a foreword.',
    "I put up a staff picks shelf. I'm the whole staff.",
    "I've read the first page of everything. Occupational hazard.",
    'The books on the bottom shelf have very low expectations.',
    'I dusted the reference shelf. It cited me as a source.',
    'Take a look around. I just got the shelves to stop squeaking.',
    'Folding a page is between you and the book.',
    "The computer's fan is working on its indoor voice.",
    "If you hear a thump, that's just the dictionary settling.",
  ],
  uni:['Bovine University is proud of its alumni, who go on to feed many.'],
  hospital:['Welcome to Please Wait General. The waiting room has excellent attendance.'],
  threads:['Welcome to Threads. The clothes make the résumé look like it has references.'],
  cinema:['Welcome to Cinemeh. The popcorn gets better reviews than the movies.'],
  bulk:['Welcome to Bulkco. If it fits in your cart, we’ve got a bigger box.'],
  'south-market':['Welcome to Knechtel’s. The produce is local. The gossip is even more local.'],
  bud:['Welcome to Budtenders. Take your time. The line already has.'],
  best:['Welcome to Best Buyish. We can fix anything, as long as it’s still in the box.'],
  dave:['Welcome to Discount Dave’s. If it rattles, that just means it has character.'],
  wally:['Welcome to Wallymart. If you can’t find it, it’s probably in the next aisle. So am I.'],
  dollar:['Welcome to Dollarish, where everything is a dollar-ish, and the "ish" is where we make our money.'],
  liquor:['Welcome to Hops and Scotch. The bottles are organized by spirit. The jokes are mostly dry.'],
  corner:['Welcome to Corner Stop. The bread is fresh enough to have a backstory.'],
  poutine:['Welcome to Poutine Palace, where we never skimp on the gravy. We skimp on the rest.'],
  tom:["Welcome to Tom Hurtin's. The coffee's fresh. Which day is it fresh? That varies."],
  pizza:['Welcome to High Ground Coffee, where every order is the chosen one, until the next customer walks in.'],
  tavern:['Welcome to BJ’s Tavern. We have a regular crowd. The chairs know their names.'],
  bare:['Welcome to Bare Necessities. The coat check is the most overdressed part of the place.'],
};

const locationScenery={
  'west-park':{
    src:'./location-art/west-end-park-worn.png',
    alt:'West End Park with patchy grass and litter along an oval gravel path',
    occupiedSrc:'./location-art/west-end-park-camp.png',
    occupiedAlt:'West End Park with patchy grass, scattered litter, and a canvas tent on the lawn',
  },
  'river-park':{
    src:'./location-art/riverside-park.png',
    alt:'Riverside Park with a willow beside a stone-edged lily pond and a curving path',
  },
  slum:{
    src:'./location-art/slum-apartments-exterior.png',
    alt:'Run-down red-brick apartment building with a fire escape and trash scattered across the front walk',
    interior:{
      src:'./location-art/slum-apartments-interior.png',
      alt:'Worn apartment with peeling wallpaper, stained floorboards, a torn couch, a desk, a bookshelf, and a TV stand',
      placement:{computer:[42,55.7,14],books:[63.1,50.4,8.5],tv:[84.5,58.1,15]},
    },
  },
  gated:{
    src:'./location-art/gated-community-exterior.png',
    alt:'Clean stone pillars and an iron gate viewed from the sidewalk, with tidy houses and gardens beyond',
    interior:{
      src:'./location-art/gated-community-interior.png',
      alt:'Bright apartment with polished tile, a teal couch, a desk, a bookshelf, and a wood TV stand',
      placement:{computer:[43.4,57.8,14],books:[62.9,52.2,8.4],tv:[83,60,15]},
    },
  },
};

const homeComputerArt={
  'best-desktop':'best', 'best-laptop':'best', 'dave-computer':'dave',
};

// Native atlas rectangles, anchored inside the park on each board.
const westEndParkDecor={
  west:{litter:[708,527,110,38],tent:[767,527,34,27]},
  city:{litter:[227,420,47,17],tent:[259,409,19,15]},
};

const vgaProductGlyphs={
  appliance:[' ###### ','#......#','#.####.#','#.#aa#.#','#.####.#','#.a..a.#','#ssssss#',' ###### '],
  book:['  ##### ',' ##aa.a#','#a#aaa.#','#s#aaaa#','#s#aa.a#','#s#....#','#.######',' ###### '],
  bottle:['   ##   ','   .s   ','   as   ','  #aa#  ','  #ssa  ','  #..a  ','  #ssa  ','  ####  '],
  clothing:[' ### ## ','#aa###a#','#.aaasa#',' ##aas# ','  #a.s# ','  #aas# ','  ##### '],
  cold:['  ##### ',' #....##','#a.a.as#','#.aa.ass','#a...ass','#.aa.ass','#aaaass#',' ###### '],
  computer:[' ###### ','#......#','#.aaaa.#','#.aaaa.#','#....ss#',' ###### ','   ss   ',' ###### '],
  drink:['     #  ','    #   ',' ###### ','#......#',' #a.as# ',' #a.as# ','  #as#  ','  ####  '],
  freezer:['        ',' ###### ','#......#','########','#.aaaa.#','#.aass.#','#ssssss#',' ###### '],
  fridge:['  ####  ',' #..as# ',' #.aas# ',' ###### ',' #..as# ',' #.aas# ',' #aass# ','  ####  '],
  gear:['  ####  ','  #..#  ','########','#.aaaa.#','#s####s#','#s.aa.s#','#ssssss#',' ###### '],
  lotto:[' ###### ','#......#','#aa..aa#','#..aa..#','#a..a.a#','#ss.ss.#',' #####  '],
  meal:['    ..  ','  .   . ',' ###### ','#aa.a.a#','#saaaaa#','########',' #....# ','  ####  '],
  microwave:['        ',' ###### ','#....a.#','#.##.a.#','#.##...#','#ssssss#',' ###### '],
  newspaper:[' ###### ','#.....##','#.aaa..#','#....a.#','#.aa...#','#..a..s#','#ssssss#',' ###### '],
  pantry:['  ####  ',' #....# ','#aaaaaa#','#a....a#','#aa..aa#','#ssssss#',' #....# ','  ####  '],
  phone:['  ####  ',' #....# ',' #.aaa# ',' #.aaa# ',' #....# ','  ####  ',' #.ss.# ','  ####  '],
  treat:['  ####  ',' #a..a# ','#a..aaa#','#aa##aa#','#aa##as#','#.aaa.s#',' #ssss# ','  ####  '],
  vitamin:['  ####  ',' #....# ',' ###### ','#aaaaaa#','#aa..aa#','#a....a#','#ss..ss#',' ###### ']
};

function paintVgaProductGlyph(canvas,product) {
  const {kind,id}=product;
  const glyph=kind==='appliance'?product.slot:product.alcohol?'bottle':kind==='treat' && product.caffeine?'drink'
    :kind==='gear' && (product.maxJobTier || product.costumeBonus)?'clothing':kind;
  const pixels=vgaProductGlyphs[glyph]??vgaProductGlyphs[kind]??vgaProductGlyphs.gear;
  const seed=[...id].reduce((value,char)=>(value*31+char.charCodeAt(0))>>>0,0);
  const hue=seed%360;
  const lightness=58+Math.floor(seed/360)%4*4;
  const colors={'#':'#211929','.':'#fff0c8',a:`hsl(${hue} 64% ${lightness}%)`,s:`hsl(${hue} 48% ${lightness-24}%)`};
  const context=canvas.getContext('2d');
  const scale=Math.floor(Math.min(canvas.width,canvas.height)/10);
  const left=(canvas.width-8*scale)/2;
  const top=Math.floor((canvas.height-pixels.length*scale)/2);
  context.clearRect(0,0,canvas.width,canvas.height);
  for (const [y,row] of pixels.entries()) {
    for (const [x,mark] of [...row].entries()) {
      if (mark===' ') continue;
      context.fillStyle=colors[mark];
      context.fillRect(left+x*scale,top+y*scale,scale,scale);
    }
  }
}

function createVgaTester() {
  const geometry={...globalThis.fewstersAtlasGeometry};
  const backgroundLayouts=globalThis.fewstersVgaDistrictLayouts ?? {};
  for (const {id} of districts) {
    const layout=backgroundLayouts[id];
    if (!layout) continue;
    const original=geometry[id];
    geometry[id]={...original,
      points:layout.points ?? original.points,
      paths:layout.paths ?? original.paths,
      lots:{...original.lots,...layout.lots},
      sprites:{...original.sprites,...layout.sprites}
    };
  }
  const artDirectory='./outputs/fewsters-board-art/vga-redrawn-v2/';
  const artPath=id=>`${artDirectory}${geometry[id].image}`;
  const districtBackground=$('vga-district-background');
  const defaultReviewCenter=[24,30,52,40];
  // District art coordinates in pixels. Trim the outer landscape and grow the
  // open strip between the streets, keeping the building rows at native size.
  const districtLayouts={
    west:{square:[432,342,288],trim:[44,28],stretch:[234,466]},
    main:{square:[432,342,264],trim:[28,24],stretch:[312,456]},
    night:{square:[432,323,324],trim:[18,24],stretch:[174,468]},
    campus:{square:[432,357,264],trim:[16,40],stretch:[366,452]},
    retail:{square:[432,351,284],trim:[37,30],stretch:[238,472]},
    industry:{square:[432,240,336]},
  };
  const districtTitle=id=>geometry.city.titles?.[id];
  const narrowReview=matchMedia('(max-width: 650px)');
  let boardView='city';
  let review;
  let venueCenter;
  let shownVenue;
  let reviewOrigin;
  let movedControls;
  let artStrips;
  let buildingSprites;
  let boardParkTent;
  let minimapParkTent;
  let renderDistrictLinks;
  let locationPortraits;
  let greetingTimeout;
  let speechTimeout;
  let hospitalConsultation;
  let consultationBubble;
  let consultationBody;
  let consultationClose;
  const clubDanceMotion=matchMedia('(prefers-reduced-motion: reduce)');
  const clubStageCostumes=['sexy-sasquatch','deep-sea-dazzler','sparkly-lumberjack'];
  const clubStageRests=new Map();
  let clubStageVisit;

  function init() {
    document.documentElement.dataset.vga='';
    $('overview').textContent='City Map';
    mapWorld.append($('shop-dialog'),$('bank-dialog'));
    locationPortraits=mapWorld.querySelectorAll('.location-player-portrait');
    initClubDance();
    initHospitalConsultation();
    initLocationEmployeePortrait();
    initLocationProductPreview();
    $('pan-instructions').textContent='Use the map controls to browse. Select a venue to travel or open its actions.';
    document.querySelector('label[for="mini-destination"]').textContent='Find a destination';
    $('district-labels').removeAttribute('aria-hidden');
    minimap.style.backgroundImage=`url(${artPath('city')})`;
    const [cityWidth,cityHeight]=geometry.city.size;
    minimap.style.setProperty('--map-aspect',`${cityWidth} / ${cityHeight}`);
    miniCanvas.height=Math.round(miniCanvas.width*cityHeight/cityWidth);
    minimapParkTent=placeParkDecor(minimap,'city');
    for (const [id,marker] of miniButtons) {
      const lot=geometry.city.lots[id];
      const [x,y]=lot?.sprite ? lot.center : geometry.city.points[id];
      marker.style.left=`${x}%`;
      marker.style.top=`${y}%`;
    }
    const districtPicker=$('vga-district-view');
    for (const [id,button] of districtFocus) {
      button.setAttribute('aria-label',`Show ${button.textContent}`);
      districtPicker.add(new Option(button.textContent,id));
    }
    districtPicker.addEventListener('change',()=>setView(districtPicker.value));
    renderDistrictLinks=createVgaDistrictLinks({
      mapWorld,geometry,districts,title:$('board-title'),overlay:$('map-week-controls'),setView,mapY,
      canBrowse:()=>!$('handoff').open
    });

    artStrips=Array.from({length:3},()=>{
      const strip=document.createElement('div');
      strip.className='district-art-strip';
      strip.setAttribute('aria-hidden','true');
      mapWorld.prepend(strip);
      return strip;
    });
    buildingSprites=document.createElement('div');
    buildingSprites.className='district-building-sprites';
    buildingSprites.setAttribute('aria-hidden','true');
    board.before(buildingSprites);

    review=document.createElement('section');
    review.className='vga-center';
    review.hidden=true;
    review.setAttribute('aria-labelledby','vga-review-title');
    review.innerHTML=`<header class="vga-center-head"><h2 id="vga-review-title">Trip review</h2></header>
      <div class="vga-center-body"><div class="vga-center-actions"></div></div>`;
    venueCenter=document.createElement('section');
    venueCenter.className='vga-center vga-venue-center';
    venueCenter.hidden=true;
    venueCenter.setAttribute('aria-labelledby','vga-venue-title');
    venueCenter.innerHTML=`<header class="vga-center-head">
      <h2 id="vga-venue-title"></h2><button type="button" class="action cancel" id="vga-hide-venue" aria-label="Hide venue actions">Hide</button>
      </header><div class="vga-center-body"></div>`;
    venueCenter.querySelector('.vga-center-body').append($('relax'),$('venue-actions'));
    placeCenterPanels();
    narrowReview.addEventListener('change',placeCenterPanels);
    $('vga-hide-venue').addEventListener('click',()=>{
      dismissVenueCenter();
      $('vga-open-venue').focus({preventScroll:true});
    });
    $('vga-open-venue').addEventListener('click',()=>{
      shownVenue={player:state,week:state.week,venue:state.current};
      renderVenueCenter(false);
      $('vga-hide-venue').focus({preventScroll:!narrowReview.matches});
    });

    for (const dialog of document.querySelectorAll('.location-window')) {
      dialog.querySelector('.location-window-header form').addEventListener('submit',()=>{
        dialog.addEventListener('close',()=>{
          if (state.trip || document.querySelector('dialog[open]')) return;
          const active=document.activeElement;
          const restoreFocus=active===document.body || active===document.documentElement ||
            dialog.contains(active) || venueCenter.contains(active) || !active.getClientRects().length;
          if (!venueCenter.hidden) dismissVenueCenter();
          if (!restoreFocus) return;
          const venueActions=$('vga-open-venue');
          const marker=buttons.get(state.current);
          const target=!venueActions.hidden?venueActions:!marker.hidden?marker:$('overview');
          target.focus({preventScroll:true});
        },{once:true});
      });
    }
    initLocationClickAway();
    const shop=$('shop-dialog');
    shop.querySelector('.location-scenery').addEventListener('click',()=>{
      if (!$('shop-inspector').hidden) clearShopInspector(true);
    });
    $('shop-belongings').addEventListener('click',()=>{
      if (showLocationPanel('belongings')) {
        $('shop-filters').querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
      }
    });
    $('shop-pay-rent').addEventListener('click',()=>showRentInfo());
    $('shop-home-computer').addEventListener('click',showHomeComputerOptions);
    for (const button of $('home-computer-nav')?.querySelectorAll('[data-home-computer-page]')??[]) {
      button.addEventListener('click',()=>openHomeComputerPage(button.dataset.homeComputerPage));
    }
    shop.addEventListener('close',()=>{
      if (!shop.open) clearDieticianAdvice();
    });

    const body=review.querySelector('.vga-center-body');
    const actions=review.querySelector('.vga-center-actions');
    movedControls=[
      [document.querySelector('.destination'),body],
      [$('travel'),actions],
      [$('cancel-trip'),actions],
    ].map(([control,target])=>{
      const parent=document.createComment('VGA review control');
      control.before(parent);
      return {control,parent,target,before:target===body?actions:null};
    });
    $('cancel-trip').textContent='Back to map';
    document.addEventListener('keydown',event=>{
      if (event.key!=='Escape' || event.defaultPrevented || document.querySelector('dialog[open]:not([data-map-interactive])')) return;
      if (hospitalConsultation) {
        event.preventDefault();
        dismissHospitalConsultation();
      } else if ($('shop-dialog').open && !$('office-application-result').hidden) {
        event.preventDefault();
        dismissOfficeApplicationResult();
      } else if (!review.hidden) {
        event.preventDefault();
        $('cancel-trip').click();
      } else if ($('shop-dialog').open && !$('shop-greeting').hidden) {
        event.preventDefault();
        dismissLocationGreeting();
      } else if (dismissRepositoryApplicationReceipt() || closeRepositoryJobOffers(true) || showRepositoryJobList() || showRepositoryHoldings(false)) {
        event.preventDefault();
      } else if ($('shop-dialog').open && !$('shop-inspector').hidden) {
        event.preventDefault();
        clearShopInspector(true);
      } else if ($('shop-dialog').open || $('bank-dialog').open) {
        event.preventDefault();
        document.querySelector('.location-window[open] .location-close').click();
      }
    });
    showBoard('city');
  }

  function initLocationClickAway() {
    let outsidePress;
    document.addEventListener('pointerdown',event=>{
      outsidePress=null;
      if (!event.isPrimary || event.button!==0 || document.querySelector('dialog:modal')) return;
      const dialog=document.querySelector('.location-window[open]');
      if (dialog && !event.composedPath().includes(dialog)) {
        outsidePress={dialog,x:event.clientX,y:event.clientY};
      }
    },true);
    document.addEventListener('pointercancel',()=>{outsidePress=null;},true);
    document.addEventListener('click',event=>{
      const bubble=$('office-application-result');
      if (!event.isTrusted || event.button!==0 || !$('shop-dialog').open || bubble.hidden ||
          event.composedPath().includes(bubble) || document.querySelector('dialog:modal')) return;
      dismissOfficeApplicationResult(false);
    },true);
    document.addEventListener('click',event=>{
      if (!event.isTrusted || event.button!==0 || !event.detail) return;
      const press=outsidePress;
      outsidePress=null;
      if (!press?.dialog.open || document.querySelector('dialog:modal')) return;
      const {dialog,x,y}=press;
      if (event.target.closest('#open-phone, #open-job-offers')) return;
      if (Math.hypot(event.clientX-x,event.clientY-y)>6 || event.composedPath().includes(dialog) ||
          dialog.contains(document.elementFromPoint(event.clientX,event.clientY))) return;
      if (dialog===$('shop-dialog') && finishVenueWeekOnExit()) {
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      if (dialog.hasAttribute('data-repository-computer')) closeShop();
      else dialog.querySelector('.location-close').click();
    },true);
  }

  function dismissLocationGreeting() {
    clearTimeout(greetingTimeout);
    clearTimeout(speechTimeout);
    const dialog=$('shop-dialog');
    dialog.removeAttribute('data-speaking');
    dialog.removeAttribute('data-purchase-quip');
    if (dialog.open && document.activeElement===$('shop-greeting-close')) {
      dialog.querySelector('.location-close').focus({preventScroll:true});
    }
    $('shop-greeting').hidden=true;
    $('shop-greeting-text').textContent='';
  }

  function showLocationSpeech(text,purchase=false) {
    const dialog=$('shop-dialog');
    dismissLocationGreeting();
    $('shop-greeting').hidden=false;
    $('shop-greeting-text').textContent=text;
    const duration=Number($('shop-greeting-duration').value)*1000;
    dialog.setAttribute('data-speaking','');
    dialog.toggleAttribute('data-purchase-quip',purchase);
    speechTimeout=setTimeout(()=>dialog.removeAttribute('data-speaking'),Math.min(3200,duration));
    greetingTimeout=setTimeout(dismissLocationGreeting,duration);
  }

  function showPurchaseQuip(venue,text) {
    const dialog=$('shop-dialog');
    if (!dialog.open || dialog.dataset.storefront!==venue) return false;
    showLocationSpeech(text,true);
    return true;
  }

  function showOfficeApplicationResult(message,itemId) {
    const dialog=$('shop-dialog');
    const bubble=$('office-application-result');
    if (!dialog.open || dialog.dataset.storefront!=='employment') return false;
    dismissLocationGreeting();
    clearShopInspector();
    bubble.dataset.item=itemId;
    bubble.hidden=false;
    $('office-application-text').textContent=message;
    $('office-application-close').focus({preventScroll:true});
    dialog.setAttribute('data-office-speaking','');
    return true;
  }

  function dismissOfficeApplicationResult(restoreFocus=true) {
    const bubble=$('office-application-result');
    if (bubble.hidden) return;
    const dialog=$('shop-dialog');
    const itemId=bubble.dataset.item;
    bubble.hidden=true;
    delete bubble.dataset.item;
    $('office-application-text').textContent='';
    dialog.removeAttribute('data-office-speaking');
    if (restoreFocus && dialog.open) {
      const target=shopItemDetailsControl(itemId);
      (target??dialog.querySelector('.location-close')).focus({preventScroll:true});
    }
  }

  function initClubDance() {
    const dialog=$('shop-dialog');
    for (const look of ['default',...clubStageCostumes]) {
      clubStageRests.set(look,loadClubStageFrame(look,'rest'));
    }
    const observer=new MutationObserver(changes=>{
      const onStage=dialog.open && dialog.dataset.storefront==='bare';
      const leftStage=changes.some(({attributeName,oldValue})=>
        attributeName==='open'?oldValue!==null:oldValue==='bare');
      if (clubStageVisit && (!onStage || leftStage)) {
        finishClubDance();
        clubStageVisit=null;
        delete dialog.dataset.clubStageCostume;
        dialog.removeAttribute('data-club-idle-ready');
        dialog.style.removeProperty('--club-stage-rest');
      }
      if (!onStage || clubStageVisit) return;
      // Three costume slots out of nine give each outfit the same chance.
      const look=clubStageCostumes[Math.floor(Math.random()*9)]??'default';
      const visit=clubStageVisit={animation:null,pendingTip:false};
      showClubStageLook(dialog,visit,look);
    });
    observer.observe(dialog,{attributeFilter:['open','data-storefront'],attributeOldValue:true});
    dialog.addEventListener('cancel',finishClubDance);
    document.addEventListener('visibilitychange',()=>{
      if (document.hidden) finishClubDance();
      else resumeClubStage(dialog,clubStageVisit);
    });
    clubDanceMotion.addEventListener('change',()=>{
      if (clubDanceMotion.matches) finishClubDance();
      else resumeClubStage(dialog,clubStageVisit);
    });
  }

  function loadClubStageFrame(look,pose) {
    const image=new Image();
    image.src=`./location-art/bare-necessities-dancers/${look}-${pose}.png?v=continuous-motion`;
    // Hold decoded images with the current visit so a later pose is ready to paint.
    return image.decode().then(()=>({image,source:`url("${image.src}")`}),()=>null);
  }

  async function showClubStageLook(dialog,visit,look) {
    let rest=await clubStageRests.get(look);
    if (!rest && look!=='default') {
      look='default';
      rest=await clubStageRests.get(look);
    }
    if (!rest || clubStageVisit!==visit || !dialog.open || dialog.dataset.storefront!=='bare') return;
    dialog.dataset.clubStageCostume=look;
    dialog.style.setProperty('--club-stage-rest',rest.source);
    loadClubStageMotion(dialog,visit,look,'idle',rest);
    loadClubStageMotion(dialog,visit,look,'flourish',rest);
  }

  async function loadClubStageMotion(dialog,visit,look,motion,rest) {
    const poses=[1,2,3,4,5].map(frame=>`${motion}-${frame}`);
    const frames=await Promise.all([...poses,motion].map(pose=>loadClubStageFrame(look,pose)));
    if (clubStageVisit!==visit || !dialog.open || dialog.dataset.storefront!=='bare') return;
    visit[motion]=frames.every(Boolean)?[rest,...frames]:null;
    if (motion==='idle') dialog.toggleAttribute('data-club-idle-ready',Boolean(visit.idle));
    if (motion==='flourish' && !visit.flourish) visit.pendingTip=false;
    resumeClubStage(dialog,visit);
  }

  function clubStageCanMove(dialog) {
    return dialog.open && dialog.dataset.storefront==='bare' && !document.hidden && !clubDanceMotion.matches;
  }

  function clubStageRoundTrip(frames) {
    return [...frames,...frames.slice(0,-1).reverse()];
  }

  function animateClubStage(frames,duration,iterations=1) {
    return $('shop-catalog').animate(frames.map(frame=>({
      '--club-stage-pose':frame.source,
      easing:'step-end'
    })),{duration,iterations});
  }

  function resumeClubStage(dialog,visit) {
    if (!visit || !clubStageCanMove(dialog) || dialog.dataset.clubDance==='flourish') return;
    if (visit.pendingTip && visit.flourish) {
      visit.pendingTip=false;
      const current=getComputedStyle($('shop-catalog')).getPropertyValue('--club-stage-pose').trim();
      const idleFrame=visit.idle?.findIndex(frame=>frame.source===current)??-1;
      const returnToRest=idleFrame>0?visit.idle.slice(1,idleFrame+1).reverse():[];
      const frames=[...returnToRest,...clubStageRoundTrip(visit.flourish)];
      visit.animation?.cancel();
      dialog.dataset.clubDance='flourish';
      const animation=visit.animation=animateClubStage(frames,1100);
      animation.onfinish=()=>{
        if (clubStageVisit!==visit || visit.animation!==animation) return;
        visit.animation=null;
        delete dialog.dataset.clubDance;
        resumeClubStage(dialog,visit);
      };
    } else if (!visit.animation && visit.idle) {
      visit.animation=animateClubStage(clubStageRoundTrip(visit.idle),960,Infinity);
    }
  }

  function showClubDance() {
    const dialog=$('shop-dialog');
    const visit=clubStageVisit;
    if (!visit || visit.flourish===null || !clubStageCanMove(dialog)) return;
    const catalog=$('shop-catalog');
    const {width,height,top,left,bottom,right}=catalog.getBoundingClientRect();
    if (!width || !height || bottom<=0 || right<=0 || top>=innerHeight || left>=innerWidth) return;
    dismissLocationGreeting();
    catalog.scrollTop=0;
    visit.pendingTip=true;
    resumeClubStage(dialog,visit);
  }

  function finishClubDance() {
    if (!clubStageVisit) return;
    clubStageVisit.animation?.cancel();
    clubStageVisit.animation=null;
    clubStageVisit.pendingTip=false;
    delete $('shop-dialog').dataset.clubDance;
  }

  function initHospitalConsultation() {
    const dialog=$('shop-dialog');
    const scene=dialog.querySelector('[data-portrait-scene="hospital"]');
    for (const [type,file,alt] of [
      ['doctor','hospital-doctor-v3.png','White male doctor with round glasses and a stethoscope at Please Wait General'],
      ['dietician','hospital-dietician.png','Dietician at Please Wait General']
    ]) {
      const image=new Image(192,128);
      image.className='location-employee-portrait';
      image.dataset.employeePortrait='hospital';
      image.dataset.consultationPortrait=type;
      image.alt=alt;
      image.hidden=true;
      image.src=`./location-art/${file}`;
      scene.append(image);
    }
    consultationBubble=document.createElement('section');
    consultationBubble.id='hospital-consultation';
    consultationBubble.hidden=true;
    consultationBubble.setAttribute('aria-label','Hospital consultation');
    consultationBubble.innerHTML=`
      <p id="hospital-consultation-body" tabindex="0"></p>
      <button type="button" class="action cancel" id="hospital-consultation-close" aria-label="Close consultation">×</button>`;
    scene.parentElement.append(consultationBubble);
    consultationBody=$('hospital-consultation-body');
    consultationClose=$('hospital-consultation-close');
    consultationClose.addEventListener('click',dismissHospitalConsultation);
    dialog.addEventListener('close',()=>{
      if (!dialog.open) dismissHospitalConsultation();
    });
    // Inside the hospital, the first click away dismisses the consultation.
    // Building exits remain available while the consultation is open.
    document.addEventListener('click',event=>{
      if (!hospitalConsultation || event.composedPath().includes(consultationBubble)) return;
      if (event.target.closest('#open-phone, #open-job-offers')) return;
      if (!event.composedPath().includes(dialog) || event.target.closest('.location-close')) {
        dismissHospitalConsultation();
        return;
      }
      event.preventDefault();
      event.stopImmediatePropagation();
      dismissHospitalConsultation();
    },true);
  }

  function showHospitalConsultation(type,dialogue,onDismiss) {
    const dialog=$('shop-dialog');
    if (hospitalConsultation || !dialog.open || dialog.dataset.storefront!=='hospital') return false;
    hospitalConsultation={type,onDismiss,origin:document.activeElement};
    dismissLocationGreeting();
    dialog.dataset.consultation=type;
    dialog.querySelector('.location-content').inert=true;
    $('shop-inspector-close').disabled=true;
    consultationBody.textContent=dialogue;
    consultationBody.scrollTop=0;
    consultationBubble.hidden=false;
    consultationClose.focus({preventScroll:true});
    if (onDismiss) render();
    return true;
  }

  function dismissHospitalConsultation() {
    if (!hospitalConsultation) return;
    const {onDismiss,origin}=hospitalConsultation;
    hospitalConsultation=null;
    const dialog=$('shop-dialog');
    const restoreFocus=consultationBubble.contains(document.activeElement);
    delete dialog.dataset.consultation;
    dialog.querySelector('.location-content').inert=false;
    $('shop-inspector-close').disabled=false;
    consultationBubble.hidden=true;
    consultationBody.replaceChildren();
    onDismiss?.();
    if (restoreFocus && dialog.open && !document.querySelector('dialog:modal')) {
      const target=origin.isConnected && dialog.contains(origin)?origin:dialog.querySelector('.location-close');
      target.focus({preventScroll:true});
    }
  }

  function renderLocationScenery(venue) {
    const dialog=$('shop-dialog');
    const physicalVenue=locationPanelMode==='office'?state.current:venue;
    if (physicalVenue && dialog.dataset.physicalVenue!==physicalVenue) dialog.dataset.physicalVenue=physicalVenue;
    else if (!physicalVenue) delete dialog.dataset.physicalVenue;
    const image=dialog.querySelector('.location-scenery');
    const scenery=locationScenery[venue];
    const room=scenery?.interior && state.home===venue ? scenery.interior : null;
    const resident=Boolean(room);
    dialog.toggleAttribute('data-apartment-interior',resident);
    $('shop-rent-controls').hidden=$('shop-belongings').hidden=!resident;
    image.closest('.location-scene-frame').hidden=!scenery;
    if (resident) {
      $('shop-rent-week').textContent=`Next rent: Week ${state.rentDueWeek}`;
    }
    renderHomeProps(dialog,room);
    if (!scenery) {
      delete dialog.dataset.locationScenery;
      return;
    }
    dialog.dataset.locationScenery=venue;
    const occupied=scenery.occupiedSrc && parkHasResident();
    const src=room?.src ?? (occupied ? scenery.occupiedSrc : scenery.src);
    if (image.getAttribute('src')===src) return;
    image.src=src;
    image.alt=room?.alt ?? (occupied ? scenery.occupiedAlt : scenery.alt);
  }

  function showRentInfo(focusPayment=false) {
    if ($('shop-rent-controls').hidden) return;
    const offer=advanceRentOffer();
    if (!offer) return;
    clearShopInspector();
    const contents=document.createElement('div');
    const grace=rentGraceStatus();
    const lines=[
      `Next rent: Week ${state.rentDueWeek}`,
      `Rent arrears: ${money(state.arrears)}`,
      grace?`Eviction deadline: End of Week ${grace.deadline}`:'Eviction deadline: None',
    ];
    const button=document.createElement('button');
    button.type='button';
    button.className='action';
    button.textContent=`Pay Rent · ${money(offer.total)}`;
    button.disabled=state.cash<offer.total;
    if (button.disabled) button.title='Not enough cash for this payment.';
    for (const text of lines) {
      const line=document.createElement('p');
      line.textContent=text;
      contents.append(line);
    }
    button.addEventListener('click',()=>{
      const message=payRentInAdvance();
      if (!message) return;
      render();
      renderShop();
      showRentInfo(true);
    });
    contents.append(button);
    $('shop-inspector').dataset.actionResult='rent-options';
    showShopInspector('Pay Rent',contents);
    (focusPayment && !button.disabled?button:$('shop-inspector-body')).focus({preventScroll:true});
  }

  function openHomeComputerPage(mode) {
    if (mode===locationPanelMode || locationActionBlocked() || !homeComputerPage(mode)) return;
    if (mode==='payments' || mode==='accounts') {
      openBanking(mode);
    } else if (showLocationPanel(mode)) {
      $(mode==='online'?'repository-job-employer':'home-delivery-title').focus({preventScroll:true});
    }
    const nav=$('home-computer-nav');
    if (nav.hidden || $('shop-dialog').dataset.homeComputerBrowser!==mode) return;
    const tools=nav.parentElement;
    const current=nav.querySelector('[aria-current="page"]').getBoundingClientRect();
    const bounds=tools.getBoundingClientRect();
    if (current.left<bounds.left) tools.scrollLeft+=current.left-bounds.left;
    else if (current.right>bounds.right) tools.scrollLeft+=current.right-bounds.right;
  }

  function showHomeComputerOptions() {
    const computer=$('shop-home-computer');
    if (computer.hidden || locationActionBlocked() || !canUseDeliveryComputer()) return;
    if (computer.getAttribute('aria-expanded')==='true') {
      clearShopInspector(true);
      return;
    }
    clearShopInspector();
    const contents=document.createElement('div');
    contents.className='home-computer-options';
    for (const link of $('home-computer-nav').querySelectorAll('[data-home-computer-page]')) {
      const button=document.createElement('button');
      button.type='button';
      button.className='action';
      button.textContent=link.textContent;
      button.addEventListener('click',()=>openHomeComputerPage(link.dataset.homeComputerPage));
      contents.append(button);
    }
    $('shop-inspector').dataset.actionResult='home-computer';
    showShopInspector('Computer',contents);
    computer.setAttribute('aria-expanded','true');
    contents.querySelector('button').focus({preventScroll:true});
  }

  function renderHomeProps(dialog,room) {
    const computer=room && highestOwnedAppliance('computer');
    const tv=room && highestOwnedAppliance('tv');
    const books=room && (state.studied.size || Object.values(shopCatalog).some(items=>items.some(item=>
      (item.category==='Books' || item.id==='dollar-colouring') && state.gear.has(item.id))));
    const computerDirectory=shopProductSpriteDirectories[homeComputerArt[computer?.id]];
    const art={
      computer:computerDirectory && [`${computerDirectory}/${computer.id}.png`,computer.name],
      books:books && ['./location-art/apartment-books.png','Books on the bookshelf'],
      tv:tv && ['./location-art/best-buyish-products/best-tv.png',`${tv.name} on the TV stand`],
    };
    for (const element of dialog.querySelectorAll('[data-home-prop]')) {
      const kind=element.dataset.homeProp;
      const prop=art[kind];
      element.hidden=!prop;
      if (!prop) continue;
      const [src,alt]=prop;
      const [x,y,w]=room.placement[kind];
      element.style.left=`${x}%`;
      element.style.top=`${y}%`;
      element.style.width=`${w}%`;
      const image=kind==='computer'?element.firstElementChild:element;
      if (image.getAttribute('src')!==src) image.src=src;
      if (kind==='computer') {
        element.disabled=!usableAppliance('computer');
        element.setAttribute('aria-label',`Use ${alt}`);
      } else {
        image.alt=alt;
      }
    }
  }

  function recentVenueWorker(venue) {
    if (!venue || !state || state.trip || $('handoff').open) return null;
    // The paid shift keeps its original week after the worker hands off the turn.
    for (let offset=1;offset<players.length;offset++) {
      const player=players[(state.seat-offset+players.length)%players.length];
      const shift=player.jobs.history.at(-1);
      if (shift?.week===state.week && jobById.get(shift.id)?.venue===venue &&
          allJobs.some(job=>job.venue===venue && hiringMarket.get(job.id).owner===player.seat)) return player;
    }
    return null;
  }

  function makeWorkerPortrait() {
    const portrait=document.createElement('div');
    portrait.className='location-working-portrait';
    portrait.setAttribute('role','img');
    portrait.hidden=true;
    return portrait;
  }

  function showWorkerPortrait(portrait,worker,container) {
    portrait.hidden=!worker;
    if (!worker) return;
    if (portrait.parentElement!==container) container.prepend(portrait);
    if (!portrait.firstElementChild || portrait.dataset.appearance!==worker.appearance) {
      portrait.replaceChildren(createVgaPlayerPortrait(worker.appearance));
      portrait.dataset.appearance=worker.appearance??'';
    }
    portrait.setAttribute('aria-label',`${playerDisplayName(worker)} at work`);
  }

  function initLocationEmployeePortrait() {
    const dialog=$('shop-dialog');
    const player=dialog.querySelector('.location-player-portrait');
    const belongingsPortrait=dialog.querySelector('.location-belongings-portrait');
    const rail=player.parentElement;
    const workerPortrait=makeWorkerPortrait();
    const employees=dialog.querySelectorAll('[data-employee-portrait]');
    const scenes=[...dialog.querySelectorAll('[data-portrait-scene]')];
    const defaultPortraits=new Map([...employees].map(image=>[image,image.src]));
    const mouths=dialog.querySelectorAll('[data-employee-mouth]');
    const duration=$('shop-greeting-duration');
    for (let seconds=1;seconds<=60;seconds++) {
      const defaultDuration=seconds===7;
      duration.add(new Option(`${seconds} ${seconds===1?'second':'seconds'}`,String(seconds),defaultDuration,defaultDuration));
    }
    let activeStorefront;
    let greeted=false;

    function showStorefrontPortrait() {
      const storefront=dialog.open ? dialog.dataset.storefront : undefined;
      if (storefront!==activeStorefront) {
        activeStorefront=storefront;
        greeted=false;
        dismissLocationGreeting();
        if (storefront!=='hospital') dismissHospitalConsultation();
        if (storefront!=='employment') dismissOfficeApplicationResult(false);
      }
      const activeScene=scenes.find(scene=>scene.dataset.portraitScene===storefront);
      for (const scene of scenes) {
        scene.hidden=scene!==activeScene;
      }
      const showCostume=storefront==='bare' && dialog.hasAttribute('data-club-costume');
      const consulting=dialog.hasAttribute('data-consultation');
      const belongings=dialog.open && dialog.hasAttribute('data-belongings');
      belongingsPortrait.hidden=!belongings;
      if (belongings) {
        const appearance=vgaAppearances.find(person=>person.id===state.appearance)??vgaAppearances[0];
        if (belongingsPortrait.dataset.appearance!==appearance.id) {
          belongingsPortrait.replaceChildren(createVgaPlayerPortrait(appearance.id));
          belongingsPortrait.dataset.appearance=appearance.id;
        }
        belongingsPortrait.setAttribute('aria-label',`Portrait for ${playerDisplayName(state)}: ${appearance.name}`);
      }
      const closedWarehouse=dialog.hasAttribute('data-warehouse-closed');
      const worker=dialog.open && !closedWarehouse && !belongings && !showCostume && !consulting?recentVenueWorker(dialog.dataset.physicalVenue):null;
      showWorkerPortrait(workerPortrait,worker,activeScene??rail);
      let employeeVisible=false;
      let defaultEmployeeVisible=false;
      for (const image of employees) {
        const visible=!closedWarehouse && !worker && image.dataset.employeePortrait===storefront &&
          (image.dataset.consultationPortrait??'')===(dialog.dataset.consultation??'') &&
          image.complete && image.naturalWidth>0;
        image.hidden=!visible;
        employeeVisible||=visible;
        defaultEmployeeVisible||=visible && !image.dataset.consultationPortrait &&
          image.currentSrc===defaultPortraits.get(image) && image.src===image.currentSrc;
      }
      for (const mouth of mouths) mouth.hidden=!defaultEmployeeVisible || mouth.dataset.employeeMouth!==storefront;
      player.hidden=belongings || (storefront==='bare'?!showCostume:Boolean(worker || activeScene || employeeVisible));
      const lines=locationGreetings[storefront];
      if (storefront==='library' && dialog.hasAttribute('data-repository-computer')) {
        greeted=true;
        dismissLocationGreeting();
      } else if (closedWarehouse || worker || !lines?.length || (!employeeVisible && !activeScene)) {
        if (!dialog.hasAttribute('data-purchase-quip')) dismissLocationGreeting();
      } else if (employeeVisible && !greeted && !hospitalConsultation && $('office-application-result').hidden &&
          !dialog.hasAttribute('data-purchase-quip')) {
        greeted=true;
        const index=lines.length===1?0:Math.floor(Math.random()*lines.length);
        const line=lines[index];
        showLocationSpeech(typeof line==='function'?line():line);
      }
    }

    const portraitSourceObserver=new MutationObserver(showStorefrontPortrait);
    for (const image of employees) {
      image.addEventListener('load',showStorefrontPortrait);
      image.addEventListener('error',showStorefrontPortrait);
      portraitSourceObserver.observe(image,{attributeFilter:['src','srcset']});
    }
    const observer=new MutationObserver(changes=>{
      if (changes.some(change=>change.attributeName==='open' && change.oldValue===null)) {
        greeted=false;
        dismissLocationGreeting();
      }
      showStorefrontPortrait();
    });
    observer.observe(dialog,{attributeFilter:['open','data-storefront','data-physical-venue','data-club-costume','data-consultation','data-belongings','data-repository-computer','data-warehouse-closed'],attributeOldValue:true});
    dialog.addEventListener('close',()=>{
      if (!dialog.open) dialog.removeAttribute('data-club-costume');
    });
    dialog.addEventListener('click',dismissLocationGreeting);
    $('office-application-close').addEventListener('click',()=>dismissOfficeApplicationResult());
    showStorefrontPortrait();
  }

  function initLocationProductPreview() {
    const dialog=$('shop-dialog');
    const canvas=dialog.querySelector('.location-product-preview');
    const items=$('shop-items');
    const inspector=$('shop-inspector');
    const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
    const garbageCan={id:'garbage-can',name:'Garbage can'};
    const productArt=new Map([
      [basicPhoneItem.id,{...basicPhoneItem,spritePath:'./location-art/starter-products/basic-phone.png'}],
      [apartmentFridge.id,{...apartmentFridge,spritePath:'./location-art/starter-products/starter-fridge.png'}],
    ]);
    for (const [store,catalog] of Object.entries(shopCatalog)) {
      const directory=shopProductSpriteDirectories[store];
      for (const item of catalog) {
        if (productArt.get(item.id)?.spritePath) continue;
        productArt.set(item.id,{...item,spritePath:directory && `${directory}/${item.id}.png`});
      }
    }
    for (const costume of clubCostumes) {
      productArt.set(costume.id,{...costume,spritePath:`${shopProductSpriteDirectories.threads}/${costume.id}.png`});
    }
    let rotationTimer;
    let displayedVenue;

    function updatePreview(advance=false) {
      clearTimeout(rotationTimer);
      const garbage=dialog.open && inspector.dataset.actionResult==='garbage';
      const venue=dialog.open && !garbage ? dialog.dataset.storefront : null;
      const belongings=dialog.open && !garbage && dialog.hasAttribute('data-belongings');
      const delivery=dialog.open && !garbage && dialog.dataset.homeComputerBrowser==='delivery';
      let products=[];
      if (belongings) {
        products=[...items.querySelectorAll('[data-belonging]')].map(card=>{
          const id=card.dataset.belonging;
          const storedId=card.dataset.belongingProduct??id;
          const kind=card.dataset.belongingCategory==='Books'?'book':'gear';
          return {kind,...productArt.get(storedId),id,name:card.querySelector('h3').textContent};
        });
      } else if (venue==='cinema') {
        products=Array.from(items.querySelectorAll('[data-details-item]'),toggle=>toggle.dataset.moviePoster
          ? {id:toggle.dataset.detailsItem,name:toggle.textContent,poster:toggle.dataset.moviePoster}
          : productArt.get(toggle.dataset.detailsItem)).filter(Boolean);
      } else if (venue==='pawn') {
        products=[...items.querySelectorAll('[data-details-item][data-product-id]')].map(toggle=>({
          ...productArt.get(toggle.dataset.productId),id:toggle.dataset.detailsItem,model:toggle.dataset.productId
        }));
      } else if (delivery) {
        products=Array.from(items.querySelectorAll('[data-details-item]'),toggle=>productArt.get(toggle.dataset.detailsItem)).filter(Boolean);
      } else if (venue && dialog.hasAttribute('data-retail')) {
        const visibleIds=new Set([...items.querySelectorAll('[data-details-item]')].map(toggle=>toggle.dataset.detailsItem));
        products=availableCatalog(venue).filter(product=>visibleIds.has(product.id));
      }
      const selectedId=inspector.dataset.item;
      const selected=products.find(product=>product.id===selectedId);
      const purchasedId=dialog.dataset.purchasedItem;
      const purchased=products.find(product=>product.id===purchasedId) ??
        (delivery || venue==='pawn' || (venue && dialog.hasAttribute('data-retail')) ? productArt.get(purchasedId) : null);
      const posters=venue==='cinema'?products.filter(product=>product.poster):[];
      const rotation=posters.length?posters:products;
      const index=rotation.findIndex(product=>product.id===canvas.dataset.item);
      const next=advance && index>=0 ? (index+1)%rotation.length : Math.max(index,0);
      const product=garbage?garbageCan:purchased??selected??rotation[next];
      canvas.hidden=!product;
      if (!product) {
        if (canvas.dataset.item) canvas.getContext('2d').clearRect(0,0,canvas.width,canvas.height);
        delete canvas.dataset.item;
        canvas.removeAttribute('aria-label');
        displayedVenue=null;
        return;
      }

      const previewVenue=garbage?'garbage-result':belongings?'belongings':delivery?'delivery':product.poster?`${venue}/${product.poster}`:venue;
      if (displayedVenue!==previewVenue || canvas.dataset.item!==product.id) {
        displayedVenue=previewVenue;
        canvas.dataset.item=product.id;
        canvas.setAttribute('aria-label',product.poster?`Movie poster for ${product.name}`:product.name);
        const storeArt=shopProductSpriteDirectories[venue];
        const largeArt=garbage || belongings || delivery || product.poster || Boolean(storeArt);
        const previewWidth=product.poster?88:largeArt?192:32;
        if (canvas.width!==previewWidth) {
          canvas.width=previewWidth;
          canvas.height=largeArt?128:32;
        }
        if (garbage || product.poster) canvas.getContext('2d').clearRect(0,0,canvas.width,canvas.height);
        else paintVgaProductGlyph(canvas,product);
        const spritePath=garbage?'./location-art/garbage-can.png'
          :belongings || delivery?product.spritePath
          :product.poster?`./location-art/cinemeh-posters/${product.poster}.png`
          :storeArt && `${storeArt}/${product.model??product.id}.png`;
        if (spritePath) {
          const art=new Image();
          art.addEventListener('load',()=>{
            const garbageOpen=inspector.dataset.actionResult==='garbage';
            if (!dialog.open || garbageOpen!==garbage || displayedVenue!==previewVenue || canvas.dataset.item!==product.id) return;
            if (delivery ? dialog.dataset.homeComputerBrowser!=='delivery'
              : belongings ? !dialog.hasAttribute('data-belongings') : !garbage && dialog.dataset.storefront!==venue) return;
            const context=canvas.getContext('2d');
            context.clearRect(0,0,canvas.width,canvas.height);
            context.drawImage(art,(canvas.width-art.width)/2,(canvas.height-art.height)/2);
          },{once:true});
          art.src=spritePath;
        }
      }

      if (!purchased && !selected && rotation.length>1 && !reducedMotion.matches) {
        rotationTimer=setTimeout(()=>updatePreview(true),2400);
      }
    }

    const observer=new MutationObserver(()=>updatePreview());
    observer.observe(dialog,{attributeFilter:['open','data-retail','data-storefront','data-belongings','data-home-computer-browser','data-purchased-item']});
    observer.observe(inspector,{attributeFilter:['data-item','data-action-result']});
    observer.observe(items,{childList:true});
    reducedMotion.addEventListener('change',()=>updatePreview());
  }

  function interfaceBounds(id) {
    const layout=districtLayouts[id];
    if (!layout) return defaultReviewCenter;
    const [width,height]=geometry[id].size;
    const [x,y,side]=layout.square;
    return [(x-side/2)/width*100,(y-side/2)/height*100,side/width*100,side/height*100];
  }

  function mapY(id,y) {
    const layout=districtLayouts[id];
    if (!layout?.trim) return y;
    const [,height]=geometry[id].size;
    const [top,bottom]=layout.trim;
    const [start,end]=layout.stretch;
    const row=y*height/100;
    const expansion=Math.min(1,Math.max(0,(row-start)/(end-start)));
    return (row-top+(top+bottom)*expansion)/height*100;
  }

  function parkHasResident() {
    return players.some(player=>player.home===housingRules.parkHome);
  }

  function placeParkDecor(parent,id) {
    const decor=westEndParkDecor[id];
    if (!decor) return null;
    const [width,height]=geometry[id].size;
    let tent;
    for (const [kind,[x,y,w,h]] of Object.entries(decor)) {
      const image=document.createElement('img');
      const top=mapY(id,y/height*100);
      image.className=`west-end-park-decoration west-end-park-${kind}`;
      image.alt='';
      image.src=`./location-art/west-end-park-${kind}.png`;
      image.style.left=`${x/width*100}%`;
      image.style.top=`${top}%`;
      image.style.width=`${w/width*100}%`;
      image.style.height=`${mapY(id,(y+h)/height*100)-top}%`;
      parent.insertBefore(image,parent===minimap ? miniCanvas : null);
      if (kind==='tent') {
        tent=image;
        tent.hidden=!parkHasResident();
      }
    }
    return tent;
  }

  function showDistrictArt(id) {
    const {terrain,lots,size:[width,height],sprites={}}=geometry[id];
    const replacement=id!=='city' && Object.hasOwn(backgroundLayouts,id);
    const background=replacement ? '' : `url(${terrain ? artDirectory+terrain : artPath(id)})`;
    districtBackground.hidden=!replacement;
    districtBackground.style.backgroundImage=replacement ? `url(${artDirectory}district-backgrounds/${id}.png?v=cleared-roadside-trees)` : '';
    const layout=districtLayouts[id];
    const rows=layout?.trim
      ? [layout.trim[0],...layout.stretch,height-layout.trim[1]]
      : [0,height];
    mapWorld.style.backgroundImage=background;
    const shadows=[];
    function groundShadow(sprite,left,ground,width) {
      if (/-park\.png(?:\?|$)/.test(sprite)) return;
      const shadow=document.createElement('span');
      shadow.className='district-building-shadow';
      shadow.style.left=`${left+width*.5}%`;
      shadow.style.top=`${ground-width*.045}%`;
      shadow.style.width=`${width*1.04}%`;
      shadow.style.height=`${width*.16}%`;
      shadows.push(shadow);
    }
    function spriteImage(src,left,top,spriteWidth,spriteHeight) {
      const image=document.createElement('img');
      image.alt='';
      image.src=artDirectory+src.replace(/^sprites\//,'blended-sprites/');
      image.style.left=`${left}%`;
      image.style.top=`${top}%`;
      image.style.width=`${spriteWidth}%`;
      image.style.height=`${spriteHeight}%`;
      return image;
    }
    const scenery=Object.values(sprites).flatMap(({sprite,bounds:[x,y,w,h],sign})=>{
      groundShadow(sprite,x/width*100,mapY(id,(y+h)/height*100),w/width*100);
      const images=[];
      for (let index=0;index<rows.length-1;index++) {
        const sourceTop=rows[index];
        const sourceBottom=rows[index+1];
        const visibleTop=Math.max(sourceTop,y);
        const visibleBottom=Math.min(sourceBottom,y+h);
        if (visibleTop>=visibleBottom) continue;
        const top=mapY(id,sourceTop/height*100);
        const bottom=mapY(id,sourceBottom/height*100);
        const scale=(bottom-top)/(sourceBottom-sourceTop);
        const image=spriteImage(sprite,x/width*100,top+(y-sourceTop)*scale,w/width*100,h*scale);
        if (visibleTop!==y || visibleBottom!==y+h) {
          // Use this strip's scale across the full sprite, then reveal only the
          // pixels that belong to this strip when a sprite straddles a seam.
          image.style.clipPath=`inset(${(visibleTop-y)/h*100}% 0 ${(y+h-visibleBottom)/h*100}% 0)`;
        }
        images.push(image);
      }
      if (sign) {
        const [signX,signY,signWidth,signHeight]=sign.box;
        const label=document.createElement('span');
        const top=mapY(id,(y+h*signY)/height*100);
        const labelWidth=w*signWidth/width*100;
        label.className='district-storefront-sign';
        label.textContent=sign.text;
        label.style.left=`${(x+w*signX)/width*100}%`;
        label.style.top=`${top}%`;
        label.style.width=`${labelWidth}%`;
        label.style.height=`${mapY(id,(y+h*(signY+signHeight))/height*100)-top}%`;
        label.style.fontSize=`${labelWidth*.9/6.37}cqw`;
        images.push(label);
      }
      return images;
    });
    const industrial=Object.values(lots).filter(lot=>lot.sprite).map(lot=>{
      const [x,y]=lot.center;
      const top=mapY(id,y-lot.height/2);
      const ground=mapY(id,y+lot.height/2);
      groundShadow(lot.sprite,x-lot.width/2,ground,lot.width);
      return spriteImage(lot.sprite,x-lot.width/2,top,lot.width,ground-top);
    });
    buildingSprites.replaceChildren(...shadows,...scenery,...industrial);
    boardParkTent=placeParkDecor(buildingSprites,id);
    const trimTerrain=background && layout?.trim;
    for (const strip of artStrips) strip.hidden=!trimTerrain;
    if (!trimTerrain) return;

    for (const [index,strip] of artStrips.entries()) {
      const sourceTop=rows[index];
      const sourceBottom=rows[index+1];
      const sourceHeight=sourceBottom-sourceTop;
      strip.style.top=`${mapY(id,sourceTop/height*100)}%`;
      strip.style.bottom=`${100-mapY(id,sourceBottom/height*100)}%`;
      strip.style.backgroundImage=background;
      strip.style.backgroundSize=`100% ${height/sourceHeight*100}%`;
      strip.style.backgroundPosition=`0 ${sourceTop/(height-sourceHeight)*100}%`;
    }
  }

  function showBoard(id) {
    boardView=id;
    const city=id==='city';
    const {lots,size:[width,height]}=geometry[id];
    const [left,top,reviewWidth,reviewHeight]=interfaceBounds(id);
    atlas.dataset.vgaView=id;
    atlas.dataset.zoomed='false';
    showDistrictArt(id);
    mapWorld.style.setProperty('--map-ratio',width/height);
    mapWorld.style.setProperty('--map-aspect',`${width} / ${height}`);
    for (const panel of [review,venueCenter]) {
      panel.classList.toggle('is-square',!city);
      panel.style.setProperty('--review-left',`${left}%`);
      panel.style.setProperty('--review-top',`${top}%`);
      panel.style.setProperty('--review-width',`${reviewWidth}%`);
      panel.style.setProperty('--review-height',`${reviewHeight}%`);
    }
    $('board-title').textContent=city?'City Map':districts.find(district=>district.id===id).name;
    atlas.setAttribute('aria-label',`${$('board-title').textContent} with ${Object.keys(lots).length} venues`);
    $('district-labels').hidden=!city;
    $('vga-district-view').value=id;
    $('overview').setAttribute('aria-pressed',String(city));
    $('map-city').setAttribute('aria-pressed',String(city));
    for (const [district,button] of districtFocus) button.setAttribute('aria-pressed',String(district===id));
    for (const [venue,button] of buttons) {
      const lot=lots[venue];
      button.hidden=!lot;
      if (!lot) continue;
      const [x,y]=lot.center;
      const top=mapY(id,y-lot.height/2);
      const bottom=mapY(id,y+lot.height/2);
      button.style.setProperty('--x',`${x}%`);
      button.style.setProperty('--stop-map-x',`${x}cqw`);
      button.style.setProperty('--y',`${(top+bottom)/2}%`);
      button.style.setProperty('--lot-width',`${lot.width}%`);
      button.style.setProperty('--lot-height',`${bottom-top}%`);
    }
    renderDistrictLinks(id);
    renderVenueCenter($('handoff').open);
  }

  function setView(next) {
    const id=next==='player' ? stops.get(state.current).district : Object.hasOwn(geometry,next) ? next : 'city';
    if (state?.trip) {
      showBoard(id);
      draw(state.trip.route.path);
      paintActiveTrip(state.trip);
      return;
    }
    if (id!==boardView) {
      if (finishVenueWeekOnExit()) return;
      shownVenue=null;
      closeShop();
      closeBanking();
    }
    const wasReviewOpen=dismissReview();
    if (wasReviewOpen) state.pendingFare=null;
    showBoard(id);
    if (!state) return;
    if (wasReviewOpen) render();
    else {
      draw(quote(state.selected).route?.path ?? []);
      const [x,y]=point(state.current);
      paintPawn(x,y,'idle',0,[state.current]);
    }
  }

  function placeCenterPanels() {
    const focused=[review,venueCenter].some(panel=>panel.contains(document.activeElement)) ? document.activeElement : null;
    for (const panel of [review,venueCenter]) panel.classList.toggle('is-sheet',narrowReview.matches);
    if (narrowReview.matches) atlas.after(review,venueCenter);
    else mapWorld.append(review,venueCenter);
    focused?.focus({preventScroll:true});
  }

  function renderVenueCenter(waiting) {
    if (shownVenue && (shownVenue.player!==state || shownVenue.week!==state.week || shownVenue.venue!==state.current)) {
      shownVenue=null;
    }
    const available=state && !waiting && state.startedWeek===state.week && !state.trip && !state.pendingFare &&
      boardView===stops.get(state.current).district && (!$('relax').hidden || !$('venue-actions').hidden);
    venueCenter.hidden=!available || !shownVenue;
    $('vga-open-venue').hidden=!available || Boolean(shownVenue);
    if (available) $('vga-venue-title').textContent=fullName(state.current);
  }

  function dismissVenueCenter() {
    shownVenue=null;
    renderVenueCenter(false);
  }

  function renderMapPlayer() {
    const portrait=$('map-player-portrait');
    if (!portrait.firstElementChild || portrait.dataset.appearance!==state.appearance) {
      portrait.replaceChildren(createVgaPlayerPortrait(state.appearance));
      portrait.dataset.appearance=state.appearance;
    }
    const name=$('map-player-name');
    name.textContent=playerDisplayName(state);
    name.title=name.textContent;
  }

  function renderEmployment(waiting) {
    $('vga-employment').hidden=waiting;
    const jobs=waiting ? [] : allJobs.filter(job=>ownsJob(job.id));
    const positions=$('vga-positions');
    $('vga-no-employer').hidden=jobs.length>0;
    positions.hidden=!jobs.length;
    positions.replaceChildren(...jobs.map(job=>{
      const position=document.createElement('li');
      const employer=document.createElement('strong');
      const details=document.createElement('span');
      employer.textContent=fullName(job.venue);
      details.textContent=`${job.title} · ${hourlyWage(job)}`;
      position.append(employer,details);
      return position;
    }));
  }

  function openReview() {
    if (!review.contains(document.activeElement)) reviewOrigin=document.activeElement;
    if (!review.hidden) return;
    for (const {control,target,before} of movedControls) target.insertBefore(control,before);
    review.hidden=false;
  }

  function focusReview() {
    ($('travel').disabled ? $('cancel-trip') : $('travel')).focus({preventScroll:!narrowReview.matches});
  }

  function dismissReview(restoreFocus=false) {
    if (review.hidden) return false;
    review.hidden=true;
    for (const {control,parent} of movedControls) parent.after(control);
    if (restoreFocus) {
      const fallback=buttons.get(state.selected);
      const origin=reviewOrigin && reviewOrigin!==document.body && !reviewOrigin.hidden ? reviewOrigin
        : fallback && !fallback.hidden ? fallback : $('overview');
      origin.focus({preventScroll:!narrowReview.matches});
    }
    reviewOrigin=null;
    return true;
  }

  function beginTrip(path) {
    dismissReview();
    const from=stops.get(state.current).district;
    const to=stops.get(state.trip.destination).district;
    const {points,paths}=geometry[from];
    const local=from===to && path.every((id,index)=>Object.hasOwn(points,id) &&
      (index===0 || Object.hasOwn(paths,edgeId(path[index-1],id))));
    showBoard(local?from:'city');
  }

  function roadOnArt(canvas,id,view) {
    return geometry[view].paths[id]?.map(([x,y])=>[x*canvas.width/100,mapY(view,y)*canvas.height/100]);
  }

  function stroke(context,a,b,color,width,dash=[]) {
    if (!a || !b) return;
    context.strokeStyle=color;
    context.lineWidth=width;
    context.setLineDash(dash);
    context.beginPath();
    context.moveTo(...a);
    context.lineTo(...b);
    context.stroke();
  }

  function draw(path) {
    const hideTent=!parkHasResident();
    if (boardParkTent) boardParkTent.hidden=hideTent;
    minimapParkTent.hidden=hideTent;
    const [width,height]=geometry[boardView].size;
    if (board.width!==width || board.height!==height) {
      board.width=width;
      board.height=height;
    }
    ctx.clearRect(0,0,width,height);
    ctx.lineCap='round';
    ctx.lineJoin='round';
    for (let index=1;index<path.length;index++) {
      const segment=roadOnArt(board,edgeId(path[index-1],path[index]),boardView);
      if (!segment) continue;
      const [a,b]=segment;
      const city=boardView==='city';
      stroke(ctx,a,b,'#323044',city?7:10);
      stroke(ctx,a,b,'#9aefd3',city?3:5);
    }
    placeRoadProtesters(drawClosures(ctx,board,boardView,boardView==='city'?4:6),workplaceProtestVenue());
  }

  function drawClosures(context,canvas,id,width) {
    const protestRoads=scenes[state.scene].closed;
    let protestPosition;
    for (const road of activeRoadClosures(state.scene)) {
      const segment=roadOnArt(canvas,road,id);
      if (!segment) continue;
      const [a,b]=segment;
      const [stripeStart,stripeEnd]=roadClosureStripe(road,segment);
      context.save();
      context.lineCap='butt';
      stroke(context,stripeStart,stripeEnd,'#452635',width+3);
      stroke(context,stripeStart,stripeEnd,'#fa7965',width,[width,width]);
      context.restore();
      const [x,y]=a.map((value,index)=>(value+b[index])/2);
      stroke(context,[x-width,y-width],[x+width,y+width],'#ffe0bd',Math.max(1,width/2));
      stroke(context,[x-width,y+width],[x+width,y-width],'#ffe0bd',Math.max(1,width/2));
      if (protestRoads.includes(road)) {
        // The city warehouse's CLOSED badge occupies the space above this road.
        const belowMarker=id==='city' && state.scene==='picket';
        const markerEdge=y+(belowMarker?width:-width);
        protestPosition=[x/canvas.width*100,markerEdge/canvas.height*100,belowMarker];
      }
    }
    context.setLineDash([]);
    return protestPosition;
  }

  function drawMinimap() {
    miniContext.clearRect(0,0,miniCanvas.width,miniCanvas.height);
    drawClosures(miniContext,miniCanvas,'city',2);
    $('mini-window').hidden=true;
  }

  function positionPawn(pawn,[a,b,fraction]=[]) {
    const {lots,points}=geometry[boardView];
    const from=state.trip || lots[a] ? points[a] : null;
    const next=points[b];
    pawn.hidden=!from;
    if (!from) return;
    const [x,y]=next ? from.map((value,index)=>value+(next[index]-value)*fraction) : from;
    pawn.style.left=`${x}%`;
    pawn.style.top=`${mapY(boardView,y)}%`;
  }

  function paintTravelPortrait(pawn,mode,frame,[a,b,fraction]=[],elapsed=0) {
    const {appearance,trip}=state;
    const outfit=!trip && state.current==='bare' && hasClubJob()?selectedClubCostume()?.id:undefined;
    const art={appearance,outfit,mode,frame,elapsed,vehicle:trip?.vehicle};
    const portrait=$('activity-icon');
    portrait.dataset.mode=mode;
    paintVgaPortrait(portrait,art);
    if (!trip) {
      for (const canvas of locationPortraits) {
        canvas.getContext('2d').drawImage(portrait,0,0);
        canvas.setAttribute('aria-label',portrait.getAttribute('aria-label'));
      }
    }
    paintVgaPortrait(pawn,{...art,scene:false});
    const marker=$('mini-pawn');
    const start=geometry.city.points[a];
    const end=geometry.city.points[b];
    marker.hidden=!start;
    if (!start) return;
    const [x,y]=end ? start.map((value,index)=>value+(end[index]-value)*fraction) : start;
    marker.style.left=`${x}%`;
    marker.style.top=`${y}%`;
    marker.dataset.mode=mode;
    const context=marker.getContext('2d');
    context.clearRect(0,0,marker.width,marker.height);
    context.drawImage(pawn,0,0);
  }

  return {init,setView,districtTitle,renderEmployment,renderVenueCenter,renderMapPlayer,renderLocationScenery,openReview,focusReview,dismissReview,
    beginTrip,draw,drawMinimap,positionPawn,paintTravelPortrait,dismissLocationGreeting,showPurchaseQuip,showClubDance,showHospitalConsultation,showOfficeApplicationResult,
    hospitalConsultationOpen:()=>Boolean(hospitalConsultation)};
}
