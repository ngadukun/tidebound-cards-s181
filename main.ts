// Tidebound — a simultaneous-play card duel of rising tides, secret commits,
// suit counters, undertow combos and resolve gambits.
// SPDX-License-Identifier: MIT
//
// Running `node main.ts` (Node 22+, no dependencies, no network) writes:
//   <output>/index.html   — the complete playable game, one self-contained file
//   <output>/results.json — a seeded AI-vs-AI balance report
// The output directory comes from argv[2], else $MAKEFUN_OUTPUT_DIR, else ./output.
// The browser game and the balance simulation share the exact same engine:
// createEngine() below is embedded verbatim into the generated page.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/* ------------------------------------------------------------------ engine */
function createEngine() {
  "use strict";
  var SUITS = ["surge", "reef", "mist"];
  var BEATS = { surge: "reef", reef: "mist", mist: "surge" };
  var SUIT_LABEL = { surge: "Surge", reef: "Reef", mist: "Mist" };
  var SUIT_GLYPH = { surge: "≋", reef: "⬢", mist: "☁" };
  var TIDE = [2, 3, 4, 5, 4, 3]; // energy each round, then the cycle repeats
  var MAX_ROUNDS = 18;

  // dmg/guard/heal/venom/draw/drain/shatter/self are all optional effect fields.
  var CARDS = [
    { id: "spark-eel",    name: "Spark Eel",       suit: "surge", cost: 1, glyph: "ϟ", dmg: 3,
      text: "A quick bite of living current." },
    { id: "riptide",      name: "Riptide Lancer",  suit: "surge", cost: 2, glyph: "➤", dmg: 4,
      text: "It does not knock. It arrives." },
    { id: "second-wind",  name: "Second Wind",     suit: "surge", cost: 2, glyph: "↻", heal: 2, draw: 2,
      text: "Breathe in the storm; breathe out options." },
    { id: "blood-current",name: "Blood Current",   suit: "surge", cost: 3, glyph: "♥", dmg: 4, drain: 1,
      text: "The tide takes, and the tide repays." },
    { id: "maelstrom",    name: "Maelstrom Maw",   suit: "surge", cost: 4, glyph: "◎", dmg: 7,
      text: "Everything near the centre is already gone." },
    { id: "leviathan",    name: "Glass Leviathan", suit: "surge", cost: 5, glyph: "♞", dmg: 10, self: 2,
      text: "Beautiful, enormous, and sharp on both sides." },
    { id: "coral-aegis",  name: "Coral Aegis",     suit: "reef", cost: 1, glyph: "⛨", guard: 5,
      text: "A wall that grew itself." },
    { id: "stoneback",    name: "Stoneback",       suit: "reef", cost: 2, glyph: "⬢", guard: 7,
      text: "Old enough to have opinions about erosion." },
    { id: "barnacle-hex", name: "Barnacle Hex",    suit: "reef", cost: 2, glyph: "✦", venom: 3,
      text: "It clings. That is the whole curse." },
    { id: "anchorfall",   name: "Anchorfall",      suit: "reef", cost: 3, glyph: "⚓", dmg: 5, shatter: 1,
      text: "First the shield goes. Then the argument ends." },
    { id: "reef-mender",  name: "Reef Mender",     suit: "reef", cost: 3, glyph: "✚", heal: 6,
      text: "She stitches sailors and coastlines alike." },
    { id: "bastion-crab", name: "Bastion Crab",    suit: "reef", cost: 4, glyph: "♜", guard: 10, draw: 1,
      text: "A fortress with a library card." },
    { id: "veil-sting",   name: "Veil Sting",      suit: "mist", cost: 1, glyph: "†", venom: 2,
      text: "You feel it three heartbeats too late." },
    { id: "oracle-mist",  name: "Oracle Mist",     suit: "mist", cost: 1, glyph: "◐", draw: 2,
      text: "Ask the fog. It answers in cards." },
    { id: "phantom-cut",  name: "Phantom Cut",     suit: "mist", cost: 2, glyph: "✂", dmg: 4, draw: 1,
      text: "The blade was never there. The wound is." },
    { id: "mirror-squall",name: "Mirror Squall",   suit: "mist", cost: 3, glyph: "⇄", guard: 4, reflect: 1,
      text: "Throw weather at it; weather comes back." },
    { id: "mistral-siphon",name: "Mistral Siphon", suit: "mist", cost: 3, glyph: "∿", dmg: 4, drain: 1,
      text: "It drinks warmth through the fog." },
    { id: "night-tide",   name: "Night Tide",      suit: "mist", cost: 4, glyph: "☾", venom: 5, dmg: 2,
      text: "When it recedes, something stays behind. In you." }
  ];
  var BY_ID = {};
  CARDS.forEach(function (c) { BY_ID[c.id] = c; });

  var RELICS = [
    { id: "pearl-heart", name: "Heart of Pearl", glyph: "●",
      text: "+4 max HP and heal 4." },
    { id: "coral-charm", name: "Coral Charm", glyph: "⛨",
      text: "Begin with 6 shield." },
    { id: "undertow-idol", name: "Undertow Idol", glyph: "≋",
      text: "Your undertow combos hit +1 harder." },
    { id: "oracle-shell", name: "Oracle Shell", glyph: "◐",
      text: "Start with 6 cards; hand limit 6." },
    { id: "gamblers-coin", name: "Gambler's Coin", glyph: "◉",
      text: "+3 resolve for bigger gambits." },
    { id: "venom-vial", name: "Venom Vial", glyph: "†",
      text: "Your opponent begins with 2 venom." }
  ];

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(arr, rng) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }
  function buildDeck(rng, biasSuit) {
    var deck = CARDS.map(function (c) { return c.id; });
    // second copies of the cheap, flexible cards bring the deck to 24
    ["spark-eel", "coral-aegis", "veil-sting", "oracle-mist", "riptide", "stoneback"]
      .forEach(function (id) { deck.push(id); });
    if (biasSuit) {
      var suited = CARDS.filter(function (c) { return c.suit === biasSuit; });
      for (var i = 0; i < 4; i++) deck[i] = suited[Math.floor(rng() * suited.length)].id;
    }
    return shuffle(deck, rng);
  }
  function makeSide(rng, opts) {
    opts = opts || {};
    var maxHp = opts.hp || 30;
    var side = {
      hp: maxHp, maxHp: maxHp, shield: opts.shield || 0, venom: opts.venom || 0,
      resolve: 6, hand: [], deck: buildDeck(rng, opts.biasSuit || null),
      discard: [], prevSuits: [], comboBonus: 0, handLimit: 5, relic: opts.relic || null
    };
    if (side.relic === "pearl-heart") { side.maxHp += 4; side.hp += 4; }
    if (side.relic === "coral-charm") side.shield += 6;
    if (side.relic === "undertow-idol") side.comboBonus += 1;
    if (side.relic === "oracle-shell") side.handLimit = 6;
    if (side.relic === "gamblers-coin") side.resolve += 3;
    for (var i = 0; i < side.handLimit; i++) side.hand.push(side.deck.pop());
    return side;
  }
  function newGame(seed, optsA, optsB) {
    var rng = mulberry32(seed);
    var a = makeSide(rng, optsA), b = makeSide(rng, optsB);
    if (a.relic === "venom-vial") b.venom += 2;
    if (b.relic === "venom-vial") a.venom += 2;
    return { seed: seed, round: 1, sides: [a, b], over: false, winner: null,
             history: [[], []], log: [] };
  }
  function tideFor(round) { return TIDE[(round - 1) % TIDE.length]; }
  function legalMoves(state, idx) {
    var side = state.sides[idx], energy = tideFor(state.round), moves = [];
    side.hand.forEach(function (id, handIndex) {
      if (BY_ID[id].cost <= energy) moves.push({ handIndex: handIndex, cardId: id, gambit: 0 });
    });
    moves.push({ handIndex: -1, cardId: null, gambit: 0 }); // hold / pass
    return moves;
  }
  function suitOutcome(suitA, suitB) {
    if (!suitA || !suitB || suitA === suitB) return 0;
    return BEATS[suitA] === suitB ? 1 : -1;
  }
  function comboBonus(side, suit) {
    if (!suit) return 0;
    var prev = side.prevSuits;
    var bonus = 0;
    if (prev.length && prev[prev.length - 1] === suit) {
      var streak = 1;
      for (var i = prev.length - 1; i > 0 && prev[i - 1] === suit; i--) streak++;
      bonus += Math.min(streak, 3); // undertow: repeat a suit, ride it harder
    }
    if (prev.length >= 2) {
      var last2 = prev.slice(-2);
      if (last2[0] !== last2[1] && last2.indexOf(suit) === -1) bonus += 3; // trinity tide
    }
    return bonus ? bonus + side.comboBonus : 0;
  }
  function drawCards(side, rng, n) {
    for (var i = 0; i < n; i++) {
      if (!side.deck.length) {
        if (!side.discard.length) return;
        side.deck = shuffle(side.discard, rng); side.discard = [];
      }
      if (side.hand.length < 7) side.hand.push(side.deck.pop());
    }
  }
  // Resolve one simultaneous round. move = {handIndex, cardId, gambit}.
  function resolveTurn(state, moveA, moveB, rng) {
    var moves = [moveA, moveB], events = [], played = [null, null];
    var i, side, move, card;
    for (i = 0; i < 2; i++) {
      side = state.sides[i]; move = moves[i];
      move.gambit = Math.max(0, Math.min(2, move.gambit | 0, side.resolve));
      side.resolve -= move.gambit;
      if (move.cardId) {
        card = BY_ID[move.cardId]; played[i] = card;
        var at = side.hand.indexOf(move.cardId);
        if (at >= 0) side.hand.splice(at, 1);
        side.discard.push(move.cardId);
      }
    }
    var outcome = suitOutcome(played[0] && played[0].suit, played[1] && played[1].suit);
    var mult = [1, 1];
    if (outcome === 1) { mult = [1.5, 0.75]; }
    if (outcome === -1) { mult = [0.75, 1.5]; }
    var pendingDmg = [0, 0], reflect = [false, false];
    // Two phases so neither seat gains an ordering edge: first both sides'
    // guards/heals land, only then do shatters and damage resolve.
    var plans = [null, null];
    for (i = 0; i < 2; i++) {
      side = state.sides[i]; card = played[i];
      if (!card) { plans[i] = { hold: true }; continue; }
      var bonus = comboBonus(side, card.suit);
      var scale = (function (m) {
        return function (v) { return v ? Math.max(1, Math.round(v * m)) : 0; };
      })(mult[i]);
      var guard = scale(card.guard || 0), heal = scale(card.heal || 0);
      if (bonus && guard) guard += bonus;
      if (bonus && heal && !card.dmg) heal += bonus;
      var dmg = scale(card.dmg || 0);
      if (bonus && dmg) dmg += bonus;
      plans[i] = { card: card, bonus: bonus, guard: guard, heal: heal, dmg: dmg,
                   venom: scale(card.venom || 0), gambitBonus: 0 };
    }
    for (i = 0; i < 2; i++) { // phase 1: brace and mend
      side = state.sides[i];
      if (plans[i].hold) { side.shield += 2; continue; }
      if (plans[i].guard) side.shield += plans[i].guard;
      if (plans[i].heal) side.hp = Math.min(side.maxHp, side.hp + plans[i].heal);
      if (plans[i].card.reflect) reflect[i] = true;
    }
    for (i = 0; i < 2; i++) { // phase 2: shatter, strike, venom, gambits
      side = state.sides[i]; card = played[i];
      var foe = state.sides[1 - i];
      if (plans[i].hold) { drawCards(side, rng, 1);
        events.push({ side: i, kind: "hold", text: "holds and braces (+2 shield, draw 1)" });
        continue; }
      if (card.shatter && foe.shield > 0) {
        events.push({ side: i, kind: "shatter", text: "shatters " + foe.shield + " shield" });
        foe.shield = 0;
      }
      if (moves[i].gambit > 0) {
        var myOutcome = i === 0 ? outcome : -outcome;
        if (myOutcome === 1) { plans[i].gambitBonus = moves[i].gambit * 2; side.resolve += 1; }
        else if (myOutcome === -1) { pendingDmg[i] += moves[i].gambit; }
        else { side.resolve += moves[i].gambit; } // tied suits refund the stake
      }
      pendingDmg[1 - i] += plans[i].dmg + plans[i].gambitBonus;
      if (plans[i].venom) foe.venom += plans[i].venom;
      if (card.drain && plans[i].dmg)
        side.hp = Math.min(side.maxHp, side.hp + Math.floor(plans[i].dmg / 2));
      if (card.self) pendingDmg[i] += card.self;
      if (card.draw) drawCards(side, rng, card.draw);
      events.push({ side: i, kind: "play", cardId: card.id, suit: card.suit,
        text: "plays " + card.name +
          (plans[i].bonus ? " (combo +" + plans[i].bonus + ")" : "") +
          (plans[i].gambitBonus ? " (gambit +" + plans[i].gambitBonus + ")" : "") });
      side.prevSuits.push(card.suit);
      state.history[i].push(card.suit);
    }
    for (i = 0; i < 2; i++) {
      side = state.sides[i];
      var raw = pendingDmg[i];
      if (raw > 0) {
        var absorbed = Math.min(side.shield, raw);
        side.shield -= absorbed;
        side.hp -= (raw - absorbed);
        events.push({ side: i, kind: "damage",
          text: "takes " + (raw - absorbed) + " damage" +
                (absorbed ? " (" + absorbed + " blocked)" : "") });
        if (reflect[i] && raw - absorbed > 0) {
          var back = Math.floor((raw - absorbed) / 2);
          if (back > 0) { state.sides[1 - i].hp -= back;
            events.push({ side: 1 - i, kind: "reflect", text: "is cut by the mirror for " + back }); }
        }
      }
    }
    for (i = 0; i < 2; i++) { // venom ticks, then decays
      side = state.sides[i];
      if (side.venom > 0) {
        side.hp -= side.venom;
        events.push({ side: i, kind: "venom", text: "venom bites for " + side.venom });
        side.venom = Math.max(0, side.venom - 1);
      }
      side.resolve = Math.min(8, side.resolve + 1);
      drawCards(side, rng, Math.max(0, side.handLimit - side.hand.length));
    }
    state.round++;
    var a = state.sides[0], b = state.sides[1];
    if (a.hp <= 0 || b.hp <= 0 || state.round > MAX_ROUNDS) {
      state.over = true;
      state.winner = a.hp === b.hp ? -1 : (a.hp > b.hp ? 0 : 1);
      if (a.hp <= 0 && b.hp > 0) state.winner = 1;
      if (b.hp <= 0 && a.hp > 0) state.winner = 0;
    }
    return { events: events, outcome: outcome, played: [played[0] && played[0].id, played[1] && played[1].id] };
  }

  /* ------------------------------------------------------------- AI brains */
  function cardValue(state, idx, card, foeSuitDist, level) {
    var side = state.sides[idx], foe = state.sides[1 - idx];
    var roundsLeft = Math.max(1, MAX_ROUNDS - state.round + 1);
    var expectedMult = 0;
    SUITS.forEach(function (s) {
      var o = suitOutcome(card.suit, s);
      expectedMult += (foeSuitDist[s] || 0) * (o === 1 ? 1.5 : o === -1 ? 0.75 : 1);
    });
    var hurt = 1 - side.hp / side.maxHp;
    var v = 0;
    v += (card.dmg || 0) * expectedMult * 1.05;
    if ((card.dmg || 0) * 1.5 >= foe.hp + foe.shield) v += 6;      // lethal scent
    v += (card.guard || 0) * expectedMult * (0.62 + hurt * 0.5);
    v += Math.min(card.heal || 0, side.maxHp - side.hp) * expectedMult * (0.65 + hurt * 0.65);
    v += (card.venom || 0) * expectedMult * Math.min(2.4, roundsLeft * 0.3);
    v += (card.draw || 0) * 2.1;
    v += (card.drain || 0) * (card.dmg || 0) * 0.35;
    if (card.shatter) v += Math.min(foe.shield, 8) * 0.8;
    if (card.reflect) v += 2.2;
    v -= (card.self || 0) * 1.1;
    v += comboBonus(side, card.suit) * 1.05;
    v += card.cost * 0.35; // unspent tide is wasted tide
    if (level === "hard") {
      // survival instinct: when hurt, defence and healing outrank greed;
      // when the foe is venomed, stall cards gain real value.
      if (side.hp <= 10) v += ((card.guard || 0) + (card.heal || 0)) * 0.45;
      if (foe.venom >= 3) v += ((card.guard || 0) * 0.3) + ((card.draw || 0) * 0.8);
      if (side.venom >= 3 && card.heal) v += 2;
    }
    return v;
  }
  function foeDistribution(state, idx, level) {
    var dist = { surge: 1 / 3, reef: 1 / 3, mist: 1 / 3 };
    if (level === "easy") return dist;
    var foe = state.sides[1 - idx], hist = state.history[1 - idx];
    if (level === "normal") {
      if (foe.prevSuits.length) { // expect the undertow repeat
        var last = foe.prevSuits[foe.prevSuits.length - 1];
        SUITS.forEach(function (s) { dist[s] = s === last ? 0.44 : 0.28; });
      }
      return dist;
    }
    // hard: recency-weighted history, undertow-repeat bias, and it expects the
    // foe to counter its own last suit — so it counters the counter.
    var counts = { surge: 0.6, reef: 0.6, mist: 0.6 };
    hist.forEach(function (s, i) { counts[s] += 0.5 + i * 0.45; });
    if (foe.prevSuits.length) counts[foe.prevSuits[foe.prevSuits.length - 1]] += 2;
    var mine = state.sides[idx].prevSuits;
    if (mine.length) {
      var myLast = mine[mine.length - 1];
      SUITS.forEach(function (s) { if (BEATS[s] === myLast) counts[s] += 2.5; });
    }
    var total = counts.surge + counts.reef + counts.mist;
    SUITS.forEach(function (s) { dist[s] = counts[s] / total; });
    return dist;
  }
  function chooseAI(state, idx, level, rng) {
    var side = state.sides[idx];
    var dist = foeDistribution(state, idx, level);
    var noise = level === "easy" ? 8 : level === "normal" ? 3.2 : 0.1;
    var best = null, bestScore = -Infinity;
    legalMoves(state, idx).forEach(function (move) {
      var base = move.cardId ? cardValue(state, idx, BY_ID[move.cardId], dist, level) : 2.4;
      var maxGambit = level === "easy" ? 0 : Math.min(2, side.resolve);
      for (var g = 0; g <= maxGambit; g++) {
        var score = base + rng() * noise;
        if (g > 0 && move.cardId) {
          var suit = BY_ID[move.cardId].suit;
          var pWin = dist[BEATS[suit]] || 0;
          var pLose = 0;
          SUITS.forEach(function (s) { if (BEATS[s] === suit) pLose = dist[s]; });
          score += g * (pWin * 2.1 - pLose * 1.15); // expected gambit value
          if (level === "normal") score -= g * 0.25; // normal AI is a little timid
        }
        if (score > bestScore) { bestScore = score; best = { handIndex: move.handIndex, cardId: move.cardId, gambit: g }; }
      }
    });
    return best;
  }
  function simulateMatch(seed, levelA, levelB, optsA, optsB) {
    var state = newGame(seed, optsA, optsB);
    // independent streams per side, so neither captain inherits a luckier sequence
    var rng = mulberry32(seed ^ 0x9E3779B9);
    var rngA = mulberry32(seed ^ 0x85EBCA6B);
    var rngB = mulberry32(seed ^ 0x27D4EB2F);
    var picks = {};
    var guard = 0;
    while (!state.over && guard++ < 40) {
      var ma = chooseAI(state, 0, levelA, rngA);
      var mb = chooseAI(state, 1, levelB, rngB);
      if (ma.cardId) picks[ma.cardId] = (picks[ma.cardId] || 0) + 1;
      if (mb.cardId) picks[mb.cardId] = (picks[mb.cardId] || 0) + 1;
      resolveTurn(state, ma, mb, rng);
    }
    return { winner: state.winner, rounds: Math.min(state.round - 1, MAX_ROUNDS),
             hp: [state.sides[0].hp, state.sides[1].hp], picks: picks };
  }
  return { SUITS: SUITS, BEATS: BEATS, SUIT_LABEL: SUIT_LABEL, SUIT_GLYPH: SUIT_GLYPH,
           TIDE: TIDE, MAX_ROUNDS: MAX_ROUNDS, CARDS: CARDS, BY_ID: BY_ID, RELICS: RELICS,
           mulberry32: mulberry32, newGame: newGame, tideFor: tideFor,
           legalMoves: legalMoves, suitOutcome: suitOutcome, comboBonus: comboBonus,
           resolveTurn: resolveTurn, chooseAI: chooseAI, simulateMatch: simulateMatch };
}

/* ------------------------------------------------------- balance simulation */
const ENGINE = createEngine();
function runMatchup(label, levelA, levelB, matches, seedBase) {
  let aWins = 0, bWins = 0, draws = 0, rounds = 0;
  const picks = {};
  for (let i = 0; i < matches; i++) {
    const r = ENGINE.simulateMatch(seedBase + i * 7919, levelA, levelB);
    if (r.winner === 0) aWins++; else if (r.winner === 1) bWins++; else draws++;
    rounds += r.rounds;
    for (const id of Object.keys(r.picks)) picks[id] = (picks[id] || 0) + r.picks[id];
  }
  const pct = (n) => Math.round((n / matches) * 1000) / 10;
  return { label, levelA, levelB, matches, aWins, bWins, draws,
           aWinPct: pct(aWins), bWinPct: pct(bWins), drawPct: pct(draws),
           avgRounds: Math.round((rounds / matches) * 100) / 100, picks };
}
function balanceReport() {
  const matchups = [
    runMatchup("mirror-normal", "normal", "normal", 2500, 1103515245),
    runMatchup("mirror-hard", "hard", "hard", 2500, 123456789),
    runMatchup("easy-vs-normal", "easy", "normal", 1200, 987654321),
    runMatchup("normal-vs-hard", "normal", "hard", 1200, 555555555),
    runMatchup("easy-vs-hard", "easy", "hard", 1200, 246813579)
  ];
  const totalPicks = {};
  let total = 0;
  for (const m of matchups) for (const id of Object.keys(m.picks)) {
    totalPicks[id] = (totalPicks[id] || 0) + m.picks[id]; total += m.picks[id];
  }
  const cardPickPct = {};
  for (const c of ENGINE.CARDS) {
    cardPickPct[c.id] = Math.round(((totalPicks[c.id] || 0) / total) * 1000) / 10;
  }
  for (const m of matchups) delete m.picks;
  return {
    game: "Tidebound",
    version: "1.0.0",
    method: "Seeded AI-vs-AI simulation using the identical engine embedded in index.html; " +
            "simultaneous commits, no first-player advantage by construction.",
    totalMatches: matchups.reduce((s, m) => s + m.matches, 0),
    matchups,
    cardPickPct,
    reading: "Mirror matches should sit near 50/50 with a small draw rate; " +
             "each difficulty step should win clearly more than the one below it, " +
             "so a human who learns suit counters and gambit timing can climb."
  };
}

/* ----------------------------------------------------------------- browser */
function uiMain() {
  "use strict";
  var E = ENGINE, B = BALANCE;
  var app = document.getElementById("app");
  var soundOn = true;
  try { soundOn = localStorage.getItem("tidebound-sound") !== "off"; } catch (e) {}
  var audioCtx = null;
  function beep(freq, dur, type) {
    if (!soundOn) return;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      var o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = type || "sine"; o.frequency.value = freq;
      g.gain.setValueAtTime(0.12, audioCtx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + (dur || 0.15));
      o.connect(g); g.connect(audioCtx.destination);
      o.start(); o.stop(audioCtx.currentTime + (dur || 0.15));
    } catch (e) {}
  }
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;"); }
  function el(html) { var d = document.createElement("div"); d.innerHTML = html; return d; }

  var CAMPAIGN = [
    { name: "Pell the Net-Mender", title: "Harbour of Small Hours", hp: 28, bias: "reef", level: "easy",
      shield: 0, note: "She guards first and asks questions later. Surge breaks Reef." },
    { name: "Sister Vex", title: "The Fog Chapel", hp: 30, bias: "mist", level: "easy",
      shield: 2, note: "Venom and vanishing. Reef outlasts Mist." },
    { name: "Captain Brinejaw", title: "Gullmarket Pier", hp: 32, bias: "surge", level: "normal",
      shield: 0, note: "All teeth and current. Mist swallows Surge." },
    { name: "The Cartographer", title: "Charts of Drowned Roads", hp: 32, bias: null, level: "normal",
      shield: 4, note: "She has mapped your habits. Vary your suits." },
    { name: "Mother Anchor", title: "The Sunken Bell", hp: 36, bias: "reef", level: "normal",
      shield: 6, note: "A wall with a heartbeat. Shatter her, then strike." },
    { name: "The Glass Admiral", title: "Fleet of Mirrors", hp: 34, bias: "mist", level: "hard",
      shield: 2, note: "He reads your history like a tide table." },
    { name: "Queen Undertow", title: "Court of the Deep Current", hp: 38, bias: "surge", level: "hard",
      shield: 4, note: "She rides one suit until it drowns you. Counter the streak." },
    { name: "The Drowning Ledger", title: "Where Debts Come Due", hp: 42, bias: null, level: "hard",
      shield: 8, note: "Every gambit you ever made, itemised. Settle up." }
  ];
  function progress() {
    try { return JSON.parse(localStorage.getItem("tidebound-progress") || "{}"); }
    catch (e) { return {}; }
  }
  function saveProgress(p) { try { localStorage.setItem("tidebound-progress", JSON.stringify(p)); } catch (e) {} }

  function cardHTML(card, opts) {
    opts = opts || {};
    var fx = [];
    if (card.dmg) fx.push(card.dmg + " dmg");
    if (card.guard) fx.push(card.guard + " shield");
    if (card.heal) fx.push("heal " + card.heal);
    if (card.venom) fx.push(card.venom + " venom");
    if (card.draw) fx.push("draw " + card.draw);
    if (card.drain) fx.push("drain");
    if (card.shatter) fx.push("shatter");
    if (card.reflect) fx.push("reflect");
    if (card.self) fx.push("self " + card.self);
    return '<div class="card suit-' + card.suit + (opts.cls ? " " + opts.cls : "") + '"' +
      (opts.attrs || "") + ' role="button" tabindex="0" aria-label="' + esc(card.name) + '">' +
      '<div class="card-top"><span class="cost" title="Tide cost">' + card.cost + '</span>' +
      '<span class="suit-tag">' + E.SUIT_GLYPH[card.suit] + " " + E.SUIT_LABEL[card.suit] + "</span></div>" +
      '<div class="glyph">' + card.glyph + "</div>" +
      '<div class="card-name">' + esc(card.name) + "</div>" +
      '<div class="fx">' + fx.join(" · ") + "</div>" +
      '<div class="flavour">' + esc(card.text) + "</div></div>";
  }
  function shell(title, body) {
    app.innerHTML =
      '<header class="topbar"><a class="brand" href="#menu">≋ TIDEBOUND</a>' +
      '<nav><a href="#play">Quick Duel</a><a href="#campaign">Campaign</a>' +
      '<a href="#codex">Codex</a><a href="#rules">Rules</a><a href="#stats">Balance</a></nav>' +
      '<button id="soundBtn" class="ghost" aria-label="Toggle sound">' +
      (soundOn ? "♪ on" : "♪ off") + "</button></header>" +
      '<main><h1 class="page-title">' + esc(title) + "</h1>" + body + "</main>" +
      '<footer>Simultaneous commits · suit counters · undertow combos · resolve gambits. ' +
      "Keys: 1–7 select · G gambit · Enter commit · M mute · Esc menu.</footer>";
    document.getElementById("soundBtn").onclick = function () {
      soundOn = !soundOn;
      try { localStorage.setItem("tidebound-sound", soundOn ? "on" : "off"); } catch (e) {}
      route();
    };
  }

  function viewMenu() {
    var p = progress();
    var cleared = CAMPAIGN.filter(function (_, i) { return p["stage" + i]; }).length;
    shell("Tidebound", 
      '<section class="hero"><div class="waves" aria-hidden="true"><span></span><span></span><span></span></div>' +
      "<p class='tagline'>A card duel where both captains commit in secret, the tide sets the budget, " +
      "and every suit is a wager on what the other hand is hiding.</p>" +
      '<div class="hero-btns"><a class="btn big" href="#play">⚔ Quick Duel</a>' +
      '<a class="btn big alt" href="#campaign">☾ Campaign (' + cleared + "/" + CAMPAIGN.length + ')</a></div>' +
      '<div class="triad">' +
      '<div class="tri suit-surge"><b>≋ Surge</b><span>breaks Reef</span></div>' +
      '<div class="tri suit-reef"><b>⬢ Reef</b><span>outlasts Mist</span></div>' +
      '<div class="tri suit-mist"><b>☁ Mist</b><span>swallows Surge</span></div></div>' +
      '<div class="steps">' +
      "<div><b>1 · Draft a relic</b><p>Pick one of three boons before the duel. It bends your whole game plan.</p></div>" +
      "<div><b>2 · Commit in secret</b><p>Choose a card the tide can afford, stake resolve on a gambit, reveal together.</p></div>" +
      "<div><b>3 · Ride the undertow</b><p>Repeat a suit to combo, or complete all three for a Trinity Tide. Venom, shields and mirrors do the rest.</p></div>" +
      "</div></section>");
  }

  function viewRules() {
    shell("How to play",
      '<section class="panel prose">' +
      "<h2>The duel</h2><p>You and your opponent each hold 5 cards from a 24-card deck and start at 30 HP " +
      "(campaign captains vary). A duel lasts at most " + E.MAX_ROUNDS + " rounds; reduce the other captain " +
      "to 0 HP, or finish with more HP when the tide runs out.</p>" +
      "<h2>The tide</h2><p>Each round the tide grants energy: " + E.TIDE.join(" → ") +
      ", then repeats. A card may only be committed if its cost fits this round's tide. " +
      "Unspent tide is lost — plan around the 5-tide crest.</p>" +
      "<h2>Secret commits &amp; suit counters</h2><p>Both sides choose simultaneously. " +
      "<b>Surge breaks Reef, Reef outlasts Mist, Mist swallows Surge.</b> The winning suit's effects are " +
      "amplified ×1.5; the losing suit is damped to ×0.75. Same suit: no modifier. " +
      "Holding (passing) grants +2 shield and draws a card.</p>" +
      "<h2>Resolve gambits</h2><p>Stake 0–2 resolve on your commit. Win the suit clash and the stake " +
      "returns as +2 damage per point (plus 1 resolve back). Lose the clash and the stake wounds you. " +
      "Tie and it is refunded. Resolve regains 1 each round, up to 8.</p>" +
      "<h2>Combos</h2><p><b>Undertow:</b> playing the same suit as last round adds +1/+2/+3 to your main " +
      "effect as the streak grows — but a predictable streak is easy to counter. " +
      "<b>Trinity Tide:</b> complete all three suits across three rounds for +3.</p>" +
      "<h2>Venom, shield, shatter, mirror</h2><p>Shield absorbs damage before HP. Venom bites for its " +
      "stack at round's end, then decays by 1. Shatter deletes the foe's shield before damage lands. " +
      "Mirror Squall reflects half the HP damage it lets through. Drain heals for half the damage dealt.</p>" +
      "<h2>Difficulty</h2><p><b>Easy</b> plays loose and never gambits. <b>Normal</b> expects your undertow " +
      "repeat and gambits timidly. <b>Hard</b> reads your whole suit history, prices every gambit, and " +
      "smells lethal. The Balance page shows the seeded simulation behind those claims.</p></section>");
  }

  function viewCodex() {
    var filter = (location.hash.split("suit=")[1] || "all").split("&")[0];
    var cards = E.CARDS.filter(function (c) { return filter === "all" || c.suit === filter; });
    shell("Card Codex",
      '<div class="filters">' + ["all", "surge", "reef", "mist"].map(function (s) {
        return '<a class="chip' + (filter === s ? " on" : "") + '" href="#codex?suit=' + s + '">' +
          (s === "all" ? "All 18" : E.SUIT_GLYPH[s] + " " + E.SUIT_LABEL[s]) + "</a>";
      }).join("") + "</div>" +
      '<section class="grid">' + cards.map(function (c) { return cardHTML(c); }).join("") + "</section>" +
      '<h2 class="sub">Relics — draft one before every duel</h2><section class="grid small">' +
      E.RELICS.map(function (r) {
        return '<div class="relic"><div class="glyph">' + r.glyph + "</div><b>" + esc(r.name) +
          "</b><p>" + esc(r.text) + "</p></div>";
      }).join("") + "</section>");
  }

  function viewStats() {
    var rows = B.matchups.map(function (m) {
      return "<tr><td>" + esc(m.label) + "</td><td>" + m.matches + "</td><td>" + m.aWinPct +
        "%</td><td>" + m.drawPct + "%</td><td>" + m.bWinPct + "%</td><td>" + m.avgRounds + "</td></tr>";
    }).join("");
    var picks = E.CARDS.slice().sort(function (x, y) {
      return (B.cardPickPct[y.id] || 0) - (B.cardPickPct[x.id] || 0);
    }).map(function (c) {
      var pct = B.cardPickPct[c.id] || 0;
      return '<div class="bar-row"><span>' + esc(c.name) + '</span><div class="bar suit-' + c.suit +
        '"><i style="width:' + Math.min(100, pct * 6) + '%"></i></div><b>' + pct + "%</b></div>";
    }).join("");
    shell("Balance report",
      '<section class="panel"><p>' + esc(B.method) + "</p><p><b>" + B.totalMatches +
      " seeded matches</b> were simulated with this exact engine when the page was generated. " +
      esc(B.reading) + "</p>" +
      "<table><thead><tr><th>Matchup (A vs B)</th><th>Matches</th><th>A wins</th><th>Draws</th>" +
      "<th>B wins</th><th>Avg rounds</th></tr></thead><tbody>" + rows + "</tbody></table>" +
      "<h2 class='sub'>How often each card is committed</h2>" + picks + "</section>");
  }

  function viewCampaign() {
    var p = progress();
    var cards = CAMPAIGN.map(function (c, i) {
      var unlocked = i === 0 || p["stage" + (i - 1)];
      var done = p["stage" + i];
      return '<div class="stage' + (unlocked ? "" : " locked") + '">' +
        '<div class="stage-no">' + (i + 1) + "</div><div><b>" + esc(c.name) + "</b>" +
        '<div class="stage-title">' + esc(c.title) + " · " + c.hp + " HP · " + c.level +
        (c.bias ? " · favours " + E.SUIT_LABEL[c.bias] : " · no suit bias") + "</div>" +
        "<p>" + esc(c.note) + "</p>" +
        (unlocked
          ? '<a class="btn" href="#play?stage=' + i + '">' + (done ? "↻ Rematch" : "⚔ Challenge") + "</a>" +
            (done ? ' <span class="cleared">★ cleared</span>' : "")
          : '<span class="lock">🔒 Clear the previous captain</span>') +
        "</div></div>";
    }).join("");
    shell("Campaign — The Drowning Ledger",
      "<p class='lede'>Eight captains between you and the ledger that lists every debt the sea is owed. " +
      "Progress is kept in this browser.</p><section class='stages'>" + cards + "</section>");
  }

  /* -------------------------------------------------------------- the duel */
  var duel = null;
  function parseParams() {
    var out = {}, q = location.hash.split("?")[1] || "";
    q.split("&").forEach(function (kv) {
      var p = kv.split("="); if (p[0]) out[p[0]] = decodeURIComponent(p[1] || "");
    });
    return out;
  }
  function viewPlay() {
    var params = parseParams();
    var stage = params.stage !== undefined ? Math.max(0, Math.min(CAMPAIGN.length - 1, +params.stage || 0)) : null;
    var level = ["easy", "normal", "hard"].indexOf(params.diff) >= 0 ? params.diff : "normal";
    var seed = params.seed ? (+params.seed >>> 0) : Math.floor(Math.random() * 1e9);
    duel = { stage: stage, level: stage !== null ? CAMPAIGN[stage].level : level,
             seed: seed, phase: "draft", selected: -1, gambit: 0, log: [], lastReveal: null };
    var rng = E.mulberry32(seed ^ 0x51AB);
    var pool = E.RELICS.slice(), offers = [];
    while (offers.length < 3) offers.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
    duel.offers = offers;
    renderDuel();
  }
  function foeOpts() {
    if (duel.stage === null) return {};
    var c = CAMPAIGN[duel.stage];
    return { hp: c.hp, shield: c.shield, biasSuit: c.bias };
  }
  function foeName() { return duel.stage === null ? "The Tide AI (" + duel.level + ")" : CAMPAIGN[duel.stage].name; }
  function startDuel(relicId) {
    duel.state = E.newGame(duel.seed, { relic: relicId }, foeOpts());
    duel.rng = E.mulberry32(duel.seed ^ 0x77CD);
    duel.phase = "play"; duel.selected = -1; duel.gambit = 0; duel.lastReveal = null;
    duel.log = ["The tide comes in. Round 1 — commit in secret."];
    beep(392, 0.18, "triangle");
    renderDuel();
  }
  function sidePanel(label, side, isFoe) {
    var hpPct = Math.max(0, Math.round((side.hp / side.maxHp) * 100));
    return '<div class="side' + (isFoe ? " foe" : " you") + '"><div class="side-head"><b>' + esc(label) +
      '</b><span class="hp-num">' + Math.max(0, side.hp) + "/" + side.maxHp + " HP</span></div>" +
      '<div class="hpbar"><i style="width:' + hpPct + '%"></i></div>' +
      '<div class="stats"><span title="Shield">⛨ ' + side.shield + '</span><span title="Venom">† ' +
      side.venom + '</span><span title="Resolve">◉ ' + side.resolve + '</span><span title="Cards in hand">🂠 ' +
      side.hand.length + '</span><span title="Deck">▤ ' + side.deck.length + "</span></div>" +
      '<div class="history">' + side.prevSuits.slice(-6).map(function (s) {
        return '<i class="pip suit-' + s + '" title="' + E.SUIT_LABEL[s] + '">' + E.SUIT_GLYPH[s] + "</i>";
      }).join("") + "</div></div>";
  }
  function renderDuel() {
    var head = duel.stage === null
      ? "Quick Duel — " + duel.level
      : "Stage " + (duel.stage + 1) + ": " + CAMPAIGN[duel.stage].name;
    if (duel.phase === "draft") {
      shell(head,
        '<section class="panel center"><h2>Draft a relic</h2><p class="lede">Seed ' + duel.seed +
        " · opponent: " + esc(foeName()) + ". Choose one boon; the other two sink.</p>" +
        '<div class="grid small">' + duel.offers.map(function (r, i) {
          return '<button class="relic pick" data-relic="' + r.id + '"><div class="glyph">' + r.glyph +
            "</div><b>" + esc(r.name) + "</b><p>" + esc(r.text) + "</p><span class='key'>" + (i + 1) + "</span></button>";
        }).join("") + "</div>" +
        (duel.stage === null
          ? '<div class="diff-row">' + ["easy", "normal", "hard"].map(function (d) {
              return '<a class="chip' + (duel.level === d ? " on" : "") + '" href="#play?diff=' + d +
                "&seed=" + duel.seed + '">' + d + "</a>";
            }).join("") + '<a class="chip" href="#play?diff=' + duel.level + '">↻ new seed</a></div>'
          : "") + "</section>");
      Array.prototype.forEach.call(document.querySelectorAll("[data-relic]"), function (b) {
        b.onclick = function () { startDuel(b.getAttribute("data-relic")); };
      });
      return;
    }
    var st = duel.state, you = st.sides[0], foe = st.sides[1];
    var tide = E.tideFor(Math.min(st.round, E.MAX_ROUNDS));
    var reveal = "";
    if (duel.lastReveal) {
      var r = duel.lastReveal;
      reveal = '<div class="reveal">' +
        (r.played[1] ? cardHTML(E.BY_ID[r.played[1]], { cls: "mini" }) : '<div class="card mini hold">holds</div>') +
        '<div class="vs">' + (r.outcome === 1 ? "your suit wins ×1.5" :
          r.outcome === -1 ? "foe suit wins ×1.5" : "suits tie") + "</div>" +
        (r.played[0] ? cardHTML(E.BY_ID[r.played[0]], { cls: "mini" }) : '<div class="card mini hold">you hold</div>') +
        "</div>";
    }
    var hand = you.hand.map(function (id, i) {
      var c = E.BY_ID[id], afford = c.cost <= tide;
      return cardHTML(c, { cls: (afford ? "playable" : "unaffordable") +
          (duel.selected === i ? " selected" : ""),
        attrs: ' data-hand="' + i + '"' });
    }).join("");
    var over = st.over;
    var banner = "";
    if (over) {
      var won = st.winner === 0, drew = st.winner === -1;
      banner = '<div class="banner ' + (won ? "win" : drew ? "draw" : "lose") + '">' +
        (won ? "★ Victory — the tide keeps your name." : drew ? "A drowned draw. Both ledgers balance." :
         "Defeat — the ledger adds a line.") +
        '<div class="hero-btns">' +
        (duel.stage !== null && won && duel.stage < CAMPAIGN.length - 1
          ? '<a class="btn" href="#play?stage=' + (duel.stage + 1) + '">Next captain →</a>' : "") +
        '<a class="btn" href="#play?' + (duel.stage !== null ? "stage=" + duel.stage : "diff=" + duel.level) +
        '">↻ Rematch</a><a class="btn alt" href="' + (duel.stage !== null ? "#campaign" : "#menu") + '">Back</a></div></div>';
    }
    shell(head,
      '<section class="board">' + sidePanel(foeName(), foe, true) + reveal +
      '<div class="tidebar"><span>Round ' + Math.min(st.round, E.MAX_ROUNDS) + "/" + E.MAX_ROUNDS +
      '</span><span class="tide-pips">' + [1, 2, 3, 4, 5].map(function (n) {
        return '<i class="' + (n <= tide ? "on" : "") + '"></i>';
      }).join("") + "</span><b>Tide " + tide + "</b>" +
      '<span class="forecast" title="Upcoming tide">next ' +
      [1, 2, 3].map(function (k) { return E.tideFor(st.round + k); }).join(" → ") + "</span>" +
      (foe.prevSuits.length >= 2
        ? '<span class="forecast">foe leans ' + E.SUIT_LABEL[foe.prevSuits[foe.prevSuits.length - 1]] +
          " — counter it with " + E.SUIT_LABEL[E.SUITS.filter(function (s) {
            return E.BEATS[s] === foe.prevSuits[foe.prevSuits.length - 1];
          })[0]] + "</span>"
        : "") +
      "<span class='seed'>seed " + duel.seed + "</span></div>" +
      sidePanel("You", you, false) + banner +
      (over ? "" :
        '<div class="hand">' + hand + "</div>" +
        '<div class="controls"><div class="gambit"><span>Gambit ◉</span>' + [0, 1, 2].map(function (g) {
          return '<button class="chip' + (duel.gambit === g ? " on" : "") + '" data-gambit="' + g +
            '"' + (g > you.resolve ? " disabled" : "") + ">" + g + "</button>";
        }).join("") + "</div>" +
        '<button id="holdBtn" class="btn alt">Hold (+2 ⛨, draw)</button>' +
        '<button id="commitBtn" class="btn big" ' + (duel.selected < 0 ? "disabled" : "") +
        ">Commit in secret ⚔</button></div>") +
      '<ol class="log">' + duel.log.slice(-8).reverse().map(function (l) {
        return "<li>" + esc(l) + "</li>";
      }).join("") + "</ol></section>");
    Array.prototype.forEach.call(document.querySelectorAll("[data-hand]"), function (node) {
      node.onclick = function () { selectCard(+node.getAttribute("data-hand")); };
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-gambit]"), function (node) {
      node.onclick = function () { duel.gambit = +node.getAttribute("data-gambit"); beep(520, 0.06); renderDuel(); };
    });
    var commit = document.getElementById("commitBtn");
    if (commit) commit.onclick = function () { commitMove(false); };
    var hold = document.getElementById("holdBtn");
    if (hold) hold.onclick = function () { commitMove(true); };
  }
  function selectCard(i) {
    if (!duel || duel.phase !== "play" || duel.state.over) return;
    var c = E.BY_ID[duel.state.sides[0].hand[i]];
    if (!c || c.cost > E.tideFor(duel.state.round)) { beep(160, 0.12, "square"); return; }
    duel.selected = duel.selected === i ? -1 : i;
    beep(660, 0.06);
    renderDuel();
  }
  function commitMove(hold) {
    if (!duel || duel.phase !== "play" || duel.state.over) return;
    var st = duel.state;
    var mine = hold ? { handIndex: -1, cardId: null, gambit: 0 }
      : { handIndex: duel.selected, cardId: st.sides[0].hand[duel.selected], gambit: duel.gambit };
    if (!hold && !mine.cardId) return;
    var theirs = E.chooseAI(st, 1, duel.level, duel.rng);
    var result = E.resolveTurn(st, mine, theirs, duel.rng);
    duel.lastReveal = result;
    result.events.forEach(function (ev) {
      duel.log.push((ev.side === 0 ? "You " : foeName() + " ") + ev.text + ".");
    });
    duel.selected = -1; duel.gambit = 0;
    beep(result.outcome === 1 ? 880 : result.outcome === -1 ? 220 : 440, 0.16, "triangle");
    if (st.over) {
      if (st.winner === 0) {
        beep(1046, 0.3, "triangle");
        if (duel.stage !== null) { var p = progress(); p["stage" + duel.stage] = true; saveProgress(p); }
      } else if (st.winner === 1) beep(147, 0.35, "sawtooth");
    }
    renderDuel();
  }

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") { location.hash = "#menu"; return; }
    if (e.key === "m" || e.key === "M") {
      soundOn = !soundOn;
      try { localStorage.setItem("tidebound-sound", soundOn ? "on" : "off"); } catch (err) {}
      route(); return;
    }
    if (!duel || location.hash.indexOf("#play") !== 0) return;
    if (duel.phase === "draft") {
      var n = +e.key;
      if (n >= 1 && n <= 3 && duel.offers[n - 1]) startDuel(duel.offers[n - 1].id);
      return;
    }
    if (e.key >= "1" && e.key <= "7") selectCard(+e.key - 1);
    else if (e.key === "g" || e.key === "G") {
      duel.gambit = (duel.gambit + 1) % 3;
      if (duel.gambit > duel.state.sides[0].resolve) duel.gambit = 0;
      renderDuel();
    } else if (e.key === "Enter") commitMove(duel.selected < 0);
  });

  function route() {
    var h = location.hash || "#menu";
    if (h.indexOf("#play") === 0) viewPlay();
    else if (h.indexOf("#campaign") === 0) viewCampaign();
    else if (h.indexOf("#codex") === 0) viewCodex();
    else if (h.indexOf("#rules") === 0) viewRules();
    else if (h.indexOf("#stats") === 0) viewStats();
    else viewMenu();
    window.scrollTo(0, 0);
  }
  window.addEventListener("hashchange", route);
  route();
}

/* -------------------------------------------------------------------- page */
const CSS = `
:root{--bg:#04121e;--panel:#0a2233;--panel2:#0e2c42;--ink:#e8f4f8;--muted:#9fc3d4;
--surge:#ffb347;--reef:#3fd68f;--mist:#b18cff;--accent:#37c8d9;--danger:#ff6b6b}
*{box-sizing:border-box}body{margin:0;font-family:Georgia,'Times New Roman',serif;color:var(--ink);
background:radial-gradient(1200px 600px at 50% -10%,#11405e,var(--bg) 60%) fixed,var(--bg);min-height:100vh}
a{color:var(--accent)}main{max-width:1080px;margin:0 auto;padding:0 18px 40px}
.topbar{display:flex;gap:16px;align-items:center;justify-content:space-between;flex-wrap:wrap;
padding:14px 22px;border-bottom:1px solid #ffffff22;background:#04121ecc;position:sticky;top:0;z-index:5}
.brand{font-weight:bold;letter-spacing:2px;text-decoration:none;color:var(--ink);font-size:20px}
.topbar nav{display:flex;gap:14px;flex-wrap:wrap}.topbar nav a{text-decoration:none;color:var(--muted)}
.topbar nav a:hover{color:var(--ink)}footer{text-align:center;color:var(--muted);padding:22px;font-size:13px}
.page-title{font-size:38px;margin:26px 0 8px;letter-spacing:1px}.lede{color:var(--muted);max-width:720px}
.ghost{background:none;border:1px solid #ffffff33;color:var(--muted);border-radius:20px;padding:5px 12px;cursor:pointer}
.hero{text-align:center;padding:26px 0}.tagline{font-size:20px;color:var(--muted);max-width:680px;margin:10px auto 22px;line-height:1.5}
.waves{height:54px;position:relative;overflow:hidden;margin-bottom:8px}
.waves span{position:absolute;left:-10%;width:120%;height:40px;border-radius:50%;opacity:.35;
background:linear-gradient(90deg,transparent,var(--accent),transparent);animation:drift 7s ease-in-out infinite alternate}
.waves span:nth-child(2){top:14px;animation-duration:10s;opacity:.22}.waves span:nth-child(3){top:28px;animation-duration:13s;opacity:.14}
@keyframes drift{from{transform:translateX(-4%)}to{transform:translateX(4%)}}
.btn{display:inline-block;background:linear-gradient(180deg,#1b7f96,#0f5a70);color:#fff;text-decoration:none;
border:1px solid #ffffff33;border-radius:12px;padding:10px 18px;cursor:pointer;font-family:inherit;font-size:16px}
.btn:hover{filter:brightness(1.15)}.btn.alt{background:linear-gradient(180deg,#33566e,#1d3a4e)}
.btn.big{font-size:19px;padding:14px 26px}.btn:disabled{opacity:.4;cursor:not-allowed}
.hero-btns{display:flex;gap:14px;justify-content:center;flex-wrap:wrap;margin:16px 0}
.triad{display:flex;gap:12px;justify-content:center;flex-wrap:wrap;margin:22px 0}
.tri{border:1px solid #ffffff2a;border-radius:14px;padding:12px 20px;background:var(--panel);display:flex;flex-direction:column}
.tri b{font-size:19px}.tri span{color:var(--muted);font-size:13px}
.suit-surge{--suit:var(--surge)}.suit-reef{--suit:var(--reef)}.suit-mist{--suit:var(--mist)}
.tri b{color:var(--suit)}
.steps{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:14px;text-align:left;margin-top:10px}
.steps div,.panel{background:var(--panel);border:1px solid #ffffff1f;border-radius:16px;padding:18px}
.steps p,.prose p{color:var(--muted);line-height:1.55}.panel.center{text-align:center}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:14px;margin:16px 0}
.grid.small{grid-template-columns:repeat(auto-fit,minmax(210px,1fr))}
.card{border:2px solid var(--suit);border-radius:16px;padding:12px;background:linear-gradient(165deg,var(--panel2),#071a29);
min-height:215px;display:flex;flex-direction:column;gap:6px;transition:transform .15s,box-shadow .15s}
.card .glyph{font-size:44px;text-align:center;color:var(--suit);line-height:1.1}
.card-top{display:flex;justify-content:space-between;align-items:center}
.cost{background:var(--suit);color:#04121e;font-weight:bold;border-radius:50%;width:28px;height:28px;
display:flex;align-items:center;justify-content:center}
.suit-tag{color:var(--suit);font-size:13px;letter-spacing:1px;text-transform:uppercase}
.card-name{font-size:18px;font-weight:bold;text-align:center}.fx{text-align:center;color:var(--accent);font-size:14px}
.flavour{color:var(--muted);font-style:italic;font-size:13px;text-align:center;margin-top:auto}
.card.playable{cursor:pointer}.card.playable:hover{transform:translateY(-6px);box-shadow:0 12px 24px #0008}
.card.selected{transform:translateY(-10px);box-shadow:0 0 0 3px #fff,0 14px 28px #000a}
.card.unaffordable{opacity:.42}.card.mini{min-height:170px;width:170px}.card.hold{align-items:center;justify-content:center;color:var(--muted)}
.filters,.diff-row{display:flex;gap:10px;flex-wrap:wrap;margin:14px 0;justify-content:center}
.chip{background:var(--panel);border:1px solid #ffffff2e;color:var(--muted);border-radius:20px;
padding:7px 16px;text-decoration:none;cursor:pointer;font-family:inherit;font-size:15px}
.chip.on{background:var(--accent);color:#04121e;font-weight:bold}.chip:disabled{opacity:.35}
.relic{background:var(--panel);border:1px solid #ffffff24;border-radius:16px;padding:18px;text-align:center;color:var(--ink)}
.relic .glyph{font-size:36px;color:var(--accent)}.relic p{color:var(--muted)}
.relic.pick{cursor:pointer;font-family:inherit}.relic.pick:hover{border-color:var(--accent);transform:translateY(-4px)}
.key{display:inline-block;border:1px solid #ffffff44;border-radius:6px;padding:1px 8px;color:var(--muted)}
.sub{margin-top:30px}.prose h2{margin-top:22px}
table{width:100%;border-collapse:collapse;margin:16px 0}th,td{padding:9px;border-bottom:1px solid #ffffff1c;text-align:left}
th{color:var(--accent)}
.bar-row{display:grid;grid-template-columns:170px 1fr 60px;gap:12px;align-items:center;margin:6px 0}
.bar{background:#ffffff14;border-radius:8px;height:14px;overflow:hidden}.bar i{display:block;height:100%;background:var(--suit)}
.stages{display:grid;gap:14px}.stage{display:flex;gap:16px;background:var(--panel);border:1px solid #ffffff1f;
border-radius:16px;padding:18px}.stage.locked{opacity:.55}
.stage-no{font-size:30px;color:var(--accent);font-weight:bold}.stage-title{color:var(--muted);font-size:14px}
.stage p{color:var(--muted)}.cleared{color:var(--reef)}.lock{color:var(--muted)}
.board{display:grid;gap:14px}.side{background:var(--panel);border:1px solid #ffffff1f;border-radius:16px;padding:14px 18px}
.side.foe{border-color:#ff6b6b44}.side.you{border-color:#3fd68f44}
.side-head{display:flex;justify-content:space-between;font-size:18px}
.hpbar{background:#ffffff16;border-radius:8px;height:16px;overflow:hidden;margin:8px 0}
.hpbar i{display:block;height:100%;background:linear-gradient(90deg,#2ea36b,#3fd68f);transition:width .5s}
.side.foe .hpbar i{background:linear-gradient(90deg,#c94f4f,#ff6b6b)}
.stats{display:flex;gap:18px;color:var(--muted);flex-wrap:wrap}
.history{display:flex;gap:6px;margin-top:8px;min-height:24px}
.pip{font-style:normal;border:1px solid var(--suit);color:var(--suit);border-radius:50%;width:24px;height:24px;
display:flex;align-items:center;justify-content:center;font-size:13px}
.tidebar{display:flex;gap:16px;align-items:center;justify-content:center;flex-wrap:wrap;color:var(--muted)}
.tide-pips{display:flex;gap:5px}.tide-pips i{width:26px;height:12px;border-radius:6px;background:#ffffff1c}
.tide-pips i.on{background:var(--accent)}.seed{font-size:12px}
.reveal{display:flex;gap:18px;align-items:center;justify-content:center;flex-wrap:wrap}
.vs{color:var(--accent);font-style:italic;text-align:center;max-width:150px}
.hand{display:flex;gap:12px;flex-wrap:wrap;justify-content:center}.hand .card{width:185px}
.controls{display:flex;gap:14px;align-items:center;justify-content:center;flex-wrap:wrap}
.gambit{display:flex;gap:8px;align-items:center;color:var(--muted)}
.log{background:#04121e99;border:1px solid #ffffff18;border-radius:14px;padding:12px 18px 12px 36px;color:var(--muted)}
.log li{margin:4px 0}
.banner{text-align:center;font-size:22px;border-radius:16px;padding:20px;border:1px solid #ffffff2a;background:var(--panel)}
.banner.win{border-color:var(--reef)}.banner.lose{border-color:var(--danger)}
@media(max-width:640px){.page-title{font-size:30px}.hand .card{width:46%}.card{min-height:190px}
.bar-row{grid-template-columns:110px 1fr 52px}}
.forecast{font-size:13px;border:1px dashed #ffffff33;border-radius:14px;padding:3px 10px}
:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
@media(prefers-reduced-motion:reduce){.waves span{animation:none}.card,.hpbar i{transition:none}}
`;

function buildPage(balance) {
  const script =
    "const ENGINE = (" + createEngine.toString() + ")();\n" +
    "const BALANCE = " + JSON.stringify(balance) + ";\n" +
    "(" + uiMain.toString() + ")();\n";
  return "<!DOCTYPE html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\">\n" +
    "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n" +
    "<title>Tidebound — a simultaneous-play card duel</title>\n" +
    "<meta name=\"description\" content=\"Tidebound: secret commits, suit counters, undertow combos and resolve gambits in one self-contained card game.\">\n" +
    "<style>" + CSS + "</style>\n</head>\n<body>\n<div id=\"app\"></div>\n" +
    "<noscript>Tidebound needs JavaScript to shuffle the deck.</noscript>\n" +
    "<script>\n" + script + "</script>\n</body>\n</html>\n";
}

/* -------------------------------------------------------------------- main */
const outputDir = process.argv[2] || process.env.MAKEFUN_OUTPUT_DIR || join(process.cwd(), "output");
mkdirSync(outputDir, { recursive: true });
const balance = balanceReport();
writeFileSync(join(outputDir, "index.html"), buildPage(balance));
writeFileSync(join(outputDir, "results.json"), JSON.stringify(balance, null, 2) + "\n");
const mirror = balance.matchups[0];
console.log("Tidebound built: index.html + results.json in " + outputDir);
console.log("Balance: " + balance.totalMatches + " seeded matches; mirror-normal A " +
  mirror.aWinPct + "% / draws " + mirror.drawPct + "% / B " + mirror.bWinPct +
  "%, avg " + mirror.avgRounds + " rounds.");
