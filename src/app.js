import { parseNbaPassingResponse, parsePairCsv, summarizePairs, summarizeTeam } from "./analytics.js";

const $ = (selector) => document.querySelector(selector);
const svgNamespace = "http://www.w3.org/2000/svg";
const dashboard = $("#dashboard");
const status = $("#status");
const teams = [
  { id: "1610612737", name: "Atlanta Hawks", abbr: "ATL", color: "#C8102E", accent: "#FDB927" },
  { id: "1610612738", name: "Boston Celtics", abbr: "BOS", color: "#008348", accent: "#BA9653" },
  { id: "1610612751", name: "Brooklyn Nets", abbr: "BKN", color: "#111111", accent: "#FFFFFF" },
  { id: "1610612766", name: "Charlotte Hornets", abbr: "CHA", color: "#1D1160", accent: "#00788C" },
  { id: "1610612741", name: "Chicago Bulls", abbr: "CHI", color: "#CE1141", accent: "#111111" },
  { id: "1610612739", name: "Cleveland Cavaliers", abbr: "CLE", color: "#860038", accent: "#FDBB30" },
  { id: "1610612742", name: "Dallas Mavericks", abbr: "DAL", color: "#00538C", accent: "#B8C4CA" },
  { id: "1610612743", name: "Denver Nuggets", abbr: "DEN", color: "#0E2240", accent: "#FEC524" },
  { id: "1610612765", name: "Detroit Pistons", abbr: "DET", color: "#C8102E", accent: "#1D42BA" },
  { id: "1610612744", name: "Golden State Warriors", abbr: "GSW", color: "#1D428A", accent: "#FFC72C" },
  { id: "1610612745", name: "Houston Rockets", abbr: "HOU", color: "#CE1141", accent: "#111111" },
  { id: "1610612754", name: "Indiana Pacers", abbr: "IND", color: "#002D62", accent: "#FDBB30" },
  { id: "1610612746", name: "LA Clippers", abbr: "LAC", color: "#C8102E", accent: "#1D428A" },
  { id: "1610612747", name: "Los Angeles Lakers", abbr: "LAL", color: "#552583", accent: "#FDB927" },
  { id: "1610612763", name: "Memphis Grizzlies", abbr: "MEM", color: "#5D76A9", accent: "#12173F" },
  { id: "1610612748", name: "Miami Heat", abbr: "MIA", color: "#98002E", accent: "#F9A01B" },
  { id: "1610612749", name: "Milwaukee Bucks", abbr: "MIL", color: "#00471B", accent: "#EEE1C6" },
  { id: "1610612750", name: "Minnesota Timberwolves", abbr: "MIN", color: "#0C2340", accent: "#78BE20" },
  { id: "1610612740", name: "New Orleans Pelicans", abbr: "NOP", color: "#0C2340", accent: "#C8102E" },
  { id: "1610612752", name: "New York Knicks", abbr: "NYK", color: "#006BB6", accent: "#F58426" },
  { id: "1610612760", name: "Oklahoma City Thunder", abbr: "OKC", color: "#007AC1", accent: "#EF3B24" },
  { id: "1610612753", name: "Orlando Magic", abbr: "ORL", color: "#0077C0", accent: "#C4CED4" },
  { id: "1610612755", name: "Philadelphia 76ers", abbr: "PHI", color: "#006BB6", accent: "#ED174C" },
  { id: "1610612756", name: "Phoenix Suns", abbr: "PHX", color: "#1D1160", accent: "#E56020" },
  { id: "1610612757", name: "Portland Trail Blazers", abbr: "POR", color: "#E03A3E", accent: "#111111" },
  { id: "1610612758", name: "Sacramento Kings", abbr: "SAC", color: "#5A2D81", accent: "#63727A" },
  { id: "1610612759", name: "San Antonio Spurs", abbr: "SAS", color: "#C4CED4", accent: "#111111" },
  { id: "1610612761", name: "Toronto Raptors", abbr: "TOR", color: "#CE1141", accent: "#111111" },
  { id: "1610612762", name: "Utah Jazz", abbr: "UTA", color: "#002B5C", accent: "#F9A01B" },
  { id: "1610612764", name: "Washington Wizards", abbr: "WAS", color: "#002B5C", accent: "#E31837" }
];
let selectedTeamId = "1610612747";
let currentPairs = [];
let selectedPairIndex = null;
let selectedNetworkPlayer = null;
let highlightedPairIndex = null;
let leaderboardSort = { key: "passes", direction: "desc" };
let heatmapExpanded = false;
const chartZoom = { efficiency: null, involvement: null };
const chartBrushConfigs = new WeakMap();
const activeChartBrushes = new WeakMap();

function currentSeason() {
  const now = new Date();
  const startYear = now.getMonth() >= 9 ? now.getFullYear() : now.getFullYear() - 1;
  return `${startYear}-${String(startYear + 1).slice(-2)}`;
}

function initializeSeasonSelector() {
  const select = $("#season-select");
  const currentStart = Number(currentSeason().slice(0, 4));
  for (let start = currentStart; start >= 2013; start -= 1) {
    const option = document.createElement("option");
    option.value = `${start}-${String(start + 1).slice(-2)}`;
    option.textContent = option.value;
    if (start === currentStart) option.selected = true;
    select.append(option);
  }
}

function renderTeamPicker() {
  const carousel = $("#team-carousel");
  carousel.replaceChildren(...teams.map((team) => {
    const button = document.createElement("button");
    const selected = team.id === selectedTeamId;
    button.type = "button";
    button.className = `team-card${selected ? " selected" : ""}`;
    button.setAttribute("role", "option");
    button.setAttribute("aria-selected", String(selected));
    button.setAttribute("aria-label", team.name);
    button.dataset.teamId = team.id;
    button.style.setProperty("--team-color", team.color);
    button.style.setProperty("--team-accent", team.accent);

    const logo = document.createElement("span");
    logo.className = "team-logo";
    logo.setAttribute("aria-hidden", "true");
    logo.textContent = team.abbr;
    const name = document.createElement("span");
    name.className = "team-card-name";
    name.textContent = team.name;
    button.append(logo, name);
    button.addEventListener("click", () => {
      selectedTeamId = team.id;
      $("#selected-team-name").textContent = team.name;
      renderTeamPicker();
      carousel.querySelector(`[data-team-id="${team.id}"]`)?.scrollIntoView({
        block: "nearest",
        inline: "center",
        behavior: "smooth"
      });
    });
    return button;
  }));
  carousel.querySelector(`[data-team-id="${selectedTeamId}"]`)?.scrollIntoView({
    block: "nearest",
    inline: "center",
    behavior: "auto"
  });
}

function dateParam(value) {
  if (!value) return "";
  const [year, month, day] = value.split("-");
  if (!year || !month || !day) return "";
  return `${month}/${day}/${year}`;
}

function setStatus(message = "", kind = "") {
  status.textContent = message;
  status.className = `status ${kind}`.trim();
}

function number(value) {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(value);
}

function decimal(value, digits = 2) {
  return Number(value).toFixed(digits);
}

function volumeColor(value, minimum, maximum) {
  const range = maximum - minimum;
  const strength = range > 0
    ? Math.min(1, Math.max(0, (value - minimum) / range)) ** 0.65
    : 1;
  const low = [255, 255, 255];
  const high = [249, 115, 22];
  const color = low.map((channel, index) => Math.round(channel + (high[index] - channel) * strength));
  return `rgb(${color.join(", ")})`;
}

function makeStatCard(label, value, context) {
  const card = document.createElement("div");
  card.className = "stat-card";
  const name = document.createElement("div");
  name.className = "stat-name";
  name.textContent = label;
  const valueElement = document.createElement("strong");
  valueElement.className = "stat-value";
  valueElement.textContent = value;
  const contextElement = document.createElement("span");
  contextElement.className = "stat-context";
  contextElement.textContent = context;
  card.append(name, valueElement, contextElement);
  return card;
}

function displaySummary(pairs) {
  const totals = summarizeTeam(pairs);
  const summary = $("#summary");
  const cards = [
    makeStatCard("PASSING LINKS", number(pairs.length), "directed pairs"),
    makeStatCard("PASSES", number(totals.passes), "in selected sample"),
    makeStatCard("ASSISTS", number(totals.assists), `${decimal(totals.passes ? totals.assists / totals.passes * 100 : 0, 1)}% of passes`),
    makeStatCard("POINTS AFTER PASS", number(totals.points), `${decimal(totals.passes ? totals.points / totals.passes : 0)} per pass`)
  ];
  if (totals.turnovers !== null) {
    cards.push(makeStatCard("PAIR TURNOVERS", number(totals.turnovers), `${decimal(totals.passes ? totals.turnovers / totals.passes * 100 : 0, 1)} per 100 passes`));
  }
  summary.replaceChildren(...cards);
}

function renderInsights(pairs) {
  const container = $("#insights");
  if (!pairs.length) {
    container.replaceChildren();
    return;
  }
  const topPair = [...pairs].sort((a, b) => b.passes - a.passes || a.from.localeCompare(b.from))[0];
  const minimumReliableVolume = Math.max(10, Math.ceil(topPair.passes * 0.1));
  const qualifiedPairs = pairs.filter((pair) => pair.passes >= minimumReliableVolume);
  const productivePair = [...qualifiedPairs].sort((a, b) => b.pointsPerPass - a.pointsPerPass || b.passes - a.passes)[0];
  const assistPair = [...qualifiedPairs].sort((a, b) => b.assistRate - a.assistRate || b.passes - a.passes)[0];
  const playerTotals = new Map();
  for (const pair of pairs) {
    const passer = playerTotals.get(pair.from) || { made: 0, received: 0 };
    passer.made += pair.passes;
    playerTotals.set(pair.from, passer);
    const recipient = playerTotals.get(pair.to) || { made: 0, received: 0 };
    recipient.received += pair.passes;
    playerTotals.set(pair.to, recipient);
  }
  const hub = [...playerTotals.entries()]
    .map(([name, totals]) => ({ name, ...totals, involvement: totals.made + totals.received }))
    .sort((a, b) => b.involvement - a.involvement)[0];

  const insights = [{
    kicker: "Most frequent link",
    title: `${abbreviate(topPair.from)} → ${abbreviate(topPair.to)}`,
    detail: `${number(topPair.passes)} passes — the most-used directed connection in this sample.`
  }];
  if (productivePair) {
    insights.push({
      kicker: "Points after pass",
      title: `${abbreviate(productivePair.from)} → ${abbreviate(productivePair.to)}`,
      detail: `${decimal(productivePair.pointsPerPass)} points per pass across ${number(productivePair.passes)} passes (minimum ${number(minimumReliableVolume)}).`
    });
  }
  if (assistPair) {
    insights.push({
      kicker: "Assist rate",
      title: `${abbreviate(assistPair.from)} → ${abbreviate(assistPair.to)}`,
      detail: `${decimal(assistPair.assistRate * 100, 1)}% of passes led to an assist, across ${number(assistPair.passes)} passes.`
    });
  }
  if (hub) {
    insights.push({
      kicker: "Most involved",
      title: hub.name,
      detail: `${number(hub.made)} passes made and ${number(hub.received)} received (${number(hub.involvement)} combined pair counts).`
    });
  }

  container.replaceChildren(...insights.map((insight) => {
    const card = document.createElement("article");
    card.className = "insight-card";
    const kicker = document.createElement("p");
    kicker.className = "insight-kicker";
    kicker.textContent = insight.kicker;
    const title = document.createElement("h3");
    title.className = "insight-title";
    title.textContent = insight.title;
    const detail = document.createElement("p");
    detail.className = "insight-detail";
    detail.textContent = insight.detail;
    card.append(kicker, title, detail);
    return card;
  }));
}

function abbreviate(name) {
  const raw = String(name || "Unknown").trim();
  const value = raw.includes(",")
    ? `${raw.split(",").at(-1).trim()} ${raw.split(",")[0].trim()}`
    : raw;
  const parts = value.split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 11);
  return `${parts[0][0]}. ${parts.at(-1)}`;
}

function createSvg(tag, attributes = {}) {
  const element = document.createElementNS(svgNamespace, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
  return element;
}

function chartText(svg, x, y, text, className, anchor) {
  const label = createSvg("text", { x, y, class: className });
  if (anchor) label.setAttribute("text-anchor", anchor);
  label.textContent = text;
  svg.append(label);
  return label;
}

function chartPoint(svg, event) {
  const rect = svg.getBoundingClientRect();
  const viewBox = svg.viewBox.baseVal;
  return {
    x: (event.clientX - rect.left) * viewBox.width / rect.width,
    y: (event.clientY - rect.top) * viewBox.height / rect.height
  };
}

function attachChartBrush(svg, key, plot, domainFromSelection, redraw) {
  chartBrushConfigs.set(svg, { key, plot, domainFromSelection, redraw });
  if (svg.dataset.brushZoomBound) return;
  svg.dataset.brushZoomBound = "true";
  svg.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || event.target.closest(".chart-point, .involvement-player")) return;
    const config = chartBrushConfigs.get(svg);
    if (!config) return;
    const point = chartPoint(svg, event);
    if (point.x < config.plot.left || point.x > config.plot.right
      || point.y < config.plot.top || point.y > config.plot.bottom) return;
    const selection = createSvg("rect", {
      x: point.x, y: point.y, width: 0, height: 0, class: "chart-brush-selection"
    });
    svg.append(selection);
    activeChartBrushes.set(svg, { pointerId: event.pointerId, start: point, selection });
    svg.setPointerCapture(event.pointerId);
    event.preventDefault();
  });
  svg.addEventListener("pointermove", (event) => {
    const brush = activeChartBrushes.get(svg);
    if (!brush || brush.pointerId !== event.pointerId) return;
    const point = chartPoint(svg, event);
    const config = chartBrushConfigs.get(svg);
    const x = Math.max(config.plot.left, Math.min(config.plot.right, point.x));
    const y = Math.max(config.plot.top, Math.min(config.plot.bottom, point.y));
    brush.selection.setAttribute("x", String(Math.min(x, brush.start.x)));
    brush.selection.setAttribute("y", String(Math.min(y, brush.start.y)));
    brush.selection.setAttribute("width", String(Math.abs(x - brush.start.x)));
    brush.selection.setAttribute("height", String(Math.abs(y - brush.start.y)));
  });
  svg.addEventListener("pointerup", (event) => {
    const brush = activeChartBrushes.get(svg);
    if (!brush || brush.pointerId !== event.pointerId) return;
    const config = chartBrushConfigs.get(svg);
    const point = chartPoint(svg, event);
    point.x = Math.max(config.plot.left, Math.min(config.plot.right, point.x));
    point.y = Math.max(config.plot.top, Math.min(config.plot.bottom, point.y));
    const left = Math.max(config.plot.left, Math.min(brush.start.x, point.x));
    const right = Math.min(config.plot.right, Math.max(brush.start.x, point.x));
    const top = Math.max(config.plot.top, Math.min(brush.start.y, point.y));
    const bottom = Math.min(config.plot.bottom, Math.max(brush.start.y, point.y));
    brush.selection.remove();
    activeChartBrushes.delete(svg);
    if (right - left < 8 || bottom - top < 8) return;
    chartZoom[config.key] = config.domainFromSelection({ left, right, top, bottom });
    $(`#${config.key}-reset`).hidden = false;
    config.redraw(currentPairs);
  });
  svg.addEventListener("pointercancel", () => {
    const brush = activeChartBrushes.get(svg);
    if (!brush) return;
    brush.selection.remove();
    activeChartBrushes.delete(svg);
  });
}

function resetChartZoom(key, redraw) {
  chartZoom[key] = null;
  $(`#${key}-reset`).hidden = true;
  redraw(currentPairs);
}

function setPairHighlight(index) {
  highlightedPairIndex = index;
  for (const element of document.querySelectorAll("[data-pair-index]")) {
    element.classList.toggle("cross-highlight", index !== null && Number(element.dataset.pairIndex) === index);
  }
}

function bindPairHighlight(element, index) {
  element.dataset.pairIndex = String(index);
  element.classList.toggle("cross-highlight", highlightedPairIndex === index);
  element.addEventListener("pointerenter", () => setPairHighlight(index));
  element.addEventListener("pointerleave", () => setPairHighlight(null));
  element.addEventListener("focus", () => setPairHighlight(index));
  element.addEventListener("blur", () => setPairHighlight(null));
}

function getPlayerPassTotals(pairs) {
  const totals = new Map();
  for (const pair of pairs) {
    const passer = totals.get(pair.from) || { made: 0, received: 0 };
    passer.made += pair.passes;
    totals.set(pair.from, passer);
    const recipient = totals.get(pair.to) || { made: 0, received: 0 };
    recipient.received += pair.passes;
    totals.set(pair.to, recipient);
  }
  return totals;
}

function getPlayerDirectionStats(pairs, playerName, direction) {
  const isPasser = direction === "passed";
  const relatedPairs = pairs.filter((pair) => (isPasser ? pair.from : pair.to) === playerName);
  const totals = relatedPairs.reduce((result, pair) => {
    result.passes += pair.passes;
    result.assists += pair.assists;
    result.fgm += pair.fgm;
    result.fga += pair.fga;
    result.fg2m += pair.fg2m;
    result.fg3m += pair.fg3m;
    result.points += pair.fg2m * 2 + pair.fg3m * 3;
    if (pair.turnovers !== null) {
      result.turnovers += pair.turnovers;
      result.turnoverRows += 1;
    }
    return result;
  }, {
    passes: 0, assists: 0, fgm: 0, fga: 0, fg2m: 0, fg3m: 0,
    points: 0, turnovers: 0, turnoverRows: 0
  });
  const teammateTotals = new Map();
  for (const pair of relatedPairs) {
    const teammate = isPasser ? pair.to : pair.from;
    teammateTotals.set(teammate, (teammateTotals.get(teammate) || 0) + pair.passes);
  }
  const topTeammate = [...teammateTotals.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  return {
    ...totals,
    connections: relatedPairs.length,
    teammateCount: teammateTotals.size,
    topTeammate
  };
}

function renderPlayerBreakdown(pairs, playerName) {
  const panel = $("#player-breakdown");
  panel.replaceChildren();
  panel.hidden = !playerName;
  if (!playerName) return;

  const heading = document.createElement("div");
  heading.className = "player-breakdown-heading";
  const title = document.createElement("h3");
  title.textContent = `${playerName} · Passing profile`;
  const closeButton = document.createElement("button");
  closeButton.type = "button";
  closeButton.className = "player-breakdown-close";
  closeButton.textContent = "Clear";
  closeButton.setAttribute("aria-label", `Clear ${playerName} selection`);
  closeButton.addEventListener("click", () => {
    selectedNetworkPlayer = null;
    renderPlayerBreakdown(currentPairs, null);
    drawNetwork(currentPairs);
  });
  heading.append(title, closeButton);

  const groups = document.createElement("div");
  groups.className = "player-stat-groups";
  for (const [direction, label] of [["passed", "Passing to teammates"], ["received", "Receiving from teammates"]]) {
    const stats = getPlayerDirectionStats(pairs, playerName, direction);
    const group = document.createElement("section");
    group.className = "player-stat-group";
    const groupTitle = document.createElement("h4");
    groupTitle.textContent = label;
    const grid = document.createElement("div");
    grid.className = "player-stat-grid";
    const items = [
      ["Connections", number(stats.connections)],
      ["Teammates", number(stats.teammateCount)],
      ["Passes", number(stats.passes)],
      ["Shot attempts per pass", decimal(stats.passes ? stats.fga / stats.passes : 0)],
      ["Assists", `${number(stats.assists)} (${decimal(stats.passes ? stats.assists / stats.passes * 100 : 0, 1)}%)`],
      ["Field goals", `${number(stats.fgm)} / ${number(stats.fga)} (${decimal(stats.fga ? stats.fgm / stats.fga * 100 : 0, 1)}%)`],
      ["2-pointers", number(stats.fg2m)],
      ["3-pointers", number(stats.fg3m)],
      ["Points after pass", number(stats.points)],
      ["Points per pass", decimal(stats.passes ? stats.points / stats.passes : 0)]
    ];
    if (stats.turnoverRows) {
      items.push(
        ["Pair turnovers recorded", number(stats.turnovers)],
        ["Turnovers per 100 passes", decimal(stats.passes ? stats.turnovers / stats.passes * 100 : 0, 1)]
      );
    }
    if (stats.topTeammate) {
      items.push(["Top connection", `${stats.topTeammate[0]} · ${number(stats.topTeammate[1])} passes`]);
    }
    for (const [name, value] of items) {
      const item = document.createElement("div");
      item.className = "player-stat";
      const statName = document.createElement("span");
      statName.textContent = name;
      const statValue = document.createElement("strong");
      statValue.textContent = value;
      item.append(statName, statValue);
      grid.append(item);
    }
    group.append(groupTitle, grid);
    groups.append(group);
  }
  panel.append(heading, groups);
}

function topPlayersByInvolvement(pairs, limit) {
  return [...getPlayerPassTotals(pairs).entries()]
    .map(([name, totals]) => ({ name, involvement: totals.made + totals.received }))
    .sort((a, b) => b.involvement - a.involvement || a.name.localeCompare(b.name))
    .slice(0, limit)
    .map((player) => player.name);
}

function visibleNetworkPlayers(pairs) {
  return topPlayersByInvolvement(pairs, Number($("#network-limit").value));
}

function drawHeatmap(pairs) {
  const container = $("#heatmap");
  container.replaceChildren();
  if (!pairs.length) {
    container.textContent = "No connections meet this filter.";
    container.classList.add("is-collapsed");
    $("#heatmap-expand").hidden = true;
    return;
  }
  const names = topPlayersByInvolvement(pairs, Number($("#heatmap-limit").value));
  const selectedPlayers = new Set(names);
  const heatmapPairs = pairs.filter((pair) => selectedPlayers.has(pair.from) && selectedPlayers.has(pair.to));
  const minPasses = Math.min(...heatmapPairs.map((pair) => pair.passes));
  const maxPasses = Math.max(...heatmapPairs.map((pair) => pair.passes));
  const pairMap = new Map(heatmapPairs.map((pair) => [`${pair.from}\u0000${pair.to}`, pair]));
  const table = document.createElement("table");
  table.className = "heatmap-table";
  table.setAttribute("aria-label", "Pass counts by passer and recipient");
  const head = document.createElement("thead");
  const headingRow = document.createElement("tr");
  const corner = document.createElement("th");
  corner.scope = "col";
  corner.textContent = "PASSER ↓ / TO →";
  headingRow.append(corner);
  for (const recipient of names) {
    const heading = document.createElement("th");
    heading.scope = "col";
    heading.textContent = abbreviate(recipient);
    heading.title = recipient;
    headingRow.append(heading);
  }
  head.append(headingRow);
  const body = document.createElement("tbody");
  for (const passer of names) {
    const row = document.createElement("tr");
    const heading = document.createElement("th");
    heading.scope = "row";
    heading.textContent = abbreviate(passer);
    heading.title = passer;
    row.append(heading);
    for (const recipient of names) {
      const cell = document.createElement("td");
      const pair = pairMap.get(`${passer}\u0000${recipient}`);
      if (pair) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = `heatmap-cell${pair.sourceIndex === selectedPairIndex ? " selected" : ""}`;
        button.textContent = number(pair.passes);
        button.title = `${passer} → ${recipient}: ${number(pair.passes)} passes`;
        button.setAttribute("aria-label", button.title);
        button.style.backgroundColor = volumeColor(pair.passes, minPasses, maxPasses);
        bindPairHighlight(button, pair.sourceIndex);
        button.addEventListener("click", () => selectPair(pair.sourceIndex));
        cell.append(button);
      } else {
        const empty = document.createElement("span");
        empty.className = "heatmap-empty";
        empty.textContent = "—";
        cell.append(empty);
      }
      row.append(cell);
    }
    body.append(row);
  }
  table.append(head, body);
  container.append(table);
  container.classList.toggle("is-collapsed", !heatmapExpanded);
  const expandButton = $("#heatmap-expand");
  expandButton.hidden = false;
  expandButton.textContent = heatmapExpanded ? "Collapse" : "Expand";
  expandButton.setAttribute("aria-expanded", String(heatmapExpanded));
}

function drawEfficiencyChart(pairs) {
  const svg = $("#efficiency-chart");
  svg.replaceChildren();
  const width = Math.max(svg.clientWidth, 360);
  const height = svg.clientHeight || 340;
  const margin = { top: 16, right: 18, bottom: 52, left: 58 };
  const plotWidth = width - margin.left - margin.right;
  const plotHeight = height - margin.top - margin.bottom;
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  if (!pairs.length) {
    chartBrushConfigs.delete(svg);
    $("#efficiency-reset").hidden = true;
    chartText(svg, width / 2, height / 2, "No connections meet this filter.", "chart-empty", "middle");
    return;
  }
  const maxPasses = Math.max(...pairs.map((pair) => pair.passes), 1);
  const maxPointsPerPass = Math.max(...pairs.map((pair) => pair.pointsPerPass), 0.1);
  const domain = chartZoom.efficiency || {
    xMin: 0,
    xMax: Math.sqrt(maxPasses),
    yMin: 0,
    yMax: maxPointsPerPass
  };
  const x = (passes) => margin.left
    + (Math.sqrt(passes) - domain.xMin) / (domain.xMax - domain.xMin) * plotWidth;
  const y = (value) => margin.top + plotHeight
    - (value - domain.yMin) / (domain.yMax - domain.yMin) * plotHeight;
  for (let tick = 0; tick <= 4; tick += 1) {
    const fraction = tick / 4;
    const tickY = margin.top + plotHeight * (1 - fraction);
    const tickX = margin.left + plotWidth * fraction;
    const tickXValue = domain.xMin + (domain.xMax - domain.xMin) * fraction;
    const tickYValue = domain.yMin + (domain.yMax - domain.yMin) * fraction;
    svg.append(createSvg("line", { x1: margin.left, y1: tickY, x2: width - margin.right, y2: tickY, class: "chart-grid" }));
    svg.append(createSvg("line", { x1: tickX, y1: margin.top, x2: tickX, y2: margin.top + plotHeight, class: "chart-grid" }));
    chartText(svg, margin.left - 8, tickY + 3, decimal(tickYValue, 2), "chart-tick", "end");
    chartText(svg, tickX, height - margin.bottom + 17, number(tickXValue * tickXValue), "chart-tick", "middle");
  }
  svg.append(
    createSvg("line", { x1: margin.left, y1: margin.top + plotHeight, x2: width - margin.right, y2: margin.top + plotHeight, class: "chart-axis" }),
    createSvg("line", { x1: margin.left, y1: margin.top, x2: margin.left, y2: margin.top + plotHeight, class: "chart-axis" })
  );
  chartText(svg, margin.left + plotWidth / 2, height - 7, "Passes (sqrt scale)", "chart-axis-label", "middle");
  const yLabel = chartText(svg, 14, margin.top + plotHeight / 2, "Points per pass", "chart-axis-label", "middle");
  yLabel.setAttribute("transform", `rotate(-90 14 ${margin.top + plotHeight / 2})`);
  for (const pair of pairs) {
    const transformedPasses = Math.sqrt(pair.passes);
    if (transformedPasses < domain.xMin || transformedPasses > domain.xMax
      || pair.pointsPerPass < domain.yMin || pair.pointsPerPass > domain.yMax) continue;
    const point = createSvg("circle", {
      cx: x(pair.passes),
      cy: y(pair.pointsPerPass),
      r: 5,
      class: `chart-point${pair.sourceIndex === selectedPairIndex ? " selected" : ""}`,
      tabindex: "0",
      role: "button",
      "aria-label": `${pair.from} to ${pair.to}: ${pair.passes} passes, ${decimal(pair.pointsPerPass)} points per pass`
    });
    bindPairHighlight(point, pair.sourceIndex);
    const title = createSvg("title");
    title.textContent = `${pair.from} → ${pair.to}\n${number(pair.passes)} passes · ${decimal(pair.pointsPerPass)} points per pass`;
    point.append(title);
    point.addEventListener("click", () => selectPair(pair.sourceIndex));
    point.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        selectPair(pair.sourceIndex);
      }
    });
    svg.append(point);
  }
  attachChartBrush(
    svg,
    "efficiency",
    { left: margin.left, right: width - margin.right, top: margin.top, bottom: margin.top + plotHeight },
    ({ left, right, top, bottom }) => ({
      xMin: domain.xMin + (left - margin.left) / plotWidth * (domain.xMax - domain.xMin),
      xMax: domain.xMin + (right - margin.left) / plotWidth * (domain.xMax - domain.xMin),
      yMin: domain.yMin + (margin.top + plotHeight - bottom) / plotHeight * (domain.yMax - domain.yMin),
      yMax: domain.yMin + (margin.top + plotHeight - top) / plotHeight * (domain.yMax - domain.yMin)
    }),
    drawEfficiencyChart
  );
}

function drawInvolvementChart(pairs) {
  const svg = $("#involvement-chart");
  svg.replaceChildren();
  const width = Math.max(svg.clientWidth, 360);
  const height = svg.clientHeight || 340;
  const margin = { top: 18, right: 22, bottom: 48, left: 56 };
  const plotWidth = width - margin.left - margin.right;
  const plotHeight = height - margin.top - margin.bottom;
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  if (!pairs.length) {
    chartBrushConfigs.delete(svg);
    $("#involvement-reset").hidden = true;
    chartText(svg, width / 2, height / 2, "No connections meet this filter.", "chart-empty", "middle");
    return;
  }
  const totals = new Map();
  for (const pair of pairs) {
    const passer = totals.get(pair.from) || { made: 0, received: 0 };
    passer.made += pair.passes;
    totals.set(pair.from, passer);
    const recipient = totals.get(pair.to) || { made: 0, received: 0 };
    recipient.received += pair.passes;
    totals.set(pair.to, recipient);
  }
  const players = [...totals.entries()].map(([name, value]) => ({ name, ...value }));
  const maxPasses = Math.max(...players.flatMap((player) => [player.made, player.received]), 1);
  const domain = chartZoom.involvement || {
    xMin: 0, xMax: maxPasses, yMin: 0, yMax: maxPasses
  };
  const x = (value) => margin.left
    + (value - domain.xMin) / (domain.xMax - domain.xMin) * plotWidth;
  const y = (value) => margin.top + plotHeight
    - (value - domain.yMin) / (domain.yMax - domain.yMin) * plotHeight;
  for (let tick = 0; tick <= 4; tick += 1) {
    const fraction = tick / 4;
    const tickXValue = domain.xMin + (domain.xMax - domain.xMin) * fraction;
    const tickYValue = domain.yMin + (domain.yMax - domain.yMin) * fraction;
    const tickX = x(tickXValue);
    const tickY = y(tickYValue);
    svg.append(createSvg("line", { x1: margin.left, y1: tickY, x2: width - margin.right, y2: tickY, class: "chart-grid" }));
    svg.append(createSvg("line", { x1: tickX, y1: margin.top, x2: tickX, y2: margin.top + plotHeight, class: "chart-grid" }));
    chartText(svg, margin.left - 8, tickY + 3, number(tickYValue), "chart-tick", "end");
    chartText(svg, tickX, height - margin.bottom + 17, number(tickXValue), "chart-tick", "middle");
  }
  svg.append(
    createSvg("line", { x1: margin.left, y1: margin.top + plotHeight, x2: width - margin.right, y2: margin.top + plotHeight, class: "chart-axis" }),
    createSvg("line", { x1: margin.left, y1: margin.top, x2: margin.left, y2: margin.top + plotHeight, class: "chart-axis" })
  );
  chartText(svg, margin.left + plotWidth / 2, height - 7, "Passes made", "chart-axis-label", "middle");
  const yLabel = chartText(svg, 14, margin.top + plotHeight / 2, "Passes received", "chart-axis-label", "middle");
  yLabel.setAttribute("transform", `rotate(-90 14 ${margin.top + plotHeight / 2})`);
  players.sort((a, b) => b.made + b.received - a.made - a.received);
  players.forEach((player, index) => {
    if (player.made < domain.xMin || player.made > domain.xMax
      || player.received < domain.yMin || player.received > domain.yMax) return;
    const group = createSvg("g", {
      class: "involvement-player",
      tabindex: "0",
      role: "button",
      "aria-label": `${player.name}: ${number(player.made)} passes made, ${number(player.received)} passes received`
    });
    const point = createSvg("circle", {
      cx: x(player.made),
      cy: y(player.received),
      r: 5,
      class: "chart-point involvement-point"
    });
    const title = createSvg("title");
    title.textContent = `${player.name}\n${number(player.made)} made · ${number(player.received)} received`;
    point.append(title);
    group.append(point);
    const pointX = x(player.made);
    const pointY = y(player.received);
    const alignRight = pointX > width - margin.right - 90 || (index % 2 && pointX > margin.left + 90);
    const labelX = pointX + (alignRight ? -8 : 8);
    const labelY = Math.max(margin.top + 10, pointY - 8);
    chartText(group, labelX, labelY, abbreviate(player.name), "involvement-label", alignRight ? "end" : "start");
    const relatedPair = pairs.find((pair) => pair.from === player.name || pair.to === player.name);
    const selectPlayer = () => {
      if (relatedPair) selectPair(relatedPair.sourceIndex);
    };
    group.addEventListener("click", selectPlayer);
    group.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        selectPlayer();
      }
    });
    svg.append(group);
  });
  attachChartBrush(
    svg,
    "involvement",
    { left: margin.left, right: width - margin.right, top: margin.top, bottom: margin.top + plotHeight },
    ({ left, right, top, bottom }) => ({
      xMin: domain.xMin + (left - margin.left) / plotWidth * (domain.xMax - domain.xMin),
      xMax: domain.xMin + (right - margin.left) / plotWidth * (domain.xMax - domain.xMin),
      yMin: domain.yMin + (margin.top + plotHeight - bottom) / plotHeight * (domain.yMax - domain.yMin),
      yMax: domain.yMin + (margin.top + plotHeight - top) / plotHeight * (domain.yMax - domain.yMin)
    }),
    drawInvolvementChart
  );
}

function renderSupplementalVisuals() {
  drawHeatmap(currentPairs);
  drawEfficiencyChart(currentPairs);
  drawInvolvementChart(currentPairs);
}

function drawNetwork(pairs) {
  const svg = $("#network");
  svg.replaceChildren();
  const names = visibleNetworkPlayers(pairs);
  const selectedPlayers = new Set(names);
  const visible = pairs.filter((pair) => selectedPlayers.has(pair.from) && selectedPlayers.has(pair.to));
  $("#network-empty").hidden = names.length > 0;
  if (selectedNetworkPlayer && !names.includes(selectedNetworkPlayer)) {
    selectedNetworkPlayer = null;
  }
  renderPlayerBreakdown(pairs, selectedNetworkPlayer);
  if (!names.length) return;

  const width = Math.max(svg.clientWidth, 450);
  const height = svg.clientHeight || 330;
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  const centerX = width / 2;
  const centerY = height / 2;
  const playerPassTotals = getPlayerPassTotals(pairs);
  const maxInvolvement = Math.max(...names.map((name) => {
    const totals = playerPassTotals.get(name);
    return totals ? totals.made + totals.received : 0;
  }), 1);
  const maxPasses = Math.max(...visible.map((pair) => pair.passes), 1);
  const minPasses = Math.min(...visible.map((pair) => pair.passes), maxPasses);
  const playerInvolvement = new Map(names.map((name) => {
    const totals = playerPassTotals.get(name);
    return [name, totals ? totals.made + totals.received : 0];
  }));
  const nodeRadii = new Map(names.map((name) => [
    name,
    12 + 34 * (playerInvolvement.get(name) / maxInvolvement) ** 0.65
  ]));
  const positions = new Map(names.map((name, index) => {
    const angle = index * 2.399963229728653;
    const spread = Math.sqrt((index + 0.5) / names.length);
    return [name, {
      x: centerX + Math.cos(angle) * width * 0.3 * spread,
      y: centerY + Math.sin(angle) * height * 0.3 * spread
    }];
  }));
  const links = visible.map((pair) => ({
    fromName: pair.from,
    toName: pair.to,
    strength: 0.25 + 0.75 * Math.sqrt(pair.passes / maxPasses)
  }));
  const maxDimension = Math.min(width, height);
  const nodeGap = Math.min(width, height) * 0.045 / Math.sqrt(names.length / 5);
  const keepInBounds = (name) => {
    const position = positions.get(name);
    const radius = nodeRadii.get(name);
    position.x = Math.min(width - radius - 8, Math.max(radius + 8, position.x));
    position.y = Math.min(height - radius - 24, Math.max(radius + 8, position.y));
  };
  for (let iteration = 0; iteration < 240; iteration += 1) {
    const forces = new Map(names.map((name) => [name, { x: 0, y: 0 }]));
    for (let first = 0; first < names.length; first += 1) {
      for (let second = first + 1; second < names.length; second += 1) {
        const firstName = names[first];
        const secondName = names[second];
        const firstPosition = positions.get(firstName);
        const secondPosition = positions.get(secondName);
        let dx = secondPosition.x - firstPosition.x;
        let dy = secondPosition.y - firstPosition.y;
        let distance = Math.hypot(dx, dy);
        if (distance < 0.01) {
          dx = (first + 1) * 0.37;
          dy = (second + 1) * 0.23;
          distance = Math.hypot(dx, dy);
        }
        const minimumDistance = nodeRadii.get(firstName) + nodeRadii.get(secondName) + nodeGap;
        const push = Math.max(0, minimumDistance - distance) * 0.24 + 650 / (distance * distance);
        const forceX = dx / distance * push;
        const forceY = dy / distance * push;
        forces.get(firstName).x -= forceX;
        forces.get(firstName).y -= forceY;
        forces.get(secondName).x += forceX;
        forces.get(secondName).y += forceY;
      }
    }
    for (const link of links) {
      const fromPosition = positions.get(link.fromName);
      const toPosition = positions.get(link.toName);
      const dx = toPosition.x - fromPosition.x;
      const dy = toPosition.y - fromPosition.y;
      const distance = Math.hypot(dx, dy) || 1;
      const pull = (distance - maxDimension * 0.25) * 0.0025 * link.strength;
      const forceX = dx / distance * pull;
      const forceY = dy / distance * pull;
      forces.get(link.fromName).x += forceX;
      forces.get(link.fromName).y += forceY;
      forces.get(link.toName).x -= forceX;
      forces.get(link.toName).y -= forceY;
    }
    for (const name of names) {
      const position = positions.get(name);
      const involvementRatio = playerInvolvement.get(name) / maxInvolvement;
      const centerStrength = 0.035 + involvementRatio ** 0.7 * 0.24;
      const force = forces.get(name);
      force.x += (centerX - position.x) * centerStrength;
      force.y += (centerY - position.y) * centerStrength;
      position.x += force.x;
      position.y += force.y;
      keepInBounds(name);
    }
  }
  for (let iteration = 0; iteration < 1000; iteration += 1) {
    let largestOverlap = 0;
    for (let first = 0; first < names.length; first += 1) {
      for (let second = first + 1; second < names.length; second += 1) {
        const firstName = names[first];
        const secondName = names[second];
        const firstPosition = positions.get(firstName);
        const secondPosition = positions.get(secondName);
        let dx = secondPosition.x - firstPosition.x;
        let dy = secondPosition.y - firstPosition.y;
        let distance = Math.hypot(dx, dy);
        if (distance < 0.01) {
          dx = (first + 1) * 0.37;
          dy = (second + 1) * 0.23;
          distance = Math.hypot(dx, dy);
        }
        const minimumDistance = nodeRadii.get(firstName) + nodeRadii.get(secondName) + nodeGap;
        const overlap = minimumDistance - distance;
        if (overlap <= 0) continue;
        largestOverlap = Math.max(largestOverlap, overlap);
        const shift = overlap / 2 + 0.05;
        const shiftX = dx / distance * shift;
        const shiftY = dy / distance * shift;
        firstPosition.x -= shiftX;
        firstPosition.y -= shiftY;
        secondPosition.x += shiftX;
        secondPosition.y += shiftY;
        keepInBounds(firstName);
        keepInBounds(secondName);
      }
    }
    if (largestOverlap <= 0.001) break;
  }
  const bounds = names.reduce((result, name) => {
    const position = positions.get(name);
    result.minX = Math.min(result.minX, position.x);
    result.maxX = Math.max(result.maxX, position.x);
    result.minY = Math.min(result.minY, position.y);
    result.maxY = Math.max(result.maxY, position.y);
    return result;
  }, { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity });
  const maxRadius = Math.max(...nodeRadii.values());
  const availableWidth = width - maxRadius * 2 - 32;
  const availableHeight = height - maxRadius * 2 - 50;
  const scaleX = bounds.maxX > bounds.minX
    ? Math.max(1, availableWidth / (bounds.maxX - bounds.minX))
    : 1;
  const scaleY = bounds.maxY > bounds.minY
    ? Math.max(1, availableHeight / (bounds.maxY - bounds.minY))
    : 1;
  const boundsCenterX = (bounds.minX + bounds.maxX) / 2;
  const boundsCenterY = (bounds.minY + bounds.maxY) / 2;
  for (const name of names) {
    const position = positions.get(name);
    position.x = centerX + (position.x - boundsCenterX) * scaleX;
    position.y = centerY + (position.y - boundsCenterY) * scaleY;
    keepInBounds(name);
  }
  const defs = createSvg("defs");
  for (const [index, name] of names.entries()) {
    const position = positions.get(name);
    const clip = createSvg("clipPath", { id: `player-headshot-clip-${index}` });
    clip.append(createSvg("circle", {
      cx: position.x,
      cy: position.y,
      r: nodeRadii.get(name) - 1
    }));
    defs.append(clip);
  }
  svg.append(defs);

  for (const pair of visible) {
    const source = positions.get(pair.from);
    const target = positions.get(pair.to);
    const dx = target.x - source.x;
    const dy = target.y - source.y;
    const distance = Math.hypot(dx, dy) || 1;
    const bend = (pair.sourceIndex % 2 ? 1 : -1) * (24 + pair.sourceIndex % 4 * 3);
    const controlX = (source.x + target.x) / 2 - dy / distance * bend;
    const controlY = (source.y + target.y) / 2 + dx / distance * bend;
    const path = createSvg("path", {
      d: `M ${source.x} ${source.y} Q ${controlX} ${controlY} ${target.x} ${target.y}`,
      class: `edge-line${selectedPairIndex === pair.sourceIndex ? " selected" : ""}`,
      tabindex: "0",
      role: "button",
      "aria-label": `${pair.from} to ${pair.to}: ${number(pair.passes)} passes`,
      stroke: "#fff",
      "stroke-width": 0.5 + 2.5 * ((pair.passes - minPasses) / Math.max(maxPasses - minPasses, 1)) ** 0.8,
      "stroke-opacity": 0.12 + 0.88 * ((pair.passes - minPasses) / Math.max(maxPasses - minPasses, 1)) ** 0.65
    });
    bindPairHighlight(path, pair.sourceIndex);
    path.addEventListener("click", () => selectPair(pair.sourceIndex));
    path.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        selectPair(pair.sourceIndex);
      }
    });
    const title = createSvg("title");
    title.textContent = `${pair.from} → ${pair.to}: ${number(pair.passes)} passes`;
    path.append(title);
    const group = createSvg("g", {
      class: `edge${selectedPairIndex === pair.sourceIndex ? " selected" : ""}`
    });
    group.append(path);
    svg.append(group);
  }

  const playerIds = new Map();
  for (const pair of pairs) {
    if (pair.fromPlayerId && /^\d{1,10}$/.test(String(pair.fromPlayerId))) {
      playerIds.set(pair.from, String(pair.fromPlayerId));
    }
    if (pair.toPlayerId && /^\d{1,10}$/.test(String(pair.toPlayerId))) {
      playerIds.set(pair.to, String(pair.toPlayerId));
    }
  }
  for (const [index, name] of names.entries()) {
    const position = positions.get(name);
    const selected = selectedNetworkPlayer === name;
    const group = createSvg("g", {
      class: `node${selected ? " selected" : ""}`,
      role: "button",
      tabindex: "0",
      "aria-label": `Show passing stats for ${name}`,
      "aria-pressed": String(selected)
    });
    const totals = playerPassTotals.get(name) || { made: 0, received: 0 };
    const involvement = totals.made + totals.received;
    const radius = nodeRadii.get(name);
    const node = createSvg("circle", {
      cx: position.x,
      cy: position.y,
      r: radius,
      class: "node-background"
    });
    const title = createSvg("title");
    title.textContent = `${name}: ${number(totals.made)} passes made, ${number(totals.received)} received`;
    node.append(title);
    group.append(node);
    const fallback = createSvg("text", {
      x: position.x,
      y: position.y + 4,
      class: "node-initials"
    });
    fallback.textContent = name.split(/[\s,]+/).filter(Boolean).map((part) => part[0]).slice(0, 2).join("").toUpperCase();
    group.append(fallback);
    const playerId = playerIds.get(name);
    if (playerId) {
      const headshot = createSvg("image", {
        x: position.x - radius + 1,
        y: position.y - radius + 1,
        width: (radius - 1) * 2,
        height: (radius - 1) * 2,
        preserveAspectRatio: "xMidYMid slice",
        "clip-path": `url(#player-headshot-clip-${index})`,
        href: `https://cdn.nba.com/headshots/nba/latest/1040x760/${playerId}.png`,
        class: "node-headshot"
      });
      headshot.addEventListener("error", () => headshot.setAttribute("visibility", "hidden"), { once: true });
      group.append(headshot);
    }
    group.append(createSvg("circle", {
      cx: position.x,
      cy: position.y,
      r: radius,
      class: "node-outline"
    }));
    const labelY = Math.min(height - 7, position.y + radius + 15);
    const label = createSvg("text", { x: position.x, y: labelY, class: "node-label" });
    label.textContent = abbreviate(name);
    group.append(label);
    const groupTitle = createSvg("title");
    groupTitle.textContent = `${name}: ${number(involvement)} combined passes given and received`;
    group.prepend(groupTitle);
    const selectPlayer = () => {
      selectedNetworkPlayer = selectedNetworkPlayer === name ? null : name;
      renderPlayerBreakdown(pairs, selectedNetworkPlayer);
      drawNetwork(pairs);
    };
    group.addEventListener("click", selectPlayer);
    group.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        selectPlayer();
      }
    });
    svg.append(group);
  }
}

function selectPair(index) {
  selectedPairIndex = selectedPairIndex === index ? null : index;
  if (selectedPairIndex === null) {
    $("#detail-title").textContent = "Select a connection";
    $("#detail-hint").textContent = "Choose a connection in the heatmap, chart, or leaderboard to inspect the pair.";
    $("#pair-stats").replaceChildren();
    renderTable();
    drawNetwork(currentPairs);
    renderSupplementalVisuals();
    return;
  }
  const pair = currentPairs.find((item) => item.sourceIndex === index);
  if (!pair) return;
  $("#detail-title").textContent = `${abbreviate(pair.from)} → ${abbreviate(pair.to)}`;
  $("#detail-hint").textContent = `${pair.from} passed to ${pair.to} ${number(pair.passes)} times in this sample.`;
  const metrics = [
    ["Passes", number(pair.passes)],
    ["Share of passer's recorded passes", `${decimal(pair.passerShare * 100, 1)}%`],
    ["Passes in reverse direction", number(pair.reversePasses)],
    ["Two-way balance", `${decimal(pair.reciprocity * 100, 1)}%`],
    ["Assists", `${number(pair.assists)} (${decimal(pair.assistRate * 100, 1)}%)`],
    ["Shot attempts", number(pair.fga)],
    ["Shot attempts per pass", decimal(pair.attemptRate)],
    ["Shot conversion", `${decimal(pair.fgPct * 100, 1)}%`],
    ["Points after pass", number(pair.points)],
    ["Points per pass", decimal(pair.pointsPerPass)]
  ];
  if (pair.turnovers !== null) {
    metrics.push(
      ["Pair turnovers", number(pair.turnovers)],
      ["Turnovers per 100 passes", decimal(pair.turnovers / pair.passes * 100, 1)]
    );
  }
  $("#pair-stats").replaceChildren(...metrics.map(([label, value]) => {
    const row = document.createElement("div");
    row.className = "pair-metric";
    const name = document.createElement("span");
    name.textContent = label;
    const result = document.createElement("strong");
    result.textContent = value;
    row.append(name, result);
    return row;
  }));
  renderTable();
  drawNetwork(currentPairs);
  renderSupplementalVisuals();
}

function renderTable() {
  const body = $("#pairs-table");
  const { key, direction } = leaderboardSort;
  const sorted = [...currentPairs].sort((a, b) => {
    let comparison;
    if (key === "pair") {
      comparison = a.from.localeCompare(b.from) || a.to.localeCompare(b.to);
    } else {
      comparison = a[key] - b[key];
    }
    if (comparison === 0) comparison = a.from.localeCompare(b.from) || a.to.localeCompare(b.to);
    return (direction === "asc" ? 1 : -1) * comparison;
  });
  const limit = $("#leaderboard-limit").value;
  const displayed = limit === "all" ? sorted : sorted.slice(0, Number(limit));
  body.replaceChildren(...displayed.map((pair) => {
    const row = document.createElement("tr");
    if (pair.sourceIndex === selectedPairIndex) row.classList.add("selected");
    row.tabIndex = 0;
    bindPairHighlight(row, pair.sourceIndex);
    row.addEventListener("click", () => selectPair(pair.sourceIndex));
    row.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        selectPair(pair.sourceIndex);
      }
    });
    const values = [
      `${abbreviate(pair.from)} → ${abbreviate(pair.to)}`,
      number(pair.passes),
      `${decimal(pair.passerShare * 100, 1)}%`,
      number(pair.reversePasses),
      `${decimal(pair.reciprocity * 100, 1)}%`,
      decimal(pair.attemptRate, 2),
      number(pair.assists),
      number(pair.fga),
      `${decimal(pair.fgPct * 100, 1)}%`,
      decimal(pair.pointsPerPass)
    ];
    for (const value of values) {
      const cell = document.createElement("td");
      cell.textContent = value;
      row.append(cell);
    }
    return row;
  }));
  $("#no-pairs").hidden = currentPairs.length > 0;
  $("#leaderboard-count").textContent = currentPairs.length
    ? `Showing ${number(displayed.length)} of ${number(currentPairs.length)} connections`
    : "";
  for (const header of document.querySelectorAll(".table-panel thead th[data-sort]")) {
    const active = header.dataset.sort === key;
    const sortedDirection = active ? (direction === "asc" ? "ascending" : "descending") : "none";
    header.setAttribute("aria-sort", sortedDirection);
    const indicator = header.querySelector(".sort-button span");
    indicator.textContent = active ? (direction === "asc" ? "↑" : "↓") : "";
  }
}

function showDataset(pairs, label, statusMessage = "") {
  currentPairs = summarizePairs(pairs);
  selectedPairIndex = null;
  selectedNetworkPlayer = null;
  highlightedPairIndex = null;
  chartZoom.efficiency = null;
  chartZoom.involvement = null;
  $("#efficiency-reset").hidden = true;
  $("#involvement-reset").hidden = true;
  $("#source-label").textContent = label;
  $("#welcome").hidden = true;
  dashboard.hidden = false;
  displaySummary(currentPairs);
  renderInsights(currentPairs);
  renderTable();
  drawNetwork(currentPairs);
  renderSupplementalVisuals();
  $("#detail-title").textContent = "Select a connection";
  $("#detail-hint").textContent = "Choose a connection in the heatmap, chart, or leaderboard to inspect the pair.";
  $("#pair-stats").replaceChildren();
  setStatus(statusMessage || `${number(currentPairs.length)} pair-level connections loaded.`, "success");
}

async function loadFromNba() {
  const button = $("#load-button");
  button.disabled = true;
  const view = $("#passing-view").value;
  const team = teams.find((item) => item.id === selectedTeamId);
  const season = $("#season-select").value;
  setStatus(view === "opponents"
    ? "Loading opponent passing data across the league. This makes one request per opposing team and may take 30 seconds or longer…"
    : "Loading the team player list, then requesting teammate-level passing data…");
  const params = new URLSearchParams({
    teamId: selectedTeamId,
    view,
    season,
    seasonType: $("#season-type").value,
    lastNGames: $("#game-window").value === "custom" ? "0" : $("#game-window").value,
    dateFrom: $("#game-window").value === "custom" ? dateParam($("#date-from").value) : "",
    dateTo: $("#game-window").value === "custom" ? dateParam($("#date-to").value) : ""
  });
  try {
    const response = await fetch(`/api/passing?${params}`);
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || `Request failed (${response.status}).`);
    const pairs = parseNbaPassingResponse(result);
    const label = view === "opponents"
      ? `All opponents vs. ${team.abbr} · ${season}`
      : `${team.name} · ${season}`;
    const coverageMessage = view === "opponents" && result.coverage
      ? `${number(pairs.length)} pair-level connections loaded from ${number(result.coverage.teamsQueried)} opposing teams (${number(result.coverage.teamsWithPassingData)} with recorded passing data).`
      : "";
    showDataset(pairs, label, coverageMessage);
  } catch (error) {
    setStatus(error.message, "error");
  } finally {
    button.disabled = false;
  }
}

async function importDataFile(file) {
  try {
    const contents = await file.text();
    const isJson = file.name.toLowerCase().endsWith(".json");
    const pairs = isJson
      ? parseNbaPassingResponse(JSON.parse(contents))
      : parsePairCsv(contents);
    showDataset(pairs, `${isJson ? "NBA Stats JSON" : "CSV"} · ${file.name}`);
  } catch (error) {
    setStatus(error instanceof SyntaxError
      ? "Could not parse this JSON file. Choose a raw NBA Stats PlayerDashPtPass response."
      : error.message, "error");
  }
}

initializeSeasonSelector();
renderTeamPicker();
$("#team-scroll-left").addEventListener("click", () => {
  $("#team-carousel").scrollBy({ left: -360, behavior: "smooth" });
});
$("#team-scroll-right").addEventListener("click", () => {
  $("#team-carousel").scrollBy({ left: 360, behavior: "smooth" });
});
$("#game-window").addEventListener("change", (event) => {
  const customRange = event.target.value === "custom";
  $("#custom-date-range").hidden = !customRange;
});
$("#passing-view").addEventListener("change", (event) => {
  const opponentView = event.target.value === "opponents";
  const gameWindow = $("#game-window");
  for (const option of gameWindow.options) {
    option.disabled = opponentView && !["0", "custom"].includes(option.value);
  }
  if (opponentView && ["5", "10", "20"].includes(gameWindow.value)) {
    gameWindow.value = "0";
  }
  $("#opponent-view-note").hidden = !opponentView;
});
$("#load-button").addEventListener("click", loadFromNba);
$("#leaderboard-limit").addEventListener("change", renderTable);
document.querySelectorAll(".sort-button").forEach((button) => {
  button.addEventListener("click", () => {
    if (leaderboardSort.key === button.dataset.sort) {
      leaderboardSort.direction = leaderboardSort.direction === "asc" ? "desc" : "asc";
    } else {
      leaderboardSort = {
        key: button.dataset.sort,
        direction: button.dataset.sort === "pair" ? "asc" : "desc"
      };
    }
    renderTable();
  });
});
$("#network-limit").addEventListener("change", () => {
  drawNetwork(currentPairs);
});
$("#heatmap-limit").addEventListener("change", () => {
  drawHeatmap(currentPairs);
});
$("#heatmap-expand").addEventListener("click", () => {
  heatmapExpanded = !heatmapExpanded;
  drawHeatmap(currentPairs);
});
$("#efficiency-reset").addEventListener("click", () => {
  resetChartZoom("efficiency", drawEfficiencyChart);
});
$("#involvement-reset").addEventListener("click", () => {
  resetChartZoom("involvement", drawInvolvementChart);
});
$("#csv-input").addEventListener("change", (event) => {
  const file = event.target.files?.[0];
  if (file) void importDataFile(file);
  event.target.value = "";
});
window.addEventListener("resize", () => {
  if (!dashboard.hidden) {
    drawNetwork(currentPairs);
    renderSupplementalVisuals();
  }
});
