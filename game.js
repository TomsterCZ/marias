(function () {
  const R = Rules, A = Art;
  const cv = document.getElementById('table');
  const g = cv.getContext('2d');
  // The table is 480 units high and as wide as the window allows, from 4:3 to 2:1.
  let WIDE = 640, CX = 320, SCALE = 3, felt = null;
  function fit() {
    const vw = window.innerWidth || 640, vh = window.innerHeight || 480;
    const k = Math.min(vw / 640, vh / 480);
    WIDE = Math.min(960, vw / k); CX = WIDE / 2;
    SCALE = Math.min(4, k * (window.devicePixelRatio || 1));
    cv.width = Math.round(WIDE * SCALE); cv.height = Math.round(480 * SCALE);
    if (cv.style) { cv.style.width = `${WIDE * k}px`; cv.style.height = `${480 * k}px`; }
    felt = null;
  }
  fit();

  const NAMES = ['Vy', 'pan Glaubitz', 'pan Jelínek'];
  // Money is kept in haléře. The plain game is played for twenty.
  const TO = ['', 'panu Glaubitzovi', 'panu Jelínkovi'];
  const OF = ['', 'pana Glaubitze', 'pana Jelínka'];
  const VOC = ['', 'pane Glaubitzi', 'pane Jelínku'];
  const UNIT = 20;
  const money = h => (h / 100).toFixed(2).replace('.', ',');
  const signed = h => `${h > 0 ? '+' : h < 0 ? '−' : ''}${money(Math.abs(h))}`;
  const cardCount = n => `${n} ${n === 1 ? 'karta' : n >= 2 && n <= 4 ? 'karty' : 'karet'}`;
  const SUIT_NAMES = { hearts: 'Červené', bells: 'Kule', leaves: 'Zelené', acorns: 'Žaludy' };
  const L = R.LADDER;
  let S, hits = [], purse = [10000, 10000, 10000], round = 0, pack = null;
  // Keyboard cursor: which row (buttons or cards) and which item in it.
  const kb = { on: false, row: 'cards', card: 0, button: 0 };
  const pause = document.getElementById('pause');
  // A pending timer belongs to its deal. Never resume an abandoned deal
  // after the player returns to the title screen or starts a new session.
  function duringDeal(promise) {
    const owner = S;
    return new Promise(resolve => {
      const advance = () => {
        if (S !== owner) return;
        if (pause.open) pause.addEventListener('close', advance, { once: true });
        else resolve();
      };
      promise.then(advance);
    });
  }
  const wait = ms => duringDeal(new Promise(r => setTimeout(r, ms)));
  function openMenu() {
    if (S.phase !== 'welcome' && !pause.open) pause.showModal();
  }
  function reset(restart) {
    pause.close();
    if (frame) cancelAnimationFrame(frame);
    frame = 0; lift.clear(); mouse = hover = pack = null;
    Object.assign(kb, { on: false, row: 'cards', card: 0, button: 0 });
    round = 0; purse = [10000, 10000, 10000];
    if (restart) return deal();
    S = { phase: 'welcome', choices: [{ label: 'Rozdat karty', action: deal }] };
    render();
  }
  document.getElementById('resume').onclick = () => pause.close();
  document.getElementById('restart').onclick = () => reset(true);
  document.getElementById('exit').onclick = () => reset(false);

  const order = c => R.SUITS.indexOf(c.s) * 10 + R.strength(c, S && plain());
  const plain = () => S.contract === 'betl' || S.contract === 'durch';
  const trumpInPlay = () => (plain() ? null : S.trump);
  const hasSeven = () => S.contract === 'sedma' || S.contract === 'stosedm';
  const two = () => S.contract === 'dve' || S.contract === 'dvesto';
  const hasHundred = () => ['stovka', 'stosedm', 'dvesto'].includes(S.contract);
  const DOUBLES = ['Flek', 'Re', 'Tutti', 'Boty'];
  // One of the original game's wordings for a situation.
  const phrase = key => PHRASES[key][Math.floor(Math.random() * PHRASES[key].length)];
  const COLOUR = { hearts: 'červená', bells: 'kulová', leaves: 'zelená', acorns: 'žaludská' };
  const PUSH = { hearts: 'červené', bells: 'kule', leaves: 'zelené', acorns: 'žaludy' };
  const title = () => L[S.level].name;
  const cap = t => t.replace(/^./, c => c.toUpperCase());
  const sort = h => h.sort((a, b) => order(a) - order(b));
  const remove = (h, c) => h.splice(h.indexOf(c), 1);

  const FONT = 'Charter, "Source Serif Pro", "PT Serif", Cambria, Georgia, serif';
  let mouse = null;
  // How far each card in the hand is raised; it glides towards its target height.
  const lift = new Map();
  let hover = null, frame = 0;

  const inside = (h, p) => {
    if (h.kind !== 'card') return p.x >= h.x && p.x < h.x + h.w && p.y >= h.y && p.y < h.y + h.h;
    const dx = p.x - h.cx, dy = p.y - h.cy, cos = Math.cos(h.tilt), sin = Math.sin(h.tilt);
    const across = dx * cos + dy * sin, down = dy * cos - dx * sin;
    return Math.abs(across) < h.w / 2 && down > -h.h / 2 && down < h.h / 2 + h.raised;
  };
  const cardAt = p => hits.filter(h => h.kind === 'card' && inside(h, p)).pop();

  const SLIDE = 200;
  // A card starts below its place and springs up into it.
  const pop = c => { lift.set(c, { now: -60, target: 0 }); animate(); };

  function animate() {
    if (frame || typeof requestAnimationFrame !== 'function') return;
    let last = performance.now();
    const step = now => {
      const ease = 1 - Math.exp(-(now - last) / 45); // about a fifth of a second to settle
      last = now;
      let moving = false;
      for (const [c, l] of lift) {
        const gap = l.target - l.now;
        l.now = Math.abs(gap) < 0.2 ? l.target : l.now + gap * ease;
        if (l.now !== l.target) moving = true;
      }
      if (S && S.trick.some(t => Date.now() - t.at < SLIDE + 40)) moving = true;
      frame = moving ? requestAnimationFrame(step) : 0;
      render();
    };
    frame = requestAnimationFrame(step);
  }

  function panel(x, y, w, h, fill = 'rgba(252,249,240,.96)', edge = 'rgba(0,0,0,.12)') {
    g.save();
    g.shadowColor = 'rgba(0,0,0,.32)'; g.shadowBlur = 8 * SCALE; g.shadowOffsetY = 3 * SCALE;
    g.fillStyle = fill; g.beginPath(); g.roundRect(x, y, w, h, 9); g.fill();
    g.restore();
    g.strokeStyle = edge; g.lineWidth = 1; g.beginPath(); g.roundRect(x, y, w, h, 9); g.stroke();
  }
  function text(t, x, y, size = 14, color = '#24261f', weight = 600) {
    g.fillStyle = color; g.font = `${weight} ${size}px ${FONT}`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(t, x, y);
  }
  function caption(t, x, y, size) {   // light lettering straight on the felt
    g.save(); g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 4 * SCALE;
    text(t, x, y, size, '#fbf6e6');
    g.restore();
  }
  function drawCard(c, x, y, dim, vivid) {
    g.save();
    if (vivid) g.filter = 'brightness(.98) contrast(1.05) saturate(1.1)';
    g.shadowColor = 'rgba(0,0,0,.38)'; g.shadowBlur = 7 * SCALE; g.shadowOffsetY = 3 * SCALE;
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(c ? A.card(c) : A.back(), x, y, A.W, A.H);
    g.restore();
    if (dim) { g.fillStyle = 'rgba(20,40,30,.38)'; g.beginPath(); g.roundRect(x, y, A.W, A.H, 4.5); g.fill(); }
  }
  const INK = '#3a2614', FADED = '#8a7152', RED = '#8e1f1a';

  // Aged paper with a double rule, used for every box that carries a choice.
  function parchment(x, y, w, h, lit) {
    g.save();
    g.shadowColor = 'rgba(0,0,0,.4)'; g.shadowBlur = 9 * SCALE; g.shadowOffsetY = 3 * SCALE;
    const paper = g.createLinearGradient(0, y, 0, y + h);
    paper.addColorStop(0, lit ? '#b8322a' : '#f6eed8'); paper.addColorStop(1, lit ? '#7d1915' : '#e4d3ae');
    g.fillStyle = paper; g.beginPath(); g.roundRect(x, y, w, h, 7); g.fill();
    g.restore();
    g.lineWidth = lit ? 2.2 : 1.2; g.strokeStyle = lit ? '#ffe3a1' : '#7b5a2e'; g.beginPath(); g.roundRect(x, y, w, h, 7); g.stroke();
    g.lineWidth = .5; g.strokeStyle = 'rgba(123,90,46,.6)'; g.beginPath(); g.roundRect(x + 2.5, y + 2.5, w - 5, h - 5, 5); g.stroke();
  }

  // One choice: a label, optionally with a suit symbol above it or a price at its right edge.
  function button(choice, x, y, w, h) {
    const over = mouse && mouse.x >= x && mouse.x < x + w && mouse.y >= y && mouse.y < y + h;
    // The keyboard's place is lit the same way as the one under the mouse.
    const at = kb.on && kb.row === 'buttons' && hits.filter(q => q.kind === 'button').length === Math.min(kb.button, S.choices.length - 1);
    const lit = over || at;
    parchment(x, y, w, h, lit);
    const colour = lit ? '#fff6dc' : choice.red ? RED : INK;
    if (choice.suit) {
      g.drawImage(A.icon(choice.suit), x + w / 2 - 21, y + 4, 42, 42);
      text(choice.label, x + w / 2, y + h - 11, 13, colour, 700);
    } else if (choice.cell) {
      // In the table the row and column name the game; the button only shows its price.
      text(money(choice.price * UNIT), x + w / 2, y + h / 2 + 1, 13, colour, 700);
    } else {
      g.font = `700 13px ${FONT}`;
      const size = Math.min(13, 13 * (w - 24) / g.measureText(choice.label).width);
      // In a list of games every label starts on the same line and the prices end on another.
      const across = choice.left ? x + 14 + g.measureText(choice.label).width * size / 26 : x + w / 2;
      text(choice.label, across, y + h / 2 + 1, size, colour, 700);
      if (choice.price) {
        g.font = `400 13px ${FONT}`;
        const price = money(choice.price * UNIT);
        text(price, x + w - 14 - g.measureText(price).width / 2, y + h / 2 + 1, 13, lit ? '#f4d9a8' : FADED, 400);
      }
    }
    hits.push({ x, y, w, h, action: choice.action, kind: 'button' });
  }

  // Lays the current question out as a titled box of fields.
  // A list of games as a table in the order of the auction: a row for each game, a plain and a
  // heart column. Betl and durch have no trumps, so they have no heart game either.
  function gameTable(choices) {
    const rows = [['Sedma', 0], ['Stovka', 2], ['Stosedm', 4], ['Betl', 6], ['Durch', 7], ['Dvě sedmy', 8], ['Sto a dvě sedmy', 10]]
      .map(([name, i]) => [name, (i === 6 || i === 7 ? [i] : [i, i + 1]).map(level => choices.find(c => c.level === level))])
      .filter(([, cells]) => cells.some(Boolean));
    const rest = choices.filter(c => c.level === undefined);
    const height = 38 + (rows.length ? 22 + rows.length * 26 : 0) + (rest.length ? 32 : 0) + 6;
    const top = Math.max(56, Math.min(100, 300 - height)), x = CX - 172;
    board(top, height, 188);
    g.font = `600 15px ${FONT}`;
    caption(S.message, CX, top + 20, Math.min(15, 15 * 336 / g.measureText(S.message).width));
    let y = top + 38;
    if (rows.length) {
      caption('obyčejná', x + 187, y + 8, 11.5);
      g.drawImage(A.icon('hearts'), x + 255, y - 1, 17, 17);
      caption('lepší', x + 296, y + 8, 11.5);
      y += 22;
      rows.forEach(([name, cells]) => {
        g.font = `700 13px ${FONT}`;
        caption(name, x + 6 + g.measureText(name).width / 2, y + 12, 13);
        cells.forEach((c, i) => {
          const cx = x + 134 + i * 108;
          if (!c) return caption('–', cx + 53, y + 12, 13);
          c.cell = true;
          button(c, cx, y, 102, 22);
        });
        y += 26;
      });
    }
    const left = CX - (rest.length * 116 - 8) / 2;
    rest.forEach((c, i) => button(c, left + i * 116, y + 6, 108, 24));
  }

  // The dark board a question is written on.
  function board(top, height, half) {
    g.save();
    g.fillStyle = 'rgba(9,32,21,.62)'; g.beginPath(); g.roundRect(CX - half, top, half * 2, height, 12); g.fill();
    g.strokeStyle = 'rgba(232,205,140,.55)'; g.lineWidth = 1; g.beginPath(); g.roundRect(CX - half + 4, top + 4, half * 2 - 8, height - 8, 9); g.stroke();
    g.restore();
  }

  function dialog() {
    const choices = S.choices;
    if (S.phase === 'auction' && choices.length === 2) {
      board(248, 58, 112);
      caption(S.message, CX, 262, 14);
      choices.forEach((c, i) => button(c, CX - 100 + i * 104, 275, 96, 24));
      return;
    }
    if (S.phase !== 'talon' && choices.filter(c => c.price).length >= 2) return gameTable(choices);
    if (S.phase === 'talon') {
      const w = 150;
      let x = CX - (choices.length * (w + 8) - 8) / 2;
      choices.forEach(c => { button(c, x, 256, w, 28); x += w + 8; });
      return;
    }
    const tiles = choices.filter(c => c.suit);
    const others = choices.filter(c => !c.suit);
    const games = others.some(c => c.price);
    // Games form one grid with the other answers in it; short questions sit in a row.
    const cols = games ? (others.length <= 4 ? 1 : others.length <= 8 ? 2 : 3) : Math.min(3, others.length);
    const cell = games ? (cols === 1 ? 220 : cols === 2 ? 180 : 192) : Math.min(154, (334 - (cols - 1) * 8) / cols);
    const gap = 8, pitch = 34;
    const half = Math.max(188, (cols * (cell + gap) - gap) / 2 + 14);
    const rows = Math.ceil(others.length / cols);
    const height = 54 + (tiles.length ? 76 : 0) + rows * pitch + 10;
    const top = Math.max(58, Math.min(100, 300 - height));
    board(top, height, half);
    g.font = `600 15px ${FONT}`;
    caption(S.message, CX, top + 26, Math.min(15, 15 * 336 / g.measureText(S.message).width));
    let y = top + 50;
    if (tiles.length) {
      const w = 74;
      let x = CX - (tiles.length * (w + 8) - 8) / 2;
      tiles.forEach(c => { button(c, x, y, w, 64); x += w + 8; });
      y += 76;
    }
    others.forEach((c, i) => {
      const row = Math.floor(i / cols), inRow = games ? cols : Math.min(cols, others.length - row * cols);
      const start = CX - (inRow * (cell + gap) - gap) / 2;
      c.left = games;
      button(c, start + (i % cols) * (cell + gap), y + row * pitch, cell, 28);
    });
  }

  function offering() {
    if (!S.duel) return 'Licitace';
    const [asker, holder] = S.duel;
    if (asker === 0 && S.level < 0) return 'Co budete hrát?';
    return asker === 0 ? `Nabízíte ${TO[holder]}` : `${NAMES[asker]} nabízí ${holder === 0 ? 'Vám' : TO[holder]}`;
  }

  const tagged = () => S.level >= 0 && S.phase !== 'auction' && S.phase !== 'over';
  // Where a player's box ends, on the side the tag and balloon are attached to.
  const plateEdge = p => (p ? 156 + (S.forhont === p ? 70 : 52) : S.forhont === 0 ? 414 : 432);
  const tagTop = p => (p ? plateEdge(p) + 4 : plateEdge(p) - 28);

  const partName = part => part === 'two' ? 'dvě sedmy' : part === 'seven' ? 'sedmu'
    : hasHundred() ? 'stovku' : plain() ? S.contract : 'hru';
  // The parts of the game that somebody has doubled, each with a chip under the game's tag.
  const doubled = () => ['game', 'seven', 'two'].filter(part => S.doubles[part]);
  const CHIPS = ['#c4571c', '#7b2f8f', '#b8860b', '#14110d'];
  // How far the tag and its chips reach from where the tag starts.
  const tagSize = () => 24 + doubled().length * 23;

  function chips(x, y, w, up) {
    doubled().forEach((part, i) => {
      const n = S.doubles[part], top = up ? y - 23 * (i + 1) : y + 27 + 23 * i;
      g.fillStyle = CHIPS[n - 1]; g.beginPath(); g.roundRect(x, top, w, 20, 10); g.fill();
      g.strokeStyle = '#ffe9a8'; g.lineWidth = 1.6; g.stroke();
      text(`${DOUBLES[n - 1].toUpperCase()} na ${partName(part)}  ×${2 ** n}`, x + w / 2, top + 11, 12, '#fff6dc', 700);
    });
  }

  // What is being played, attached to the box of whoever plays it.
  function gameTag() {
    const p = S.declarer, name = cap(title());
    const icons = plain() ? [] : [S.trump !== 'hearts' && S.trump, two() && S.push].filter(Boolean);
    g.font = `700 13px ${FONT}`;
    const words = g.measureText(name).width, w = Math.max(doubled().length ? 132 : 100, words + icons.length * 21 + 18);
    const x = p === 0 ? 8 : p === 1 ? 13 : WIDE - 13 - w, y = tagTop(p);
    parchment(x, y, w, 24, true);
    // A doubled game gets a golden rim as well.
    if (doubled().length) {
      g.strokeStyle = '#ffcf4a'; g.lineWidth = 2.5; g.beginPath(); g.roundRect(x - 1, y - 1, w + 2, 26, 6); g.stroke();
    }
    chips(x, y, w, p === 0);
    const start = x + (w - words - icons.length * 21) / 2;
    text(name, start + words / 2, y + 13, 13, '#fff6dc', 700);
    icons.forEach((suit, i) => {
      g.fillStyle = '#f6eed8'; g.beginPath(); g.arc(start + words + 12 + i * 21, y + 12, 9.5, 0, Math.PI * 2); g.fill();
      g.drawImage(A.icon(suit), start + words + 4 + i * 21, y + 4, 16, 16);
    });
  }

  // One throw per completed trick. Repainting the table must not move cards.
  function throwAngles() {
    const turn = range => (Math.random() * 2 - 1) * range;
    return {
      face: turn(.085), packet: turn(.095), dx: turn(3), dy: turn(2),
      edges: [turn(.04), turn(.04), turn(.04)]
    };
  }

  // Lay each announced svršek upright in its caller's pile, even if the
  // trick went elsewhere. Later packets lie across it, below the portrait.
  function pile(p) {
    const rows = [];
    let count = 0;
    for (const trick of S.taken) {
      const call = trick.cards.find(c => c.player === p && c.called);
      if (call) rows.push({ card: call.card, index: count++, angle: trick.angle });
      if (trick.winner === p) rows.push({ angle: trick.angle });
    }
    if (!rows.length) return;
    const stride = count > 3 ? 45 : 49;
    const width = Math.max(121, A.W + stride * (count - 1));
    const left = p === 1 ? 10 : WIDE - width - 10;
    const top = p ? 10 : count >= 3 ? 265 : 319;
    let packet = 0;
    for (const {card, index, angle} of rows) {
      g.save();
      if (card) {
        const start = left + (width - A.W - stride * (count - 1)) / 2;
        g.translate(start + A.W / 2 + index * stride, top + A.H / 2 + angle.dy);
        g.rotate(angle.face + (index - (count - 1) / 2) * .045);
        drawCard(card, -A.W / 2, -A.H / 2);
      } else {
        const inset = count > 2 ? 88 : 72;
        const cx = p === 1 ? inset : WIDE - inset;
        const cy = top + (count ? 92 : 56) + packet++ * (count ? 1 : 3);
        g.translate(cx + angle.dx, cy + angle.dy);
        g.rotate(Math.PI / 2 + angle.packet);
        angle.edges.forEach((tilt, i) => {
          g.save(); g.rotate(tilt);
          drawCard(null, -A.W / 2 + i, -A.H / 2 - i);
          g.restore();
        });
      }
      g.restore();
    }
  }

  // What somebody is saying: a white balloon whose tail points at the speaker.
  function balloon(p, words) {
    g.font = `600 13px ${FONT}`;
    const w = 150;
    const lines = words.split(' ').reduce((all, word) => {
      const last = all[all.length - 1];
      if (last && g.measureText(`${last} ${word}`).width < w - 20) all[all.length - 1] = `${last} ${word}`;
      else all.push(word);
      return all;
    }, []);
    const h = 16 + lines.length * 16;
    const x = p === 2 ? WIDE - w - 8 : 8;
    // Below an opponent's box, above yours, and past the game tag if one is there.
    const beyond = tagged() && S.declarer === p;
    const y = p ? (beyond ? tagTop(p) + tagSize() : plateEdge(p)) + 13
      : (beyond ? tagTop(p) - tagSize() + 24 : plateEdge(p)) - h - 13;
    const tip = p === 2 ? x + w - 40 : x + 40;
    g.save();
    g.shadowColor = 'rgba(0,0,0,.4)'; g.shadowBlur = 10 * SCALE; g.shadowOffsetY = 3 * SCALE;
    g.fillStyle = '#fffefa'; g.beginPath(); g.roundRect(x, y, w, h, 15); g.fill();
    g.restore();
    g.strokeStyle = '#1d1712'; g.lineWidth = 2; g.lineJoin = 'round';
    g.beginPath(); g.roundRect(x, y, w, h, 15); g.stroke();
    // The tail: up to an opponent's plate, down to yours.
    const edge = p ? y : y + h, out = p ? -11 : 11;
    g.fillStyle = '#fffefa'; g.beginPath();
    g.moveTo(tip - 9, edge - Math.sign(out) * 2); g.lineTo(tip, edge + out); g.lineTo(tip + 9, edge - Math.sign(out) * 2); g.fill();
    g.beginPath(); g.moveTo(tip - 9, edge); g.lineTo(tip, edge + out); g.lineTo(tip + 9, edge); g.stroke();
    lines.forEach((line, i) => text(line, x + w / 2, y + 17 + i * 16, 13, '#1d1712', 600));
  }

  // Who sits where: name, money and a line about their hand.
  function plate(p, x, y, w, detail) {
    const marked = S.forhont === p;
    if (!p) {
      parchment(x - w / 2, y, w, marked ? 58 : 40);
      text(`${money(purse[0])} Kč`, x, y + 13, 14, RED, 700);
      text(detail, x, y + 29, 10.5, FADED, 400);
      if (marked) badge(x, y + 46);
      return;
    }
    parchment(x - w / 2, y, w, marked ? 70 : 52);
    const name = NAMES[p];
    g.font = `700 13px ${FONT}`;
    text(name, x, y + 12, Math.min(13, 13 * (w - 10) / g.measureText(name).width), INK, 700);
    text(`${money(purse[p])} Kč`, x, y + 27, 12.5, RED, 700);
    text(detail, x, y + 41, 10, FADED, 400);
    if (marked) badge(x, y + 58);
  }

  function badge(x, y) {
    parchment(x - 27, y - 7, 54, 14);
    text('forhont', x, y + 1, 10, RED, 700);
  }

  function smallCard(card, x, y, k) {
    g.save(); g.translate(x, y); g.scale(k, k); drawCard(card, 0, 0); g.restore();
  }

  // What the deal was worth and how everyone stands.
  const TALON = .72;     // the size of the talon cards in the accounting
  function summary() {
    const { title, note, heading, rows, total, changes } = S.summary;
    const pad = 28, w = 420, x = CX - w / 2, talon = S.talon.length;
    const height = 56 + (note ? 18 : 0) + 24 + rows.reduce((h, r) => h + (r[3] ? 34 : 22), 0) + 36 +
      changes.length * 21 + (talon ? A.H * TALON + 16 : 4);
    const top = Math.max(6, (480 - height - 40) / 2);
    parchment(x, top, w, height);
    text(title, CX, top + 24, 17, changes[0] > 0 ? '#1f6041' : changes[0] < 0 ? RED : INK, 700);
    let y = top + 52;
    if (note) { text(note, CX, y - 4, 11.5, RED, 400); y += 18; }
    const write = (t, at, size, color, weight, alignRight) => {
      g.font = `${weight} ${size}px ${FONT}`;
      const wide = g.measureText(t).width;
      text(t, at + (alignRight ? -wide : wide) / 2, y, size, color, weight);
      return wide;
    };
    const left = (t, at, size = 12.5, color = INK, weight = 400) => write(t, at, size, color, weight, false);
    const right = (t, at, size = 12.5, color = INK, weight = 400) => write(t, at, size, color, weight, true);
    const rule = () => { g.fillStyle = 'rgba(123,90,46,.55)'; g.fillRect(x + pad, y, w - 2 * pad, 1); };
    left(heading, x + pad, 13);
    y += 24;
    rows.forEach(([name, won, value, calc]) => {
      // The mark sits in its own narrow column, right against the line it judges.
      if (won !== null) left(won ? '✓' : '✗', x + pad, 13, won ? '#1f6b46' : RED, 700);
      left(name, x + pad + 18);
      right(`${signed(value)} Kč`, x + w - pad);
      if (calc) {
        y += 15;
        let at = x + pad + 18;
        calc.forEach(([t, color]) => { at += left(t, at, 10.5, color); });
        y += 19;
      } else y += 22;
    });
    y -= 6; rule(); y += 14;
    left(total < 0 ? 'Celkem každému' : 'Celkem od každého', x + pad + 18, 13.5, INK, 700);
    right(`${signed(total)} Kč`, x + w - pad, 13.5, INK, 700);
    y += 13; rule(); y += 15;
    changes.forEach((change, p) => {
      left(NAMES[p], x + pad, 12.5, INK, p ? 400 : 700);
      right(signed(change), x + w - 126, 12.5, change < 0 ? RED : '#1f6b46', 600);
      right(`${money(purse[p])} Kč`, x + w - pad);
      y += 21;
    });
    if (talon) {
      // The talon is shown once the deal is settled.
      const w = A.W * TALON, h = A.H * TALON;
      y -= 6; rule();
      y += h / 2 + 11;
      left('Talon', x + pad, 11.5, FADED, 600);
      S.talon.forEach((c, i) => smallCard(c, x + pad + 54 + i * (w + 8), y - h / 2, TALON));
    }
    S.choices.forEach(c => button(c, CX - 80, top + height + 8, 160, 30));
  }

  // Green cloth: a pool of light, uneven dye, a woven grain and loose fibres.
  function table() {
    if (!felt) {
      felt = document.createElement('canvas');
      felt.width = cv.width; felt.height = cv.height;
      const f = felt.getContext('2d');
      const w = felt.width, h = felt.height, u = SCALE;
      const light = f.createRadialGradient(w / 2, h * .42, 60, w / 2, h / 2, w * .66);
      light.addColorStop(0, '#34805a'); light.addColorStop(.6, '#246347'); light.addColorStop(1, '#123a29');
      f.fillStyle = light; f.fillRect(0, 0, w, h);
      for (let i = 0; i < 260; i++) {
        const x = Math.random() * w, y = Math.random() * h, r = (14 + Math.random() * 46) * u;
        const blot = f.createRadialGradient(x, y, 0, x, y, r);
        blot.addColorStop(0, i % 2 ? 'rgba(210,255,220,.035)' : 'rgba(0,20,10,.06)'); blot.addColorStop(1, 'rgba(0,0,0,0)');
        f.fillStyle = blot; f.fillRect(x - r, y - r, 2 * r, 2 * r);
      }
      for (let y = 0; y < 480; y += 1.6) {
        f.fillStyle = 'rgba(0,0,0,.075)'; f.fillRect(0, y * u, w, u * .55);
      }
      for (let x = 0; x < WIDE; x += 1.6) {
        f.fillStyle = 'rgba(255,255,255,.028)'; f.fillRect(x * u, 0, u * .55, h);
      }
      f.lineWidth = u * .45;
      for (let i = 0; i < 9000; i++) {
        const x = Math.random() * w, y = Math.random() * h, a = Math.random() * 7, r = (1.5 + Math.random() * 3) * u;
        f.strokeStyle = i % 2 ? 'rgba(235,255,230,.09)' : 'rgba(0,0,0,.14)';
        f.beginPath(); f.moveTo(x, y); f.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); f.stroke();
      }
    }
    g.drawImage(felt, 0, 0, WIDE, 480);
  }

  // The centre and tilt of card i of n: the hand is fanned along an arc.
  const RADIUS = 760;
  function handPosition(i, n) {
    const step = Math.min(A.W * .8, (WIDE - 220 - A.W) / Math.max(n - 1, 1));
    const tilt = (i - (n - 1) / 2) * step / RADIUS;
    return [CX + RADIUS * Math.sin(tilt), 364 + RADIUS * (1 - Math.cos(tilt)), tilt];
  }

  function render() {
    hits = [];
    const since = S.fx ? Date.now() - S.fx.start : 0;
    const [jx, jy] = S.fx ? FX.shake(since) : [0, 0];
    g.setTransform(SCALE, 0, 0, SCALE, jx * SCALE, jy * SCALE);
    table();

    if (S.phase === 'over') return summary();
    if (S.phase === 'welcome') {
      [-1, 0, 1].forEach(i => {
        g.save(); g.translate(CX, 194); g.rotate(i * .32);
        drawCard(null, -A.W / 2, -105, false, false); g.restore();
      });
      caption('Licitovaný mariáš', CX, 253, 29);
      button(S.choices[0], CX - 83, 295, 166, 35);
      caption('Enter  ·  rozdat       Z  ·  zvuk       Esc  ·  přestávka', CX, 361, 12);
      if (navigator.maxTouchPoints) caption('Pro přestávku podržte prst na stole.', CX, 382, 11);
      return;
    }
    // Opponents
    [1, 2].forEach(p => {
      const x = p === 1 ? 63 : WIDE - 63;
      pile(p);
      plate(p, x, 156, 100, cardCount(S.hands[p].length));
    });
    pile(0);

    // Your own tally sits between the left opponent and the middle.
    plate(0, 54, S.forhont === 0 ? 414 : 432, 92, `body: ${S.points[0]}`);
    // The board in the middle is only for the bidding; afterwards the game sits by its player.
    if (S.phase === 'auction') {
      const past = S.log.slice(-4, -1);
      parchment(CX - 112, 6, 224, 54 + past.length * 14);
      text(offering(), CX, 22, 11, FADED, 400);
      past.forEach((line, i) => text(line, CX, 37 + i * 14, 10.5, FADED, 400));
      text(S.level >= 0 ? L[S.level].name : '—', CX, 43 + past.length * 14, 14, L[S.level]?.red ? RED : INK, 700);
    } else if (tagged()) gameTag();

    // The talon lies on the table only while it is still to be won.
    if (S.talon.length && S.phase === 'auction') {
      const x = CX - A.W - 3, y = 108;
      S.talon.forEach((c, k) => smallCard(null, x + k * (A.W + 6), y, 1));
      caption('talon', CX, y + A.H + 11, 11);
    }

    // Trick in the middle
    const spot = [[CX - A.W / 2, 122], [CX - A.W - 46, 76], [CX + 46, 76]];
    const from = [[CX - A.W / 2, 300], [20, 40], [WIDE - 20 - A.W, 40]];
    S.trick.forEach(t => {
      const done = typeof requestAnimationFrame === 'function' ? Math.min(1, (Date.now() - t.at) / SLIDE) : 1;
      const eased = 1 - (1 - done) ** 3;
      drawCard(t.card, ...spot[t.player].map((to, i) => from[t.player][i] + (to - from[t.player][i]) * eased));
      if (done < 1) animate();
    });

    // Your hand
    const hand = S.hands[0];
    const playable = S.phase === 'play' && S.turn === 0 && !S.busy ? R.legal(hand, S.trick, trumpInPlay()) : null;
    const usable = c => S.phase === 'talon' || Boolean(playable && playable.includes(c));
    // The card under the keyboard highlight, if the highlight is among the cards.
    let chosen = null;
    if (kb.on && !(kb.row === 'buttons' && S.choices)) {
      hand.forEach((c, i) => {
        if (usable(c) && (!chosen || Math.abs(i - kb.card) < Math.abs(hand.indexOf(chosen) - kb.card))) chosen = c;
      });
    }
    let moving = false;
    // The card under the cursor or the mouse is the one drawn richer.
    const front = chosen || (hover && usable(hover) ? hover : null);
    hand.forEach((c, i) => {
      if (i >= S.shown) return;
      const [cx, cy, tilt] = handPosition(i, hand.length);
      const enabled = usable(c);
      if (!lift.has(c)) lift.set(c, { now: 0, target: 0 });
      const l = lift.get(c);
      l.target = S.picked.includes(c) ? 18 : c === front ? 16 : 0;
      if (l.now !== l.target) moving = true;
      // Raised along the card's own upright.
      const x = cx + Math.sin(tilt) * l.now, y = cy - Math.cos(tilt) * l.now;
      g.save(); g.translate(x, y); g.rotate(tilt);
      const barred = playable && !playable.includes(c), lit = c === front || S.picked.includes(c);
      drawCard(c, -A.W / 2, -A.H / 2, barred, lit);
      if (S.fresh.includes(c) && (S.phase === 'talon' || S.phase === 'bid')) {
        parchment(-22, -A.H / 2 - 8, 44, 15);
        text('talon', 0, -A.H / 2, 10, RED, 700);
      }
      g.restore();
      hits.push({ cx: x, cy: y, tilt, w: A.W, h: A.H, raised: l.now, action: () => clickCard(c), kind: 'card', card: c, index: i, enabled });
    });
    if (moving) animate();

    S.say.forEach((words, p) => { if (words) balloon(p, words); });

    if (S.phase !== 'over' && (!S.choices || S.phase === 'talon')) caption(S.message, CX, S.phase === 'talon' ? 240 : 264, 15);

    // Whatever the game is asking right now.
    if (S.choices) dialog();
    if (S.pop) drawPop();
    if (S.fx) FX.draw(g, S.fx, since, WIDE, 480, FONT);
  }

  // The impact over the table when somebody doubles; it bursts from their side.
  async function bang(p, level, parts) {
    const fx = { x: CX + [0, -140, 140][p], y: [270, 190, 190][p], level,
      word: `${DOUBLES[level].toUpperCase()}!`, sub: `na ${parts}`, start: Date.now() };
    S.fx = fx;
    SFX.play('whip', [0, -.38, .38][p], level);
    if (typeof requestAnimationFrame === 'function') {
      const frameOf = () => { if (S.fx === fx) { render(); requestAnimationFrame(frameOf); } };
      requestAnimationFrame(frameOf);
    }
    render();
    await wait(FX.TIME);
    S.fx = null;
    render();
  }

  // The items the keyboard can reach right now, and the one under the cursor.
  function focus() {
    const buttons = hits.filter(h => h.kind === 'button');
    const cards = hits.filter(h => h.kind === 'card' && h.enabled);
    const row = (kb.row === 'buttons' && buttons.length) || !cards.length ? 'buttons' : 'cards';
    const list = row === 'buttons' ? buttons : cards;
    let i = 0;
    if (row === 'buttons') i = Math.min(kb.button, list.length - 1);
    else list.forEach((h, n) => { if (Math.abs(h.index - kb.card) < Math.abs(list[i].index - kb.card)) i = n; });
    return { row, list, i, item: list[i] };
  }

  function select(row, list, i) {
    kb.row = row;
    if (!list[i]) return;
    if (row === 'buttons') kb.button = i; else kb.card = list[i].index;
  }

  document.addEventListener('keydown', e => {
    if (pause.open) return;
    if (e.key === 'Escape' && !e.repeat) { e.preventDefault(); openMenu(); return; }
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Enter', ' '].includes(e.key)) return;
    e.preventDefault();
    hover = null;
    if (['welcome', 'over'].includes(S.phase) && (e.key === 'Enter' || e.key === ' ')) {
      if (!e.repeat && S.choices) S.choices[0].action();
      return;
    }
    const f = focus();
    if (e.key === 'Enter' || e.key === ' ') {
      // The first press only shows the cursor, so nothing is played unseen.
      if (!kb.on) { kb.on = true; return render(); }
      if (!e.repeat && f.item) f.item.action();
      // With both talon cards picked, jump to the buttons.
      if (S.phase === 'talon' && S.picked.length === 2 && f.row === 'cards') { kb.row = 'buttons'; kb.button = 0; }
      else if (S.phase !== 'talon') kb.row = 'cards';
      return render();
    }
    kb.on = true;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const step = e.key === 'ArrowRight' ? 1 : -1;
      select(f.row, f.list, (f.i + step + f.list.length) % f.list.length);
    } else if (f.row === 'buttons') {
      const down = e.key === 'ArrowDown';
      const beyond = f.list.map((h, i) => ({ h, i })).filter(({ h }) => (down ? h.y > f.item.y + 4 : h.y < f.item.y - 4));
      if (beyond.length) {
        const gap = ({ h }) => Math.abs(h.y - f.item.y) * 10 + Math.abs(h.x + h.w / 2 - f.item.x - f.item.w / 2) / 10;
        kb.button = beyond.sort((a, b) => gap(a) - gap(b))[0].i;
      } else if (down && hits.some(h => h.kind === 'card' && h.enabled)) kb.row = 'cards';
      else select('buttons', f.list, (f.i + (down ? 1 : -1) + f.list.length) % f.list.length);
    } else if (e.key === 'ArrowUp') kb.row = 'buttons';
    render();
  });

  // The pointer's position lights up the button under it.
  const spotOf = e => {
    const r = cv.getBoundingClientRect();
    return { x: (e.clientX - r.left) * WIDE / r.width, y: (e.clientY - r.top) * 480 / r.height };
  };
  const buttonAt = p => (p ? hits.findIndex(h => h.kind === 'button' && inside(h, p)) : -1);
  function pointer(p) {
    const was = buttonAt(mouse), before = hover;
    mouse = p;
    const under = p && cardAt(p);
    hover = under ? under.card : null;
    const hadCursor = kb.on;
    if (p) kb.on = false;
    if (S && (was !== buttonAt(mouse) || before !== hover || hadCursor !== kb.on)) render();
  }
  // A stationary long press outside all cards and buttons pauses play.
  let hold = null;
  function cancelHold() {
    if (hold) clearTimeout(hold.timer);
    hold = null;
  }
  cv.addEventListener('pointerdown', e => {
    cancelHold();
    if (!e.isPrimary || e.button !== 0 || S.phase === 'welcome') return;
    const at = spotOf(e);
    if (hits.some(h => inside(h, at))) return;
    hold = { x: e.clientX, y: e.clientY, timer: setTimeout(() => {
      hold = null;
      if (!hits.some(h => inside(h, at))) openMenu();
    }, 650) };
  });
  cv.addEventListener('pointermove', e => {
    if (hold && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > 10) cancelHold();
  });
  for (const event of ['pointerup', 'pointercancel', 'pointerleave']) cv.addEventListener(event, cancelHold);
  cv.addEventListener('mousemove', e => pointer(spotOf(e)));
  cv.addEventListener('mouseleave', () => pointer(null));
  cv.addEventListener('click', e => {
    if (pause.open) return;
    kb.on = false;
    const r = cv.getBoundingClientRect();
    const x = (e.clientX - r.left) * WIDE / r.width, y = (e.clientY - r.top) * 480 / r.height;
    for (let i = hits.length - 1; i >= 0; i--) {
      const h = hits[i];
      if (inside(h, { x, y })) return h.action();
    }
  });

  function cursorToFirst() { kb.on = true; kb.row = 'buttons'; kb.button = 0; }

  // Shows buttons and waits for the player to press one.
  function ask(message, list) {
    S.message = message;
    return new Promise(resolve => {
      S.choices = list.map(c => ({ ...c, action: () => { S.choices = null; resolve(c.value); } }));
      cursorToFirst();
      render();
    });
  }

  // Lets the player pick two cards to put away.
  function pickTalon(message) {
    S.phase = 'talon'; S.message = message; S.picked = [];
    return new Promise(resolve => { S.talonDone = resolve; render(); });
  }

  function clickCard(c) {
    if (S.phase === 'talon') {
      if (S.picked.includes(c)) remove(S.picked, c);
      else if (S.picked.length < 2) S.picked.push(c);
      S.choices = S.picked.length === 2 ? [{ label: 'Do talonu', action: () => {
        const cards = S.picked;
        cards.forEach(x => remove(S.hands[0], x));
        S.picked = []; S.choices = null; S.phase = 'bid';
        S.talonDone(cards);
      } }] : null;
      render();
    } else if (S.phase === 'play' && S.turn === 0 && !S.busy) {
      if (R.legal(S.hands[0], S.trick, trumpInPlay()).includes(c)) return play(0, c);
      S.message = phrase('illegal');
      render();
    }
  }

  async function say(p, words) {
    S.say[p] = words; render();
    await wait(p ? 750 : 300);
  }

  async function deal() {
    lift.clear();
    const d = R.livelyDeck(pack);
    const forhont = round++ % 3;
    S = {
      forhont, declarer: forhont, hands: [[], [], []], talon: [], trick: [], played: [], picked: [], say: ['', '', ''],
      points: [0, 0, 0], marriages: [[], [], []], doubles: { game: 0, seven: 0, two: 0 }, level: -1, contract: null,
      trump: null, push: null, taken: [], sevenWon: false, turn: forhont, phase: 'auction', busy: false, message: '',
      result: '', choices: null, fresh: [], log: [], shown: 0
    };
    for (let p = 0; p < 3; p++) S.hands[(forhont + p) % 3] = d.splice(0, 5);
    const talon = d.splice(0, 2);
    S.talon = talon;
    for (let p = 0; p < 3; p++) S.hands[(forhont + p) % 3].push(...d.splice(0, 5));
    sort(S.hands[0]);
    render();
    await duringDeal(SFX.ready());
    SFX.play('riffle');
    await wait(210);
    for (let n = 1; n <= S.hands[0].length; n++) {
      S.shown = n;
      pop(S.hands[0][n - 1]);
      render();
      SFX.play('deal', (n - 5.5) / 9);
      await wait(n === 5 ? 165 : 96);
    }
    S.shown = 99;
    await wait(300);
    if (!await auction()) return passedOut();
    if (!await declare(talon)) return folded();
    if (S.declarer === 0) {
      S.call = `${cap(title())}!`;
      await say(0, S.call);
    }
    await doubling();
    S.say = ['', '', ''];
    S.say[S.declarer] = S.call;
    // The forhont leads, except in betl and durch, where the lone player does.
    S.phase = 'play'; S.turn = plain() ? S.declarer : S.forhont;
    sort(S.hands[0]);
    S.message = S.turn === 0 ? 'Vynášíte.' : `${NAMES[S.turn]} vynáší.`;
    // No card may be played until the opening pause is over, or two play loops would run.
    S.busy = true;
    render();
    await wait(600);
    S.busy = false;
    next();
  }

  // The highest level a computer player will go to with the cards it holds.
  const reach = p => Math.max(-1, ...R.options(S.hands[p]).map(o => o.level));
  const levelChoice = (i, value = i) => ({ label: L[i].name, level: i, value, price: price(i), red: L[i].red });
  function price(i) {
    const { type, red } = L[i];
    const base = { sedma: R.VALUE.game + R.VALUE.seven, stovka: R.VALUE.hundred,
      stosedm: R.VALUE.hundred + R.VALUE.seven, betl: R.VALUE.betl, durch: R.VALUE.durch }[type];
    if (type === 'dve') return red ? R.VALUE.dveRed : R.VALUE.dve;
    if (type === 'dvesto') return red ? R.VALUE.dveRed + R.VALUE.hundred * 2 : R.VALUE.dve + R.VALUE.hundred;
    return base * (red ? 2 : 1);
  }

  // As in the original: the asker offers the next game up to the holder, who answers
  // "mám" or gives up, until one of them stops. Returns whoever is left.
  async function duel(asker, holder) {
    let first = true;
    S.duel = [asker, holder]; render();
    while (S.level < L.length - 1) {
      const next = S.level + 1;
      let offer;
      if (asker === 0) {
        offer = await ask(`… ${L[next].name.toLowerCase()} ?`,
          [{ label: 'Ano', value: true }, { label: 'Ne', value: false }]);
      } else offer = reach(asker) >= next;
      if (!offer) {
        await say(asker, `${first ? phrase('quiet') : phrase('stop')}.`);
        break;
      }
      const to = holder ? `, ${VOC[holder]}` : '';
      await say(asker, `${next ? phrase('offer') : 'Vidíte aspoň'} ${next ? L[next].name.toLowerCase() : 'sedmu'}${to}?`);
      S.level = next; S.declarer = asker;
      S.log.push(`${asker ? NAMES[asker] : 'Vy'}: ${L[next].name.toLowerCase()}`);
      let have;
      if (holder === 0) {
        have = await ask(`… ${L[next].name.toLowerCase()} ?`,
          [{ label: 'Mám', value: true }, { label: 'Nemám', value: false }]);
      } else {
        // Hold the highest playable offer, including an exact match.
        have = reach(holder) >= next;
        await say(holder, `${have ? phrase('have') : phrase('giveUp')}.`);
      }
      if (!have) return asker;
      S.declarer = holder;
      S.log.push(`${holder ? NAMES[holder] : 'Vy'}: mám`);
      first = false;
    }
    return holder;
  }

  // First the player before the forhont asks the player after them; then the forhont
  // asks whoever won. So all three can bid.
  async function auction() {
    const after = (S.forhont + 1) % 3, before = (S.forhont + 2) % 3;
    const winner = await duel(before, after);
    S.declarer = await duel(S.forhont, winner);
    S.say = ['', '', ''];
    if (S.level >= 0) return true;
    // Nobody bid: the one left may still take the talon and play a sedma or more.
    const p = S.declarer = after;
    const take = p === 0 ? await ask(`${phrase('takeTalon')}?`, [{ label: 'Beru', value: true }, { label: 'Ne', value: false }])
      : reach(p) >= 0;
    if (!take) return false;
    await say(p, 'Beru talon.');
    S.level = 0;
    return true;
  }

  const set = (level, trump, push) => {
    S.level = level; S.contract = L[level].type;
    S.trump = plain() ? null : trump; S.push = two() ? push : null;
  };

  // The winner takes the talon, puts two cards away and names a game at least as high as bid.
  // Returns false if they give the game up instead.
  async function declare(talon) {
    const p = S.declarer, hand = S.hands[p], bid = S.level;
    S.phase = 'bid';
    hand.push(...talon); sort(hand);
    S.talon = [];
    if (p === 0) { S.fresh = talon; talon.forEach(pop); }
    if (p !== 0) {
      await say(p, `${phrase('call')}`);
      const choice = R.aiDeclare(hand, bid);
      if (!choice) return false;
      S.talon = choice.talon;
      S.talon.forEach(c => remove(hand, c));
      set(choice.level, choice.trump, choice.push);
      S.call = `${cap(title())}!`;
      await say(p, S.call);
      if (two()) S.call += ` ${cap(COLOUR[S.trump])} je trumf, ${PUSH[S.push]} ${phrase('pushing')}.`;
      else if (!plain()) S.call += ` ${cap(COLOUR[S.trump])} ${phrase('trumpIs').replace(/^á /, '')}!`;
      if (S.call.length > title().length + 1) await say(p, S.call);
      return true;
    }
    for (;;) {
      S.talon = await pickTalon(`${phrase('talon')} dvě karty.`);
      // Aces and tens may only be put away for betl, durch and dvě sedmy.
      const rich = S.talon.some(R.points);
      const suits = level => R.SUITS.filter(s => R.SUITS.some(x => R.allowed(level, hand, s, x)));
      const open = L.map((l, i) => i).filter(i => i >= bid &&
        (['betl', 'durch', 'dve'].includes(L[i].type) || !rich) && suits(i).length);
      const extra = [{ label: 'Zpět', value: 'back' }];
      // Also a way out when no talon could make these cards fit the bid.
      const stuck = !L.some((l, i) => i >= bid && suits(i).length);
      if (bid === 0 || stuck) extra.push({ label: 'Složit', value: 'fold' });
      S.phase = 'bid';
      const level = await ask(open.length ? 'Co budete hrát?' : 'S tímhle talonem to nejde.',
        [...open.map(i => levelChoice(i)), ...extra]);
      if (level === 'fold') return false;
      if (level !== 'back') {
        const type = L[level].type;
        if (type === 'betl' || type === 'durch') { set(level); return true; }
        const tile = s => ({ label: SUIT_NAMES[s], value: s, suit: s, red: s === 'hearts' });
        // A "lepší" game is always played in hearts, so there is nothing to ask.
        const trump = L[level].red ? 'hearts' : await ask(`${L[level].name}: ${phrase('trumps').toLowerCase()}?`,
          [...suits(level).map(tile), { label: 'Zpět', value: 'back' }]);
        if (trump !== 'back') {
          if (type !== 'dve' && type !== 'dvesto') { set(level, trump); return true; }
          const push = await ask('Která sedma bude tlačit?',
            [...R.SUITS.filter(x => R.allowed(level, hand, trump, x)).map(tile), { label: 'Zpět', value: 'back' }]);
          if (push !== 'back') { set(level, trump, push); return true; }
        }
      }
      hand.push(...S.talon); sort(hand);
      S.talon = [];
    }
  }

  // Flek, re, tutti, boty: the two sides take turns for as long as one of them raises.
  async function doubling() {
    let open = two() ? (hasHundred() ? ['game', 'two'] : ['two']) : hasSeven() ? ['game', 'seven'] : ['game'];
    for (let level = 0; level < DOUBLES.length && open.length; level++) {
      const side = level % 2 === 0 ? [1, 2].map(n => (S.declarer + n) % 3) : [S.declarer];
      const raised = [];
      for (const p of side) {
        let left = open.filter(part => !raised.includes(part));
        // Holding all four cards of the pushing suit, a defender may not double.
        if (two() && p !== S.declarer && S.hands[p].filter(c => c.s === S.push).length >= 4) left = left.filter(x => x !== 'two');
        if (p === 0) {
          while (left.length) {
            const part = await ask(`${title()}: chcete dát ${DOUBLES[level].toLowerCase()}?`, [
              ...left.map(x => ({ label: `${DOUBLES[level]} na ${partName(x)}`, value: x })),
              { label: raised.length ? 'Hotovo' : 'Dobrý', value: null }]);
            if (!part) break;
            raised.push(part); S.doubles[part]++;
            left = left.filter(x => x !== part);
            S.say[0] = `${DOUBLES[level]} na ${partName(part)}!`;
            await bang(p, level, partName(part));
          }
        } else {
          const mine = left.filter(part => R.wantsDouble(S.hands[p], trumpInPlay(), part, level, p === S.declarer));
          mine.forEach(part => { raised.push(part); S.doubles[part]++; });
          if (mine.length) {
            const own = level === 0 && mine.length === 1 && !plain() && !hasHundred() && !two();
            S.say[p] = own ? phrase(mine[0] === 'seven' ? 'flekSeven' : 'flekGame')
              : level === 2 ? phrase('tutti') : `${DOUBLES[level]} na ${mine.map(partName).join(' i ')}!`;
            await bang(p, level, mine.map(partName).join(' i '));
          }
          else if (level === 0) await say(p, phrase('quiet'));
        }
      }
      open = raised;
    }
  }

  async function next() {
    render();
    if (!S.trick.length && S.hands[S.turn].length > 1 &&
        R.locked(S.hands, S.turn, trumpInPlay(), S.contract, S.declarer)) return layDown();
    if (S.turn === 0) { S.message = phrase('turn'); return render(); }
    const p = S.turn;
    S.busy = true;
    await wait(420);
    play(p, R.choosePlay({
      me: p, hand: S.hands[p], trick: S.trick, trump: trumpInPlay(), contract: S.contract,
      push: S.push, declarer: S.declarer, history: S.taken, slip: false, seven: hasSeven(), played: S.played
    }));
  }

  async function play(p, card) {
    const called = plain() ? 0 : R.marriage(S.hands[p], card, S.trump);
    remove(S.hands[p], card);
    S.trick.push({ player: p, card, called, at: Date.now() });
    SFX.play('flick');
    S.played.push(card);
    S.busy = true;
    S.message = '';
    if (called) {
      SFX.announce(called, [0, -.32, .32][p]);
      S.points[p] += called;
      S.marriages[p].push(called);
    }
    render();
    if (S.trick.length < 3) {
      await wait(called ? 800 : 220);
      S.busy = false; S.turn = (p + 1) % 3;
      return next();
    }
    const win = S.trick[R.winnerIndex(S.trick, trumpInPlay())];
    S.message = win.player === 0 ? 'Berete štych.' : `${NAMES[win.player]} bere štych.`;
    render();
    await wait(900);
    SFX.play('swish');
    S.say = ['', '', ''];
    S.points[win.player] += S.trick.reduce((v, t) => v + R.points(t.card), 0);
    const last = S.hands.every(h => !h.length);
    if (last) {
      S.points[win.player] += 10;
      S.sevenWon = win.card.s === S.trump && win.card.r === '7' && win.player === S.declarer;
    }
    S.taken.push({ angle: throwAngles(), winner: win.player, card: win.card, cards: S.trick.slice() });
    S.trick = []; S.busy = false; S.turn = win.player;
    // Betl is lost with the first trick taken, durch with the first one missed.
    const broken = (S.contract === 'betl' && win.player === S.declarer) ||
      (S.contract === 'durch' && win.player !== S.declarer);
    if (last || broken) return finish(!broken);
    next();
  }

  // Settles the deal: each defender pays the declarer "each" units, or is paid if it is negative.
  const whose = () => (S.declarer ? `Hra ${OF[S.declarer]}` : 'Vaše hra');
  function settle(each, heading, rows, note = '') {
    const d = S.declarer;
    const changes = [0, 1, 2].map(p => (p === d ? each * 2 : -each) * UNIT);
    changes.forEach((c, p) => { purse[p] += c; });
    S.phase = 'over'; S.say = ['', '', ''];
    // Gather the cards as they lie: the tricks, then whatever was left unplayed.
    const cards = [...S.taken.flatMap(t => t.cards.map(x => x.card)), ...S.hands.flat(), ...S.talon];
    pack = new Set(cards).size === 32 && cards.length === 32 ? cards : null;
    const mine = changes[0];
    const verdict = mine ? `${phrase(mine > 0 ? 'won' : 'lost')} ${money(Math.abs(mine))} Kč` : 'Vyúčtování';
    S.summary = { title: verdict, note, heading, changes, total: each * UNIT,
      rows: rows.map(([name, won, value, calc]) => [name, won, value * UNIT, calc]) };
    S.message = '';
    S.choices = [{ label: 'Jedeme dál', action: () => { S.choices = null; deal(); } }];
    cursorToFirst();
    render();
  }

  // Nobody wants to play: the forhont collects the price of a plain game.
  function passedOut() {
    S.declarer = S.forhont;
    settle(R.VALUE.game, 'Nikdo nehraje', [['Forhont bere od každého', null, R.VALUE.game]]);
  }

  // A lone sedma given up costs what the sedma is worth.
  function folded() {
    const cost = price(S.level);
    settle(-cost, `${whose()}: ${L[S.level].name.toLowerCase()}`, [['Složeno', false, -cost]]);
  }

  // Scores the unplayed tricks: all points and marriages to whoever holds them.
  async function popUp(words, more) {
    const pop = S.pop = { words, more, start: Date.now() };
    if (typeof requestAnimationFrame === 'function') {
      const frameOf = () => { if (S.pop === pop && Date.now() - pop.start < 250) { render(); requestAnimationFrame(frameOf); } };
      requestAnimationFrame(frameOf);
    }
    render();
    await wait(2200);
    S.pop = null;
  }

  // The pop-up grows in with a small overshoot.
  function drawPop() {
    const k = Math.min(1, (Date.now() - S.pop.start) / 220);
    g.save();
    g.translate(CX, 210); g.scale(.6 + .4 * k + Math.sin(k * Math.PI) * .12, .6 + .4 * k + Math.sin(k * Math.PI) * .12);
    g.globalAlpha = k;
    parchment(-150, -40, 300, 80);
    text(S.pop.words, 0, -10, 24, RED, 700);
    text(S.pop.more, 0, 20, 14, INK, 400);
    g.restore();
  }

  async function layDown() {
    const p = S.turn;
    S.busy = true; S.locked = true; S.message = ''; S.say = ['', '', ''];
    // It pops up over the table for a while, and then comes the accounting.
    await popUp('Dál je to ložené!', p === 0 ? 'Zbytek je Váš.' : `Zbytek bere ${NAMES[p]}.`);
    if (!plain()) {
      S.points[p] += S.hands.flat().reduce((v, c) => v + R.points(c), 0) + 10;
      S.hands.forEach((hand, who) => hand.filter(c => c.r === 'Q').forEach(c => {
        const value = R.marriage(hand, c, S.trump);
        if (value) { S.points[who] += value; S.marriages[who].push(value); }
      }));
      // The declarer can hold the trump seven back for the very last trick.
      S.sevenWon = p === S.declarer && S.hands[p].some(c => c.s === S.trump && c.r === '7');
    }
    finish(true);
  }

  function finish(plainWon) {
    const d = S.declarer;
    const red = L[S.level].red;
    const row = (name, won, base, part, doubled = red) => {
      const n = S.doubles[part], value = base * (doubled ? 2 : 1) * 2 ** n;
      const calc = [[`základ ${money(base * UNIT)}`, FADED]];
      if (doubled) calc.push(['  × 2 červené', RED]);
      if (n) calc.push([`  × ${2 ** n} ${DOUBLES[n - 1].toLowerCase()}`, FADED]);
      return [name, won, won ? value : -value, calc];
    };
    const rows = [];
    if (plain()) {
      rows.push(row(cap(title()), plainWon, R.VALUE[S.contract], 'game', false));
    } else if (two()) {
      if (hasHundred()) {
        const mine = S.points[d] - S.marriages[d].reduce((a, b) => a + b, 0) + Math.max(0, ...S.marriages[d]);
        rows.push(row(`Stovka, ${mine} bodů`, mine >= 100, R.VALUE.hundred, 'game'));
      }
      // The ninth trick must fall to the pushing seven, the tenth to the trump seven.
      const took = (i, suit) => S.taken[i].winner === d && S.taken[i].card.s === suit && S.taken[i].card.r === '7';
      // Red dvě sedmy has a price of its own rather than a doubled one.
      rows.push(row('Dvě sedmy', took(8, S.push) && took(9, S.trump), red ? R.VALUE.dveRed : R.VALUE.dve, 'two', false));
    } else {
      const mine = S.points[d], theirs = S.points.reduce((a, b) => a + b, 0) - mine;
      if (hasHundred()) {
        // Only one marriage counts towards an announced hundred.
        const cards = mine - S.marriages[d].reduce((a, b) => a + b, 0);
        const total = cards + Math.max(0, ...S.marriages[d]);
        rows.push(row(`Stovka, ${total} bodů`, total >= 100, R.VALUE.hundred, 'game'));
      } else {
        rows.push(row(`Hra ${mine} : ${theirs}`, mine > theirs, R.VALUE.game, 'game'));
      }
      if (hasSeven()) rows.push(row('Sedma', S.sevenWon, R.VALUE.seven, 'seven'));
    }
    const each = rows.reduce((sum, [, , value]) => sum + value, 0);
    settle(each, `${whose()}: ${title().toLowerCase()}`, rows, S.locked ? 'Dál bylo ložené.' : '');
  }

  window.redraw = render;
  if (window.addEventListener) window.addEventListener('resize', () => { fit(); render(); });
  reset(false);
})();
