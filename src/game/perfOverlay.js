// The developer's performance readout (Settings: "Performance readout", or ?perf=1): frames a second, the slowest frame of
// the last half second, what the renderer drew, and what it is holding.  Written twice a second; nothing is made or
// measured while it is off.
//
//   const perf = createPerfOverlay(renderer);   each frame: perf.frame(delta, on, extra?);   perf.dispose();
// What the scene is made of, heaviest first (from the console: __zrPerf.audit()).  Each line: triangles drawn (a herd's
// are its own times how many there are), how many things, how many draw calls, and the name of the thing or its material.
function audit(scene) {
  const byName = new Map();
  let calls = 0, triangles = 0, hidden = 0;
  scene.traverse((object) => {
    if (!(object.isMesh || object.isPoints || object.isLine)) return;
    let shown = true;
    for (let up = object; up; up = up.parent) if (!up.visible) { shown = false; break; }
    if (!shown) { hidden++; return; }
    const geometry = object.geometry, count = geometry.index ? geometry.index.count : geometry.getAttribute('position')?.count ?? 0;
    const each = object.isMesh ? count / 3 : 0, copies = object.isInstancedMesh ? object.count : 1;
    const materials = Array.isArray(object.material) ? object.material.length : 1;
    let named = null;
    for (let up = object.parent; up && !named; up = up.parent) if (up.name) named = up.name;
    let name = object.name || `${named ?? '?'} > ${(Array.isArray(object.material) ? object.material[0] : object.material)?.name || object.geometry.type}`;
    name = name.replace(/[._-]?\d+$/, '');
    const row = byName.get(name) ?? { name, triangles: 0, things: 0, calls: 0 };
    row.triangles += each * copies; row.things++; row.calls += materials;
    byName.set(name, row);
    calls += materials; triangles += each * copies;
  });
  const rows = [...byName.values()].sort((a, b) => b.triangles - a.triangles);
  return { calls, triangles: Math.round(triangles), hidden, things: rows.reduce((n, row) => n + row.things, 0), top: rows.slice(0, 25).map(row => `${Math.round(row.triangles)} tris  ${row.things} things  ${row.calls} calls  ${row.name}`), mostCalls: [...rows].sort((a, b) => b.calls - a.calls).slice(0, 15).map(row => `${row.calls} calls  ${Math.round(row.triangles)} tris  ${row.name}`) };
}

export function createPerfOverlay(renderer, scene = null) {
  let box = null, frames = 0, time = 0, worst = 0, last = 0;
  const laps = [];        // where this frame's time went: [name, when]
  const noted = { what: '', at: -1e9 };       // the last thing the server said (a frame that sticks is put down to it)
  // every frame of the race, on or off (cheap): how many there were, and the ones that stuck (longer than 50 ms, and than 100)
  const whole = { frames: 0, seconds: 0, over50: 0, over100: 0, worst: 0, calls: 0, triangles: 0, long: [] };
  if (typeof window !== 'undefined') window.__zrPerf = whole;
  if (scene) whole.audit = () => audit(scene);
  const hide = () => { if (box) { box.remove(); box = null; } };
  return {
    /** extra: () => [lines] more to show (the network's numbers) */
    frame(delta, on, extra = null) {
      // (by the clock, not the race's own step, which is never more than a twentieth of a second)
      const clock = performance.now(); delta = last ? (clock - last) / 1000 : delta; last = clock;
      whole.frames++; whole.seconds += delta; whole.worst = Math.max(whole.worst, delta);
      whole.calls = renderer.info.render.calls; whole.triangles = renderer.info.render.triangles;
      if (delta > 0.05) { whole.over50++; if (delta > 0.1) whole.over100++; if (whole.long.length < 200) whole.long.push([Number(whole.seconds.toFixed(2)), Math.round(delta * 1000), clock - noted.at < delta * 1000 + 60 ? noted.what : '', laps.map(([name, at], i) => `${name} ${Math.round(at - (i ? laps[i - 1][1] : laps[0][1]))}`).slice(1).join(' ')]); }
      laps.length = 0;
      if (!on) { hide(); frames = time = worst = 0; return; }
      frames++; time += delta; worst = Math.max(worst, delta);
      if (time < 0.5) return;
      if (!box) {
        box = document.createElement('pre');
        box.className = 'race-perf';
        box.style.cssText = 'position:fixed;right:8px;top:50%;transform:translateY(-50%);z-index:50;margin:0;padding:6px 8px;background:rgba(0,0,0,.62);color:#9fe49b;font:12px/1.35 monospace;pointer-events:none;border-radius:6px';
        document.body.appendChild(box);
      }
      const info = renderer.info, memory = performance.memory;
      box.textContent = [
        `fps        ${(frames / time).toFixed(0)}`,
        `frame      ${(1000 * time / frames).toFixed(1)} ms   worst ${(1000 * worst).toFixed(1)} ms`,
        `stuck      ${whole.over50} frames over 50 ms, ${whole.over100} over 100 (this race)`,
        `draw calls ${info.render.calls}`,
        `triangles  ${info.render.triangles.toLocaleString('en-GB')}`,
        `geometries ${info.memory.geometries}   textures ${info.memory.textures}`,
        `programs   ${info.programs?.length ?? '-'}`,
        `pixels     ${renderer.domElement.width} x ${renderer.domElement.height}  (x${renderer.getPixelRatio().toFixed(2)})`,
        ...(memory ? [`js heap    ${(memory.usedJSHeapSize / 1048576).toFixed(0)} MB`] : []),
        ...(extra?.() ?? []),
      ].join('\n');
      frames = time = worst = 0;
    },
    /** something has just happened (a message from the server): a frame that sticks now is put down to it */
    note(what) { const now = performance.now(); noted.what = now - noted.at < 30 ? `${noted.what}+${what}` : what; noted.at = now; },
    /** a part of the frame has just ended (the time since the last lap is put down to it, if the frame sticks) */
    lap(name) { laps.push([name, performance.now()]); },
    dispose: hide,
  };
}
