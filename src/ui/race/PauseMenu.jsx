import { useEffect, useRef, useState } from 'react';
import { fullscreen } from '../../fullscreen.js';
import { gameAudio } from '../../audio/GameAudio.js';
import { useMuted } from '../useMuted.js';
import { VolumeSliders } from '../VolumeSliders.jsx';
import { GameSettings } from '../GameSettings.jsx';

// The menu over the race: Esc opens and closes it.  Resume, full screen on or off, sound on or off,
// back to the main menu.
// The race does not stop while it is open (the other dogs are still running).
//
// A browser may take Esc for itself to leave full screen without telling the game: so leaving full
// screen during a race, other than by this menu's own button, opens the menu too.
export function PauseMenu({ session }) {
  const [open, setOpen] = useState(false);
  const [full, setFull] = useState(fullscreen.isOn());
  const muted = useMuted();
  const ours = useRef(false);            // full screen is being changed by this menu's button

  useEffect(() => {
    const onKey = (event) => {
      if (event.code !== 'Escape' || event.repeat) return;
      event.preventDefault();
      setOpen(was => !was);
    };
    window.addEventListener('keydown', onKey);
    const onPad = () => setOpen(was => !was);            // Start on a controller (ui/menuPad.js)
    window.addEventListener('zr-menu', onPad);
    const stop = fullscreen.onChange((on) => {
      setFull(on);
      if (!on && !ours.current) setOpen(true);
      ours.current = false;
    });
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('zr-menu', onPad); stop(); };
  }, []);

  if (!open) return null;
  return (
    <div className="pause-menu" role="dialog" aria-modal="true" aria-label="Game menu">
      <div className="zr-card pause-menu__panel">
        <h2>Menu</h2>
        <p>The race carries on while this is open</p>
        <button className="zr-btn zr-btn--yellow" autoFocus data-pad-first="" data-pad-back="" onClick={() => setOpen(false)}>Resume</button>
        {fullscreen.available && (
          <button className="zr-btn" onClick={() => { ours.current = true; fullscreen.toggle(); }}>
            Full screen: {full ? 'on' : 'off'}
          </button>
        )}
        <button className="zr-btn" aria-pressed={muted} onClick={() => gameAudio.toggleMuted()}>Sound: {muted ? 'off' : 'on'}</button>
        <VolumeSliders />
        <details className="zr-settings__more"><summary>Picture and camera</summary><GameSettings inRace /></details>
        {session.canRaceAgain && <button className="zr-btn" onClick={() => { setOpen(false); session.raceAgain(); }}>Restart Race</button>}
        {/* (back to the lobby at any time: Tom, 2026-11-27.  With other players the race carries on and the dog runs itself) */}
        <button className="zr-btn" onClick={() => { setOpen(false); session.backToLobby(); }}>{session.singlePlayer ? 'Back to Dog Select' : 'Back to Lobby'}</button>
        <button className="zr-btn zr-btn--quiet" onClick={session.leaveGame}>Quit to Main Menu</button>
        <small>Esc or Start closes this menu</small>
      </div>
    </div>
  );
}
