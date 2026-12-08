// The developer's performance readout (Settings: "Performance readout", or ?perf=1): frames a second, the slowest frame of
// the last half second, what the renderer drew, and what it is holding.  Written twice a second; nothing is made or
// measured while it is off.
//
//   const perf = createPerfOverlay(renderer);   each frame: perf.frame(delta, on, extra?);   perf.dispose();
export function createPerfOverlay(renderer) {
  let box = null, frames = 0, time = 0, worst = 0;
  const hide = () => { if (box) { box.remove(); box = null; } };
  return {
    /** extra: () => [lines] more to show (the network's numbers) */
    frame(delta, on, extra = null) {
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
    dispose: hide,
  };
}
