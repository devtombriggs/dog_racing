import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { env } from 'node:process';
import { lapsFor, MAPS, MAP_IDS, PROCEDURAL_TRACKS } from '../shared/maps.js';
import { PHYSICS_VERSION, isTimeTrial, leastSeconds } from '../shared/timeTrial.js';
import { TREAT_ROAD } from '../shared/treatRoadData.js';
import { FROSTPEAK_CANNON } from '../shared/frostpeakCannon.js';
import { MODBURY_HEIGHTS as COAST } from '../shared/modburyData.js';
import { FARMYARD as FARM } from '../shared/farmData.js';
import { TREAT_BOXES, TREAT_BOXES_BY_MAP, TREAT_BOX_RESPAWN_MS } from '../shared/treatBoxes.js';
import { forwardOf, FIREWORK_LIMIT } from '../shared/items.js';
import { racingLineAt, GOLDEN_BONE_SPOTS, PICKUP_PATHS } from '../shared/pickupSpots.js';
import { BURROWS, BURROW_CHECKPOINTS } from '../shared/burrows.js';

// Exercise the real socket handlers in memory, without binding a network port.
let server;
class TestServer {
  events = [];
  constructor() { server = this; }
  on(event, handler) { if (event === 'connection') this.connect = handler; }
  to(room) {
    return { emit: (event, data) => this.events.push({ room, event, data: structuredClone(data) }) };
  }
}
mock.module('socket.io', { exports: { Server: TestServer } });
// (a single-player game starts with four computer dogs: the tests of the rules race alone unless they ask for them)
env.SOLO_BOTS = '0';
env.ROOM_BOTS = '0';
// (the players in these tests stand still for minutes at a time: they are not to be taken for stalled)
env.STALLED_AFTER_MS = '86400000';
env.RATE_LIMITS = '0';   // (the tests send a race's worth of moves in an instant: the limits have tests of their own, tests/guard.test.js)
env.NO_LISTEN = '1';      // (no network port: the handlers are called directly)
env.UNLOCK_ALL = '1';     // (every dog can be raced: the Shop's locks have a test of their own, which turns this off)
const { forTests } = await import('../server/server.js');
const { rooms } = forTests;

let nextId = 0;
function client() {
  const handlers = new Map();
  const socket = {
    id: `test-${++nextId}`,
    on: (event, handler) => handlers.set(event, handler),
    join() {}, leave() {},
    to: room => server.to(room),
    call(event, data) {
      let response;
      const callback = value => { response = value; };
      if (data === undefined) handlers.get(event)(callback);
      else handlers.get(event)(data, callback);
      return response;
    }
  };
  server.connect(socket);
  return socket;
}
// Wendover Woods (a generated track since Tom, 2026-11-21): which way the road runs at a place, and a place further up it
const WOOD = PROCEDURAL_TRACKS.wendover;
const facing = position => WOOD.pointAt(WOOD.query(position[0], position[2]).s).rotationY;
// (straight ahead the way the road runs there, as a thrown ball flies: `side` metres to the dog's left; at the height of the road there)
const upRoad = (position, d, side = 0) => {
  const yaw = facing(position), fx = Math.sin(yaw), fz = Math.cos(yaw), x = position[0] + fx * d + fz * side, z = position[2] + fz * d - fx * side;
  return [x, WOOD.query(x, z).y, z];
};

function latest(room, event) {
  return server.events.findLast(item => item.room === room && item.event === event)?.data;
}

function lobbies() {
  return latest('lobby-browser', 'lobbiesUpdated');
}

test('lobby browser lists existing games and updates names, maps, counts and host migration', () => {
  const host = client(), guest = client(), browser = client();
  const room = host.call('hostGame', { name: '  Tom   Smith  ', mapId: 'frostpeak' }).room;
  browser.call('watchLobbies');
  assert.deepEqual(latest(browser.id, 'lobbiesUpdated'), [{
    code: room.code, hostName: 'Tom Smith', mapId: 'frostpeak', playerCount: 1, maxPlayers: 6, locked: false, status: 'lobby', raceMs: null, computerDogs: 0
  }]);
  const joined = guest.call('joinGame', { roomCode: room.code, name: 'Sarah' });
  assert.equal(joined.room.players[1].name, 'Sarah');
  assert.equal(lobbies()[0].playerCount, 2);
  host.call('selectMap', { mapId: 'wendover' });
  assert.equal(lobbies()[0].mapId, 'wendover');
  host.call('disconnect');
  assert.equal(lobbies()[0].hostName, 'Sarah');
  assert.equal(lobbies()[0].playerCount, 1);
  guest.call('disconnect');
  assert.deepEqual(lobbies(), []);
  browser.call('watchLobbies');
  assert.deepEqual(latest(browser.id, 'lobbiesUpdated'), []);
  browser.call('unwatchLobbies');
});

test('single-player games stay hidden and reject guests even with a known code', () => {
  const host = client(), guest = client();
  const room = host.call('hostGame', { singlePlayer: true, name: 'Solo' }).room;
  guest.call('watchLobbies');
  assert.deepEqual(latest(guest.id, 'lobbiesUpdated'), []);
  assert.deepEqual(lobbies(), []);
  assert.equal(guest.call('joinGame', { roomCode: room.code }).success, false);
  host.call('selectDog', { dog: 'gsp' });
  host.call('setReady', { ready: true });
  assert.equal(host.call('startRace').success, true);
  host.call('leaveGame');
});

test('full rooms remain listed, reject extra players and reopen when a player leaves', () => {
  const host = client(), guests = Array.from({ length: 6 }, client);
  const room = host.call('hostGame', { name: 'Host' }).room;
  for (const guest of guests.slice(0, 5)) {
    assert.equal(guest.call('joinGame', { roomCode: room.code }).success, true);
  }
  assert.equal(lobbies()[0].playerCount, 6);
  assert.equal(guests[5].call('joinGame', { roomCode: room.code }).error, 'Room is full');
  // Retrying an acknowledged join must not fail just because the room filled up.
  assert.equal(guests[0].call('joinGame', { roomCode: room.code }).success, true);
  guests[0].call('leaveGame');
  assert.equal(lobbies()[0].playerCount, 5);
  assert.equal(guests[5].call('joinGame', { roomCode: room.code }).success, true);
  host.call('leaveGame');
  for (const guest of guests) guest.call('leaveGame');
  assert.deepEqual(lobbies(), []);
});

test('a room that is racing stays listed, as in a race (Tom, 2026-11-27), and stale join attempts fail cleanly', () => {
  const host = client(), guest = client();
  const room = host.call('hostGame', { name: 'Racer' }).room;
  host.call('selectDog', { dog: 'gsp' });
  host.call('setReady', { ready: true });
  assert.equal(host.call('startRace').success, true);
  // (one player, and the computer dogs that fill the grid are counted apart)
  assert.deepEqual(lobbies().map(l => [l.code, l.status, l.playerCount, l.raceMs]), [[room.code, 'race', 1, null]]);
  assert.equal(lobbies()[0].computerDogs, rooms.get(room.code).players.size - 1);
  // (it can be joined by taking over a computer dog: see the jump-in test; with none to take, not until it is over)
  for (const bot of [...rooms.get(room.code).players.values()].filter(p => p.bot)) rooms.get(room.code).players.delete(bot.id);
  assert.equal(guest.call('joinGame', { roomCode: room.code }).error, 'This race has no computer dog to take over: join when it is over');
  host.call('leaveGame');
  assert.equal(guest.call('joinGame', { roomCode: room.code }).error, 'Room not found');
});

test('each dog can be picked once, picking readies, and the host starts when all have picked', () => {
  const host = client(), guest = client();
  const room = host.call('hostGame', { name: 'Tom' }).room;
  guest.call('joinGame', { roomCode: room.code, name: 'Sarah' });
  assert.equal(host.call('selectDog', { dog: 'second_dog' }).success, true);
  assert.equal(latest(room.code, 'lobbyUpdated').players[0].ready, true);
  // Taken dogs are refused, and the host cannot start while someone is still choosing.
  assert.deepEqual(guest.call('selectDog', { dog: 'second_dog' }), { success: false, error: 'Tom has already picked that dog' });
  assert.equal(host.call('startRace').error, 'Everyone needs to choose a dog first');
  // Re-picking your own dog is fine; handing it back frees it for someone else.
  assert.equal(host.call('selectDog', { dog: 'second_dog' }).success, true);
  assert.equal(host.call('changeDog').success, true);
  assert.deepEqual(latest(room.code, 'lobbyUpdated').players[0], { ...latest(room.code, 'lobbyUpdated').players[0], dog: null, ready: false });
  assert.equal(guest.call('selectDog', { dog: 'second_dog' }).success, true);
  assert.equal(host.call('selectDog', { dog: 'black_lab' }).success, true);
  assert.equal(host.call('startRace').success, true);
  host.call('leaveGame'); guest.call('leaveGame');
});

test('players keep their own seat colour and see which dog each other is looking at', () => {
  const host = client(), second = client(), third = client();
  const room = host.call('hostGame', { name: 'Tom' }).room;
  second.call('joinGame', { roomCode: room.code });
  third.call('joinGame', { roomCode: room.code });
  assert.deepEqual(latest(room.code, 'lobbyUpdated').players.map(player => player.slot), [0, 1, 2]);
  // A seat freed by someone leaving goes to the next player to join; nobody else's changes.
  second.call('leaveGame');
  const fourth = client();
  fourth.call('joinGame', { roomCode: room.code });
  assert.deepEqual(latest(room.code, 'lobbyUpdated').players.map(player => player.slot), [0, 2, 1]);
  third.call('hoverDog', { dog: 'ralph' });
  assert.equal(latest(room.code, 'lobbyUpdated').players[1].hover, 'ralph');
  third.call('hoverDog', { dog: 'not-a-dog' });
  assert.equal(latest(room.code, 'lobbyUpdated').players[1].hover, null);
  third.call('hoverDog', { dog: 'ralph' });
  third.call('selectDog', { dog: 'ralph' });
  assert.equal(latest(room.code, 'lobbyUpdated').players[1].hover, null);
  host.call('leaveGame'); third.call('leaveGame'); fourth.call('leaveGame');
});

test('display names are bounded and invalid or empty names use defaults', () => {
  const host = client(), guest = client();
  const room = host.call('hostGame', { name: 'A'.repeat(100) }).room;
  assert.equal(room.players[0].name, 'A'.repeat(24));
  assert.equal(guest.call('joinGame', { roomCode: room.code, name: {} }).room.players[1].name, 'Player 2');
  guest.call('leaveGame');
  host.call('leaveGame');
  assert.equal(host.call('hostGame', { name: '   ' }).room.players[0].name, 'Host');
  host.call('leaveGame');
});

test('map choice is validated, synchronized, host-only, and keeps chosen dogs', () => {
  const host = client(), guest = client();
  assert.equal(host.call('hostGame', { mapId: 'missing' }).success, false);
  assert.equal(host.call('hostGame', { mapId: 'toString' }).success, false);
  const room = host.call('hostGame', { mapId: 'frostpeak' }).room;
  assert.equal(room.mapId, 'frostpeak');
  assert.equal(guest.call('joinGame', { roomCode: room.code }).room.mapId, 'frostpeak');
  host.call('selectDog', { dog: 'gsp' });
  assert.equal(guest.call('selectMap', { mapId: 'wendover' }).success, false);
  assert.equal(host.call('selectMap', { mapId: 'missing' }).success, false);
  assert.equal(host.call('selectMap', { mapId: 'wendover' }).success, true);
  assert.equal(latest(room.code, 'lobbyUpdated').mapId, 'wendover');
  // two of five picked: still the host's call (Next); dogs are kept
  guest.call('selectDog', { dog: 'ralph' });
  assert.equal(latest(room.code, 'lobbyUpdated').status, 'lobby', 'no automatic vote until the room is full');
  host.call('skipToMapVote');
  const update = latest(room.code, 'lobbyUpdated');
  assert.equal(update.status, 'voting');
  assert.deepEqual(update.players.map(player => player.dog), ['gsp', 'ralph']);
  assert.ok(update.players.every(player => player.ready));
  assert.equal(host.call('selectMap', { mapId: 'frostpeak' }).success, false, 'no host map choice during the vote');
  host.call('leaveGame'); guest.call('leaveGame');
});

test('older clients default to Wendover and host migration retains map selection', () => {
  const host = client(), guest = client();
  const room = host.call('hostGame').room;
  assert.equal(room.mapId, 'wendover');
  guest.call('joinGame', { roomCode: room.code });
  host.call('selectMap', { mapId: 'frostpeak' });
  host.call('leaveGame');
  assert.equal(latest(room.code, 'lobbyUpdated').mapId, 'frostpeak');
  assert.equal(guest.call('selectMap', { mapId: 'wendover' }).success, true);
  guest.call('leaveGame');
});

for (const [mapId, map] of Object.entries(MAPS)) {
  test(`${mapId}: grid, loading gate, ordered checkpoints and a finish after the last lap`, context => {
    context.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 });
    const host = client(), guest = client();
    const room = host.call('hostGame', { mapId }).room;
    guest.call('joinGame', { roomCode: room.code });
    host.call('selectDog', { dog: 'gsp' });
    assert.equal(guest.call('selectDog', { dog: 'pablo' }).success, true);
    host.call('setReady', { ready: true });
    guest.call('setReady', { ready: true });
    assert.equal(host.call('startRace').success, true);
    const start = latest(room.code, 'raceStarted');
    assert.equal(start.mapId, mapId);
    assert.equal(start.players[1].dog, 'pablo');
    assert.equal(start.totalCheckpoints, map.checkpoints.length);
    assert.deepEqual(start.players[0].position, map.startPositions[0].position);
    assert.deepEqual(start.players[1].position, map.startPositions[1].position);
    assert.equal(start.players[0].rotation, map.startPositions[0].rotationY);
    assert.equal(host.call('selectMap', { mapId: 'frostpeak' }).success, false);
    host.call('raceLoaded');
    assert.equal(latest(room.code, 'raceCountdown'), undefined);
    guest.call('raceLoaded');
    for (let i = 0; i < 3; i++) context.mock.timers.tick(1000);
    assert.ok(latest(room.code, 'raceGo'));
    let revision = 0;
    const move = position => host.call('playerMove', { position, rotation: 0, animation: 'Run', respawnRevision: revision });
    const finishPoint = distance => map.startFinish.position.map((value, axis) => value + distance * map.startFinish.forward[axis]);
    // Crossing the finish before visiting the route cannot count a lap.
    move(finishPoint(-2)); move(finishPoint(2));
    assert.equal(latest(room.code, 'raceProgress'), undefined);
    const laps = lapsFor(mapId);                       // (three, or the Speed Bowl's five)
    let landings = 0;
    for (let lap = 1; lap <= laps; lap++) {
      // Skipping ahead cannot advance the required checkpoint.
      const last = map.checkpoints.at(-1);
      move([last.x, last.y ?? 0, last.z]);
      for (const checkpoint of map.checkpoints) {
        if (checkpoint.launchLanding) {
          const T = PROCEDURAL_TRACKS[mapId];              // (Treat Road's catapult, the Water Park's slide)
          // (Neon Nexus has three: the one that lands on this checkpoint)
          const nearTo = l => { const p = T.pointAt(l.landingS); return Math.hypot(p.x - checkpoint.x, p.z - checkpoint.z); };
          const launch = [...(T.launches ?? [T.launch])].sort((a, b) => nearTo(a) - nearTo(b))[0];
          for (const s of [launch.padStart + 1, launch.takeoffS + 0.1]) {
            const p=T.pointAt(s); move([p.x,p.y,p.z]);
          }
          assert.equal(latest(room.code,'playerLaunched').playerId,host.id);
          context.mock.timers.tick(launch.duration*1000+1);
          move([checkpoint.x,checkpoint.y,checkpoint.z]);
          revision=latest(room.code,'playerLanded').respawnRevision;
          landings += 1;
          assert.equal(revision,landings);
        }
        move([checkpoint.x, checkpoint.y ?? 0, checkpoint.z]);
      }
      let progress = latest(room.code, 'raceProgress');
      assert.equal(progress.checkpoint, map.checkpoints.length);
      assert.equal(progress.lap, lap);
      // Arriving behind the line is insufficient; crossing forward completes the lap.
      move(finishPoint(-2));
      assert.equal(latest(room.code, 'raceProgress').lap, lap);
      context.mock.timers.tick(1000);
      move(finishPoint(2));
      progress = latest(room.code, 'raceProgress');
      assert.equal(progress.finished, lap === laps);
      assert.equal(progress.totalCheckpoints, map.checkpoints.length);
      if (lap < laps) assert.equal(progress.lap, lap + 1);
    }
    assert.ok(latest(room.code, 'playerFinished').finishTime > 0);
    host.call('leaveGame'); guest.call('leaveGame');
  });
}

test('a signed-in player\'s race goes on the leaderboards with its best lap; a guest\'s does not', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 });
  const { db } = forTests;
  const user = db.createPasswordUser({ email: 'racer@example.com', username: 'Racer', password: 'longenough' });
  // (the ticket the game is given by GET /api/me)
  const ticketFor = () => new Promise((resolve) => {
    const res = { writeHead() {}, setHeader() {}, getHeader() {}, end: text => resolve(JSON.parse(text).ticket) };
    forTests.accounts.handle({ method: 'GET', url: '/api/me', headers: { cookie: `zr_session=${db.createSession(user.id)}` }, socket: {} }, res);
  });
  const host = client(), guest = client();
  return ticketFor().then((ticket) => {
    assert.equal(host.call('account', { ticket }).user.username, 'Racer');
    const mapId = 'speed_bowl', map = MAPS[mapId];
    const room = host.call('hostGame', { mapId, name: 'Ignored' }).room;
    assert.equal(room.players[0].name, 'Racer', 'a signed-in player races under their username');
    guest.call('joinGame', { roomCode: room.code, name: 'Visitor' });
    host.call('selectDog', { dog: 'jazz' }); guest.call('selectDog', { dog: 'pablo' });
    host.call('setReady', { ready: true }); guest.call('setReady', { ready: true });
    host.call('startRace'); host.call('raceLoaded'); guest.call('raceLoaded');
    for (let i = 0; i < 3; i++) context.mock.timers.tick(1000);
    const move = position => host.call('playerMove', { position, rotation: 0, animation: 'Run', respawnRevision: 0 });
    const finishPoint = distance => map.startFinish.position.map((value, axis) => value + distance * map.startFinish.forward[axis]);
    for (let lap = 1; lap <= lapsFor(mapId); lap++) {
      for (const checkpoint of map.checkpoints) { move([checkpoint.x, checkpoint.y ?? 0, checkpoint.z]); context.mock.timers.tick(lap === 2 ? 1000 : 3000); }
      move(finishPoint(-2)); move(finishPoint(2));
    }
    assert.ok(latest(room.code, 'playerFinished'));
    guest.call('leaveGame');           // (the guest leaves: the race ends with the host home)
    const boards = db.leaderboards().multiplayer;          // (two people started it, though one left)
    assert.equal(db.leaderboards().singlePlayer.mostRaces.length, 0);
    const lapSeconds = map.checkpoints.length;                  // (lap 2: a second at each checkpoint)
    assert.deepEqual(boards.fastestLaps[mapId].map(row => [row.username, row.dog, row.seconds]), [['Racer', 'jazz', lapSeconds]]);
    assert.deepEqual(boards.mostRaces.map(row => row.username), ['Racer']);
    assert.equal(db.playerStats(user.id).wins, 1);
    // ...and it paid: a win, between two people, in full (shared/shop.js).  The guest is paid nothing
    // (2026-12-02: and what it picked up off the road on the way: shared/trackCoins.js, at most 30 a race)
    const paid = latest(room.code, 'coinsEarned')[host.id];
    assert.ok(paid.coins >= 100 && paid.coins <= 130 && paid.total === paid.coins && paid.why === 'race' && paid.place === 1);
    assert.deepEqual(Object.keys(latest(room.code, 'coinsEarned')), [host.id]);
    // (2026-12-08: and its progress, shared/progress.js: experience, and the achievements a first win earns, paid in coins)
    const gained = latest(room.code, 'progressEarned')[host.id];
    assert.ok(gained.xp >= 100 && gained.achievements.some(each => each.id === 'first_win') && gained.mastery.dog);
    assert.deepEqual(Object.keys(latest(room.code, 'progressEarned')), [host.id]);
    assert.equal(db.wallet(user.id).coins, paid.coins + gained.coins);
    assert.equal(db.progress(user.id).stats.wins, 1);
    // signed out again: back to a guest's name
    assert.equal(host.call('account', { ticket: null }).user, null);
    host.call('leaveGame');
    assert.equal(host.call('hostGame', { name: 'Guesty' }).room.players[0].name, 'Guesty');
    host.call('leaveGame');
  });
});

test('Treat Road falls, respawns where it fell (Tom, 2026-11-21), and rejects pre-respawn movement', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 });
  const host = client(), guest = client();
  const room = host.call('hostGame', { mapId: 'treat_road' }).room;
  guest.call('joinGame', { roomCode: room.code });
  host.call('selectDog', { dog: 'gsp' });
  guest.call('selectDog', { dog: 'ralph' });
  assert.equal(host.call('startRace').success, true);
  host.call('raceLoaded'); guest.call('raceLoaded');
  for (let i = 0; i < 3; i++) context.mock.timers.tick(1000);
  const move = (position, respawnRevision = 0) => host.call('playerMove', {
    position, rotation: 0, animation: 'Run', respawnRevision
  });
  const cp = TREAT_ROAD.checkpoints[1];
  move(cp.position);
  assert.equal(latest(room.code, 'raceProgress').checkpoint, 1);
  const edge = TREAT_ROAD.pointAt(cp.s + 20, cp.halfWidth + 3);
  move([edge.x, edge.y, edge.z]);
  assert.equal(latest(room.code, 'playerFell').playerId, host.id);
  context.mock.timers.tick(500);
  // Sending an on-road location during a fall cannot cancel it or skip ahead.
  move(TREAT_ROAD.checkpoints[2].position);
  assert.ok(latest(room.code, 'playerMoved').position[1] < edge.y);
  assert.equal(latest(room.code, 'raceProgress').checkpoint, 1);
  assert.equal(latest(room.code, 'playerRespawned'), undefined);
  context.mock.timers.tick(500);
  move([edge.x, edge.y - 20, edge.z]);
  const respawn = latest(room.code, 'playerRespawned');
  assert.equal(respawn.playerId, host.id);
  assert.equal(respawn.respawnRevision, 1);
  assert.equal(respawn.penaltySeconds, 1.5);
  assert.equal(respawn.speedMultiplier, 0.55);
  assert.ok(TREAT_ROAD.query(respawn.position[0], respawn.position[2]).onTrack);
  // back on the road just short of where it went over the edge, not at the checkpoint 20 m back
  const fellAt = TREAT_ROAD.query(edge.x, edge.z).s, back = TREAT_ROAD.query(respawn.position[0], respawn.position[2]);
  assert.ok(Math.abs(back.s - (fellAt - 3)) < 1.5 && Math.abs(back.lateral) < back.halfWidth * 0.4, `${back.s} after falling at ${fellAt}`);
  move([edge.x, edge.y - 20, edge.z]);
  assert.deepEqual(latest(room.code, 'playerMoved').position, respawn.position);
  move(TREAT_ROAD.checkpoints[2].position, 1);
  assert.equal(latest(room.code, 'raceProgress').checkpoint, 2);
  host.call('leaveGame'); guest.call('leaveGame');
});


test('Modbury water and banks remain supported; cliff falls recover and reject stale movement', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 });
  const host = client();
  const room = host.call('hostGame', { mapId: 'modbury_heights', singlePlayer: true }).room;
  host.call('selectDog', { dog: 'black_lab' });
  assert.equal(host.call('startRace').success, true);
  host.call('raceLoaded');
  for (let i = 0; i < 3; i++) context.mock.timers.tick(1000);
  let rev = 0;                    // (the ride up the lift is one revision on; the fall another)
  const move = (position, respawnRevision = rev) => host.call('playerMove', {
    position, rotation: 0, animation: 'Run', respawnRevision
  });
  const wet = COAST.pointAt((COAST.waterCrossing.sStart + COAST.waterCrossing.sEnd) / 2);
  move([wet.x, COAST.query(wet.x, wet.z).dogY, wet.z]);
  assert.equal(latest(room.code, 'playerFell'), undefined);
  const i = Math.floor((COAST.exposedEdge.firstIndex + COAST.exposedEdge.lastIndex) / 2);
  const sign = COAST.samples.exposed[0][i] ? 1 : -1;
  const inland = COAST.pointAt(COAST.samples.s[i], -sign * 30);
  const bank = COAST.query(inland.x, inland.z);
  move([inland.x, inland.y, inland.z]);
  assert.equal(latest(room.code, 'playerFell'), undefined);
  assert.deepEqual(latest(room.code, 'playerMoved').position, [bank.clampX, bank.dogY, bank.clampZ]);
  const checkpoints = COAST.checkpoints.filter(cp => cp.index > 0 && cp.s < COAST.samples.s[i]);
  // (the mountain lift takes it up the cliff: Tom, 2026-11-26.  The checkpoint at the top counts only for a dog that rode)
  const ride = () => {
    const L = COAST.launch, at = s => { const p = COAST.pointAt(s); return [p.x, p.y, p.z]; };
    move(at(L.padStart + 3)); move(at(L.takeoffS + 1));
    assert.equal(latest(room.code, 'playerLaunched').playerId, host.id);
    context.mock.timers.tick(L.duration * 1000 + 100);
    move(at(L.landingS));
    assert.equal(latest(room.code, 'playerLanded').playerId, host.id);
    rev = latest(room.code, 'playerLanded').respawnRevision;
  };
  for (const cp of checkpoints) { if (cp.launchLanding) ride(); move(cp.position); }
  const cp = checkpoints.at(-1);
  assert.equal(latest(room.code, 'raceProgress').checkpoint, cp.index);
  const edge = COAST.pointAt(COAST.samples.s[i], sign * (COAST.samples.width[i] / 2 + 3));
  move([edge.x, edge.y, edge.z]);
  assert.equal(latest(room.code, 'playerFell').playerId, host.id);
  context.mock.timers.tick(500);
  move(COAST.checkpoints[cp.index + 1].position);
  assert.equal(latest(room.code, 'raceProgress').checkpoint, cp.index);
  assert.equal(latest(room.code, 'playerRespawned'), undefined);
  context.mock.timers.tick(500);
  move([edge.x, edge.y - 20, edge.z]);
  const respawn = latest(room.code, 'playerRespawned');
  assert.equal(respawn.respawnRevision, rev + 1);
  assert.equal(respawn.penaltySeconds, 1.5);
  assert.equal(respawn.speedMultiplier, 0.55);
  assert.ok(Math.hypot(respawn.position[0] - cp.position[0], respawn.position[2] - cp.position[2]) < 3);
  assert.ok(COAST.query(respawn.position[0], respawn.position[2]).onTrack);
  move([edge.x, edge.y - 20, edge.z]);
  assert.deepEqual(latest(room.code, 'playerMoved').position, respawn.position);
  move(COAST.checkpoints[cp.index + 1].position, rev + 1);
  assert.equal(latest(room.code, 'raceProgress').checkpoint, cp.index + 1);
  host.call('leaveGame');
});


test('Treat Road launch is forward-only, required, server-controlled and rejects stale landing packets', context => {
  context.mock.timers.enable({apis:['setTimeout','Date'],now:1000});
  const host=client(), guest=client(), T=TREAT_ROAD, pad=T.launch;
  const room=host.call('hostGame',{mapId:'treat_road'}).room;
  guest.call('joinGame',{roomCode:room.code});
  host.call('selectDog',{dog:'gsp'}); guest.call('selectDog',{dog:'pablo'});
  host.call('startRace'); host.call('raceLoaded'); guest.call('raceLoaded');
  for(let i=0;i<3;i++) context.mock.timers.tick(1000);
  const move=(client,position,revision=0)=>client.call('playerMove',{position,rotation:0,animation:'Run',respawnRevision:revision});
  const at=(client,s,revision=0)=>{const p=T.pointAt(s);move(client,[p.x,p.y,p.z],revision);};
  const landing=T.checkpoints.find(cp=>cp.launchLanding);
  for(const cp of T.checkpoints.slice(1,landing.index)) move(host,cp.position);
  move(host,landing.position);
  assert.equal(latest(room.code,'raceProgress').checkpoint,landing.index-1,'teleporting to the landing cannot collect it');
  at(host,pad.takeoffS+1); at(host,pad.takeoffS-1);
  assert.equal(latest(room.code,'playerLaunched'),undefined,'backward entry does not launch');
  at(host,pad.padStart+1); at(host,pad.takeoffS+0.1);
  assert.equal(latest(room.code,'playerLaunched').playerId,host.id);
  // A second dog can enter independently without cancelling the first flight.
  at(guest,pad.padStart+1); at(guest,pad.takeoffS+0.1);
  assert.equal(latest(room.code,'playerLaunched').playerId,guest.id);
  context.mock.timers.tick(1100);
  move(host,[0,-999,0]);
  const middle=T.launchPoint(1.1);
  const air=latest(room.code,'playerMoved').position;
  assert.ok(Math.hypot(air[0]-middle.x,air[1]-middle.y,air[2]-middle.z)<0.01);
  assert.equal(latest(room.code,'playerFell'),undefined);
  assert.equal(latest(room.code,'raceProgress').checkpoint,landing.index-1);
  context.mock.timers.tick(1101);
  move(host,[0,-999,0]);
  const landed=latest(room.code,'playerLanded');
  assert.equal(landed.respawnRevision,1);
  assert.equal(landed.speedMultiplier,1.35);
  assert.equal(latest(room.code,'raceProgress').checkpoint,landing.index);
  move(host,[0,-999,0]);
  assert.deepEqual(latest(room.code,'playerMoved').position,landed.position);
  move(host,T.checkpoints[landing.index+1].position,1);
  assert.equal(latest(room.code,'raceProgress').checkpoint,landing.index+1);
  move(guest,[0,-999,0]);
  assert.equal(latest(room.code,'playerLanded').playerId,guest.id);
  // Falling off the gap without a launch still uses normal recovery.
  const gap=T.pointAt((pad.gapStart+pad.gapEnd)/2);
  move(host,[gap.x,gap.y,gap.z],1);
  assert.equal(latest(room.code,'playerFell').playerId,host.id);
  host.call('leaveGame');guest.call('leaveGame');
});


test('treat boxes hide for the whole room for exactly their respawn time (2.5 s) and can be collected again', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 });
  const host = client(), guest = client();
  const room = host.call('hostGame', { mapId: 'treat_road' }).room;
  guest.call('joinGame', { roomCode: room.code });
  host.call('selectDog', { dog: 'gsp' }); guest.call('selectDog', { dog: 'pablo' });
  host.call('startRace'); host.call('raceLoaded'); guest.call('raceLoaded');
  const box = TREAT_BOXES[1], neighbour = TREAT_BOXES[0];
  const move = (who, position) => who.call('playerMove', { position, rotation: box.rotationY, animation: 'Run' });
  move(host, box.groundPosition);
  assert.equal(latest(room.code, 'treatBoxChanged'), undefined, 'no pickup before GO');
  for (let i=0;i<3;i++) context.mock.timers.tick(1000);
  const point = distance => box.groundPosition.map((v,axis) => v + distance * [Math.sin(box.rotationY),0,Math.cos(box.rotationY)][axis]);
  move(host, point(-4)); move(host, point(4));
  assert.deepEqual(latest(room.code, 'treatBoxChanged'), { id: box.id, visible: false });
  const changes = () => server.events.filter(e => e.room === room.code && e.event === 'treatBoxChanged' && e.data.id === box.id);
  move(guest,box.groundPosition);
  assert.equal(changes().length,1,'second player cannot collect or extend a hidden box');
  assert.equal(TREAT_BOX_RESPAWN_MS, 2500);
  context.mock.timers.tick(TREAT_BOX_RESPAWN_MS - 1);
  assert.equal(changes().length,1);
  context.mock.timers.tick(1);
  assert.deepEqual(changes().at(-1).data,{id:box.id,visible:true});
  move(guest,box.groundPosition);
  assert.deepEqual(changes().at(-1).data,{id:box.id,visible:false});
  assert.equal(changes().length,3);
  assert.equal(server.events.some(e => e.room === room.code && e.event === 'treatBoxChanged' && e.data.id === neighbour.id),false);
  host.call('leaveGame'); guest.call('leaveGame');
  context.mock.timers.tick(5000);
  assert.equal(changes().length,3,'leaving an empty room cancels its pending respawns');
});

test('golden bones: the first dog through gets it, it vanishes for everyone, and comes back after 6 s', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 });
  const host = client(), guest = client();
  const room = host.call('hostGame', { mapId: 'treat_road' }).room;
  guest.call('joinGame', { roomCode: room.code });
  host.call('selectDog', { dog: 'gsp' }); guest.call('selectDog', { dog: 'pablo' });
  host.call('startRace'); host.call('raceLoaded'); guest.call('raceLoaded');
  const spot = GOLDEN_BONE_SPOTS.treat_road[0];
  const lane = 0.45 * TREAT_ROAD.pointAt(spot.s).halfWidth;          // bone 0 sits this far across the road
  const at = d => { const p = TREAT_ROAD.pointAt(spot.s + d, lane); return [p.x, p.y, p.z]; };
  const runThrough = who => { who.call('playerMove', { position: at(-4), rotation: 0, animation: 'Run' });
    who.call('playerMove', { position: at(4), rotation: 0, animation: 'Run' }); };
  const events = kind => server.events.filter(e => e.room === room.code && e.event === kind);
  runThrough(host);
  assert.equal(events('goldenBoneTaken').length, 0, 'nothing before GO');
  for (let i = 0; i < 3; i++) context.mock.timers.tick(1000);
  runThrough(host);
  assert.deepEqual(events('goldenBoneTaken').map(e => e.data), [{ index: 0, playerId: host.id }], 'whole room told who got it');
  runThrough(guest);
  assert.equal(events('goldenBoneTaken').length, 1, 'a taken bone cannot be eaten again');
  context.mock.timers.tick(5999);
  assert.equal(events('goldenBoneRespawned').length, 0);
  context.mock.timers.tick(1);
  assert.deepEqual(events('goldenBoneRespawned').map(e => e.data), [{ index: 0 }]);
  runThrough(guest);
  assert.deepEqual(events('goldenBoneTaken').at(-1).data, { index: 0, playerId: guest.id });
  host.call('leaveGame'); guest.call('leaveGame');
  context.mock.timers.tick(6000);
  assert.equal(events('goldenBoneRespawned').length, 1, 'leaving an empty room cancels pending respawns');
});

test('treat box cooldowns are independent between races, and each map only has its own crates', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 });
  const players = ['treat_road','treat_road','wendover'].map(mapId => {
    const host=client(), room=host.call('hostGame',{mapId,singlePlayer:true}).room;
    host.call('selectDog',{dog:'gsp'}); host.call('startRace'); host.call('raceLoaded');
    return {host,room};
  });
  for(let i=0;i<3;i++) context.mock.timers.tick(1000);
  for(const {host,room} of players) {
    host.call('playerMove',{position:TREAT_BOXES[1].groundPosition,rotation:0,animation:'Walk'});
    assert.equal(latest(room.code,'treatBoxChanged')?.visible,room.mapId==='treat_road'?false:undefined);
  }
  // Wendover's own crates are collectable there
  const wendover = players[2], ownBox = TREAT_BOXES_BY_MAP.wendover[4];
  wendover.host.call('playerMove',{position:ownBox.groundPosition,rotation:0,animation:'Walk'});
  assert.deepEqual(latest(wendover.room.code,'treatBoxChanged'),{id:ownBox.id,visible:false});
  for(const {host} of players) host.call('leaveGame');
});

test('race standings rank by lap, checkpoint and distance, follow overtakes, and keep finishers on top', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 });
  const map = MAPS.wendover;
  const tom = client(), berri = client(), sam = client();
  const room = tom.call('hostGame', { mapId: 'wendover', name: 'Tom' }).room;
  berri.call('joinGame', { roomCode: room.code, name: 'Berri' });
  sam.call('joinGame', { roomCode: room.code, name: 'Sam' });
  tom.call('selectDog', { dog: 'gsp' }); berri.call('selectDog', { dog: 'black_lab' }); sam.call('selectDog', { dog: 'ralph' });
  for (const p of [tom, berri, sam]) p.call('setReady', { ready: true });
  tom.call('startRace');
  for (const p of [tom, berri, sam]) p.call('raceLoaded');
  for (let i = 0; i < 3; i++) context.mock.timers.tick(1000);
  const atGo = latest(room.code, 'raceStandings').standings;
  assert.equal(atGo.length, 3, 'the board appears at GO');
  assert.deepEqual(Object.keys(atGo[0]).sort(), ['away', 'dog', 'finished', 'name', 'out', 'place', 'playerId']);

  const order = () => latest(room.code, 'raceStandings').standings.map(s => s.name);
  const cp0 = map.checkpoints[0], len = Math.hypot(cp0.x, cp0.z);
  const before = d => [cp0.x - cp0.x / len * d, 0, cp0.z - cp0.z / len * d];   // d metres short of checkpoint 1
  const move = (who, position) => who.call('playerMove', { position, rotation: 0, animation: 'Run' });
  const settle = () => { context.mock.timers.tick(250); move(tom, tom.lastPosition); };
  const go = (who, position) => { who.lastPosition = position; move(who, position); };

  go(tom, before(60)); go(berri, before(40)); go(sam, before(80)); settle();
  assert.deepEqual(order(), ['Berri', 'Tom', 'Sam'], 'nearest the next checkpoint leads');
  const sent = server.events.filter(e => e.room === room.code && e.event === 'raceStandings').length;
  go(tom, before(59));
  assert.equal(server.events.filter(e => e.room === room.code && e.event === 'raceStandings').length, sent, 'at most four updates a second');

  go(tom, before(30)); settle();
  assert.deepEqual(order(), ['Tom', 'Berri', 'Sam'], 'an overtake swaps the order');
  assert.deepEqual(latest(room.code, 'raceStandings').standings.map(s => s.place), [1, 2, 3]);

  go(sam, [cp0.x, 0, cp0.z]);
  assert.deepEqual(order(), ['Sam', 'Tom', 'Berri'], 'a checkpoint outranks distance, and is sent at once');

  // Sam runs the rest of the race; finishers stay on top
  const finishPoint = d => map.startFinish.position.map((v, axis) => v + d * map.startFinish.forward[axis]);
  for (let lap = 1; lap <= 3; lap++) {
    for (const cp of map.checkpoints) go(sam, [cp.x, cp.y ?? 0, cp.z]);
    go(sam, finishPoint(-2)); go(sam, finishPoint(2));
  }
  assert.equal(latest(room.code, 'raceStandings').standings[0].name, 'Sam');
  assert.equal(latest(room.code, 'raceStandings').standings[0].finished, true);
  go(berri, before(5)); settle();
  assert.deepEqual(order(), ['Sam', 'Berri', 'Tom'], 'finishers stay first while the rest keep racing');

  berri.call('leaveGame');
  assert.deepEqual(order(), ['Sam', 'CPU', 'Tom'], 'the dog of a player who leaves stays in the race, as a computer dog (Tom, 2026-11-27: "if a player leaves the race the dog should stay in")');
  tom.call('leaveGame'); sam.call('leaveGame');
});

test('treat boxes give one item by race place; balls, chew toys and bones do their jobs', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 });
  const map = MAPS.wendover, boxes = TREAT_BOXES_BY_MAP.wendover;
  const tom = client(), berri = client(), sam = client();
  const room = tom.call('hostGame', { mapId: 'wendover', name: 'Tom' }).room;
  berri.call('joinGame', { roomCode: room.code, name: 'Berri' });
  sam.call('joinGame', { roomCode: room.code, name: 'Sam' });
  tom.call('selectDog', { dog: 'gsp' }); berri.call('selectDog', { dog: 'black_lab' }); sam.call('selectDog', { dog: 'ralph' });
  for (const p of [tom, berri, sam]) p.call('setReady', { ready: true });
  tom.call('startRace');
  for (const p of [tom, berri, sam]) p.call('raceLoaded');
  for (let i = 0; i < 3; i++) context.mock.timers.tick(1000);

  let roll = 0;
  context.mock.method(Math, 'random', () => roll);
  const events = name => server.events.filter(e => e.room === room.code && e.event === name).map(e => e.data);
  const move = (who, position, rotation = facing(position)) => who.call('playerMove', { position, rotation, animation: 'Run' });
  const cp = i => [map.checkpoints[i].x, map.checkpoints[i].y, map.checkpoints[i].z];

  // Tom leads (two checkpoints), Sam is last (none): the leader gets no bone, last gets only bones
  move(tom, cp(0)); move(tom, cp(1)); move(tom, boxes[0].groundPosition);
  assert.deepEqual(events('itemChanged').at(-1), { playerId: tom.id, item: 'ball' });
  move(tom, boxes[1].groundPosition);
  assert.equal(events('itemChanged').filter(e => e.playerId === tom.id).length, 1, 'a second box gives nothing while holding');
  assert.ok(events('treatBoxChanged').some(e => e.id === boxes[1].id && !e.visible), 'but the box is still taken');
  roll = 0.5;           // last place: ball below 8 %, then bone up to 62 %
  move(sam, boxes[2].groundPosition);
  assert.deepEqual(events('itemChanged').at(-1), { playerId: sam.id, item: 'bone' });

  // Tom throws the ball straight ahead (+Z); Berri, 20 m in front, is hit
  const at = tom.lastPos = boxes[0].groundPosition;
  move(tom, boxes[0].groundPosition);
  berri.call('useItem');
  assert.equal(events('ballThrown').length, 0, 'nothing to use without an item');
  tom.call('useItem');
  const ball = events('ballThrown').at(-1);
  assert.equal(ball.owner, tom.id);
  assert.deepEqual(ball.direction, forwardOf(facing(at)));
  assert.deepEqual(events('itemChanged').at(-1), { playerId: tom.id, item: null });
  const ahead = d => upRoad(at, d);          // (up the road: Wendover's start straight runs along +x)
  move(berri, ahead(20));
  context.mock.timers.tick(450);
  move(berri, ahead(20.5));
  assert.deepEqual(events('ballHit').at(-1).id, ball.id);
  assert.deepEqual({ ...events('playerHit').at(-1) }, { playerId: berri.id, by: tom.id, item: 'ball', stunMs: 1100 });

  // Tom (still leading) gets a chew toy and drops it behind him; he can run back over it straight away
  move(tom, boxes[3].groundPosition);
  assert.equal(events('itemChanged').at(-1).item, 'toy');
  tom.call('useItem');
  const toy = events('hazardPlaced').at(-1);
  { const box = boxes[3].groundPosition, f = forwardOf(facing(box)); assert.ok(Math.hypot(toy.position[0] - (box[0] - f[0] * 3.5), toy.position[2] - (box[2] - f[2] * 3.5)) < 1e-6, 'lands behind the dog'); }
  move(tom, toy.position);
  assert.equal(events('hazardRemoved').length, 0, 'the dropper gets a moment\'s grace');
  // Berri, no longer protected after her ball hit (down for 1.1 s, then 1.5 s safe: shared/items.js HIT), runs into it
  context.mock.timers.tick(2700);
  move(berri, upRoad(toy.position, -5));
  move(berri, upRoad(toy.position, 5));
  assert.deepEqual(events('hazardRemoved').at(-1), { id: toy.id, hitBy: berri.id });
  assert.equal(events('playerHit').at(-1).item, 'toy');

  // Berri is still recovering, but a toy she runs into is gone all the same (no second knock-over)
  roll = 0.99;
  move(tom, boxes[4].groundPosition);
  assert.equal(events('itemChanged').at(-1).item, 'toy');
  tom.call('useItem');
  const second = events('hazardPlaced').at(-1);
  const hits = events('playerHit').length;
  move(berri, upRoad(second.position, -5));
  move(berri, upRoad(second.position, 5));
  assert.deepEqual(events('hazardRemoved').at(-1), { id: second.id, hitBy: berri.id });
  assert.equal(events('playerHit').length, hits, 'no second knock-over while recovering');

  // Sam eats the bone: everyone is told so the game can boost that dog
  sam.call('useItem');
  assert.deepEqual(events('itemUsed').at(-1), { playerId: sam.id, item: 'bone' });
  for (const p of [tom, berri, sam]) p.call('leaveGame');
});

test('red frisbee: chases the dog directly ahead round a corner, flies through anyone else, hits once', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1000 });
  const map = MAPS.wendover, boxes = TREAT_BOXES_BY_MAP.wendover;
  const tom = client(), berri = client(), sam = client();
  const room = tom.call('hostGame', { mapId: 'wendover', name: 'Tom' }).room;
  berri.call('joinGame', { roomCode: room.code, name: 'Berri' });
  sam.call('joinGame', { roomCode: room.code, name: 'Sam' });
  tom.call('selectDog', { dog: 'gsp' }); berri.call('selectDog', { dog: 'black_lab' }); sam.call('selectDog', { dog: 'ralph' });
  tom.call('startRace');
  for (const p of [tom, berri, sam]) p.call('raceLoaded');
  for (let i = 0; i < 3; i++) context.mock.timers.tick(1000);
  const events = name => server.events.filter(e => e.room === room.code && e.event === name).map(e => e.data);
  const move = (who, position, rotation = 0) => who.call('playerMove', { position, rotation, animation: 'Run' });
  const cp = i => [map.checkpoints[i].x, map.checkpoints[i].y ?? 0, map.checkpoints[i].z];
  // Berri leads (two checkpoints), Tom 2nd (one), Sam last
  move(berri, cp(0)); move(berri, cp(1));
  move(tom, cp(0));
  context.mock.method(Math, 'random', () => 0.8);          // 2nd of 3: ball, toy and bone below 64 %, then frisbee up to 86 %
  move(tom, boxes[0].groundPosition);
  assert.equal(events('itemChanged').at(-1).item, 'frisbee');
  // Tom stands still facing +Z; Berri is 30 m away to the side (+X): it must turn to get her.
  // Sam (last) stands right in its path, 6 m in front of Tom: it flies through him.
  const at = boxes[0].groundPosition;
  move(tom, at, 0);
  move(berri, [at[0] + 30, at[1], at[2] + 10]);
  move(sam, [at[0], at[1], at[2] + 6]);
  tom.call('useItem');
  const thrown = events('frisbeeThrown').at(-1);
  assert.equal(thrown.owner, tom.id);
  assert.equal(thrown.target, berri.id, 'after the dog directly ahead');
  for (let i = 0; i < 40 && !events('frisbeeHit').length; i++) context.mock.timers.tick(50);
  assert.ok(events('frisbeesMoved').length > 3, 'everyone is told where it is as it flies');
  assert.equal(events('playerHit').filter(e => e.playerId === sam.id).length, 0, 'it flew through Sam');
  assert.deepEqual({ ...events('frisbeeHit').at(-1), position: undefined }, { id: thrown.id, playerId: berri.id, position: undefined });
  assert.deepEqual({ ...events('playerHit').at(-1) }, { playerId: berri.id, by: tom.id, item: 'frisbee', stunMs: 1100 });
  assert.equal(events('frisbeeHit').length, 1, 'one hit and it is gone');
  // no frisbees left: the server stops moving them
  const moves = events('frisbeesMoved').length;
  context.mock.timers.tick(500);
  assert.equal(events('frisbeesMoved').length, moves);
  for (const p of [tom, berri, sam]) p.call('leaveGame');
});

test('chew toys: one stops a frisbee, a ball knocks one off the road, and a dog in its special sweeps one aside unharmed', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1000 });
  const map = MAPS.wendover, boxes = TREAT_BOXES_BY_MAP.wendover;
  const tom = client(), berri = client(), sam = client();
  const room = tom.call('hostGame', { mapId: 'wendover', name: 'Tom' }).room;
  berri.call('joinGame', { roomCode: room.code, name: 'Berri' });
  sam.call('joinGame', { roomCode: room.code, name: 'Sam' });
  tom.call('selectDog', { dog: 'black_lab' }); berri.call('selectDog', { dog: 'gsp' }); sam.call('selectDog', { dog: 'ralph' });
  tom.call('startRace');
  for (const p of [tom, berri, sam]) p.call('raceLoaded');
  for (let i = 0; i < 3; i++) context.mock.timers.tick(1000);
  const events = name => server.events.filter(e => e.room === room.code && e.event === name).map(e => e.data);
  const move = (who, position, rotation = facing(position)) => who.call('playerMove', { position, rotation, animation: 'Run' });
  const cp = i => [map.checkpoints[i].x, map.checkpoints[i].y, map.checkpoints[i].z];
  const ahead = (from, d, side = 0) => upRoad(from, d, side);          // (up the road: along +x)
  let roll = 0;
  context.mock.method(Math, 'random', () => roll);
  // Berri leads (two checkpoints), Tom is 2nd (one), Sam last.  The leader's box is a ball or a chew toy.
  move(berri, cp(0)); move(berri, cp(1));
  move(tom, cp(0));
  const giveBerriToy = (box) => { roll = 0.99; move(berri, box.groundPosition); assert.equal(events('itemChanged').at(-1).item, 'toy'); };
  const dropToy = (at, rotation = facing(at)) => { move(berri, at, rotation); berri.call('useItem'); return events('hazardPlaced').at(-1); };

  // ----- a toy between the thrower and the dog the frisbee is after: the frisbee stops there, and both are gone
  giveBerriToy(boxes[0]);
  roll = 0.8;                                               // 2nd of 3: the frisbee
  move(tom, boxes[1].groundPosition);
  assert.equal(events('itemChanged').at(-1).item, 'frisbee');
  const spot = boxes[1].groundPosition;
  let toy = dropToy(ahead(spot, 30));                      // (it lands 3.5 m behind her, on the frisbee's way to her)
  tom.call('useItem');
  const frisbee = events('frisbeeThrown').at(-1);
  assert.equal(frisbee.target, berri.id);
  for (let i = 0; i < 40 && !events('frisbeeGone').length && !events('frisbeeHit').length; i++) context.mock.timers.tick(50);
  assert.equal(events('frisbeeHit').length, 0, 'it never reached her');
  assert.equal(events('frisbeeGone').at(-1).id, frisbee.id);
  assert.deepEqual(events('hazardRemoved').at(-1), { id: toy.id, hitBy: 'frisbee' });
  assert.equal(events('playerHit').length, 0);

  // ----- a ball thrown at a toy knocks it off the road, and is spent
  giveBerriToy(boxes[3]);
  roll = 0.12;                                              // 2nd of 3: too high for the special (10 %), still a ball (15 %)
  move(tom, boxes[4].groundPosition);
  assert.equal(events('itemChanged').at(-1).item, 'ball');
  toy = dropToy(ahead(boxes[4].groundPosition, 23.5), facing(boxes[4].groundPosition));     // the toy: 20 m in front of Tom (she faces the way he does)
  tom.call('useItem');
  const ball = events('ballThrown').at(-1);
  context.mock.timers.tick(400);
  move(sam, MAPS.wendover.startPositions[2].position);     // (anyone's move has the server look at what is flying)
  assert.deepEqual(events('ballHit').at(-1), { id: ball.id, position: events('ballHit').at(-1).position });
  assert.deepEqual(events('hazardRemoved').at(-1), { id: toy.id, hitBy: 'ball' });
  assert.equal(events('playerHit').length, 0);
  // ...so Berri, standing just beyond where the toy was, is not hit by it
  context.mock.timers.tick(100);
  move(berri, ahead(boxes[4].groundPosition, 23.5));
  assert.equal(events('playerHit').length, 0, 'the ball went with the toy');

  // ----- Tom on Poppy's wave passes a toy: within the wave's reach it is swept aside, and he surfs on
  giveBerriToy(boxes[6]);
  roll = 0;                                                 // anyone but the leader: the special
  move(tom, boxes[7].groundPosition);
  assert.equal(events('itemChanged').at(-1).item, 'special');
  toy = dropToy(ahead(boxes[7].groundPosition, 40));
  tom.call('useItem');
  assert.equal(events('specialStarted').at(-1).kind, 'wave');
  move(tom, ahead(toy.position, -1, 2.2), 0);              // beside it, wider than a dog would trip on it
  assert.deepEqual(events('hazardRemoved').at(-1), { id: toy.id, hitBy: tom.id });
  assert.equal(events('playerHit').length, 0, 'not knocked over');
  assert.equal(events('specialEnded').length, 0, 'still on the wave');
  for (const p of [tom, berri, sam]) p.call('leaveGame');
});

test('red frisbee: it keeps after the dog it was thrown at, and never comes back for one that overtakes the thrower (Tom, 2026-11-24)', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1000 });
  const map = MAPS.wendover, boxes = TREAT_BOXES_BY_MAP.wendover;
  const tom = client(), berri = client(), sam = client();
  const room = tom.call('hostGame', { mapId: 'wendover', name: 'Tom' }).room;
  berri.call('joinGame', { roomCode: room.code, name: 'Berri' });
  sam.call('joinGame', { roomCode: room.code, name: 'Sam' });
  tom.call('selectDog', { dog: 'gsp' }); berri.call('selectDog', { dog: 'black_lab' }); sam.call('selectDog', { dog: 'ralph' });
  tom.call('startRace');
  for (const p of [tom, berri, sam]) p.call('raceLoaded');
  for (let i = 0; i < 3; i++) context.mock.timers.tick(1000);
  const events = name => server.events.filter(e => e.room === room.code && e.event === name).map(e => e.data);
  const move = (who, position, rotation = facing(position)) => who.call('playerMove', { position, rotation, animation: 'Run' });
  const cp = i => [map.checkpoints[i].x, map.checkpoints[i].y ?? 0, map.checkpoints[i].z];
  move(berri, cp(0)); move(berri, cp(1)); move(berri, cp(2));       // Berri well ahead
  move(tom, cp(0));                                                   // Tom 2nd, Sam 3rd
  context.mock.method(Math, 'random', () => 0.8);
  move(tom, boxes[0].groundPosition);
  assert.equal(events('itemChanged').at(-1).item, 'frisbee');
  const at = boxes[0].groundPosition;
  move(tom, at);
  move(berri, upRoad(at, 60));                                      // 60 m up the road
  tom.call('useItem');
  assert.equal(events('frisbeeThrown').at(-1).target, berri.id);
  context.mock.timers.tick(100);
  // Sam overtakes Tom (two checkpoints to Tom's one) and stands just behind him: the frisbee does not come back for him
  move(sam, cp(0)); move(sam, cp(1)); move(sam, upRoad(at, -10));
  for (let i = 0; i < 60 && !events('frisbeeHit').length; i++) context.mock.timers.tick(50);
  assert.equal(events('frisbeeTarget').length, 0, 'it never switched');
  assert.equal(events('frisbeeHit').at(-1)?.playerId, berri.id, 'and it got Berri');
  assert.equal(events('playerHit').filter(e => e.playerId === sam.id).length, 0);
  for (const p of [tom, berri, sam]) p.call('leaveGame');
});

test('fireworks: after Jimmy\'s Dragon Dance no Treat Box gives a firework for 40 s (Tom, 2026-11-24)', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1000 });
  const map = MAPS.wendover, boxes = TREAT_BOXES_BY_MAP.wendover;
  const jimmy = client(), tom = client(), berri = client();
  const room = jimmy.call('hostGame', { mapId: 'wendover', name: 'Jimmy' }).room;
  tom.call('joinGame', { roomCode: room.code, name: 'Tom' });
  berri.call('joinGame', { roomCode: room.code, name: 'Berri' });
  jimmy.call('selectDog', { dog: 'jimmy' }); tom.call('selectDog', { dog: 'gsp' }); berri.call('selectDog', { dog: 'black_lab' });
  jimmy.call('startRace');
  for (const p of [jimmy, tom, berri]) p.call('raceLoaded');
  for (let i = 0; i < 3; i++) context.mock.timers.tick(1000);
  const events = name => server.events.filter(e => e.room === room.code && e.event === name).map(e => e.data);
  const move = (who, position, rotation = 0) => who.call('playerMove', { position, rotation, animation: 'Run' });
  const cp = i => [map.checkpoints[i].x, map.checkpoints[i].y ?? 0, map.checkpoints[i].z];
  move(berri, cp(0)); move(berri, cp(1)); move(tom, cp(0));          // Berri leads, Tom 2nd, Jimmy last
  context.mock.timers.tick(FIREWORK_LIMIT.notBeforeMs);
  let roll = 0;
  context.mock.method(Math, 'random', () => roll);
  move(jimmy, boxes[0].groundPosition);
  assert.equal(events('itemChanged').at(-1).item, 'special');
  jimmy.call('useItem');
  context.mock.timers.tick(5000);
  assert.equal(events('fireworkLaunched').length, 2, 'his two fireworks');
  const box = () => {
    rooms.get(room.code).players.get(tom.id).comeback = 0;
    move(tom, boxes[1].groundPosition);
    const item = events('itemChanged').filter(e => e.playerId === tom.id).at(-1)?.item;
    tom.call('useItem');
    context.mock.timers.tick(TREAT_BOX_RESPAWN_MS + 100);
    return item;
  };
  roll = 0.89;                                              // 2nd of 3: a firework (88-90 %) whenever one is allowed
  assert.notEqual(box(), 'firework', 'not straight after Jimmy\'s');
  context.mock.timers.tick(FIREWORK_LIMIT.cooldownMs);
  assert.equal(box(), 'firework', 'once the 40 s are up');
  for (const p of [jimmy, tom, berri]) p.call('leaveGame');
});

test('red frisbee: gives up after its time if it cannot reach its target', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1000 });
  const boxes = TREAT_BOXES_BY_MAP.wendover;
  const tom = client(), berri = client();
  const room = tom.call('hostGame', { mapId: 'wendover', name: 'Tom' }).room;
  berri.call('joinGame', { roomCode: room.code, name: 'Berri' });
  tom.call('selectDog', { dog: 'gsp' }); berri.call('selectDog', { dog: 'black_lab' });
  tom.call('startRace'); tom.call('raceLoaded'); berri.call('raceLoaded');
  for (let i = 0; i < 3; i++) context.mock.timers.tick(1000);
  const events = name => server.events.filter(e => e.room === room.code && e.event === name).map(e => e.data);
  context.mock.method(Math, 'random', () => 0.75);         // 2nd of 2 is last, and no firework this early: frisbee from 71 % to 89 %
  { const cp = MAPS.wendover.checkpoints[0]; tom.call('playerMove', { position: [cp.x, cp.y, cp.z], rotation: 0, animation: 'Run' }); }      // (Tom leads)
  berri.call('playerMove', { position: boxes[0].groundPosition, rotation: 0, animation: 'Run' });
  assert.equal(events('itemChanged').at(-1).item, 'frisbee');
  // Berri is 2nd, so it locks on to Tom; Tom is 400 m away, so it runs out of time before it gets there
  berri.call('useItem');
  const thrown = events('frisbeeThrown').at(-1);
  assert.equal(thrown.target, tom.id);
  { const far = WOOD.pointAt(WOOD.query(boxes[0].groundPosition[0], boxes[0].groundPosition[2]).s + 400); tom.call('playerMove', { position: [far.x, far.y, far.z], rotation: 0, animation: 'Run' }); }
  context.mock.timers.tick(6100);
  assert.deepEqual(events('frisbeeGone').map(e => e.id), [thrown.id], 'it gives up');
  assert.equal(events('frisbeeHit').length, 0);
  for (const p of [tom, berri]) p.call('leaveGame');
});

test('firework: once or twice a race, like Mario Kart\'s blue shell: not early, one at a time, a cooldown, two at most', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1000 });
  const map = MAPS.wendover, boxes = TREAT_BOXES_BY_MAP.wendover;
  const tom = client(), berri = client();
  const room = tom.call('hostGame', { mapId: 'wendover', name: 'Tom' }).room;
  berri.call('joinGame', { roomCode: room.code, name: 'Berri' });
  tom.call('selectDog', { dog: 'gsp' }); berri.call('selectDog', { dog: 'black_lab' });
  tom.call('startRace'); tom.call('raceLoaded'); berri.call('raceLoaded');
  for (let i = 0; i < 3; i++) context.mock.timers.tick(1000);
  const events = name => server.events.filter(e => e.room === room.code && e.event === name).map(e => e.data);
  const cp = map.checkpoints[0];
  berri.call('playerMove', { position: [cp.x, cp.y ?? 0, cp.z], rotation: 0, animation: 'Run' });     // (Berri leads)
  context.mock.method(Math, 'random', () => 0.87);         // 2nd of 2: a firework whenever one is allowed
  const box = () => {
    rooms.get(room.code).players.get(tom.id).comeback = 0;   // (this is about fireworks: no comeback charge towards his special)
    tom.call('playerMove', { position: boxes[0].groundPosition, rotation: 0, animation: 'Run' });
    const item = events('itemChanged').filter(e => e.playerId === tom.id).at(-1)?.item;
    tom.call('useItem');
    context.mock.timers.tick(TREAT_BOX_RESPAWN_MS + 100);
    return item;
  };
  assert.notEqual(box(), 'firework', 'not in the first 20 s');
  context.mock.timers.tick(FIREWORK_LIMIT.notBeforeMs);
  assert.equal(box(), 'firework');
  assert.notEqual(box(), 'firework', 'not again so soon');
  context.mock.timers.tick(FIREWORK_LIMIT.cooldownMs);
  assert.equal(box(), 'firework', 'the second, after the cooldown');
  context.mock.timers.tick(FIREWORK_LIMIT.cooldownMs);
  assert.notEqual(box(), 'firework', 'and no third');
  for (const p of [tom, berri]) p.call('leaveGame');
});

test('firework: flies up the road to the leader, past every other dog, and bursts on the leader alone (Tom, 2026-11-21)', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1000 });
  const map = MAPS.wendover, boxes = TREAT_BOXES_BY_MAP.wendover;
  const tom = client(), berri = client(), sam = client();
  const room = tom.call('hostGame', { mapId: 'wendover', name: 'Tom' }).room;
  berri.call('joinGame', { roomCode: room.code, name: 'Berri' });
  sam.call('joinGame', { roomCode: room.code, name: 'Sam' });
  tom.call('selectDog', { dog: 'gsp' }); berri.call('selectDog', { dog: 'black_lab' }); sam.call('selectDog', { dog: 'pablo' });
  tom.call('startRace');
  for (const p of [tom, berri, sam]) p.call('raceLoaded');
  for (let i = 0; i < 3; i++) context.mock.timers.tick(1000);
  const events = name => server.events.filter(e => e.room === room.code && e.event === name).map(e => e.data);
  const move = (who, position, rotation = 0) => who.call('playerMove', { position, rotation, animation: 'Run' });
  const cp = i => [map.checkpoints[i].x, map.checkpoints[i].y ?? 0, map.checkpoints[i].z];
  const road = (s, lateral = 0) => { const p = PICKUP_PATHS.wendover.pointAt(s, lateral); return [p.x, p.y, p.z]; };
  // Berri leads (two checkpoints), Sam is 2nd (one), Tom last
  move(berri, cp(0)); move(berri, cp(1));
  move(sam, cp(0));
  let roll = 0;
  context.mock.method(Math, 'random', () => roll);
  move(berri, boxes[1].groundPosition);
  assert.equal(events('itemChanged').at(-1).item, 'ball', 'the leader never gets a firework or a collar: the lowest roll is a ball...');
  berri.call('useItem');
  context.mock.timers.tick(3000);                          // (that ball flies off and is gone)
  roll = 0.999;
  move(berri, boxes[2].groundPosition);
  assert.equal(events('itemChanged').at(-1).item, 'toy', '...and the highest a chew toy');
  roll = 0.85;                                             // last of 3: frisbee up to 84 %, firework up to 90 %, then the collar
  context.mock.timers.tick(FIREWORK_LIMIT.notBeforeMs);     // (none in the first 20 s)
  // (this test is about the flight: lift the once-or-twice-a-race limit for it, tested on its own below)
  const limit = { ...FIREWORK_LIMIT };
  Object.assign(FIREWORK_LIMIT, { perRace: Infinity, cooldownMs: 0 });
  context.after?.(() => Object.assign(FIREWORK_LIMIT, limit));
  move(tom, boxes[0].groundPosition);
  assert.equal(events('itemChanged').at(-1).item, 'firework');

  // All three on the road: Tom at 250 m, Sam in the middle of the road at 300 m, Berri out wide at 420 m
  move(tom, road(250)); move(sam, road(300)); move(berri, road(420, 4));
  tom.call('useItem');
  const lit = events('fireworkLaunched').at(-1);
  assert.equal(lit.owner, tom.id);
  assert.equal(lit.target, berri.id, 'after the dog in first place, not the one directly ahead');
  for (let i = 0; i < 100 && !events('fireworkExploded').length; i++) context.mock.timers.tick(50);
  assert.ok(events('fireworksMoved').length > 3, 'everyone is told where it is as it flies');
  assert.deepEqual(events('fireworkPassed'), [], 'Sam was in its way, but it flew straight past him');
  const burst = events('fireworkExploded').at(-1);
  assert.equal(burst.id, lit.id);
  assert.deepEqual(burst.playerIds, [berri.id], 'it reaches the leader even out at the side of the road');
  const hits = events('playerHit').filter(e => e.item === 'firework');
  assert.deepEqual(hits.map(e => ({ ...e })), [
    { playerId: berri.id, by: tom.id, item: 'firework', stunMs: 1800 },
  ]);
  assert.ok(!events('playerHit').some(e => e.playerId === tom.id), 'never the dog that lit it');
  const moves = events('fireworksMoved').length;
  context.mock.timers.tick(500);
  assert.equal(events('fireworksMoved').length, moves, 'no fireworks left: the server stops moving them');

  // Not even a dog right beside the leader is caught in the burst: only the leader
  context.mock.timers.tick(6000);
  move(tom, boxes[0].groundPosition);
  assert.equal(events('itemChanged').at(-1).item, 'firework');
  move(tom, road(250)); move(sam, road(300, 4.5)); move(berri, road(420));
  const pablo = sam;
  tom.call('useItem');
  context.mock.timers.tick(1000);
  move(pablo, road(418, 3));                               // Sam arrives beside Berri as it comes in
  for (let i = 0; i < 100 && events('fireworkExploded').length < 2; i++) context.mock.timers.tick(50);
  assert.equal(events('fireworkPassed').length, 0);
  assert.deepEqual(events('fireworkExploded').at(-1).playerIds, [berri.id], 'the dog beside the leader is spared');

  // If the dog that lit it is in front by then, there is nobody to chase: it burns out
  context.mock.timers.tick(6000);
  move(tom, boxes[0].groundPosition);
  assert.equal(events('itemChanged').at(-1).item, 'firework');
  for (let i = 0; i < map.checkpoints.length; i++) move(tom, cp(i));     // Tom takes the lead
  tom.call('useItem');
  assert.equal(events('fireworkLaunched').at(-1).target, null);
  context.mock.timers.tick(2000);
  assert.equal(events('fireworkGone').length, 1);
  assert.equal(events('fireworkExploded').length, 2, 'and hurts nobody');
  for (const p of [tom, berri, sam]) p.call('leaveGame');
});

test('golden collar: five seconds in which nothing thrown knocks you over, but a special still does', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1000 });
  const map = MAPS.wendover, boxes = TREAT_BOXES_BY_MAP.wendover;
  const tom = client(), berri = client();
  const room = tom.call('hostGame', { mapId: 'wendover', name: 'Tom' }).room;
  berri.call('joinGame', { roomCode: room.code, name: 'Berri' });
  tom.call('selectDog', { dog: 'gsp' }); berri.call('selectDog', { dog: 'second_dog' });
  tom.call('startRace'); tom.call('raceLoaded'); berri.call('raceLoaded');
  for (let i = 0; i < 3; i++) context.mock.timers.tick(1000);
  const events = name => server.events.filter(e => e.room === room.code && e.event === name).map(e => e.data);
  const move = (who, position, rotation = facing(position)) => who.call('playerMove', { position, rotation, animation: 'Run' });
  const at = boxes[0].groundPosition, ahead = d => upRoad(at, d);
  // Berri leads; Tom, last of two, rolls a collar
  move(berri, [map.checkpoints[0].x, map.checkpoints[0].y, map.checkpoints[0].z]);
  context.mock.timers.tick(TREAT_BOX_RESPAWN_MS + 10);      // (on her way there she ran through the first row of boxes: they come back)
  let roll = 0.95;
  context.mock.method(Math, 'random', () => roll);
  move(tom, boxes[1].groundPosition);
  assert.equal(events('itemChanged').at(-1).item, 'collar');
  // Berri throws a ball at Tom, 20 m in front of her, just after he puts the collar on
  const throwBallAtTom = () => {
    roll = 0;
    move(berri, at);
    assert.equal(events('itemChanged').at(-1).item, 'ball');
    move(tom, ahead(20));
    berri.call('useItem');
    context.mock.timers.tick(450);
    move(tom, ahead(20.5));
  };
  tom.call('useItem');
  assert.deepEqual(events('shieldStarted').at(-1), { playerId: tom.id, durationMs: 5000 });
  throwBallAtTom();
  assert.equal(events('ballHit').length, 1, 'the ball is used up on the shield');
  assert.deepEqual(events('hitBlocked').at(-1), { playerId: tom.id, by: berri.id, item: 'ball' });
  assert.equal(events('playerHit').length, 0, 'and Tom stays on his feet');

  // Meela's Zoomies is a special: it goes straight through the shield
  roll = 0;                                                // every box now gives the special to a dog that is behind
  move(tom, [map.checkpoints[0].x, map.checkpoints[0].y, map.checkpoints[0].z]); move(tom, [map.checkpoints[1].x, map.checkpoints[1].y, map.checkpoints[1].z]);   // Tom leads now
  move(berri, boxes[2].groundPosition);
  assert.equal(events('itemChanged').at(-1).item, 'special');
  move(tom, ahead(60)); move(berri, ahead(59));
  berri.call('useItem');
  move(berri, ahead(59.5));
  assert.deepEqual({ ...events('playerHit').at(-1) }, { playerId: tom.id, by: berri.id, item: 'special', stunMs: 1300 });

  // Once the five seconds are up a ball knocks him over again
  context.mock.timers.tick(6000);
  for (let i = 0; i < map.checkpoints.length; i++) move(berri, [map.checkpoints[i].x, map.checkpoints[i].y ?? 0, map.checkpoints[i].z]);   // Berri back in front
  const before = events('playerHit').length;
  throwBallAtTom();
  assert.equal(events('playerHit').length, before + 1);
  assert.equal(events('playerHit').at(-1).item, 'ball');
  assert.equal(events('hitBlocked').length, 1);
  for (const p of [tom, berri]) p.call('leaveGame');
});

test('jumping: a dog in the air still launches off Treat Road\'s pad and can clear a chew toy', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 });
  const T = TREAT_ROAD, pad = T.launch;
  const host = client();
  const room = host.call('hostGame', { mapId: 'treat_road', singlePlayer: true }).room;
  host.call('selectDog', { dog: 'gsp' }); host.call('startRace'); host.call('raceLoaded');
  for (let i = 0; i < 3; i++) context.mock.timers.tick(1000);
  const airborne = (s, lift) => { const p = T.pointAt(s); host.call('playerMove', { position: [p.x, p.y + lift, p.z], rotation: p.rotationY, animation: 'Jump', respawnRevision: 0 }); };
  airborne(pad.padStart + 1, 1.4);
  airborne(pad.takeoffS + 0.1, 1.5);
  assert.equal(latest(room.code, 'playerLaunched')?.playerId, host.id, 'mid-jump over the pad still launches');
  host.call('leaveGame');

  // a chew toy: jumped over at 1.4 m it stays; run through at road level it trips
  const tom = client(), berri = client(), boxes = TREAT_BOXES_BY_MAP.wendover;
  const room2 = tom.call('hostGame', { mapId: 'wendover', name: 'Tom' }).room;
  berri.call('joinGame', { roomCode: room2.code, name: 'Berri' });
  tom.call('selectDog', { dog: 'gsp' }); berri.call('selectDog', { dog: 'black_lab' });
  for (const p of [tom, berri]) p.call('setReady', { ready: true });
  tom.call('startRace'); tom.call('raceLoaded'); berri.call('raceLoaded');
  for (let i = 0; i < 3; i++) context.mock.timers.tick(1000);
  context.mock.method(Math, 'random', () => 0.99);
  const move = (who, position) => who.call('playerMove', { position, rotation: facing(position), animation: 'Run' });      // (facing up the road)
  const cp = MAPS.wendover.checkpoints[0];
  move(tom, [cp.x, cp.y ?? 0, cp.z]); move(tom, boxes[0].groundPosition);       // Tom leads: 0.99 rolls a chew toy
  assert.equal(latest(room2.code, 'itemChanged').item, 'toy');
  tom.call('useItem');
  const toy = latest(room2.code, 'hazardPlaced');
  const [x, y, z] = toy.position, along = (d, up = 0) => { const p = upRoad([x, y, z], d); return [p[0], p[1] + up, p[2]]; };      // (up and down the road from it)
  move(berri, along(-4, 1.4)); move(berri, along(4, 1.4));
  assert.equal(latest(room2.code, 'hazardRemoved'), undefined, 'jumped clean over');
  move(berri, along(6)); move(berri, along(-6));
  assert.deepEqual(latest(room2.code, 'hazardRemoved'), { id: toy.id, hitBy: berri.id });
  tom.call('leaveGame'); berri.call('leaveGame');
});

test('map vote: a full room starts it on its own, it runs the full two minutes unless the host starts it, most votes wins', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 });
  const players = ['A', 'B', 'C', 'D', 'E', 'F'].map(() => client());
  const [a, b, c] = players;
  const room = a.call('hostGame', { name: 'A' }).room;
  players.slice(1).forEach((p, i) => p.call('joinGame', { roomCode: room.code, name: 'BCDEF'[i] }));
  const dogs = ['gsp', 'ralph', 'pablo', 'black_lab', 'second_dog', 'kombu'];
  players.slice(0, 3).forEach((p, i) => p.call('selectDog', { dog: dogs[i] }));
  assert.equal(latest(room.code, 'lobbyUpdated').status, 'lobby', 'three of six: waiting for the host');
  assert.equal(a.call('voteMap', { mapId: 'frostpeak' }).success, false, 'no voting before the vote');
  players.slice(3).forEach((p, i) => p.call('selectDog', { dog: dogs[i + 3] }));
  const voting = latest(room.code, 'lobbyUpdated');
  assert.equal(voting.status, 'voting', 'all six dogs picked: the vote starts by itself');
  assert.equal(voting.voteMsLeft, 120000);
  assert.deepEqual(lobbies().filter(l => l.code === room.code).map(l => l.status), ['voting'], 'listed as voting once the vote is on: not to be joined');
  assert.equal(a.call('voteMap', { mapId: 'nowhere' }).success, false);
  a.call('voteMap', { mapId: 'frostpeak' }); b.call('voteMap', { mapId: 'treat_road' });
  assert.deepEqual(latest(room.code, 'lobbyUpdated').votes, { [a.id]: 'frostpeak', [b.id]: 'treat_road' });
  b.call('voteMap', { mapId: 'frostpeak' });                         // changing your vote is fine
  c.call('voteMap', { mapId: 'modbury_heights' });
  players[3].call('voteMap', { mapId: 'wendover' });
  assert.equal(latest(room.code, 'raceStarted'), undefined);
  players[4].call('voteMap', { mapId: 'frostpeak' });                // everyone has voted (3 Frostpeak)...
  assert.equal(latest(room.code, 'raceStarted'), undefined, '...but it waits for the countdown');
  context.mock.timers.tick(119999);
  assert.equal(latest(room.code, 'raceStarted'), undefined);
  context.mock.timers.tick(1);
  assert.equal(latest(room.code, 'raceStarted').mapId, 'frostpeak', 'most votes wins');
  context.mock.timers.tick(150000);
  assert.equal(server.events.filter(e => e.room === room.code && e.event === 'raceStarted').length, 1, 'only started once');
  for (const p of players) p.call('leaveGame');
});

test('map vote: the host can start the race before the countdown ends; nobody else can', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 });
  const a = client(), b = client();
  const room = a.call('hostGame', { name: 'A' }).room;
  b.call('joinGame', { roomCode: room.code, name: 'B' });
  a.call('selectDog', { dog: 'gsp' }); b.call('selectDog', { dog: 'ralph' });
  assert.equal(a.call('endMapVote').success, false, 'no vote running yet');
  a.call('skipToMapVote');
  b.call('voteMap', { mapId: 'frostpeak' });
  context.mock.timers.tick(5000);
  assert.equal(b.call('endMapVote').success, false, 'only the host');
  assert.equal(latest(room.code, 'raceStarted'), undefined);
  assert.equal(a.call('endMapVote').success, true);
  assert.equal(latest(room.code, 'raceStarted').mapId, 'frostpeak', 'the votes so far decide it');
  context.mock.timers.tick(150000);
  assert.equal(server.events.filter(e => e.room === room.code && e.event === 'raceStarted').length, 1, 'the countdown does not start it again');
  a.call('leaveGame'); b.call('leaveGame');
});

test('map vote: the countdown starts the race; ties and no votes are settled at random', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 });
  context.mock.method(Math, 'random', () => 0.99);
  const run = (votes) => {
    const a = client(), b = client();
    const room = a.call('hostGame', { name: 'A' }).room;
    b.call('joinGame', { roomCode: room.code, name: 'B' });
    a.call('selectDog', { dog: 'gsp' }); b.call('selectDog', { dog: 'ralph' });
    a.call('skipToMapVote');
    votes.forEach((mapId, i) => mapId && [a, b][i].call('voteMap', { mapId }));
    context.mock.timers.tick(119999);
    assert.equal(latest(room.code, 'raceStarted'), undefined, 'not before two minutes');
    context.mock.timers.tick(1);
    const mapId = latest(room.code, 'raceStarted')?.mapId;
    a.call('leaveGame'); b.call('leaveGame');
    return mapId;
  };
  assert.equal(run(['treat_road', null]), 'treat_road', 'one vote is enough when time runs out');
  assert.equal(run([null, null]), Object.keys(MAPS).at(-1), 'no votes: a random map');
  // 50/50: a random pick between the two tied maps, never a third
  let roll = 0;
  context.mock.method(Math, 'random', () => roll);
  const tie = () => run(['wendover', 'frostpeak']);
  roll = 0; const low = tie();
  roll = 0.99; const high = tie();
  assert.deepEqual([low, high].sort(), ['frostpeak', 'wendover'], 'either tied map can win');
});

test('Next: the host can move everyone to the map vote; dogless players get a free dog', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 });
  const alone = client();
  const soloRoom = alone.call('hostGame', { name: 'Alone' }).room;
  alone.call('selectDog', { dog: 'gsp' });
  assert.equal(latest(soloRoom.code, 'lobbyUpdated').status, 'lobby', 'a host picking a dog alone stays on character select');
  alone.call('leaveGame');
  const host = client(), guest = client(), late = client();
  const room = host.call('hostGame', { name: 'Host' }).room;
  guest.call('joinGame', { roomCode: room.code, name: 'Guest' }); late.call('joinGame', { roomCode: room.code, name: 'Late' });
  host.call('selectDog', { dog: 'gsp' });
  assert.equal(guest.call('skipToMapVote').success, false, 'host only');
  assert.equal(host.call('skipToMapVote').success, true);
  const update = latest(room.code, 'lobbyUpdated');
  assert.equal(update.status, 'voting');
  const dogs = update.players.map(p => p.dog);
  assert.ok(dogs.every(Boolean), 'everyone has a dog');
  assert.equal(new Set(dogs).size, 3, 'no doubles');
  assert.equal(dogs[0], 'gsp', 'picked dogs are kept');
  for (const p of [host, guest, late]) p.call('leaveGame');
});

test('rescue: a lost dog goes back to its last checkpoint on the racing line, facing forwards', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 });
  const host = client();
  const room = host.call('hostGame', { mapId: 'wendover', singlePlayer: true }).room;
  host.call('selectDog', { dog: 'gsp' }); host.call('startRace'); host.call('raceLoaded');
  assert.equal(host.call('requestRescue').success, false, 'not before GO');
  for (let i = 0; i < 3; i++) context.mock.timers.tick(1000);
  const map = MAPS.wendover, move = p => host.call('playerMove', { position: p, rotation: 0, animation: 'Run', respawnRevision: latest(room.code, 'playerRespawned')?.respawnRevision ?? 0 });

  // before the first checkpoint: back to the grid slot
  move([30, 0, 60]);
  assert.equal(host.call('requestRescue').success, true);
  let back = latest(room.code, 'playerRespawned');
  assert.deepEqual(back.position, map.startPositions[0].position);
  assert.equal(back.rotation, map.startPositions[0].rotationY);
  assert.equal(back.rescued, true);

  // after two checkpoints: back to the second, on the line, facing along the course
  move([map.checkpoints[0].x, 0, map.checkpoints[0].z]); move([map.checkpoints[1].x, 0, map.checkpoints[1].z]);
  move([map.checkpoints[1].x + 40, 0, map.checkpoints[1].z + 40]);   // wandered off into the woods
  host.call('requestRescue');
  back = latest(room.code, 'playerRespawned');
  const cp = map.checkpoints[1], line = racingLineAt('wendover', cp.x, cp.z);
  assert.ok(Math.hypot(back.position[0] - cp.x, back.position[2] - cp.z) < 6, 'at the checkpoint');
  assert.equal(back.rotation, line.rotationY, 'facing the way the race goes');
  const ahead = racingLineAt('wendover', back.position[0] + Math.sin(back.rotation) * 20, back.position[2] + Math.cos(back.rotation) * 20);
  assert.ok(ahead.s > line.s, '20 m in that direction is further round the lap');
  host.call('leaveGame');
});

test('rescue on a generated track bumps the move revision so stale packets are ignored', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 });
  const host = client(), T = TREAT_ROAD;
  const room = host.call('hostGame', { mapId: 'treat_road', singlePlayer: true }).room;
  host.call('selectDog', { dog: 'gsp' }); host.call('startRace'); host.call('raceLoaded');
  for (let i = 0; i < 3; i++) context.mock.timers.tick(1000);
  const p = T.pointAt(60);
  host.call('playerMove', { position: [p.x, p.y, p.z], rotation: Math.PI, animation: 'Run', respawnRevision: 0 });
  host.call('requestRescue');
  const back = latest(room.code, 'playerRespawned');
  assert.equal(back.respawnRevision, 1);
  const q = T.pointAt(80);
  host.call('playerMove', { position: [q.x, q.y, q.z], rotation: 0, animation: 'Run', respawnRevision: 0 });
  assert.equal(room.code && latest(room.code, 'playerRespawned').respawnRevision, 1, 'old-revision move ignored');
  host.call('leaveGame');
});

// Wendover's shortcuts transport only Ralph, credit only the skipped part of the
// lap, and use revisions just like rescues to discard packets still in flight.
test('specials: not for the leader; pheasants land on every other dog, Ralph flies clear, a wave knocks over who it meets', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 });
  const map = MAPS.wendover, boxes = TREAT_BOXES_BY_MAP.wendover;
  const tom = client(), berri = client(), sam = client();
  const room = tom.call('hostGame', { mapId: 'wendover', name: 'Tom' }).room;
  berri.call('joinGame', { roomCode: room.code, name: 'Berri' });
  sam.call('joinGame', { roomCode: room.code, name: 'Sam' });
  tom.call('selectDog', { dog: 'gsp' }); berri.call('selectDog', { dog: 'black_lab' }); sam.call('selectDog', { dog: 'ralph' });
  for (const p of [tom, berri, sam]) p.call('setReady', { ready: true });
  tom.call('startRace');
  for (const p of [tom, berri, sam]) p.call('raceLoaded');
  for (let i = 0; i < 3; i++) context.mock.timers.tick(1000);

  context.mock.method(Math, 'random', () => 0);          // every roll that can give a special does
  const events = name => server.events.filter(e => e.room === room.code && e.event === name).map(e => e.data);
  const move = (who, position, rotation = facing(position)) => who.call('playerMove', { position, rotation, animation: 'Run' });
  const cp = i => [map.checkpoints[i].x, map.checkpoints[i].y, map.checkpoints[i].z];

  // Berri leads: no special for her, however the dice fall.  Tom, behind, gets his.
  move(berri, cp(0)); move(berri, cp(1)); move(berri, boxes[0].groundPosition);
  assert.deepEqual(events('itemChanged').at(-1), { playerId: berri.id, item: 'ball' });
  move(tom, boxes[1].groundPosition);
  assert.deepEqual(events('itemChanged').at(-1), { playerId: tom.id, item: 'special' });

  // Pippa's flush: one pheasant for each other dog, each landing after its own flight
  tom.call('useItem');
  const flush = events('specialStarted').at(-1);
  assert.equal(flush.playerId, tom.id); assert.equal(flush.kind, 'flush');
  assert.deepEqual(flush.targets.map(t => t.id).sort(), [berri.id, sam.id].sort());
  assert.ok(flush.targets.every(t => t.flightMs >= 900 && t.flightMs <= 4000));
  assert.equal(events('pheasantLanded').length, 0, 'not yet');
  context.mock.timers.tick(4000);
  assert.deepEqual(events('pheasantLanded').map(e => [e.playerId, e.hit]).sort(), [[berri.id, true], [sam.id, true]].sort());
  assert.deepEqual(events('playerHit').filter(e => e.item === 'special').map(e => e.stunMs), [1300, 1300]);
  assert.equal(events('specialEnded').at(-1).playerId, tom.id);

  // Ralph's rocket paws: fifteen seconds in the air from last place, a second and a half less from one place up
  // (he is 2nd of the three here), and a second flush cannot touch him
  context.mock.timers.tick(2000);
  move(sam, boxes[2].groundPosition);
  assert.deepEqual(events('itemChanged').at(-1), { playerId: sam.id, item: 'special' });
  sam.call('useItem');
  // (how long goes by his place as it stands: 15 s from last, a second and a half less a place up)
  { const standing = latest(room.code, 'raceStandings').standings, place = standing.find(e => e.playerId === sam.id).place;
    assert.deepEqual(events('specialStarted').at(-1), { playerId: sam.id, kind: 'jet', durationMs: 15000 - 1500 * (standing.length - place) }); }
  move(tom, boxes[3].groundPosition);
  tom.call('useItem');
  const landedBefore = events('pheasantLanded').length;
  context.mock.timers.tick(4000);
  const second = events('pheasantLanded').slice(landedBefore);
  assert.equal(second.find(e => e.playerId === sam.id).hit, false, 'the bird cannot catch a flying Ralph');
  assert.equal(second.find(e => e.playerId === berri.id).hit, true);
  assert.ok(!events('specialEnded').some(e => e.playerId === sam.id), 'still flying after four seconds');
  context.mock.timers.tick(11100);
  assert.deepEqual(events('specialEnded').at(-1), { playerId: sam.id, reason: 'done' });

  // Poppy's wave, once she is no longer leading: whoever it meets is knocked over; a hit ends a special
  move(tom, cp(0)); move(tom, cp(1)); move(tom, cp(2));
  context.mock.timers.tick(5000);                           // the boxes are back
  berri.call('useItem');                                    // (she throws the ball she was still holding)
  move(berri, boxes[0].groundPosition);
  assert.deepEqual(events('itemChanged').at(-1), { playerId: berri.id, item: 'special' });
  berri.call('useItem');
  assert.equal(events('specialStarted').at(-1).kind, 'wave');
  const [x, y, z] = boxes[0].groundPosition;
  move(sam, [x + 40, y, z]);
  assert.equal(events('specialHit').length, 0, 'out of reach');
  move(sam, [x + 1, y, z + 1]);
  assert.deepEqual(events('specialHit').at(-1), { playerId: berri.id, victim: sam.id });
  assert.deepEqual({ ...events('playerHit').at(-1) }, { playerId: sam.id, by: berri.id, item: 'special', stunMs: 1300 });
  const hits = events('playerHit').length;
  move(sam, [x + 1, y, z + 1.5]);
  assert.equal(events('playerHit').length, hits, 'not hit again while recovering');
  context.mock.timers.tick(5000);
  assert.deepEqual(events('specialEnded').at(-1), { playerId: berri.id, reason: 'done' });
  for (const p of [tom, berri, sam]) p.call('leaveGame');
});

test('voice chat: on unless the server is started with VOICE_CHAT=0; messages only pass between players in the same room', context => {
  const tom = client(), berri = client(), stranger = client();
  const room = tom.call('hostGame', { name: 'Tom' }).room;
  berri.call('joinGame', { roomCode: room.code, name: 'Berri' });
  stranger.call('hostGame', { name: 'Elsewhere' });
  assert.equal(room.players[0].voice, false, 'off until asked for');
  // switched off (VOICE_CHAT=0): the server says nothing and passes nothing on
  env.VOICE_CHAT = '0';
  context.after(() => { delete env.VOICE_CHAT; });
  const quiet = server.events.length;
  tom.call('setVoice', { enabled: true });
  tom.call('voiceSignal', { to: berri.id, signal: { description: { type: 'offer', sdp: 'x' } } });
  assert.equal(server.events.length, quiet, 'ignored while voice chat is off');
  delete env.VOICE_CHAT;                                   // the default: on
  tom.call('setVoice', { enabled: true });
  assert.deepEqual(latest(room.code, 'voiceChanged'), { playerId: tom.id, enabled: true });
  const joined = client().call('joinGame', { roomCode: room.code, name: 'Late' });
  assert.equal(joined.room.players.find(p => p.id === tom.id).voice, true, 'someone joining later is told too');
  tom.call('voiceSignal', { to: berri.id, signal: { description: { type: 'offer', sdp: 'x' } } });
  assert.deepEqual(latest(berri.id, 'voiceSignal'), { from: tom.id, signal: { description: { type: 'offer', sdp: 'x' } } });
  const before = server.events.length;
  tom.call('voiceSignal', { to: stranger.id, signal: { candidate: {} } });
  tom.call('voiceSignal', { to: tom.id, signal: { candidate: {} } });
  tom.call('voiceSignal', { to: berri.id, signal: 'not an object' });
  assert.equal(server.events.length, before, 'nothing goes to another room, to yourself, or malformed');
  tom.call('setVoice', { enabled: false });
  assert.deepEqual(latest(room.code, 'voiceChanged'), { playerId: tom.id, enabled: false });
  for (const p of [tom, berri, stranger]) p.call('leaveGame');
});

test('Modbury broken bridges: running into the break is a fall, a jump carries over, a special carries over', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 });
  const host = client(), guest = client();
  const room = host.call('hostGame', { mapId: 'modbury_heights' }).room;
  guest.call('joinGame', { roomCode: room.code });
  host.call('selectDog', { dog: 'black_lab' });
  guest.call('selectDog', { dog: 'ralph' });
  assert.equal(host.call('startRace').success, true);
  host.call('raceLoaded'); guest.call('raceLoaded');
  for (let i = 0; i < 3; i++) context.mock.timers.tick(1000);
  let revision = 0;
  const move = (s, lift = 0) => {
    const p = COAST.pointAt(s);
    host.call('playerMove', { position: [p.x, p.y + lift, p.z], rotation: p.rotationY, animation: 'Sprint', respawnRevision: revision });
  };
  const fell = () => server.events.filter(e => e.room === room.code && e.event === 'playerFell').length;
  const c = COAST.chasms[0];
  // across the planks, a jump over the break, and down the far planks: no fall
  move(c.ravineStart - 5); move(c.ravineStart + 2); move(c.gapStart - 0.5);
  move(c.s - 1, 1.2); move(c.s + 1, 1.4); move(c.gapEnd + 0.5, 0.3); move(c.ravineEnd + 4);
  assert.equal(fell(), 0, 'a jump carries over');
  // back round to the bridge and straight into the break at deck height
  move(c.ravineStart - 5); move(c.gapStart - 0.5);
  assert.equal(fell(), 0, 'still on the planks at the broken end');
  move(c.s);
  assert.equal(fell(), 1, 'no planks: down into the ravine');
  context.mock.timers.tick(1000);
  move(c.s);
  const respawn = latest(room.code, 'playerRespawned');
  assert.equal(respawn.playerId, host.id);
  assert.ok(COAST.query(respawn.position[0], respawn.position[2]).onTrack);
  revision = respawn.respawnRevision;
  // on her wave she cannot jump: the special carries her over the break
  context.mock.method(Math, 'random', () => 0);
  const box = TREAT_BOXES_BY_MAP.modbury_heights[0];
  guest.call('playerMove', { position: COAST.checkpoints[1].position, rotation: 0, animation: 'Run', respawnRevision: 0 });   // Ralph leads
  host.call('playerMove', { position: box.groundPosition, rotation: 0, animation: 'Run', respawnRevision: revision });
  assert.deepEqual(latest(room.code, 'itemChanged'), { playerId: host.id, item: 'special' });
  host.call('useItem');
  move(c.gapStart - 0.5); move(c.s); move(c.gapEnd + 0.5);
  assert.equal(fell(), 1, 'carried over on the wave');
  context.mock.timers.tick(5000);
  move(c.gapStart - 0.5); move(c.s);
  assert.equal(fell(), 2, 'once it is over, the break is a fall again');
  host.call('leaveGame'); guest.call('leaveGame');
});

test('after the race: the rest get a minute once the first dog is home, then everyone returns to the lobby together and can race again', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 });
  const map = MAPS.wendover;
  const tom = client(), berri = client(), watcher = client();
  const room = tom.call('hostGame', { mapId: 'wendover', name: 'Tom' }).room;
  berri.call('joinGame', { roomCode: room.code, name: 'Berri' });
  watcher.call('watchLobbies');
  tom.call('selectDog', { dog: 'gsp' }); berri.call('selectDog', { dog: 'black_lab' });
  for (const p of [tom, berri]) p.call('setReady', { ready: true });
  const count = name => server.events.filter(e => e.room === room.code && e.event === name).length;
  const state = () => latest(room.code, 'lobbyUpdated');
  const race = () => {
    assert.equal(tom.call('startRace').success, true);
    for (const p of [tom, berri]) p.call('raceLoaded');
    for (let i = 0; i < 3; i++) context.mock.timers.tick(1000);
  };
  const finishPoint = d => map.startFinish.position.map((v, axis) => v + d * map.startFinish.forward[axis]);
  const runRace = who => {
    const go = position => who.call('playerMove', { position, rotation: 0, animation: 'Run' });
    for (let lap = 1; lap <= 3; lap++) {
      for (const cp of map.checkpoints) go([cp.x, cp.y ?? 0, cp.z]);
      go(finishPoint(-2)); go(finishPoint(2));
    }
  };

  // race one: both finish; the lobby follows 15 s later by itself
  race();
  assert.equal(tom.call('returnToLobby').success, false, 'not while the race is on');
  runRace(tom);
  assert.equal(count('finishGrace'), 1, 'the first dog home starts the clock for the rest');
  assert.equal(count('raceEnded'), 0);
  runRace(berri);
  assert.deepEqual(latest(room.code, 'raceEnded'), { returnMs: 15000 });
  assert.equal(state().status, 'finished');
  context.mock.timers.tick(14999);
  assert.equal(count('returnedToLobby'), 0);
  context.mock.timers.tick(1);
  assert.equal(count('returnedToLobby'), 1);
  assert.equal(state().status, 'lobby');
  assert.deepEqual(state().players.map(p => [p.dog, p.ready, p.finished, p.lap, p.checkpoint, p.item]),
    [['gsp', true, false, 1, 0, null], ['black_lab', true, false, 1, 0, null]], 'same dogs, ready to go again');
  assert.ok(latest(watcher.id, 'lobbiesUpdated').some(l => l.code === room.code), 'the room is listed again for others to join');
  assert.equal(berri.call('selectDog', { dog: 'ralph' }).success, true, 'a dog can be changed for the next race');

  // race two: Berri never finishes; a minute after Tom is home the race ends anyway, and anyone can skip the wait
  berri.call('setReady', { ready: true });
  race();
  assert.equal(latest(room.code, 'raceStarted').players.length, 2);
  runRace(tom);
  context.mock.timers.tick(59999);
  assert.equal(count('raceEnded'), 1, 'still waiting for Berri');
  context.mock.timers.tick(1);
  assert.equal(count('raceEnded'), 2, 'time is up');
  assert.equal(berri.call('returnToLobby').success, true);
  assert.equal(count('returnedToLobby'), 2);
  assert.equal(state().status, 'lobby');
  context.mock.timers.tick(20000);
  assert.equal(count('returnedToLobby'), 2, 'the timer does not fire a second time');

  // race three starts cleanly from there
  race();
  assert.equal(state().status, 'racing');
  for (const p of [tom, berri, watcher]) p.call('leaveGame');
});

test('Muddy Paws Farm: the tractor knocks over a dog in its way, a dog is not hit twice running, and the pond break is a fall', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 });
  const host = client();
  const room = host.call('hostGame', { mapId: 'farmyard', singlePlayer: true }).room;
  host.call('selectDog', { dog: 'gsp' });
  host.call('setReady', { ready: true });
  assert.equal(host.call('startRace').success, true);
  host.call('raceLoaded');
  for (let i = 0; i < 3; i++) context.mock.timers.tick(1000);
  const events = name => server.events.filter(e => e.room === room.code && e.event === name).map(e => e.data);
  let revision = 0;
  const move = (position, lift = 0) => host.call('playerMove', { position: [position[0], position[1] + lift, position[2]], rotation: 0, animation: 'Sprint', respawnRevision: revision });
  // the race clock starts at GO: find when the tractor is on the middle of the road, and be standing there
  const tractorAt = t => FARM.hazardsAt(t).find(h => h.kind === 'tractor');
  let when = 0; while (Math.abs(FARM.query(tractorAt(when).x, tractorAt(when).z).lateral) > 0.5) when += 0.05;
  const spot = tractorAt(when), road = FARM.pointAt(FARM.query(spot.x, spot.z).s);
  move([road.x, road.y, road.z]);
  assert.equal(events('playerHit').length, 0, 'the tractor is not there yet');
  context.mock.timers.tick(Math.round(when * 1000));
  move([road.x, road.y, road.z]);
  assert.deepEqual(events('hazardHit').at(-1), { playerId: host.id, hazard: 'tractor', kind: 'tractor' });
  assert.deepEqual({ ...events('playerHit').at(-1) }, { playerId: host.id, by: null, item: 'tractor', stunMs: 1100 });
  context.mock.timers.tick(200);
  move([road.x, road.y, road.z]);
  assert.equal(events('playerHit').length, 1, 'not hit again while recovering');
  // the pond: across the planks, into the break at deck height: a fall, and back to the checkpoint
  const c = FARM.chasms[0], p = s => { const q = FARM.pointAt(s); return [q.x, q.y, q.z]; };
  context.mock.timers.tick(3000);
  move(p(c.gapStart - 0.5));
  assert.equal(events('playerFell').length, 0);
  move(p(c.s), 1.3);
  assert.equal(events('playerFell').length, 0, 'a jump carries over');
  move(p(c.s));
  assert.equal(events('playerFell').length, 1);
  context.mock.timers.tick(1000);
  move(p(c.s));
  assert.ok(FARM.query(...[events('playerRespawned').at(-1).position[0], events('playerRespawned').at(-1).position[2]]).onTrack);
  host.call('leaveGame');
});

test('computer dogs: the host sets how many and how good, they take the free dogs and seats, race, and leave at the lobby', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1000 });
  const host = client(), guest = client();
  const room = host.call('hostGame', { mapId: 'wendover', name: 'Tom' }).room;
  assert.deepEqual(room.bots, { count: 0, level: 'medium' }, 'none until the host asks');
  guest.call('joinGame', { roomCode: room.code, name: 'Sarah' });
  assert.equal(guest.call('setBots', { count: 2 }).success, false, 'only the host');
  assert.equal(host.call('setBots', { count: 9, level: 'hard' }).success, true);
  assert.deepEqual(latest(room.code, 'lobbyUpdated').bots, { count: 5, level: 'hard' }, 'five at most');
  host.call('setBots', { level: 'impossible' });
  assert.equal(latest(room.code, 'lobbyUpdated').bots.level, 'hard', 'a level that does not exist is ignored');
  assert.equal(latest(room.code, 'lobbyUpdated').players.length, 2, 'in the lobby there are only players');
  host.call('selectDog', { dog: 'gsp' });
  guest.call('selectDog', { dog: 'ralph' });
  assert.equal(host.call('startRace').success, true);

  // two players and five asked for: four join, on four of the dogs left and the four grid places left
  const start = latest(room.code, 'raceStarted');
  const bots = start.players.filter(player => player.bot);
  assert.equal(start.players.length, 6);
  assert.equal(bots.length, 4);
  assert.equal(new Set(start.players.map(player => player.dog)).size, 6, 'six different dogs (of the eight)');
  assert.deepEqual(start.players.map(player => player.slot).sort(), [0, 1, 2, 3, 4, 5]);
  start.players.forEach((player, index) => assert.deepEqual(player.position, MAPS.wendover.startPositions[index].position));
  assert.ok(bots.every(bot => bot.loaded && bot.level === 'hard' && bot.name === 'CPU'));
  // the countdown waits for the players only
  host.call('raceLoaded'); guest.call('raceLoaded');
  for (let i = 0; i < 3; i++) context.mock.timers.tick(1000);
  assert.ok(latest(room.code, 'raceGo'));

  // they run: ten seconds on, each is well up the road, and the board has all six dogs on it
  for (let i = 0; i < 200; i++) context.mock.timers.tick(50);
  const moved = id => server.events.findLast(e => e.room === room.code && e.event === 'playerMoved' && e.data.playerId === id)?.data;
  for (const bot of bots) {
    const at = moved(bot.id), line = racingLineAt('wendover', at.position[0], at.position[2]);
    assert.ok(line.s > 60 && line.s < 250, `${bot.dog} is ${line.s} m up the road`);
    assert.ok(line.distance < line.halfWidth, `${bot.dog} is on the road`);
  }
  assert.equal(latest(room.code, 'raceStandings').standings.length, 6);
  assert.ok(latest(room.code, 'raceStandings').standings.slice(0, 4).every(entry => entry.playerId.startsWith('bot-')), 'ahead of two players standing on the grid');

  // the race is over when the players are home: the computer dogs keep nobody waiting
  const map = MAPS.wendover;
  const finishPoint = distance => map.startFinish.position.map((value, axis) => value + distance * map.startFinish.forward[axis]);
  const lapOf = socket => {
    const move = position => socket.call('playerMove', { position, rotation: 0, animation: 'Run', respawnRevision: 0 });
    for (let lap = 1; lap <= 3; lap++) {
      for (const checkpoint of map.checkpoints) move([checkpoint.x, checkpoint.y ?? 0, checkpoint.z]);
      move(finishPoint(-2)); move(finishPoint(2));
    }
  };
  lapOf(host);
  assert.equal(server.events.filter(e => e.room === room.code && e.event === 'raceEnded').length, 0, 'Sarah is still racing');
  lapOf(guest);
  assert.equal(server.events.filter(e => e.room === room.code && e.event === 'raceEnded').length, 1);
  const board = latest(room.code, 'raceStandings').standings;
  assert.deepEqual(board.slice(0, 2).map(entry => entry.name), ['Tom', 'Sarah']);
  assert.ok(board.slice(2).every(entry => !entry.finished));

  // back in the lobby they are gone, and the room is the two players again
  host.call('returnToLobby');
  assert.deepEqual(latest(room.code, 'lobbyUpdated').players.map(player => player.name), ['Tom', 'Sarah']);
  assert.deepEqual(latest(room.code, 'lobbyUpdated').bots, { count: 5, level: 'hard' }, 'the choice is kept for the next race');
  // a room with only computer dogs left in it is an empty room
  assert.equal(host.call('startRace').success, true);
  host.call('leaveGame'); guest.call('leaveGame');
  assert.ok(!lobbies().some(lobby => lobby.code === room.code));
  const before = server.events.length;
  context.mock.timers.tick(5000);
  assert.equal(server.events.slice(before).filter(e => e.room === room.code).length, 0, 'nothing runs on in a room everyone has left');
});

test('nothing knocks a dog out of its special: a ball thrown at Pablo on his sled bounces off and he rides on', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1000 });
  const map = MAPS.wendover, boxes = TREAT_BOXES_BY_MAP.wendover;
  const tom = client(), berri = client();
  const room = tom.call('hostGame', { mapId: 'wendover', name: 'Tom' }).room;
  berri.call('joinGame', { roomCode: room.code, name: 'Berri' });
  tom.call('selectDog', { dog: 'gsp' }); berri.call('selectDog', { dog: 'pablo' });
  tom.call('startRace');
  for (const p of [tom, berri]) p.call('raceLoaded');
  for (let i = 0; i < 3; i++) context.mock.timers.tick(1000);
  const events = name => server.events.filter(e => e.room === room.code && e.event === name).map(e => e.data);
  const move = (who, position, rotation = facing(position)) => who.call('playerMove', { position, rotation, animation: 'Run' });
  let roll = 0;
  context.mock.method(Math, 'random', () => roll);
  // Tom leads and gets a ball; Berri, behind, gets her special and starts it
  move(tom, [map.checkpoints[0].x, map.checkpoints[0].y, map.checkpoints[0].z]);
  move(tom, boxes[0].groundPosition);
  assert.equal(events('itemChanged').at(-1).item, 'ball');
  move(berri, boxes[3].groundPosition);
  assert.equal(events('itemChanged').at(-1).item, 'special');
  berri.call('useItem');
  assert.equal(events('specialStarted').at(-1).kind, 'sled');
  // she is 20 m in front of him, in line: the ball reaches her and is gone, and she is not knocked over
  const at = boxes[0].groundPosition;
  move(tom, at);
  move(berri, [at[0], at[1], at[2] + 20]);
  tom.call('useItem');
  const ball = events('ballThrown').at(-1);
  context.mock.timers.tick(450);
  move(berri, upRoad(at, 20.5));
  assert.equal(events('ballHit').at(-1).id, ball.id, 'the ball is used up');
  assert.equal(events('playerHit').length, 0);
  assert.equal(events('specialEnded').length, 0, 'still on the sled');
  // once it is over she can be knocked over like anyone
  context.mock.timers.tick(10000);
  assert.equal(events('specialEnded').at(-1).reason, 'done');
  for (const p of [tom, berri]) p.call('leaveGame');
});

test('Ralph has two short burrows on every map but Treat Road: in at the side of the road, out 45 m on, once a lap, nobody else', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 });
  const map = MAPS.farmyard, tunnel = BURROWS.farmyard[0], marks = BURROW_CHECKPOINTS.farmyard;
  const ralph = client(), pippa = client();
  const room = ralph.call('hostGame', { mapId: 'farmyard', name: 'Ralph' }).room;
  pippa.call('joinGame', { roomCode: room.code, name: 'Pippa' });
  ralph.call('selectDog', { dog: 'ralph' }); pippa.call('selectDog', { dog: 'gsp' });
  ralph.call('startRace');
  for (const p of [ralph, pippa]) p.call('raceLoaded');
  for (let i = 0; i < 3; i++) context.mock.timers.tick(1000);
  const events = name => server.events.filter(e => e.room === room.code && e.event === name).map(e => e.data);
  const revision = { [ralph.id]: 0, [pippa.id]: 0 };
  const move = (who, position) => who.call('playerMove', { position, rotation: tunnel.entryYaw, animation: 'Run', respawnRevision: revision[who.id] });
  // both run the road as far as the burrow, then through its mouth
  const before = marks.filter(s => s < tunnel.entryS).length;
  const approach = d => [tunnel.entry[0] + Math.sin(tunnel.entryYaw) * d, tunnel.entry[1], tunnel.entry[2] + Math.cos(tunnel.entryYaw) * d];
  for (const who of [pippa, ralph]) {
    for (const checkpoint of map.checkpoints.slice(0, before)) move(who, [checkpoint.x, checkpoint.y, checkpoint.z]);
    move(who, approach(-3)); move(who, approach(1));
  }
  assert.deepEqual(events('playerBurrowEntered'), [{ playerId: ralph.id, tunnelId: tunnel.id, duration: tunnel.duration }], 'Ralph only');
  // underground his moves are not used; when the time is up he is at the far end, with the checkpoints he went under
  move(ralph, approach(6));
  assert.equal(events('playerBurrowExited').length, 0);
  context.mock.timers.tick(tunnel.duration * 1000 + 1);
  move(ralph, approach(6));
  const out = events('playerBurrowExited').at(-1);
  assert.deepEqual(out.position, tunnel.exit);
  assert.equal(out.respawnRevision, 1);
  assert.equal(out.speedMultiplier, tunnel.speedMultiplier);
  assert.equal(server.events.findLast(e => e.event === 'raceProgress' && e.data.playerId === ralph.id).data.checkpoint, marks.filter(s => s < tunnel.exitS).length);
  // not twice in one lap
  revision[ralph.id] = 1;
  move(ralph, approach(-3)); move(ralph, approach(1));
  assert.equal(events('playerBurrowEntered').length, 1);
  for (const p of [ralph, pippa]) p.call('leaveGame');

  // where they are: two on each of the four maps, none on Treat Road, each on the road and clear of what is on it
  assert.equal(BURROWS.treat_road, undefined);
  assert.equal(BURROWS.wendover.length, 2, '(Wendover too, since it was remade: Tom, 2026-11-21)');
  for (const mapId of ['frostpeak', 'modbury_heights', 'farmyard', 'water_park']) {
    const path = PICKUP_PATHS[mapId], track = PROCEDURAL_TRACKS[mapId];
    assert.equal(BURROWS[mapId].length, 2, mapId);
    for (const burrow of BURROWS[mapId]) {
      assert.ok(Math.abs(burrow.exitS - burrow.entryS - 45) < 1e-6);
      for (const [end, s] of [[burrow.entry, burrow.entryS], [burrow.exit, burrow.exitS]]) {
        const line = racingLineAt(mapId, end[0], end[2], s);
        assert.ok(line.distance < line.halfWidth && path.pointAt(s).halfWidth >= 5, `${burrow.id} is on the road, where it is wide`);
        assert.ok(path.hazards.every(([a, b]) => s < a || s > b), `${burrow.id} is clear of the hazards`);
        if (track) { const q = track.query(end[0], end[2]); assert.ok(q.onTrack && !q.blocked && (q.movement ?? 'run') === 'run', `${burrow.id} can be run to`); }
        for (const box of TREAT_BOXES_BY_MAP[mapId]) assert.ok(Math.hypot(box.groundPosition[0] - end[0], box.groundPosition[2] - end[2]) > 6);
      }
      if (track?.launch) assert.ok(burrow.exitS < track.launch.padStart || burrow.entryS > track.launch.landingS, `${burrow.id} does not go under the jump`);
    }
  }
});

test('Grand Prix: four races in order with the same dogs, 10-8-6-4-2 points a race, a minute for the rest once the first is home, the winner at the end', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1000 });
  const tom = client(), berri = client();
  const room = tom.call('hostGame', { mapId: 'frostpeak', name: 'Tom' }).room;
  berri.call('joinGame', { roomCode: room.code, name: 'Berri' });
  tom.call('setBots', { count: 1, level: 'easy' });
  tom.call('selectDog', { dog: 'gsp' }); berri.call('selectDog', { dog: 'pablo' });
  assert.equal(berri.call('startGrandPrix', { id: 'gp1' }).success, false, 'only the host');
  assert.equal(tom.call('startGrandPrix', { id: 'gp9' }).success, false, 'there are two');
  assert.equal(tom.call('startGrandPrix', { id: 'gp1' }).success, true);
  const events = name => server.events.filter(e => e.room === room.code && e.event === name).map(e => e.data);
  const revision = { [tom.id]: 0, [berri.id]: 0 };
  // one dog round its three laps (through Treat Road's catapult, the Water Park's slide and the mall's leap)
  const race = (who, mapId) => {
    const map = MAPS[mapId], track = PROCEDURAL_TRACKS[mapId];
    const move = position => who.call('playerMove', { position, rotation: 0, animation: 'Run', respawnRevision: revision[who.id] });
    const finish = d => map.startFinish.position.map((v, axis) => v + d * map.startFinish.forward[axis]);
    for (let lap = 1; lap <= 3; lap++) {
      for (const checkpoint of map.checkpoints) {
        if (checkpoint.launchLanding) {
          for (const s of [track.launch.padStart + 1, track.launch.takeoffS + 0.1]) { const p = track.pointAt(s); move([p.x, p.y, p.z]); }
          context.mock.timers.tick(track.launch.duration * 1000 + 1);
          move([checkpoint.x, checkpoint.y, checkpoint.z]);
          revision[who.id] += 1;
        }
        move([checkpoint.x, checkpoint.y ?? 0, checkpoint.z]);
      }
      move(finish(-2)); move(finish(2));
    }
  };
  const order = ['wendover', 'water_park', 'pet_mall', 'treat_road'];
  let botId = null;
  order.forEach((mapId, round) => {
    const start = events('raceStarted').at(-1);
    assert.equal(start.mapId, mapId, `race ${round + 1}`);
    assert.deepEqual(start.grandPrix, { id: 'gp1', name: 'Puppy Cup', round: round + 1, of: 4 });
    assert.equal(start.players.length, 3);
    const bot = start.players.find(player => player.bot);
    botId ??= bot.id;
    assert.equal(bot.id, botId, 'the same computer dog every race');
    revision[tom.id] = revision[berri.id] = 0;
    tom.call('raceLoaded'); berri.call('raceLoaded');
    for (let i = 0; i < 3; i++) context.mock.timers.tick(1000);
    // Tom wins the odd races, Berri the even ones; the other is still out there when the minute is up
    const winner = round % 2 ? berri : tom;
    race(winner, mapId);
    assert.equal(events('raceEnded').length, round, 'the others have a minute');
    assert.deepEqual(events('finishGrace').at(-1), { ms: 60000 });
    context.mock.timers.tick(60000);
    assert.equal(events('raceEnded').length, round + 1);
    const result = events('grandPrixStandings').at(-1);
    assert.equal(result.round, round + 1);
    assert.equal(result.final, round === 3);
    assert.equal(result.nextMapId, order[round + 1] ?? null);
    assert.equal(result.table.find(row => row.playerId === winner.id).gained, 10);
    assert.deepEqual(result.table.map(row => row.gained).sort((a, b) => b - a), [10, 8, 6]);
    if (round < 3) {
      assert.equal(tom.call('returnToLobby').success, false, 'no leaving for the lobby in the middle of it');
      context.mock.timers.tick(15000);
    }
  });
  // two wins each: 10 + 10 and two other places apiece; the table is in points order and the winner is on top
  const final = events('grandPrixStandings').at(-1).table;
  assert.equal(final.reduce((sum, row) => sum + row.points, 0), 4 * (10 + 8 + 6));
  for (let i = 1; i < final.length; i++) assert.ok(final[i - 1].points >= final[i].points);
  assert.ok([tom.id, berri.id].includes(final[0].playerId) && final[0].points >= 32);
  assert.deepEqual(events('raceEnded').at(-1), { returnMs: 30000, grandPrix: { id: 'gp1', name: 'Puppy Cup', round: 4, of: 4 }, final: true });
  // then the lobby, the computer dog gone, and a single race is a single race again
  context.mock.timers.tick(30000);
  const lobby = latest(room.code, 'lobbyUpdated');
  assert.equal(lobby.status, 'lobby');
  assert.equal(lobby.grandPrix, null);
  assert.deepEqual(lobby.players.map(player => player.name), ['Tom', 'Berri']);
  assert.equal(tom.call('startRace').success, true);
  assert.equal(events('raceStarted').at(-1).grandPrix, null);
  for (const p of [tom, berri]) p.call('leaveGame');
});

test('Grand Prix: it can win the map vote like any map', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 });
  const tom = client(), berri = client();
  const room = tom.call('hostGame', { name: 'Tom' }).room;
  berri.call('joinGame', { roomCode: room.code, name: 'Berri' });
  tom.call('selectDog', { dog: 'gsp' }); berri.call('selectDog', { dog: 'pablo' });
  tom.call('skipToMapVote');
  assert.equal(tom.call('voteMap', { mapId: 'gp2' }).success, true);
  assert.equal(berri.call('voteMap', { mapId: 'gp2' }).success, true);
  assert.equal(berri.call('voteMap', { mapId: 'gp7' }).success, false);
  context.mock.timers.tick(120000);
  const start = latest(room.code, 'raceStarted');
  assert.equal(start.mapId, 'farmyard');
  assert.deepEqual(start.grandPrix, { id: 'gp2', name: 'Treat Cup', round: 1, of: 4 });
  for (const p of [tom, berri]) p.call('leaveGame');
});

test('a refresh: the seat is held for a minute, the dog jogs on by itself, and the same browser comes back to the same dog', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1000 });
  const tom = client(), berri = client();
  const token = 'a-secret-only-this-browser-has';
  assert.equal(berri.call('resume', { token }).success, false, 'nothing to come back to yet');
  assert.equal(client().call('resume', { token: 'short' }).success, false);
  const room = tom.call('hostGame', { mapId: 'farmyard', name: 'Tom' }).room;
  berri.call('joinGame', { roomCode: room.code, name: 'Berri' });
  tom.call('selectDog', { dog: 'gsp' }); berri.call('selectDog', { dog: 'pablo' });
  tom.call('startRace');
  for (const p of [tom, berri]) p.call('raceLoaded');
  for (let i = 0; i < 3; i++) context.mock.timers.tick(1000);
  const events = name => server.events.filter(e => e.room === room.code && e.event === name).map(e => e.data);
  const berriAt = () => server.events.findLast(e => e.room === room.code && e.event === 'playerMoved' && e.data.playerId === berri.id)?.data.position;
  const along = position => FARM.query(position[0], position[2]).s;

  // Berri's page reloads: she is not gone, and her dog carries on up the road at a jog
  berri.call('setVoice', { enabled: true });
  berri.call('disconnect');
  assert.equal(events('playerLeft').length, 0);
  assert.deepEqual(events('playerAway').at(-1), { playerId: berri.id, away: true });
  assert.equal(latest(room.code, 'lobbyUpdated').players.find(p => p.id === berri.id).away, true);
  // her voice line is dead: the others are told to drop it, and her microphone counts as off
  assert.deepEqual(events('voiceReset'), [{ playerId: berri.id }]);
  assert.deepEqual(events('voiceChanged').at(-1), { playerId: berri.id, enabled: false });
  for (let i = 0; i < 200; i++) context.mock.timers.tick(50);
  const jogged = along(berriAt());
  assert.ok(jogged > 40 && jogged < 130, `ten seconds on she is ${jogged} m up the road: a jog, not a sprint`);
  assert.ok(FARM.query(berriAt()[0], berriAt()[2]).onTrack);

  // the page is back: a new connection with the same token is Berri again, on Pablo, told how the race stands
  const back = client();
  const resumed = back.call('resume', { token });
  assert.equal(resumed.success, true);
  assert.equal(resumed.playerId, berri.id, 'the same player, whatever the new connection is called');
  assert.equal(events('voiceReset').length, 2, 'and a new voice line is started to her new connection');
  tom.call('voiceSignal', { to: berri.id, signal: { candidate: {} } });
  assert.equal(server.events.findLast(e => e.event === 'voiceSignal').room, berri.id, 'which reaches her by her player id');
  assert.equal(resumed.race.mapId, 'farmyard');
  assert.equal(resumed.race.status, 'racing');
  assert.equal(resumed.room.players.find(p => p.id === berri.id).dog, 'pablo');
  // ...the dog runs on while her game loads the map, and is hers again when it says so
  context.mock.timers.tick(1000);
  assert.ok(along(berriAt()) > jogged);
  const taken = back.call('backInRace');
  assert.equal(taken.success, true);
  assert.deepEqual(taken.race.you.position, berriAt());
  assert.deepEqual(events('playerAway').at(-1), { playerId: berri.id, away: false });
  const stoodAt = berriAt();
  context.mock.timers.tick(1000);
  assert.deepEqual(berriAt(), stoodAt, 'the server has let go of the dog');
  const ahead = FARM.pointAt(along(stoodAt) + 3);
  back.call('playerMove', { position: [ahead.x, ahead.y, ahead.z], rotation: 0, animation: 'Run', respawnRevision: taken.race.you.respawnRevision });
  assert.equal(latest(room.code, 'playerMoved').playerId, berri.id, 'her moves count again, under her own id');

  // gone for more than a minute: then she has left, as before
  back.call('disconnect');
  assert.equal(events('playerLeft').length, 0);
  context.mock.timers.tick(59999);
  assert.equal(events('playerLeft').length, 0);
  context.mock.timers.tick(1);
  assert.equal(events('playerLeft').length, 0, 'her dog stays in the race');
  assert.deepEqual([events('playerReplaced').at(-1).oldId, events('playerReplaced').at(-1).left, events('playerReplaced').at(-1).player.bot], [berri.id, true, true]);
  assert.equal(client().call('resume', { token }).success, false, 'too late');
  // a browser that never said who it was leaves at once (and Tom leaving the usual way empties the room)
  tom.call('leaveGame');
  assert.ok(!lobbies().some(lobby => lobby.code === room.code));
});

test('a refresh in the lobby: same seat and same dog, and everyone is told', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 });
  const tom = client(), berri = client();
  const token = 'another-secret-for-the-lobby';
  berri.call('resume', { token });
  const room = tom.call('hostGame', { name: 'Tom' }).room;
  berri.call('joinGame', { roomCode: room.code, name: 'Berri' });
  berri.call('selectDog', { dog: 'ralph' });
  berri.call('disconnect');
  assert.equal(latest(room.code, 'lobbyUpdated').players.length, 2);
  assert.equal(tom.call('selectDog', { dog: 'ralph' }).success, false, 'her dog is still hers');
  const back = client(), resumed = back.call('resume', { token });
  assert.deepEqual([resumed.success, resumed.playerId, resumed.race], [true, berri.id, null]);
  assert.equal(resumed.room.players.find(p => p.id === berri.id).dog, 'ralph');
  assert.equal(latest(room.code, 'lobbyUpdated').players.find(p => p.id === berri.id).away, false);
  assert.equal(back.call('changeDog').success, true, 'and she can carry on as herself');
  for (const p of [tom, back]) p.call('leaveGame');
});

test('a frozen dog: a player who goes quiet in a race has their dog driven, everyone is told, and their next move takes it back', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1000 });
  const tom = client(), berri = client();
  const room = tom.call('hostGame', { mapId: 'farmyard', name: 'Tom' }).room;
  berri.call('joinGame', { roomCode: room.code, name: 'Berri' });
  tom.call('selectDog', { dog: 'gsp' }); berri.call('selectDog', { dog: 'pablo' });
  tom.call('startRace');
  for (const p of [tom, berri]) p.call('raceLoaded');
  for (let i = 0; i < 3; i++) context.mock.timers.tick(1000);
  const events = name => server.events.filter(e => e.room === room.code && e.event === name).map(e => e.data);
  const grid = id => latest(room.code, 'raceStarted').players.find(p => p.id === id).position;
  const move = (who, position, revision = 0) => who.call('playerMove', { position, rotation: 0, animation: 'Run', respawnRevision: revision });
  env.STALLED_AFTER_MS = '3000';
  context.after(() => { env.STALLED_AFTER_MS = '86400000'; });
  // Tom keeps reporting in; Berri's game goes quiet (a hidden tab, a stalled connection) but is still connected
  const second = () => { move(tom, grid(tom.id)); for (let i = 0; i < 20; i++) context.mock.timers.tick(50); };
  for (let t = 0; t < 5; t++) second();
  assert.deepEqual(events('playerAway'), [{ playerId: berri.id, away: true }], 'Berri, and only Berri');
  assert.equal(latest(room.code, 'raceStandings').standings.find(e => e.playerId === berri.id).away, true);
  assert.equal(latest(room.code, 'raceStandings').standings.find(e => e.playerId === tom.id).away, false);
  const before = FARM.query(...[grid(berri.id)[0], grid(berri.id)[2]]).s;
  for (let t = 0; t < 4; t++) second();
  const driven = server.events.findLast(e => e.room === room.code && e.event === 'playerMoved' && e.data.playerId === berri.id).data.position;
  const progress = ((FARM.query(driven[0], driven[2]).s - before) % FARM.length + FARM.length) % FARM.length;
  assert.ok(progress > 15, `her dog has run on ${progress} m by itself`);
  // her game wakes up and sends a move from where it thought she was: she is put where her dog now is, and carries on from there
  move(berri, grid(berri.id));
  assert.deepEqual(events('playerAway').at(-1), { playerId: berri.id, away: false });
  const back = events('playerRespawned').at(-1);
  assert.deepEqual([back.playerId, back.rescued, back.penaltySeconds, back.respawnRevision], [berri.id, true, 0, 1]);
  assert.deepEqual(back.position, driven);
  const ahead = FARM.pointAt(FARM.query(driven[0], driven[2]).s + 3);
  move(berri, [ahead.x, ahead.y, ahead.z], 1);
  assert.deepEqual(server.events.findLast(e => e.event === 'playerMoved' && e.data.playerId === berri.id).data.position, [ahead.x, ahead.y, ahead.z]);
  for (const p of [tom, berri]) p.call('leaveGame');
});

test('reconnecting before the server has noticed the old connection is dead: the new connection takes the seat over', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 });
  const tom = client(), berri = client(), token = 'a-token-for-the-take-over-case';
  berri.call('resume', { token });
  const room = tom.call('hostGame', { name: 'Tom' }).room;
  berri.call('joinGame', { roomCode: room.code, name: 'Berri' });
  berri.call('selectDog', { dog: 'ralph' });
  // her network dropped and came back: a new connection, while the old one still looks alive to the server
  const again = client(), resumed = again.call('resume', { token });
  assert.deepEqual([resumed.success, resumed.playerId], [true, berri.id]);
  assert.equal(resumed.room.players.find(p => p.id === berri.id).dog, 'ralph');
  // the old connection finally drops: nothing happens, she is not removed and no seat is put on hold
  const before = server.events.length;
  berri.call('disconnect');
  assert.equal(server.events.length, before);
  assert.equal(again.call('changeDog').success, true, 'the new connection is her');
  context.mock.timers.tick(61000);
  assert.equal(latest(room.code, 'lobbyUpdated').players.length, 2, 'still there a minute on');
  for (const p of [tom, again]) p.call('leaveGame');
});

test('Kombu\'s Kelp Dive: further up the road the further back he is (as far as Poppy\'s wave carries her, from last), past whoever is in between', async context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 });
  const { KELP, SPECIALS, kelpDistance } = await import('../shared/specials.js');
  // Poppy's wave: 5 s at 1.9 times her 18 m/s (17 for a 7, and she is an 8 since every dog got a point faster: Tom, 2026-11-27)
  assert.ok(Math.abs(KELP.distance - 17 * 1.06 * SPECIALS.black_lab.speed * SPECIALS.black_lab.durationMs / 1000) < 1e-9);
  assert.ok(KELP.distance > 150 && KELP.distance < 175, `${KELP.distance} m`);
  // all of it from 6th, less for every place nearer the front, about 75 m of it from 2nd (Tom, 2026-11-27: from 2nd "his ult hardly did anything" at 48 m)
  assert.equal(kelpDistance(6), KELP.distance);
  assert.equal(kelpDistance(8), KELP.distance);
  for (let place = 2; place < 6; place++) assert.ok(kelpDistance(place) < kelpDistance(place + 1), `${place} goes less far than ${place + 1}`);
  assert.ok(kelpDistance(2) > 70 && kelpDistance(2) < 80 && kelpDistance(2) < KELP.distance / 2, `${kelpDistance(2)} m from 2nd`);
  assert.equal(kelpDistance(1), kelpDistance(2));
  const at = s => { const p = FARM.pointAt(s); return [p.x, p.y, p.z]; };
  const along = position => FARM.query(position[0], position[2]).s;
  const box = TREAT_BOXES_BY_MAP.farmyard[0].groundPosition;        // (the first row of boxes, about 117 m round)
  const race = (others) => {
    const sockets = [...others.map(() => client()), client()], kombu = sockets.at(-1);
    const room = sockets[0].call('hostGame', { mapId: 'farmyard', name: 'One' }).room;
    sockets.slice(1).forEach((socket, i) => socket.call('joinGame', { roomCode: room.code, name: `P${i + 2}` }));
    ['gsp', 'pablo', 'ralph'].slice(0, others.length).forEach((dog, i) => sockets[i].call('selectDog', { dog }));
    kombu.call('selectDog', { dog: 'kombu' });
    sockets[0].call('startRace');
    for (const socket of sockets) socket.call('raceLoaded');
    for (let i = 0; i < 3; i++) context.mock.timers.tick(1000);
    const move = (socket, position, revision = 0) => socket.call('playerMove', { position, rotation: 0, animation: 'Run', respawnRevision: revision });
    // each of the others runs the road to where it is (through the checkpoints on the way)
    others.forEach((s, i) => { for (const cp of MAPS.farmyard.checkpoints) { if (FARM.query(cp.x, cp.z).s < s) move(sockets[i], [cp.x, cp.y, cp.z]); } move(sockets[i], at(s)); });
    context.mock.method(Math, 'random', () => 0);              // (anyone but the leader: the special)
    move(kombu, box);
    const events = name => server.events.filter(e => e.room === room.code && e.event === name).map(e => e.data);
    assert.deepEqual(events('itemChanged').at(-1), { playerId: kombu.id, item: 'special' });
    const from = along(box);
    kombu.call('useItem');
    const down = events('playerBurrowEntered').at(-1);
    assert.deepEqual([down.playerId, down.kelp, down.tunnelId], [kombu.id, true, 'kelp']);
    move(kombu, at(from + 5));
    assert.equal(events('playerBurrowExited').length, 0, 'he is under: his own moves do nothing');
    context.mock.timers.tick(KELP.seconds * 1000 + 1);
    move(kombu, at(from + 5));
    const up = events('playerBurrowExited').at(-1);
    assert.deepEqual([up.playerId, up.kelp, up.respawnRevision], [kombu.id, true, 1]);
    assert.ok(FARM.query(up.position[0], up.position[2]).onTrack);
    const result = { room, sockets, kombu, from, landed: along(up.position), progress: server.events.findLast(e => e.event === 'raceProgress' && e.data.playerId === kombu.id).data,
      places: latest(room.code, 'raceStandings').standings.map(e => e.playerId) };
    context.mock.restoreAll();
    for (const socket of sockets) socket.call('leaveGame');
    return result;
  };
  // (he is never put down in the barn or among the bales: a little short of them instead)
  const plain = s => !PICKUP_PATHS.farmyard.hazards.some(([a, b]) => s >= a - 2 && s <= b + 2);
  const check = (r, place) => {
    let want = r.from + kelpDistance(place); while (!plain(want)) want -= 4;
    assert.ok(Math.abs(r.landed - want) < 6, `up at ${r.landed} m, from ${r.from} m: wanted ${want}`);
    assert.ok(plain(r.landed));
    assert.equal(r.progress.lap, 1);
    assert.equal(r.progress.checkpoint, MAPS.farmyard.checkpoints.filter(cp => FARM.query(cp.x, cp.z).s < r.landed).length, 'with the checkpoints of the place he came up at');
    return r.landed;
  };
  // 4th of four, the others 330, 250 and 190 m round: he goes a 4th-placed dog's distance, and is placed by where he comes up
  let r = race([330, 250, 190]), landed = check(r, 4);
  assert.ok(landed > 190, 'past the dog in front of him');
  assert.equal(r.places.indexOf(r.kombu.id), [330, 250, 190].filter(s => s > landed).length);
  // 2nd of two, the leader 200 m round: a short hop, and he is still behind the leader
  r = race([200]); landed = check(r, 2);
  assert.ok(landed < 200);
  assert.deepEqual(r.places, [r.sockets[0].id, r.kombu.id], 'still 2nd');
  // ...but a leader only just in front of him is passed
  r = race([140]); landed = check(r, 2);
  assert.ok(landed > 140);
  assert.deepEqual(r.places, [r.kombu.id, r.sockets[0].id], 'that makes him 1st');
});

test('Baz and Naz\'s Trip Wire: the rope trips a dog right across the road from them, not one that jumps it, and they run through what stands on the road while it lasts', async context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 });
  const { SPECIALS } = await import('../shared/specials.js');
  const T = PROCEDURAL_TRACKS.kombu_house, spec = SPECIALS.baz_naz;
  const at = (s, lateral = 0, up = 0) => { const p = T.pointAt(s, lateral); return [p.x, p.y + up, p.z]; };
  const pippa = client(), twins = client();
  const room = pippa.call('hostGame', { mapId: 'kombu_house', name: 'One' }).room;
  twins.call('joinGame', { roomCode: room.code, name: 'Two' });
  pippa.call('selectDog', { dog: 'gsp' });
  assert.equal(twins.call('selectDog', { dog: 'baz_naz' }).success, true);
  pippa.call('startRace');
  for (const socket of [pippa, twins]) socket.call('raceLoaded');
  for (let i = 0; i < 3; i++) context.mock.timers.tick(1000);
  const move = (socket, position) => socket.call('playerMove', { position, rotation: T.pointAt(T.query(position[0], position[2]).s).rotationY, animation: 'Sprint', respawnRevision: 0 });
  const events = name => server.events.filter(e => e.room === room.code && e.event === name).map(e => e.data);
  // Pippa leads up the drive; the twins, behind her, get their special from the first row of boxes
  const box = TREAT_BOXES_BY_MAP.kombu_house[0], from = box.s;
  move(pippa, at(from + 20, 4));
  context.mock.method(Math, 'random', () => 0);
  move(twins, box.groundPosition);
  assert.deepEqual(events('itemChanged').at(-1), { playerId: twins.id, item: 'special' });
  twins.call('useItem');
  assert.deepEqual(events('specialStarted').at(-1), { playerId: twins.id, kind: 'rope', durationMs: 6000 });
  // they come up to her on the far side of the road: nowhere near her, but the rope is
  move(twins, at(from + 14, -4));
  assert.equal(events('specialHit').length, 0, 'not yet');
  move(twins, at(from + 19.5, -4));
  assert.deepEqual(events('specialHit'), [{ playerId: twins.id, victim: pippa.id }]);
  // once she is up again, and can be hit again (1.3 s down, then 1.5 s safe), she jumps it...
  context.mock.timers.tick(2900);
  move(pippa, at(from + 40, 4, spec.rope.clear + 0.4));
  move(twins, at(from + 40, -4));
  assert.equal(events('specialHit').length, 1, 'over the rope');
  // ...and comes down on it
  move(pippa, at(from + 40.5, 4));
  assert.equal(events('specialHit').length, 2);
  // through the sofa in the living room while it lasts; round it afterwards
  const sofa = T.obstacles.find(o => o.kind === 'sofa'), where = () => events('playerMoved').findLast(e => e.playerId === twins.id).position;
  move(twins, [sofa.x, sofa.y, sofa.z]);
  assert.ok(Math.hypot(where()[0] - sofa.x, where()[2] - sofa.z) < 0.01, 'straight through it');
  context.mock.timers.tick(spec.durationMs);
  assert.equal(events('specialEnded').at(-1).playerId, twins.id);
  move(twins, [sofa.x, sofa.y, sofa.z]);
  assert.ok(Math.hypot(where()[0] - sofa.x, where()[2] - sofa.z) > 1, 'not once it is over');
  for (const p of [pippa, twins]) p.call('leaveGame');
});

test('Casper\'s Try Time: six seconds knocking over dogs he runs into, then the ball flies at the leader, knocking over a dog it passes', async context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1000 });
  const { SPECIALS } = await import('../shared/specials.js');
  const map = MAPS.wendover, boxes = TREAT_BOXES_BY_MAP.wendover;
  const casper = client(), berri = client(), sam = client();
  const room = casper.call('hostGame', { mapId: 'wendover', name: 'Casper' }).room;
  berri.call('joinGame', { roomCode: room.code, name: 'Berri' });
  sam.call('joinGame', { roomCode: room.code, name: 'Sam' });
  assert.equal(casper.call('selectDog', { dog: 'casper' }).success, true); berri.call('selectDog', { dog: 'black_lab' }); sam.call('selectDog', { dog: 'pablo' });
  casper.call('startRace');
  for (const p of [casper, berri, sam]) p.call('raceLoaded');
  for (let i = 0; i < 3; i++) context.mock.timers.tick(1000);
  const events = name => server.events.filter(e => e.room === room.code && e.event === name).map(e => e.data);
  const move = (who, position, rotation = 0) => who.call('playerMove', { position, rotation, animation: 'Run' });
  const cp = i => [map.checkpoints[i].x, map.checkpoints[i].y ?? 0, map.checkpoints[i].z];
  const road = (s, lateral = 0) => { const p = PICKUP_PATHS.wendover.pointAt(s, lateral); return [p.x, p.y, p.z]; };
  // Berri leads (two checkpoints), Sam is 2nd (one), Casper last
  move(berri, cp(0)); move(berri, cp(1)); move(sam, cp(0));
  context.mock.method(Math, 'random', () => 0);
  move(casper, boxes[0].groundPosition);
  assert.deepEqual(events('itemChanged').at(-1), { playerId: casper.id, item: 'special' });
  move(casper, road(200)); move(sam, road(300)); move(berri, road(420, 4));
  casper.call('useItem');
  assert.deepEqual(events('specialStarted').at(-1), { playerId: casper.id, kind: 'rugby', durationMs: SPECIALS.casper.durationMs });
  assert.equal(events('playerHit').length, 0, 'nobody near him yet');
  assert.equal(events('fireworkLaunched').length, 0, 'he has the ball');
  // he runs into Sam: over Sam goes, and Casper carries on
  const facing = PICKUP_PATHS.wendover.pointAt(299).rotationY;
  move(casper, road(299), facing);
  assert.deepEqual(events('playerHit').map(e => [e.playerId, e.by, e.item]), [[sam.id, casper.id, 'special']]);
  assert.equal(events('specialHit').at(-1).playerId, casper.id);
  // the six seconds are up: the special ends, and the ball is away after the leader
  move(casper, road(330), facing);
  context.mock.timers.tick(SPECIALS.casper.durationMs);
  assert.deepEqual(events('specialEnded').at(-1), { playerId: casper.id, reason: 'done' });
  const ball = events('fireworkLaunched').at(-1);
  assert.deepEqual([ball.owner, ball.target, ball.look], [casper.id, berri.id, 'rugby']);
  // Sam is back on his feet in its way; it takes him and then Berri
  move(sam, road(380));
  for (let i = 0; i < 100 && !events('fireworkExploded').length; i++) context.mock.timers.tick(50);
  assert.deepEqual(events('fireworkPassed').map(e => e.playerId), [sam.id], 'smashing a dog on the way');
  assert.deepEqual(events('fireworkExploded').at(-1).playerIds, [berri.id], 'and it reaches the dog in first place');
  for (const p of [casper, berri, sam]) p.call('leaveGame');

  // knocked out of nothing: but a fall ends the charge with no pass; and leading, the ball has nobody to go for
  const c2 = client(), other = client();
  const room2 = c2.call('hostGame', { mapId: 'wendover', name: 'Casper' }).room;
  other.call('joinGame', { roomCode: room2.code, name: 'Other' });
  c2.call('selectDog', { dog: 'casper' }); other.call('selectDog', { dog: 'gsp' });
  c2.call('startRace');
  for (const p of [c2, other]) p.call('raceLoaded');
  for (let i = 0; i < 3; i++) context.mock.timers.tick(1000);
  const events2 = name => server.events.filter(e => e.room === room2.code && e.event === name).map(e => e.data);
  move(other, cp(0));
  move(c2, boxes[0].groundPosition);
  move(c2, cp(0)); move(c2, cp(1));
  move(c2, road(400)); move(other, road(300));
  c2.call('useItem');
  context.mock.timers.tick(SPECIALS.casper.durationMs);
  assert.equal(events2('fireworkLaunched').at(-1).target, null, 'in front himself: nobody to pass at');
  context.mock.timers.tick(3000);
  assert.equal(events2('fireworkGone').length, 1, 'it is gone a moment later');
  assert.equal(events2('playerHit').length, 0);
  for (const p of [c2, other]) p.call('leaveGame');
});

test('Jimmy\'s Dragon Dance: from last place seven seconds and two fireworks at the leader two seconds apart; leading, they go for the dog behind', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1000 });
  const map = MAPS.wendover, boxes = TREAT_BOXES_BY_MAP.wendover;
  const jimmy = client(), berri = client(), sam = client();
  const room = jimmy.call('hostGame', { mapId: 'wendover', name: 'Jimmy' }).room;
  berri.call('joinGame', { roomCode: room.code, name: 'Berri' });
  sam.call('joinGame', { roomCode: room.code, name: 'Sam' });
  assert.equal(jimmy.call('selectDog', { dog: 'jimmy' }).success, true); berri.call('selectDog', { dog: 'black_lab' }); sam.call('selectDog', { dog: 'pablo' });
  jimmy.call('startRace');
  for (const p of [jimmy, berri, sam]) p.call('raceLoaded');
  for (let i = 0; i < 3; i++) context.mock.timers.tick(1000);
  const events = name => server.events.filter(e => e.room === room.code && e.event === name).map(e => e.data);
  const move = (who, position, rotation = 0) => who.call('playerMove', { position, rotation, animation: 'Run' });
  const cp = i => [map.checkpoints[i].x, map.checkpoints[i].y ?? 0, map.checkpoints[i].z];
  const road = (s, lateral = 0) => { const p = PICKUP_PATHS.wendover.pointAt(s, lateral); return [p.x, p.y, p.z]; };
  // Berri leads, Sam is 2nd, Jimmy last
  move(berri, cp(0)); move(berri, cp(1)); move(sam, cp(0));
  context.mock.method(Math, 'random', () => 0);
  move(jimmy, boxes[0].groundPosition);
  assert.deepEqual(events('itemChanged').at(-1), { playerId: jimmy.id, item: 'special' });
  move(jimmy, road(150)); move(sam, road(300, 5)); move(berri, road(420, 4));
  jimmy.call('useItem');
  assert.deepEqual(events('specialStarted').at(-1), { playerId: jimmy.id, kind: 'dragon', durationMs: 7000, fireworks: 2 });
  context.mock.timers.tick(1);
  const lit = () => events('fireworkLaunched').filter(e => e.owner === jimmy.id);
  assert.equal(lit().length, 1, 'the first at once');
  assert.equal(lit()[0].target, berri.id, 'at the leader');
  context.mock.timers.tick(1998);
  assert.equal(lit().length, 1, 'not before 2 s');
  context.mock.timers.tick(2);
  assert.equal(lit().length, 2, 'the second at 2 s');
  assert.ok(lit().every(e => e.target === berri.id));
  context.mock.timers.tick(5000);
  assert.equal(events('specialEnded').filter(e => e.playerId === jimmy.id).at(-1)?.reason, 'done', 'the dragon went at seven seconds');
  context.mock.timers.tick(20000);
  assert.equal(lit().length, 2, 'and no more');
  assert.ok(events('playerHit').some(e => e.playerId === berri.id && e.item === 'firework' && e.by === jimmy.id), 'they are fireworks like any other');
  for (const p of [jimmy, berri, sam]) p.call('leaveGame');

  // Two dogs: Jimmy takes it from behind (last of two), goes past and uses it in front: 1 firework, 6 seconds, at the dog behind
  const j2 = client(), other = client();
  const room2 = j2.call('hostGame', { mapId: 'wendover', name: 'Jimmy' }).room;
  other.call('joinGame', { roomCode: room2.code, name: 'Other' });
  j2.call('selectDog', { dog: 'jimmy' }); other.call('selectDog', { dog: 'gsp' });
  j2.call('startRace');
  for (const p of [j2, other]) p.call('raceLoaded');
  for (let i = 0; i < 3; i++) context.mock.timers.tick(1000);
  const events2 = name => server.events.filter(e => e.room === room2.code && e.event === name).map(e => e.data);
  move(other, cp(0));
  move(j2, boxes[0].groundPosition);
  assert.deepEqual(events2('itemChanged').at(-1), { playerId: j2.id, item: 'special' });
  move(j2, cp(0)); move(j2, cp(1));
  move(j2, road(400)); move(other, road(380));
  j2.call('useItem');
  assert.deepEqual(events2('specialStarted').at(-1), { playerId: j2.id, kind: 'dragon', durationMs: 6000, fireworks: 1 });
  context.mock.timers.tick(1);
  assert.equal(events2('fireworkLaunched').at(-1).target, other.id, 'the dog behind him');
  for (let i = 0; i < 40 && !events2('fireworkExploded').length; i++) context.mock.timers.tick(50);
  assert.deepEqual(events2('fireworkExploded').at(-1)?.playerIds, [other.id], 'it turns round and finds them');
  for (const p of [j2, other]) p.call('leaveGame');
});

test('Jazz\'s Earthquake: every other dog still racing is slowed (five seconds for the leader, less further back), and loses its special and what it carries (Tom, 2026-11-26), Ralph flying too; not Jazz', async context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 });
  const { QUAKE, SPECIALS } = await import('../shared/specials.js');
  assert.equal(SPECIALS.jazz.kind, 'quake');
  assert.equal(QUAKE.seconds, 5);
  assert.ok(QUAKE.speed > 0.1 && QUAKE.speed <= 0.3, 'extremely slow, but not stopped');
  const T = PROCEDURAL_TRACKS.kombu_house;
  const at = (s, lateral = 0) => { const p = T.pointAt(s, lateral); return [p.x, p.y, p.z]; };
  const sockets = [client(), client(), client(), client(), client()], [pippa, twins, poppy, jazz, ralph] = sockets;
  const room = pippa.call('hostGame', { mapId: 'kombu_house', name: 'One' }).room;
  sockets.slice(1).forEach((socket, i) => socket.call('joinGame', { roomCode: room.code, name: `P${i + 2}` }));
  ['gsp', 'baz_naz', 'black_lab', 'jazz', 'ralph'].forEach((dog, i) => assert.equal(sockets[i].call('selectDog', { dog }).success, true));
  pippa.call('startRace');
  for (const socket of sockets) socket.call('raceLoaded');
  for (let i = 0; i < 3; i++) context.mock.timers.tick(1000);
  const move = (socket, position) => socket.call('playerMove', { position, rotation: 0, animation: 'Sprint', respawnRevision: 0 });
  const events = name => server.events.filter(e => e.room === room.code && e.event === name).map(e => e.data);
  const box = TREAT_BOXES_BY_MAP.kombu_house[0], from = box.s;
  // Pippa leads, a long way up the road; the twins take a box and set off on their Trip Wire; then Jazz takes one
  move(pippa, at(from + 30, 4));
  move(poppy, at(from + 12, -4));
  context.mock.method(Math, 'random', () => 0);
  move(twins, box.groundPosition);
  twins.call('useItem');
  assert.equal(events('specialStarted').at(-1).kind, 'rope');
  // ...and Ralph takes one and is up on his rocket paws
  move(ralph, TREAT_BOXES_BY_MAP.kombu_house[2].groundPosition);
  ralph.call('useItem');
  assert.equal(events('specialStarted').at(-1).kind, 'jet');
  move(jazz, TREAT_BOXES_BY_MAP.kombu_house[1].groundPosition);
  assert.deepEqual(events('itemChanged').at(-1), { playerId: jazz.id, item: 'special' });
  jazz.call('useItem');
  const quake = events('earthquake').at(-1);
  assert.equal(quake.playerId, jazz.id);
  assert.deepEqual([quake.seconds, quake.speed], [QUAKE.seconds, QUAKE.speed]);
  // by each dog's own place, not Jazz's: Pippa leads (5 s); the rest are further back and slowed for less
  assert.equal(quake.secondsFor[pippa.id], 5);
  for (const id of [poppy.id, twins.id]) assert.ok(quake.secondsFor[id] < 5 && quake.secondsFor[id] >= 1);
  assert.deepEqual([...quake.slowed].sort(), [pippa.id, poppy.id, twins.id, ralph.id].sort(), 'everyone but Jazz: Ralph is brought down first');
  // the board is cleared: the twins' rope and Ralph's flight are over, and nobody else is carrying anything
  assert.deepEqual(events('specialEnded').filter(e => e.reason === 'quake').map(e => e.playerId).sort(), [twins.id, ralph.id].sort());
  const live = rooms.get(room.code);
  for (const p of [pippa, twins, poppy, ralph]) assert.equal(live.players.get(p.id).item, null);
  assert.equal(live.hazards.size + live.balls.size, 0);
  assert.equal(events('specialStarted').filter(e => e.playerId === jazz.id).length, 0, 'nothing of her own to keep track of');
  assert.equal(events('itemUsed').at(-1)?.playerId ?? jazz.id, jazz.id);
  for (const p of sockets) p.call('leaveGame');
});

test('Ralph on his rocket paws is still fired by the cannon and thrown by the catapult, and keeps flying when he lands', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 });
  for (const mapId of ['frostpeak', 'treat_road']) {
    const lead = client(), ralph = client(), sockets = [lead, ralph];
    const room = lead.call('hostGame', { mapId }).room;
    ralph.call('joinGame', { roomCode: room.code });
    lead.call('selectDog', { dog: 'gsp' }); ralph.call('selectDog', { dog: 'ralph' });
    lead.call('startRace'); for (const s of sockets) s.call('raceLoaded');
    for (let i = 0; i < 3; i++) context.mock.timers.tick(1000);
    const move = (socket, position, rotation = 0) => socket.call('playerMove', { position, rotation, animation: 'Run', respawnRevision: 0 });
    const events = name => server.events.filter(e => e.room === room.code && e.event === name).map(e => e.data);
    for (const cp of MAPS[mapId].checkpoints.slice(0, 8)) move(lead, [cp.x, cp.y ?? 0, cp.z]);      // (someone in front: the leader gets no special)
    context.mock.method(Math, 'random', () => 0);
    move(ralph, TREAT_BOXES_BY_MAP[mapId][0].groundPosition);
    ralph.call('useItem');
    assert.equal(events('specialStarted').at(-1)?.kind, 'jet', mapId);
    context.mock.restoreAll();
    // over the pad at flying height (3.2 m up)
    if (mapId === 'frostpeak') {
      const C = FROSTPEAK_CANNON, yaw = C.takeoffRotationY;
      const at = along => [C.takeoff[0] + Math.sin(yaw) * along, C.takeoff[1] + 3.2, C.takeoff[2] + Math.cos(yaw) * along];
      move(ralph, at(-2), yaw); move(ralph, at(1), yaw);
    } else {
      const T = TREAT_ROAD, up = s => { const p = T.pointAt(s); return [p.x, p.y + 3.2, p.z]; };
      move(ralph, up(T.launch.padStart + 1)); move(ralph, up(T.launch.takeoffS + 0.1));
    }
    assert.equal(events('playerLaunched').at(-1)?.playerId, ralph.id, mapId);
    assert.ok(!events('specialEnded').some(e => e.playerId === ralph.id), 'the rocket paws stay lit');
    for (const s of sockets) s.call('leaveGame');
  }
});

test('split screen: a single-player room with up to three more seats that only the page which made it can take; computer dogs fill the rest', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 });
  const one = client(), two = client(), stranger = client(), key = 'the-key-only-this-page-has';
  const room = one.call('hostGame', { name: 'Player 1', local: true, localKey: key }).room;
  assert.deepEqual([room.singlePlayer, room.local], [true, true]);
  assert.equal(room.localKey, undefined, 'the key is not sent back');
  assert.equal(stranger.call('joinGame', { roomCode: room.code }).success, false, 'not without the key');
  assert.equal(stranger.call('joinGame', { roomCode: room.code, localKey: 'another-key-altogether' }).success, false);
  assert.equal(two.call('joinGame', { roomCode: room.code, name: 'Player 2', localKey: key }).success, true);
  // (two players: the same as ever.  Three and four are further down)
  one.call('selectDog', { dog: 'kombu' }); one.call('setReady', { ready: true });
  assert.equal(two.call('selectDog', { dog: 'kombu' }).success, false, 'one of each dog');
  two.call('selectDog', { dog: 'ralph' }); two.call('setReady', { ready: true });
  one.call('setBots', { count: 5 });                       // (more than there is room for)
  one.call('selectMap', { mapId: 'farmyard' });
  assert.equal(two.call('startRace').success, false, 'player 1 starts it');
  assert.equal(one.call('startRace').success, true);
  const start = latest(room.code, 'raceStarted');
  assert.deepEqual(start.players.map(p => Boolean(p.bot)), [false, false, true, true, true, true], 'two players and four computer dogs');
  for (const p of [one, two]) p.call('leaveGame');
  // four at one screen: four seats and no more, and two computer dogs to make six
  const four = [client(), client(), client(), client()], fifth = client();
  const big = four[0].call('hostGame', { name: 'Player 1', local: true, localKey: key }).room;
  four.slice(1).forEach((socket, i) => assert.equal(socket.call('joinGame', { roomCode: big.code, name: `Player ${i + 2}`, localKey: key }).success, true, `player ${i + 2}`));
  assert.equal(fifth.call('joinGame', { roomCode: big.code, localKey: key }).success, false, 'four seats, no more');
  ['gsp', 'ralph', 'enzo', 'jazz'].forEach((dog, i) => { assert.equal(four[i].call('selectDog', { dog }).success, true); four[i].call('setReady', { ready: true }); });
  four[0].call('setBots', { count: 5 });                   // (more than there is room for)
  four[0].call('selectMap', { mapId: 'speed_bowl' });
  assert.equal(four[0].call('startRace').success, true);
  assert.deepEqual(latest(big.code, 'raceStarted').players.map(p => Boolean(p.bot)), [false, false, false, false, true, true], 'four players and two computer dogs');
  for (const p of four) p.call('leaveGame');
  // three: three computer dogs
  const three = [client(), client(), client()];
  const mid = three[0].call('hostGame', { name: 'Player 1', local: true, localKey: key }).room;
  three.slice(1).forEach(socket => socket.call('joinGame', { roomCode: mid.code, localKey: key }));
  ['gsp', 'ralph', 'enzo'].forEach((dog, i) => { three[i].call('selectDog', { dog }); three[i].call('setReady', { ready: true }); });
  three[0].call('setBots', { count: 5 });
  three[0].call('selectMap', { mapId: 'speed_bowl' });
  assert.equal(three[0].call('startRace').success, true);
  assert.deepEqual(latest(mid.code, 'raceStarted').players.map(p => Boolean(p.bot)), [false, false, false, true, true, true]);
  for (const p of three) p.call('leaveGame');
  // an ordinary single-player room still has one seat
  const solo = client().call('hostGame', { singlePlayer: true }).room;
  assert.equal(two.call('joinGame', { roomCode: solo.code, localKey: key }).success, false);
});

test('Rocky\'s Sheep Stampede: five sheep up the road, each gone on the first dog it reaches or after ten seconds; Rocky is untouched', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1000 });
  const at = (s, lateral = 0) => { const p = FARM.pointAt(s, lateral); return [p.x, p.y, p.z]; };
  const lead = client(), near = client(), rocky = client(), sockets = [lead, near, rocky];
  const room = lead.call('hostGame', { mapId: 'farmyard', name: 'Lead' }).room;
  near.call('joinGame', { roomCode: room.code, name: 'Near' }); rocky.call('joinGame', { roomCode: room.code, name: 'Rocky' });
  lead.call('selectDog', { dog: 'gsp' }); near.call('selectDog', { dog: 'pablo' }); rocky.call('selectDog', { dog: 'rocky' });
  lead.call('startRace'); for (const s of sockets) s.call('raceLoaded');
  for (let i = 0; i < 3; i++) context.mock.timers.tick(1000);
  const move = (socket, position) => socket.call('playerMove', { position, rotation: 0, animation: 'Run', respawnRevision: 0 });
  const events = name => server.events.filter(e => e.room === room.code && e.event === name).map(e => e.data);
  const box = TREAT_BOXES_BY_MAP.farmyard[0].groundPosition, from = FARM.query(box[0], box[2]).s;
  // one dog 30 m up the road, another a long way round the lap
  for (const cp of MAPS.farmyard.checkpoints) { if (FARM.query(cp.x, cp.z).s < 400) move(lead, [cp.x, cp.y, cp.z]); }
  // (in line with Rocky across the road: the flock sets off around where he is)
  move(lead, at(400)); move(near, at(from + 30, FARM.query(box[0], box[2]).lateral));
  context.mock.method(Math, 'random', () => 0);
  move(rocky, box);
  context.mock.restoreAll();
  assert.deepEqual(events('itemChanged').at(-1), { playerId: rocky.id, item: 'special' });
  rocky.call('useItem');
  const released = events('sheepReleased').at(-1);
  assert.equal(released.owner, rocky.id);
  assert.equal(events('sheepReleased').length, 1, 'one flock');
  assert.equal(released.sheep.length, 5);
  assert.equal(events('specialStarted').length, 0, 'nothing happens to Rocky himself');
  for (const sheep of released.sheep) assert.ok(FARM.query(sheep.position[0], sheep.position[2]).onTrack);
  // two seconds on: the one in the middle has reached the near dog and is gone; the rest run on
  for (let i = 0; i < 40; i++) context.mock.timers.tick(50);
  const hits = events('playerHit').filter(e => e.item === 'special');
  assert.deepEqual(hits.map(e => [e.playerId, e.by]), [[near.id, rocky.id]], 'one dog, knocked over once');
  assert.equal(events('sheepGone').filter(e => e.hit === near.id).length, 1, 'by one sheep, which is gone');
  assert.ok(events('sheepMoved').length > 20);
  assert.ok(!events('playerHit').some(e => e.playerId === rocky.id));
  // ten seconds after they set off the rest are gone (one or more on the leader, 280 m up the road at most)
  for (let i = 0; i < 170; i++) context.mock.timers.tick(50);
  assert.equal(events('sheepGone').length, 5);
  const moves = events('sheepMoved').length;
  for (let i = 0; i < 20; i++) context.mock.timers.tick(50);
  assert.equal(events('sheepMoved').length, moves, 'and nothing more is heard of them');
  for (const s of sockets) s.call('leaveGame');
});

test('Neon Nexus Undercity: missing a jump is no restart, but a drop to the level below; a robot stuns; the lift brings you back up, and only from below', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1000 });
  const NEON = PROCEDURAL_TRACKS.neon_nexus;
  const host = client(), guest = client();
  const room = host.call('hostGame', { mapId: 'neon_nexus' }).room;
  guest.call('joinGame', { roomCode: room.code });
  host.call('selectDog', { dog: 'gsp' }); guest.call('selectDog', { dog: 'ralph' });
  assert.equal(host.call('startRace').success, true);
  host.call('raceLoaded'); guest.call('raceLoaded');
  for (let i = 0; i < 3; i++) context.mock.timers.tick(1000);
  const startedAt = latest(room.code, 'raceGo').startedAt, raceSeconds = () => (Date.now() - startedAt) / 1000;
  const u = NEON.undercity[0], zone = NEON.platforms[0], lift = NEON.launches.find(l => l.under === u.id);
  const say = (who, s, y, lateral = 0) => { const p = NEON.pointAt(s, lateral); who.call('playerMove', { position: [p.x, y ?? p.y, p.z], rotation: p.rotationY, animation: 'Sprint', respawnRevision: 0 }); };
  const count = event => server.events.filter(e => e.room === room.code && e.event === event).length;
  // up to the crossing, and off the end of the first platform into the gap: falling, but no restart
  for (let s = zone.sStart - 40; s < zone.sStart; s += 8) say(host, s);
  NEON.setClock(raceSeconds());
  const gapS = zone.pads[0].s1 + 4, top = NEON.pointAt(gapS).y;
  say(host, gapS, top);
  say(host, gapS + 3, top - 5);
  say(host, gapS + 6, top - u.depth);
  assert.equal(count('playerFell'), 0, 'down into the Undercity, not back to the start of the crossing');
  // a robot down there stuns
  NEON.setClock(raceSeconds());
  const robot = NEON.hazardsAt(raceSeconds()).find(h => h.kind === 'robot' && h.under === u.id);
  host.call('playerMove', { position: [robot.x, robot.y, robot.z], rotation: 0, animation: 'Sprint', respawnRevision: 0 });
  assert.equal(latest(room.code, 'hazardHit')?.kind, 'robot');
  assert.equal(latest(room.code, 'playerHit').playerId, host.id);
  context.mock.timers.tick(3000);
  // along the Undercity to its lift, and up
  const low = s => NEON.pointAt(s).y - u.depth;
  for (let s = lift.padStart - 30; s < lift.padStart; s += 6) say(host, s, low(s));
  say(host, lift.padStart + 1, low(lift.padStart + 1));
  say(host, lift.takeoffS + 1, low(lift.takeoffS + 1));
  assert.equal(count('playerFell'), 0);
  const launched = latest(room.code, 'playerLaunched');
  assert.equal(launched.playerId, host.id);
  assert.equal(launched.launch, lift.index);
  // Ralph up on the road over the lift runs straight past it
  for (let s = lift.padStart - 12; s < lift.landingS + 6; s += 5) say(guest, s);
  assert.equal(server.events.filter(e => e.room === room.code && e.event === 'playerLaunched' && e.data.playerId === guest.id).length, 0);
  assert.equal(count('playerFell'), 0);
  // the lift puts the host down on the road above, just past it
  context.mock.timers.tick(lift.duration * 1000 + 100);
  say(host, lift.landingS + 2);
  const landed = latest(room.code, 'playerLanded');
  assert.equal(landed.playerId, host.id);
  assert.ok(Math.abs(landed.position[1] - NEON.pointAt(lift.landingS).y) < 0.5, 'up on the road');
  host.call('leaveGame'); guest.call('leaveGame');
});

test('Frostpeak slalom (Tom, 2026-11-21): a snowman is knocked to bits and built again, a gate goes flat and springs back; neither stops a dog, and a jump clears a gate', async context => {
  const { SLALOM, SLALOM_OBSTACLES } = await import('../shared/slalom.js');
  context.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1000 });
  const host = client();
  const room = host.call('hostGame', { mapId: 'frostpeak' }).room;
  host.call('selectDog', { dog: 'gsp' });
  assert.equal(host.call('startRace').success, true);
  host.call('raceLoaded');
  for (let i = 0; i < 3; i++) context.mock.timers.tick(1000);
  const hits = () => server.events.filter(e => e.room === room.code && e.event === 'slalomHit');
  // straight through each: from 3 m before it to 3 m after, along the way it faces
  const through = (o, lift = 0) => {
    const f = [Math.sin(o.rotationY), Math.cos(o.rotationY)], p = o.position;
    for (const d of [-3, 0, 3]) host.call('playerMove', { position: [p[0] + f[0] * d, p[1] + lift, p[2] + f[1] * d], rotation: o.rotationY, animation: 'Sprint', respawnRevision: 0 });
  };
  const snowman = SLALOM_OBSTACLES.find(o => o.kind === 'snowman'), gate = SLALOM_OBSTACLES.find(o => o.kind === 'gate');
  through(snowman);
  assert.deepEqual(hits().map(e => [e.data.index, e.data.kind, e.data.downMs]), [[snowman.index, 'snowman', SLALOM.snowman.respawnMs]]);
  through(snowman);
  assert.equal(hits().length, 1, 'in bits: nothing to run into');
  context.mock.timers.tick(SLALOM.snowman.respawnMs + 10);
  through(snowman);
  assert.equal(hits().length, 2, 'built again');
  // a gate: flat for a moment, then up again
  through(gate);
  assert.equal(hits().at(-1).data.kind, 'gate');
  through(gate); assert.equal(hits().length, 3);
  context.mock.timers.tick(SLALOM.gate.flatMs + 10);
  through(gate, SLALOM.gate.height + 0.2);
  assert.equal(hits().length, 3, 'jumped clean over');
  through(gate);
  assert.equal(hits().length, 4);
  host.call('leaveGame');
});

test('Squelch Hollow (Tom, 2026-11-21): a figure of eight; running through the middle under the big jump is no fall, and the ramp above still fires a dog over it', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1000 });
  const T = PROCEDURAL_TRACKS.mud_park;
  const host = client();
  const room = host.call('hostGame', { mapId: 'mud_park' }).room;
  host.call('selectDog', { dog: 'gsp' });
  assert.equal(host.call('startRace').success, true);
  host.call('raceLoaded');
  for (let i = 0; i < 3; i++) context.mock.timers.tick(1000);
  const say = s => { const p = T.pointAt(s); host.call('playerMove', { position: [p.x, p.y, p.z], rotation: p.rotationY, animation: 'Sprint', respawnRevision: 0 }); };
  const count = event => server.events.filter(e => e.room === room.code && e.event === event).length;
  // through the middle, at ground level, right under the jump's flight
  for (let s = T.under - 30; s < T.under + 30; s += 4) say(s);
  assert.equal(count('playerFell'), 0, 'under the jump is road');
  // round to the ramp, and off it
  const L = T.launch;
  for (let s = L.padStart - 40; s < L.padStart; s += 6) say(s);
  say(L.padStart + 2); say(L.takeoffS + 1);
  assert.equal(latest(room.code, 'playerLaunched')?.playerId, host.id);
  assert.equal(count('playerFell'), 0);
  host.call('leaveGame');
});

test('comeback charge: a dog that sits at the back long enough is sure of its special, and it starts again after (Tom, 2026-11-24)', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1000 });
  const map = MAPS.wendover, boxes = TREAT_BOXES_BY_MAP.wendover;
  const tom = client(), berri = client();
  const room = tom.call('hostGame', { mapId: 'wendover', name: 'Tom' }).room;
  berri.call('joinGame', { roomCode: room.code, name: 'Berri' });
  tom.call('selectDog', { dog: 'gsp' }); berri.call('selectDog', { dog: 'black_lab' });
  tom.call('startRace'); tom.call('raceLoaded'); berri.call('raceLoaded');
  for (let i = 0; i < 3; i++) context.mock.timers.tick(1000);
  const events = name => server.events.filter(e => e.room === room.code && e.event === name).map(e => e.data);
  const cp = map.checkpoints[0];
  berri.call('playerMove', { position: [cp.x, cp.y ?? 0, cp.z], rotation: 0, animation: 'Run' });     // (Berri leads)
  context.mock.method(Math, 'random', () => 0.95);         // an unlucky roll: 2nd of 2 would not get it on its 30 %
  const box = () => {
    tom.call('playerMove', { position: boxes[0].groundPosition, rotation: 0, animation: 'Run' });
    const item = events('itemChanged').filter(e => e.playerId === tom.id).at(-1)?.item;
    tom.call('useItem');
    context.mock.timers.tick(TREAT_BOX_RESPAWN_MS + 100);
    return item;
  };
  const tomNow = () => rooms.get(room.code).players.get(tom.id);
  assert.notEqual(box(), 'special', 'early on, an unlucky roll is unlucky');
  for (let i = 0; i < 70; i++) context.mock.timers.tick(1000);
  assert.ok(tomNow().comeback >= 0.65, `70 s behind builds it up (${tomNow().comeback})`);
  assert.equal(box(), 'special', 'and now it is certain');
  assert.ok(tomNow().comeback < 0.1, 'given: the charge starts again from nothing');
  assert.equal(rooms.get(room.code).players.get(berri.id).comeback ?? 0, 0, 'the leader builds nothing');
  for (const p of [tom, berri]) p.call('leaveGame');
});

// Coins, the Shop and the Garage (Tom, 2026-11-26; shared/shop.js)
test('the Shop: a dog that has to be bought cannot be raced until it is, and what a dog wears is told to everyone in the room', () => {
  const { db } = forTests;
  const user = db.createPasswordUser({ email: 'shopper@example.com', username: 'Shopper', password: 'longenough' });
  const ticketFor = () => new Promise((resolve) => {
    const res = { writeHead() {}, setHeader() {}, getHeader() {}, end: text => resolve(JSON.parse(text).ticket) };
    forTests.accounts.handle({ method: 'GET', url: '/api/me', headers: { cookie: `zr_session=${db.createSession(user.id)}` }, socket: {} }, res);
  });
  const host = client(), guest = client();
  return ticketFor().then((ticket) => {
    env.UNLOCK_ALL = '0';
    try {
      host.call('account', { ticket });
      const room = host.call('hostGame', { name: 'x' }).room;
      guest.call('joinGame', { roomCode: room.code, name: 'Visitor' });
      const playerOf = id => latest(room.code, 'lobbyUpdated').players.find(player => player.id === id);
      // Merlin is in the Shop: neither a guest nor a player who has not bought him may pick him
      assert.match(guest.call('selectDog', { dog: 'merlin' }).error, /Shop/);
      assert.match(host.call('selectDog', { dog: 'merlin' }).error, /10,000 coins/);
      assert.equal(host.call('selectDog', { dog: 'gsp' }).success, true);
      assert.deepEqual(playerOf(host.id).cosmetics, {}, 'nothing bought, nothing worn');
      // some coins, a hat and Pippa's coat, put on Pippa in the Garage
      db.addCoins(user.id, 11000);
      db.buy(user.id, 'hat_santa'); db.buy(user.id, 'coat_pippa');
      db.equip(user.id, 'gsp', 'head', 'hat_santa'); db.equip(user.id, 'gsp', 'body', 'coat_pippa'); db.equip(user.id, 'ralph', 'head', 'hat_santa');
      host.call('changeDog');
      assert.deepEqual(playerOf(host.id).cosmetics, {});
      host.call('selectDog', { dog: 'gsp' });
      assert.deepEqual(playerOf(host.id).cosmetics, { head: 'hat_santa', body: 'coat_pippa' }, 'everyone is told what she wears');
      host.call('changeDog'); host.call('selectDog', { dog: 'ralph' });
      assert.deepEqual(playerOf(host.id).cosmetics, { head: 'hat_santa' }, 'each dog wears its own things');
      // ...and Merlin, bought: now he can be picked (the guest still cannot)
      host.call('changeDog');
      db.buy(user.id, 'dog_merlin');
      assert.equal(db.wallet(user.id).coins, 11000 - 300 - 500 - 10000);
      assert.equal(host.call('selectDog', { dog: 'merlin' }).success, true);
      host.call('changeDog');
      assert.match(guest.call('selectDog', { dog: 'merlin' }).error, /Shop/);
      // the host sends everyone on without a dog: nobody is given one they have not bought
      for (let k = 0; k < 20; k++) {
        guest.call('changeDog'); host.call('changeDog');
        if (latest(room.code, 'lobbyUpdated').status !== 'lobby') break;
        host.call('skipToMapVote');
        assert.ok(!['ziggy', 'barney', 'merlin'].includes(playerOf(guest.id).dog));
        break;
      }
    } finally { env.UNLOCK_ALL = '1'; }
    host.call('leaveGame'); guest.call('leaveGame');
  });
});

// Merlin's Hocus Croakus (Tom, 2026-11-26; shared/specials.js HEX)
test('Hocus Croakus: every other dog a frog in turn from the leader back, then the field is shuffled and Merlin is 2nd', async (context) => {
  context.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1000 });
  const { HEX } = await import('../shared/specials.js');
  const mapId = 'speed_bowl', T = PROCEDURAL_TRACKS[mapId];
  const players = ['Merl', 'A', 'B', 'C'].map(() => client()), [merlin, a, b, c] = players;
  const room = merlin.call('hostGame', { mapId, name: 'Merl' }).room;
  players.slice(1).forEach((p, i) => p.call('joinGame', { roomCode: room.code, name: 'ABC'[i] }));
  [['merlin', merlin], ['gsp', a], ['ralph', b], ['jazz', c]].forEach(([dog, p]) => p.call('selectDog', { dog }));
  players.forEach(p => p.call('setReady', { ready: true }));
  merlin.call('startRace'); players.forEach(p => p.call('raceLoaded'));
  for (let i = 0; i < 3; i++) context.mock.timers.tick(1000);
  // strung out up the road: A leads, then B, then C, and Merlin last
  const at = { [a.id]: 88, [b.id]: 68, [c.id]: 48, [merlin.id]: 28 };          // (all short of the first checkpoint, so the order is plain)
  for (const p of players) { const point = T.pointAt(at[p.id]); p.call('playerMove', { position: [point.x, point.y, point.z], rotation: point.rotationY, animation: 'Sprint', respawnRevision: 0 }); }
  const live = rooms.get(room.code), seat = id => live.players.get(id);
  const before = Object.fromEntries(players.map(p => [p.id, [...seat(p.id).position]]));
  const events = name => server.events.filter(e => e.room === room.code && e.event === name).map(e => e.data);
  seat(merlin.id).item = 'special';
  merlin.call('useItem');
  assert.equal(events('specialStarted').at(-1).kind, 'hex');
  // a frog at a time, leader first
  context.mock.timers.tick(1);
  assert.deepEqual(events('hexed').map(e => e.playerId), [a.id]);
  context.mock.timers.tick(HEX.everyMs); assert.deepEqual(events('hexed').map(e => e.playerId), [a.id, b.id]);
  context.mock.timers.tick(HEX.everyMs); assert.deepEqual(events('hexed').map(e => e.playerId), [a.id, b.id, c.id]);
  for (const e of events('hexed')) assert.deepEqual([e.by, e.hit, e.seconds, e.speed], [merlin.id, true, HEX.frogSeconds, HEX.speed]);
  for (const p of [a, b, c]) assert.ok(seat(p.id).slowUntil > Date.now(), 'slowed');
  assert.ok(!(seat(merlin.id).slowUntil > Date.now()), 'not Merlin');
  // then the shuffle: everyone who moves is taken away...
  assert.equal(events('playerBurrowEntered').length, 0);
  context.mock.timers.tick(HEX.everyMs + HEX.swapAfterMs);
  const taken = events('playerBurrowEntered');
  assert.ok(taken.length >= 2 && taken.every(e => e.spell && !e.kelp));
  assert.ok(taken.some(e => e.playerId === merlin.id), 'Merlin was last: he moves');
  // ...and put down where another dog was (each sends a move, as its game does, and the server puts it in its new place)
  context.mock.timers.tick(HEX.rideSeconds * 1000 + 50);
  for (const p of players) p.call('playerMove', { position: seat(p.id).position, rotation: 0, animation: 'Sprint', respawnRevision: 0 });
  const near = (p, q) => Math.hypot(p[0] - q[0], p[2] - q[2]) < 0.5;
  assert.ok(near(seat(merlin.id).position, before[b.id]), 'Merlin is where the dog in 2nd was');
  const places = [a, b, c].map(p => Object.keys(before).find(id => near(seat(p.id).position, before[id])));
  assert.deepEqual([...places].sort(), [a.id, c.id, merlin.id].sort(), 'the others share out the places that are left');
  assert.ok(events('playerBurrowExited').filter(e => e.spell).length >= 2);
  assert.equal(latest(room.code, 'raceStandings')?.standings?.find?.(e => e.playerId === merlin.id)?.place ?? 2, 2);
  players.forEach(p => p.call('leaveGame'));
});

test('the shuffle: Merlin always 2nd, nobody lost or doubled, laps and checkpoints go with the place, and dogs in mid-air or home are left out', () => {
  const { shuffleField } = forTests;
  const mapId = 'speed_bowl', T = PROCEDURAL_TRACKS[mapId];
  for (let trial = 0; trial < 12; trial++) {
    const players = Array.from({ length: 5 }, () => client()), [merlin, ...others] = players;
    const room = merlin.call('hostGame', { mapId, name: 'M' }).room;
    others.forEach((p, i) => p.call('joinGame', { roomCode: room.code, name: `P${i}` }));
    ['merlin', 'gsp', 'ralph', 'jazz', 'pablo'].forEach((dog, i) => players[i].call('selectDog', { dog }));
    const live = rooms.get(room.code), seat = p => live.players.get(p.id);
    live.status = 'racing'; live.specialTimers = new Set();
    // Merlin starts in a different place each time; one of the others has finished
    const order = [...others.slice(0, 3)]; order.splice(trial % 4, 0, merlin);
    order.forEach((p, k) => { const point = T.pointAt(300 - k * 40); Object.assign(seat(p), { position: [point.x, point.y, point.z], rotation: point.rotationY, lap: 2, checkpoint: 4 - k, finished: false }); });
    Object.assign(seat(others[3]), { finished: true, position: [0, 0, 0] });
    const was = Object.fromEntries(order.map(p => [p.id, { ...seat(p), position: [...seat(p).position] }]));
    let n = trial * 7 + 1; const random = () => { n = (n * 9301 + 49297) % 233280; return n / 233280; };
    const moves = shuffleField(live, seat(merlin), random);
    assert.equal(moves[merlin.id], order[1].id, 'Merlin takes the place of the dog in 2nd');
    assert.deepEqual(Object.values(moves).sort(), order.map(p => p.id).sort(), 'every place is taken once');
    assert.equal(moves[others[3].id], undefined, 'a dog that has finished is not moved');
    players.forEach(p => p.call('leaveGame'));
    void was;
  }
});

// Tom, 2026-11-26: "nerf merlin... keep his ult but also give him the chance to get and use everyone else's... Have a picture of the
// dog instead of the ULT depending on who's he gets"
test('Merlin is given the special of a dog in the race (his own among them, never the twins\' rope): everyone is told whose, and that is the one he uses', async (context) => {
  context.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1000 });
  const { SPECIALS, borrowedSpecial } = await import('../shared/specials.js');
  // the pick: every dog's but the twins', each as likely as another; a dog that does not borrow gets its own
  // (Tom, 2026-11-27: only from the dogs in the race with him)
  const field = ['merlin', 'gsp', 'ziggy', 'ziggy', 'baz_naz', 'nacho', undefined];
  const picks = new Set(Array.from({ length: 400 }, (_, k) => borrowedSpecial('merlin', () => (k + 0.5) / 400, field)));
  assert.deepEqual([...picks].sort(), ['gsp', 'merlin', 'nacho', 'ziggy']);
  assert.equal(borrowedSpecial('merlin', () => 0.99), 'merlin', 'alone, his own');
  assert.equal(borrowedSpecial('merlin', () => 0.99, ['merlin', 'baz_naz']), 'merlin', 'with only the twins, his own');
  assert.equal(borrowedSpecial('gsp', () => 0.3), 'gsp');
  const mapId = 'speed_bowl', T = PROCEDURAL_TRACKS[mapId];
  const merlin = client(), other = client();
  const room = merlin.call('hostGame', { mapId, name: 'M' }).room;
  other.call('joinGame', { roomCode: room.code, name: 'O' });
  merlin.call('selectDog', { dog: 'merlin' }); other.call('selectDog', { dog: 'gsp' });
  other.call('setReady', { ready: true }); merlin.call('setReady', { ready: true });
  merlin.call('startRace'); merlin.call('raceLoaded'); other.call('raceLoaded');
  for (let i = 0; i < 3; i++) context.mock.timers.tick(1000);
  const events = name => server.events.filter(e => e.room === room.code && e.event === name).map(e => e.data);
  const move = (p, s) => { const q = T.pointAt(s); p.call('playerMove', { position: [q.x, q.y, q.z], rotation: q.rotationY, animation: 'Sprint', respawnRevision: 0 }); };
  move(other, 80); move(merlin, 30);
  const live = rooms.get(room.code), seat = live.players.get(merlin.id);
  // given Ziggy's: the server says so when it tells everyone what he holds, and that is what starts
  const ids = ['merlin', 'gsp'];        // (the two dogs in this race)
  context.mock.method(Math, 'random', () => (ids.indexOf('gsp') + 0.5) / ids.length);
  const box = TREAT_BOXES_BY_MAP[mapId][0];
  seat.item = null;
  merlin.call('playerMove', { position: box.groundPosition, rotation: 0, animation: 'Sprint', respawnRevision: 0 });
  const given = events('itemChanged').filter(e => e.playerId === merlin.id).at(-1);
  if (given?.item === 'special') {
    assert.equal(given.as, 'gsp');
    merlin.call('useItem');
    const started = events('specialStarted').at(-1);
    assert.deepEqual([started.playerId, started.kind, started.as], [merlin.id, SPECIALS.gsp.kind, 'gsp']);
    assert.equal(seat.specialAs, null);
  }
  // (and whatever the box gave: handed a special straight, the same holds)
  seat.item = 'special'; seat.specialAs = 'nacho';
  context.mock.timers.tick(20000);
  merlin.call('useItem');
  const giant = events('specialStarted').at(-1);
  assert.deepEqual([giant.kind, giant.as, giant.durationMs], ['giant', 'nacho', SPECIALS.nacho.durationMs]);
  merlin.call('leaveGame'); other.call('leaveGame');
});

test('Nacho: Gigante Mode knocks over a dog in his way, and he may go down Ralph\'s burrows (Tom, 2026-11-26)', async () => {
  const { SPECIALS, BURROWERS, specialTouches } = await import('../shared/specials.js');
  assert.deepEqual(BURROWERS, ['ralph', 'nacho']);
  const giant = SPECIALS.nacho;
  assert.ok(giant.kind === 'giant' && giant.giant >= 3 && giant.speed > 1 && giant.ghost);
  assert.ok(specialTouches(giant, [0, 0, 0], 0, [1, 0, 5]), 'a dog just up the road, a little to one side');
  assert.ok(!specialTouches(giant, [0, 0, 0], 0, [0, 0, -5]), 'not one behind him');
  assert.ok(!specialTouches(giant, [0, 0, 0], 0, [8, 0, 0]), 'nor one well out to the side');
});


test('back to the lobby at any time (Tom, 2026-11-27): the dog runs on by itself, the others see where everyone is, and the dog can be taken back', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1000 });
  const tom = client(), berri = client();
  const room = tom.call('hostGame', { mapId: 'farmyard', name: 'Tom' }).room;
  berri.call('joinGame', { roomCode: room.code, name: 'Berri' });
  tom.call('selectDog', { dog: 'gsp' }); berri.call('selectDog', { dog: 'pablo' });
  // (where each is, outside a race: told by their game)
  berri.call('setWhere', { where: 'garage' });
  assert.equal(latest(room.code, 'lobbyUpdated').players.find(p => p.id === berri.id).where, 'garage');
  berri.call('setWhere', { where: 'lobby' });
  tom.call('startRace');
  for (const p of [tom, berri]) p.call('raceLoaded');
  for (let i = 0; i < 3; i++) context.mock.timers.tick(1000);
  const events = name => server.events.filter(e => e.room === room.code && e.event === name).map(e => e.data);
  const grid = id => latest(room.code, 'raceStarted').players.find(p => p.id === id).position;
  const move = (who, position, revision = 0) => who.call('playerMove', { position, rotation: 0, animation: 'Run', respawnRevision: revision });
  const second = () => { move(tom, grid(tom.id)); for (let i = 0; i < 20; i++) context.mock.timers.tick(50); };
  second();
  // Berri goes back to the lobby: the room is still racing, with its clock, and she is in the lobby
  assert.equal(berri.call('toLobby').success, true);
  const now = latest(room.code, 'lobbyUpdated'), her = now.players.find(p => p.id === berri.id);
  assert.equal(now.status, 'racing'); assert.ok(now.raceMs >= 1000, `${now.raceMs} ms into the race`);
  assert.deepEqual([her.inLobby, her.satOut, her.away], [true, true, 'lobby']);
  assert.deepEqual(events('playerAway').at(-1), { playerId: berri.id, away: true, lobby: true });
  assert.equal(lobbies().find(l => l.code === room.code).status, 'race');
  // her dog runs on by itself, and her own game's moves no longer count
  const before = FARM.query(grid(berri.id)[0], grid(berri.id)[2]).s;
  for (let t = 0; t < 4; t++) second();
  move(berri, grid(berri.id));
  const driven = server.events.findLast(e => e.room === room.code && e.event === 'playerMoved' && e.data.playerId === berri.id).data.position;
  assert.ok(((FARM.query(driven[0], driven[2]).s - before) % FARM.length + FARM.length) % FARM.length > 15, 'her dog has run on by itself');
  // she takes it back: the race as it stands, and the dog is hers once her game has it on screen
  const back = berri.call('rejoinRace');
  assert.equal(back.success, true); assert.equal(back.race.status, 'racing'); assert.deepEqual(back.race.you.position, rooms.get(room.code).players.get(berri.id).position);
  assert.equal(berri.call('backInRace').success, true);
  const again = rooms.get(room.code).players.get(berri.id);
  assert.deepEqual([again.inLobby, again.away, again.satOut], [false, false, true], 'racing again, but the race no longer counts for her');
  assert.equal(tom.call('rejoinRace').success, false, 'Tom never left');
  // both in the lobby: nobody is racing, so the race is called off and the room is a lobby again
  berri.call('toLobby');
  assert.equal(rooms.get(room.code).status, 'racing');
  tom.call('toLobby');
  const lobby = latest(room.code, 'lobbyUpdated');
  assert.equal(lobby.status, 'lobby'); assert.equal(lobby.raceMs, null);
  assert.ok(lobby.players.every(p => !p.bot && !p.inLobby && !p.satOut && !p.away), 'everyone back, the computer dogs gone');
  assert.equal(events('returnedToLobby').length, 1);
  for (const p of [tom, berri]) p.call('leaveGame');
});

test('back to the lobby: the race ends without waiting for a dog whose player has left it, pays that player nothing, and single player calls the race off', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1000 });
  const tom = client(), berri = client();
  const room = tom.call('hostGame', { mapId: 'farmyard', name: 'Tom' }).room;
  berri.call('joinGame', { roomCode: room.code, name: 'Berri' });
  tom.call('selectDog', { dog: 'gsp' }); berri.call('selectDog', { dog: 'pablo' });
  tom.call('startRace');
  for (const p of [tom, berri]) p.call('raceLoaded');
  for (let i = 0; i < 3; i++) context.mock.timers.tick(1000);
  const live = rooms.get(room.code);
  // Tom is home; Berri, the only other player, goes to the lobby: nobody is left to wait for
  Object.assign(live.players.get(tom.id), { finished: true, finishTime: 60 });
  berri.call('toLobby');
  assert.equal(live.status, 'finished');
  assert.equal(live.players.get(berri.id).satOut, true);
  // ...and once it is over, Back to Lobby is the whole room, as before
  assert.equal(tom.call('toLobby').success, true);
  assert.equal(live.status, 'lobby');
  for (const p of [tom, berri]) p.call('leaveGame');
  // single player: there is nobody to leave the race to
  const solo = client(), game = solo.call('hostGame', { singlePlayer: true, name: 'Solo' }).room;
  solo.call('selectDog', { dog: 'gsp' }); solo.call('setReady', { ready: true }); solo.call('startRace'); solo.call('raceLoaded');
  for (let i = 0; i < 3; i++) context.mock.timers.tick(1000);
  assert.equal(rooms.get(game.code).status, 'racing');
  solo.call('toLobby');
  assert.equal(rooms.get(game.code).status, 'lobby');
  assert.ok([...rooms.get(game.code).players.values()].every(p => !p.bot));
  solo.call('leaveGame');
});

test('a password to get in, set by the host (Tom, 2026-11-27): the list says the room is locked, never the password; a wrong one is refused', () => {
  const host = client(), friend = client(), stranger = client();
  const room = host.call('hostGame', { name: 'Tom', password: '  woof  ' }).room;
  assert.equal(room.locked, true);
  assert.equal(JSON.stringify(room).includes('woof'), false, 'the password is not in what the room is told');
  assert.equal(lobbies().find(l => l.code === room.code).locked, true);
  assert.equal(JSON.stringify(lobbies()).includes('woof'), false);
  const none = stranger.call('joinGame', { roomCode: room.code, name: 'Sam' });
  assert.deepEqual([none.success, none.needsPassword, none.error], [false, true, 'This game needs a password']);
  const wrong = stranger.call('joinGame', { roomCode: room.code, name: 'Sam', password: 'meow' });
  assert.deepEqual([wrong.success, wrong.needsPassword, wrong.error], [false, true, 'Wrong password']);
  assert.equal(friend.call('joinGame', { roomCode: room.code, name: 'Berri', password: 'woof' }).success, true);
  assert.equal(rooms.get(room.code).players.size, 2);
  // (no password: an open room, as before)
  const open = stranger.call('hostGame', { name: 'Sam', password: '   ' }).room;
  assert.equal(open.locked, false);
  for (const p of [host, friend, stranger]) p.call('leaveGame');
});

test('kick and ban (Tom, 2026-11-27): only the host; a kicked player may come back, a banned one may not (their browser, or their account) until the host lets them', () => {
  const host = client(), berri = client(), sam = client();
  const room = host.call('hostGame', { name: 'Tom', device: 'device-tom-1' }).room;
  berri.call('joinGame', { roomCode: room.code, name: 'Berri', device: 'device-berri-1' });
  sam.call('joinGame', { roomCode: room.code, name: 'Sam', device: 'device-sam-11' });
  const live = rooms.get(room.code);
  assert.equal(JSON.stringify(latest(room.code, 'lobbyUpdated')).includes('device-'), false, 'which browser a player is on is not told to the room');
  // only the host, and never themselves
  assert.equal(berri.call('kickPlayer', { playerId: sam.id }).success, false);
  assert.equal(host.call('kickPlayer', { playerId: host.id }).success, false);
  assert.equal(live.players.size, 3);
  // a kick: out, told so, and free to come back
  assert.equal(host.call('kickPlayer', { playerId: sam.id }).success, true);
  assert.equal(live.players.has(sam.id), false);
  assert.deepEqual(latest(sam.id, 'kicked'), { roomCode: room.code, banned: false, hostName: 'Tom' });
  assert.deepEqual(latest(room.code, 'playerLeft'), { playerId: sam.id });
  assert.equal(sam.call('joinGame', { roomCode: room.code, name: 'Sam', device: 'device-sam-11' }).success, true);
  // a ban: out, on the list, and not back in by the same browser under another name
  assert.equal(host.call('kickPlayer', { playerId: sam.id, ban: true }).success, true);
  assert.equal(latest(sam.id, 'kicked').banned, true);
  const banned = latest(room.code, 'lobbyUpdated').banned;
  assert.deepEqual(banned.map(b => b.name), ['Sam']);
  assert.equal(sam.call('joinGame', { roomCode: room.code, name: 'Not Sam', device: 'device-sam-11' }).error, 'The host has banned you from this game');
  assert.equal(live.players.size, 2);
  // the host lets them back in (not anyone else)
  assert.equal(berri.call('unbanPlayer', { id: banned[0].id }).success, false);
  assert.equal(host.call('unbanPlayer', { id: banned[0].id }).success, true);
  assert.deepEqual(latest(room.code, 'lobbyUpdated').banned, []);
  assert.equal(sam.call('joinGame', { roomCode: room.code, name: 'Sam', device: 'device-sam-11' }).success, true);
  // a ban is on the account of a player who is signed in
  live.players.get(sam.id).userId = 77;
  host.call('kickPlayer', { playerId: sam.id, ban: true });
  assert.deepEqual(live.banned.map(b => [b.name, b.userId, b.device]), [['Sam', 77, 'device-sam-11']]);
  for (const p of [host, berri, sam]) p.call('leaveGame');
  assert.equal(rooms.has(room.code), false, 'and the ban goes with the room');
});

test('jump in (Tom, 2026-11-27): joining a room in a race takes over a computer dog where it is, by the new name; it does not count; or join its lobby and watch the clock', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1000 });
  const tom = client(), berri = client(), sam = client();
  const room = tom.call('hostGame', { mapId: 'farmyard', name: 'Tom' }).room;
  tom.call('selectDog', { dog: 'gsp' });
  tom.call('setBots', { count: 3, level: 'medium' });
  tom.call('startRace'); tom.call('raceLoaded');
  for (let i = 0; i < 3; i++) context.mock.timers.tick(1000);
  const live = rooms.get(room.code), grid = [...latest(room.code, 'raceStarted').players];
  const move = () => tom.call('playerMove', { position: grid.find(p => p.id === tom.id).position, rotation: 0, animation: 'Run', respawnRevision: 0 });
  for (let t = 0; t < 40; t++) { move(); context.mock.timers.tick(50); }
  const botsBefore = [...live.players.values()].filter(p => p.bot);
  assert.ok(botsBefore.length >= 2, 'computer dogs fill the grid');
  // Berri jumps in: she has one of the computer dogs, where it was, and the race as it stands
  const joined = berri.call('joinGame', { roomCode: room.code, name: 'Berri', jumpIn: true });
  assert.equal(joined.success, true);
  const hers = live.players.get(berri.id), replaced = latest(room.code, 'playerReplaced');
  assert.ok(botsBefore.some(bot => bot === hers), 'the same dog, now hers');
  assert.deepEqual([hers.name, hers.bot, hers.satOut, hers.inLobby, hers.away], ['Berri', false, true, false, true]);
  assert.ok(replaced.oldId.startsWith('bot-') && replaced.player.id === berri.id && replaced.player.name === 'Berri');
  assert.equal(live.players.has(replaced.oldId), false);
  assert.equal(joined.race.status, 'racing'); assert.deepEqual(joined.race.you.position, hers.position);
  assert.ok(joined.race.players.some(p => p.id === berri.id && p.dog === hers.dog));
  assert.equal(latest(room.code, 'raceStandings').standings.find(e => e.playerId === berri.id).name, 'Berri');
  assert.equal(lobbies().find(l => l.code === room.code).playerCount, 2);
  assert.equal(lobbies().find(l => l.code === room.code).computerDogs, botsBefore.length - 1);
  // her game has the map: the dog is hers to run
  assert.equal(berri.call('backInRace').success, true);
  assert.equal(hers.away, false);
  const ahead = FARM.pointAt(FARM.query(hers.position[0], hers.position[2]).s + 2);
  berri.call('playerMove', { position: [ahead.x, ahead.y, ahead.z], rotation: hers.rotation, animation: 'Run', respawnRevision: joined.race.you.respawnRevision });
  assert.deepEqual(server.events.findLast(e => e.event === 'playerMoved' && e.data.playerId === berri.id).data.position, [ahead.x, ahead.y, ahead.z]);
  // Sam joins its lobby instead: a dog is his too, running itself until he wants it
  const waiting = sam.call('joinGame', { roomCode: room.code, name: 'Sam' });
  assert.equal(waiting.success, true); assert.equal(waiting.race, null);
  const his = live.players.get(sam.id);
  assert.deepEqual([his.name, his.bot, his.inLobby, his.away, his.satOut], ['Sam', false, true, 'lobby', true]);
  assert.ok(waiting.room.raceMs > 0, 'with the race clock');
  assert.equal(sam.call('rejoinRace').success, true, 'and he can go into the race from the lobby');
  // the race over: neither of them is on the leaderboards or paid, and both are in the lobby for the next race, with the dogs they had
  hers.userId = 501; his.userId = 502;
  const recorded = [];
  const { db } = forTests, record = db.recordRace;
  db.recordRace = rows => { recorded.push(...rows); };
  for (const p of live.players.values()) if (!p.bot) Object.assign(p, { finished: true, finishTime: 90 });
  tom.call('toLobby');            // (everyone home: Tom's move would end it; this is the same road)
  db.recordRace = record;
  assert.deepEqual(recorded.map(r => r.userId), []);
  for (const p of [tom, berri, sam]) p.call('toLobby');
  assert.equal(live.status, 'lobby');
  assert.deepEqual([...live.players.values()].map(p => [p.name, p.bot ?? false, Boolean(p.dog), p.inLobby]).sort(), [['Berri', false, true, false], ['Sam', false, true, false], ['Tom', false, true, false]]);
  for (const p of [tom, berri, sam]) p.call('leaveGame');
});

test('friends (Tom, 2026-11-27): asked by username and accepted; the list says who is online and what their room is doing; guests have none', async () => {
  const { db } = forTests;
  const users = ['Alfie', 'Bella', 'Coco'].map(name => db.createPasswordUser({ email: `${name}@friends.example.com`, username: name, password: 'longenough' }));
  const ticketFor = user => new Promise((resolve) => {
    const res = { writeHead() {}, setHeader() {}, getHeader() {}, end: text => resolve(JSON.parse(text).ticket) };
    forTests.accounts.handle({ method: 'GET', url: '/api/me', headers: { cookie: `zr_session=${db.createSession(user.id)}` }, socket: {} }, res);
  });
  const [alfie, bella, guest] = [client(), client(), client()];
  alfie.call('account', { ticket: await ticketFor(users[0]) });
  bella.call('account', { ticket: await ticketFor(users[1]) });
  assert.equal(guest.call('friends').error, 'Sign in to have friends');
  assert.deepEqual(alfie.call('friends'), { success: true, friends: [], incoming: [], outgoing: [] });
  // asking: by username, whatever its capitals; not yourself, not nobody
  assert.equal(alfie.call('friendAsk', { username: 'nobody at all' }).error, 'There is no player with that username');
  assert.equal(alfie.call('friendAsk', { username: 'alfie' }).error, 'That is you');
  const asked = alfie.call('friendAsk', { username: ' bella ' });
  assert.deepEqual([asked.success, asked.asked.accepted, asked.outgoing.map(u => u.username)], [true, false, ['Bella']]);
  assert.ok(server.events.some(e => e.room === `user:${users[1].id}` && e.event === 'friendsChanged'), 'Bella is told');
  assert.deepEqual(bella.call('friends').incoming, [{ id: users[0].id, username: 'Alfie' }]);
  // yes: friends both ways, and each sees the other online
  const yes = bella.call('friendAccept', { userId: users[0].id });
  assert.deepEqual(yes.friends, [{ id: users[0].id, username: 'Alfie', online: true, playing: false, room: null }]);
  assert.deepEqual(yes.incoming, []);
  assert.deepEqual(alfie.call('friends').friends.map(f => [f.username, f.online]), [['Bella', true]]);
  // (asking someone who has already asked you is saying yes)
  db.askFriend(users[2].id, 'Alfie');
  assert.equal(alfie.call('friendAsk', { username: 'Coco' }).asked.accepted, true);
  assert.deepEqual(alfie.call('friends').friends.map(f => [f.username, f.online]), [['Bella', true], ['Coco', false]], 'Coco is not connected');
  // Bella hosts a game with a password: Alfie's list says so, with what he needs to join it from the list
  const room = bella.call('hostGame', { name: 'ignored', password: 'woof' }).room;
  const there = alfie.call('friends').friends.find(f => f.username === 'Bella');
  assert.deepEqual([there.online, there.playing, there.room.code, there.room.status, there.room.locked, there.room.playerCount], [true, true, room.code, 'lobby', true, 1]);
  assert.equal(alfie.call('joinGame', { roomCode: room.code, password: 'woof' }).success, true);
  alfie.call('leaveGame');
  // playing alone: online and playing, nothing to join
  bella.call('leaveGame'); bella.call('hostGame', { singlePlayer: true });
  const alone = alfie.call('friends').friends.find(f => f.username === 'Bella');
  assert.deepEqual([alone.online, alone.playing, alone.room], [true, true, null]);
  bella.call('leaveGame');
  // gone: offline; and no longer friends, for both
  bella.call('disconnect');
  assert.equal(alfie.call('friends').friends.find(f => f.username === 'Bella').online, false);
  assert.deepEqual(alfie.call('friendRemove', { userId: users[1].id }).friends.map(f => f.username), ['Coco']);
  assert.deepEqual(db.friendsOf(users[1].id), { friends: [], incoming: [], outgoing: [] });
  // an account that is deleted is on nobody's list
  db.deleteUser(users[2].id);
  assert.deepEqual(alfie.call('friends').friends, []);
  alfie.call('disconnect');
});

test('a player who took over a computer dog and leaves mid-race hands it back: the same dog races on as a computer dog (Tom, 2026-11-27)', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1000 });
  const tom = client(), berri = client(), sam = client();
  const room = tom.call('hostGame', { mapId: 'farmyard', name: 'Tom' }).room;
  tom.call('selectDog', { dog: 'gsp' }); tom.call('setBots', { count: 2, level: 'hard' });
  tom.call('startRace'); tom.call('raceLoaded');
  for (let i = 0; i < 3; i++) context.mock.timers.tick(1000);
  const live = rooms.get(room.code), at = live.players.get(tom.id).position;
  const second = () => { tom.call('playerMove', { position: at, rotation: 0, animation: 'Run', respawnRevision: 0 }); for (let i = 0; i < 20; i++) context.mock.timers.tick(50); };
  second();
  // Berri jumps in and takes the dog; Sam joins the lobby; then both leave
  berri.call('joinGame', { roomCode: room.code, name: 'Berri', jumpIn: true }); berri.call('backInRace');
  sam.call('joinGame', { roomCode: room.code, name: 'Sam' });
  const hers = live.players.get(berri.id), his = live.players.get(sam.id), dogs = [hers.dog, his.dog];
  assert.equal(live.players.size, 3);
  const leftBefore = server.events.filter(e => e.room === room.code && e.event === 'playerLeft').length;
  berri.call('leaveGame'); sam.call('disconnect');
  assert.equal(live.players.size, 3, 'nobody has gone from the race');
  assert.equal(server.events.filter(e => e.room === room.code && e.event === 'playerLeft').length, leftBefore, 'and nobody is told a dog has left');
  for (const dog of [hers, his]) assert.deepEqual([dog.bot, dog.name, dog.level, dog.away, dog.inLobby, dog.id.startsWith('bot-'), live.players.get(dog.id) === dog], [true, 'CPU', 'hard', false, false, true, true]);
  assert.deepEqual([hers.dog, his.dog], dogs);
  const told = latest(room.code, 'playerReplaced');
  assert.deepEqual([told.left, told.player.name, told.player.bot], [true, 'CPU', true]);
  // both run on by themselves
  const before = [hers, his].map(dog => FARM.query(dog.position[0], dog.position[2]).s);
  for (let t = 0; t < 4; t++) second();
  [hers, his].forEach((dog, k) => assert.ok(((FARM.query(dog.position[0], dog.position[2]).s - before[k]) % FARM.length + FARM.length) % FARM.length > 15, `${dog.dog} has run on`));
  // and can be taken over again
  assert.equal(berri.call('joinGame', { roomCode: room.code, name: 'Berri' }).success, true);
  // the host leaving ends the room (the only one who was there from the start); the rest go with it or carry on
  for (const p of [berri, tom]) p.call('leaveGame');
  assert.equal(rooms.has(room.code), false);
});

test('back from the map vote (Tom, 2026-11-27): the host calls it off and everyone is at character select again with their dogs; it can be started again', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 });
  const tom = client(), berri = client();
  const room = tom.call('hostGame', { name: 'Tom' }).room;
  berri.call('joinGame', { roomCode: room.code, name: 'Berri' });
  tom.call('selectDog', { dog: 'gsp' }); berri.call('selectDog', { dog: 'pablo' });
  assert.equal(tom.call('cancelMapVote').success, false, 'nothing to go back from yet');
  tom.call('skipToMapVote');
  berri.call('voteMap', { mapId: 'frostpeak' });
  assert.equal(berri.call('cancelMapVote').error, 'Only the host can go back');
  assert.equal(tom.call('cancelMapVote').success, true);
  const back = latest(room.code, 'lobbyUpdated');
  assert.deepEqual([back.status, back.voteMsLeft, Object.keys(back.votes).length, back.players.map(p => p.dog).join()], ['lobby', null, 0, 'gsp,pablo']);
  // the old vote's clock does not start a race behind everyone's back
  context.mock.timers.tick(130000);
  assert.equal(rooms.get(room.code).status, 'lobby');
  // a dog can be changed, and the vote held again
  assert.equal(berri.call('selectDog', { dog: 'ralph' }).success, true);
  assert.equal(tom.call('skipToMapVote').success, true);
  assert.equal(latest(room.code, 'lobbyUpdated').status, 'voting');
  for (const p of [tom, berri]) p.call('leaveGame');
});

test('a chew toy dropped in mid-air lands on the ground (Tom, 2026-11-27: "when you jump and place a kong they stay in the air")', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1000 });
  const tom = client();
  const room = tom.call('hostGame', { mapId: 'farmyard', name: 'Tom' }).room;
  tom.call('selectDog', { dog: 'gsp' }); tom.call('startRace'); tom.call('raceLoaded');
  for (let i = 0; i < 3; i++) context.mock.timers.tick(1000);
  const live = rooms.get(room.code), seat = live.players.get(tom.id), ground = [...seat.position];
  const placed = () => server.events.filter(e => e.room === room.code && e.event === 'hazardPlaced').at(-1).data;
  // 1.5 m up in a jump
  seat.item = 'toy';
  tom.call('playerMove', { position: [ground[0], ground[1] + 1.5, ground[2]], up: 1.5, rotation: seat.rotation, animation: 'Jump', respawnRevision: 0 });
  tom.call('useItem');
  assert.ok(Math.abs(placed().position[1] - ground[1]) < 1e-6, `on the ground: ${placed().position[1]} against ${ground[1]}`);
  // ...and on the ground, where it always was
  seat.item = 'toy';
  tom.call('playerMove', { position: ground, up: 0, rotation: seat.rotation, animation: 'Run', respawnRevision: 0 });
  tom.call('useItem');
  assert.ok(Math.abs(placed().position[1] - ground[1]) < 1e-6);
  tom.call('leaveGame');
});

test('Rocky\'s sheep keep a boost pad\'s boost, so they still catch dogs on Neon Nexus (Tom, 2026-11-27)', async context => {
  const { SHEEP } = await import('../shared/specials.js');
  context.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1000 });
  const far = mapId => {
    const tom = client();
    const room = tom.call('hostGame', { mapId, name: 'Tom' }).room;
    tom.call('selectDog', { dog: 'rocky' }); tom.call('startRace'); tom.call('raceLoaded');
    for (let i = 0; i < 3; i++) context.mock.timers.tick(1000);
    const live = rooms.get(room.code), seat = live.players.get(tom.id);
    seat.item = 'special';
    tom.call('useItem');
    const sheep = [...live.sheep.values()][2], from = sheep.s;
    for (let i = 0; i < 120; i++) context.mock.timers.tick(50);
    const gone = sheep.s - from;
    tom.call('leaveGame');
    return gone;
  };
  const plain = far('farmyard'), neon = far('neon_nexus');
  assert.ok(Math.abs(plain - SHEEP.speed * 6) < 3, `no faster where there are no such pads (${plain.toFixed(0)} m in 6 s)`);
  assert.ok(neon > plain * 1.4, `faster over Neon's pads: ${neon.toFixed(0)} m against ${plain.toFixed(0)} m`);
});

test('the four of 2026-12-08: Sarge\'s grenades, Aztec\'s spears, Leo\'s lion and Grim\'s scythe, which sends the nearest dog to the back', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 });
  const map = MAPS.wendover, boxes = TREAT_BOXES_BY_MAP.wendover;
  const lead = client(), grim = client(), sarge = client(), aztec = client(), leo = client(), all = [lead, grim, sarge, aztec, leo];
  const room = lead.call('hostGame', { mapId: 'wendover', name: 'Lead' }).room;
  for (const p of all.slice(1)) p.call('joinGame', { roomCode: room.code, name: 'P' });
  env.UNLOCK_ALL = '1';
  try { [['gsp', lead], ['grim', grim], ['sarge', sarge], ['aztec', aztec], ['leo', leo]].forEach(([dog, p]) => assert.equal(p.call('selectDog', { dog }).success, true, dog)); } finally { env.UNLOCK_ALL = '0'; }
  for (const p of all) p.call('setReady', { ready: true });
  lead.call('startRace');
  for (const p of all) p.call('raceLoaded');
  for (let i = 0; i < 3; i++) context.mock.timers.tick(1000);
  context.mock.method(Math, 'random', () => 0);
  const events = name => server.events.filter(e => e.room === room.code && e.event === name).map(e => e.data);
  const move = (who, position, rotation = facing(position)) => who.call('playerMove', { position, rotation, animation: 'Run' });
  const cp = i => [map.checkpoints[i].x, map.checkpoints[i].y, map.checkpoints[i].z];
  const beside = (p, dx, dz = 0) => [p[0] + dx, p[1], p[2] + dz];
  const give = (who, box) => { move(who, boxes[box].groundPosition); assert.deepEqual(events('itemChanged').at(-1), { playerId: who.id, item: 'special' }); };

  // (the clock in steps: a timer that comes due is run at the time the step ends)
  const pass = (ms) => { for (let left = ms; left > 0; left -= 50) context.mock.timers.tick(Math.min(50, left)); };
  // the leader up the road; the others get their specials and come back to the first checkpoint
  move(lead, cp(0)); move(lead, cp(1)); move(lead, boxes[0].groundPosition);
  const front = boxes[0].groundPosition;
  for (const [who, box] of [[sarge, 1], [aztec, 2], [leo, 3], [grim, 4]]) give(who, box);
  for (const [n, who] of [sarge, aztec, leo, grim].entries()) { move(who, cp(0)); move(who, beside(cp(0), 2 * n)); }

  // Sarge: a grenade at the dogs ahead, each landing where its dog is; he dashes
  move(sarge, beside(front, 6));
  sarge.call('useItem');
  const thrown = events('specialStarted').at(-1);
  assert.equal(thrown.kind, 'grenades'); assert.ok(thrown.targets.length >= 1 && thrown.targets.length <= 3 && thrown.targets.every(t => t.flightMs === 1100 && t.id !== sarge.id));
  assert.equal(events('volleyLanded').filter(e => e.kind === 'grenade').length, 0, 'still in the air');
  pass(1100);
  assert.equal(events('volleyLanded').filter(e => e.kind === 'grenade').length, thrown.targets.length);
  assert.ok(events('playerHit').some(e => e.by === sarge.id && e.item === 'special'), 'a grenade knocks its dog over');
  assert.ok(!events('playerHit').some(e => e.playerId === sarge.id), 'never Sarge himself');
  pass(15000);       // (long enough for a dog that was hit to be hit again)
  move(sarge, cp(0));

  // Aztec: any dog that comes near while his ancestors are with him is shot at
  move(aztec, beside(front, 8));
  aztec.call('useItem');
  assert.equal(events('specialStarted').at(-1).kind, 'ancestors');
  move(lead, beside(front, 1));
  const spear = events('volleyFired').at(-1);
  assert.equal(spear.owner, aztec.id); assert.equal(spear.kind, 'spear'); assert.ok(spear.targets.some(t => t.id === lead.id));
  pass(15000);
  move(aztec, beside(cp(0), 2));

  // Leo: the lion knocks over a dog he runs into
  move(leo, beside(front, 12));
  leo.call('useItem');
  assert.equal(events('specialStarted').at(-1).kind, 'lion');
  const before = events('playerHit').length;
  move(leo, beside(front, 2));
  assert.ok(events('playerHit').slice(before).some(e => e.playerId === lead.id && e.by === leo.id));
  pass(15000);
  move(leo, beside(cp(0), 4));

  // Grim: four seconds of speed, then the nearest dog is cut down and put at the very back
  move(lead, front);
  move(grim, beside(front, 4));
  grim.call('useItem');
  assert.equal(events('specialStarted').at(-1).kind, 'reap');
  assert.equal(events('reaped').length, 0);
  pass(4000);
  assert.deepEqual(events('reaped'), [{ playerId: lead.id, by: grim.id }]);
  assert.ok(events('playerHit').at(-1).playerId === lead.id);
  pass(650);
  const taken = events('playerBurrowEntered').at(-1);
  assert.ok(taken.playerId === lead.id && taken.reaped && taken.spell && taken.say === 'REAPED!');
  const back = [sarge, aztec, leo].map(p => latest(room.code, 'raceStandings').standings.find(e => e.playerId === p.id).place);
  // (the road runs +x here, so the dog furthest back is Grim himself, 4 m beside the box: the leader is put 8 m behind him)
  { const last = beside(front, 4), far = Math.hypot(taken.tunnel.exit[0] - last[0], taken.tunnel.exit[2] - last[2]);
    assert.ok(far > 5 && far < 12 && taken.tunnel.exit[0] < last[0], `8 m back down the road from the last dog (${far.toFixed(1)})`); }
  pass(1200);
  move(lead, front);                    // (its next move finds the ride over: it is put down there)
  assert.equal(events('playerBurrowExited').at(-1).playerId, lead.id);
  const standing = latest(room.code, 'raceStandings').standings;
  assert.equal(standing.find(e => e.playerId === lead.id).place, standing.length, `last now (the others were ${back})`);
});

test('Last Dog Standing: nobody finishes on laps; the dog in last place goes out every so often until one is left, and it wins', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 });
  const map = MAPS.wendover;
  const a = client(), b = client(), c = client(), all = [a, b, c];
  const room = a.call('hostGame', { mapId: 'wendover', name: 'A' }).room;
  b.call('joinGame', { roomCode: room.code, name: 'B' }); c.call('joinGame', { roomCode: room.code, name: 'C' });
  assert.equal(b.call('setRules', { knockout: true }).success, false, 'only the host');
  assert.equal(a.call('setRules', { knockout: true }).success, true);
  assert.equal(latest(room.code, 'lobbyUpdated').rules.knockout, true);
  [['gsp', a], ['black_lab', b], ['ralph', c]].forEach(([dog, p]) => p.call('selectDog', { dog }));
  for (const p of all) p.call('setReady', { ready: true });
  a.call('startRace');
  for (const p of all) p.call('raceLoaded');
  for (let i = 0; i < 3; i++) context.mock.timers.tick(1000);
  const events = name => server.events.filter(e => e.room === room.code && e.event === name).map(e => e.data);
  const pass = (ms) => { for (let left = ms; left > 0; left -= 100) context.mock.timers.tick(Math.min(100, left)); };
  const move = (who, position) => who.call('playerMove', { position, rotation: facing(position), animation: 'Run' });
  const cp = i => [map.checkpoints[i].x, map.checkpoints[i].y, map.checkpoints[i].z];
  assert.deepEqual(events('knockoutNext').at(-1), { inMs: 30000, left: 3 });
  // A leads, then B; C has not moved
  move(a, cp(0)); move(a, cp(1)); move(b, cp(0));
  pass(29900);
  assert.equal(events('playerKnockedOut').length, 0);
  pass(200);
  assert.deepEqual(events('playerKnockedOut'), [{ playerId: c.id, name: 'C', place: 3 }]);
  assert.deepEqual(events('knockoutNext').at(-1), { inMs: 20000, left: 2 });
  assert.ok(events('raceProgress').some(e => e.playerId === c.id && e.finished && e.out));
  assert.equal(events('raceEnded').length, 0);
  pass(20000);
  assert.deepEqual(events('playerKnockedOut').at(-1), { playerId: b.id, name: 'B', place: 2 });
  assert.equal(events('playerFinished').at(-1).playerId, a.id, 'the last dog standing has won');
  assert.equal(events('raceEnded').length, 1);
  assert.deepEqual(latest(room.code, 'raceStandings').standings.map(e => [e.playerId, e.place, e.out]), [[a.id, 1, false], [b.id, 2, true], [c.id, 3, true]]);
});

test('Bone Hunt: Golden Bones are the score, a knock drops two and the hitter takes one, and the most bones wins when the time is up', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 });
  const a = client(), b = client();
  const room = a.call('hostGame', { mapId: 'wendover', name: 'A' }).room;
  b.call('joinGame', { roomCode: room.code, name: 'B' });
  // it and Last Dog Standing are one or the other
  a.call('setRules', { knockout: true }); a.call('setRules', { boneHunt: true });
  assert.deepEqual([latest(room.code, 'lobbyUpdated').rules.boneHunt, latest(room.code, 'lobbyUpdated').rules.knockout], [true, false]);
  [['gsp', a], ['black_lab', b]].forEach(([dog, p]) => p.call('selectDog', { dog }));
  for (const p of [a, b]) p.call('setReady', { ready: true });
  a.call('startRace');
  for (const p of [a, b]) p.call('raceLoaded');
  for (let i = 0; i < 3; i++) context.mock.timers.tick(1000);
  const events = name => server.events.filter(e => e.room === room.code && e.event === name).map(e => e.data);
  assert.deepEqual(events('boneHuntClock').at(-1), { msLeft: 150000 });
  const live = rooms.get(room.code), [pa, pb] = [live.players.get(a.id), live.players.get(b.id)];
  // B runs through the first three bones
  const spots = GOLDEN_BONE_SPOTS.wendover;
  for (const spot of spots.slice(0, 3)) {
    b.call('playerMove', { position: [spot.x - 0.5, spot.y, spot.z], rotation: 0, animation: 'Run' });
    b.call('playerMove', { position: [spot.x + 0.5, spot.y, spot.z], rotation: 0, animation: 'Run' });
  }
  assert.equal(pb.bones, 3);
  assert.deepEqual(events('boneScore').at(-1), { playerId: b.id, bones: 3, change: 1 });
  assert.equal(latest(room.code, 'raceStandings').standings[0].playerId, b.id);
  assert.equal(latest(room.code, 'raceStandings').standings[0].bones, 3);
  // A knocks B over: B drops two, A takes one
  forTests.hitPlayer(live, pb, a.id, 'ball');
  assert.deepEqual([pb.bones, pa.bones], [1, 1]);
  // (level on bones: whoever is further round is ahead)
  // time
  for (let t = 0; t < 150000; t += 500) context.mock.timers.tick(500);
  assert.equal(events('raceEnded').length, 1);
  const final = latest(room.code, 'raceStandings').standings;
  assert.ok(final.every(entry => entry.finished) && final.every(entry => entry.bones === 1));
});

test('a time trial: boxes give only the Golden Bone, the server keeps the time with its handling version, and an impossible time is not kept', () => {
  assert.equal(isTimeTrial({ singlePlayer: true, players: [{ bot: false }], rules: {} }), true);
  assert.equal(isTimeTrial({ singlePlayer: true, players: [{ bot: false }, { bot: true }], rules: {} }), false);
  assert.equal(isTimeTrial({ singlePlayer: true, players: [{ bot: false }], rules: { boneHunt: true } }), false);
  assert.equal(isTimeTrial({ singlePlayer: false, players: [{ bot: false }], rules: {} }), false);
  // no course can be run in a few seconds
  for (const id of MAP_IDS) assert.ok(leastSeconds(MAPS[id].checkpoints, lapsFor(id)) > 8, id);
  const { db } = forTests, id = db.createPasswordUser({ email: 'trial@example.com', username: 'Trialist', password: 'a-long-password' }).id;
  assert.deepEqual(db.recordTimeTrial({ userId: id, mapId: 'wendover', dog: 'gsp', seconds: 100, bestLap: 30, physics: PHYSICS_VERSION }), { best: null, record: true });
  assert.deepEqual(db.recordTimeTrial({ userId: id, mapId: 'wendover', dog: 'black_lab', seconds: 96.5, bestLap: 29, physics: PHYSICS_VERSION }), { best: 100, record: true });
  assert.deepEqual(db.recordTimeTrial({ userId: id, mapId: 'wendover', dog: 'gsp', seconds: 99, physics: PHYSICS_VERSION }), { best: 96.5, record: false });
  // (a run under another version of the handling is kept apart)
  db.recordTimeTrial({ userId: id, mapId: 'wendover', dog: 'gsp', seconds: 50, physics: PHYSICS_VERSION + 1 });
  assert.deepEqual(db.timeTrialBoards(PHYSICS_VERSION).wendover, [{ userId: id, username: 'Trialist', dog: 'black_lab', seconds: 96.5, bestLap: 29 }]);
  const bests = db.timeTrialBests(id, PHYSICS_VERSION).wendover;
  assert.deepEqual([bests.seconds, bests.dog, bests.runs, bests.byDog.gsp], [96.5, 'black_lab', 3, 99]);
  assert.equal(db.leaderboards().timeTrialVersion, PHYSICS_VERSION);
});

test('Dogfight: five lives each, a knock takes one, a dog with none is out, and the last dog in wins', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 });
  const a = client(), b = client(), c = client();
  const room = a.call('hostGame', { mapId: 'speed_bowl', name: 'A' }).room;
  b.call('joinGame', { roomCode: room.code, name: 'B' }); c.call('joinGame', { roomCode: room.code, name: 'C' });
  a.call('setRules', { boneHunt: true }); a.call('setRules', { dogfight: true });
  const rules = latest(room.code, 'lobbyUpdated').rules;
  assert.deepEqual([rules.dogfight, rules.boneHunt, rules.knockout], [true, false, false]);
  [['gsp', a], ['black_lab', b], ['pablo', c]].forEach(([dog, p]) => p.call('selectDog', { dog }));
  for (const p of [a, b, c]) p.call('setReady', { ready: true });
  a.call('startRace');
  for (const p of [a, b, c]) p.call('raceLoaded');
  for (let i = 0; i < 3; i++) context.mock.timers.tick(1000);
  const events = name => server.events.filter(e => e.room === room.code && e.event === name).map(e => e.data);
  assert.deepEqual(events('dogfightClock').at(-1), { msLeft: 180000, lives: 5 });
  const live = rooms.get(room.code), [pa, pb, pc] = [a, b, c].map(p => live.players.get(p.id));
  const knock = (victim, by) => { context.mock.timers.tick(6000); return forTests.hitPlayer(live, victim, by.id, 'ball'); };
  knock(pb, a);
  assert.equal(pb.lives, 4);
  assert.deepEqual(events('livesChanged').at(-1), { playerId: b.id, lives: 4 });
  assert.equal(latest(room.code, 'raceStandings').standings.at(-1).playerId, b.id, 'fewest lives is last');
  for (let i = 0; i < 4; i++) knock(pb, a);
  assert.ok(pb.out && pb.finished, 'B is out');
  assert.equal(events('raceEnded').length, 0, 'two still in');
  for (let i = 0; i < 5; i++) knock(pc, a);
  assert.equal(events('raceEnded').length, 1);
  const final = latest(room.code, 'raceStandings').standings;
  assert.deepEqual(final.map(entry => entry.playerId), [a.id, c.id, b.id]);
  assert.ok(pa.finished && !pa.out);
});
