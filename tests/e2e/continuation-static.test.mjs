import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readdir,readFile} from 'node:fs/promises';
import {request as http} from 'node:http';
import {request as https} from 'node:https';
import test from 'node:test';

const entry=process.env.FASTLANE_LAN_URL;
const base=entry ? new URL(entry) : undefined;
const origin=base?.protocol==='https:' ? https : http;
const cert=base?.protocol==='https:'
  ? await readFile(process.env.FASTLANE_QA_CA || new URL('../../deploy/docker/tls/ca.crt',import.meta.url)) : undefined;
const options={timeout:65_000,skip:!base && 'Set FASTLANE_LAN_URL to a compiled game'};
const assets=new URL('../../dist/assets/',import.meta.url);
const asset=(file)=>new URL(encodeURIComponent(file),assets);
const path=(file)=>'/assets/'+encodeURIComponent(file);
const hash=(bytes)=>createHash('sha256').update(bytes).digest('hex');

function get(pathname,method='GET',headers={}) {
  return new Promise((resolve,reject)=>{
    const req=origin(new URL(pathname,base),{method,headers,ca:cert,timeout:12000},response=>{
      const chunks=[];
      response.on('data',bytes=>chunks.push(bytes));
      response.on('error',reject);
      response.on('end',()=>resolve({status:response.statusCode,headers:response.headers,body:Buffer.concat(chunks)}));
    });
    req.on('timeout',()=>req.destroy(new Error(`Timed out at ${pathname}`)));
    req.on('error',reject);
    req.end();
  });
}

test('D016 every emitted compiled asset reaches the public static surface byte-for-byte',options,async()=>{
  const files=await readdir(assets);
  assert(files.length>400);
  const types={js:'text/javascript',css:'text/css',png:'image/png',mp3:'audio/mpeg',svg:'image/svg+xml',ico:'image/x-icon'};
  for (let offset=0;offset<files.length;offset+=8) {
    await Promise.all(files.slice(offset,offset+8).map(async file=>{
      const [served,built]=await Promise.all([get(path(file)),readFile(asset(file))]);
      assert.equal(served.status,200,file);
      const extension=file.split('.').at(-1);
      assert(types[extension],`No static MIME expectation for ${file}`);
      assert.equal(served.headers['content-type'].split(';')[0],types[extension],file);
      assert.equal(Number(served.headers['content-length']),built.length,file);
      assert.equal(hash(served.body),hash(built),file);
      assert.equal(served.headers['cache-control'],'public, max-age=31536000, immutable',file);
    }));
  }
  if (process.env.FASTLANE_QA_LINUX_ASSETS==='1') {
    const exemplar=files.find(file=>/^introtheme-/.test(file));
    assert(exemplar);
    assert.equal((await get(path(exemplar.replace('introtheme','IntroTheme')))).status,404);
  }
  console.log(`${files.length} compiled assets matched by SHA-256`);
});

test('D017 native MP3 seeking returns the exact bounded, open-ended, and suffix bytes',options,async()=>{
  const files=await readdir(assets);
  for (const prefix of ['introtheme-','hospital-']) {
    const file=files.find(value=>value.startsWith(prefix) && value.endsWith('.mp3'));
    assert(file,prefix);
    const bytes=await readFile(asset(file));
    for (const [range,start,end] of [['bytes=97-839',97,839],[`bytes=${bytes.length-73}-`,bytes.length-73,bytes.length-1],
      ['bytes=-71',bytes.length-71,bytes.length-1]]) {
      const reply=await get(path(file),'GET',{Range:range});
      assert.equal(reply.status,206);
      assert.equal(reply.headers['accept-ranges'],'bytes');
      assert.equal(reply.headers['content-range'],`bytes ${start}-${end}/${bytes.length}`);
      assert.deepEqual(reply.body,bytes.subarray(start,end+1));
    }
    const rejected=await get(path(file),'GET',{Range:`bytes=${bytes.length}-`});
    assert.equal(rejected.status,416);
    assert.equal(rejected.headers['content-range'],`bytes */${bytes.length}`);
    assert.equal(rejected.body.length,0);
    const head=await get(path(file),'HEAD',{Range:'bytes=3-4'});
    assert.equal(head.status,200);
    assert.equal(Number(head.headers['content-length']),bytes.length);
    assert.equal(head.body.length,0);
  }
});

test('D018 all approved entry paths stay revalidatable and unknown assets stay outside the browser entry',options,async()=>{
  const local=await readFile(new URL('../../dist/index.html',import.meta.url));
  for (const pathname of ['/','/network','/network/','/display','/display/']) {
    const [body,head]=await Promise.all([get(pathname),get(pathname,'HEAD')]);
    assert.equal(body.status,200,pathname);
    assert.equal(head.status,200,pathname);
    assert.equal(body.headers['cache-control'],'no-cache',pathname);
    assert.equal(head.headers['cache-control'],'no-cache',pathname);
    assert.equal(head.headers['content-length'],String(local.length),pathname);
    assert.equal(head.body.length,0,pathname);
    assert.deepEqual(body.body,local,pathname);
  }
  for (const pathname of ['/lan','/lan/','/assets/missing-release-fixture.mp3','/nonexistent-entry']) {
    const absent=await get(pathname);
    assert.equal(absent.status,404);
    assert.match(absent.headers['content-type'],/^application\/json/);
    assert.doesNotMatch(absent.body.toString(),/FastLaneFamily city map/);
  }
});
