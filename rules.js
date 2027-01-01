// Mariáš (licitovaný): rules and computer players. No DOM here, so it can be tested in Node.
(function (root) {
  const SUITS = ['hearts', 'bells', 'leaves', 'acorns'];
  // Strength order, low to high. J = spodek, Q = svršek.
  const RANKS = ['7', '8', '9', 'J', 'Q', 'K', '10', 'A'];
  // In betl and durch there are no trumps (trump === null) and the ten sits below the J.
  const PLAIN = ['7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
  const strength = (c, plain) => (plain ? PLAIN : RANKS).indexOf(c.r);
  // The auction ladder, lowest first. Red ("lepší") games are played with hearts as trumps.
  const LADDER = [
    { type: 'sedma', red: false, name: 'Sedma' },
    { type: 'sedma', red: true, name: 'Lepší sedma' },
    { type: 'stovka', red: false, name: 'Stovka' },
    { type: 'stovka', red: true, name: 'Lepší stovka' },
    { type: 'stosedm', red: false, name: 'Stosedm' },
    { type: 'stosedm', red: true, name: 'Lepší stosedm' },
    { type: 'betl', red: false, name: 'Betl' },
    { type: 'durch', red: false, name: 'Durch' },
    { type: 'dve', red: false, name: 'Dvě sedmy' },
    { type: 'dve', red: true, name: 'Lepší dvě sedmy' },
    { type: 'dvesto', red: false, name: 'Sto a dvě sedmy' },
    { type: 'dvesto', red: true, name: 'Lepší sto a dvě sedmy' }
  ];
  // Prices in units of the plain game. Red sedma and hundred games cost double.
  const VALUE = { game: 1, seven: 2, hundred: 4, betl: 10, durch: 20, dve: 30, dveRed: 50 };
  const points = c => (c.r === 'A' || c.r === '10') ? 10 : 0;

  function deck(random = Math.random) {
    const d = [];
    for (const s of SUITS) for (const r of RANKS) d.push({ s, r });
    for (let i = d.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [d[i], d[j]] = [d[j], d[i]];
    }
    return d;
  }

  // A pub shuffle of the gathered pack: imperfect riffles and a cut, so cards that
  // lay together in the last deal tend to stay together.
  function roughShuffle(pack, random = Math.random, riffles = 1) {
    let d = pack.slice();
    for (let n = 0; n < riffles; n++) {
      const half = 12 + Math.floor(random() * 9), piles = [d.slice(0, half), d.slice(half)];
      d = [];
      for (let p = 0; piles[0].length || piles[1].length; p = 1 - p) d.push(...piles[p].splice(0, 1 + Math.floor(random() * 4)));
    }
    const cut = 4 + Math.floor(random() * 25);
    return d.slice(cut).concat(d.slice(0, cut));
  }

  // Same five–talon–five layout as the table. Give a quiet deal one
  // extra shuffle, without favouring a particular player or looking in the talon.
  function livelyDeck(pack, random = Math.random) {
    const draw = () => pack ? roughShuffle(pack, random, 1 + Math.floor(random() * 3)) : deck(random);
    const first = draw();
    if (random() < .25) return first;
    const bids = d => [0, 5, 10].filter(i =>
      options(d.slice(i, i + 5).concat(d.slice(i + 17, i + 22))).length).length;
    const n = bids(first);
    if (n >= 2 || (n === 1 && random() < .65)) return first;
    const second = draw();
    return bids(second) > n ? second : first;
  }

  // Does card b beat card a, where a is currently winning the trick?
  function beats(b, a, trump) {
    if (b.s === a.s) return strength(b, trump === null) > strength(a, trump === null);
    return b.s === trump;
  }

  function winnerIndex(trick, trump) {
    let w = 0;
    for (let i = 1; i < trick.length; i++) if (beats(trick[i].card, trick[w].card, trump)) w = i;
    return w;
  }

  // Follow suit and beat if you can; otherwise trump (and over-trump); otherwise anything.
  function legal(hand, trick, trump) {
    if (!trick.length) return hand.slice();
    const lead = trick[0].card.s;
    const top = trick[winnerIndex(trick, trump)].card;
    for (const suit of [lead, trump]) {
      const held = hand.filter(c => c.s === suit);
      if (!held.length) continue;
      const better = held.filter(c => beats(c, top, trump));
      return better.length ? better : held;
    }
    return hand.slice();
  }

  // A marriage (hláška) counts when the Q is played while its K is still in hand.
  function marriage(hand, card, trump) {
    if (card.r !== 'Q' || !hand.some(c => c.s === card.s && c.r === 'K')) return 0;
    return card.s === trump ? 40 : 20;
  }

  const bySuit = (hand, s) => hand.filter(c => c.s === s);
  const hasPair = (hand, s) => hand.some(c => c.s === s && c.r === 'K') && hand.some(c => c.s === s && c.r === 'Q');

  // Two cards to the talon: never an ace or ten; prefer emptying short side suits.
  function chooseTalon(hand, trump, keep = null) {
    const cost = c => {
      let v = strength(c) + bySuit(hand, c.s).length * 2;
      if (c.s === trump) v += c.r === '7' ? 300 : 100;
      if (c.s === keep && c.r === '7') v += 200;
      if ((c.r === 'K' || c.r === 'Q') && hasPair(hand, c.s)) v += 50;
      return v;
    };
    return hand.filter(c => !points(c)).sort((a, b) => cost(a) - cost(b)).slice(0, 2);
  }

  // Five trumps with the seven, or four backed by strong side cards.
  const wantsSeven = (hand, trump) => {
    const n = bySuit(hand, trump).length;
    const backing = hand.filter(c => c.s !== trump && points(c)).length + (hasPair(hand, trump) ? 1 : 0);
    return has7(hand, trump) && (n >= 5 || (n === 4 && backing >= BOLD));
  };

  // view: { me, hand, trick, trump, declarer, seven, played }
  // How many cards in a hand could be forced to win a trick in betl.
  function betlRisk(hand) {
    let risk = 0;
    for (const s of SUITS) {
      bySuit(hand, s).map(c => strength(c, true)).sort((a, b) => a - b)
        .forEach((v, i) => { if (v > 2 * i + 1) risk++; });
    }
    return risk;
  }

  // Cards that are certain winners in durch: an unbroken run down from the ace.
  function sureTricks(hand) {
    let n = 0;
    for (const s of SUITS) {
      const held = bySuit(hand, s).map(c => strength(c, true)).sort((a, b) => b - a);
      let run = 0;
      while (run < held.length && held[run] === 7 - run) run++;
      // With five or more from the top, the rest of the suit runs too.
      n += run >= 5 ? held.length : run;
    }
    return n;
  }

  // Two cards to throw away for betl or durch.
  function discardPlain(hand, type) {
    let best = null;
    for (let i = 0; i < hand.length; i++) for (let j = i + 1; j < hand.length; j++) {
      const left = hand.filter((c, k) => k !== i && k !== j);
      const value = type === 'betl'
        ? -betlRisk(left) * 100 + strength(hand[i], true) + strength(hand[j], true)
        : sureTricks(left) * 100 - strength(hand[i], true) - strength(hand[j], true);
      if (!best || value > best.value) best = { value, cards: [hand[i], hand[j]], left };
    }
    return best;
  }

  // The betl or durch this hand can carry, if any. Works for 10 or 12 cards.
  function plainContract(hand) {
    const rest = type => (hand.length > 10 ? discardPlain(hand, type).left : hand);
    if (sureTricks(rest('durch')) === 10) return 'durch';
    return betlRisk(rest('betl')) === 0 ? 'betl' : null;
  }

  const has7 = (hand, s) => hand.some(c => c.s === s && c.r === '7');

  // May this level be declared, with this trump (and pushing suit), holding these cards?
  function allowed(level, hand, trump, push) {
    const { type, red } = LADDER[level];
    if (type === 'betl' || type === 'durch') return true;
    if (red !== (trump === 'hearts')) return false;
    if (type === 'stovka') return true;
    if (type === 'dve' || type === 'dvesto') return push !== trump && has7(hand, trump) && has7(hand, push);
    return has7(hand, trump);
  }

  // The games a computer player is prepared to play with these 10 or 12 cards.
  function options(hand) {
    const list = [];
    const add = (type, red, trump, push) =>
      list.push({ level: LADDER.findIndex(l => l.type === type && l.red === red), trump, push });
    const special = plainContract(hand);
    if (special) add(special, false, null);
    const fat = hand.filter(points).length;
    for (const s of SUITS) {
      const n = bySuit(hand, s).length, red = s === 'hearts';
      const seven = wantsSeven(hand, s);
      const hundred = n >= 4 && hasPair(hand, s) && fat >= 4 && n + fat >= 9;
      if (seven) add('sedma', red, s);
      if (hundred) add('stovka', red, s);
      if (hundred && seven) add('stosedm', red, s);
      if (has7(hand, s) && n >= 7 && hand.filter(c => c.r === 'A').length >= 3) {
        const push = SUITS.find(x => x !== s && has7(hand, x) && bySuit(hand, x).some(c => c.r === 'A'));
        if (push) add('dve', red, s, push);
      }
    }
    return list;
  }

  // Whether a computer player doubles. part: 'game', 'seven' or 'two'; level: how often it was
  // doubled already. A little chance in it: they are sometimes brave and sometimes bluff.
  function wantsDouble(hand, trump, part, level, isDeclarer, random = Math.random) {
    if (trump === null) return false;
    // Flek and tutti come from the defenders, re and boty from the declarer.
    if (isDeclarer !== (level % 2 === 1)) return false;
    const trumps = bySuit(hand, trump).length;
    if (part !== 'game') {
      if (level === 0) return trumps >= 4 || (trumps === 3 && random() < .4);
      if (level === 1) return trumps >= 6 || (trumps === 5 && random() < .75) || (trumps === 4 && random() < .4);
      if (level === 2) return trumps >= 4 && random() < .6;
      return trumps >= 6 && random() < .5;
    }
    const power = trumps + hand.filter(c => c.r === 'A').length * 2 + hand.filter(c => c.r === '10').length +
      SUITS.filter(s => hasPair(hand, s)).length * 2;
    return power + random() * 3 >= [9.7, 11.6, 11, 14][level];
  }

  // Betl and durch play.
  function choosePlain(view) {
    const { me, hand, trick, declarer, contract } = view;
    const options = legal(hand, trick, null).sort((a, b) => strength(a, true) - strength(b, true));
    const low = options[0], high = options[options.length - 1];
    if (contract === 'durch') return me === declarer || !trick.length ? high : low;
    if (!trick.length) return low;
    const top = trick[winnerIndex(trick, null)];
    const under = options.filter(c => !beats(c, top.card, null));
    const declarerPlayed = trick.some(t => t.player === declarer);
    if (me === declarer) {
      if (under.length) return under[under.length - 1];
      return trick.length === 2 ? high : low;
    }
    // Defenders stay under the declarer so that the declarer keeps the trick.
    if (declarerPlayed && top.player !== declarer) return high;
    return under.length ? under[under.length - 1] : (declarerPlayed ? low : high);
  }

  function choosePlay(view) {
    const { me, hand, trick, trump, declarer, seven, played } = view;
    if (trump === null) return choosePlain(view);
    let options = legal(hand, trick, trump);
    if (view.push && me === declarer && options.length > 1) {
      const pushing = options.find(c => c.s === view.push && c.r === '7');
      if (pushing && hand.length === 2) return pushing;
      const rest = options.filter(c => !(c.r === '7' && (c.s === trump || c.s === view.push)));
      if (rest.length) options = rest;
    }
    // Keep the trump seven for the last trick when it has been announced.
    if (seven && me === declarer && options.length > 1) {
      const rest = options.filter(c => !(c.s === trump && c.r === '7'));
      if (rest.length) options = rest;
    }
    const cheap = c => points(c) * 3 + strength(c) + (c.s === trump ? 8 : 0) +
      ((c.r === 'K' || c.r === 'Q') && hasPair(hand, c.s) ? 6 : 0);
    const low = list => list.slice().sort((a, b) => cheap(a) - cheap(b))[0];

    // Now and then a player is careless and just throws the cheapest card.
    if (view.slip) return low(options);

    const queen = options.filter(c => marriage(hand, c, trump))
      .sort((a, b) => marriage(hand, b, trump) - marriage(hand, a, trump))[0];
    const gone = c => played.some(p => p.s === c.s && p.r === c.r) || hand.some(h => h.s === c.s && h.r === c.r);
    const isBoss = c => RANKS.slice(strength(c) + 1).every(r => gone({ s: c.s, r }));
    // Who has already failed to follow which suit.
    const out = (p, s) => (view.history || []).some(t => t.cards[0].card.s === s &&
      t.cards.some(x => x.player === p && x.card.s !== s));

    const rivals = me === declarer ? [0, 1, 2].filter(p => p !== me) : [declarer];
    const trumpsLeft = RANKS.some(r => !gone({ s: trump, r }));
    const canRuff = (p, s) => s !== trump && trumpsLeft && out(p, s) && !out(p, trump);
    if (!trick.length) {
      if (queen) return queen;
      const trumps = options.filter(c => c.s === trump);
      if (me === declarer) {
        // Draw the defenders' trumps while there are enough to spare.
        const theirsGone = !trumpsLeft || rivals.every(p => out(p, trump));
        if (!theirsGone && trumps.length >= (seven ? 2 : 3)) {
          const boss = trumps.find(isBoss);
          if (boss) return boss;
          if (trumps.length >= 4) return low(trumps);
        }
        const winner = options.find(c => c.s !== trump && isBoss(c) && !rivals.some(p => canRuff(p, c.s)));
        return winner || low(options);
      }
      const side = options.filter(c => c.s !== trump);
      if (!side.length) return low(options);
      // Lead where the declarer must use a trump; otherwise from the longest suit.
      const pull = s => (out(declarer, s) ? 100 : 0) + bySuit(hand, s).length * (seven ? 10 : 2);
      const forced = side.filter(c => canRuff(declarer, c.s) && !points(c));
      const winner = side.find(c => isBoss(c) && !canRuff(declarer, c.s));
      if (forced.length) return low(forced);
      if (winner && !seven) return winner;
      const best = side.slice().sort((a, b) => pull(b.s) - pull(a.s))[0].s;
      const suit = side.filter(c => c.s === best);
      return suit.find(isBoss) || low(suit);
    }

    const w = winnerIndex(trick, trump);
    const top = trick[w];
    const partnerWinning = me !== declarer && top.player !== declarer;
    if (queen && (partnerWinning || beats(queen, top.card, trump))) return queen;
    // Give points to a partner whose card is likely to hold.
    if (partnerWinning && (trick.length === 2 || (isBoss(top.card) && !canRuff(declarer, top.card.s)))) {
      const fat = options.filter(points).sort((a, b) => (a.s === trump) - (b.s === trump))[0];
      if (fat) return fat;
    }
    const winning = options.filter(c => beats(c, top.card, trump));
    if (winning.length && !partnerWinning) {
      if (trick.length === 2) {
        const fat = winning.filter(points)[0];
        return fat || low(winning);
      }
      return winning.find(isBoss) || low(winning);
    }
    if (me !== declarer && options.every(c => c.s !== trick[0].card.s)) {
      const spare = c => cheap(c) * 2 + bySuit(hand, c.s).length * 3;
      return options.slice().sort((a, b) => spare(a) - spare(b))[0];
    }
    return low(options);
  }

  // What a computer player plays after taking the talon into its twelve cards, having bid
  // level "bid". Returns null to give the game up, otherwise the game and the two cards to discard.
  function aiDeclare(hand, bid) {
    const worth = i => {
      const { type, red } = LADDER[i];
      if (type === 'dve') return red ? VALUE.dveRed : VALUE.dve;
      const base = { sedma: VALUE.game + VALUE.seven, stovka: VALUE.hundred,
        stosedm: VALUE.hundred + VALUE.seven }[type] || VALUE[type];
      return base * (red ? 2 : 1);
    };
    const mine = options(hand).filter(o => o.level >= bid).sort((a, b) => worth(b.level) - worth(a.level))[0];
    if (!mine && bid === 0) return null;
    const { type, red } = LADDER[bid];
    const seven = s => SUITS.find(x => x !== s && has7(hand, x));
    let choice = mine;
    if (!choice) {
      const trump = SUITS.filter(s => red === (s === 'hearts'))
        .sort((a, b) => bySuit(hand, b).length - bySuit(hand, a).length)
        .find(s => allowed(bid, hand, s, seven(s)));
      if (!trump && type !== 'betl' && type !== 'durch') return null;
      choice = { level: bid, trump };
    }
    const final = LADDER[choice.level].type;
    const push = choice.push || seven(choice.trump);
    const talon = final === 'betl' || final === 'durch' ? discardPlain(hand, final).cards
      : chooseTalon(hand, choice.trump, final === 'dve' ? push : null);
    return { level: choice.level, trump: choice.trump, push, talon };
  }

  const BOLD = 2;

  // "Dál je to ložené": with "leader" to lead, is the rest of the deal already certain?
  // Either the leader takes every trick left, or in betl the declarer cannot be made to take one.
  function locked(hands, leader, trump, contract, declarer) {
    if (contract === 'dve' || contract === 'dvesto') return false;
    const rank = c => strength(c, trump === null);
    const others = p => hands.filter((h, i) => i !== p).flat();
    if (contract === 'betl') {
      const rest = others(declarer);
      return leader !== declarer && hands[declarer].every(c => rest.every(o => o.s !== c.s || rank(o) > rank(c)));
    }
    if (contract === 'durch' && leader !== declarer) return false;
    const rest = others(leader);
    const boss = c => rest.every(o => o.s !== c.s || rank(o) < rank(c));
    // Enough winning trumps to draw all the others', then every side card must be a winner.
    const theirs = Math.max(...hands.filter((h, i) => i !== leader).map(h => h.filter(c => c.s === trump).length));
    return hands[leader].filter(c => c.s === trump && boss(c)).length >= theirs &&
      hands[leader].every(c => c.s === trump || boss(c));
  }

  const api = { livelyDeck, roughShuffle, SUITS, RANKS, LADDER, VALUE, strength, points, deck, beats, winnerIndex, legal, marriage,
    chooseTalon, choosePlay, betlRisk, sureTricks, discardPlain, plainContract, wantsDouble, allowed, options, aiDeclare, locked };
  if (typeof module !== 'undefined') module.exports = api; else root.Rules = api;
})(this);
