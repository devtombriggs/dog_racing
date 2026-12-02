// Boost trails (Tom, 2026-12-02: "different skins for power ups"): what a dog's skid sparks, its burst and the trail of
// its drift boost look like, in place of the plain blue.  The skid still tells the same story (dust, then sparks when the
// boost is earned, then a trail while it lasts): only the colours and the shape of the sparks change.
//
//   TRAILS[id] = { colours: [hex, ...] (picked at random for each spark), shape (a key of SHAPES, or none for round
//                  sparks), size (how big against the usual), rise (they float up instead of falling), solid (drawn as
//                  paint, not light: for dark or exact colours) }

export const TRAILS = {
  trail_pink: { colours: [0xff4fa3, 0xff9ad1, 0xffffff] },
  trail_green: { colours: [0x6dff3a, 0x1fd65a, 0xd8ff8a] },
  trail_gold: { colours: [0xffd23f, 0xffb300, 0xfff3b0] },
  trail_rainbow: { colours: [0xff3d3d, 0xff9a1f, 0xffe14d, 0x3ddc5a, 0x2fb5ff, 0xb05cff] },
  trail_stars: { colours: [0xffe14d, 0xfff6c2, 0xffb300], shape: 'star', size: 2.0 },
  trail_hearts: { colours: [0xff3d6e, 0xff8fb0, 0xffffff], shape: 'heart', size: 2.0, rise: true },
  trail_paws: { colours: [0xffffff, 0xffe9c2, 0xcfe8ff], shape: 'paw', size: 2.1 },
  trail_bones: { colours: [0xffffff, 0xfff3d6], shape: 'bone', size: 2.3 },
  trail_bubbles: { colours: [0x8fe9ff, 0xc9f6ff, 0xffffff], shape: 'bubble', size: 2.1, rise: true },
  trail_fire: { colours: [0xff3b1f, 0xff8a1f, 0xffd23f], shape: 'flame', size: 2.1, rise: true },
  trail_snow: { colours: [0xffffff, 0xd6f0ff], shape: 'flake', size: 2.1 },
  trail_notes: { colours: [0xff4fa3, 0x2fb5ff, 0xffe14d, 0x6dff3a], shape: 'note', size: 2.3, rise: true },
  trail_confetti: { colours: [0xff3d3d, 0xffe14d, 0x3ddc5a, 0x2fb5ff, 0xb05cff, 0xff8fd0], shape: 'square', size: 1.6 },
};

/** Draws one spark of each shape, white, on a square canvas of `s` pixels (the game tints it) */
export const SHAPES = {
  star(ctx, s) { ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, r = s * (i % 2 ? 0.2 : 0.46); ctx.lineTo(s / 2 + Math.cos(a) * r, s / 2 + Math.sin(a) * r); } ctx.closePath(); ctx.fill(); },
  heart(ctx, s) { ctx.beginPath(); ctx.moveTo(s * 0.5, s * 0.86); ctx.bezierCurveTo(s * 0.02, s * 0.5, s * 0.14, s * 0.1, s * 0.5, s * 0.32); ctx.bezierCurveTo(s * 0.86, s * 0.1, s * 0.98, s * 0.5, s * 0.5, s * 0.86); ctx.fill(); },
  paw(ctx, s) { ctx.beginPath(); ctx.ellipse(s * 0.5, s * 0.64, s * 0.24, s * 0.2, 0, 0, Math.PI * 2); ctx.fill(); for (const [x, y] of [[0.22, 0.42], [0.39, 0.24], [0.61, 0.24], [0.78, 0.42]]) { ctx.beginPath(); ctx.ellipse(s * x, s * y, s * 0.09, s * 0.11, 0, 0, Math.PI * 2); ctx.fill(); } },
  bone(ctx, s) { ctx.save(); ctx.translate(s / 2, s / 2); ctx.rotate(-0.6); ctx.fillRect(-s * 0.26, -s * 0.07, s * 0.52, s * 0.14); for (const x of [-0.28, 0.28]) for (const y of [-0.1, 0.1]) { ctx.beginPath(); ctx.arc(s * x, s * y, s * 0.11, 0, Math.PI * 2); ctx.fill(); } ctx.restore(); },
  bubble(ctx, s) { ctx.lineWidth = s * 0.07; ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.arc(s / 2, s / 2, s * 0.38, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 0.25; ctx.fill(); ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(s * 0.38, s * 0.36, s * 0.07, 0, Math.PI * 2); ctx.fill(); },
  flame(ctx, s) { ctx.beginPath(); ctx.moveTo(s * 0.5, s * 0.04); ctx.bezierCurveTo(s * 0.9, s * 0.42, s * 0.84, s * 0.94, s * 0.5, s * 0.94); ctx.bezierCurveTo(s * 0.16, s * 0.94, s * 0.1, s * 0.56, s * 0.34, s * 0.4); ctx.bezierCurveTo(s * 0.4, s * 0.54, s * 0.5, s * 0.4, s * 0.5, s * 0.04); ctx.fill(); },
  flake(ctx, s) { ctx.lineWidth = s * 0.07; ctx.lineCap = 'round'; ctx.strokeStyle = '#fff'; for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3; ctx.beginPath(); ctx.moveTo(s / 2 - Math.cos(a) * s * 0.42, s / 2 - Math.sin(a) * s * 0.42); ctx.lineTo(s / 2 + Math.cos(a) * s * 0.42, s / 2 + Math.sin(a) * s * 0.42); ctx.stroke(); } },
  note(ctx, s) { ctx.beginPath(); ctx.ellipse(s * 0.36, s * 0.74, s * 0.17, s * 0.13, -0.4, 0, Math.PI * 2); ctx.fill(); ctx.fillRect(s * 0.47, s * 0.14, s * 0.08, s * 0.6); ctx.beginPath(); ctx.moveTo(s * 0.47, s * 0.14); ctx.quadraticCurveTo(s * 0.8, s * 0.2, s * 0.8, s * 0.46); ctx.quadraticCurveTo(s * 0.7, s * 0.3, s * 0.55, s * 0.32); ctx.fill(); },
  square(ctx, s) { ctx.save(); ctx.translate(s / 2, s / 2); ctx.rotate(0.5); ctx.fillRect(-s * 0.26, -s * 0.18, s * 0.52, s * 0.36); ctx.restore(); },
};
