// Card faces are pictures in cards/ (see cards/CREDITS.txt). The back is drawn here.
(function () {
  const W = 76, H = 121;          // card size in table units
  const PIXELS = 6;               // the back is drawn this much finer

  function make(w, h) {
    const c = document.createElement('canvas');
    c.width = w * PIXELS; c.height = h * PIXELS;
    const g = c.getContext('2d');
    g.scale(PIXELS, PIXELS);
    return [c, g];
  }

  function rounded(g, x, y, w, h, r) {
    g.beginPath(); g.roundRect(x, y, w, h, r);
  }

  const faces = {};
  for (const suit of ['hearts', 'bells', 'leaves', 'acorns']) {
    for (const rank of ['7', '8', '9', '10', 'J', 'Q', 'K', 'A']) {
      const img = new Image();
      img.onload = () => window.redraw && window.redraw();
      img.src = `cards/${suit}-${rank}.png?v=7`;
      faces[suit + rank] = img;
    }
  }
  const card = c => faces[c.s + c.r];

  // A traditional black and white back: a small engraved pattern repeated inside a double frame.
  let backCanvas = null;
  function back() {
    if (backCanvas) return backCanvas;
    const [c, g] = make(W, H);
    const ink = '#1c1a17', paper = '#fbf9f3';
    g.fillStyle = paper; rounded(g, 0, 0, W, H, 4.5); g.fill();
    g.strokeStyle = '#8a867c'; g.lineWidth = .5; rounded(g, .25, .25, W - .5, H - .5, 4.5); g.stroke();
    g.strokeStyle = ink; g.lineWidth = 1.1; rounded(g, 4, 4, W - 8, H - 8, 2.5); g.stroke();
    g.lineWidth = .4; rounded(g, 5.8, 5.8, W - 11.6, H - 11.6, 1.5); g.stroke();

    const left = 7, top = 7, width = W - 14, height = H - 14;
    const step = width / 7, rows = Math.round(height / step), tall = height / rows;
    g.save(); g.beginPath(); g.rect(left, top, width, height); g.clip();
    // Diagonal trellis.
    g.strokeStyle = ink; g.lineWidth = .45;
    for (let i = -rows; i <= 7 + rows; i++) {
      const x = left + i * step;
      g.beginPath();
      g.moveTo(x, top); g.lineTo(x + step * rows, top + tall * rows);
      g.moveTo(x, top); g.lineTo(x - step * rows, top + tall * rows);
      g.stroke();
    }
    // A four-petal flower at every crossing, a dot in every gap.
    for (let row = 0; row <= rows; row++) {
      for (let col = 0; col <= 7; col++) {
        const x = left + col * step, y = top + row * tall;
        if ((row + col) % 2 === 0) {
          g.fillStyle = paper; g.beginPath(); g.arc(x, y, step * .46, 0, 7); g.fill();
          g.fillStyle = ink;
          for (let k = 0; k < 4; k++) {
            g.beginPath();
            g.ellipse(x + Math.cos(k * Math.PI / 2) * step * .24, y + Math.sin(k * Math.PI / 2) * step * .24,
              step * .23, step * .11, k * Math.PI / 2, 0, 7);
            g.fill();
          }
          g.fillStyle = paper; g.beginPath(); g.arc(x, y, step * .09, 0, 7); g.fill();
        } else {
          g.fillStyle = ink; g.beginPath(); g.arc(x, y, step * .09, 0, 7); g.fill();
        }
      }
    }
    g.restore();
    g.strokeStyle = ink; g.lineWidth = .7; g.strokeRect(left, top, width, height);
    return (backCanvas = c);
  }

  // Suit symbols cut from the sevens of the same deck.
  const icons = {};
  for (const suit of ['hearts', 'bells', 'leaves', 'acorns']) {
    const img = new Image();
    img.onload = () => window.redraw && window.redraw();
    img.src = `cards/suit-${suit}.png?v=7`;
    icons[suit] = img;
  }
  const icon = suit => icons[suit];

  window.Art = { W, H, card, back, icon };
})();
