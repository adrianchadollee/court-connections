import test from "node:test";
import assert from "node:assert/strict";
import {
  nbaTeamIds,
  opponentPairsFromPayloads,
  opponentTeamIds,
  playerDirectoryFromPayload
} from "../src/matchup.js";

function resultSet(name, headers, rowSet) {
  return { resultSets: [{ name, headers, rowSet }] };
}

test("requests every NBA team except the selected defense", () => {
  const defenseId = "1610612747";
  const opponents = opponentTeamIds(defenseId);
  assert.equal(nbaTeamIds.length, 30);
  assert.equal(opponents.length, 29);
  assert.ok(!opponents.includes(defenseId));
  assert.deepEqual(new Set(opponents), new Set(nbaTeamIds.filter((teamId) => teamId !== defenseId)));
});

test("resolves teammate IDs and aggregates opponent-filtered directed pairs", () => {
  const directory = playerDirectoryFromPayload(resultSet(
    "CommonAllPlayers",
    ["PERSON_ID", "DISPLAY_LAST_COMMA_FIRST", "DISPLAY_FIRST_LAST"],
    [
      [101, "Smith, Alex", "Alex Smith"],
      [202, "Jones, Casey", "Casey Jones"]
    ]
  ));
  const headers = ["PASS_FROM", "PASS_TEAMMATE_PLAYER_ID", "PASS", "AST", "FGM", "FGA", "FG2M", "FG3M"];
  const payloads = [
    resultSet("PassesMade", headers, [["Smith, Alex", 202, 12, 3, 5, 8, 3, 2]]),
    resultSet("PassesMade", headers, [["Alex Smith", "202", 8, 1, 2, 4, 1, 1]])
  ];

  const result = opponentPairsFromPayloads(payloads, directory);
  assert.deepEqual(result.resultSets[0].rowSet, [
    ["Smith, Alex", "Jones, Casey", 20, 4, 7, 12, 4, 3, "101", "202"]
  ]);
});

test("rejects ambiguous player names rather than attaching the wrong player ID", () => {
  const directory = playerDirectoryFromPayload(resultSet(
    "CommonAllPlayers",
    ["PERSON_ID", "DISPLAY_LAST_COMMA_FIRST"],
    [[101, "Smith, Alex"], [102, "Smith, Alex"], [202, "Jones, Casey"]]
  ));
  const payload = resultSet(
    "PassesMade",
    ["PASS_FROM", "PASS_TEAMMATE_PLAYER_ID", "PASS"],
    [["Smith, Alex", 202, 12]]
  );
  assert.throws(() => opponentPairsFromPayloads([payload], directory), /Could not map/);
});

test("reports an empty matchup sample instead of returning a success-shaped empty network", () => {
  const directory = playerDirectoryFromPayload(resultSet(
    "CommonAllPlayers",
    ["PERSON_ID", "DISPLAY_LAST_COMMA_FIRST"],
    [[101, "Smith, Alex"]]
  ));
  const payload = resultSet(
    "PassesMade",
    ["PASS_FROM", "PASS_TEAMMATE_PLAYER_ID", "PASS"],
    []
  );
  assert.throws(() => opponentPairsFromPayloads([payload], directory), /no opponent passing pairs/);
});
