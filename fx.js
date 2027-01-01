// Gilt lettering and a braided leather whip on a lacquered plaque.
(() => {
  const TIME = 1060;
  const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  function shake(t) {
    const d = t - 110;
    if (reduced() || d < 0 || d > 150) return [0, 0];
    return [0, 2 * Math.cos(d * .10) * Math.exp(-d / 55)];
  }
  function draw(g, fx, t, width, height, font) {
    const still = reduced(), d = t - 110;
    g.save();
    g.globalAlpha = Math.min(1, Math.max(0, (TIME - t) / 170));
    g.fillStyle = 'rgba(5,18,14,.32)'; g.fillRect(-4, -4, width + 8, height + 8);
    g.translate(fx.x, fx.y);
    const k = still ? 1 : d < 0 ? .82 + t * .18 / 110 : 1 + .055 * Math.sin(d / 32) * Math.exp(-d / 90);
    g.scale(k, k);
    const lacquer = g.createLinearGradient(0,-68,0,68);
    lacquer.addColorStop(0, ['#a33325','#255854','#844123','#56364c'][fx.level]);
    lacquer.addColorStop(1,'#231614');
    g.shadowColor = '#100a06aa'; g.shadowBlur = 14; g.shadowOffsetY = 6;
    g.fillStyle = lacquer; g.beginPath(); g.roundRect(-148,-66,296,132,16); g.fill();
    g.shadowColor = 'transparent'; g.strokeStyle = '#e0b56c'; g.lineWidth = 2; g.stroke();
    g.beginPath(); g.roundRect(-143,-61,286,122,12); g.lineWidth = .55; g.stroke();
    g.fillStyle = '#fff2ca'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = 'italic 900 46px ' + font; g.fillText(fx.word,0,1,242);
    g.font = '600 16px ' + font; g.fillText(fx.sub,0,39,256);

    g.translate(0,-44);
    const reach = still ? 1 : Math.min(1, t / 110);
    g.lineCap = 'round';
    g.beginPath(); g.moveTo(-62,1);
    g.bezierCurveTo(-15,-10, 4,-6, -8,3);
    g.bezierCurveTo(-26,17,-44,-10,1,-7);
    g.quadraticCurveTo(37,-6, 12 + 65 * reach, 4 - 40 * (1 - reach));
    for (const [color,w] of [['#230f09',5],['#bd7741',3],['#ffe09a',.9]]) {
      g.strokeStyle = color; g.lineWidth = w; g.stroke();
    }
    g.beginPath(); g.moveTo(-92,8); g.lineTo(-60,1);
    g.strokeStyle = '#280f09'; g.lineWidth = 10; g.stroke();
    g.strokeStyle = '#e6b360'; g.setLineDash([2,4]); g.lineWidth = 8; g.stroke(); g.setLineDash([]);
    g.translate(78,4);
    if (!still && d >= 0) g.rotate(.25 * Math.exp(-d/100));
    const r = !still && d >= 0 ? 8 + 12 * Math.exp(-d / 85) : 8;
    g.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = i * Math.PI / 8, size = i % 2 ? 2 : r;
      g.lineTo(Math.cos(a) * size, Math.sin(a) * size);
    }
    g.fillStyle = '#ffdf86'; g.fill(); g.restore();
  }
  window.FX = { TIME, draw, shake };
})();
