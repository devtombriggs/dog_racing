import { useEffect, useRef, useState } from 'react';
import { DOGS, STAT_LABELS, playerColor } from '../config/dogs.js';
import { shownStat } from '../../shared/dogStats.js';
import { SPECIALS } from '../../shared/specials.js';
import { VOICE_CHAT } from '../config/env.js';
import { BotSettings, RaceOptions } from './BotSettings.jsx';
import { Paw } from './Paw.jsx';
import { arrowKeys, tileHandlers } from './tileGrid.js';
import { restrictMenuPad, padInUse, lastMenuPad } from './menuPad.js';
import { padDirection, REPEAT } from './padNav.js';
import { LOCAL_PLAYERS } from '../../shared/botLevels.js';
import { useAccount } from './useAccount.js';
import { SHOP_ITEM, LOCKED_DOGS, dogUnlocked } from '../../shared/shop.js';
import { Coins } from './shopArt.jsx';
import { LobbyPlayers } from './LobbyPlayers.jsx';

// (in alphabetical order of their names)
// by name; the dogs from the Shop after all the others, at the bottom (Tom, 2026-11-26)
const DOG_IDS = Object.keys(DOGS).sort((a, b) => Boolean(LOCKED_DOGS[a]) - Boolean(LOCKED_DOGS[b]) || DOGS[a].displayName.localeCompare(DOGS[b].displayName));
// A phone on its side has little height: there the tiles are eight across and get most of the board, and the box of
// details is the narrow one (Tom, 2026-12-03: the tiles were too small to tap).  The same words as in menu.css
const SHORT_SCREEN = '(max-height: 560px) and (min-aspect-ratio: 11/10)';
function useShortScreen() {
  const [short, setShort] = useState(() => typeof matchMedia === 'function' && matchMedia(SHORT_SCREEN).matches);
  useEffect(() => {
    if (typeof matchMedia !== 'function') return undefined;
    const query = matchMedia(SHORT_SCREEN), changed = () => setShort(query.matches);
    changed();
    query.addEventListener('change', changed);
    return () => query.removeEventListener('change', changed);
  }, []);
  return short;
}
// (small copies of the portraits, made beside the full-size ones: public/portraits/*.webp)
const portrait = dog => dog.portrait.replace(/\.png.*$/, '.webp');

// What each dog's special does, in a line (the rules are in shared/specials.js)
const SPECIAL_WORDS = {
  ralph: 'Flies over everyone for 15 seconds, and nothing can hit him',
  pablo: 'Ten seconds on a sled with two friends, knocking over any dog in the way',
  second_dog: 'A five-second whirl that knocks over any dog she spins into',
  gsp: 'Sends a pheasant after every other dog to knock it over',
  enzo: 'Ten seconds of bounding on his belly, squashing any dog he lands on',
  rocky: 'Five sheep charge up the road, each knocking over the first dog it reaches',
  kombu: 'Seaweed pulls him under and puts him down far up the road',
  baz_naz: 'The twins pull their rope tight across the road, run faster through anything, and trip whoever it catches',
  jazz: 'One great stomp: every other dog can barely move for five seconds, and loses its special, its shield and whatever it was carrying',
  casper: 'Rugby shirt on, ball in paws: six seconds flat out on his back legs flattening any dog in his way, then the ball flies at the leader',
  ziggy: 'Four and a half seconds faster than anything on four legs, lightning at her heels, and she steers it herself',
  nacho: 'Grows as big as a horse for six seconds: faster, unstoppable, and any dog in his way is flattened',
  barney: 'His ears spin like rotor blades and he flies over everyone, and nothing can hit him',
  merlin: 'A wizard’s luck: each special he is given is his own or that of a dog in the race with him. His own turns every other dog into a hopping frog, then shuffles the field and lands him in 2nd',
  jimmy: 'Turns into a dragon, much faster, and fires up to five fireworks at the leader: more the further back he is',
  berri: 'A berry each for the three dogs nearest her, knocking them over, and five seconds of berry-powered speed',
  blackbeard: 'Eight seconds aboard his ship, faster, firing a cannon at every dog that comes in range',
  roxy: 'Six seconds flat out on her back legs: any dog she reaches gets a punch that slows it right down',
  revenant: 'Every dog he can see ahead is lifted into the air and hit with a laser, then he steps out of smoke in 2nd. Never from 1st or 2nd',
  leo: 'Six seconds as a golden lion: much faster, and any dog in his way is knocked flying',
  grim: 'Four seconds of spectral speed, then his scythe sends the dog nearest him to the very back of the race',
  aztec: 'His ancestors run with him for six seconds, and every dog that comes near gets an arrow or a spear',
  sarge: 'A grenade each for the three dogs nearest ahead, flattening anyone standing close, and a dash',
  black_lab: 'Rides her own wave for five seconds: the fastest of the lot, but it steers itself',
};

// Character select: one of each dog per race, and everyone can see who is looking at what.
// A box of portraits; the dog highlighted is shown large beside it with its stats and its special.
export function DogSelectScreen({ session, state }) {
  const { room, hoveredDog, connected, accessibilityMode, voiceEnabled, voiceStatus, error, local } = state;
  const COLUMNS = useShortScreen() ? 8 : 4;
  const ROWS = Math.ceil((DOG_IDS.length + 2) / COLUMNS);       // (the Random tile at the end is two wide)

  // Split screen (a local game, or other players at this screen in a multiplayer room): everyone picks at once, each with a
  // highlight of their own, moved with what they drive with (Tom, 2026-12-02: "don't have 1 player pick then the other one,
  // just show both players moving").  Player 1 has the keyboard and mouse unless they came in on a controller.
  const sessions = local ? session.localSessions : [session];
  const localIds = sessions.map((each, index) => (index === 0 ? state.socketId : each.socket?.id ?? null));
  const socketId = state.socketId;
  const describe = device => (!device || device.type === 'keyboard' ? 'keyboard' : `controller ${device.index + 1}`);
  const [cursors, setCursors] = useState({});          // { player number: the dog their highlight is on }
  const [focus, setFocus] = useState(0);               // the player at this screen who moved last: the big picture is of their dog
  useEffect(() => { if (room?.local) session.freeLocalDogs(); }, [room?.local, session]);
  // (what player 1 came in with: a controller if that was the last thing used in the menus, else the keyboard)
  const [firstPad] = useState(() => (padInUse() ? lastMenuPad() : null));
  const online = Boolean(room) && !room.singlePlayer;
  const lobbyOpen = room?.status === 'lobby';
  // (the menus' own controller: nobody's while players each have a highlight; in a multiplayer room, only player 1's, so that
  // A on another controller is that player joining and not a press of whatever is highlighted)
  useEffect(() => { restrictMenuPad(local ? -1 : online ? firstPad ?? -1 : null); return () => restrictMenuPad(null); }, [local, online, firstPad]);
  const pick = id => (local ? session.pickDogFor(0, id) : session.selectDog(id));

  // dogs from the Shop (shared/shop.js) that this player has not bought yet: shown, but not to be picked
  const { wallet } = useAccount();
  const locked = id => !dogUnlocked(id, wallet?.owned ?? []);
  const myDog = room?.players.find(player => player.id === socketId)?.dog ?? null;
  const multiplayer = !room?.singlePlayer;
  const dogOf = index => room?.players.find(player => player.id === localIds[index])?.dog ?? null;
  // a race is on and this player is in the lobby (they went back, or it is still going): no changing dogs until it is over
  const raceOn = ['loading', 'countdown', 'racing', 'finished'].includes(room?.status);
  const waitingFor = room?.players.filter(player => !player.dog).length ?? 0;
  const takenBy = id => room?.players.find(player => player.dog === id && player.id !== socketId);

  // the dog shown large: the last one pointed at, to begin with this player's own (or the first free one)
  const [pointedAt, setPointedAt] = useState(null);
  const cursorOf = index => cursors[index] ?? dogOf(index) ?? DOG_IDS.filter(id => !locked(id))[index] ?? DOG_IDS[0];
  const shown = local ? cursorOf(focus) : pointedAt ?? myDog ?? DOG_IDS.find(id => !takenBy(id) && !locked(id)) ?? DOG_IDS[0];
  // (the mouse is the keyboard player's: player 1, unless they have a controller and someone else has the keyboard)
  const mouse = Math.max(0, sessions.findIndex(each => each.device?.type === 'keyboard'));

  // what the players at this screen do, each with their own keys or controller
  const canJoin = online && lobbyOpen && !room?.local && sessions.length < LOCAL_PLAYERS && (room?.players.length ?? 0) < 6 && connected;
  // (what is free for the next player at this screen to join with)
  const inUse = local ? sessions.map(each => each.device) : [firstPad !== null ? { type: 'pad' } : { type: 'keyboard' }];
  const keyboardFree = !inUse.some(device => device?.type === 'keyboard'), padTaken = inUse.some(device => device?.type === 'pad');
  const takenByAny = id => room?.players.find(player => player.dog === id);
  const live = useRef(null), acting = useRef(null), joining = useRef(null);
  const act = (index, what) => {
    const now = live.current;
    if (!now.local || !now.sessions[index]) return;
    setFocus(index);
    if (what === 'pick') { const id = now.cursorOf(index); if (!now.dogOf(index) && !now.taken(id) && !now.locked(id) && !now.raceOn) session.pickDogFor(index, id); return; }
    if (what === 'unpick') { if (now.dogOf(index) && !now.raceOn) session.unpickDogFor(index); return; }
    if (now.dogOf(index)) return;                                    // (picked: the highlight stays on their dog)
    const at = DOG_IDS.indexOf(now.cursorOf(index)), step = { left: -1, right: 1, up: -COLUMNS, down: COLUMNS }[what] ?? 0;
    const next = DOG_IDS[at + step];
    if (next) { setCursors(all => ({ ...all, [index]: next })); now.sessions[index].socket?.emit('hoverDog', { dog: next }); }
  };
  // (what the key and controller listeners below go by, as it is now)
  useEffect(() => {
    live.current = { sessions, cursorOf, dogOf, locked, taken: takenByAny, raceOn, local };
    acting.current = act;
    joining.current = { canJoin, sessions, firstPad, local };
  });
  useEffect(() => {
    if (!local) return undefined;
    document.activeElement?.blur?.();
    const KEYS = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down', Enter: 'pick', NumpadEnter: 'pick', Space: 'pick', Backspace: 'unpick' };
    const onKey = (event) => {
      const what = KEYS[event.code], index = live.current.sessions.findIndex(each => each.device?.type === 'keyboard');
      if (!what || index < 0 || event.target?.matches?.('input, textarea')) return;
      event.preventDefault(); event.stopPropagation();
      if (event.repeat && (what === 'pick' || what === 'unpick')) return;          // (a held arrow keeps moving; a held Enter is one pick)
      acting.current(index, what);
    };
    window.addEventListener('keydown', onKey, true);
    const held = new Map();
    let frame = 0;
    const poll = () => {
      frame = requestAnimationFrame(poll);
      const pads = navigator.getGamepads ? [...navigator.getGamepads()] : [], time = performance.now();
      live.current.sessions.forEach((each, index) => {
        if (each.device?.type !== 'pad') return;
        const pad = pads.find(found => found?.index === each.device.index);
        if (!pad?.connected) return;
        const was = held.get(index) ?? { a: true, b: true, start: true, direction: null, nextAt: 0 };        // (a button held as they join does nothing)
        const a = Boolean(pad.buttons[0]?.pressed), b = Boolean(pad.buttons[1]?.pressed), start = Boolean(pad.buttons[9]?.pressed), direction = padDirection(pad);
        if (a && !was.a) acting.current(index, 'pick');
        if (b && !was.b) acting.current(index, 'unpick');
        // (player 1 on a controller: Start is the button at the bottom of the screen, Next)
        if (start && !was.start && index === 0) document.querySelector('[data-next]:not(:disabled)')?.click();
        let nextAt = was.nextAt;
        if (direction && (direction !== was.direction || time >= was.nextAt)) { acting.current(index, direction); nextAt = time + (direction === was.direction ? REPEAT.thenMs : REPEAT.firstMs); }
        held.set(index, { a, b, start, direction, nextAt: direction ? nextAt : 0 });
      });
    };
    poll();
    return () => { window.removeEventListener('keydown', onKey, true); cancelAnimationFrame(frame); };
  }, [local]);

  // A multiplayer room: another player at this screen joins with Enter (if the keyboard is free) or A on a controller nobody
  // here is using (Tom, 2026-12-02).  They are in the room as "<name> - guest", and the race is split between you
  useEffect(() => {
    if (!online) return undefined;
    const first = () => (joining.current.firstPad !== null ? { type: 'pad', index: joining.current.firstPad } : { type: 'keyboard' });
    const used = device => (joining.current.local ? joining.current.sessions.map(each => each.device) : [first()]).some(other => other?.type === device.type && other?.index === device.index);
    const join = (device) => { if (joining.current.canJoin && !used(device)) session.addCouchPlayer(device, first()); };
    const onKey = (event) => {
      if ((event.code !== 'Enter' && event.code !== 'NumpadEnter') || event.repeat || event.target?.matches?.('input, textarea')) return;
      if (joining.current.canJoin && !used({ type: 'keyboard' })) { event.preventDefault(); event.stopPropagation(); join({ type: 'keyboard' }); }
    };
    window.addEventListener('keydown', onKey, true);
    const held = new Set();
    let frame = 0, started = false;
    const poll = () => {
      frame = requestAnimationFrame(poll);
      for (const pad of navigator.getGamepads ? navigator.getGamepads() : []) {
        if (!pad?.connected) continue;
        const down = Boolean(pad.buttons[0]?.pressed);
        if (down && !held.has(pad.index) && started) join({ type: 'pad', index: pad.index });
        if (down) held.add(pad.index); else held.delete(pad.index);
      }
      started = true;                       // (a button held as the screen opens is not a press)
    };
    poll();
    return () => { window.removeEventListener('keydown', onKey, true); cancelAnimationFrame(frame); };
  }, [online, session]);

  // A local split-screen game: everyone has a dog, so on to the map
  const allPicked = Boolean(room?.local) && sessions.every((each, index) => dogOf(index));
  useEffect(() => {
    if (!allPicked) return undefined;
    const timer = setTimeout(() => session.set({ screen: 'mapSelect', hoveredDog: null }), 700);
    return () => clearTimeout(timer);
  }, [allPicked, session]);
  const show = (id) => { setPointedAt(id); session.hoverDog(id); };
  const dog = DOGS[shown], taken = takenBy(shown);
  const free = DOG_IDS.filter(id => !takenBy(id) && id !== myDog && !locked(id));

  return (
    <main className="zr-screen" data-pad-off={local ? '' : undefined}>
      <header className="zr-screen__head">
        <Paw /><h1 className="zr-title">{local ? 'Choose Your Dogs' : 'Choose Your Dog'}</h1><Paw />
      </header>
      <p className="zr-screen__sub">
        {local ? `Everyone picks at once · ${sessions.map((each, index) => `P${index + 1} ${describe(each.device)}`).join(' · ')} · Enter or A picks, Backspace or B changes`
          : !room || room.players.length < 2
            ? 'Pick your partner. Own the track.'
            : raceOn ? 'A race is on · the next one starts from here when it is over'
            : `One of each dog per race · ${room.players.filter(player => player.dog).length} of ${room.players.length} players have picked`}
      </p>

      {multiplayer && !local && room && <LobbyPlayers session={session} room={room} socketId={socketId} password={state.roomPassword} />}

      <section className="zr-board zr-board--dogs">
        <aside className="zr-detail" aria-live="polite">
          <div className="zr-detail__art"><img src={portrait(dog)} alt="" draggable="false" /></div>
          <h2>{dog.displayName}</h2>
          <p className="zr-detail__sub">{dog.breed}</p>
          <div className="zr-stats">
            {STAT_LABELS.map(([key, label]) => (
              <div key={key} className="zr-stat">
                <span>{label}</span>
                <span className="zr-stat__bar"><span style={{ width: `${shownStat(shown, key) * 10}%` }} /></span>
                <span className="zr-stat__value">{shownStat(shown, key)}</span>
              </div>
            ))}
          </div>
          {dog.perk && <p className="zr-special zr-special--perk"><strong>▼ Downhill</strong>{dog.perk}</p>}
          {SPECIALS[shown] && <p className="zr-special"><strong>★ {SPECIALS[shown].name}</strong>{SPECIAL_WORDS[shown]}</p>}
          {locked(shown) ? (
            <p className="zr-detail__locked"><b>In the Shop</b><Coins amount={SHOP_ITEM[LOCKED_DOGS[shown]].price} /></p>
          ) : (
            <button className="zr-btn zr-btn--yellow" disabled={!connected || raceOn || (local ? Boolean(dogOf(focus)) || Boolean(takenByAny(shown)) : Boolean(taken) || (multiplayer && myDog === shown))} onClick={() => (local ? act(focus, 'pick') : pick(shown))}>
              {local ? (dogOf(focus) ? `Player ${focus + 1}: picked ✓` : takenByAny(shown) ? 'Taken' : `Player ${focus + 1}: choose ${dog.displayName}`)
                : taken ? `Taken · ${taken.name}` : myDog === shown ? 'Your pick ✓' : raceOn ? 'Race in progress' : `Choose ${dog.displayName}`}
            </button>
          )}
        </aside>

        <div className="zr-gridwrap" style={{ '--cols': COLUMNS, '--rows': ROWS }}>
          <div className="zr-grid" style={{ '--cols': COLUMNS, '--rows': ROWS }} role="group" aria-label="Choose your racing dog"
            onKeyDown={local ? undefined : arrowKeys(COLUMNS)} onPointerLeave={() => { if (!local) session.hoverDog(null); }}>
            {DOG_IDS.map((id) => {
              const other = takenBy(id);
              // Everyone looking at this dog right now, this player first
              const here = local ? sessions.map((each, index) => index).filter(index => !dogOf(index) && cursorOf(index) === id) : [];
              const looking = (room?.players ?? []).filter(player =>
                local && localIds.includes(player.id) ? false : player.id === socketId ? hoveredDog === id : player.hover === id && !player.dog
              ).sort((a, b) => (b.id === socketId) - (a.id === socketId));
              return (
                <button
                  key={id}
                  className={`zr-tile${(local ? here.length > 0 : shown === id) ? ' zr-tile--shown' : ''}${myDog === id ? ' zr-tile--mine' : ''}${other ? ' zr-tile--taken' : ''}${locked(id) ? ' zr-tile--locked' : ''}`}
                  {...(local ? {
                    'data-tile': id, tabIndex: -1,
                    // (the mouse is the keyboard player's: pointing moves their highlight, a click picks)
                    onPointerEnter: (event) => { if (event.pointerType === 'mouse' && !dogOf(mouse)) { setFocus(mouse); setCursors(all => ({ ...all, [mouse]: id })); } },
                    onClick: (event) => { if (event.detail !== 0) { setCursors(all => ({ ...all, [mouse]: dogOf(mouse) ?? id })); setTimeout(() => acting.current(mouse, 'pick'), 0); } },
                  } : tileHandlers(id, shown, show, chosen => { if (!takenBy(chosen) && !locked(chosen) && !raceOn) pick(chosen); }))}
                  onBlur={() => { if (!local) session.hoverDog(null); }}
                  aria-label={`${DOGS[id].name}. ${locked(id) ? 'Locked: buy in the Shop. ' : ''}${other ? `Taken by ${other.name}. ` : ''}${STAT_LABELS.map(([key, label]) => `${label} ${shownStat(id, key)} out of 10`).join(', ')}`}
                  aria-disabled={Boolean(other)}
                  disabled={!connected}
                >
                  <img src={portrait(DOGS[id])} alt="" draggable="false" />
                  {locked(id) && <span className="zr-tile__lock" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M6 10V8a6 6 0 0112 0v2h1.500v11h-15V10zm3 0h6V8a3 3 0 00-6 0z" /></svg></span>}
                  {here.length > 0 && (
                    <span className="zr-tile__tags zr-tile__tags--here" aria-hidden="true">
                      {here.map(index => <span key={index} style={{ background: playerColor(room?.players.find(player => player.id === localIds[index])) }}>P{index + 1}</span>)}
                    </span>
                  )}
                  {multiplayer && looking.length > 0 && (
                    <span className="zr-tile__tags" aria-hidden="true">
                      {looking.map(player => <span key={player.id} style={{ background: playerColor(player) }}>{player.id === socketId ? 'You' : player.name}</span>)}
                    </span>
                  )}
                  <span className="zr-tile__name" aria-hidden="true">{DOGS[id].displayName}</span>
                  {other
                    ? <span className="zr-tile__flag" style={{ background: playerColor(other) }} aria-hidden="true">{other.name}</span>
                    : myDog === id && <span className="zr-tile__flag zr-tile__flag--mine" aria-hidden="true">Your pick ✓</span>}
                </button>
              );
            })}
            <button className="zr-tile zr-tile--wide" data-tile="random" tabIndex={local ? -1 : undefined} disabled={!connected || raceOn || free.length === 0 || (local && Boolean(dogOf(mouse)))}
              onClick={() => (local ? session.pickDogFor(mouse, free[Math.floor(Math.random() * free.length)]) : pick(free[Math.floor(Math.random() * free.length)]))} aria-label="Random: any dog that is free">
              <b aria-hidden="true">?</b>Random
            </button>
          </div>
        </div>
      </section>

      <footer className="zr-footer">
        <button className="zr-btn zr-btn--quiet zr-btn--small" data-pad-back="focus" onClick={session.leaveGame}>Leave Game</button>
        {/* (the Garage from here: Tom, 2026-11-27.  Back from it is this screen again) */}
        {!local && <button className="zr-btn zr-btn--small" onClick={() => session.openGarage(locked(shown) ? null : shown)}>Garage</button>}
        {!local && <label className="zr-toggle">
          <input type="checkbox" checked={accessibilityMode} onChange={(event) => session.setAccessibilityMode(event.target.checked)} />
          <span>Accessibility mode<small>Runs for you · ↑ jump · ↓ use item · hold ← → round a bend to drift</small></span>
        </label>}
        <BotSettings session={session} room={room} canChange={connected && room?.hostId === state.socketId} />
        <RaceOptions session={session} room={room} canChange={connected && room?.hostId === state.socketId} />
        {VOICE_CHAT && multiplayer && (
          <label className="zr-toggle">
            <input type="checkbox" checked={voiceEnabled} onChange={(event) => session.setVoiceEnabled(event.target.checked)} />
            <span>
              Voice chat
              <small>{voiceStatus.error ?? (voiceStatus.enabled ? 'Microphone on · stays on in the race · M mutes' : 'Microphone on to talk in the race')}</small>
            </span>
          </label>
        )}
        <p>
          {!connected ? 'Disconnected. Reconnecting to the server…'
            : raceOn ? 'Waiting for the race to finish'
            : !multiplayer || !myDog ? 'Choose a dog to continue'
              : room?.hostId === socketId
                ? `Press Next when everyone is in${waitingFor ? ` (${waitingFor} still picking: they will get a free dog)` : ''}`
                : 'Waiting for the host to start the map vote'}
        </p>
        {multiplayer && room?.hostId === socketId && (
          <button className="zr-btn zr-btn--yellow zr-btn--small" data-next="" onClick={session.skipToMapVote} disabled={!connected || raceOn}>Next: Map Vote →</button>
        )}
      </footer>
      {/* another player at this screen (a multiplayer room): how to join, and who has */}
      {online && !room?.local && (canJoin || local?.couch) && !raceOn && (
        <p className="zr-couch" role="status">
          {local?.couch && sessions.slice(1).map((each, index) => (
            <span key={index} className="zr-couch__who">P{index + 2} · {room?.players.find(player => player.id === each.socket?.id)?.name ?? 'joining…'} · {describe(each.device)}
              <button className="zr-link" onClick={() => session.removeCouchPlayer(index + 1)} aria-label={`Remove player ${index + 2}`}>✕</button></span>
          ))}
          {canJoin && <span className="zr-couch__join"><b>Player {sessions.length + 1}:</b> press {keyboardFree ? <><kbd>Enter</kbd> or </> : null}<kbd>A</kbd> on {padTaken ? 'another controller' : 'a controller'} to join on this screen</span>}
        </p>
      )}
      {error && <p className="zr-screen__error" role="alert">{error}</p>}
    </main>
  );
}
