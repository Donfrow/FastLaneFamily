import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,realpath,rm} from 'node:fs/promises';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {setTimeout as pause} from 'node:timers/promises';

export async function openSeededLan(room,{grace=30000,briefing=1200}={}) {
  const temp = await realpath(tmpdir());
  const data = await realpath(await mkdtemp(join(temp,'fastlanefamily-saved-')));
  assert.equal(dirname(data),temp);
  const database = join(data,'rooms.sqlite');
  let server;
  let baseURL;

  async function stop() {
    if (!server || server.exitCode !== null || server.signalCode !== null) return;
    const exited = once(server,'exit');
    server.kill();
    await exited;
  }

  async function start() {
    assert(!server || server.exitCode !== null || server.signalCode !== null);
    const port = String(new URL(baseURL).port);
    const env = {...process.env,FASTLANE_BIND:'127.0.0.1',FASTLANE_PORT:port,FASTLANE_DATA:data,
      FASTLANE_GRACE_MS:String(grace),FASTLANE_BRIEFING_MS:String(briefing)};
    delete env.FASTLANE_TLS_CERT;
    delete env.FASTLANE_TLS_KEY;
    server = spawn(process.execPath,['apps/server/index.mjs'],{env,stdio:['ignore','ignore','inherit']});
    for (let retry=0;retry<100;retry++) {
      if (await fetch(baseURL+'/healthz').then(reply=>reply.ok).catch(()=>false)) return;
      if (server.exitCode!==null) break;
      await pause(50);
    }
    assert.fail('The isolated LAN authority did not start');
  }

  async function close() {
    await stop();
    assert.equal(await realpath(data),data);
    await rm(data,{recursive:true,force:true});
  }

  try {
    const db = new DatabaseSync(database);
    try {
      db.exec('CREATE TABLE rooms (code TEXT PRIMARY KEY, body TEXT NOT NULL) STRICT');
      db.prepare('INSERT INTO rooms (code,body) VALUES (?,?)').run(room.code,JSON.stringify(room));
    } finally { db.close(); }
    const probe = createServer();
    await new Promise((resolve,reject)=>probe.once('error',reject).listen(0,'127.0.0.1',resolve));
    baseURL = `http://127.0.0.1:${probe.address().port}`;
    await new Promise((resolve,reject)=>probe.close(error=>error ? reject(error) : resolve()));
    await start();
    return {baseURL,database,start,stop,close};
  } catch (error) {
    await close();
    throw error;
  }
}
