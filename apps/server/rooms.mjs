import { randomBytes, randomInt, createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { defaultRelease, isGameVersion, releases } from '../../packages/game-core/releases.ts';
import { apply, beginWeek, createMatch, portraitForSeat, portraits, projectPlayer, projectPublic, removeSeat, resetRemovedSeat, restoreSeat } from '../../packages/game-core/index.ts';
import { tripDeadline, tripRevision } from '../../packages/game-core/travel-redirect.ts';
import { activeWorkClothes } from '../../packages/game-core/retail.ts';
import { isTravelMode } from '../../packages/game-core/travel-modes.ts';

const roomAlphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const lobbyLifetime = 2 * 60 * 60 * 1000;
const requestLifetime = 5 * 60 * 1000;

export const newToken = () => randomBytes(32).toString('base64url');
export const verifier = token => createHash('sha256').update(token).digest('hex');
export const normalizeCode = value => typeof value === 'string' ? value.trim().toUpperCase() : '';
export const validCode = code => /^[A-HJ-NP-Z2-9]{6}$/.test(code);

export class RoomError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function requireRoom(condition, status, message) {
  if (!condition) throw new RoomError(status, message);
}

function rosterEntry({ id, name, portrait, presence }) {
  return { id, name, portrait: portrait ?? portraitForSeat(id), presence };
}

function lobbyPortraits(room) {
  const taken = room.seats.map(seat => seat.portrait ?? portraitForSeat(seat.id));
  const preferred = portraitForSeat(room.seats.length + 1);
  const automatic = taken.includes(preferred) ? portraits.find(({ id }) => !taken.includes(id))?.id : preferred;
  return { taken, automatic };
}

export function isPlayerManagedMode(mode) {
  return mode === 'turn-based' || mode === 'device-turns';
}

export function allowsTurnCast(room) {
  return room.mode === 'turn-cast' || (room.mode === 'device-turns' && !room.hidePlayerTurns);
}

export function canManage(room, session) {
  return session.role === 'host' || (isPlayerManagedMode(room.mode) && session.seat === (room.managerSeat ?? 1));
}

export function blockedSeats(room) {
  return room.match?.phase === 'over' ? [] : room.seats.filter(seat => seat.blocked).map(({id,name}) => ({id,name}));
}

export function pendingRejoins(room, now = Date.now()) {
  return room.requests.filter(request => request.status === 'pending' && request.expires > now).map(request => ({
    id: request.id,
    seat: request.seat,
    name: room.seats[request.seat - 1].name,
  }));
}

export function turnBulletin(room, board) {
  if (!room.mode || room.mode === 'simultaneous' || room.match?.phase !== 'active') return null;
  const view = board ?? projectPublic(room.match);
  if (view.openingUpdatesPending) return null;
  if (room.mode !== 'turn-cast' && view.active !== view.seats[0]?.id) return null;
  const story = view.town.news ?? (room.mode === 'turn-cast' || view.week > 1 ? view.eventNews : null);
  if (!story) return null;
  const week = view.newsWeek ?? view.week;
  const key = JSON.stringify([week, story.title]);
  return key === room.acknowledgedBulletin ? null : { key, week, headline: story.title, info: story.info };
}

// Only the public projection can be reused, and only during one synchronous broadcast.
export function broadcastSnapshots(room) {
  const now = Date.now();
  let board;
  const sharedBoard = () => board ??= projectPublic(room.match);
  return session => snapshot(room, session, now, sharedBoard);
}

export function snapshot(room, session, now = Date.now(), publicBoard = projectPublic) {
  const match = room.match;
  const hidesPlayerTurns = room.mode === 'device-turns' && room.hidePlayerTurns;
  const hiddenTurn = hidesPlayerTurns &&
    (match?.phase !== 'active' || match.active !== session.seat || match.seats[session.seat - 1]?.phase !== 'playing');
  const game = !match ? null : hiddenTurn
    ? { week: match.week, phase: match.phase, active: match.active, winners: [...match.winners] }
    : hidesPlayerTurns ? projectPublic(match) : publicBoard(match);
  if (game && hidesPlayerTurns && !hiddenTurn) game.seats = game.seats.filter(seat => seat.id === session.seat);
  // Freeze public pawns too, without exposing the private route or redirect quote.
  for (const current of game?.seats ?? []) {
    const pausedAt = room.seats[current.id - 1]?.pausedAt;
    if (pausedAt != null && current.trip && !current.trip.hold) current.trip.hold = {pausedAt};
  }
  const view = {
    type: 'snapshot', grid: room.grid === true,
    gameVersion: room.gameVersion ?? '2',
    role: session.role,
    mode: room.mode ?? 'simultaneous',
    code: room.code,
    capacity: room.capacity,
    revision: room.revision,
    serverTime: now,
    game,
    ...(room.mode && room.mode !== 'simultaneous'
      ? { bulletin: hiddenTurn ? null : turnBulletin(room, game) } : {}),
    ...(room.mode === 'device-turns' ? { hidePlayerTurns: room.hidePlayerTurns ?? false } : {}),
    seats: room.seats.filter(seat => match?.seats[seat.id - 1]?.phase !== 'removed' || match?.winners.includes(seat.id)).map(rosterEntry),
  };
  // The board can be shared with other sessions. Keep the TV wardrobe off that object.
  if ((session.role === 'display' || session.role === 'host') && game?.phase === 'active' && !room.endedByHost) {
    for (const current of game.seats ?? []) {
      if (!current.trip || current.phase !== 'playing' || (game.active != null && current.id !== game.active)) continue;
      const {trip, retail} = match.seats[current.id - 1];
      if (!isTravelMode(trip?.mode)) continue;
      const clothes = retail?.clothes && activeWorkClothes(retail);
      const outfit = !retail?.clothes ? 'unknown' : !clothes ? 'empty' :
        ['threads-casual', 'threads-dress', 'threads-business'].includes(clothes.id) ? clothes.id : 'unknown';
      view.travelLooks ??= {};
      view.travelLooks[current.id] = {mode: trip.mode, outfit};
    }
  }
  if (room.endedByHost) view.endedByHost = true;
  if (canManage(room, session)) {
    view.pending = pendingRejoins(room, now);
    view.blocked = blockedSeats(room);
  }
  if (session.role === 'player') {
    if (canManage(room, session)) view.manager = true;
    view.seat = session.seat;
    if (match?.continuation?.includes(session.seat)) view.canContinue = true;
    if (match?.seats[session.seat - 1]?.phase === 'retired') view.retired = true;
    view.timeExhaustedWeek = match?.seats[session.seat - 1]?.timeExhaustedWeek;
    view.player = match && !hiddenTurn ? projectPlayer(match, session.seat) : null;
  }
  return view;
}

export function openRooms(path, { grace, briefing, changed }) {
  const database = new DatabaseSync(path);
  database.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL;');
  database.exec('CREATE TABLE IF NOT EXISTS rooms (code TEXT PRIMARY KEY, body TEXT NOT NULL) STRICT');
  const getRow = database.prepare('SELECT body FROM rooms WHERE code = ?');
  const allRows = database.prepare('SELECT body FROM rooms');
  const store = database.prepare('INSERT INTO rooms(code, body) VALUES(?, ?) ON CONFLICT(code) DO UPDATE SET body = excluded.body');

  const load = code => {
    const row = validCode(code) && getRow.get(code);
    return row ? JSON.parse(row.body) : null;
  };

  // A complete room revision, including the core command receipts, commits in one SQLite write.
  const save = (room, notify = true) => {
    room.revision++;
    store.run(room.code, JSON.stringify(room));
    if (notify) changed(room);
    return room;
  };

  function expirePresence(room, now) {
    let expired = false;
    for (const seat of room.seats) {
      if (seat.presence !== 'recovering' || seat.dropAt > now) continue;
      seat.presence = 'dropped';
      seat.dropAt = null;
      expired = true;
    }
    return expired;
  }

  function get(code, now = Date.now()) {
    const room = load(normalizeCode(code));
    requireRoom(room && !(!room.match && now - room.created >= lobbyLifetime), 404, 'Room code not found or expired.');
    if (expirePresence(room,now)) save(room);
    return room;
  }

  function authorize(room, token, { allowDropped = false } = {}) {
    if (!token) return null;
    const hash = verifier(token);
    if (hash === room.host) return { role: 'host' };
    const seat = room.seats.find(seat => seat.token === hash && seat.presence !== 'removed');
    if (!seat || (!allowDropped && seat.presence === 'dropped')) return null;
    return { role: 'player', seat: seat.id };
  }

  function makeSeat(id, name, portrait, token, now, targets) {
    return {
      id, name, portrait: portrait ?? portraitForSeat(id), token: verifier(token),targets,
      presence: 'recovering', dropAt: now + grace,
    };
  }

  function create({ gameVersion = defaultRelease, capacity, seed, mode, name, portrait, advancedFood, studyPercent, careerTime, transportProfile, home, startingCash, hidePlayerTurns = false,
    openingProfile, initialScene, cbcPenalty, targets }, now) {
    requireRoom(isGameVersion(gameVersion), 400, `Choose a game version from ${releases.map(v => 'V'+v).join(', ')}.`);
    let code;
    do {
      code = Array.from({ length: 6 }, () => roomAlphabet[randomInt(roomAlphabet.length)]).join('');
    } while (load(code));
    const token = newToken();
    const recoverySecret = newToken();
    const playerManaged = isPlayerManagedMode(mode);
    const room = save({
      schemaVersion: 1, gameVersion, code, capacity, mode, seed, advancedFood, studyPercent, careerTime, transportProfile, home, startingCash,
      openingProfile, initialScene, cbcPenalty, created: now, revision: 0,
      ...(gameVersion === '2.4' || gameVersion === '2.3' ? {grid:true} : {}),
      ...(mode === 'device-turns' ? { hidePlayerTurns } : {}),
      host: playerManaged ? null : verifier(token), hostRecovery: verifier(recoverySecret),
      seats: playerManaged ? [makeSeat(1, name, portrait, token, now,targets)] : [],
      requests: [], match: null, briefingUntil: null,
    });
    return { room, token, recoverySecret };
  }

  function recoverHost(room, secret, now) {
    requireRoom(room.hostRecovery && verifier(secret) === room.hostRecovery, 403, 'The host recovery secret is invalid or has already been used.');
    const token = newToken();
    if (isPlayerManagedMode(room.mode)) grant(room, room.seats[(room.managerSeat ?? 1)-1], verifier(token), now);
    else room.host = verifier(token);
    room.hostRecovery = null;
    save(room);
    return token;
  }

  function displayCredential(room) {
    const token = newToken();
    room.display = verifier(token);
    save(room);
    return token;
  }

  function displaySnapshot(room, token, knownRevision) {
    requireRoom(room.display && verifier(token) === room.display, 403, 'Open the TV display from the host controls.');
    if (knownRevision === `${room.code}:${room.revision}`) {
      return { unchanged: true, code: room.code, revision: room.revision, serverTime: Date.now() };
    }
    return snapshot(room, { role: 'display' });
  }

  function admission(room) {
    return {
      code: room.code, gameVersion: room.gameVersion ?? '2', capacity: room.capacity, mode: room.mode ?? 'simultaneous', advancedFood: room.advancedFood ?? false, open: !room.match,
      ...(room.mode === 'device-turns' ? { hidePlayerTurns: room.hidePlayerTurns ?? false } : {}),
      ended: room.match?.phase === 'over',
      openSeats: room.match ? 0 : room.capacity - room.seats.length,
      ...(!room.match ? { portraits: lobbyPortraits(room) } : {}),
      dropped: room.match?.phase === 'over' ? [] : room.seats.filter(seat => seat.presence === 'dropped' && !seat.blocked).map(({ id, name }) => ({ id, name })),
    };
  }

  function join(room, name, portrait, now, targets) {
    const { taken, automatic } = lobbyPortraits(room);
    requireRoom(room.match || !taken.includes(portrait), 409, 'That portrait has become unavailable. Choose another portrait.');
    requireRoom(!room.match && room.seats.length < room.capacity, 409, 'The lobby is full or the game has started.');
    const token = newToken();
    const seat = makeSeat(room.seats.length + 1, name, portrait ?? automatic, token, now,targets);
    room.seats.push(seat);
    save(room);
    return { token, seat: seat.id };
  }

  function setPresence(room, id, connected, now) {
    const seat = room.seats[id - 1];
    if (!seat || seat.presence === 'dropped' || seat.presence === 'removed') return;
    const presence = connected ? 'connected' : 'recovering';
    if (presence === seat.presence) return;
    seat.presence = presence;
    seat.dropAt = connected ? null : now + grace;
    save(room);
  }

  function rejoin(room, id, token, now, returnToken) {
    requireRoom(room.match?.phase !== 'over', 409, 'This match has ended.');
    const seat = room.seats[id - 1];
    requireRoom(seat?.presence === 'dropped' && !seat.blocked, 409, 'Select a dropped seat that is still available.');
    if (authorize(room, token, { allowDropped: true })?.seat === id ||
        (returnToken && seat.returnProof === verifier(returnToken))) {
      const nextToken = newToken();
      grant(room, seat, verifier(nextToken), now);
      save(room);
      return { token: nextToken, seat: id };
    }
    const recoveryToken = newToken();
    room.requests.push({
      id: randomBytes(12).toString('base64url'), seat: id, proof: verifier(recoveryToken),
      expires: now + requestLifetime, status: 'pending',
    });
    save(room);
    return { recoveryToken };
  }

  function grant(room, seat, tokenHash, now, approvedId) {
    const player = room.match?.seats[seat.id - 1];
    if (player?.phase === 'removed') {
      // Older persisted kicks predate the clean replacement rule.
      if (!player.freshReturn) resetRemovedSeat(room.match,seat.id,room);
      restoreSeat(room.match,seat.id,seat.removedWeek ?? room.match.week);
    } else if (seat.pausedAt != null && player?.trip) {
      const pause = Math.max(0,now - seat.pausedAt);
      player.trip.startedAt += pause;
      player.trip.endsAt += pause;
      if (player.trip.hold) {
        player.trip.hold.pausedAt += pause;
        player.trip.hold.expiresAt += pause;
      }
    }
    delete seat.removedWeek;
    delete seat.wasRetired;
    delete seat.pausedAt;
    delete seat.returnProof;
    seat.token = tokenHash;
    seat.presence = 'recovering';
    seat.dropAt = now + grace;
    for (const request of room.requests) {
      if (request.seat === seat.id) request.status = request.id === approvedId ? 'approved' : 'denied';
    }
  }

  function approve(room, requestId, now) {
    const request = room.requests.find(candidate => candidate.id === requestId && candidate.status === 'pending' && candidate.expires > now);
    const seat = request && room.seats[request.seat - 1];
    requireRoom(seat?.presence === 'dropped' && !seat.blocked && room.match?.phase !== 'over', 409, 'That recovery request is no longer available.');
    grant(room, seat, request.proof, now, request.id);
    // A controller waiting in the background may not see approval within the disconnect grace period.
    seat.dropAt = Math.max(seat.dropAt, request.expires);
    save(room);
  }

  function recovery(room, token, now) {
    const request = room.requests.find(candidate => candidate.proof === verifier(token) && candidate.expires > now);
    requireRoom(request && request.status !== 'denied', 409, 'The recovery request expired or the seat is no longer available.');
    if (request.status === 'pending') return { pending: true };
    const session = authorize(room, token);
    requireRoom(session?.seat === request.seat, 409, 'The seat is no longer reserved for this request.');
    return { seat: request.seat };
  }

  function cancelRecovery(room, token) {
    const request = room.requests.find(candidate => candidate.proof === verifier(token));
    if (request?.status === 'pending') {
      room.requests = room.requests.filter(candidate => candidate !== request);
      save(room);
    }
  }

  function start(room, now) {
    requireRoom(!room.match && room.seats.length > 0, 409, 'Add at least one player before starting.');
    requireRoom(room.mode !== 'turn-based' || room.seats.length === 2, 409, 'Wait for the second player to join before starting.');
    requireRoom(room.mode !== 'turn-cast' || room.seats.length >= 2, 409, 'At least two players must join before starting TV turns.');
    requireRoom(room.mode !== 'device-turns' || room.seats.length >= 2, 409, 'At least two players must join before starting device turns.');
    room.match = createMatch({ names: room.seats.map(({ name }) => name), portraits: room.seats.map(({ id, portrait }) => portrait ?? portraitForSeat(id)),
      mode: isPlayerManagedMode(room.mode) || room.mode === 'turn-cast' ? 'turn-based' : room.mode ?? 'simultaneous', seed: room.seed, advancedFood: room.advancedFood ?? false,
      studyPercent: room.studyPercent, careerTime: room.careerTime, transportProfile:room.transportProfile, economyVersion:2,
      marketWages:room.gameVersion === '2.4',
      grid:(room.gameVersion === '2.4' || room.gameVersion === '2.3') && room.grid === true,
      startingCash:room.startingCash, home:room.home, openingProfile:room.openingProfile, initialScene:room.initialScene, cbcPenalty:room.cbcPenalty,
      targets:room.seats.map(seat=>seat.targets) });
    room.briefingUntil = now + briefing;
    save(room);
  }

  function reconcileBriefing(room, previousWeek, now) {
    if (room.match.phase === 'over') room.briefingUntil = null;
    if (room.match.phase === 'briefing' && room.match.week !== previousWeek) room.briefingUntil = now + briefing;
  }

  function action(room, command, now) {
    const previousWeek = room.match?.week;
    requireRoom(room.match, 409, 'The game has not started.');
    if (turnBulletin(room) && !Object.hasOwn(room.match.receipts, `${command.seat}:${command.id}`)) {
      return { ok: false, message: 'Select Continue on the event newspaper before playing.' };
    }
    const outcome = apply(room.match, command, now);
    if (outcome.state !== room.match) {
      room.match = outcome.state;
      reconcileBriefing(room, previousWeek, now);
      save(room);
    }
    return outcome.receipt;
  }

  function acknowledgeBulletin(room, seat, key) {
    const match = room.match;
    requireRoom(room.mode && room.mode !== 'simultaneous' && match?.phase === 'active' && match.active === seat &&
      match.seats[seat - 1]?.phase === 'playing', 403, 'The active player can continue from the newspaper.');
    if (room.acknowledgedBulletin === key) return;
    requireRoom(turnBulletin(room)?.key === key, 409, 'The event newspaper has changed.');
    room.acknowledgedBulletin = key;
    save(room);
  }

  function unblock(room, id) {
    const seat = room.seats[id - 1];
    requireRoom(seat?.blocked && room.match?.phase !== 'over', 409, 'This seat is not blocked.');
    seat.blocked = false;
    seat.presence = 'dropped';
    save(room);
  }

  function leave(room, id, week, now) {
    requireRoom(room.match && room.match.phase !== 'over' && room.match.week === week, 409, 'The game or week changed. Try again.');
    const seat = room.seats[id - 1];
    requireRoom(seat?.token && seat.presence !== 'dropped' && seat.presence !== 'removed',409,'This seat is no longer connected.');
    if (isPlayerManagedMode(room.mode) && id === (room.managerSeat ?? 1)) {
      const candidates = room.seats.filter(other => other.id !== id && other.token);
      const next = candidates.find(other => other.presence === 'connected') ?? candidates[0];
      if (next) {
        room.managerSeat = next.id;
        room.hostRecovery = null;
      }
    }
    const proof = newToken();
    seat.returnProof = verifier(proof);
    seat.token = null;
    seat.presence = 'dropped';
    seat.dropAt = null;
    if (room.match.seats[id - 1]?.trip) seat.pausedAt = now;
    room.requests = room.requests.filter(request=>request.seat !== id);
    save(room);
    return proof;
  }

  function kick(room, id, week, now, preventRejoin = true) {
    const manager = isPlayerManagedMode(room.mode) && id === (room.managerSeat ?? 1);
    requireRoom(!manager, 409, 'The room manager cannot remove their own seat.');
    requireRoom(room.match && room.match.phase !== 'over' && room.match.week === week, 409, 'The game or week changed. Select the player again.');
    const seat = room.seats[id - 1];
    requireRoom(seat && room.match.seats[id - 1]?.phase !== 'removed', 409, 'This seat has already been removed.');
    delete seat.returnProof;
    delete seat.pausedAt;
    seat.removedWeek = week;
    seat.blocked = preventRejoin;
    seat.presence = preventRejoin ? 'removed' : 'dropped';
    seat.token = null;
    seat.dropAt = null;
    for (const request of room.requests) {
      if (request.seat === id) request.status = 'denied';
    }
    room.match = removeSeat(room.match, id);
    resetRemovedSeat(room.match,id,room);
    reconcileBriefing(room, week, now);
    save(room);
  }

  function end(room) {
    if (room.endedByHost) return;
    requireRoom(room.match && room.match.phase !== 'over', 409, 'There is no game in progress.');
    room.match.phase = 'over';
    delete room.match.continuation;
    for (const seat of room.match.seats) {
      if (seat.phase !== 'removed' && seat.phase !== 'retired') seat.phase = 'finished';
      seat.trip = undefined;
      seat.startPending = undefined;
    }
    room.endedByHost = true;
    room.briefingUntil = null;
    room.requests = [];
    save(room);
  }

  function tick(now) {
    for (const row of allRows.all()) {
      const room = JSON.parse(row.body);
      if (!room.match && now - room.created >= lobbyLifetime) continue;
      let dirty = expirePresence(room,now);
      const previousCount = room.requests.length;
      room.requests = room.requests.filter(request => request.expires > now);
      dirty ||= previousCount !== room.requests.length;
      if (room.match?.phase === 'briefing' && room.briefingUntil <= now) {
        room.match = beginWeek(room.match);
        room.briefingUntil = null;
        dirty = true;
      }
      if (room.match?.phase === 'active') {
        for (const seat of room.match.seats) {
          const trip = seat.trip;
          if (!trip || room.seats[seat.id-1].pausedAt != null || tripDeadline(trip) > now) continue;
          const week = room.match.week;
          const routeRevision = tripRevision(trip);
          const tripId = trip.id;
          const id = 'timer-' + tripId + '-' + routeRevision;
          const timeout = trip.hold ? {type:'expireRedirect',holdId:trip.hold.id} : {type:'finishTravel'};
          const outcome = apply(room.match, { ...timeout, id, week, seat:seat.id, tripId, routeRevision }, now);
          if (outcome.state === room.match) continue;
          room.match = outcome.state;
          reconcileBriefing(room, week, now);
          dirty = true;
        }
      }
      if (dirty) save(room);
    }
  }

  const restartedAt = Date.now();
  for (const row of allRows.all()) {
    const room = JSON.parse(row.body);
    let dirty = false;
    for (const seat of room.seats) {
      if (seat.presence === 'connected') {
        seat.presence = 'recovering';
        seat.dropAt = restartedAt + grace;
        dirty = true;
      }
    }
    if (dirty) save(room, false);
  }
  return { get, load, authorize, create, recoverHost, displayCredential, displaySnapshot, admission,
    join, setPresence, rejoin, approve, recovery, cancelRecovery, start, action, acknowledgeBulletin, kick, leave, unblock, end, tick };
}

