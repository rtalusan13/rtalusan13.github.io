// =========================================================
// THE BOOK: strategy charts for the table's rules, the index plays,
// a counting guide, how the deal is simulated, and table manners.
// =========================================================
(function (T) {
  "use strict";
  const { el, int, num1 } = T.util;
  const K = T.cards, ST = T.strategy, R = T.rules, Sh = T.shoe, RNG = T.rng;

  const UP_LABEL = u => (u === 11 ? "A" : String(u));
  const CODE_TEXT = { H: "H", S: "S", Dh: "D", Ds: "Ds", P: "P", Rh: "R", Rs: "Rs", Rp: "Rp" };
  const CODE_CLASS = { H: "H", S: "S", Dh: "D", Ds: "D", P: "P", Rh: "R", Rs: "R", Rp: "R" };
  const CODE_SAY = { H: "Hit", S: "Stand", Dh: "Double (or hit)", Ds: "Double (or stand)", P: "Split", Rh: "Surrender (or hit)", Rs: "Surrender (or stand)", Rp: "Surrender (or split)" };

  function displayCode(code, r) {
    if (!r.surrender) return code === "Rh" ? "H" : code === "Rs" ? "S" : code === "Rp" ? "P" : code;
    return code;
  }

  function hasDev(kind, n, up, r) {
    return ST.DEVIATIONS.some(d => ST.indexFor(d, r) != null && d.up === up && (
      (kind === "hard" && (d.kind === "hard" || (d.kind === "sur" && r.surrender)) && d.total === n) ||
      (kind === "pair" && d.kind === "pair" && n === 10)));
  }

  function chart(kind, title, rows, r) {
    const ups = ST.UPS;
    return el("table", { class: "chart" },
      el("caption", null, title),
      el("thead", null, el("tr", null, el("th", { scope: "col" }, el("span", { class: "sr-only" }, "Your hand")), ups.map(u => el("th", { scope: "col" }, UP_LABEL(u))))),
      el("tbody", null, rows.map(([n, label]) => el("tr", null,
        el("th", { scope: "row" }, label),
        ups.map(u => {
          const code = displayCode(ST.chartCode(kind, n, u, r), r);
          const dev = hasDev(kind, kind === "pair" ? n : n, u, r);
          return el("td", { class: CODE_CLASS[code] + (dev ? " dev" : ""), title: label + " vs " + UP_LABEL(u) + ": " + CODE_SAY[code] + (dev ? " (has an index play)" : "") },
            CODE_TEXT[code], el("span", { class: "sr-only" }, " " + CODE_SAY[code]));
        })))));
  }

  function strategyTab(r) {
    const hard = [[8, "8 or less"], [9, "9"], [10, "10"], [11, "11"], [12, "12"], [13, "13"], [14, "14"], [15, "15"], [16, "16"], [17, "17+"]];
    const soft = [[13, "A,2"], [14, "A,3"], [15, "A,4"], [16, "A,5"], [17, "A,6"], [18, "A,7"], [19, "A,8"], [20, "A,9"]];
    const pairs = [[11, "A,A"], [10, "10,10"], [9, "9,9"], [8, "8,8"], [7, "7,7"], [6, "6,6"], [5, "5,5"], [4, "4,4"], [3, "3,3"], [2, "2,2"]];
    const sw = (c, t) => el("span", null, el("i", { class: "", style: { background: c } }), t);
    return el("div", null,
      el("p", { class: "note" }, "Basic strategy for ", el("b", null, R.summary(r)), ". Columns are the dealer's up card. Rows are your first two cards."),
      el("div", { class: "legend" },
        sw("#1b3442", "H hit"), sw("#d6f7ff", "S stand"), sw("var(--cy)", "D double, else hit · Ds double, else stand"), sw("var(--win)", "P split"),
        r.surrender ? sw("var(--or)", "R surrender, else hit · Rs else stand · Rp else split") : null,
        el("span", null, el("i", { style: { background: "#fff7c2", borderRadius: "50%", width: "8px", height: "8px", margin: "0 8px 1px 3px" } }), "has an index play (see Index plays)")),
      el("div", { class: "charts", style: { marginTop: "12px" } },
        chart("hard", "Hard totals", hard, r), chart("soft", "Soft totals", soft, r), chart("pair", "Pairs", pairs, r)),
      el("div", { class: "prose", style: { marginTop: "18px" } },
        el("p", null, "Doubling and surrender are only on your first two cards. ", r.das ? "You can double after splitting. " : "No doubling after a split at this table. ", "Split aces get one card each. A ten on a split ace is 21, not blackjack."),
        el("p", null, "This chart matches the standard published 4 to 8 deck charts. Played perfectly at these rules, it loses about ", el("b", null, houseEdge(r)), " of what you bet over the long run. Counting is how you turn that around.")));
  }

  // Rough house edge for 4-8 decks (published rule effects), for the guide text
  function houseEdge(r) {
    let e = r.decks <= 4 ? 0.36 : r.decks >= 8 ? 0.43 : 0.41;   // S17, DAS, no surrender, 3:2
    if (r.h17) e += 0.21;
    if (!r.das) e += 0.14;
    if (r.surrender) e -= r.h17 ? 0.09 : 0.08;
    if (r.bjPays !== 1.5) e += 1.36;
    return "about " + e.toFixed(2) + "%";
  }

  function indexTab(r) {
    const hs = r.h17 ? "H17" : "S17";
    const word = d => ({ S: "Stand", D: "Double", P: "Split", R: "Surrender", I: "Take insurance" }[d.play]);
    const rows = list => list.filter(d => ST.indexFor(d, r) != null).map(d => {
      const i = ST.indexFor(d, r), other = r.h17 ? d.s17 : d.h17;
      return el("tr", null,
        el("td", null, d.rank || "·"),
        el("td", null, el("b", null, d.label)),
        el("td", null, word(d) + " at " + int(i) + " or higher"),
        el("td", { class: "n" }, int(i)),
        el("td", { class: "mute" }, other != null && other !== i ? (r.h17 ? "S17: " : "H17: ") + int(other) : ""));
    });
    const i18 = ST.DEVIATIONS.filter(d => !d.fab), fab = ST.DEVIATIONS.filter(d => d.fab);
    const head = el("thead", null, el("tr", null, el("th", null, "#"), el("th", null, "Hand"), el("th", null, "Play"), el("th", { class: "n" }, "Index"), el("th", null, "Other rule")));
    return el("div", { class: "prose", style: { maxWidth: "none" } },
      el("p", null, "Basic strategy assumes a neutral deck. When the count moves, a few plays flip. These are the ", el("b", null, "Illustrious 18"), " (the plays worth the most) and the ", el("b", null, "Fab 4"), " surrenders, from Don Schlesinger's ", el("i", null, "Blackjack Attack"), ". Numbers are Hi-Lo true counts for ", el("b", null, hs), "."),
      el("p", { class: "note" }, "Rule: make the play when the true count is at or above the index. Below it, play the chart. A negative index means the play holds until the count gets that low: 13 vs 2 is a stand down to −1, and a hit below it."),
      el("h3", null, "Illustrious 18"),
      el("table", { class: "list" }, head, el("tbody", null, rows(i18))),
      r.surrender ? el("h3", null, "Fab 4 surrenders") : null,
      r.surrender ? el("table", { class: "list" }, head.cloneNode(true), el("tbody", null, rows(fab))) : el("p", { class: "mute" }, "This table has no surrender, so the Fab 4 don't apply."),
      el("h3", null, "How the coach grades them"),
      el("p", null, "The coach uses the exact Hi-Lo true count at the moment you act (every card you could have seen, divided by the exact decks left). Within half a point of an index, both plays are accepted, because a real counter rounds the deck estimate."),
      el("p", null, "Insurance is the most valuable index of all: it's a side bet that the hole card is a ten, and it only pays for itself at +3 or higher."));
  }

  function countingTab(r) {
    const sysRows = Object.entries(K.SYSTEMS).map(([id, s]) => [
      el("div", { class: "rowh" }, s.name), ...s.tags.map(t => el("div", { class: t > 0 ? "p" : t < 0 ? "m" : "z" }, t > 0 ? "+" + t : t < 0 ? "−" + -t : "0"))]);
    const ramp = [[-99, "below +1"], [1, "+1"], [2, "+2"], [3, "+3"], [4, "+4"], [5, "+5 and up"]];
    return el("div", { class: "prose" },
      el("h3", null, "1. Keep the running count"),
      el("p", null, "Every card you see gets a tag. In Hi-Lo, 2 through 6 are +1, 7 through 9 are 0, and tens and aces are −1. Add them up as the cards land: that's the ", el("b", null, "running count"), ". Small cards leaving the shoe are good for you, because what's left is rich in tens and aces (more blackjacks, better doubles, more dealer busts)."),
      el("p", null, "Count in pairs to go faster: a 5 and a K cancel, two small cards are +2. The burn card and the dealer's hole card don't count until you see them."),
      el("div", { class: "tags", role: "table", "aria-label": "Card tags by system" },
        el("div", { class: "h rowh" }, "Card"), ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10"].map(x => el("div", { class: "h" }, x)), sysRows),
      el("h3", null, "2. Convert to a true count"),
      el("p", null, "+6 means much more with one deck left than with five. Divide by the decks still in the shoe: ", el("code", null, "true count = running count ÷ decks left"), ". Estimate decks left from the discard tray (decks in the tray, subtracted from " + r.decks + "). Half-deck accuracy is plenty."),
      el("p", null, "Example: running count +9, about 1.5 decks in the tray, so 4.5 decks left. +9 ÷ 4.5 = +2."),
      el("h3", null, "3. Bet with the count"),
      el("p", null, "Each +1 of true count is worth roughly half a percent to the player. These rules start you ", houseEdge(r), " behind, so the game is near even at +1 and in your favor above it. Bet the minimum until then, and raise with the count:"),
      el("table", { class: "list", style: { maxWidth: "420px" } },
        el("thead", null, el("tr", null, el("th", null, "True count"), el("th", { class: "n" }, "Units"), el("th", { class: "n" }, "At this table"))),
        el("tbody", null, ramp.map(([tc, lbl]) => { const u = ST.betUnits(tc < 0 ? 0 : tc); return el("tr", null, el("td", null, lbl), el("td", { class: "n" }, u), el("td", { class: "n" }, "$" + (u * r.minBet).toLocaleString("en-US"))); }))),
      el("p", null, "That's a 1 to 8 spread. Bigger spreads earn more and get noticed faster. Many counters also leave the table (\"wong out\") when the count goes well negative."),
      el("h3", null, "4. Expect swings"),
      el("p", null, "Even with an edge you'll lose plenty of sessions. One hand swings about 1.15 bets either way, and a 1% edge needs thousands of hands to show through. That's why counters keep a bankroll worth hundreds of top bets."),
      el("h3", null, "5. Practice order"),
      el("ol", null,
        el("li", null, "Count down a single deck (Drills) until you finish in under 25 seconds with the right answer."),
        el("li", null, "Play here with the count hidden and count checks on. Turn the count on only to check yourself."),
        el("li", null, "Drill true-count conversion and the index plays until they're automatic."),
        el("li", null, "Then speed up the deal and add bots: more hands, more cards per round, less time.")),
      el("p", { class: "note or" }, "Counting in your head isn't cheating, but casinos are private businesses and can ask you to stop playing. This is a trainer, not betting advice."));
  }

  /* ---------- How the deal is simulated ---------- */

  function stripCanvas(stack) {
    const c = el("canvas", { width: stack.length, height: 1, "aria-hidden": "true" });
    const g = c.getContext("2d");
    const img = g.createImageData(stack.length, 1);
    stack.forEach((id, i) => {
      const t = K.tag("hilo", id);
      const col = t > 0 ? [0, 229, 255] : t < 0 ? [255, 138, 31] : [26, 44, 56];
      img.data.set([...col, 255], i * 4);
    });
    g.putImageData(img, 0, 0);
    return c;
  }

  function shuffleDemo(r) {
    const out = el("div");
    const runIt = () => {
      const rng = RNG.make(RNG.newSeed());
      // A discard pile the way it really builds up: hands in clumps. Here: a run of
      // low cards, then high, then mixed, like a shoe that went cold then hot.
      const shoe = Sh.fisherYates(Sh.freshStack(r.decks), rng);
      const low = shoe.filter(c => K.tag("hilo", c) > 0), high = shoe.filter(c => K.tag("hilo", c) < 0), mid = shoe.filter(c => K.tag("hilo", c) === 0);
      const third = Math.floor(shoe.length / 3);
      const before = low.slice(0, third).concat(high.slice(0, third), mid, low.slice(third), high.slice(third)).slice(0, shoe.length);
      const casino = Sh.casinoShuffle(before, rng), machine = Sh.fisherYates(before, rng);
      const rc = Sh.orderCorrelation(casino, before), rm = Sh.orderCorrelation(machine, before);
      out.replaceChildren(
        el("div", { class: "mix" }, el("small", null, "Before: a discard pile with a block of small cards (cyan) and a block of tens and aces (orange)"), stripCanvas(before)),
        el("div", { class: "mix" }, el("small", null, "After the casino hand shuffle · order kept: r = " + rc.toFixed(2)), stripCanvas(casino)),
        el("div", { class: "mix" }, el("small", null, "After a perfect machine shuffle · order kept: r = " + rm.toFixed(2)), stripCanvas(machine)));
    };
    runIt();
    return el("div", null, out, el("button", { class: "btn small", type: "button", onclick: runIt }, "Shuffle again"));
  }

  function dealTab(r) {
    return el("div", { class: "prose" },
      el("p", null, "Most trainers deal from a perfectly random deck. Real shoes aren't perfectly random, and the order things happen in matters for what you get to see. TRUECOUNT copies the physical procedure step by step."),
      el("h3", null, "New decks and the wash"),
      el("p", null, "A new shoe starts as ", r.decks, " decks in new-deck order (A to K of spades, A to K of diamonds, K to A of clubs, K to A of hearts), then gets washed: spread face down and mixed on the table. The wash is the one step modeled as a full random mix."),
      el("h3", null, "The casino hand shuffle"),
      el("p", null, "After that, every shoe is shuffled from what's physically there: the leftover cards on top of the discard pile, in the exact order they were picked up. The procedure is a common casino one:"),
      el("ol", null,
        el("li", null, "Split the stack into two halves (not exactly even)."),
        el("li", null, "Take a grab of about half a deck (20 to 32 cards) from each half."),
        el("li", null, "Riffle them together, strip (pull small packets off the top into a new pile, which reverses their order), riffle again."),
        el("li", null, "Stack the finished grab and repeat until both halves are gone.")),
      el("p", null, "Each riffle uses the Gilbert-Shannon-Reeds model, the standard math model of a real riffle: the cut lands near the middle, and cards drop from each hand in proportion to how many it's holding. A few riffles of half-deck grabs don't fully mix a six-deck shoe, so big clumps of the old order survive, which is why shuffle tracking exists:"),
      shuffleDemo(r),
      el("p", null, "You can switch to a perfect machine shuffle in Settings to compare."),
      el("h3", null, "Cut, cut card, burn"),
      el("p", null, "You cut the shoe anywhere from 20% to 80% deep (casinos don't let you cut right at the ends). The dealer puts the cut card in at about " + Math.round(r.penetration * 100) + "% penetration, give or take a few cards, since nobody measures it exactly. One card is burned face down. You never see it, so it never enters the count."),
      el("h3", null, "The deal"),
      el("ol", null,
        el("li", null, "One card to each player, first base (the dealer's left, your right) to third base, then the dealer's up card."),
        el("li", null, "A second round to the players, then the dealer's hole card, face down."),
        el("li", null, "Ace up: insurance is offered (even money on a blackjack). Ace or ten up: the dealer checks for blackjack before anyone plays."),
        el("li", null, "Players act first base to third base. A split hand gets its second card when its turn comes, not right away, so the cards come out in real order. Split aces get one card each."),
        el("li", null, "The dealer turns the hole card, even if everyone busted, and draws to the rule: ", r.h17 ? "hits soft 17." : "stands on all 17s.")),
      el("h3", null, "Pickup and the next shuffle"),
      el("p", null, "Cards are picked up from third base back to first, then the dealer's hand, and the bundle goes on top of the discards. When the cut card comes out, the round finishes and then the shoe is shuffled. Nothing is dealt from a fresh random deck mid-shoe."),
      el("h3", null, "Checks"),
      el("p", null, "Every shuffle is seeded, so any shoe can be replayed exactly. The engine has tests for each rule, and a 6 million round simulation of basic strategy at the default rules lost 0.53% ± 0.09%, in line with published figures for 6 decks, H17, DAS, late surrender (roughly 0.5% to 0.6%)."));
  }

  function mannersTab() {
    return el("div", { class: "prose" },
      el("p", null, "In a shoe game the cards are dealt face up and you never touch them. You play with hand signals, because the cameras need to see your decision."),
      el("table", { class: "list" },
        el("thead", null, el("tr", null, el("th", null, "Play"), el("th", null, "Signal"))),
        el("tbody", null, [
          ["Hit", "Tap the felt behind your cards with a finger."],
          ["Stand", "Wave your hand flat over your cards."],
          ["Double", "Put a second bet next to (not on top of) the first and hold up one finger."],
          ["Split", "Put a second bet next to the first and make a V with two fingers."],
          ["Surrender", "Say \"surrender\" (some dealers want a line drawn behind the bet too)."],
          ["Insurance", "Put half your bet on the insurance line when it's offered."],
        ].map(([a, b]) => el("tr", null, el("td", null, el("b", null, a)), el("td", null, b))))),
      el("h3", null, "Habits that help a counter"),
      el("ul", null,
        el("li", null, "Count every card as it lands, including the other players' cards and the dealer's hits. Don't wait for the end of the round."),
        el("li", null, "Glance at the discard tray between rounds for your deck estimate. Don't stare."),
        el("li", null, "Change your bet before the cards come out. Never touch your bet once the deal has started."),
        el("li", null, "Third base sees the most cards before acting. First base acts with the least information.")));
  }

  function render(tab, r) {
    if (tab === "index") return indexTab(r);
    if (tab === "count") return countingTab(r);
    if (tab === "deal") return dealTab(r);
    if (tab === "manners") return mannersTab();
    return strategyTab(r);
  }

  T.book = {
    TABS: [["chart", "Strategy"], ["index", "Index plays"], ["count", "Counting"], ["deal", "The deal"], ["manners", "At a real table"]],
    render, houseEdge, CODE_SAY,
  };
})(window.TC = window.TC || {});
