import { BOT_LEVELS, BOT_LEVEL_IDS, MAX_BOTS } from '../../shared/botLevels.js';

// Computer-controlled dogs: how many fill the empty places on the grid, and how good they are.
// The host chooses; everyone else in the room sees what was chosen.
export function BotSettings({ session, room, canChange }) {
  // In a room of players the grid is always filled: only how good the computer dogs are is a choice.
  // Alone, the player can also have fewer of them, or none.
  const chooseCount = room?.singlePlayer === true;
  const bots = room?.bots ?? { count: 0, level: 'medium' };
  const places = Math.max(0, MAX_BOTS + 1 - (room?.players.length ?? 1));     // empty places on the grid
  const racing = Math.min(bots.count, places);

  if (!canChange) {
    return (
      <p className="bot-settings bot-settings--fixed">
        Computer dogs: <strong>{racing === 0 ? 'none' : `${racing} · ${BOT_LEVELS[bots.level].name}`}</strong>
      </p>
    );
  }
  return (
    <div className="bot-settings" role="group" aria-label="Computer-controlled dogs">
      <span className="bot-settings__label">
        Computer dogs
        <small>{chooseCount && bots.count === 0 ? 'None: a time trial, against the ghost of your best run' : !chooseCount ? `${racing} will race: they fill the empty places on the grid`
          : bots.count > places ? `${racing} will race: the room has ${places} empty ${places === 1 ? 'place' : 'places'}` : 'Fill the empty places on the grid'}</small>
      </span>
      {chooseCount && <span className="bot-settings__count">
        <button onClick={() => session.setBots({ count: bots.count - 1 })} disabled={bots.count <= 0} aria-label="One fewer computer dog">−</button>
        <output aria-live="polite">{bots.count}</output>
        <button onClick={() => session.setBots({ count: bots.count + 1 })} disabled={bots.count >= MAX_BOTS} aria-label="One more computer dog">+</button>
      </span>}
      <span className="bot-settings__levels" role="radiogroup" aria-label="How good the computer dogs are">
        {BOT_LEVEL_IDS.map(id => (
          <button
            key={id}
            role="radio"
            aria-checked={bots.level === id}
            className={bots.level === id ? 'bot-settings__level--on' : ''}
            disabled={bots.count === 0}
            onClick={() => session.setBots({ level: id })}
          >
            {BOT_LEVELS[id].name}
          </button>
        ))}
      </span>
    </div>
  );
}

// The race's options (shared/raceRules.js): the map mirrored.  The host chooses, as with the computer dogs.
export function RaceOptions({ session, room, canChange }) {
  const mirror = Boolean(room?.rules?.mirror), knockout = Boolean(room?.rules?.knockout), boneHunt = Boolean(room?.rules?.boneHunt), dogfight = Boolean(room?.rules?.dogfight);
  if (!canChange) return mirror || knockout || boneHunt || dogfight ? <p className="bot-settings bot-settings--fixed">Race: <strong>{[knockout && 'Last Dog Standing', boneHunt && 'Bone Hunt', dogfight && 'Dogfight', mirror && 'Mirror'].filter(Boolean).join(' · ')}</strong></p> : null;
  return (
    <>
    <div className="bot-settings" role="group" aria-label="Last Dog Standing">
      <span className="bot-settings__label">Last Dog Standing<small>No laps: every 20 seconds the dog in last place is out, until one is left</small></span>
      <span className="bot-settings__levels">
        <button role="switch" aria-checked={knockout} className={knockout ? 'bot-settings__level--on' : ''} onClick={() => session.setRules({ knockout: !knockout })}>{knockout ? 'On' : 'Off'}</button>
      </span>
    </div>
    <div className="bot-settings" role="group" aria-label="Bone Hunt">
      <span className="bot-settings__label">Bone Hunt<small>No laps: two and a half minutes to pick up the most Golden Bones. A knock makes a dog drop two</small></span>
      <span className="bot-settings__levels">
        <button role="switch" aria-checked={boneHunt} className={boneHunt ? 'bot-settings__level--on' : ''} onClick={() => session.setRules({ boneHunt: !boneHunt })}>{boneHunt ? 'On' : 'Off'}</button>
      </span>
    </div>
    <div className="bot-settings" role="group" aria-label="Dogfight">
      <span className="bot-settings__label">Dogfight<small>A battle: five lives each, a knock takes one. Last dog in wins, or the most lives after three minutes</small></span>
      <span className="bot-settings__levels">
        <button role="switch" aria-checked={dogfight} className={dogfight ? 'bot-settings__level--on' : ''} onClick={() => session.setRules({ dogfight: !dogfight })}>{dogfight ? 'On' : 'Off'}</button>
      </span>
    </div>
    <div className="bot-settings" role="group" aria-label="Race options">
      <span className="bot-settings__label">Mirror<small>The map as in a mirror: every bend goes the other way</small></span>
      <span className="bot-settings__levels">
        <button role="switch" aria-checked={mirror} className={mirror ? 'bot-settings__level--on' : ''} onClick={() => session.setRules({ mirror: !mirror })}>{mirror ? 'On' : 'Off'}</button>
      </span>
    </div>
    </>
  );
}
