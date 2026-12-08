import { useEffect, useState } from 'react';
import { DEFAULT_MAP, lapsFor } from '../../../shared/maps.js';
import { KNOCKOUT } from '../../../shared/raceRules.js';

// Last Dog Standing: how long until the dog in last place is out, how many are left, and a warning if it is this one
function Knockout({ knockout, standings, socketId }) {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => { const timer = setInterval(() => setNow(performance.now()), 200); return () => clearInterval(timer); }, []);
  const left = Math.max(0, knockout.at - now), running = standings.filter(entry => !entry.finished);
  const last = running.length > 1 && running.at(-1)?.playerId === socketId, soon = left <= KNOCKOUT.warnMs;
  return (
    <div className={`race-knockout${last ? ' race-knockout--danger' : ''}${soon ? ' race-knockout--soon' : ''}`} role="status">
      <b>{last ? '⚠ YOU ARE LAST' : 'LAST DOG STANDING'}</b>
      <span>Next out in <strong>{Math.ceil(left / 1000)}</strong> s · {knockout.left} left</span>
    </div>
  );
}

// Bone Hunt: the time left and this dog's bones
function BoneHunt({ hunt, standings, socketId }) {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => { const timer = setInterval(() => setNow(performance.now()), 250); return () => clearInterval(timer); }, []);
  const left = Math.max(0, Math.ceil((hunt.endsAt - now) / 1000)), mine = standings.find(entry => entry.playerId === socketId);
  return (
    <div className={`race-knockout${left <= 10 ? ' race-knockout--danger race-knockout--soon' : ''}`} role="status">
      <b>BONE HUNT</b>
      <span><strong>{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</strong> left · 🦴 <strong>{mine?.bones ?? 0}</strong></span>
    </div>
  );
}

// Dogfight: the time left and this dog's lives
function Dogfight({ fight, standings, socketId }) {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => { const timer = setInterval(() => setNow(performance.now()), 250); return () => clearInterval(timer); }, []);
  const left = Math.max(0, Math.ceil((fight.endsAt - now) / 1000)), mine = standings.find(entry => entry.playerId === socketId), lives = mine?.lives ?? 0;
  return (
    <div className={`race-knockout${lives === 1 ? ' race-knockout--danger' : ''}${left <= 10 ? ' race-knockout--soon' : ''}`} role="status">
      <b>DOGFIGHT</b>
      <span><strong>{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</strong> left · <span aria-label={`${lives} lives`}>{'❤'.repeat(lives) || 'OUT'}</span></span>
    </div>
  );
}

// What is on the screen during the race, kept small (Tom, 2026-11-19: "takes up too much screen on tablet"):
//   top right     the lap (and which race of a Grand Prix).  Not the item: it is above your dog's head (and on a
//                 phone on the Item button): Tom, 2026-11-24
//   bottom right  the speed (not on a phone)
// No running commentary (drifting, boosts, off track...): Tom, 2026-11-24, "no need to babysit people".
// The speed is written straight to the page by the race, every frame, through the ref.
export function HudPanel({ state, speedRef }) {
  const { room, lap } = state, knockout = Boolean(room?.rules?.knockout) || Boolean(room?.rules?.boneHunt) || Boolean(room?.rules?.dogfight);

  return (
    <>
      <div className="race-hud">
        <div className="race-hud__lap">
          LAP <strong>{knockout ? lap : `${lap}/${lapsFor(room?.mapId ?? DEFAULT_MAP)}`}</strong>
          {room?.grandPrix && <span>🏆 {room.grandPrix.round}/{room.grandPrix.of}</span>}
          {state.raceCoins > 0 && <span className="race-hud__coins"><img src="/ui/coin.webp" alt="Coins" draggable="false" />{state.raceCoins}</span>}
        </div>
      </div>
      {state.dogfight && <Dogfight fight={state.dogfight} standings={state.standings ?? []} socketId={state.socketId} />}
      {state.boneHunt && <BoneHunt hunt={state.boneHunt} standings={state.standings ?? []} socketId={state.socketId} />}
      {state.knockout && <Knockout knockout={state.knockout} standings={state.standings ?? []} socketId={state.socketId} />}
      <div className="race-speed" aria-label="Speed">
        <strong ref={speedRef}>0.0</strong><span>km/h</span>
      </div>
    </>
  );
}
