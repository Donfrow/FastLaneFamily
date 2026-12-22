import assert from 'node:assert/strict';
import test from 'node:test';
import atlas from '../../apps/web/districts-v23.json' with {type:'json'};
import {travelQuote} from '../../packages/game-core/index.ts';
import {browserDiagnostics,openBrowser,screenshot} from './browser.mjs';

const home = process.env.FASTLANE_WEB_URL ?? process.env.FASTLANE_LAN_URL ?? 'http://127.0.0.1:5173/';
const button = (root,name)=>root.getByRole('button',{name,exact:true});
const sizes = [[320,568],[390,695],[390,844],[430,932],[1366,768]];
const counts = {west:5,main:7,campus:7,night:4,retail:6,industry:5};
// Walk every directed exit once, including both parallel north-south roads.
const circuit = ['west','main','campus','main','night','main','retail','industry',
  'night','industry','retail','main','night','main','west'];

test('Main Street and South End each have one two-way U serving four storefronts',()=>{
  for (const [district,nodes,ticks] of [
    ['main',['threads','cinema','bank','news'],3],
    ['night',['south-market','employment','casino','bare'],7],
  ]) {
    const {points,paths,lots} = atlas[district];
    const [[left,top],[a,bottom],[b,y],[right,end]] = nodes.map(id=>points[id]);
    assert(left<a && a<b && b<right && top<bottom,district);
    assert.equal(y,bottom,district);
    assert.equal(end,top,district);
    for (const id of nodes) {
      const [x,center,,height] = lots[id];
      const gap = points[id][1] - center - height/2;
      assert.equal(x,points[id][0],id);
      assert(gap>0 && gap<3,id+' should face its own road stop');
    }
    for (const stops of [nodes,nodes.toReversed()]) {
      const seat = {location:stops[0],phase:'playing',minutes:3600,cash:200,version:1};
      const trip = travelQuote(seat,{closed:[]},stops.at(-1),'walk');
      assert.deepEqual(trip.nodes,stops);
      assert.equal(trip.ticks,ticks);
      for (const [i,to] of stops.slice(1).entries()) {
        const from = stops[i];
        const edge = [from,to].sort().join(':');
        const x = points[i===0 ? from : to][0];
        assert.deepEqual(paths[edge] ?? [],i===1 ? [] : [[x,bottom]],edge);
      }
    }
  }
});

test('Retail Park keeps its straight shopping street',()=>{
  const {points,paths} = atlas.retail;
  const nodes = ['tom','retail-freight','bulk','bud'];
  for (const [i,to] of nodes.slice(1).entries()) {
    const from = nodes[i];
    assert(points[from][0]<points[to][0]);
    assert.equal(points[from][1],points[to][1]);
    assert.deepEqual(paths[[from,to].sort().join(':')] ?? [],[]);
  }
});

async function start(browser,width,height,picket=false) {
  const page = await browser.newPage({viewport:{width,height},hasTouch:width<height,
    isMobile:width<height,reducedMotion:'reduce'});
  page.setDefaultTimeout(5000);
  const {errors} = browserDiagnostics(page);
  await page.goto(home);
  await button(page,'Play on one screen').click();
  assert.equal(await page.locator('select[name=gameVersion]').inputValue(),'2.3');
  if (picket) {
    await button(page,'Demo event').tap();
    await button(page.getByRole('dialog',{name:'Demo event'}),'Picket').tap();
  }
  await button(page,'Start game').click();
  await button(page,'Ready').click();
  if (width>height) await page.getByRole('combobox',{name:'Map view'}).selectOption('west');
  await page.locator('html[data-release="2.3"] .map-frame[data-map=west]').waitFor();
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
        y:(r.top+r.height/2-map.top)/map.height};
    });
    const middle = [...el.querySelectorAll('.destination')].filter(lot=>{
      const r = lot.getBoundingClientRect();
      const y = (r.top+r.height/2-map.top)/map.height;
      return y>=.35 && y<=.65;
    }).map(lot=>lot.dataset.go);
    return {missed,art,middle,exits:[...el.querySelectorAll('.district-sign')].map(sign=>sign.dataset.camera)};
  });
}

test('V2.3 storefronts and reciprocal road signs are reachable at Fit', {timeout:120000},async()=>{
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
          const {missed,art,middle,exits} = await layout(frame);
          assert.equal(art.length,counts[map],label);
          if (middle.length<2) failures.push([label,'too few middle row destinations',middle]);
          for (const [k,{ratio}] of art.entries()) {
            const {sprite,box} = atlas[map].pieces[k];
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

test('West End Park preview follows the walking path bend after the last road junction',async()=>{
  const browser = await openBrowser();
  try {
    const {page,errors} = await start(browser,390,844);
    await button(page,'Destination').tap();
    await button(page.getByRole('dialog',{name:'Destination',exact:true}),'West End Park').tap();
    const path = page.locator('.portrait-route path');
    const d = await path.getAttribute('d');
    const nodes = ['slum','dollar','west-ne','west-se','west-park'];
    assert(atlas.west.paths['west-park:west-se']?.length);
    const expected = [atlas.west.points.slum];
    for (const [i,b] of nodes.slice(1).entries()) {
      const a = nodes[i];
      const via = atlas.west.paths?.[[a,b].sort().join(':')] ?? [];
      expected.push(...(a<b ? via : via.toReversed()),atlas.west.points[b]);
    }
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
    await button(page,'Continue').tap();
    for (const district of ['Main Street','Retail Park','Industrial']) await button(page,'Show '+district).tap();
    const closure = page.locator('.map-frame[data-map=industry] [data-closed-road="industry-lower-east:warehouse"]');
    await closure.waitFor();
    assert.equal(await closure.evaluate(mark=>getComputedStyle(mark).pointerEvents),'none');
    await screenshot(page,'compact-picket.png');
    await button(page,'Fulfillment Centre #4').tap();
    const review = page.getByRole('dialog',{name:'Travel review'});
    await review.waitFor();
    assert(await button(review,'Confirm trip').isDisabled());
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
});
