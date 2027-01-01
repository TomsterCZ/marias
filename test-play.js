// Run with node test-play.js. Reproducible deals, all three seats on autopilot.
const assert = require('node:assert/strict');
const R = require('./rules');
let seed = 47;
const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
let pack = null, games = 0;
for (let n = 0; n < 1000; n++) {
  const d = R.livelyDeck(pack, rand);
  assert.equal(new Set(d.map(c => c.s + c.r)).size, 32);
  const hands = [0,5,10].map(i => d.slice(i,i+5).concat(d.slice(i+17,i+22)));
  const bids = hands.map(h => Math.max(-1, ...R.options(h).map(o => o.level)));
  const level = Math.max(...bids), declarer = bids.indexOf(level);
  pack = d;
  if (level < 0) continue;
  const h = hands[declarer];
  h.push(...d.slice(15,17));
  const call = R.aiDeclare(h,level);
  assert(call && call.level >= level);
  const {trump, talon} = call, contract = R.LADDER[call.level].type;
  const push = ['dve','dvesto'].includes(contract) ? call.push : null;
  hands[declarer] = h.filter(c => !talon.includes(c));
  assert.equal(hands[declarer].length,10);
  assert(R.allowed(call.level,hands[declarer],trump,push));
  const played = [], history = [];
  let me = trump ? 0 : declarer;
  while (played.length < 30) {
    const trick = [];
    for (let i=0; i<3; i++) {
      const hand = hands[me];
      const card = R.choosePlay({me,hand,trick,trump,contract,push,declarer,history,played,
        seven:['sedma','stosedm'].includes(contract)});
      assert(R.legal(hand,trick,trump).includes(card));
      hand.splice(hand.indexOf(card),1);
      trick.push({player:me,card});
      played.push(card);
      me = (me+1)%3;
    }
    me = trick[R.winnerIndex(trick,trump)].player;
    history.push({cards:trick,winner:me});
  }
  pack = played.concat(talon);
  assert.equal(new Set(pack).size,32);
  games++;
}
console.log(games, 'games completed');
