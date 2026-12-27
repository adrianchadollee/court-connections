const numericFields = ["passes", "assists", "fgm", "fga", "fg2m", "fg3m", "turnovers"];

function finiteNumber(value) {
  if (value === undefined || value === null || value === "") return 0;
  const number = Number(String(value).replaceAll(",", ""));
  return Number.isFinite(number) ? number : 0;
}

function normalizedHeaders(headers) {
  return Object.fromEntries(headers.map((header, index) => [
    String(header).trim().toLowerCase().replaceAll(/[^a-z0-9]/g, ""),
    index
  ]));
}

function parseCsvRows(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (character === '"' && quoted && text[index + 1] === '"') {
      cell += '"';
      index += 1;
    } else if (character === '"') {
      quoted = !quoted;
    } else if (character === "," && !quoted) {
      row.push(cell);
      cell = "";
    } else if ((character === "\n" || character === "\r") && !quoted) {
      if (character === "\r" && text[index + 1] === "\n") index += 1;
      row.push(cell);
      if (row.some((value) => value.trim() !== "")) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += character;
    }
  }
  if (cell || row.length) {
    row.push(cell);
    if (row.some((value) => value.trim() !== "")) rows.push(row);
  }
  return rows;
}

function findColumn(headers, candidates) {
  for (const candidate of candidates) {
    const index = headers[candidate];
    if (index !== undefined) return index;
  }
  return undefined;
}

export function parsePairCsv(text) {
  const rows = parseCsvRows(text);
  if (rows.length < 2) throw new Error("The CSV is empty or has no data rows.");
  const headers = normalizedHeaders(rows[0]);
  const columns = {
    from: findColumn(headers, ["from", "passfrom", "passer", "passername"]),
    to: findColumn(headers, ["to", "passto", "recipient", "recipientname"]),
    fromPlayerId: findColumn(headers, ["fromplayerid", "passfromplayerid"]),
    toPlayerId: findColumn(headers, ["toplayerid", "passtoplayerid"]),
    passes: findColumn(headers, ["passes", "pass", "frequency"]),
    assists: findColumn(headers, ["assists", "ast"]),
    fgm: findColumn(headers, ["fgm"]),
    fga: findColumn(headers, ["fga"]),
    fg2m: findColumn(headers, ["fg2m"]),
    fg3m: findColumn(headers, ["fg3m"]),
    turnovers: findColumn(headers, ["turnovers", "turnover", "tocount"])
  };
  if (columns.from === undefined || columns.to === undefined || columns.passes === undefined) {
    throw new Error("CSV needs passer/from, recipient/to, and passes columns. See the README for the pair CSV format.");
  }

  return rows.slice(1).map((cells, index) => {
    const pair = {
      from: (cells[columns.from] || "").trim(),
      to: (cells[columns.to] || "").trim(),
      fromPlayerId: columns.fromPlayerId === undefined ? null : cells[columns.fromPlayerId] || null,
      toPlayerId: columns.toPlayerId === undefined ? null : cells[columns.toPlayerId] || null,
      sourceIndex: index
    };
    for (const field of numericFields) {
      pair[field] = field === "turnovers" && columns[field] === undefined
        ? null
        : columns[field] === undefined ? 0 : finiteNumber(cells[columns[field]]);
    }
    if (!pair.from || !pair.to || pair.passes < 0) {
      throw new Error(`Invalid pair data on CSV row ${index + 2}.`);
    }
    return pair;
  }).filter((pair) => pair.passes > 0);
}

function getResultSet(payload, setName) {
  const sets = payload.resultSets || payload.resultSet || [];
  const set = Array.isArray(sets)
    ? sets.find((entry) => entry.name === setName)
    : sets[setName];
  if (!set || !Array.isArray(set.headers) || !Array.isArray(set.rowSet)) {
    throw new Error(`NBA Stats response is missing the ${setName} passing table.`);
  }
  return set.rowSet.map((values) => Object.fromEntries(
    set.headers.map((header, index) => [header, values[index]])
  ));
}

function endpointPair(row, from, to) {
  return {
    from,
    to,
    fromPlayerId: row.PASS_FROM_PLAYER_ID ?? row.PLAYER_ID ?? null,
    toPlayerId: row.PASS_TO_PLAYER_ID ?? row.PASS_TEAMMATE_PLAYER_ID ?? null,
    passes: finiteNumber(row.PASS),
    assists: finiteNumber(row.AST),
    fgm: finiteNumber(row.FGM),
    fga: finiteNumber(row.FGA),
    fg2m: finiteNumber(row.FG2M),
    fg3m: finiteNumber(row.FG3M),
    turnovers: null
  };
}

export function parseNbaPassingResponse(payload) {
  const sets = payload.resultSets || payload.resultSet || [];
  const pairSet = Array.isArray(sets)
    ? sets.find((entry) => entry.name === "Pairs")
    : sets.Pairs;
  if (pairSet && Array.isArray(pairSet.headers) && Array.isArray(pairSet.rowSet)) {
    const pairs = pairSet.rowSet.map((values) => Object.fromEntries(
      pairSet.headers.map((header, index) => [header, values[index]])
    ));
    return pairs
      .filter((row) => row.PASS_FROM && row.PASS_TO && finiteNumber(row.PASS) > 0)
      .map((row) => endpointPair(row, row.PASS_FROM, row.PASS_TO));
  }

  const made = getResultSet(payload, "PassesMade");
  if (made.some((row) => typeof row.PASS_TO === "string" && row.PLAYER_NAME_LAST_FIRST)) {
    return made
      .filter((row) => row.PASS_TO && finiteNumber(row.PASS) > 0)
      .map((row) => endpointPair(row, row.PLAYER_NAME_LAST_FIRST, row.PASS_TO));
  }

  throw new Error("NBA Stats returned team-level passing totals, not teammate pairs. Pair data must be fetched through PlayerDashPtPass.");
}

export function summarizePairs(pairs) {
  const outgoingPasses = new Map();
  const pairPasses = new Map();
  for (const pair of pairs) {
    outgoingPasses.set(pair.from, (outgoingPasses.get(pair.from) || 0) + pair.passes);
    pairPasses.set(`${pair.from}\u0000${pair.to}`, (pairPasses.get(`${pair.from}\u0000${pair.to}`) || 0) + pair.passes);
  }
  return pairs.map((pair, index) => {
    const points = pair.fg2m * 2 + pair.fg3m * 3;
    const directedPasses = pairPasses.get(`${pair.from}\u0000${pair.to}`) || 0;
    const reversePasses = pairPasses.get(`${pair.to}\u0000${pair.from}`) || 0;
    const twoWayPasses = directedPasses + reversePasses;
    return {
      ...pair,
      turnovers: pair.turnovers ?? null,
      sourceIndex: pair.sourceIndex ?? index,
      points,
      pointsPerPass: pair.passes ? points / pair.passes : 0,
      assistRate: pair.passes ? pair.assists / pair.passes : 0,
      fgPct: pair.fga ? pair.fgm / pair.fga : 0,
      attemptRate: pair.passes ? pair.fga / pair.passes : 0,
      passerShare: outgoingPasses.get(pair.from) ? directedPasses / outgoingPasses.get(pair.from) : 0,
      reversePasses,
      reciprocity: twoWayPasses ? 2 * Math.min(directedPasses, reversePasses) / twoWayPasses : 0
    };
  });
}

export function summarizeTeam(pairs) {
  const totals = pairs.reduce((result, pair) => {
    result.passes += pair.passes;
    result.assists += pair.assists;
    result.fga += pair.fga;
    result.fgm += pair.fgm;
    result.points += pair.fg2m * 2 + pair.fg3m * 3;
    if (pair.turnovers === null) result.turnoversAvailable = false;
    else result.turnovers += pair.turnovers;
    return result;
  }, { passes: 0, assists: 0, fga: 0, fgm: 0, points: 0, turnovers: 0, turnoversAvailable: true });
  totals.turnovers = totals.turnoversAvailable ? totals.turnovers : null;
  delete totals.turnoversAvailable;
  return totals;
}
