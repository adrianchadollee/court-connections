export const nbaTeamIds = Object.freeze([
  "1610612737", "1610612738", "1610612751", "1610612766", "1610612741",
  "1610612739", "1610612742", "1610612743", "1610612765", "1610612744",
  "1610612745", "1610612754", "1610612746", "1610612747", "1610612763",
  "1610612748", "1610612749", "1610612750", "1610612740", "1610612752",
  "1610612760", "1610612753", "1610612755", "1610612756", "1610612757",
  "1610612758", "1610612759", "1610612761", "1610612762", "1610612764"
]);

export function opponentTeamIds(targetTeamId) {
  return nbaTeamIds.filter((teamId) => teamId !== targetTeamId);
}

function rowsFromPayload(payload, setName) {
  const sets = payload.resultSets || payload.resultSet || [];
  const set = Array.isArray(sets)
    ? sets.find((entry) => entry.name === setName)
    : sets[setName];
  if (!set || !Array.isArray(set.headers) || !Array.isArray(set.rowSet)) {
    throw new Error(`NBA Stats response is missing its ${setName} table.`);
  }
  return set.rowSet.map((values) => Object.fromEntries(
    set.headers.map((header, index) => [header, values[index]])
  ));
}

function normalizedName(name) {
  return String(name || "").trim().replace(/\s+/g, " ").toLocaleLowerCase();
}

export function playerDirectoryFromPayload(payload) {
  const playersById = new Map();
  const idsByName = new Map();
  for (const row of rowsFromPayload(payload, "CommonAllPlayers")) {
    const id = String(row.PERSON_ID || "");
    const name = String(row.DISPLAY_LAST_COMMA_FIRST || row.DISPLAY_FIRST_LAST || "").trim();
    if (!/^\d{1,10}$/.test(id) || !name) continue;
    playersById.set(id, name);
    for (const alias of [name, row.DISPLAY_LAST_COMMA_FIRST, row.DISPLAY_FIRST_LAST]) {
      const key = normalizedName(alias);
      if (!key) continue;
      const ids = idsByName.get(key) || new Set();
      ids.add(id);
      idsByName.set(key, ids);
    }
  }
  const playerIdByName = new Map(
    [...idsByName].map(([name, ids]) => [name, ids.size === 1 ? [...ids][0] : null])
  );
  return { playersById, playerIdByName };
}

export function opponentPairsFromPayloads(payloads, playerDirectory) {
  const aggregated = new Map();
  for (const payload of payloads) {
    for (const row of rowsFromPayload(payload, "PassesMade")) {
      const from = String(row.PASS_FROM || "").trim();
      const toId = String(row.PASS_TEAMMATE_PLAYER_ID || "");
      const passes = Number(row.PASS);
      if (!from || !/^\d{1,10}$/.test(toId) || !Number.isFinite(passes) || passes <= 0) continue;

      const fromId = playerDirectory.playerIdByName.get(normalizedName(from));
      const fromName = playerDirectory.playersById.get(fromId);
      const to = playerDirectory.playersById.get(toId);
      if (!fromId || !fromName || !to) {
        throw new Error(`Could not map a matchup passing pair to player IDs and names (${from} → ${toId}).`);
      }

      const key = `${fromId}\u0000${toId}`;
      const pair = aggregated.get(key) || {
        from: fromName,
        to,
        fromId,
        toId,
        passes: 0,
        assists: 0,
        fgm: 0,
        fga: 0,
        fg2m: 0,
        fg3m: 0
      };
      pair.passes += passes;
      pair.assists += Number(row.AST) || 0;
      pair.fgm += Number(row.FGM) || 0;
      pair.fga += Number(row.FGA) || 0;
      pair.fg2m += Number(row.FG2M) || 0;
      pair.fg3m += Number(row.FG3M) || 0;
      aggregated.set(key, pair);
    }
  }

  const pairs = [...aggregated.values()].map((pair) => [
    pair.from,
    pair.to,
    pair.passes,
    pair.assists,
    pair.fgm,
    pair.fga,
    pair.fg2m,
    pair.fg3m,
    pair.fromId,
    pair.toId
  ]);
  if (!pairs.length) {
    throw new Error("NBA Stats returned no opponent passing pairs for these filters.");
  }

  return {
    source: "TeamDashPtPass",
    resultSets: [{
      name: "Pairs",
      headers: [
        "PASS_FROM",
        "PASS_TO",
        "PASS",
        "AST",
        "FGM",
        "FGA",
        "FG2M",
        "FG3M",
        "PASS_FROM_PLAYER_ID",
        "PASS_TEAMMATE_PLAYER_ID"
      ],
      rowSet: pairs
    }]
  };
}
