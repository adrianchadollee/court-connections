import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  nbaTeamIds,
  opponentPairsFromPayloads,
  opponentTeamIds,
  playerDirectoryFromPayload
} from "./src/matchup.js";

const root = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT || 4173);
const mimeTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8"
};
const passingCache = new Map();
const passingCacheMs = 5 * 60 * 1000;
const playerDirectoryCache = new Map();
const playerDirectoryCacheMs = 60 * 60 * 1000;
const opponentPassingRequests = new Map();
function sendJson(response, status, body) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(body));
}

function validDate(value) {
  if (value === "") return true;
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  if (!match) return false;
  const [, month, day, year] = match.map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

function dateValue(value) {
  if (!value) return null;
  const [month, day, year] = value.split("/").map(Number);
  return new Date(year, month - 1, day).getTime();
}

function passingParams({ teamId, season, seasonType, dateFrom, dateTo, lastNGames, playerId = "", opponentTeamId = "0" }) {
  const params = new URLSearchParams({
    DateFrom: dateFrom,
    DateTo: dateTo,
    LastNGames: lastNGames,
    LeagueID: "00",
    Location: "",
    Month: "0",
    OpponentTeamID: opponentTeamId,
    Outcome: "",
    PerMode: "Totals",
    Season: season,
    SeasonSegment: "",
    SeasonType: seasonType,
    TeamID: teamId,
    VsConference: "",
    VsDivision: ""
  });
  if (playerId) params.set("PlayerID", playerId);
  return params;
}

async function fetchNbaStats(params, endpointName, timeoutMs = 10000) {
  const endpoint = `https://stats.nba.com/stats/${endpointName}?${params}`;
  const upstream = await fetch(endpoint, {
    headers: {
      "Accept": "application/json, text/plain, */*",
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/117.0.0.0 Safari/537.36",
      "Referer": "https://www.nba.com/",
      "Origin": "https://www.nba.com",
      "x-nba-stats-token": "true",
      "x-nba-stats-origin": "stats"
    },
    signal: AbortSignal.timeout(timeoutMs)
  });
  if (!upstream.ok) throw new Error(`NBA Stats returned HTTP ${upstream.status}.`);
  const payload = await upstream.json();
  if (payload.message || payload.error) throw new Error(payload.message || payload.error);
  return payload;
}

function delay(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

let nextMatchupRequestAt = 0;
async function fetchMatchupStats(params, endpointName) {
  const wait = Math.max(0, nextMatchupRequestAt - Date.now());
  nextMatchupRequestAt = Date.now() + wait + 1000;
  if (wait) await delay(wait);
  return fetchNbaStats(params, endpointName, 15000);
}

function getRows(payload, setName) {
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

async function mapWithConcurrency(items, concurrency, callback) {
  const results = new Array(items.length);
  let nextIndex = 0;
  let failed = false;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (true) {
      if (failed) return;
      const index = nextIndex;
      nextIndex += 1;
      if (index >= items.length) return;
      try {
        results[index] = await callback(items[index]);
      } catch (error) {
        failed = true;
        throw error;
      }
    }
  });
  await Promise.all(workers);
  return results;
}

async function fetchTeamPairPassing(filters) {
  const cacheKey = JSON.stringify(filters);
  const cached = passingCache.get(cacheKey);
  if (cached && Date.now() - cached.savedAt < passingCacheMs) return cached.payload;

  const teamPayload = await fetchNbaStats(passingParams(filters), "teamdashptpass");
  const teamRows = getRows(teamPayload, "PassesMade");
  const playerMap = new Map();
  for (const row of teamRows) {
    if (row.PASS_TEAMMATE_PLAYER_ID && row.PASS_FROM) {
      playerMap.set(String(row.PASS_TEAMMATE_PLAYER_ID), row.PASS_FROM);
    }
  }
  const players = [...playerMap.entries()];
  if (!players.length) {
    throw new Error("NBA Stats returned no player rows for these filters. Check season type and date range.");
  }

  const pairGroups = await mapWithConcurrency(players, 4, async ([playerId, playerName]) => {
    const playerFilters = { ...filters, playerId };
    const playerPayload = await fetchNbaStats(passingParams(playerFilters), "playerdashptpass")
      .catch((error) => {
        throw new Error(`Could not load passing pairs for ${playerName}: ${error.message}`);
      });
    return getRows(playerPayload, "PassesMade");
  });
  const pairs = pairGroups.flat()
    .filter((row) => row.PASS_TO && Number(row.PASS) > 0)
    .map((row) => [
      row.PLAYER_NAME_LAST_FIRST,
      row.PASS_TO,
      row.PASS,
      row.AST,
      row.FGM,
      row.FGA,
      row.FG2M,
      row.FG3M,
      row.PLAYER_ID,
      row.PASS_TEAMMATE_PLAYER_ID
    ]);

  if (!pairs.length) {
    throw new Error("NBA Stats returned player rows but no teammate passing pairs for these filters.");
  }
  const payload = {
    source: "PlayerDashPtPass",
    resultSets: [{
      name: "Pairs",
      headers: ["PASS_FROM", "PASS_TO", "PASS", "AST", "FGM", "FGA", "FG2M", "FG3M", "PASS_FROM_PLAYER_ID", "PASS_TEAMMATE_PLAYER_ID"],
      rowSet: pairs
    }]
  };
  passingCache.set(cacheKey, { savedAt: Date.now(), payload });
  return payload;
}

async function fetchOpponentPairPassing(filters) {
  const cacheKey = `opponents:${JSON.stringify(filters)}`;
  const cached = passingCache.get(cacheKey);
  if (cached && Date.now() - cached.savedAt < passingCacheMs) return cached.payload;
  const inFlight = opponentPassingRequests.get(cacheKey);
  if (inFlight) return inFlight;

  const request = (async () => {
    let playerDirectory = playerDirectoryCache.get(filters.season);
    if (!playerDirectory || Date.now() - playerDirectory.savedAt >= playerDirectoryCacheMs) {
      const directoryParams = new URLSearchParams({
        IsOnlyCurrentSeason: "0",
        LeagueID: "00",
        Season: filters.season
      });
      const directoryPayload = await fetchMatchupStats(directoryParams, "commonallplayers");
      const players = playerDirectoryFromPayload(directoryPayload);
      if (!players.playersById.size) {
        throw new Error("NBA Stats returned no player directory for this season.");
      }
      playerDirectory = { ...players, savedAt: Date.now() };
      playerDirectoryCache.set(filters.season, playerDirectory);
    }

    const attackingTeams = opponentTeamIds(filters.teamId);
    const payloads = await mapWithConcurrency(attackingTeams, 3, (attackingTeamId) => {
      const params = passingParams({
        ...filters,
        teamId: attackingTeamId,
        opponentTeamId: filters.teamId
      });
      return fetchMatchupStats(params, "teamdashptpass");
    });
    const payload = opponentPairsFromPayloads(payloads, playerDirectory);
    payload.coverage = {
      teamsQueried: attackingTeams.length,
      teamsWithPassingData: payloads.filter((entry) => {
        const sets = entry.resultSets || entry.resultSet || [];
        const set = Array.isArray(sets)
          ? sets.find((candidate) => candidate.name === "PassesMade")
          : sets.PassesMade;
        return Array.isArray(set?.rowSet) && set.rowSet.length > 0;
      }).length
    };
    passingCache.set(cacheKey, { savedAt: Date.now(), payload });
    return payload;
  })();
  opponentPassingRequests.set(cacheKey, request);
  try {
    return await request;
  } finally {
    opponentPassingRequests.delete(cacheKey);
  }
}

async function handlePassingRequest(url, response) {
  const teamId = url.searchParams.get("teamId") || "";
  const playerId = url.searchParams.get("playerId") || "";
  const view = url.searchParams.get("view") || "team";
  const season = url.searchParams.get("season") || "";
  const seasonType = url.searchParams.get("seasonType") || "Regular Season";
  const dateFrom = url.searchParams.get("dateFrom") || "";
  const dateTo = url.searchParams.get("dateTo") || "";
  const lastNGames = url.searchParams.get("lastNGames") || "0";

  if (!nbaTeamIds.includes(teamId) || !/^\d{4}-\d{2}$/.test(season)
    || !["Regular Season", "Playoffs", "Pre Season"].includes(seasonType)
    || !validDate(dateFrom) || !validDate(dateTo)
    || !["0", "5", "10", "20"].includes(lastNGames)
    || (dateFrom && dateTo && dateValue(dateFrom) > dateValue(dateTo))
    || !["team", "opponents"].includes(view)
    || (playerId && !/^\d{1,10}$/.test(playerId))) {
    sendJson(response, 400, { error: "Invalid team, player, season, game window, or date range." });
    return;
  }
  if (view === "opponents" && (playerId || lastNGames !== "0")) {
    sendJson(response, 400, { error: "Opponent view supports season-to-date or custom date ranges, not player or last-N-game filters." });
    return;
  }

  try {
    const filters = { teamId, season, seasonType, dateFrom, dateTo, lastNGames };
    const payload = playerId
      ? await fetchNbaStats(passingParams({ ...filters, playerId }), "playerdashptpass")
      : view === "opponents"
        ? await fetchOpponentPairPassing(filters)
        : await fetchTeamPairPassing(filters);
    sendJson(response, 200, payload);
  } catch (error) {
    const isTimeout = error.name === "TimeoutError" || error.name === "AbortError";
    sendJson(response, 502, {
      error: isTimeout
        ? "NBA Stats did not respond before the request timeout. This source may be blocked or unavailable from the current network. Import an NBA Stats response JSON file or a pair-level CSV instead."
        : error.message || "Could not reach NBA Stats from the current network. Import an NBA Stats response JSON file or a pair-level CSV instead."
    });
  }
}

function serveFile(urlPath, response) {
  const requestedPath = urlPath === "/" ? "/index.html" : decodeURIComponent(urlPath);
  const filePath = path.resolve(root, `.${requestedPath}`);
  if (filePath !== root && !filePath.startsWith(`${root}${path.sep}`)) {
    response.writeHead(403);
    response.end("Forbidden");
    return;
  }

  fs.readFile(filePath, (error, contents) => {
    if (error) {
      response.writeHead(error.code === "ENOENT" ? 404 : 500);
      response.end(error.code === "ENOENT" ? "Not found" : "Could not read file");
      return;
    }
    response.writeHead(200, {
      "Content-Type": mimeTypes[path.extname(filePath)] || "application/octet-stream"
    });
    response.end(contents);
  });
}

const server = http.createServer((request, response) => {
  const url = new URL(request.url, `http://${request.headers.host || "localhost"}`);
  if (url.pathname === "/api/passing" && request.method === "GET") {
    void handlePassingRequest(url, response);
    return;
  }
  if (url.pathname.startsWith("/api/")) {
    sendJson(response, 404, { error: "API route not found." });
    return;
  }
  serveFile(url.pathname, response);
});

server.listen(port, () => {
  console.log(`Court Connections running at http://localhost:${port}`);
});
