import { useSyncExternalStore } from 'react';
import { settings, QUALITY, CAMERA_DISTANCE, CAMERA_HEIGHT, CAMERA_FOLLOW, HUD_SCALE } from '../settings.js';

// Picture, camera and motion settings (src/settings.js), in the home screen's Settings and the race menu.
// `inRace`: quality's anti-aliasing is decided when a race is built, so a change to it there takes effect next race.
export function GameSettings({ inRace = false }) {
  const s = useSyncExternalStore(settings.subscribe, settings.getState);
  const percent = n => `${Math.round(n * 100)}%`;
  return (
    <div className="zr-settings">
      <div className="zr-settings__row" role="radiogroup" aria-label="Picture quality">
        <span>Picture quality<small>Lower runs faster on a slow computer or phone. Low has no shadows; High and Ultra are sharper and can glow{inRace ? ' · smooth edges and shadows change next race' : ''}</small></span>
        <span className="zr-settings__choices">
          {Object.entries(QUALITY).map(([id, q]) => (
            <button key={id} role="radio" aria-checked={s.quality === id} className={`zr-btn zr-btn--small${s.quality === id ? ' zr-btn--yellow' : ' zr-btn--quiet'}`} onClick={() => settings.set({ quality: id })}>{q.name}</button>
          ))}
        </span>
      </div>
      <label className="zr-volume__row">
        <span>Camera distance</span>
        <input type="range" min={CAMERA_DISTANCE.min * 100} max={CAMERA_DISTANCE.max * 100} step={CAMERA_DISTANCE.step * 100} value={Math.round(s.cameraDistance * 100)} aria-label="Camera distance"
          onChange={event => settings.set({ cameraDistance: Number(event.target.value) / 100 })} />
        <b>{percent(s.cameraDistance)}</b>
      </label>
      <label className="zr-volume__row">
        <span>Camera height</span>
        <input type="range" min={CAMERA_HEIGHT.min * 100} max={CAMERA_HEIGHT.max * 100} step={CAMERA_HEIGHT.step * 100} value={Math.round(s.cameraHeight * 100)} aria-label="Camera height"
          onChange={event => settings.set({ cameraHeight: Number(event.target.value) / 100 })} />
        <b>{percent(s.cameraHeight)}</b>
      </label>
      <label className="zr-volume__row">
        <span>Camera follow<small>Lower swings round lazily, higher stays locked behind</small></span>
        <input type="range" min={CAMERA_FOLLOW.min * 100} max={CAMERA_FOLLOW.max * 100} step={CAMERA_FOLLOW.step * 100} value={Math.round(s.cameraFollow * 100)} aria-label="Camera follow"
          onChange={event => settings.set({ cameraFollow: Number(event.target.value) / 100 })} />
        <b>{percent(s.cameraFollow)}</b>
      </label>
      <label className="zr-volume__row">
        <span>Readout size<small>Lap, places, speed and the course map</small></span>
        <input type="range" min={HUD_SCALE.min * 100} max={HUD_SCALE.max * 100} step={HUD_SCALE.step * 100} value={Math.round(s.hudScale * 100)} aria-label="Readout size"
          onChange={event => settings.set({ hudScale: Number(event.target.value) / 100 })} />
        <b>{percent(s.hudScale)}</b>
      </label>
      <label className="zr-toggle">
        <input type="checkbox" checked={s.glow} disabled={!QUALITY[s.quality].glow} onChange={event => settings.set({ glow: event.target.checked })} />
        <span>Glow<small>Lamps, sparks and boosts shine into the picture round them. On High and Ultra picture quality only</small></span>
      </label>
      <label className="zr-toggle">
        <input type="checkbox" checked={s.cameraShake} onChange={event => settings.set({ cameraShake: event.target.checked })} />
        <span>Camera shake<small>The picture shakes when the dog is hit, and in an earthquake</small></span>
      </label>
      <label className="zr-toggle">
        <input type="checkbox" checked={s.reducedMotion} onChange={event => settings.set({ reducedMotion: event.target.checked })} />
        <span>Reduced motion<small>No camera shake, lean or dip, no widening of the view in a boost, calmer menus</small></span>
      </label>
      <label className="zr-toggle">
        <input type="checkbox" checked={s.showPerf} onChange={event => settings.set({ showPerf: event.target.checked })} />
        <span>Performance readout<small>Frames a second, draw calls and triangles, in a race</small></span>
      </label>
    </div>
  );
}
