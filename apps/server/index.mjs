import { createReadStream, mkdirSync, readFileSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer as createHttpServer } from 'node:http';
import { createServer as createHttpsServer } from 'node:https';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import { isInitialScene, isOpeningProfile, isPortrait, isTargets, isWeeklyNoticeKind, newMatchOpening } from '../../packages/game-core/index.ts';
import { isApartment } from '../../packages/game-core/housing.ts';
import { isCareerTime, isJob } from '../../packages/game-core/career.ts';
import { isStudyPercent } from '../../packages/game-core/education.ts';
import { isStockTicker } from '../../packages/game-core/banking.ts';
import { isGroceryPack, isShopQuantity } from '../../packages/game-core/inventory.ts';
import { isRideshareTip, isTravelMode, isTransportProfile } from '../../packages/game-core/travel-modes.ts';
import { isNewsPenalty } from '../../packages/game-core/news.ts';
import { validateCastAudio } from '../../packages/game-core/cast-audio.ts';
import { RoomError, blockedSeats, allowsTurnCast, broadcastSnapshots, canManage, isPlayerManagedMode, normalizeCode, openRooms, pendingRejoins, snapshot, turnBulletin, validCode } from './rooms.mjs';

const env = process.env;
const bind = env.FASTLANE_BIND || '127.0.0.1';
const port = Number(env.FASTLANE_PORT || 8787);
const grace = Number(env.FASTLANE_GRACE_MS || 15000);
const briefing = Number(env.FASTLANE_BRIEFING_MS || 3500);
const tls = Boolean(env.FASTLANE_TLS_CERT && env.FASTLANE_TLS_KEY);
const protocol = tls ? 'https:' : 'http:';
const data = resolve(env.FASTLANE_DATA || '.flf-data');
const web = resolve(fileURLToPath(new URL('../../dist', import.meta.url)));
const sessionCookie = 'flf_session';
const recoveryCookie = 'flf_recovery';
const returnCookie = (code,seat) => 'flf_return_'+code+'_'+seat;
const displayCookie = 'flf_display';
const sockets = new Map();
const requests = new Map();
const casts = new Map();
const castPayloadLimit = 1024 * 1024;
const castFrameInterval = 80;
let castSequence = 0;

if (!tls && (env.FASTLANE_TLS_CERT || env.FASTLANE_TLS_KEY || !['127.0.0.1', '::1'].includes(bind))) {
  throw new Error('Configure FASTLANE_TLS_CERT and FASTLANE_TLS_KEY to serve the game over HTTPS on the network.');
}
if (!Number.isInteger(port) || port < 1 || port > 65535 || !Number.isFinite(grace) || grace < 500 ||
    !Number.isFinite(briefing) || briefing < 250) {
  throw new Error('Invalid server port, reconnect grace, or briefing duration.');
}

mkdirSync(data, { recursive: true });
const rooms = openRooms(resolve(data, 'rooms.sqlite'), { grace, briefing, changed: broadcast });

function broadcast(room) {
  const snapshotFor = broadcastSnapshots(room);
  for (const [key, client] of sockets) {
    if (client.code !== room.code || client.socket.readyState !== WebSocket.OPEN) continue;
    const authorization = rooms.authorize(room, client.token);
    if (client.pendingCast && !isCasting(room, client, client.pendingCast.week)) discardPendingCast(client);
    if (!authorization) {
      discardPendingCast(client);
      const kicked = client.seat && room.match?.seats[client.seat - 1]?.phase === 'removed';
      client.socket.send(JSON.stringify({ type: kicked ? 'removed' : 'replaced' }));
      sockets.delete(key);
      client.socket.close(4001, kicked ? 'Seat removed' : 'Session replaced');
    } else {
      client.socket.send(JSON.stringify(snapshotFor(authorization)));
    }
  }
  clearInactiveCast(room);
}

function isCasting(room, client, week) {
  const match = room.match;
  return allowsTurnCast(room) && match?.phase === 'active' && match.active === client.seat && match.week === week &&
    match.seats[client.seat - 1]?.phase === 'playing' && room.seats[client.seat - 1]?.presence === 'connected' &&
    sockets.get(client.key) === client && client.socket.readyState === WebSocket.OPEN &&
    (room.mode !== 'turn-cast' || !turnBulletin(room));
}

function currentCast(room) {
  const cast = casts.get(room.code);
  return cast && isCasting(room, cast.source, cast.frame.week) ? cast.frame : null;
}

function castRecipient(client) {
  return client.role === 'host' || client.watching;
}

function sendCast(client, frame) {
  if (client.socket.readyState !== WebSocket.OPEN || (frame && client.socket.bufferedAmount > castPayloadLimit)) return;
  const visible = frame && client.role !== 'host' ? { ...frame, audio: undefined } : frame;
  client.socket.send(JSON.stringify({ type: 'cast', frame: frame?.seat === client.seat ? null : visible }));
}

function broadcastCast(room, frame) {
  for (const client of sockets.values()) {
    if (client.code === room.code && castRecipient(client) && (!frame || frame.seat !== client.seat)) sendCast(client, frame);
  }
}

function clearInactiveCast(room) {
  if (casts.has(room.code) && !currentCast(room)) {
    casts.delete(room.code);
    broadcastCast(room, null);
  }
}

function castSourceRoom(client, value) {
  const room = rooms.load(client.code);
  if (room && isCasting(room, client, value.week) && isInteger(value.revision, 1, room.revision) &&
      rooms.authorize(room, client.token)?.seat === client.seat) return room;
}

function publishCast(client, value) {
  const room = castSourceRoom(client, value);
  if (!room) return;
  const previous = casts.get(room.code);
  if (previous?.source === client && previous.revision > value.revision) return;
  castSequence = Math.max(Date.now(), castSequence + 1);
  const frame = { sequence: castSequence, seat: client.seat, week: value.week, html: value.html, scroll: value.scroll,
    ...(value.audio ? { audio: value.audio } : {}) };
  casts.set(room.code, { source: client, revision: value.revision, frame });
  broadcastCast(room, frame);
}

function validCastScroll(scroll) {
  return scroll === undefined || (Array.isArray(scroll) && scroll.length <= 50 &&
    scroll.every(entry => Array.isArray(entry) && entry.length === 3 && isInteger(entry[0], 0, 1_000_000) &&
      entry.slice(1).every(position => Number.isFinite(position) && Math.abs(position) <= 1_000_000)));
}

function discardPendingCast(client) {
  clearTimeout(client.castTimer);
  client.castTimer = undefined;
  client.pendingCast = undefined;
}

function castMessage(client, data, binary) {
  if (binary || client.role !== 'player' || sockets.get(client.key) !== client) return;
  const now = Date.now();
  if (!client.castRate || client.castRate.until <= now) client.castRate = { count: 0, until: now + 1000 };
  if (++client.castRate.count > 40) {
    client.socket.close(1008, 'Too many TV messages.');
    return;
  }
  let value;
  try {
    value = JSON.parse(data.toString());
  } catch {
    return;
  }
  if (value?.type === 'cast-watch' && typeof value.enabled === 'boolean') {
    const room = rooms.load(client.code);
    if (!room || !allowsTurnCast(room) || !rooms.authorize(room, client.token)) return;
    client.watching = value.enabled;
    sendCast(client, client.watching ? currentCast(room) : null);
    return;
  }
  if (value?.type !== 'cast-frame' || !isInteger(value.week, 1) || !isInteger(value.revision, 1) ||
      !isText(value.html, castPayloadLimit) || !validCastScroll(value.scroll)) return;
  const room = castSourceRoom(client, value);
  if (!room) return;
  // Keep the newest screen when several interface changes arrive together.
  if (client.pendingCast?.week === value.week && client.pendingCast.revision > value.revision) return;
  const audio = room.mode === 'turn-cast' ? validateCastAudio(value.audio, now) : undefined;
  client.pendingCast = { ...value, audio };
  if (client.castTimer) return;
  client.castTimer = setTimeout(() => {
    client.castTimer = undefined;
    const pending = client.pendingCast;
    client.pendingCast = undefined;
    publishCast(client, pending);
  }, castFrameInterval);
}

function json(response, status, payload, cookies = []) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...(cookies.length ? { 'Set-Cookie': cookies } : {}),
  }).end(JSON.stringify(payload));
}

function cookie(name, code, token) {
  const value = token ? code + '.' + token : '';
  const age = !token ? 0 : name === recoveryCookie ? 300 : 604800;
  const path = name === displayCookie ? '/api/display' : '/';
  return name + '=' + value + '; Path=' + path + '; HttpOnly; SameSite=Strict; Max-Age=' + age + (tls ? '; Secure' : '');
}

function credential(request, name = sessionCookie) {
  const item = (request.headers.cookie || '').split(';').map(value => value.trim()).find(value => value.startsWith(name + '='));
  const value = item?.slice(name.length + 1) || '';
  const [code, token, extra] = value.split('.');
  return !extra && validCode(code) && isToken(token) ? { code, token } : null;
}

const isToken = token => typeof token === 'string' && /^[A-Za-z0-9_-]{43}$/.test(token);
const isText = (text, max) => typeof text === 'string' && text.length > 0 && text.length <= max;
const isInteger = (value, min, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(value) && value >= min && value <= max;
const isId = (value, max) => isText(value, max) && /^[A-Za-z0-9_-]+$/.test(value);

function requireValue(condition, message) {
  if (!condition) throw new RoomError(400, message);
}

function limit(request, key, max) {
  const now = Date.now();
  const id = key + ':' + request.socket.remoteAddress;
  const state = requests.get(id);
  if (!state || state.reset <= now) {
    requests.set(id, { count: 1, reset: now + 60_000 });
  } else if (++state.count > max) {
    throw new RoomError(429, 'Too many attempts. Wait a minute and try again.');
  }
}

async function body(request) {
  if (!request.headers['content-type']?.startsWith('application/json')) {
    throw new RoomError(415, 'Send a JSON request.');
  }
  let length = 0;
  const chunks = [];
  for await (const chunk of request) {
    length += chunk.length;
    if (length > 8192) throw new RoomError(413, 'The request is too large.');
    chunks.push(chunk);
  }
  try {
    const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (parsed && Object.getPrototypeOf(parsed) === Object.prototype) return parsed;
  } catch {
    // Report malformed data to the client without reflecting its contents.
  }
  throw new RoomError(400, 'Invalid request.');
}

function scope(request, role) {
  const saved = credential(request);
  if (!saved) throw new RoomError(401, 'Join or create a room to continue.');
  const room = rooms.get(saved.code);
  const auth = rooms.authorize(room, saved.token);
  if (!auth) throw new RoomError(401, 'Your seat is unavailable. Enter the room code to recover an eligible seat.');
  if (role && (role === 'host' ? !canManage(room, auth) : auth.role !== role)) {
    throw new RoomError(403, 'This action belongs to the ' + role + '.');
  }
  return { room, auth };
}

function playerName(value) {
  const name = typeof value.name === 'string' ? value.name.trim() : '';
  requireValue(isText(name, 24) && !/[\x00-\x1f\x7f]/.test(name), 'Enter a display name of 1 to 24 characters.');
  requireValue(value.portrait === undefined || isPortrait(value.portrait), 'Choose one of the available portraits.');
  return name;
}

function parseCommand(command, seat) {
  requireValue(command && Object.getPrototypeOf(command) === Object.prototype &&
    isId(command.id, 64) && !command.id.startsWith('timer-') && command.seat === seat &&
    isInteger(command.week, 1), 'Invalid player action.');
  const { id, week, type, destination, mode, quoteVersion, tripId, item, vacancyVersion, store, entry, enabled, home, amount, course, job,
    ticker, quantity, full, copy, ticket, listing, listingVersion, itemId, service, category, percent, single, channel, poster, treatment, game,
    routeRevision, holdId, remember, vacancySerial, allWeek, remote, target, packSize } = command;
  const base = { id, week, seat, type };
  switch (type) {
    case 'chooseContinuation':
      requireValue(typeof enabled === 'boolean' && isInteger(command.victory, 1), 'Invalid continuation choice.');
      return {...base, enabled, victory:command.victory};
    case 'dismissWeeklyNotice':
      requireValue(isWeeklyNoticeKind(command.notice), 'Invalid weekly notice.');
      return {...base, notice:command.notice};
    case 'acknowledgeWeek':
    case 'work':
    case 'workForWeek':
    case 'garbage':
    case 'relax':
    case 'relaxForWeek':
    case 'closeVenue':
    case 'endWeek':
      return base;
    case 'travel':
      requireValue(isId(destination, 36) && isTravelMode(mode) && isInteger(quoteVersion, 0), 'Invalid travel quote.');
      requireValue(command.rideshareTip === undefined || mode === 'rideshare' && isRideshareTip(command.rideshareTip), 'Invalid rideshare tip.');
      return { ...base, destination, mode, quoteVersion, ...(command.rideshareTip !== undefined ? {rideshareTip:command.rideshareTip} : {}) };
    case 'choosePhoneTravelMode':
      requireValue(isTravelMode(mode) && isInteger(quoteVersion, 0), 'Invalid transport selection.');
      return {...base,mode,quoteVersion};
    case 'rememberPhoneTravelMode':
      requireValue(typeof remember === 'boolean' && isInteger(quoteVersion, 0), 'Invalid transport preference.');
      return {...base,remember,quoteVersion};
    case 'setTravelMode':
    case 'hireChauffeur':
      requireValue((type === 'hireChauffeur' || isTravelMode(mode)) && (remember === undefined || typeof remember === 'boolean') &&
        isInteger(quoteVersion, 0), 'Invalid transport selection.');
      return {...base,quoteVersion,...(type === 'setTravelMode' ? {mode} : {}),...(remember === undefined ? {} : {remember})};
    case 'repairScooter':
    case 'repairBike':
      requireValue(isInteger(quoteVersion, 0), 'Review the scooter repair.');
      return {...base,quoteVersion};
    case 'interruptTravel':
      requireValue(isId(tripId, 64) && (routeRevision === undefined || isInteger(routeRevision, 0)), 'Invalid trip.');
      return routeRevision === undefined ? { ...base, tripId } : { ...base, tripId, routeRevision };
    case 'reviewRedirect':
    case 'redirectTravel':
      requireValue(isId(tripId, 64) && isInteger(routeRevision, 0) && isId(destination, 36), 'Invalid redirect review.');
      return { ...base, tripId, routeRevision, destination };
    case 'confirmRedirect':
    case 'cancelRedirect':
      requireValue(isId(tripId, 64) && isId(holdId, 64) && isInteger(routeRevision, 0), 'Invalid redirect review.');
      return { ...base, tripId, holdId, routeRevision };
    case 'buy':
      requireValue(isId(item, 60) && isInteger(quoteVersion, 0) && (store === undefined || typeof store === 'boolean') &&
        (packSize === undefined || isGroceryPack(packSize)) &&
        (quantity === undefined || (packSize === undefined && isShopQuantity(quantity))), 'Invalid purchase quote.');
      return {...base,item,quoteVersion,...(store ? {store} : {}),...(packSize === undefined ? {} : {packSize}),
        ...(quantity === undefined ? {} : {quantity})};
    case 'useGear':
    case 'chooseCostume':
      requireValue(isId(item, 60) && isInteger(quoteVersion, 0), 'Select an item from your belongings.');
      return { ...base, item, quoteVersion };
    case 'eatStock':
    case 'discardStock':
      requireValue(isInteger(entry, 1), 'Select a food item.');
      return { ...base, entry };
    case 'setAutoEat':
      requireValue(typeof enabled === 'boolean', 'Choose an Auto Eat setting.');
      return { ...base, enabled };
    case 'setBetterJobAlerts':
      requireValue(typeof enabled === 'boolean', 'Choose a Better Job Alerts setting.');
      return { ...base, enabled };
    case 'scheduleLease':
      requireValue(isApartment(home) && isInteger(quoteVersion, 0), 'Select an apartment and review its lease quote.');
      return { ...base, home, quoteVersion };
    case 'prepayRent':
      requireValue(isInteger(quoteVersion, 0) && (remote === undefined || typeof remote === 'boolean'), 'Review the rent quote.');
      return remote === undefined ? { ...base, quoteVersion } : { ...base, quoteVersion, remote };
    case 'payRentArrears':
      requireValue(isInteger(quoteVersion, 0) && (amount === undefined || isInteger(amount, 1)), 'Review a valid arrears payment.');
      return amount === undefined ? { ...base, quoteVersion } : { ...base, amount, quoteVersion };
    case 'claimJob':
      requireValue(isInteger(vacancyVersion, 1), 'Invalid vacancy quote.');
      return { ...base, vacancyVersion };
    case 'studyCourse':
      requireValue(isId(course, 64) && isInteger(quoteVersion, 0), 'Select a course and review its offer.');
      return { ...base, course, quoteVersion };
    case 'careerPlan':
      requireValue((job === null || isJob(job)) && isInteger(quoteVersion, 0) &&
        (channel === undefined || (job !== null && ['computer','phone'].includes(channel))), 'Select a valid career plan.');
      return { ...base, job, quoteVersion, ...(channel === undefined ? {} : {channel}) };
    case 'applyJob':
      requireValue(isJob(job) && isInteger(vacancyVersion, 0) && isInteger(quoteVersion, 0), 'Select a job and review the opening.');
      return { ...base, job, vacancyVersion, quoteVersion };
    case 'fileJobApplication':
      requireValue(isJob(job) && ['office','computer','phone'].includes(channel) && isInteger(vacancyVersion,0) &&
        (vacancySerial === undefined || isInteger(vacancySerial,0)) && isInteger(quoteVersion,0), 'Review a valid job application.');
      return {...base,job,channel,vacancyVersion,quoteVersion,...(vacancySerial === undefined ? {} : {vacancySerial})};
    case 'acceptJobOffer':
      requireValue(isJob(job) && ['computer','phone'].includes(channel) && isInteger(quoteVersion,0), 'Choose an online job offer.');
      return {...base,job,channel,quoteVersion};
    case 'watchJob':
      requireValue(isJob(job) && typeof enabled === 'boolean' && isInteger(quoteVersion,0), 'Choose a job to watch.');
      return {...base,job,enabled,quoteVersion};
    case 'payClubCover':
    case 'relaxAtClub':
    case 'workClub':
      requireValue(isInteger(quoteVersion,0) && (allWeek === undefined || (type === 'workClub' && typeof allWeek === 'boolean')), 'Review a valid club action.');
      return {...base,quoteVersion,...(allWeek === undefined ? {} : {allWeek})};
    case 'cbcTip':
    case 'cbcCorrection':
    case 'cbcHardship':
      requireValue(isInteger(quoteVersion,0), 'Review a Press Desk request.');
      return {...base,quoteVersion};
    case 'cbcRival':
      requireValue(isInteger(quoteVersion,0) && isInteger(target,1,6) && target !== seat, 'Choose another player to investigate.');
      return {...base,quoteVersion,target};
    case 'depositSavings':
    case 'withdrawSavings':
    case 'requestLoan':
      requireValue(isInteger(amount, 1) && isInteger(quoteVersion, 0), 'Review a valid banking amount.');
      return { ...base, amount, quoteVersion };
    case 'buyShares':
    case 'sellShares':
      requireValue(isStockTicker(ticker) && isInteger(quantity, 1) && isInteger(quoteVersion, 0), 'Review a valid share trade.');
      return { ...base, ticker, quantity, quoteVersion };
    case 'payLoan':
      requireValue(typeof full === 'boolean' && isInteger(quoteVersion, 0), 'Review the loan payment.');
      return { ...base, full, quoteVersion };
    case 'pawnAppliance':
    case 'sellAppliance':
    case 'repairAppliance':
    case 'activatePhone':
      requireValue(isInteger(copy, 1) && isInteger(quoteVersion, 0), 'Select an appliance and review the offer.');
      return { ...base, copy, quoteVersion };
    case 'redeemPawn':
      requireValue(isInteger(ticket, 1) && isInteger(quoteVersion, 0), 'Select a pawn ticket and review the payoff.');
      return { ...base, ticket, quoteVersion };
    case 'buyPawn':
      requireValue(isInteger(listing, 1) && isInteger(listingVersion, 1) && isInteger(quoteVersion, 0), 'Select a listing and review the offer.');
      return { ...base, listing, listingVersion, quoteVersion };
    case 'buyPhone':
    case 'scheduleFood':
      requireValue(isId(itemId, 60) && isInteger(quoteVersion, 0), 'Select an item and review the offer.');
      return { ...base, itemId, quoteVersion };
    case 'phoneService':
      requireValue(['renew', 'repair', 'battery'].includes(service) && isInteger(quoteVersion, 0), 'Select a phone service.');
      return { ...base, service, quoteVersion };
    case 'deliveryTip':
      requireValue(['meals', 'groceries', 'snacks'].includes(category) && isInteger(percent, 0, 40) && isInteger(quoteVersion, 0), 'Select a delivery tip.');
      return { ...base, category, percent, quoteVersion };
    case 'orderFood':
      requireValue(isId(itemId, 60) && (single === undefined || typeof single === 'boolean') && isInteger(quoteVersion, 0), 'Review a valid food order.');
      return single === undefined ? { ...base, itemId, quoteVersion } : { ...base, itemId, single, quoteVersion };
    case 'cancelFood':
    case 'casinoBuffet':
      requireValue(isInteger(quoteVersion, 0), 'Review the offer.');
      return { ...base, quoteVersion };
    case 'orderPackage':
      requireValue(isId(itemId, 60) && ['phone', 'computer'].includes(channel) && isInteger(quoteVersion, 0), 'Review a valid package order.');
      return { ...base, itemId, channel, quoteVersion };
    case 'watchFilm':
      requireValue(isId(poster, 60) && isInteger(quoteVersion, 0), 'Select a film and review the ticket price.');
      return { ...base, poster, quoteVersion };
    case 'medicalVisit':
      requireValue(['doctor', 'dietician'].includes(treatment) && isInteger(quoteVersion, 0), 'Select a consultation.');
      return { ...base, treatment, quoteVersion };
    case 'casinoWager':
      requireValue(['dice', 'slots'].includes(game) && isInteger(amount, 1) && isInteger(quoteVersion, 0), 'Review a valid wager.');
      return { ...base, game, amount, quoteVersion };
    default:
      throw new RoomError(400, 'Invalid player action.');
  }
}

function originAllowed(request) {
  return request.headers.origin === protocol + '//' + request.headers.host;
}

async function api(request, response, path, query) {
  if (request.method === 'GET' && path === '/api/display') {
    const check = credential(request, displayCookie);
    if (!check) throw new RoomError(401, 'Open the TV display from the host controls.');
    const room = rooms.get(check.code);
    const display = rooms.displaySnapshot(room, check.token, request.headers['x-display-revision']);
    const saved = credential(request);
    const hostControls = saved?.code === room.code && rooms.authorize(room, saved.token)?.role === 'host';
    const frame = room.mode === 'turn-cast' ? currentCast(room) : undefined;
    const castUnchanged = frame && String(frame.sequence) === query.get('castSequence');
    return json(response, 200, { snapshot: display, hostControls,
      ...(frame === undefined || castUnchanged ? {} : { cast: frame }),
      ...(hostControls ? { pendingRejoins: pendingRejoins(room), blocked: blockedSeats(room) } : {}) });
  }
  if (request.method === 'GET' && path === '/api/session') {
    const { room, auth } = scope(request);
    return json(response, 200, { snapshot: snapshot(room, auth) });
  }
  if (request.method === 'GET' && path === '/api/recovery') {
    const check = credential(request, recoveryCookie);
    if (!check) throw new RoomError(401, 'No recovery request is pending.');
    const now = Date.now();
    const room = rooms.get(check.code, now);
    const result = rooms.recovery(room, check.token, now);
    if (result.pending) return json(response, 200, result);
    return json(response, 200, { snapshot: snapshot(room, { role: 'player', seat: result.seat }) }, [
      cookie(sessionCookie, room.code, check.token), cookie(recoveryCookie),
    ]);
  }
  if (request.method !== 'POST') throw new RoomError(404, 'Unknown endpoint.');
  if (!originAllowed(request)) throw new RoomError(403, 'Request origin does not match this game server.');
  const value = await body(request);
  const now = Date.now();
  switch (path) {
    case '/api/session/resume': {
      const saved = credential(request);
      if (!saved) throw new RoomError(401, 'Join or create a room to continue.');
      const room = rooms.get(saved.code, now);
      const auth = rooms.authorize(room, saved.token, { allowDropped: true });
      if (auth?.role !== 'player') throw new RoomError(401, 'Your previous seat is unavailable.');
      if (value.code !== undefined) requireValue(value.code === room.code, 'This browser has joined another room.');
      if (rooms.authorize(room, saved.token)) return json(response, 200, { snapshot: snapshot(room, auth) });
      if (room.match?.phase === 'over') throw new RoomError(410, 'This match has ended.');
      const { token } = rooms.rejoin(room, auth.seat, saved.token, now);
      return json(response, 200, { snapshot: snapshot(room, auth) }, [cookie(sessionCookie, room.code, token)]);
    }
    case '/api/rooms': {
      limit(request, path, 12);
      const { mode = 'simultaneous', capacity = 2, advancedFood = false,
        studyPercent = 100, careerTime = 'fast', transportProfile = 'starter', targets, hidePlayerTurns = false,
        seed, home, startingCash, openingProfile, initialScene, cbcPenalty } = { ...newMatchOpening, ...value };
      requireValue(['simultaneous', 'turn-based', 'turn-cast', 'device-turns'].includes(mode), 'Choose a room mode.');
      requireValue(isInteger(capacity, 1, 6) && isInteger(seed, 0, 2 ** 32 - 1), 'Choose a capacity of 1 to 6 players and a valid seed.');
      requireValue(mode !== 'turn-based' || capacity === 2, 'Turn-based rooms have exactly two seats.');
      requireValue(mode !== 'turn-cast' || capacity >= 2, 'Choose a TV turn room capacity of 2 to 6 players.');
      requireValue(mode !== 'device-turns' || capacity >= 2, 'Choose a device turn room capacity of 2 to 6 players.');
      requireValue(mode !== 'device-turns' || typeof hidePlayerTurns === 'boolean', 'Choose whether to hide other players’ turns.');
      requireValue(typeof advancedFood === 'boolean', 'Choose an Advanced food mode setting.');
      requireValue(isStudyPercent(studyPercent) && isCareerTime(careerTime), 'Choose valid education and career settings.');
      requireValue(isTransportProfile(transportProfile), 'Choose a starting transport option.');
      requireValue(isOpeningProfile(openingProfile) && isInitialScene(initialScene), 'Choose a valid match opening and demo event.');
      requireValue(isNewsPenalty(cbcPenalty), 'Choose a valid CBC hiring penalty.');
      requireValue(isApartment(home) && isInteger(startingCash,0), 'Choose a starting home and cash balance.');
      requireValue(targets === undefined || isTargets(targets), 'Set each victory target from 1 to 100.');
      const name = isPlayerManagedMode(mode) ? playerName(value) : undefined;
      const { room, token, recoverySecret } = rooms.create({ gameVersion: value.gameVersion, capacity, seed, mode, name, portrait: value.portrait,
        advancedFood, studyPercent, careerTime, transportProfile, home, startingCash, openingProfile, initialScene, cbcPenalty, targets, hidePlayerTurns }, now);
      return json(response, 201, { snapshot: snapshot(room, rooms.authorize(room, token)), recoverySecret }, [cookie(sessionCookie, room.code, token)]);
    }
    case '/api/host/recover': {
      limit(request, path, 12);
      requireValue(isToken(value.secret), 'Enter your host recovery secret.');
      const room = rooms.get(value.code, now);
      const token = rooms.recoverHost(room, value.secret, now);
      return json(response, 200, { snapshot: snapshot(room, rooms.authorize(room, token)) }, [cookie(sessionCookie, room.code, token)]);
    }
    case '/api/host/display': {
      const { room, auth } = scope(request, 'host');
      requireValue(auth.role === 'host', 'The dedicated host can open the TV display.');
      const token = rooms.displayCredential(room);
      return json(response, 200, {}, [cookie(displayCookie, room.code, token)]);
    }
    case '/api/admission': {
      limit(request, path, 100);
      return json(response, 200, rooms.admission(rooms.get(value.code, now)));
    }
    case '/api/join': {
      limit(request, path, 48);
      const name = playerName(value);
      requireValue(value.targets === undefined || isTargets(value.targets), 'Set each victory target from 1 to 100.');
      const room = rooms.get(value.code, now);
      const existing = credential(request);
      if (existing?.code === room.code && rooms.authorize(room, existing.token, { allowDropped: true })) {
        throw new RoomError(409, 'This browser already has a role in the room.');
      }
      const { token, seat } = rooms.join(room, name, value.portrait, now,value.targets);
      return json(response, 201, { snapshot: snapshot(room, { role: 'player', seat }) }, [cookie(sessionCookie, room.code, token)]);
    }
    case '/api/rejoin': {
      limit(request, path, 48);
      requireValue(isInteger(value.seat, 1, 6), 'Select a dropped seat.');
      const room = rooms.get(value.code, now);
      const saved = credential(request);
      const token = saved?.code === room.code ? saved.token : null;
      const owner = rooms.authorize(room, token, { allowDropped: true });
      if (owner && owner.seat !== value.seat) throw new RoomError(403, 'Choose the seat held by this browser or use a separate controller.');
      const proofName = returnCookie(room.code,value.seat);
      const proof = credential(request,proofName);
      const claim = rooms.rejoin(room, value.seat, token, now, proof?.token);
      if (claim.recoveryToken) {
        return json(response, 202, { pending: true }, [cookie(recoveryCookie, room.code, claim.recoveryToken)]);
      }
      return json(response, 200, { snapshot: snapshot(room, { role: 'player', seat: claim.seat }) }, [cookie(sessionCookie, room.code, claim.token), cookie(proofName)]);
    }
    case '/api/recovery/cancel': {
      const check = credential(request, recoveryCookie);
      if (check) rooms.cancelRecovery(rooms.get(check.code, now), check.token);
      return json(response, 200, {}, [cookie(recoveryCookie)]);
    }
    case '/api/leave': {
      const { room, auth } = scope(request, 'player');
      requireValue(value.code === room.code && value.seat === auth.seat, 'Open your current player seat.');
      const proof = rooms.leave(room, auth.seat, value.week, now);
      return json(response, 200, {}, [cookie(sessionCookie), cookie(recoveryCookie),
        cookie(returnCookie(room.code,auth.seat),room.code,proof)]);
    }
    case '/api/host/unblock': {
      const { room, auth } = scope(request, 'host');
      requireValue(value.code === room.code && isInteger(value.seat, 1, 6), 'Choose a blocked seat in this room.');
      rooms.unblock(room, value.seat);
      return json(response, 200, { snapshot: snapshot(room, auth) });
    }
    case '/api/host/start':
    case '/api/host/kick':
    case '/api/host/approve': {
      const { room, auth } = scope(request, 'host');
      if (path === '/api/host/start') {
        requireValue(value.code === undefined || value.code === room.code, 'Open the host controls for this room.');
        rooms.start(room, now);
      }
      if (path === '/api/host/kick') {
        requireValue(value.code === undefined || value.code === room.code, 'Open the host controls for this room.');
        requireValue(isInteger(value.seat, 1, 6) && isInteger(value.week, 1), 'Select a player and week.');
        requireValue(value.preventRejoin === undefined || typeof value.preventRejoin === 'boolean', 'Choose Yes or No.');
        rooms.kick(room, value.seat, value.week, now, value.preventRejoin);
      }
      if (path === '/api/host/approve') {
        requireValue(isId(value.requestId, 32), 'Select a recovery request.');
        requireValue(value.code === undefined || value.code === room.code, 'Open the host controls for this room.');
        rooms.approve(room, value.requestId, now);
      }
      return json(response, 200, { snapshot: snapshot(room, auth) });
    }
    case '/api/host/end': {
      const { room, auth } = scope(request, 'host');
      if (auth.role !== 'host') throw new RoomError(403, 'This action belongs to the dedicated host.');
      requireValue(value.code === room.code, 'Open the dedicated host controls for this room.');
      rooms.end(room);
      return json(response, 200, { snapshot: snapshot(room, auth) });
    }
    case '/api/bulletin/continue': {
      const { room, auth } = scope(request, 'player');
      requireValue(value.code === room.code && isText(value.key, 500), 'Open the event newspaper for this room.');
      rooms.acknowledgeBulletin(room, auth.seat, value.key);
      return json(response, 200, { snapshot: snapshot(room, auth) });
    }
    case '/api/action': {
      const { room, auth } = scope(request, 'player');
      const receipt = rooms.action(room, parseCommand(value.command, auth.seat), now);
      return json(response, 200, { receipt, snapshot: snapshot(room, auth) });
    }
    default:
      throw new RoomError(404, 'Unknown endpoint.');
  }
}

const mime = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.mp3': 'audio/mpeg',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
};

function mediaRange(header, size) {
  if (!header) return undefined;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!match || (!match[1] && !match[2])) return null;
  const suffix = !match[1];
  const requested = Number(suffix ? match[2] : match[1]);
  const start = suffix ? Math.max(0, size - requested) : requested;
  const end = !suffix && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  return Number.isSafeInteger(requested) && Number.isSafeInteger(end) && start <= end ? { start, end } : null;
}

async function serve(request, response) {
  try {
    const url = new URL(request.url, 'http://localhost');
    const path = decodeURIComponent(url.pathname);
    if (path === '/healthz' && request.method === 'GET') return json(response, 200, { ok: true });
    if (path.startsWith('/api/')) return await api(request, response, path, url.searchParams);
    if (!['GET', 'HEAD'].includes(request.method)) throw new RoomError(405, 'Method unavailable.');
    const entry = ['/', '/network', '/network/', '/display', '/display/'].includes(path);
    if (!entry && !path.startsWith('/assets/')) throw new RoomError(404, 'Page not found.');
    const file = resolve(web, entry ? 'index.html' : '.' + path);
    if (!file.startsWith(web + sep)) throw new RoomError(404, 'File not found.');
    const info = await stat(file).catch(() => null);
    if (!info?.isFile()) throw new RoomError(404, entry ? 'Run npm run build to create the browser entry.' : 'File not found.');
    const extension = extname(file);
    const media = extension === '.mp3';
    const range = media && request.method === 'GET' ? mediaRange(request.headers.range, info.size) : undefined;
    if (range === null) {
      return response.writeHead(416, { 'Accept-Ranges': 'bytes', 'Content-Range': 'bytes */' + info.size }).end();
    }
    response.writeHead(range ? 206 : 200, {
      'Content-Type': mime[extension] || 'application/octet-stream',
      'Content-Length': range ? range.end - range.start + 1 : info.size,
      ...(media ? { 'Accept-Ranges': 'bytes' } : {}),
      ...(range ? { 'Content-Range': 'bytes ' + range.start + '-' + range.end + '/' + info.size } : {}),
      'Cache-Control': entry ? 'no-cache' : 'public, max-age=31536000, immutable',
      'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    });
    if (request.method === 'HEAD') response.end();
    else {
      const stream = createReadStream(file, range);
      response.once('close', () => stream.destroy());
      stream.on('error', () => response.destroy()).pipe(response);
    }
  } catch (error) {
    if (response.headersSent || response.destroyed) return;
    if (error instanceof RoomError) return json(response, error.status, { error: error.message });
    if (error instanceof URIError) return json(response, 400, { error: 'Invalid URL.' });
    console.error('FastLaneFamily request failed:', error.name, error.code ?? '');
    json(response, 500, { error: 'The room server could not complete the request.' });
  }
}

const server = tls ? createHttpsServer({
  cert: readFileSync(env.FASTLANE_TLS_CERT), key: readFileSync(env.FASTLANE_TLS_KEY),
}, serve) : createHttpServer(serve);
const ws = new WebSocketServer({ noServer: true, maxPayload: 1024 });
const castWs = new WebSocketServer({ noServer: true, maxPayload: castPayloadLimit });

server.on('upgrade', (request, socket, head) => {
  const reject = () => socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
  if (request.url !== '/live' || !originAllowed(request)) return reject();
  try {
    const { room, auth } = scope(request);
    const saved = credential(request);
    const key = room.code + ':' + auth.role + ':' + (auth.seat ?? '');
    const liveServer = allowsTurnCast(room) ? castWs : ws;
    liveServer.handleUpgrade(request, socket, head, client => {
      const previous = sockets.get(key);
      const connection = { socket: client, key, code: room.code, role: auth.role, seat: auth.seat, token: saved.token };
      sockets.set(key, connection);
      clearInactiveCast(room);
      if (previous) discardPendingCast(previous);
      if (previous?.socket.readyState === WebSocket.OPEN) {
        previous.socket.send(JSON.stringify({ type: 'replaced' }));
        previous.socket.close(4001, 'Session replaced');
      }
      client.alive = true;
      client.on('pong', () => { client.alive = true; });
      if (liveServer === castWs) client.on('message', (data, binary) => castMessage(connection, data, binary));
      else client.on('message', () => client.close(1008, 'Use the action endpoint.'));
      client.on('error', () => client.terminate());
      client.on('close', () => {
        discardPendingCast(connection);
        if (sockets.get(key) !== connection) return;
        sockets.delete(key);
        if (auth.seat) {
          const current = rooms.load(room.code);
          if (current) {
            if (rooms.authorize(current, saved.token)) rooms.setPresence(current, auth.seat, false, Date.now());
            clearInactiveCast(current);
          }
        }
      });
      const revision = room.revision;
      if (auth.seat) rooms.setPresence(room, auth.seat, true, Date.now());
      if (room.revision === revision) client.send(JSON.stringify(snapshot(room, auth)));
      if (room.mode === 'turn-cast' && auth.role === 'host') sendCast(connection, currentCast(room));
    });
  } catch {
    reject();
  }
});

setInterval(() => rooms.tick(Date.now()), 100).unref();
setInterval(() => {
  for (const { socket } of sockets.values()) {
    if (socket.readyState !== WebSocket.OPEN) continue;
    if (!socket.alive) socket.terminate();
    else {
      socket.alive = false;
      socket.ping();
    }
  }
  const now = Date.now();
  for (const [key, bucket] of requests) if (bucket.reset <= now) requests.delete(key);
}, 15_000).unref();

server.listen(port, bind, () => {
  console.log('FastLaneFamily listening on ' + protocol + '//' + bind + ':' + port);
});

