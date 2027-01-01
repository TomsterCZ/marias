// Manga-style impact for Flek, Re, Tutti and Boty: flash, focus lines, a jagged burst and a slammed word.
(() => {
  // Burst, inner burst, lettering — one set per level, each louder than the last.
  const LOOKS = [
    ['#ffd21f', '#fff6b0', '#e3241b'],
    ['#ff7a18', '#ffe27a', '#1538a8'],
    ['#e8206a', '#ffd0e4', '#ffe21f'],
    ['#5a1fc4', '#35d6ff', '#ffffff']
  ];
  const TIME = 1100;

  // A fixed scatter, so the jagged edges boil in steps instead of flickering freely.
  const noise = (i, seed) => {
    const v = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453;
    return v - Math.floor(v);
  };

  function star(g, spikes, outer, inner, seed) {
    g.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const a = (i / (spikes * 2)) * Math.PI * 2;
      const r = i % 2 ? inner * (.9 + noise(i, seed) * .2) : outer * (.8 + noise(i, seed) * .45);
      g.lineTo(Math.cos(a) * r * 1.3, Math.sin(a) * r * .85);
    }
    g.closePath();
  }

  // How far the table jolts just after the hit.
  function shake(t) {
    if (t > 260) return [0, 0];
    const power = 7 * (1 - t / 260);
    return [Math.sin(t * .11) * power, Math.cos(t * .17) * power];
  }

  // fx = { x, y, level, word, sub }; t = milliseconds since the hit.
  function draw(g, fx, t, width, height, font) {
    const [burst, core, ink] = LOOKS[fx.level];
    const fade = Math.max(0, Math.min(1, (TIME - t) / 180));
    const step = Math.floor(t / 90);
    // Lands too big, overshoots small, settles.
    const zoom = t < 110 ? 2.2 - 1.35 * (t / 110) : t < 200 ? .85 + .15 * ((t - 110) / 90) : 1 + (t - 200) * .00004;

    g.save();
    g.globalAlpha = fade;
    g.fillStyle = 'rgba(12,8,20,.34)'; g.fillRect(-10, -10, width + 20, height + 20);

    // Focus lines rushing in from the edges.
    g.save(); g.translate(fx.x, fx.y);
    const far = Math.hypot(width, height);
    for (let i = 0; i < 70; i++) {
      const a = (i + noise(i, step)) / 70 * Math.PI * 2;
      const half = .004 + noise(i, step + 7) * .014;
      const near = 150 + noise(i, step + 3) * 120;
      g.fillStyle = i % 3 ? 'rgba(255,255,255,.75)' : 'rgba(10,6,14,.8)';
      g.beginPath();
      g.moveTo(Math.cos(a) * near, Math.sin(a) * near);
      g.lineTo(Math.cos(a - half) * far, Math.sin(a - half) * far);
      g.lineTo(Math.cos(a + half) * far, Math.sin(a + half) * far);
      g.fill();
    }

    g.scale(zoom, zoom);
    g.lineJoin = 'miter';
    star(g, 16, 128, 82, step);
    g.fillStyle = burst; g.fill(); g.lineWidth = 6; g.strokeStyle = '#120b16'; g.stroke();
    star(g, 13, 88, 58, step + 11);
    g.fillStyle = core; g.fill();

    g.rotate(-.13);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.font = `italic 900 74px ${font}`;
    const fit = Math.min(1, 250 / g.measureText(fx.word).width);
    g.scale(fit, fit);
    g.fillStyle = '#120b16'; g.fillText(fx.word, 7, 1);          // drop shadow
    g.strokeStyle = '#120b16'; g.lineWidth = 16; g.strokeText(fx.word, 0, -6);
    g.strokeStyle = '#ffffff'; g.lineWidth = 7; g.strokeText(fx.word, 0, -6);
    g.fillStyle = ink; g.fillText(fx.word, 0, -6);

    g.font = `italic 900 22px ${font}`;
    g.strokeStyle = '#120b16'; g.lineWidth = 7; g.strokeText(fx.sub, 0, 48);
    g.fillStyle = '#ffffff'; g.fillText(fx.sub, 0, 48);
    g.restore();

    // White flash on impact.
    if (t < 90) {
      g.globalAlpha = .8 * (1 - t / 90);
      g.fillStyle = '#ffffff'; g.fillRect(-10, -10, width + 20, height + 20);
    }
    g.restore();
  }

  window.FX = { TIME, draw, shake };
})();
