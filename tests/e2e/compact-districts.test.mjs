import assert from 'node:assert/strict';
import test from 'node:test';
import city from '../../apps/web/city-grid.json' with {type:'json'};
import atlas from '../../apps/web/districts-grid.json' with {type:'json'};
import {gridRoads} from '../../packages/game-core/grid.ts';
import {travelQuote} from '../../packages/game-core/index.ts';
import {browserDiagnostics,openBrowser,screenshot} from './browser.mjs';

const home = process.env.FASTLANE_WEB_URL ?? process.env.FASTLANE_LAN_URL ?? 'http://127.0.0.1:5173/';
const button = (root,name)=>root.getByRole('button',{name,exact:true});
const sizes = [[320,568],[390,695],[390,844],[430,932],[1366,768]];
const counts = {west:5,main:7,campus:7,night:4,retail:6,industry:5};
// Walk every directed exit once, including both parallel north-south roads.
const circuit = ['west','main','campus','main','night','main','retail','industry',
  'night','industry','retail','main','night','main','west'];

const edgeId = (a,b)=>[a,b].sort().join(':');
const edges = new Map(gridRoads.map(road=>[road.id,road]));
function walk(location,destination,closed=[]) {
  const seat = {location,phase:'playing',minutes:3600,cash:200,version:1};
  return travelQuote(seat,{closed,grid:true},destination,'walk');
}

test('Main Street and South End cross streets run all the way between outer roads',()=>{
  for (const [district,upper,lower] of [
    ['main',['main-mw','threads','news','main-me'],['main-sw','cinema','bank','main-se']],
    ['night',['south-mw','south-market','bare','south-me'],['south-sw','employment','casino','south-se']],
  ]) {
    const {points} = atlas[district];
    for (const row of [upper,lower]) {
      for (const [i,b] of row.slice(1).entries()) {
        const a = row[i];
        assert(edges.has(edgeId(a,b)),edgeId(a,b));
        assert(points[a][0]<points[b][0] && points[a][1]===points[b][1],edgeId(a,b));
      }
      const [,left,right] = row;
      for (const [a,b] of [[left,right],[right,left]]) {
        assert.deepEqual(walk(a,b).nodes,[a,b]);
        assert(walk(a,b,[edgeId(a,b)]).nodes.length>2,'The closure should force an outer-road detour');
      }
    }
    for (const side of [0,3]) {
      const a = upper[side], b = lower[side];
      assert.equal(points[a][0],points[b][0]);
      assert(points[a][1]<points[b][1] && edges.has(edgeId(a,b)),edgeId(a,b));
    }
    for (const a of upper.slice(1,-1)) for (const b of lower.slice(1,-1)) {
      assert(!edges.has(edgeId(a,b)),'Unexpected inner shortcut '+edgeId(a,b));
    }
  }
});

test('Every grid road is drawn, crossings are real junctions and all stops face their doors',()=>{
  const drawn = new Set();
  for (const {points,lots,paths} of Object.values(atlas)) {
    for (const [id,[x,center,,height]] of Object.entries(lots)) {
      assert.equal(city.lots[id][0],city.points[id][0],id+' on city map');
      const gap = points[id][1]-center-height/2;
      assert.equal(points[id][0],x,id);
      assert(gap>0 && gap<3,id+' should face its own road stop');
    }
    const segments = [];
    for (const {a,b,id} of gridRoads) {
      if (!points[a] || !points[b]) continue;
      drawn.add(id);
      assert.deepEqual(paths?.[id] ?? [],[],id);
      const [x,y] = points[a], [u,v] = points[b];
      const [cx,cy] = city.points[a], [cu,cv] = city.points[b];
      assert.deepEqual([Math.sign(u-x),Math.sign(v-y)],[Math.sign(cu-cx),Math.sign(cv-cy)],
        id+' must run in the same direction on the district and city maps');
      assert((x===u)!==(y===v),id);
      const l = Math.min(x,u), r = Math.max(x,u), t = Math.min(y,v), bottom = Math.max(y,v);
      for (const other of segments) {
        const dx = Math.min(r,other.r)-Math.max(l,other.l);
        const dy = Math.min(bottom,other.bottom)-Math.max(t,other.t);
        if (dx<0 || dy<0) continue;
        assert(dx===0 && dy===0 && (other.nodes.includes(a) || other.nodes.includes(b)),
          id+' overlaps or crosses '+other.id+' without a junction');
      }
      segments.push({id,nodes:[a,b],l,r,t,bottom});
    }
  }
  assert.equal(edges.size,gridRoads.length);
  assert.deepEqual(drawn,new Set(edges.keys()));
});

test('City and TV routes clear the buildings and keep aggregate walking cost within one percent',()=>{
  for (const {a,b,id} of gridRoads) {
    const [x,y]=city.points[a], [u,v]=city.points[b];
    assert((x===u)!==(y===v),id);
    for (const {sprite,box:[l,t,w,h]} of city.pieces) {
      assert(Math.min(x,u)>=l+w || Math.max(x,u)<=l || Math.min(y,v)>=t+h || Math.max(y,v)<=t,
        id+' crosses '+sprite);
    }
  }
  const venues=Object.keys(city.lots);
  assert.equal(venues.length,34);
  let previous=0,current=0;
  for (const [i,location] of venues.entries()) for (const to of venues.slice(i+1)) {
    const seat={location,phase:'playing',minutes:3600,cash:200,version:1};
    const before=travelQuote(seat,{closed:[]},to,'walk').ticks;
    const after=walk(location,to).ticks;
    assert(Math.abs(after-before)<=3,location+' to '+to);
    previous+=before;
    current+=after;
  }
  assert(Math.abs(current/previous-1)<.01);
});

test('Walks between every pair of grid venues are reversible and avoid closed roads',()=>{
  const venues = Object.values(atlas).flatMap(frame=>Object.keys(frame.lots));
  assert.equal(new Set(venues).size,34);
  const checked = new Set();
  const isolated = [];
  for (const [index,from] of venues.entries()) for (const to of venues.slice(index+1)) {
    const trip = walk(from,to);
    assert.equal(trip.ticks,walk(to,from).ticks,from+' to '+to);
    for (const [i,b] of trip.nodes.slice(1).entries()) {
      const id = edgeId(trip.nodes[i],b);
      assert.equal(edges.get(id)?.ticks,trip.weights[i],id);
      if (checked.has(id)) continue;
      checked.add(id);
      const alternative = walk(from,to,[id]);
      if (!alternative) {
        isolated.push(id);
        continue;
      }
      assert(alternative.nodes.slice(1).every((node,k)=>edgeId(alternative.nodes[k],node)!==id),id);
    }
  }
  assert.deepEqual(checked,new Set(edges.keys()));
  assert.deepEqual(isolated.sort(),['campus-bottom:main-campus','industry-lower-east:warehouse','ring-west:west-ne']);
});

async function start(browser,width,height,picket=false) {
  const page = await browser.newPage({viewport:{width,height},hasTouch:width<height,
    isMobile:width<height,reducedMotion:'reduce'});
  page.setDefaultTimeout(5000);
  const {errors} = browserDiagnostics(page);
  await page.goto(home);
  await button(page,'Play on one screen').click();
  assert.equal(await page.locator('select[name=gameVersion]').inputValue(),'2.4');
  if (picket) {
    await button(page,'Demo event').tap();
    await button(page.getByRole('dialog',{name:'Demo event'}),'Picket').tap();
  }
  await button(page,'Start game').click();
  await button(page,'Ready').click();
  if (width>height) await page.getByRole('combobox',{name:'Map view'}).selectOption('west');
  await page.locator('html[data-release="2.4"] .map-frame[data-map=west]').waitFor();
  await page.evaluate(()=>document.fonts.ready);
  return {page,errors};
}

async function hitCenter(page,target,touch) {
  const r = await target.boundingBox();
  const x = r.x+r.width/2, y = r.y+r.height/2;
  if (touch) await page.touchscreen.tap(x,y);
  else await page.mouse.click(x,y);
}

async function tapLots(page,frame) {
  for (const lot of await frame.locator('.destination').all()) {
    const name = await lot.getAttribute('aria-label');
    const here = await lot.getAttribute('data-go') === 'slum';
    await hitCenter(page,lot,true);
    if (here) {
      await button(page,'Close venue').tap();
    } else {
      const review = page.getByRole('dialog',{name:'Travel review'});
      await review.getByRole('heading',{name:'Travel to '+name,exact:true}).waitFor();
      await button(review,'Cancel').tap();
      await review.waitFor({state:'hidden'});
    }
  }
}

async function layout(frame) {
  return frame.evaluate(async el=>{
    const images = [...el.querySelectorAll('.building-art')];
    await Promise.all(images.map(img=>img.decode()));
    const missed = [...el.querySelectorAll('.destination,.district-sign')].filter(node=>{
      const {x,y,width,height} = node.getBoundingClientRect();
      return !node.contains(document.elementFromPoint(x+width/2,y+height/2));
    }).map(node=>node.ariaLabel);
    const map = el.getBoundingClientRect();
    const art = images.map(img=>{
      const r = img.getBoundingClientRect();
      return {ratio:r.width/r.height,x:(r.left+r.width/2-map.left)/map.width,
        base:(r.bottom-map.top)/map.height};
    });
    return {missed,art,exits:[...el.querySelectorAll('.district-sign')].map(sign=>sign.dataset.camera)};
  });
}

test('V2.4 storefronts and reciprocal road signs are reachable at Fit', {timeout:120000},async()=>{
  const browser = await openBrowser();
  try {
    const failures = [];
    for (const [width,height] of sizes) {
      const {page,errors} = await start(browser,width,height);
      const visited = new Set();
      const traversals = new Map();
      for (const [i,map] of circuit.slice(0,-1).entries()) {
        const next = circuit[i+1];
        const frame = page.locator('.map-frame[data-map="'+map+'"]');
        await frame.waitFor();
        if (!visited.has(map)) {
          const label = width+'x'+height+'-'+map;
          const {missed,art,exits} = await layout(frame);
          assert.equal(art.length,counts[map],label);
          for (const [k,{ratio,x,base}] of art.entries()) {
            const {sprite,box} = atlas[map].pieces[k];
            // Portrait scaling preserves the bottom center, even on a short screen.
            const door = [(box[0]+box[2]/2)/100,(box[1]+box[3])/100];
            if (Math.hypot(x-door[0],base-door[1])>.005) failures.push([label,sprite,'wrong grid position',x,base,door]);
            if (Math.abs(ratio*box[3]/box[2]-1)>.02) failures.push([label,sprite,ratio,box[2]/box[3]]);
          }
          assert.equal(await frame.locator('.destination').count(),counts[map],label);
          assert.deepEqual(exits.sort(),circuit.slice(1).filter((_,index)=>circuit[index]===map).sort(),label);
          if (missed.length) failures.push([label,missed]);
          await screenshot(page,'compact-'+label+'.png');
          if (height===844 && !missed.length) await tapLots(page,frame);
          visited.add(map);
        }
        const key = map+'-'+next;
        const index = traversals.get(key) ?? 0;
        traversals.set(key,index+1);
        await hitCenter(page,frame.locator('.district-sign[data-camera="'+next+'"]').nth(index),width<height);
        await page.locator('.map-frame[data-map="'+next+'"]').waitFor();
      }
      assert.deepEqual(errors,[]);
      await page.close();
    }
    assert.deepEqual(failures,[]);
  } finally {await browser.close();}
});

test('West End Park preview follows the connected lower street',async()=>{
  const browser = await openBrowser();
  try {
    const {page,errors} = await start(browser,390,844);
    await button(page,'Destination').tap();
    await button(page.getByRole('dialog',{name:'Destination',exact:true}),'West End Park').tap();
    const path = page.locator('.portrait-route path');
    const d = await path.getAttribute('d');
    const {nodes} = walk('slum','west-park');
    assert(['west-bw','west-be'].includes(nodes.at(-2)));
    const expected = nodes.map(id=>atlas.west.points[id]);
    const actual = d.split(' M').map(leg=>leg.split(' L')[1].split(',').map(Number));
    assert.equal(actual.length,expected.length-1);
    for (const [i,[x,y]] of actual.entries()) {
      const [ex,ey] = expected[i+1];
      assert(Math.hypot(x-ex,y-ey)<.01,d);
    }
    assert.equal(await page.getByRole('dialog',{name:'Travel review'}).count(),0);
    await screenshot(page,'compact-park-preview.png');
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
});

test('Arriving at Threads highlights its street frontage and leaves all exits usable',async()=>{
  const browser = await openBrowser();
  try {
    const {page,errors} = await start(browser,390,844);
    await button(page,'Show Main Street').tap();
    const main = page.locator('.map-frame[data-map=main]');
    const store = main.locator('.destination[data-go=threads]');
    assert.equal(await main.locator('[data-here]').count(),0);
    await hitCenter(page,store,true);
    await button(page,'Confirm trip').tap();
    const arriving = page.locator('.destination[data-go=threads][data-arriving]');
    await arriving.waitFor();
    assert(await arriving.evaluate(lot=>parseFloat(getComputedStyle(lot).outlineWidth)>0));
    const shop = page.locator('.venue[data-venue=threads]');
    await shop.waitFor({timeout:20000});
    if (await button(page,'Dismiss greeting').isVisible()) await button(page,'Dismiss greeting').tap();
    await button(shop,'Close venue').tap();
    await main.locator('.destination[data-go=threads][data-here]').waitFor();
    assert.equal(await main.locator('.destination[data-here]').count(),1);
    assert.equal(await arriving.count(),0);
    assert(await store.evaluate(lot=>parseFloat(getComputedStyle(lot).outlineWidth)>0));
    const {missed,exits} = await layout(main);
    assert.deepEqual(missed,[]);
    assert.deepEqual(exits.sort(),['campus','night','night','retail','west']);
    await screenshot(page,'compact-threads-arrival.png');
    await button(page,'Show West End').tap();
    assert.equal(await page.locator('.destination[data-here]').count(),0);
    await button(page,'Recenter').tap();
    await main.locator('.destination[data-go=threads][data-here]').waitFor();
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
});

test('A picket keeps the warehouse closed on the compact industrial map',async()=>{
  const browser = await openBrowser();
  try {
    const {page,errors} = await start(browser,390,844,true);
    await button(page,'Close newspaper').tap();
    for (const district of ['Main Street','Retail Park','Industrial']) await button(page,'Show '+district).tap();
    const closure = page.locator('.map-frame[data-map=industry] [data-closed-road="industry-lower-east:warehouse"]');
    await closure.waitFor();
    assert(await closure.evaluate(mark=>{
      const frame = mark.closest('.map-frame')
      const center = node => {const r=node.getBoundingClientRect();return r.left+r.width/2}
      const x = center(mark)
      return Math.abs(x-center(frame.querySelector('.road-protesters'))) < 1 &&
        Math.abs(x-center(frame.querySelector('[data-go="warehouse"]'))) < 1
    }));
    assert.equal(await closure.evaluate(mark=>getComputedStyle(mark).pointerEvents),'none');
    await screenshot(page,'compact-picket.png');
    await button(page,'Fulfillment Centre #4').tap();
    const review = page.getByRole('dialog',{name:'Travel review'});
    await review.waitFor();
    assert(await button(review,'Confirm trip').isDisabled());
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
});
