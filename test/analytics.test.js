import test from "node:test";
import assert from "node:assert/strict";
import { parseNbaPassingResponse, parsePairCsv, summarizePairs, summarizeTeam } from "../src/analytics.js";

test("parses canonical pair CSV with quoted names and optional turnovers", () => {
  const pairs = parsePairCsv([
    "from,to,passes,assists,fgm,fga,fg2m,fg3m,turnovers",
    '"Last, First","Teammate",20,4,8,12,5,3,1'
  ].join("\n"));
  assert.deepEqual(pairs, [{
    from: "Last, First",
    to: "Teammate",
    fromPlayerId: null,
    toPlayerId: null,
    passes: 20,
    assists: 4,
    fgm: 8,
    fga: 12,
    fg2m: 5,
    fg3m: 3,
    turnovers: 1,
    sourceIndex: 0
  }]);
});

test("rejects CSV missing required pair fields", () => {
  assert.throws(() => parsePairCsv("player,passes\nA,10"), /needs passer\/from/);
});

test("parses NBA player-level passing rows into directed teammate edges", () => {
  const madeHeaders = [
    "PLAYER_ID", "PLAYER_NAME_LAST_FIRST", "PASS_TO", "PASS_TEAMMATE_PLAYER_ID",
    "PASS", "AST", "FGM", "FGA", "FG2M", "FG3M"
  ];
  const payload = {
    resultSets: [
      {
        name: "PassesMade",
        headers: madeHeaders,
        rowSet: [
          [1629029, "Dončić, Luka", "Reaves, Austin", 1630559, 216, 21, 37, 66, 23, 14],
          [1629029, "Dončić, Luka", "Teammate, Bench", 1640000, 0, 0, 0, 0, 0, 0]
        ]
      },
      { name: "PassesReceived", headers: ["PLAYER_ID"], rowSet: [] }
    ]
  };
  assert.deepEqual(parseNbaPassingResponse(payload), [{
    from: "Dončić, Luka",
    to: "Reaves, Austin",
    fromPlayerId: 1629029,
    toPlayerId: 1630559,
    passes: 216,
    assists: 21,
    fgm: 37,
    fga: 66,
    fg2m: 23,
    fg3m: 14,
    turnovers: null
  }]);
});

test("parses player IDs from the server's synthetic pair response", () => {
  const payload = {
    resultSets: [{
      name: "Pairs",
      headers: [
        "PASS_FROM", "PASS_TO", "PASS", "PASS_FROM_PLAYER_ID", "PASS_TEAMMATE_PLAYER_ID"
      ],
      rowSet: [["Player A", "Player B", 10, 123, 456]]
    }]
  };
  const [pair] = parseNbaPassingResponse(payload);
  assert.equal(pair.fromPlayerId, 123);
  assert.equal(pair.toPlayerId, 456);
});

test("rejects team-level player totals instead of drawing false teammate edges", () => {
  const payload = {
    resultSets: [{
      name: "PassesMade",
      headers: ["PLAYER_ID", "PLAYER_NAME_LAST_FIRST", "PASS_TO", "PASS"],
      rowSet: [[1629029, "Dončić, Luka", 1069, 1069]]
    }]
  };
  assert.throws(() => parseNbaPassingResponse(payload), /team-level passing totals/);
});

test("calculates derived rates and team totals without treating missing turnovers as observed", () => {
  const pairs = summarizePairs(parsePairCsv("from,to,passes,assists,fgm,fga,fg2m,fg3m\nA,B,20,4,8,12,5,3"));
  assert.equal(pairs[0].points, 19);
  assert.equal(pairs[0].pointsPerPass, 0.95);
  assert.equal(pairs[0].assistRate, 0.2);
  assert.equal(pairs[0].fgPct, 2 / 3);
  assert.equal(pairs[0].attemptRate, 0.6);
  assert.equal(pairs[0].passerShare, 1);
  assert.equal(pairs[0].reversePasses, 0);
  assert.equal(pairs[0].reciprocity, 0);
  assert.deepEqual(summarizeTeam(pairs), {
    passes: 20, assists: 4, fga: 12, fgm: 8, points: 19, turnovers: null
  });
});

test("derives passer share, reciprocal volume, and two-way balance", () => {
  const pairs = summarizePairs(parsePairCsv([
    "from,to,passes,fga",
    "A,B,60,30",
    "A,C,40,20",
    "B,A,20,8"
  ].join("\n")));
  const aToB = pairs.find((pair) => pair.from === "A" && pair.to === "B");
  assert.equal(aToB.passerShare, 0.6);
  assert.equal(aToB.attemptRate, 0.5);
  assert.equal(aToB.reversePasses, 20);
  assert.equal(aToB.reciprocity, 0.5);
  const bToA = pairs.find((pair) => pair.from === "B" && pair.to === "A");
  assert.equal(bToA.passerShare, 1);
  assert.equal(bToA.reversePasses, 60);
  assert.equal(bToA.reciprocity, 0.5);
});

test("aggregates duplicate directional rows when calculating pair share and balance", () => {
  const pairs = summarizePairs(parsePairCsv([
    "from,to,passes",
    "A,B,30",
    "A,B,30",
    "A,C,40",
    "B,A,20"
  ].join("\n")));
  const duplicateRows = pairs.filter((pair) => pair.from === "A" && pair.to === "B");
  assert.deepEqual(duplicateRows.map((pair) => pair.passerShare), [0.6, 0.6]);
  assert.deepEqual(duplicateRows.map((pair) => pair.reciprocity), [0.5, 0.5]);
});

test("keeps unavailable turnovers null for sample-like data", () => {
  const pairs = summarizePairs([{
    from: "A", to: "B", passes: 10, assists: 2, fgm: 2, fga: 4, fg2m: 1, fg3m: 1
  }]);
  assert.equal(pairs[0].turnovers, null);
  assert.equal(summarizeTeam(pairs).turnovers, null);
});

test("reports turnover rates when a pair-level CSV supplies turnover counts", () => {
  const pairs = summarizePairs(parsePairCsv("from,to,passes,turnovers\nA,B,100,7"));
  assert.ok(Math.abs(pairs[0].turnovers / pairs[0].passes * 100 - 7) < 1e-10);
  assert.equal(summarizeTeam(pairs).turnovers, 7);
});
