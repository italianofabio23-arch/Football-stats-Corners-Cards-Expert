"use strict";

// ==========================================
// FOOTBALL STATS V5 EXPERT
// BLOCCO 1 - Configurazione e controlli pagina
// ==========================================

const searchBtn = document.getElementById("searchBtn");
const resultsContainer = document.getElementById("resultsContainer");
const resultsInfo = document.getElementById("resultsInfo");
const matchesCount = document.getElementById("matchesCount");

const presetButtons = document.querySelectorAll(".preset");
const windowButtons = document.querySelectorAll(".window-btn");
const leagueCheckboxes = document.querySelectorAll(
  '.league-grid input[type="checkbox"]'
);

let selectedStrategy = "Corner";
let selectedDays = 1;
// ======================================================
// STORICO AUTOMATICO CORNER & CARDS
// ======================================================

const HISTORY_STORAGE_KEY = "corner_cards_prediction_history_v1";
// V76.1 - INDEXEDDB STORAGE ENGINE

let v76DatabasePromise = null;

function openV76Database() {
  if (v76DatabasePromise) {
    return v76DatabasePromise;
  }

  v76DatabasePromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(
      "V76_SMART_HISTORY_DB", 1
    );

    request.onupgradeneeded = () => {
      const db = request.result;

      if (!db.objectStoreNames.contains("cache")) {
        db.createObjectStore("cache");
      }
    };

    request.onsuccess = () => {
      const db = request.result;

      db.onversionchange = () => {
        db.close();
        v76DatabasePromise = null;
      };

      resolve(db);
    };

    request.onerror = () => {
      reject(request.error);
    };
  }).catch(error => {
    v76DatabasePromise = null;
    throw error;
  });

  return v76DatabasePromise;
}

async function v76ReadStorage(key) {
  const db = await openV76Database();

  return new Promise((resolve, reject) => {
    const tx = db.transaction("cache", "readonly");
    const request = tx.objectStore("cache").get(key);

    request.onsuccess = () => {
      resolve(request.result || {});
    };

    request.onerror = () => {
      reject(request.error);
    };
  });
}

async function v76WriteStorage(key, value) {
  const db = await openV76Database();

  return new Promise((resolve, reject) => {
    const tx = db.transaction("cache", "readwrite");

    tx.objectStore("cache").put(value, key);

    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}
// V81.1 - INDEXEDDB HISTORY CONNECTION

function loadPredictionHistory() {

  return window.V81History.read();
}

async function savePredictionHistory(history) {

  try {

    return await window.V81History.save(history);

  } catch (error) {

    const info =
      document.getElementById("v6BackupInfo");

    if (info) {

      info.textContent =
        "ATTENZIONE: storico non salvato. " +
        error.message;
    }

    throw error;
  }
}

function getBestHistoryMarket(markets) {
  if (!Array.isArray(markets) || !markets.length) {
    return null;
  }

  return markets
    .filter(
      (market) =>
        Number.isFinite(Number(market?.percent)) &&
        Number.isFinite(Number(market?.line))
    )
    .sort(
      (a, b) =>
        Number(b.percent) -
        Number(a.percent)
    )[0] || null;
}
async function recordPredictionHistory(match) {
  const prediction = match?.cornerCardPrediction;

  if (!prediction) {
    return;
  }

  // ANTI-FALSE: registra solo pronostici pre-match
  const rawStatus =
    match?.raw?.fixture?.status?.short ??
    match?.raw?.status ??
    match?.status ??
    "";

  const matchStatus = String(rawStatus)
    .trim()
    .toUpperCase();

  const kickoff = Date.parse(
    match?.raw?.fixture?.date ??
    match?.raw?.utcDate ??
    match?.date ??
    ""
  );

  if (
    !Number.isFinite(kickoff) ||
    kickoff <= Date.now() ||
    !["NS", "SCHEDULED", "TIMED"].includes(matchStatus)
  ) {
    return;
  }
  
  const history = loadPredictionHistory();

  
const raw = match.raw;
const fixtureId = Number(raw?.fixture?.id);
const leagueId = Number(raw?.league?.id);
const season = Number(raw?.league?.season);
const homeId = Number(raw?.teams?.home?.id);
const awayId = Number(raw?.teams?.away?.id);

if (![fixtureId, leagueId, season, homeId, awayId]
  .every(id => Number.isSafeInteger(id) && id > 0)) return;

const baseData = {
  fixtureId, leagueId, season, homeId, awayId,
  home: match.home || "",
  away: match.away || "",
  league: match.league || "",
  date: new Date(kickoff).toISOString(),
  sampleSize: Number(prediction.sampleSize) || 0,
  source: "prematch-model",
  validationVersion: 85,
  status: "pending"
};
  

  

const selections = [
  {
    type: "corner",
    markets: prediction?.corners?.markets?.markets,
    confidence: Number(
      match?.cornerCardConfidence?.corner
    ) || 0
  },
  {
    type: "cards",
    markets: prediction?.yellowCards?.markets?.markets,
    confidence: Number(
      match?.cornerCardConfidence?.cards
    ) || 0
  },
  {
    type: "corner-home",
    markets: prediction?.corners?.homeMarkets?.markets,
    confidence: calculateCornerCardConfidence(
      prediction, "corner-home"
    )
  },
  {
    type: "corner-away",
    markets: prediction?.corners?.awayMarkets?.markets,
    confidence: calculateCornerCardConfidence(
      prediction, "corner-away"
    )
  },
  {
    type: "cards-home",
    markets: prediction?.yellowCards?.homeMarkets?.markets,
    confidence: calculateCornerCardConfidence(
      prediction, "cards-home"
    )
  },
  {
    type: "cards-away",
    markets: prediction?.yellowCards?.awayMarkets?.markets,
    confidence: calculateCornerCardConfidence(
      prediction, "cards-away"
    )
  }
].flatMap(({ type, markets, confidence }) =>
  (Array.isArray(markets) ? markets : [])
    .filter((market) =>
      market?.line != null &&
      market?.percent != null &&
      Number.isFinite(Number(market.line)) &&
      Number.isFinite(Number(market.percent)) &&
      Number(market.percent) >= 0 &&
      Number(market.percent) <= 100
    )
    .map((market) => ({
      type,
      market,
      confidence
    }))
);
    
  

  for (const selection of selections) {
    if (!selection.market) {
      continue;
    }

    const line = Number(selection.market.line);
const probability = Number(selection.market.percent);

    
const uniqueId =
  `V85-${fixtureId}-${selection.type}-${line}`;
    

const existingIndex = history.findIndex(
  (item) => item.id === uniqueId
);

const item = {
  ...baseData,
  id: uniqueId,
  type: selection.type,
  line,
  probability,
  
confidence: [
  "corner-home",
  "corner-away",
  "cards-home",
  "cards-away"
].includes(selection.type)
  ? calculateCornerCardConfidence(
      prediction,
      selection.type
    )
  : selection.confidence,
  
  updatedAt: new Date().toISOString()
};




if (existingIndex === -1 && Date.now() < kickoff) {
  
  history.push({
    ...item,
    createdAt: new Date().toISOString(),
    result: null,
    won: null
  });
  }
    
}

await savePredictionHistory(history);
    // V85.6 - ARCHIVIO PRE-MATCH CORNER TOTALI
  const cornerRows =
    match.realAnomalies?.cornerTotalDiagnostic || [];

  if (
    cornerRows.length === 12 &&
    cornerRows.every(d =>
      d.home?.n >= 8 &&
      d.away?.n >= 8 &&
      d.league?.n >= 25
    )
  ) {
    try {
      await window.V813Events.update(current => {
        const id = "V856-CORNER-FT-" + fixtureId;
        if (
          Date.now() >= kickoff ||
          current.some(x => x.id === id)
        ) return current;

        return [...current, {
          ...baseData,
          id,
          model: "V856-CORNER-FT",
          source: "corner-total-diagnostic",
          createdAt: new Date().toISOString(),
          diagnostics: cornerRows,
          result: null
        }];
      });
    } catch (error) {
      console.warn("Archivio Corner FT V85.6:", error);
    }
  }
}

// V85 - AUDIT PREVISIONI REALI

function renderV85HistoryAudit(matches = []) {
  
  const history = loadPredictionHistory();
  const unique = new Map();

  for (const x of history) {
    const created = Date.parse(x.createdAt);
    const kickoff = Date.parse(x.date);
    const p = x.probability;

    if (
      x.validationVersion !== 85 ||
      x.source !== "prematch-model" ||
      ![x.fixtureId, x.leagueId, x.season]
        .every(id => Number.isSafeInteger(id) && id > 0) ||
      !Number.isFinite(x.line) ||
      !Number.isFinite(p) || p < 0 || p > 100 ||
      !Number.isFinite(created) ||
      !Number.isFinite(kickoff) || created >= kickoff
    ) continue;

    const key = [x.fixtureId, x.type, x.line].join("|");
    const old = unique.get(key);

    if (!old || created < Date.parse(old.createdAt)) {
      unique.set(key, x);
    }
  }

  const rows = [...unique.values()];

  const settled = rows.filter(x =>
    x.status === "settled" &&
    typeof x.won === "boolean" &&
    Number.isFinite(x.result) &&
    x.won === (x.result > x.line) &&
    Date.parse(x.settledAt) > Date.parse(x.date) &&
    Date.parse(x.settledAt) <= Date.now()
  );

  const groups = new Map();

  for (const x of settled) {
    const band = Math.min(9, Math.floor(x.probability / 10));
    const key = [
      x.leagueId, x.season, x.type, x.line, band
    ].join("|");

    const g = groups.get(key) || {
      label: x.league + " " + x.season + " | " +
        x.type + " Over " + x.line + " | " +
        band * 10 + "-" + (band + 1) * 10 + "%",
      
n: 0, wins: 0, sum: 0, error: 0, records: []
      
    };

g.records.push(x);
    
    g.n++;
    g.wins += Number(x.won);
    g.sum += x.probability;
    g.error += (x.probability / 100 - Number(x.won)) ** 2;

    groups.set(key, g);
  }


// V85 - VERIFICA TEMPORALE SU ESITI SUCCESSIVI

const review = [...groups.entries()].map(([key,g]) => {
  
  const ordered = [...g.records].sort((a,b) =>
    Date.parse(a.date) - Date.parse(b.date) ||
    a.fixtureId - b.fixtureId
  );

  const first = ordered.slice(0,50);

  const cutoff = first.length === 50
    ? Math.max(...first.map(x => Date.parse(x.settledAt)))
    : Infinity;

  const later = ordered.slice(50).filter(x =>
    Date.parse(x.createdAt) > cutoff
  );

  const stats = items => {
    const n = items.length;
    const wins = items.filter(x => x.won).length;
    const rate = n ? 100*wins/n : 0;
    const mean = n ? items.reduce((s,x) =>
      s+x.probability,0)/n : 0;
    const lower = 100*v83WilsonLower(wins,n);

    return {
      n, wins, rate, mean, lower,
      passed: n >= 50 && lower >= 75 &&
        Math.abs(rate-mean) <= 5
    };
  };

  const training = stats(first);
  const test = stats(later);

  return {
    
...g, key, training, test,
    
    passed: training.passed && test.passed
  };
});
  

  
// V85 - CONFRONTO DELLE PREVISIONI FUTURE
const byFixture = new Map(matches.map(m => [
  Number(m.raw?.fixture?.id), m.raw
]));

const reviewed = new Map(review.map(g => [g.key, g]));

const future = rows.filter(x => {
  const raw = byFixture.get(x.fixtureId);
  const kickoff = Date.parse(x.date);

  return x.status === "pending" && raw &&
    Date.parse(raw.fixture?.date) === kickoff &&
    kickoff > Date.now() &&
    ["NS","TIMED","SCHEDULED"].includes(raw.fixture?.status?.short) &&
    Number(raw.league?.id) === x.leagueId &&
    Number(raw.league?.season) === x.season &&
    Number(raw.teams?.home?.id) === x.homeId &&
    Number(raw.teams?.away?.id) === x.awayId;
});

const comparable = future.filter(x => {
  const band = Math.min(9, Math.floor(x.probability/10));
  const key = [
    x.leagueId,x.season,x.type,x.line,band
  ].join("|");

  return reviewed.get(key)?.passed === true;
});
// V87.4 - SEGNALI VALIDATI DAL CONTROLLO TEMPORALE
window.v87ValidatedCorner = new Set(
  comparable.map(x =>
    [x.fixtureId, x.type, x.line, x.probability].join("|")
  )
);
const coverage = `<div class="market-box">
  <strong>Controllo previsioni future</strong>

  <p>Previsioni registrate nella scansione: ${future.length}</p>

  <p>Con gruppo storico che supera i criteri temporali: ${comparable.length}</p>

  <small>Conteggio di mercati, non di partite. Screening esplorativo: non certifica la singola previsione.</small>

${comparable.length ? `
  <details>
    <summary>Mercati confrontabili - simulazione (${comparable.length})</summary>

    ${comparable.slice(0,30).map(x => {
      const band = Math.min(9, Math.floor(x.probability/10));

      const g = reviewed.get([
        x.leagueId,x.season,x.type,x.line,band
      ].join("|"));

      return `<p>
        <strong>${escapeHtml(x.home)} - ${escapeHtml(x.away)}</strong><br>
        ${escapeHtml(x.type)} Over ${x.line}<br>
        Stima registrata: ${x.probability.toFixed(1)}%<br>
        Test successivo: ${g.test.wins}/${g.test.n}<br>
        Wilson test: ${g.test.lower.toFixed(1)}%
      </p>`;
    }).join("")}

    <small>Massimo 30 mercati. Nessuna indicazione di puntata.</small>
  </details>` : "<p>Nessun mercato confrontabile: verifica temporale non superata o dati insufficienti.</p>"}
  
</div>`;


  return `
  
${coverage}

    <p>Previsioni V85 registrate: ${rows.length}</p>
    <p>In attesa di esito: ${
      rows.filter(x => x.status === "pending").length
    }</p>
    <p>Esiti verificati: ${settled.length}</p>


<p>Gruppi con criteri temporali superati: ${review.filter(g => g.passed).length}/${review.length}</p>


    <details>
      <summary>📊 Verifica per mercato e fascia</summary>

    
${review.sort((a,b) => b.n-a.n)
  
        .slice(0,20).map(g => `
          <p>${escapeHtml(g.label)}<br>
          Esiti: ${g.wins}/${g.n}<br>
          Stima media: ${(g.sum/g.n).toFixed(1)}%<br>
          Frequenza reale: ${(100*g.wins/g.n).toFixed(1)}%<br>
          
Wilson 95%: ${(100*v83WilsonLower(g.wins,g.n)).toFixed(1)}%<br>
Scarto reale - stima: ${(100*g.wins/g.n-g.sum/g.n).toFixed(1)} punti<br>


Campione totale: ${g.n}<br>
Screening iniziale: ${g.training.wins}/${g.training.n}<br>
Test successivo: ${g.test.wins}/${g.test.n}<br>
Wilson test: ${g.test.lower.toFixed(1)}%<br>
Controllo: ${g.passed
  ? "CRITERI TEMPORALI SUPERATI"
  : "VERIFICA NON COMPLETATA O NON SUPERATA"}<br>
  
  
Brier: ${(g.error/g.n).toFixed(3)}</p>

        `).join("") || "<p>Nessun esito V85 verificato.</p>"}

      

<small>Verifica temporale esplorativa, non garanzia di risultati futuri. Massimo 20 gruppi mostrati.</small>


    </details>`;
}

  
let historyUpdateInFlight = null;

function updatePredictionHistoryResults() {
  if (historyUpdateInFlight) return historyUpdateInFlight;
  historyUpdateInFlight = runHistoryResultsDiagnostic()
    .finally(() => { historyUpdateInFlight = null; });
  return historyUpdateInFlight;
}

async function runHistoryResultsDiagnostic() {
  await window.V81History.init();

const history = loadPredictionHistory();
  const cache = new Map();
  // V79 - SMART HISTORY BUDGET

let historyRequests = 0;

const maxHistoryRequests =
  v6SearchMetrics ? 20 : 100;
  const updates = new Map();
  const d = {
    due: 0, found: 0, finished: 0, stats: 0,
    invalid: 0, errors: 0, saved: 0, verified: 0,
    firstIssue: ""
  };

  function issue(item, message) {
    if (!d.firstIssue) {
      d.firstIssue = item.fixtureId + ": " + message;
    }
  }

  function get(key, path, params) {
    if (!cache.has(key)) {
      if (historyRequests >= maxHistoryRequests) {
  throw new Error("Budget storico raggiunto");
}

historyRequests++;
      cache.set(key, (async () => {
        const query = Object.entries({ path, ...params })
          .map(([k, v]) => encodeURIComponent(k) + "=" +
                          encodeURIComponent(v)).join("&");
        const response = await fetch(
          BACKEND + "/api/football?" + query,
          { cache: "no-store" }
        );
        if (!response.ok) throw new Error("HTTP " + response.status);
        const data = await response.json();
        if (Object.keys(data.errors || {}).length) {
          throw new Error(JSON.stringify(data.errors));
        }
        if (!Array.isArray(data.response)) {
          throw new Error("Risposta API non valida");
        }
        return data.response;
      })());
    }
    return cache.get(key);
  }
// V81 - EVENT RESULTS VALIDATION

try {

  const archive =
  await window.V813Events.read();

  if (!Array.isArray(archive)) {
    throw new Error("Archivio non valido");
  }

  const now = Date.now();
  const startCalls = historyRequests;

  const pending = archive.filter(x =>

    x?.model === "V81" &&
    x.status === "pending" &&
    Number.isSafeInteger(x.fixtureId) &&
    x.fixtureId > 0 &&
    Number.isFinite(Date.parse(x.createdAt)) &&
    Date.parse(x.createdAt) < Date.parse(x.date) &&
    Date.parse(x.date) + 10800000 <= now &&
    now - (Date.parse(x.checkedAt) || 0) >= 3600000

  ).sort((a,b) =>
    (Date.parse(a.checkedAt) || 0) -
    (Date.parse(b.checkedAt) || 0)
  );

  const changes = new Map();

  const ids = [
    ...new Set(pending.map(x => x.fixtureId))
  ].slice(0,3);

  const read = (cacheKey, path, params) => {

    if (
      !cache.has(cacheKey) &&
      historyRequests - startCalls >= 6
    ) {
      throw new Error("Budget esiti eventi");
    }

    return get(cacheKey, path, params);
  };

  for (const id of ids) {

    if (
      v6SearchMetrics?.guardianStop ||
      historyRequests - startCalls >= 6
    ) break;

    const items = pending.filter(
      x => x.fixtureId === id
    );

    for (const item of items) {
      changes.set(item.id, {
        checkedAt: new Date().toISOString()
      });
    }

    try {

      const games = await read(
        "id:" + id,
        "/fixtures",
        {id:String(id)}
      );

      const game = games.find(
        g => Number(g?.fixture?.id) === id
      );

      if (
        game?.fixture?.status?.short !== "FT"
      ) continue;

      for (const item of items) {

        if (
          
(item.validationVersion === 85 && (
  Number(game?.league?.id) !== item.leagueId ||
  Number(game?.league?.season) !== item.season
)) ||
          
          Number(game?.teams?.home?.id) !== item.homeId ||
          Number(game?.teams?.away?.id) !== item.awayId ||
          Date.parse(game.fixture.date) !== Date.parse(item.date)
        ) continue;

        let result = null;
        let resultSource = "";

        if (item.market === "redRate") {

          const rows = await read(
            "stats:" + id,
            "/fixtures/statistics",
            {fixture:String(id)}
          );

          const values = [
            item.homeId,
            item.awayId
          ].map(teamId => {

            const row = rows.find(
              r => Number(r?.team?.id) === teamId
            );

            const v = row?.statistics?.find(
              s => s.type === "Red Cards"
            )?.value;

            return v == null ||
              !["number","string"].includes(typeof v) ||
              String(v).trim() === ""
                ? NaN : Number(v);
          });

          if (values.every(
            v => Number.isInteger(v) && v >= 0
          )) {

            result = Number(
              values.some(v => v > 0)
            );

            resultSource = "statistics";
          }

        } else if ([
          "penaltyRate",
          "varRate",
          "varPenaltyRate"
        ].includes(item.market)) {

          const events = await read(
            "events:" + id,
            "/fixtures/events",
            {fixture:String(id)}
          );

          if (!events.length || !events.every(e =>
            e &&
            typeof e.type === "string" &&
            typeof e.detail === "string" &&
            e.time &&
            typeof e.time === "object"
          )) continue;

          const p = parsePenaltyVarEvents(events);

          if (!p) continue;

          result = Number(
            item.market === "penaltyRate"
              ? p.penaltyScored + p.penaltyMissed > 0
              : item.market === "varRate"
                ? p.varEvents > 0
                : p.varPenaltyConfirmed > 0
          );

          resultSource = "recorded-events";
        }

        if (result !== null) {

          changes.set(item.id, {

            checkedAt: new Date().toISOString(),
            settledAt: new Date().toISOString(),

            status: "settled",
            result,
            resultSource

          });
        }
      }

    } catch (error) {

      console.warn(
        "Esiti eventi V81:",
        id, error.message
      );
    }
  }

  if (changes.size) {

  await window.V813Events.update(latest => {

    for (const item of latest) {

      if (
        item?.status === "pending" &&
        changes.has(item.id)
      ) {

        Object.assign(
          item, changes.get(item.id)
        );
      }
    }

    return latest;
  });
  }

} catch (error) {

  console.warn(
    "Validazione eventi V81:", error
  );
            }
  const markets = {
    corner: ["Corner Kicks", "total"],
    cards: ["Yellow Cards", "total"],
    "corner-home": ["Corner Kicks", "home"],
    "corner-away": ["Corner Kicks", "away"],
    "cards-home": ["Yellow Cards", "home"],
    "cards-away": ["Yellow Cards", "away"]
  };

  for (const item of history) {
    if (
  historyRequests >= maxHistoryRequests ||
  v6SearchMetrics?.guardianStop
) break;
    const kickoff = Date.parse(item.date || "");
    if (item.status !== "pending" ||
        !Number.isFinite(kickoff) ||
        Date.now() < kickoff + 10800000) continue;

    d.due++;
    let stage = "Ricerca partita";

    try {
      const id = Number(item.fixtureId);
      if (!id || !item.id) {
        d.invalid++;
        issue(item, "ID mancante");
        continue;
      }

            const date = String(item.date).slice(0, 10);
      const games = await get("date:" + date, "/fixtures", { date });
      let fixture = games.find(g => Number(g?.fixture?.id) === id);

      if (!fixture) {
        try {
          const direct = await get("id:" + id, "/fixtures",
            { id: String(id) });
          fixture = direct.find(g => Number(g?.fixture?.id) === id);
        } catch (error) {
          console.warn("Ricerca ID non disponibile:", id);
        }
      }

      if (!fixture) {
        const day = Date.parse(date + "T00:00:00Z");

        for (const offset of [-1, 1]) {
          const nearby = new Date(day + offset * 86400000)
            .toISOString().slice(0, 10);

          const list = await get("date:" + nearby, "/fixtures",
            { date: nearby });

          fixture = list.find(g => Number(g?.fixture?.id) === id);
          if (fixture) break;
        }
      }

      if (!fixture) {
        issue(item, "Partita assente | data " + date +
          " | " + (item.home || "?") + " - " + (item.away || "?"));
        continue;
      }
      d.found++;

if (item.validationVersion === 85 && (
  Number(fixture?.league?.id) !== item.leagueId ||
  Number(fixture?.league?.season) !== item.season ||
  Number(fixture?.teams?.home?.id) !== item.homeId ||
  Number(fixture?.teams?.away?.id) !== item.awayId ||
  Date.parse(fixture?.fixture?.date) !== kickoff
)) {
  issue(item, "V85: identita o data non corrispondente");
  continue;
}

      
      const status = fixture?.fixture?.status?.short;
      if (status !== "FT") {
        issue(item, "Stato " + status);
        continue;
      }
      d.finished++;

      stage = "Statistiche";
      const rows = await get("stats:" + id, "/fixtures/statistics",
        { fixture: String(id) });

      if (rows.length < 2) {
        issue(item, "Statistiche insufficienti");
        continue;
      }
      d.stats++;

      stage = "Calcolo mercato";
      const config = markets[item.type];
      const home = Number(fixture?.teams?.home?.id);
      const away = Number(fixture?.teams?.away?.id);
      if (!config || !home || !away || item.line == null ||
          !Number.isFinite(Number(item.line))) {
        d.invalid++;
        issue(item, "Mercato o ID squadra non valido: " + item.type);
        continue;
      }

      const [name, side] = config;
      const ids = side === "home" ? [home] :
                  side === "away" ? [away] : [home, away];

      const values = ids.map(teamId => {
        const row = rows.find(r => Number(r?.team?.id) === teamId);
        const stat = (row?.statistics || []).find(s =>
          String(s?.type || "").toLowerCase() === name.toLowerCase()
        );
        return stat?.value == null || stat.value === ""
          ? NaN : Number(stat.value);
      });

      if (values.some(v => !Number.isInteger(v) || v < 0)) {
        d.invalid++;
        issue(item, "Valori mancanti: " + name + " " + side);
        continue;
      }

      const result = values.reduce((sum, v) => sum + v, 0);
      updates.set(item.id, {
        result,
        won: result > Number(item.line),
        status: "settled",
        settledAt: new Date().toISOString()
      });

    } catch (error) {
      d.errors++;
      issue(item, stage + ": " + error.message);
    }
  }

  if (updates.size) {
    const latest = loadPredictionHistory();
    for (const item of latest) {
      if (item.status === "pending" && updates.has(item.id)) {
        Object.assign(item, updates.get(item.id));
      }
    }
    await savePredictionHistory(latest);
  }

  const saved = loadPredictionHistory();
    // V85.6 - ESITI REALI CORNER TOTALI
  try {
    const key = x => [
      x.fixtureId, x.leagueId, x.season,
      x.homeId, x.awayId, Date.parse(x.date)
    ].join("|");

    const totals = new Map();

    for (const x of saved) {
      if (
        x.type !== "corner" ||
        x.source !== "prematch-model" ||
        x.validationVersion !== 85 ||
        x.status !== "settled" ||
        !Number.isInteger(x.result) ||
        x.result < 0 ||
        !(Date.parse(x.createdAt) < Date.parse(x.date)) ||
        !(Date.parse(x.settledAt) > Date.parse(x.date)) ||
        !(Date.parse(x.settledAt) <= Date.now())
      ) continue;

      const k = key(x);
      if (!totals.has(k)) totals.set(k, new Set());
      totals.get(k).add(x.result);
    }

    if (totals.size) {
      await window.V813Events.update(current =>
        current.map(x => {
          const values = totals.get(key(x));

          if (
            x.model !== "V856-CORNER-FT" ||
            x.status !== "pending" ||
            !(Date.parse(x.createdAt) < Date.parse(x.date)) ||
            values?.size !== 1
          ) return x;

          return {
            ...x,
            result: [...values][0],
            status: "settled",
            settledAt: new Date().toISOString(),
            resultSource: "V85-verified-corner-history"
          };
        })
      );
    }
  } catch (error) {
    console.warn("Esiti Corner FT V85.6:", error);
    }
  d.saved = saved.filter(x =>
    updates.has(x.id) && x.status === "settled").length;
  d.verified = saved.filter(x =>
    x.status === "settled" &&
    x.source !== "historical-backfill" &&
    typeof x.won === "boolean" &&
    Date.parse(x.createdAt) < Date.parse(x.date)
  ).length;
  return d;
  }
// Selezione strategia
presetButtons.forEach((button) => {
  button.addEventListener("click", () => {
    presetButtons.forEach((btn) => {
      btn.classList.remove("active");
    });

    button.classList.add("active");
    selectedStrategy = button.textContent.trim();
  });
});

// Selezione finestra temporale
windowButtons.forEach((button) => {
  button.addEventListener("click", () => {
    windowButtons.forEach((btn) => {
      btn.classList.remove("active");
    });

    button.classList.add("active");
    selectedDays = Number(button.dataset.days) || 1;
  });
});
// Avvia la ricerca quando premi "Cerca partite"
let anomalyCacheRefreshAt = 0;

function refreshAnomalyCaches() {
  const now = Date.now();

  if (now - anomalyCacheRefreshAt < 10 * 60 * 1000) {
    return;
  }

  leagueAnomalyCache.clear();
  leagueAnomalySamplesCache.clear();
  refereeAnomalyCache.clear();
  h2hFixturesCache.clear();

  anomalyCacheRefreshAt = now;
}

let v6SearchMetrics = null;

// V79 - SMART API GUARDIAN

const V76_API_DAILY_LIMIT = 2000;
const V79_SCAN_LIMIT = 300;
const V76_API_STORAGE = "V76_API_GUARDIAN";

function readV79Usage() {

  const day = new Date()
    .toISOString().slice(0, 10);

  let usage;

  try {
    usage = JSON.parse(
      localStorage.getItem(V76_API_STORAGE)
      || "null"
    );
  } catch (error) {
    usage = null;
  }

  if (
    !usage ||
    usage.day !== day ||
    !Number.isInteger(usage.calls) ||
    usage.calls < 0
  ) {
    usage = { day, calls: 0 };
  }

  return usage;
}
// V79 - LIVE LOCAL API COUNTER

const v79ApiInfo =
  document.createElement("p");

v79ApiInfo.id = "v79ApiInfo";
v79ApiInfo.className = "panel-note";

resultsInfo.insertAdjacentElement(
  "afterend", v79ApiInfo
);

function renderV79ApiInfo() {

  const usage = readV79Usage();

  const remaining = Math.max(
    0, V76_API_DAILY_LIMIT - usage.calls
  );

  const paused =
    Number(usage.blockedUntil || 0) > Date.now();

  const scan =
    v6SearchMetrics?.requests || 0;

  const scanStopped =
    v6SearchMetrics?.guardianStop === true;

  v79ApiInfo.textContent =

    "V79 Guardian | Budget locale: " +
    usage.calls + "/" + V76_API_DAILY_LIMIT +

    " | Residue: " + remaining +

    " | Scansione: " + scan + "/" +
    V79_SCAN_LIMIT +

    (paused
      ? " | Pausa HTTP 429"
      : remaining === 0
      ? " | Budget esaurito"
      : scanStopped || scan >= V79_SCAN_LIMIT
      ? " | Scansione al limite"
      : " | Attivo");

  v79ApiInfo.style.color =

    paused || remaining === 0
      ? "#ef4444"
      : scanStopped ||
        scan >= V79_SCAN_LIMIT ||
        remaining < 300
      ? "#fbbf24"
      : "#22c55e";
}

renderV79ApiInfo();

window.addEventListener("storage", event => {

  if (
    event.key === V76_API_STORAGE ||
    event.key === null
  ) {
    renderV79ApiInfo();
  }
});

document.addEventListener(
  "visibilitychange", () => {

    if (!document.hidden) {
      renderV79ApiInfo();
    }
  }
);
const fetch = async (...args) => {

  const usage = readV79Usage();

  const stop = message => {

    if (v6SearchMetrics) {
      v6SearchMetrics.guardianStop = true;
    }

    throw new Error(message);
  };

  if (
    Number(usage.blockedUntil || 0) > Date.now()
  ) {
    stop("API Guardian: pausa dopo HTTP 429");
  }

  if (usage.calls >= V76_API_DAILY_LIMIT) {

    stop(
      "API Guardian: budget giornaliero " +
      usage.calls + "/" + V76_API_DAILY_LIMIT
    );
  }

  if (
    v6SearchMetrics?.guardianStop ||
    (v6SearchMetrics?.requests || 0) >=
      V79_SCAN_LIMIT
  ) {

    stop(
      "API Guardian: limite scansione " +
      V79_SCAN_LIMIT
    );
  }

  usage.calls++;

  localStorage.setItem(
    V76_API_STORAGE,
    JSON.stringify(usage)
  );

  if (v6SearchMetrics) {
    
v6SearchMetrics.requests++;

// V84 - API CONSUMPTION MONITOR
try {

  const url = new URL(
    typeof args[0] === "string"
      ? args[0]
      : args[0]?.url || String(args[0]),
    window.location.href
  );

  const path =
    url.searchParams.get("path") || "";

  let type = "Altre";

  if (path.includes("/statistics")) {
    type = "Statistiche";
  } else if (path.includes("/headtohead")) {
    type = "H2H";
  } else if (path.includes("/players")) {
    type = "Giocatori";
  } else if (path.includes("/events")) {
    type = "Eventi";
  } else if (url.searchParams.has("team")) {
    type = "Squadre";
  } else if (url.searchParams.has("league")) {
    type = "Campionati";
  } else if (url.searchParams.has("date")) {
    type = "Calendario";
  } else if (url.searchParams.has("id")) {
    type = "Risultati";
  }

  const counters =
    (v6SearchMetrics.apiByType ||= {});

  counters[type] =
    (counters[type] || 0) + 1;

} catch (error) {
  const counters =
    (v6SearchMetrics.apiByType ||= {});

  counters.Altre = (counters.Altre || 0) + 1;
}
    
  }
renderV79ApiInfo();
  const response = await window.fetch(...args);

  if (response.status === 429) {

    const current = readV79Usage();

    const retry =
      response.headers.get("Retry-After");

    const seconds = Number(retry);

    const wait = retry && Number.isFinite(seconds)
      ? Math.max(60000, seconds * 1000)
      : Math.max(
          60000,
          Date.parse(retry || "") -
          Date.now() || 0
        );

    current.blockedUntil = Math.max(
      Number(current.blockedUntil || 0),
      Date.now() + wait
    );

    localStorage.setItem(
      V76_API_STORAGE,
      JSON.stringify(current)
    );
renderV79ApiInfo();
    stop("API Guardian: HTTP 429, pausa attiva");
  }

  return response;
};

searchBtn.addEventListener("click", async () => {
  const metrics = {
    startedAt: performance.now(),
    requests: 0
  };

  v6SearchMetrics = metrics;
  showLoading();

  try {
    await window.V81History.init();
    // V78 - PENALTY VAR GUARDIAN RESET

penaltyVarRequests = 0;
    v80EventDiag.clear();
    refreshAnomalyCaches();

    const selectedLeagues = getSelectedLeagues();

    if (!selectedLeagues.length) {
      showEmpty("Seleziona almeno un campionato.");
      return;
    }

    const games = await fetchAllFixtures();
    const filteredGames = filterSelectedLeagues(games);

    console.log("DIAGNOSI V6 CORNER", {
      ricevute: games.length,
      filtrate: filteredGames.length
    });

    const normalizedMatches = normalizeFixtures(filteredGames);

    await renderMatches(normalizedMatches);

  } catch (error) {
    console.error("Errore ricerca partite:", error);
    showError(
      error?.message || "Errore durante il caricamento delle partite."
    );

  } finally {
    const seconds = (
      (performance.now() - metrics.startedAt) / 1000
    ).toFixed(1);

    resultsInfo.textContent +=
      " | API backend: " + metrics.requests +
      " | Tempo: " + seconds + " s";
    
// V84 - REPORT CONSUMO API
const apiReport = Object.entries(
  metrics.apiByType || {}
).sort((a, b) => b[1] - a[1]);

resultsInfo.textContent +=
  " | V84 API REPORT: " +
  apiReport.map(([type, count]) =>
    type + ": " + count
  ).join(" • ");

    
renderV79ApiInfo();
    v6SearchMetrics = null;
    stopLoading();
  }
});
// Restituisce i campionati selezionati
function getSelectedLeagues() {
  return [...leagueCheckboxes]
    .filter((checkbox) => checkbox.checked)
    .map((checkbox) => checkbox.value);
}

// Conversione sicura in numero
function safeNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
                          }
// ======================================
// ANTI FALSE TOP - CONTROLLO STORICO
// ======================================

function getHistoricalMarketStats(type, line, league = "") {
  const history = loadPredictionHistory();

  const lineValue = Number(line);

  const normalizedLeague =
    String(league || "").trim().toLowerCase();

  const getTime = (item) => {
    const value =
      item?.settledAt ||
      item?.updatedAt ||
      item?.createdAt ||
      item?.date ||
      0;

    const time = new Date(value).getTime();

    return Number.isFinite(time) ? time : 0;
  };

  const allSettled = history
    
.filter((item) => {
  const createdAt = Date.parse(item.createdAt || "");
  const kickoffAt = Date.parse(item.date || "");

  const validPrematch =
    Number.isFinite(createdAt) &&
    Number.isFinite(kickoffAt) &&
    createdAt < kickoffAt;

  return (
    item.status === "settled" &&
    item.source !== "historical-backfill" &&
    validPrematch &&
    item.type === type &&
    Math.abs(Number(item.line) - lineValue) < 0.001 &&
    typeof item.won === "boolean"
  );
})
    
    
.sort((a, b) => getTime(b) - getTime(a))
.filter((item, index, list) =>
  list.findIndex(x =>
    Number(x.fixtureId) === Number(item.fixtureId)
  ) === index
);
  

  const leagueSettled = normalizedLeague
    ? allSettled.filter(
        (item) =>
          String(item.league || "")
            .trim()
            .toLowerCase() === normalizedLeague
      )
    : [];

  // Usa lo storico del campionato quando abbiamo
  // almeno 5 esiti; altrimenti usa lo storico globale.
  const useLeagueHistory =
    leagueSettled.length >= 5;

  const settled = useLeagueHistory
    ? leagueSettled
    : allSettled;

  const total = settled.length;

  const wins = settled.filter(
    (item) => item.won === true
  ).length;

  const losses = total - wins;

  const hitRate =
    total > 0
      ? Math.round((wins / total) * 100)
      : 0;

  const recent = settled.slice(0, 10);

  const recentTotal = recent.length;

  const recentWins = recent.filter(
    (item) => item.won === true
  ).length;

  const recentHitRate =
    recentTotal > 0
      ? Math.round((recentWins / recentTotal) * 100)
      : 0;

  const smoothedHitRate =
    total > 0
      ? Math.round(
          ((wins + 2) / (total + 4)) * 100
        )
      : 0;

  const sampleReliability = Math.min(
    100,
    Math.round((total / 15) * 100)
  );

  return {
    total,
    wins,
    losses,
    hitRate,
    recentTotal,
    recentWins,
    recentHitRate,
    smoothedHitRate,
    sampleReliability,
    historyScope:
      useLeagueHistory ? "league" : "global",
    leagueTotal: leagueSettled.length
  };
}

function getV6CalibrationStats(type, line, probability, league = "") {
  const target = Number(probability);
  const threshold = Number(line);

  if (
    !Number.isFinite(target) ||
    target < 0 ||
    target > 100 ||
    !Number.isFinite(threshold)
  ) {
    return { sample: 0, enoughData: false };
  }

  const bucket = Math.min(9, Math.floor(target / 10));
  const leagueName = String(league || "").trim().toLowerCase();

  const historical = loadPredictionHistory().filter((item) => {
    const p = Number(item.probability);
    const createdAt = Date.parse(item.createdAt || "");
    const kickoff = Date.parse(item.date || "");

    return (
      item.status === "settled" &&
      item.source !== "historical-backfill" &&
      typeof item.won === "boolean" &&
      item.type === type &&
      Math.abs(Number(item.line) - threshold) < 0.001 &&
      Number.isFinite(p) &&
      p >= 0 &&
      p <= 100 &&
      Math.min(9, Math.floor(p / 10)) === bucket &&
      Number.isFinite(createdAt) &&
      Number.isFinite(kickoff) &&
      createdAt < kickoff
    );
  });

  const leagueHistory = leagueName
    ? historical.filter((item) =>
        String(item.league || "").trim().toLowerCase() === leagueName
      )
    : [];

  const data = leagueHistory.length >= 50
    ? leagueHistory
    : historical;

  const sample = data.length;

  if (!sample) {
    return { sample: 0, enoughData: false };
  }

  const wins = data.filter((item) => item.won === true).length;
  const observed = wins / sample;

  const expected = data.reduce(
    (sum, item) => sum + Number(item.probability) / 100,
    0
  ) / sample;

  const brier = data.reduce((sum, item) => {
    const p = Number(item.probability) / 100;
    const actual = item.won ? 1 : 0;
    return sum + (p - actual) ** 2;
  }, 0) / sample;

  const z = 1.96;
  const denominator = 1 + (z * z) / sample;
  const center =
    (observed + (z * z) / (2 * sample)) / denominator;

  const half = (z / denominator) * Math.sqrt(
    observed * (1 - observed) / sample +
    (z * z) / (4 * sample * sample)
  );

  return {
    sample,
    wins,
    enoughData: sample >= 50,
    scope: leagueHistory.length >= 50 ? "league" : "global",
    expectedPercent: Math.round(expected * 100),
    observedPercent: Math.round(observed * 100),
    lower95: Math.max(0, Math.round((center - half) * 100)),
    upper95: Math.min(100, Math.round((center + half) * 100)),
    brierScore: Number(brier.toFixed(3))
  };
}

function evaluateAntiFalseTop(
  type,
  line,
  probability,
  confidence,
  league = ""
) {
  const probabilityValue = Number(probability);
  const confidenceValue = Number(confidence);

  const historyStats =
    getHistoricalMarketStats(
      type,
      line,
      league
    );

  const probabilityLabel =
    Number.isFinite(probabilityValue)
      ? Math.round(probabilityValue)
      : 0;

  const confidenceLabel =
    Number.isFinite(confidenceValue)
      ? Math.round(confidenceValue)
      : 0;
const baseScore = Math.min(
  probabilityLabel,
  confidenceLabel
);
  // ==============================
  // FILTRO 1 - MODELLO BASE
  // ==============================

  if (
  !Number.isFinite(probabilityValue) ||
  !Number.isFinite(confidenceValue)
) {
  return {
    isTop: false,
    status: "not-top",
    label: "⚪ Non TOP • Dati insufficienti",
    stats: historyStats
  };
}

if (
  (probabilityValue >= 80 && confidenceValue >= 75) ||
  (confidenceValue >= 80 && probabilityValue >= 75)
) {
  if (
    probabilityValue < 80 ||
    confidenceValue < 80
  ) {
    
if (historyStats.total < 5) {
  return {
    isTop: false,
    status: "waiting",
    label: `🟡 In attesa esiti ${historyStats.total}/5 • ` +
      `P ${probabilityLabel}% • C ${confidenceLabel}%`,
    stats: historyStats
  };
}
    
    return {
      isTop: false,
      status: "almost-top",
  label:
  `🟠 QUASI TOP • Score Base ${baseScore}/100 • ` +
  `P ${probabilityLabel}% • ` +
  `C ${confidenceLabel}% • ` +
  `Manca ${
    probabilityValue < 80
      ? `${Math.ceil(80 - probabilityValue)}% P`
      : `${Math.ceil(80 - confidenceValue)}% C`
  }`,
      stats: historyStats
    };
  }
}

if (
  probabilityValue < 80 ||
  confidenceValue < 80
) {
  return {
    isTop: false,
    status: "not-top",
    label:
  `⚪ Non TOP • Score Base ${baseScore}/100 • ` +
  `P ${probabilityLabel}% • ` +
  `C ${confidenceLabel}%`,
    stats: historyStats
  };
      }

  // ========================================
  // V6 - VALIDAZIONE PROBABILITA' REALI
  // ========================================

  const calibrationStats = getV6CalibrationStats(
    type,
    line,
    probabilityValue,
    league
  );

  if (!calibrationStats.enoughData) {
    return {
      isTop: false,
      status: "calibrating",
      label:
        `🟡 TOP non validato • ` +
        `Storico ${calibrationStats.sample}/50`,
      stats: historyStats,
      calibration: calibrationStats
    };
  }

  const calibrationError = Math.abs(
    calibrationStats.expectedPercent -
    calibrationStats.observedPercent
  );

  if (
    calibrationStats.lower95 < 70 ||
    calibrationError > 10
  ) {
    return {
      isTop: false,
      status: "blocked",
      label:
        `🛑 TOP bloccato • ` +
        `Reale ${calibrationStats.observedPercent}% • ` +
        `Atteso ${calibrationStats.expectedPercent}%`,
      stats: historyStats,
      calibration: calibrationStats
    };
  }
  
  // ==============================
  // FILTRO 2 - CAMPIONE MINIMO
  // ==============================

  if (historyStats.total < 5) {
    return {
      isTop: false,
      status: "waiting",
      label:
        `🟡 In attesa esiti ` +
        `${historyStats.total}/5`,
      stats: historyStats
    };
  }

  // ==============================
  // FILTRO 3 - HIT RATE GENERALE
  // ==============================

  if (historyStats.hitRate < 70) {
    return {
      isTop: false,
      status: "blocked",
      label:
        `🛑 Bloccato • ` +
        `${historyStats.hitRate}% ` +
        `(${historyStats.wins}/${historyStats.total})`,
      stats: historyStats
    };
  }

  // ==============================
  // FILTRO 4 - CORREZIONE CAMPIONE
  // ==============================

  if (historyStats.smoothedHitRate < 68) {
    return {
      isTop: false,
      status: "blocked",
      label:
        `🛑 Bloccato • Affidabilità ` +
        `${historyStats.smoothedHitRate}%`,
      stats: historyStats
    };
  }

  // ==============================
  // FILTRO 5 - FORMA RECENTE
  // ==============================

  if (
    historyStats.recentTotal >= 5 &&
    historyStats.recentHitRate < 60
  ) {
    return {
      isTop: false,
      status: "blocked",
      label:
        `🛑 Bloccato • Recenti ` +
        `${historyStats.recentHitRate}%`,
      stats: historyStats
    };
  }

  // ==============================
  // ANTI-FALSE SCORE
  // ==============================

  const antiFalseScore = Math.round(
    probabilityValue * 0.25 +
    confidenceValue * 0.25 +
    historyStats.smoothedHitRate * 0.30 +
    historyStats.recentHitRate * 0.20
  );

  if (antiFalseScore < 78) {
    return {
      isTop: false,
      status: "blocked",
      label:
        `🟠 Quasi TOP • Score ` +
        `${antiFalseScore}/100`,
      stats: historyStats,
      antiFalseScore
    };
  }

  // ==============================
  // TOP CONFERMATO
  // ==============================

  return {
    isTop: true,
    status: "top",
    label:
  `🔥 TOP CONFERMATO • Score ${antiFalseScore}/100 • ` +
  `${historyStats.hitRate}% ` +
  `(${historyStats.wins}/${historyStats.total}) • ` +
  `R${historyStats.recentTotal} ` +
  `${historyStats.recentHitRate}%`,
    stats: historyStats,
    antiFalseScore
  };
                 }
// ==========================================
// CORNERS & CARDS - MODELLO CONTEGGI
// ==========================================

// Probabilità che un conteggio superi una linea:
// esempio media 9.4 corner + linea 8.5 -> P(9 o più)
function poissonOverPercent(mean, line) {
  const lambda = Math.max(0.05, safeNumber(mean));
  const minimum = Math.floor(safeNumber(line)) + 1;

  let term = Math.exp(-lambda);
  let cumulative = term;

  for (let k = 1; k < minimum; k++) {
    term *= lambda / k;
    cumulative += term;
  }

  return clampPercent(
    (1 - cumulative) * 100
  );
}
// Crea automaticamente le linee Over
// partendo dal numero medio previsto
function buildOverMarkets(mean, lines) {
  const expected = Math.max(0, safeNumber(mean));

  return {
    expected: Number(expected.toFixed(1)),
    markets: lines.map((line) => ({
      line,
      percent: poissonOverPercent(expected, line)
    }))
  };
}

// Linee dedicate ai corner
function buildCornerMarkets(mean) {
  return buildOverMarkets(
    mean,
    [7.5, 8.5, 9.5, 10.5]
  );
}

// Linee dedicate ai cartellini gialli
function buildCardMarkets(mean) {
  return buildOverMarkets(
    mean,
    [2.5, 3.5, 4.5, 5.5]
  );
}

 // ==========================================
 // V6 EXPERT - MERCATI SINGOLA SQUADRA
 // ==========================================

function buildTeamCornerMarkets(mean) {
  return buildOverMarkets(
    mean,
    [3.5, 4.5, 5.5, 6.5]
  );
}

function buildTeamCardMarkets(mean) {
  return buildOverMarkets(
    mean,
    [0.5, 1.5, 2.5, 3.5]
  );
}

// ==========================================
// BLOCCO 2 - Utility e gestione interfaccia
// ==========================================

// Protezione del testo inserito nell'HTML
function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    };

    return entities[char];
  });
}

// Limita una percentuale tra 0 e 100
function clampPercent(value) {
  return Math.max(
    0,
    Math.min(100, Math.round(safeNumber(value)))
  );
}

// Colore della percentuale
function percentClass(value) {
  const percent = clampPercent(value);

  if (percent >= 80) return "high";
  if (percent >= 65) return "medium";
  return "low";
}

// Formatta una data per la visualizzazione
function formatMatchDate(value) {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  return date.toLocaleString("it-IT", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  });
}

// Stato caricamento
function showLoading() {
  searchBtn.disabled = true;
  searchBtn.textContent = "⏳ Analisi in corso...";

  resultsInfo.textContent =
    `Analisi ${selectedStrategy} su ${selectedDays} ` +
    `${selectedDays === 1 ? "giorno" : "giorni"}...`;

  matchesCount.textContent = "0 partite";

  resultsContainer.innerHTML = `
    <div class="empty-state">
      ⏳ Analisi delle partite in corso...
    </div>
  `;
}

// Ripristina il pulsante
function stopLoading() {
  searchBtn.disabled = false;
  searchBtn.textContent = "🔎 Cerca partite";
}

// Nessun risultato
function showEmpty(message) {
  matchesCount.textContent = "0 partite";
  resultsInfo.textContent = message;

  resultsContainer.innerHTML = `
    <div class="empty-state">
      ${escapeHtml(message)}
    </div>
  `;
}

// Gestione errori
function showError(message) {
  matchesCount.textContent = "0 partite";
  resultsInfo.textContent = "Errore durante l'analisi.";

  resultsContainer.innerHTML = `
    <div class="empty-state">
      ❌ ${escapeHtml(message)}
    </div>
  `;
                             }
// ==========================================
// BLOCCO 3 - Schede risultati e percentuali
// ==========================================

function getStrategyKey() {
  const strategy = selectedStrategy.toLowerCase();

  if (strategy.includes("over")) return "over25";
  if (strategy.includes("under")) return "under25";
  if (strategy.includes("corner")) return "corners";
  if (strategy.includes("cartell")) return "cards";

  return "btts";
}

function getStrategyLabel() {
  const key = getStrategyKey();

  const labels = {
    btts: "GG / BTTS",
    over25: "Over 2.5",
    under25: "Under 2.5",
    corners: "Corner",
    cards: "Cartellini"
  };

  return labels[key] || "Pronostico";
}

function getMainProbability(match) {
  const key = getStrategyKey();

  if (!match.probabilities) return 0;

  return clampPercent(
    match.probabilities[key]
  );
}

function renderMarketBox(label, value) {
  const percent = clampPercent(value);

  return `
    <div class="market-box">
      <span>${escapeHtml(label)}</span>

      <div class="market-value ${percentClass(percent)}">
        ${percent}%
      </div>
    </div>
  `;
}
function renderXgBox(label, value) {
  const number = Number(value);

  const xg =
    Number.isFinite(number)
      ? number.toFixed(2)
      : "—";

  return `
    <div class="market-box">
      <span>${escapeHtml(label)}</span>

      <div class="market-value">
        ${xg}
      </div>
    </div>
  `;
}
function getExpertPrediction(probabilities, match = null) {
  if (!probabilities) {
    return {
      label: "Nessun pronostico",
      value: 0
    };
  }

  const options = [
    { label: "🏠 1 Casa", value: probabilities.homeWin },
    { label: "🤝 X Pareggio", value: probabilities.draw },
    { label: "✈️ 2 Ospite", value: probabilities.awayWin },
    { label: "⚽ GG / BTTS", value: probabilities.btts },
    { label: "🔥 Over 2.5", value: probabilities.over25 },
    { label: "🛡️ Under 2.5", value: probabilities.under25 }
  ];

  const best = options.reduce((best, current) => {
  return Number(current.value) > Number(best.value)
    ? current
    : best;
});

if (Number(best.value) < 65) {
  return {
    label: "⚠️ Nessun pronostico forte",
    value: best.value
  };
}

if (Number(best.value) >= 80) {
  const topConfidence = match
    ? calculateConfidenceScore(match, { value: best.value })
    : 0;

  if (topConfidence >= 80) {
    return {
      label: `🔥 TOP • ${best.label}`,
      value: best.value
    };
  }
}

if (Number(best.value) >= 70) {
  return {
    label: `🟠 Forte • ${best.label}`,
    value: best.value
  };
}

return {
  label: `🟡 Discreto • ${best.label}`,
  value: best.value
};
}
// ========================================
// V6 - CONFIDENCE SCORE 0-100
// ========================================
function calculateConfidenceScore(match, expertPrediction) {
  const probability = Number(expertPrediction?.value);

  if (!Number.isFinite(probability)) {
    return 0;
  }

  const data = match?.expertData || {};

  const homePlayed = Number(data.homePlayed) || 0;
  const awayPlayed = Number(data.awayPlayed) || 0;

  // Usa il campione più debole tra casa e trasferta
  const minPlayed = Math.min(homePlayed, awayPlayed);

  // Qualità campione:
  // poche partite = fiducia ridotta
  // da circa 8 partite in poi = campione forte
  const sampleScore = Math.min(
    100,
    40 + minPlayed * 7.5
  );

  const homeXg = Number(match?.xg?.home);
  const awayXg = Number(match?.xg?.away);

  let xgReliability = 100;

  if (
    !Number.isFinite(homeXg) ||
    !Number.isFinite(awayXg)
  ) {
    xgReliability = 40;
  } else {
    // Penalizza valori arrivati quasi ai limiti
    // di sicurezza del modello
    if (
      homeXg <= 0.16 ||
      awayXg <= 0.16 ||
      homeXg >= 4.49 ||
      awayXg >= 4.49
    ) {
      xgReliability -= 25;
    }
  }

  const leagueAverage = Number(data.leagueAverage);

  const leagueScore =
    Number.isFinite(leagueAverage) &&
    leagueAverage > 0
      ? 100
      : 50;

  // Probabilità pronostico = 55%
  // Quantità dati = 30%
  // Affidabilità xG = 10%
  // Dati campionato = 5%
  const confidence =
    probability * 0.55 +
    sampleScore * 0.30 +
    xgReliability * 0.10 +
    leagueScore * 0.05;

  return Math.max(
    0,
    Math.min(100, Math.round(confidence))
  );
}
function renderMatchCard(match) {
  const home = escapeHtml(match.home || "Casa");
  const away = escapeHtml(match.away || "Ospite");
  const league = escapeHtml(match.league || "Campionato");
  const date = formatMatchDate(match.date);

  const prediction = match.cornerCardPrediction;

  if (!prediction) {
    return `
      <article class="match-card">
        <div class="match-top">
          <div class="match-league">${league}</div>
          <div class="match-date">${escapeHtml(date)}</div>
        </div>

        <div class="teams">
          ⚽ ${home} - ${away}
        </div>

        <div class="market-box">
          <span>⚠️ Dati Corner/Card insufficienti</span>
        </div>
      </article>
    `;
  }

  const cornerMarkets =
    prediction.corners?.markets?.markets || [];

  const cardMarkets =
    prediction.yellowCards?.markets?.markets || [];
const bestCornerMarket =
  getBestHistoryMarket(cornerMarkets);

const bestCardMarket =
  getBestHistoryMarket(cardMarkets);

const cornerAntiFalse = bestCornerMarket
  ? evaluateAntiFalseTop(
      "corner",
      bestCornerMarket.line,
      bestCornerMarket.percent,
      match.cornerCardConfidence?.corner,
match.league || ""
)
  : null;

const cardsAntiFalse = bestCardMarket
  ? evaluateAntiFalseTop(
      "cards",
      bestCardMarket.line,
      bestCardMarket.percent,
      match.cornerCardConfidence?.cards,
      match.league || ""
    )
  : null;
  return `
    <article class="match-card">

      <div class="match-top">
        <div class="match-league">
          ${league}
        </div>

        <div class="match-date">
          ${escapeHtml(date)}
        </div>
      </div>

      <div class="teams">
        ⚽ ${home} - ${away}
      </div>

      <div class="market-grid">

<div class="market-box" style="grid-column:1/-1;">
  <strong>🧪 CALIBRAZIONE V6 PER MERCATO</strong>

  ${[
    ["Corner totali", "corner",
      prediction.corners?.markets?.markets],
    ["Cartellini totali", "cards",
      prediction.yellowCards?.markets?.markets],
    ["Corner casa", "corner-home",
      prediction.corners?.homeMarkets?.markets],
    ["Corner trasferta", "corner-away",
      prediction.corners?.awayMarkets?.markets],
    ["Cartellini casa", "cards-home",
      prediction.yellowCards?.homeMarkets?.markets],
    ["Cartellini trasferta", "cards-away",
      prediction.yellowCards?.awayMarkets?.markets]
  ].map(([name, type, markets]) => {
    const market = getBestHistoryMarket(markets);

    if (!market) return "";

    const stats = getV6CalibrationStats(
      type,
      market.line,
      market.percent,
      match.league || ""
    );

    return `
      <div style="margin-top:9px;font-size:13px;">
        ${escapeHtml(name)}
        Over ${Number(market.line)}
        • ${stats.sample}/50 esiti

        ${stats.enoughData
          ? `• Osservati ${stats.observedPercent}%
             • Attesi ${stats.expectedPercent}%`
          : "• 🟡 Non validato"}
      </div>
    `;
  }).join("")}

  <small>
    Conteggi relativi al mercato, alla linea
    e alla fascia di probabilita'.
    50 esiti non garantiscono da soli
    l'affidabilita' della previsione.
  </small>
</div>

        <div class="market-box">
          <span>🚩 Corner previsti</span>
          <div class="market-value">
            ${prediction.corners.total}
          </div>
        </div>

        <div class="market-box">
  <span>🏠 Corner ${home}</span>
  <div class="market-value">
    ${prediction.corners.home}
  </div>
</div>

<div class="market-box">
  <span>✈️ Corner ${away}</span>
  <div class="market-value">
    ${prediction.corners.away}
  </div>
</div>
<div class="market-box" style="grid-column:1 / -1;">
  <span>🚩 Corner totali previsti</span>
  <div class="market-value">
    ${prediction.corners.total}
  </div>
</div>
        ${cornerMarkets.map((market) =>
          renderMarketBox(
            `🚩 Over ${market.line} Corner`,
            market.percent
          )
        ).join("")}
        <div style="
  display:grid;
  grid-template-columns:minmax(0,1fr) minmax(0,1fr);
  gap:12px;
  grid-column:1 / -1;
  align-items:start;
">
  <div style="
    display:flex;
    flex-direction:column;
    gap:12px;
    min-width:0;
  ">
${(prediction.corners?.homeMarkets?.markets || [])
  .map((market) =>
    renderMarketBox(
      `🏠 ${home} Over ${market.line} Corner`,
      market.percent
    )
  ).join("")}
  </div>

  <div style="
    display:flex;
    flex-direction:column;
    gap:12px;
    min-width:0;
  ">
${(prediction.corners?.awayMarkets?.markets || [])
  .map((market) =>
    renderMarketBox(
      `✈️ ${away} Over ${market.line} Corner`,
      market.percent
    )
  ).join("")}
    </div>
</div>

        <div class="market-box">
  <span>🏠 Gialli ${home}</span>
  <div class="market-value">
    ${prediction.yellowCards.home}
  </div>
</div>

<div class="market-box">
  <span>✈️ Gialli ${away}</span>
  <div class="market-value">
    ${prediction.yellowCards.away}
  </div>
</div>

<div class="market-box" style="grid-column:1 / -1;">
  <span>🟨 Gialli totali previsti</span>
  <div class="market-value">
    ${prediction.yellowCards.total}
  </div>
</div>

        ${cardMarkets.map((market) =>
          renderMarketBox(
            `🟨 Over ${market.line} Cartellini`,
            market.percent
          )
        ).join("")}
       <div style="
  display:grid;
  grid-template-columns:minmax(0,1fr) minmax(0,1fr);
  gap:12px;
  grid-column:1 / -1;
  align-items:start;
">
  <div style="
    display:flex;
    flex-direction:column;
    gap:12px;
    min-width:0;
  "> 
${(prediction.yellowCards?.homeMarkets?.markets || [])
  .map((market) =>
    renderMarketBox(
      `🏠 ${home} Over ${market.line} Cartellini`,
      market.percent
    )
  ).join("")}
</div>

<div style="
  display:flex;
  flex-direction:column;
  gap:12px;
  min-width:0;
">
${(prediction.yellowCards?.awayMarkets?.markets || [])
  .map((market) =>
    renderMarketBox(
      `✈️ ${away} Over ${market.line} Cartellini`,
      market.percent
    )
  ).join("")}
  </div>
</div>

        ${renderMarketBox(
          "🟥 Probabilità almeno un rosso",
          prediction.redCard?.probability
        )}
${renderMarketBox(
  "🎯 Confidence Corner",
  match.cornerCardConfidence?.corner
)}

${renderMarketBox(
  "🎯 Confidence Cartellini",
  match.cornerCardConfidence?.cards
  )}

${[
  {
    type: "corner-home",
    title: "🚩 Corner Casa",
    markets: prediction.corners?.homeMarkets?.markets
  },
  {
    type: "corner-away",
    title: "🚩 Corner Trasferta",
    markets: prediction.corners?.awayMarkets?.markets
  },
  {
    type: "cards-home",
    title: "🟨 Cartellini Casa",
    markets: prediction.yellowCards?.homeMarkets?.markets
  },
  {
    type: "cards-away",
    title: "🟨 Cartellini Trasferta",
    markets: prediction.yellowCards?.awayMarkets?.markets
  }
].map(({ type, title, markets }) => {
  const best = getBestHistoryMarket(markets);

  if (!best) return "";

  const result = evaluateAntiFalseTop(
    type,
    best.line,
    best.percent,
    calculateCornerCardConfidence(prediction, type),
    match.league || ""
  );

  return `
    <div class="market-box">
      <span>🛡️ Anti-False ${title}</span>
      <div class="market-value">
        Over ${best.line}
        <br>
        ${escapeHtml(result.label)}
        <br>
        <small>
          📊 ${result.stats?.total || 0} esiti verificati
        </small>
      </div>
    </div>
  `;
}).join("")}

${cornerAntiFalse ? `

  <div class="market-box">
    <span>🛡️ Anti-False Corner</span>

    <div class="market-value">

      🚩 Over ${bestCornerMarket.line} Corner
      <br>

      ${escapeHtml(cornerAntiFalse.label)}

      ${
        cornerAntiFalse.stats?.historyScope === "league"
          ? `<br><small>
              🏆 Storico campionato:
              ${cornerAntiFalse.stats.total} esiti
             </small>`
          : `<br><small>
              🌍 Storico globale:
              ${cornerAntiFalse.stats?.total || 0} esiti
             </small>`
      }

    </div>
  </div>
` : ""}

${cardsAntiFalse ? `
  <div class="market-box">
    <span>🛡️ Anti-False Cartellini</span>

    <div class="market-value">

      🟨 Over ${bestCardMarket.line} Cartellini
      <br>

      ${escapeHtml(cardsAntiFalse.label)}

      ${
        cardsAntiFalse.stats?.historyScope === "league"
          ? `<br><small>
              🏆 Storico campionato:
              ${cardsAntiFalse.stats.total} esiti
            </small>`
          : `<br><small>
              🌍 Storico globale:
              ${cardsAntiFalse.stats?.total || 0} esiti
            </small>`
      }

    </div>
  </div>
` : ""}
${Array.isArray(match.yellowCardCandidates) &&
match.yellowCardCandidates.length > 0 ? `
  <div class="market-box" style="grid-column: 1 / -1;">
    <span>🟨 CANDIDATI AMMONIZIONE</span>

    <div class="market-value">
      ${match.yellowCardCandidates
        .slice(0, 2)
        .map((player) => `
          <div style="margin-top:10px;">
            <strong>
              ${escapeHtml(player.name || "Giocatore")}
            </strong>
            • ${escapeHtml(player.teamSide || "")}

            <br>

          <small>
  ⚽ ${escapeHtml(player.teamName || "")}
  • Presenze ${Number(player.appearances) || 0}

  <br>

  ⚔️ Falli ${Number(player.fouls) || 0}
  • Falli/90 ${
    Number(player.minutes) > 0
      ? (
          (Number(player.fouls) || 0) /
          Number(player.minutes) *
          90
        ).toFixed(1)
      : "0.0"
  }

  <br>

  🟨 Gialli ${Number(player.yellow) || 0}
  • Gialli/partita ${
    Number(player.appearances) > 0
      ? (
          (Number(player.yellow) || 0) /
          Number(player.appearances)
        ).toFixed(2)
      : "0.00"
  }

  <br>

  🎯 Indice rischio:
  ${Number(player.yellowCardScore) || 0}/100
</small>
          </div>
        `)
        .join("")}
    </div>
  </div>
` : ""}
<div class="market-box" style="grid-column:1 / -1;">
  <span>🔍 DIAGNOSI NUOVO MOTORE</span>
  <div class="market-value">
    Casa trovate: ${match.anomalyDebug?.homeFound ?? "-"}
    <br>
    Ospite trovate: ${match.anomalyDebug?.awayFound ?? "-"}
    <br>
    Casa valide: ${match.anomalyDebug?.homeValid ?? "-"}
    <br>
    Ospite valide: ${match.anomalyDebug?.awayValid ?? "-"}
    <br>
    Casa dati corner 1T/2T: ${match.anomalyDebug?.homeHalves ?? "-"}
    <br>
    Ospite dati corner 1T/2T: ${match.anomalyDebug?.awayHalves ?? "-"}
    <br>
    Anomalie trovate: ${match.realAnomalies?.length || 0}
  </div>
</div>
${Array.isArray(match.realAnomalies) &&
match.realAnomalies.length > 0 ? `

<div class="market-box" style="
  grid-column:1 / -1;
  border:1px solid #22c55e;
  padding:12px;
  border-radius:12px;
">

  <span style="
    color:#22c55e;
    font-size:16px;
    font-weight:800;
  ">
    🔥 ANOMALIE STATISTICHE REALI
  </span>

  ${match.realAnomalies.map(a => `
    <div style="
      margin-top:12px;
      padding:10px;
      background:rgba(34,197,94,0.08);
      border-radius:8px;
    ">

      <strong style="font-size:15px;">
        ${escapeHtml(a.label)}
      </strong>

            <div style="
        color:${a.frequency >= 90 ? "#38bdf8" :
                a.frequency >= 80 ? "#22c55e" : "#eab308"};
        font-size:24px;
        font-weight:800;
      ">
        ${a.frequency}%
      </div>

      <small style="
        color:${a.frequency >= 90 ? "#38bdf8" :
                a.frequency >= 80 ? "#22c55e" : "#eab308"};
        font-weight:800;
      ">
        
${a.leagueConfirmed
  
? "ANOMALIA STORICA - SOLO STUDIO"
  
  : "SEGNALE PRELIMINARE"}
  
      </small>

      <div style="
        height:6px;
        background:#334155;
        border-radius:6px;
        overflow:hidden;
        margin-top:6px;
      ">
        <div style="
          width:${a.frequency}%;
          height:6px;
          background:${a.frequency >= 90 ? "#38bdf8" :
                       a.frequency >= 80 ? "#22c55e" : "#eab308"};
        "></div>
      </div>

      <small>
        🏠 Storico casa: ${a.homeHits}/${a.homeN}
        <br>
        ✈️ Storico ospite: ${a.awayHits}/${a.awayN}
      </small>

    </div>
  `).join("")}

  <small>
    Frequenza storica, non probabilità garantita.
  </small>

</div>

` : ""}
        <div class="market-box">
          <span>📊 Campione analizzato</span>
          <div class="market-value">
            ${prediction.sampleSize} partite
          </div>
        </div>

      </div>
    </article>
  `;
}
// ==========================================
// BLOCCO 4F - Collegamento xG -> Poisson
// ==========================================

async function enrichMatchWithExpertData(match) {
  try {
    // Il fixture originale API-Football è salvato in raw
    const sourceGame = match.raw || match;

    // Calcolo xG Casa / Ospite
    const xgData =
      await calculateExpectedGoals(sourceGame);

    // Se non abbiamo dati sufficienti,
    // lasciamo la partita invariata
    if (!xgData) {
      return match;
    }

    // Trasforma gli xG in probabilità Poisson
    const probabilities =
      calculatePoissonProbabilities(
        xgData.homeExpectedGoals,
        xgData.awayExpectedGoals
      );

    return {
      ...match,

      probabilities,

      xg: {
        home: xgData.homeExpectedGoals,
        away: xgData.awayExpectedGoals
      },

      expertData: xgData
    };

  } catch (error) {
    console.error(
      "Errore analisi V5:",
      error
    );

    return match;
  }
  }
async function renderMatches(matches) {
  if (!Array.isArray(matches) || !matches.length) {
    showEmpty(
      "Nessuna partita soddisfa i filtri selezionati."
    );
    return;
  }
resultsInfo.textContent =
  "🚩🟨 Analisi Corner & Cards in corso...";

// V6 CORNER - ANALIZZA PRIMA SOLO PARTITE FUTURE
const upcomingMatches = matches.filter((match) => {
  const source = match.raw || match;

  const kickoff = Date.parse(
    source?.fixture?.date ??
    source?.utcDate ??
    match?.date ??
    ""
  );

  const status = String(
    source?.fixture?.status?.short ??
    source?.status ??
    match?.status ??
    ""
  ).trim().toUpperCase();

  return Number.isFinite(kickoff) &&
    kickoff > Date.now() &&
    ["NS", "SCHEDULED", "TIMED"].includes(status);
});

const enrichedMatches = [];
const expertMode = document.getElementById("v87ExpertMode")?.checked === true;

for (let i = 0; i < upcomingMatches.length; i++) {

  if (v6SearchMetrics?.guardianStop) {
    break;
  }

  const analyzed = await enrichMatchWithCornerCardData(
        upcomingMatches[i], expertMode
  );

  if (v6SearchMetrics?.guardianStop) {
    break;
  }

  enrichedMatches.push(analyzed);
}

if (v6SearchMetrics?.guardianStop) {

  leagueAnomalySamplesCache.clear();
  refereeAnomalyCache.clear();
  anomalyCacheRefreshAt = 0;

  if (!enrichedMatches.length) {
    showEmpty(
      "🛡️ API Guardian: budget raggiunto. " +
      "Storico recuperato e conservato. " +
      "Nessuna analisi completata."
    );
    return;
  }
}

matches = enrichedMatches;
v86CaptureCornerReport(matches);
try {

  for (const match of matches) {
    await recordPredictionHistory(match);
  }

} catch (error) {

  console.warn(
    "Storico pre-match non salvato:", error
  );
}

if (!v6SearchMetrics?.guardianStop) {
  try {
    await updatePredictionHistoryResults();
  } catch (error) {
    console.warn("Aggiornamento storico:", error);
  }
}

matchesCount.textContent =
  `${matches.length} partite`;

resultsInfo.textContent =
  `${getStrategyLabel()} • ${selectedDays} ` +
  `${selectedDays === 1 ? "giorno" : "giorni"} • ` +
  `${matches.length}/${upcomingMatches.length} analizzate`;

if (v6SearchMetrics?.guardianStop) {
  resultsInfo.textContent +=
    " | 🛡️ API Guardian: scansione parziale";
}

    
const anomalyMatches = matches
  .map(m => ({
    ...m,
    realAnomalies: (m.realAnomalies || [])
    
      
.filter(a =>
  a.leagueConfirmed === true &&
  a.leagueN >= 25 &&
  a.homeN >= 8 &&
  a.awayN >= 8 &&
  a.frequency >= 75 &&
  a.leagueGap >= 15
)
      
      .sort((a, b) =>
        Number(b.leagueConfirmed === true) -
        Number(a.leagueConfirmed === true) ||
        b.frequency - a.frequency ||
        (b.leagueGap || 0) - (a.leagueGap || 0)
      )
    
  }))
  .filter(m => m.realAnomalies.length > 0)
  .sort((a, b) =>
    b.realAnomalies[0].frequency -
    a.realAnomalies[0].frequency ||
    b.realAnomalies[0].leagueGap -
    a.realAnomalies[0].leagueGap
  );

const anomalyCount = anomalyMatches.reduce(
  (sum, m) => sum + m.realAnomalies.length, 0
);

// V6 STUDIO - ESPORTAZIONE ANOMALIE REALI
try {
  const studioAnomalies = anomalyMatches.flatMap(m => {
    const raw = m.raw || m;
    const fixtureId = Number(raw?.fixture?.id);
    const date = raw?.fixture?.date;
    const kickoff = Date.parse(date || "");

    const status = String(
      raw?.fixture?.status?.short || ""
    ).toUpperCase();

    if (
      !Number.isSafeInteger(fixtureId) ||
      fixtureId <= 0 ||
      !Number.isFinite(kickoff) ||
      kickoff <= Date.now() ||
      !["NS", "TIMED", "SCHEDULED"].includes(status)
    ) return [];

    return m.realAnomalies.filter(a =>
      
/corner|cartellini/i.test(a.label) &&
a.leagueConfirmed === true &&
      
      a.homeN >= 8 &&
      a.awayN >= 8 &&
      a.leagueN >= 25 &&
      Number.isFinite(a.frequency) &&
      a.frequency >= 75 &&
      a.frequency <= 100 &&
      Number.isFinite(a.leagueFrequency) &&
      Number.isFinite(a.leagueGap) &&
      a.leagueGap >= 15
    ).map(a => ({
      fixtureId,
      date,
      home: m.home,
      away: m.away,
      league: m.league,
      market: a.label,
      strength: a.frequency,
      homeHits: a.homeHits,
      homeSamples: a.homeN,
      awayHits: a.awayHits,
      awaySamples: a.awayN,
      leagueFrequency: a.leagueFrequency,
      leagueSamples: a.leagueN,
      difference: a.leagueGap,
      h2hFrequency: a.h2hFrequency,
      h2hSamples: a.h2hN,
      source: "V6 CORNER & CARDS"
    }));
  });

// V90 - CORNER STUDY FEED
const study = new Map();

for (const a of studioAnomalies) {
  if (!study.has(a.fixtureId)) {
    study.set(a.fixtureId, {
      fixtureId: a.fixtureId,
      sport: "football",
      status: "study",
      home: a.home,
      away: a.away,
      league: a.league || "",
      date: a.date,
      markets: []
    });
  }

  study.get(a.fixtureId).markets.push({
    category: /corner/i.test(a.market)
      ? "corners" : "cards",
    label: a.market,
    evidence: "historical",
    strength: a.strength,
    homeHits: a.homeHits,
    awayHits: a.awayHits,
    homeSamples: a.homeSamples,
    awaySamples: a.awaySamples,
    leagueFrequency: a.leagueFrequency,
    leagueSamples: a.leagueSamples,
    difference: a.difference,
    h2hFrequency: a.h2hFrequency,
    h2hSamples: a.h2hSamples,
    reason: "Scostamento storico dal campionato; solo studio."
  });
}

localStorage.setItem("v90_study_corner", JSON.stringify({
  version: "V90-STUDY",
  source: "corner",
  generatedAt: new Date().toISOString(),
  matches: [...study.values()]
}));

  
  localStorage.setItem(
    "v6_studio_corner_anomalies_v1",
    JSON.stringify({
      generatedAt: new Date().toISOString(),
      anomalies: studioAnomalies
    })
  );

} catch (error) {
  console.warn("V6 Studio Anomalie Corner:", error);
}

  
const anomalyScannerHTML = `
  <article class="match-card">

    <h2 style="color:#22c55e;">
      
🔬 V85 ANOMALIE STORICHE - SOLO STUDIO

    </h2>

    <div class="market-box">
      Partite analizzate: ${matches.length}
      <br>
      Partite con anomalie: ${anomalyMatches.length}
      <br>
      Anomalie rilevate: ${anomalyCount}
      <br><br>
<strong>🔎 DIAGNOSTICA SCANNER</strong>
<br>
Partite senza segnali preliminari:
${matches.filter(m =>
  !(m.realAnomalies || []).some(a =>
    /corner|cartellini|tiri|falli|fuorigioco|gol/i.test(a.label)
  )
).length}
<br>
Mercati con storico campionato insufficiente:
${matches.flatMap(m => m.realAnomalies || [])
  .filter(a =>
    /corner|cartellini|tiri|falli|fuorigioco|gol/i.test(a.label) &&
    a.leagueN < 25
  ).length}
<br>
Mercati con scostamento insufficiente:
${matches.flatMap(m => m.realAnomalies || [])
  .filter(a =>
    /corner|cartellini|tiri|falli|fuorigioco|gol/i.test(a.label) &&
    a.leagueN >= 25 &&
    !a.leagueConfirmed
  ).length}
  
<br><br>
<strong>🌍 COPERTURA CAMPIONATI V83</strong>

${[...new Set(upcomingMatches.map(m =>
  m.league || "Non identificato"
))].sort().map(league => {

  const total = upcomingMatches.filter(m =>
    (m.league || "Non identificato") === league
  ).length;

  const analyzed = matches.filter(m =>
    (m.league || "Non identificato") === league
  );

  const valid = analyzed.filter(m =>
    m.anomalyDebug?.homeValid >= 8 &&
    m.anomalyDebug?.awayValid >= 8
  ).length;

  const color =
    valid === total ? "#22c55e" :
    valid > 0 ? "#eab308" :
    "#ef4444";

  return `
    <div style="
      padding:8px;
      margin-top:6px;
      border-bottom:1px solid #334155;
    ">
      <strong>${escapeHtml(league)}</strong>
      <br>
      Analizzate: ${analyzed.length}/${total}
      <br>
      <span style="color:${color}">
        Campione squadre: ${valid}/${total}
      </span>
    </div>
  `;

}).join("")}

    </div>

<div class="market-box" style="
  margin-top:12px;
  padding:12px;
  border:1px solid #38bdf8;
  border-radius:12px;
">

  <h3 style="color:#38bdf8;">
    🎯 V83 PLAYER EXPERT
  </h3>

  <small>
    Frequenze storiche • Formazioni non confermate
  </small>

  ${matches.filter(m =>
    m.playerAdvancedCandidates?.length > 0
  ).length === 0
    ? `<p>Nessun segnale individuale disponibile.</p>`
    : matches.filter(m =>
        m.playerAdvancedCandidates?.length > 0
      ).map(m => `

      <div style="margin-top:15px;">

        <strong style="color:#f8fafc;">
          ⚽ ${escapeHtml(m.home)} -
          ${escapeHtml(m.away)}
        </strong>

        ${m.playerAdvancedCandidates.map(p => `

          <div style="
            margin-top:10px;
            padding:10px;
            background:#1e293b;
            border-radius:10px;
          ">

            <strong>
              ${escapeHtml(p.name)}
            </strong>

            <small>
              • ${escapeHtml(p.teamSide)}
            </small>

            <div style="margin-top:6px;">
              ${escapeHtml(p.market)}
            </div>

            <div style="
              font-size:23px;
              font-weight:800;
              color:${p.frequency >= 90 ? "#38bdf8" :
                     p.frequency >= 80 ? "#22c55e" :
                     "#eab308"};
            ">
              ${p.frequency}%
            </div>

            <div style="
              background:#334155;
              height:8px;
              border-radius:10px;
              overflow:hidden;
            ">
              <div style="
                width:${p.frequency}%;
                height:100%;
                background:${p.frequency >= 90 ? "#38bdf8" :
                            p.frequency >= 80 ? "#22c55e" :
                            "#eab308"};
              "></div>
            </div>

            <small style="color:#94a3b8;">
              ${p.hits}/${p.samples} presenze valide
            </small>

          </div>

        `).join("")}

      </div>

    `).join("")}

</div>


    ${anomalyMatches.length === 0
      ? `<p>Nessuna anomalia supera i filtri.</p>`
      : anomalyMatches.map(m => `

      <div class="market-box" style="margin-top:12px;">

        <strong style="font-size:17px;">
          ⚽ ${escapeHtml(m.home)} -
          ${escapeHtml(m.away)}
        </strong>

        <br>

        <small>
          ${escapeHtml(m.league || "")}
          • ${escapeHtml(formatMatchDate(m.date))}
        </small>

        
${Object.entries(
  m.realAnomalies.reduce((groups, a) => {

    const label = a.label;

    const category =
      /corner/i.test(label)
        ? "🚩 CORNER" :
      /cartellini/i.test(label)
        ? "🟨 CARTELLINI" :
      /tiri in porta/i.test(label)
        ? "🎯 TIRI IN PORTA" :
      /tiri/i.test(label)
        ? "💥 TIRI TOTALI" :
      /falli/i.test(label)
        ? "⚔️ FALLI" :
      /fuorigioco/i.test(label)
        ? "🚩 FUORIGIOCO" :
      /gol/i.test(label)
        ? "⚽ GOL E GOAL/NO GOAL" :
      /espulsioni/i.test(label)
        ? "🟥 ESPULSIONI" :
        "📊 ALTRI MERCATI";

    (groups[category] ||= []).push(a);

    return groups;

  }, {})
).map(([category, rows], index) => `

<details ${index === 0 ? "open" : ""}
  style="
    margin-top:12px;
    padding:10px;
    background:#111827;
    border:1px solid #334155;
    border-radius:12px;
  ">

  <summary style="
    cursor:pointer;
    color:#38bdf8;
    font-size:15px;
    font-weight:800;
    padding:8px;
  ">
    ${escapeHtml(category)} (${rows.length})
  </summary>

  ${rows.map(a => `
  

        
<div style="
  margin-top:14px;
  padding:14px;
  background:linear-gradient(145deg,#172337,#0f172a);
  border:1px solid #334155;
  border-radius:14px;
  color:#f8fafc;
">

  <strong style="font-size:16px;">
    ${escapeHtml(a.label)}
  </strong>

  <div style="
    font-size:30px;
    font-weight:900;
    margin-top:8px;
    color:${a.frequency >= 90 ? "#38bdf8" :
           a.frequency >= 80 ? "#22c55e" :
           "#eab308"};
  ">
    ${a.frequency}%
  </div>

  <small>Frequenza storica minima</small>

  ${[
    {
      name: "🏠 " + m.home,
      hits: a.homeHits,
      total: a.homeN
    },
    {
      name: "✈️ " + m.away,
      hits: a.awayHits,
      total: a.awayN
    }
  ].map(row => {

    const pct = row.total > 0
      ? Math.floor(row.hits / row.total * 100)
      : 0;

    return `
      <div style="margin-top:14px;">

        <div style="
          display:flex;
          justify-content:space-between;
          align-items:center;
          gap:8px;
        ">
          <strong>${escapeHtml(row.name)}</strong>

          <strong style="color:#22c55e;">
            ${pct}%
          </strong>
        </div>

        <div style="
          height:11px;
          background:#334155;
          border-radius:10px;
          overflow:hidden;
          margin-top:6px;
        ">
          <div style="
            width:${pct}%;
            height:100%;
            background:linear-gradient(
              90deg,#15803d,#4ade80
            );
          "></div>
        </div>

        <small style="color:#94a3b8;">
          ${row.hits}/${row.total} partite valide
        </small>

      </div>
    `;

  }).join("")}

  <div style="
    margin-top:14px;
    padding:10px;
    background:#0f172a;
    border-radius:8px;
  ">

    <strong style="color:${a.leagueConfirmed
      ? "#22c55e" : "#eab308"};">
      ${a.leagueConfirmed
        
? "✓ ANOMALIA STORICA - SOLO STUDIO"
        
        : "⚠ SEGNALE PRELIMINARE"}
    </strong>

    <br>

    <small style="color:#38bdf8;">
      🛡️ Anti-False Wilson:
      ${a.sampleLower95 ?? "N/D"}%
    </small>

  </div>

  <small style="color:#94a3b8;">
  
Frequenza storica: non e una probabilita predittiva validata.

  </small>
  


<div style="
  margin-top:8px;
  padding:8px;
  background:rgba(100,116,139,0.12);
  border-radius:8px;
">

  ${a.leagueFrequency !== null &&
    a.leagueFrequency !== undefined ? `

    <small>
      🏆 Campionato: ${a.leagueFrequency}%
      (${a.leagueHits}/${a.leagueN})
    </small>

    <br>

    <strong style="
      color:${a.leagueConfirmed ?
        "#22c55e" : "#eab308"};
    ">
      Scostamento:
      ${a.leagueGap > 0 ? "+" : ""}${a.leagueGap} punti
    </strong>

    <br>

    <small>
      ${a.leagueConfirmed
        ? "✓ SCOSTAMENTO CONFERMATO"
        : "⚠️ SCOSTAMENTO RIDOTTO"}
    </small>

  ` : `
    <small style="color:#94a3b8;">
      Campione campionato insufficiente
      (${a.leagueN || 0}/25)
    </small>
  `}

</div>
<div style="
  margin-top:8px;
  padding:10px;
  background:rgba(56,189,248,0.08);
  border:1px solid #334155;
  border-radius:8px;
">

  <strong style="color:#38bdf8;">
    ⚔️ SCONTRI DIRETTI H2H
  </strong>

  ${a.h2hFrequency != null ? `

    <div style="
      font-size:22px;
      font-weight:800;
      color:${a.h2hFrequency >= 80 ? "#22c55e" :
              a.h2hFrequency >= 60 ? "#eab308" :
              "#ef4444"};
    ">
      ${a.h2hFrequency}%
    </div>

    <small>
      Esiti favorevoli: ${a.h2hHits}/${a.h2hN}
      <br>
      Stesso campo: ${a.h2hSameVenue}/${a.h2hN}
      <br>
      Gia presenti nello storico:
      ${a.h2hShared}/${a.h2hN}
    </small>

  ` : `
    <div>
      Campione H2H insufficiente:
      ${a.h2hN || 0}/3
    </div>
  `}

  <br>

  <small style="color:#94a3b8;">
    Controllo supplementare, non indipendente
    se presente nello storico delle squadre.
  </small>

</div>
          </div>

      
`).join("")}

</details>

`).join("")}

${m.realAnomalies.some(a =>
  /cartellini|espulsioni/i.test(a.label)
) ? `

<div style="
  margin-top:12px;
  padding:12px;
  border:1px solid #eab308;
  border-radius:10px;
">

  <strong style="color:#eab308;font-size:16px;">
    🟨 ANALISI ARBITRALE V6
  </strong>

  <p>
    Arbitro: ${escapeHtml(
      m.refereeName || "Designazione non disponibile"
    )}
  </p>

  ${m.refereeAnalysis ? `

    <small>
  Partite raccolte: ${m.refereeAnalysis.sampleSize}
  <br>

  Campionato storico:
  ${m.refereeAnalysis.sourceLeagueId === 71
    ? "Serie A Brasile"
    : m.refereeAnalysis.sourceLeagueId === 72
    ? "Serie B Brasile"
    : "Campionato della partita"}

  <br>

  ${m.refereeAnalysis.externalLeague
    ? "⚠️ Storico di un altro campionato"
    : "✓ Storico dello stesso campionato"}

  ${m.refereeAnalysis.sampleSize < 8
    ? "<br>⚠️ Campione insufficiente"
    : ""}
</small>

    ${["FT","1T","2T"].map(period => {

      const p = m.refereeAnalysis.periods[period];

      return `
        <div style="
          margin-top:10px;
          padding:8px;
          background:rgba(234,179,8,0.08);
          border-radius:8px;
        ">

          <strong>${period}</strong>
          <br>
          Gialli totali: ${p.total.yellow.mean ?? "N/D"}
          <br>
          Gialli casa: ${p.home.yellow.mean ?? "N/D"}
          <br>
          Gialli ospite: ${p.away.yellow.mean ?? "N/D"}
          <br>

          <small>
            Campione gialli totali: ${p.total.yellow.n}
          </small>

          ${p.total.yellow.markets.map(v => `
            <div>
              Over ${v.line} gialli:
              ${v.frequency}% (${v.hits}/${v.n})
            </div>
          `).join("")}

          </div>
      `;

    }).join("")}

    <p>
      Più gialli 1T:
      ${m.refereeAnalysis.moreCards.first ?? "N/D"}${m.refereeAnalysis.moreCards.first == null ? "" : "%"}
      <br>
      Più gialli 2T:
      ${m.refereeAnalysis.moreCards.second ?? "N/D"}${m.refereeAnalysis.moreCards.second == null ? "" : "%"}
    </p>

  ` : `
    <small>Storico arbitrale non disponibile.</small>
  `}

</div>

` : ""}
      </div>

    `).join("")}

    <small>
      Frequenze storiche osservate.
      Non sono probabilita future validate.
    </small>

  </article>
`;

// V80 - TOP EVENT CARDS

const v80Valid = (p, min, events) =>

  p?.sufficientData === true &&

  Number.isInteger(p.sampleSize) &&

  p.sampleSize >= min &&

  (!events || (

    Number.isInteger(p.requestedSample) &&

    p.requestedSample >= p.sampleSize &&

    p.sampleSize / p.requestedSample >= 0.8

  ));

const v80RateOK = n =>
  Number.isFinite(n) &&
  n >= 0 && n <= 100;

const v80Pct = n =>
  n.toFixed(1) + "%";

const v80Top = (kind) => {

  let complete = 0;

  const signals = matches.flatMap(m => {

    const events = kind !== "red";

    const g = events
      ? m.penaltyVarAnalysis
      : m.redCardAnalysis;

    const h = g?.home;
    const a = g?.away;
    const l = g?.league;

    if (
      !v80Valid(h, 8, events) ||
      !v80Valid(a, 8, events) ||
      !v80Valid(l, 25, events)
    ) return [];

    const markets = events ? [

      ["⚽ Rigore battuto nella gara",
        "penaltyRate"],

      ["📺 Evento VAR registrato",
        "varRate"],

      ["📺 Rigore confermato VAR",
        "varPenaltyRate"]

    ] : [

      ["🟥 Almeno un rosso nella gara",
        "redRate"]

    ];

    const validMarkets =
      markets.filter(([,key]) =>
        [h[key], a[key], l[key]]
          .every(v80RateOK)
      );

    if (!validMarkets.length) return [];

    complete++;

    return validMarkets.map(([label, key]) => {

      const rate = Math.min(h[key], a[key]);

      const gap = rate - l[key];

      const ref = g?.referee;

      return {

        m, label, key, rate, gap,

        h: h[key],
        a: a[key],
        l: l[key],

        hn: h.sampleSize,
        an: a.sampleSize,
        ln: l.sampleSize,

        ref: v80Valid(ref, 8, events) &&
          v80RateOK(ref[key])
            ? ref[key]
            : null

      };

    }).filter(x =>
      x.gap >= 15 && x.rate > 0
    ).sort((x,y) =>
      y.gap - x.gap ||
      y.rate - x.rate
    ).slice(0, 1);

  }).sort((x,y) =>
    y.gap - x.gap ||
    y.rate - x.rate
  );

  return {signals, complete};
};

const v80EventCard = x => {

  const color = x.gap >= 25
    ? "#22c55e"
    : "#fbbf24";

  return `

    <div class="market-box"
      style="
        margin-top:12px;
        border-left:4px solid ${color};
        padding:12px;
      ">

      <strong style="font-size:17px;">
        ⚽ ${escapeHtml(x.m.home)} -
        ${escapeHtml(x.m.away)}
      </strong>

      <br>

      <small>
        ${escapeHtml(x.m.league || "")}
      </small>

      <p style="
        font-weight:700;
        color:${color};
        text-decoration:underline;
      ">
        ${x.label}
      </p>

      <div style="
        font-size:30px;
        font-weight:800;
        color:${color};
      ">
        ${v80Pct(x.rate)}
      </div>

      <small>
        Frequenza minima osservata
        tra le due squadre
      </small>

      <p>
        🏠 ${v80Pct(x.h)}
        (${x.hn} gare)
        • ✈️ ${v80Pct(x.a)}
        (${x.an} gare)
      </p>

      <div style="
        background:#1e293b;
        padding:10px;
        border-radius:8px;
      ">

        🏆 Campionato: ${v80Pct(x.l)}
        (${x.ln} gare)

        <br>

        <strong style="color:${color};">

          Scostamento minimo:
          +${x.gap.toFixed(1)} punti

        </strong>

        ${x.ref != null && x.ref > 0 ? `

          <br>

          Arbitro:
          ${escapeHtml(
            x.m.refereeName || "Non indicato"
          )}
          • ${v80Pct(x.ref)}

        ` : ""}

      </div>

      <small>
        Tendenza storica,
        non probabilita validata.
      </small>

    </div>

  `;
};

const v80EventPanel = async (title, kind) => {

  const result = v80Top(kind);

  // V81.3 - EVENT STORAGE INDEXEDDB

  try {

    const archive =
      await window.V813Events.read();

  if (!Array.isArray(archive)) {
    throw new Error("Archivio eventi non valido");
  }

  const ids = new Set(
    archive.map(x => x?.id)
  );

  const now = Date.now();

  let changed = false;

  for (const x of result.signals) {

    const source = x.m.raw || x.m;

    const fixture = source?.fixture;

    const fixtureId = Number(fixture?.id);

    const kickoff = Date.parse(
      fixture?.date || ""
    );

    const homeId = Number(
      source?.teams?.home?.id
    );

    const awayId = Number(
      source?.teams?.away?.id
    );

const leagueId = Number(source?.league?.id);
const season = Number(source?.league?.season);

if (![leagueId, season].every(id =>
  Number.isSafeInteger(id) && id > 0
)) continue;

if (Date.now() >= kickoff) continue;

    
    if (
      !Number.isSafeInteger(fixtureId) ||
      fixtureId <= 0 ||
      !Number.isSafeInteger(homeId) ||
      homeId <= 0 ||
      !Number.isSafeInteger(awayId) ||
      awayId <= 0 ||
      homeId === awayId ||
      fixture?.status?.short !== "NS" ||
      !Number.isFinite(kickoff) ||
      kickoff <= now ||
      ![
        "redRate",
        "penaltyRate",
        "varRate",
        "varPenaltyRate"
      ].includes(x.key)
    ) continue;

    const id =
      
"V85:" + fixtureId + ":" + x.key;
    

    if (ids.has(id)) continue;

    archive.push({

      id,
      fixtureId,
      homeId,
      awayId,

      home: x.m.home,
      away: x.m.away,

      date: new Date(kickoff).toISOString(),
      createdAt: new Date(now).toISOString(),

      model: "V81",
      
validationVersion: 85,
leagueId,
season,
      
      market: x.key,

      rate: x.rate,
      gap: x.gap,

      homeRate: x.h,
      awayRate: x.a,
      leagueRate: x.l,

      homeSample: x.hn,
      awaySample: x.an,
      leagueSample: x.ln,

      status: "pending",
      result: null

    });

    ids.add(id);

    changed = true;
  }

if (changed) {

  await window.V813Events.update(current => {

    const known = new Set(
      current.map(x => x?.id)
    );

    for (const item of archive) {

      if (item?.id && !known.has(item.id)) {

        current.push(item);

        known.add(item.id);
      }
    }

    return current;
  });
}

} catch (error) {

  console.warn("Registro eventi V81:", error);
}
  return `

    <article class="match-card">

      <h2 style="color:${
        kind === "red"
          ? "#f87171"
          : "#fbbf24"
      };">

        ${title}

      </h2>

      <small>
        Verde: +25 punti o piu.
        Giallo: +15 punti o piu.
      </small>

      ${result.signals.length

        ? result.signals
            .map(v80EventCard)
            .join("")

        : result.complete === 0

          ? "<p>Storico insufficiente per il confronto.</p>"

          : "<p>Nessuna tendenza supera i filtri.</p>"

      }

      <small>
        Campioni utilizzabili:
        ${result.complete}/${matches.length}.
        Segnali: ${result.signals.length}.
      </small>

      ${result.complete > 0 &&
        result.complete < matches.length

        ? "<br><small>Altre gare escluse per dati insufficienti.</small>"

        : ""}

    </article>

  `;
};
// V81.3 - ANTI-FALSE EVENTS DASHBOARD

const v813EventsDashboard = async () => {

  try {

    const archive =
      await window.V813Events.read();

    if (!Array.isArray(archive)) {
      throw new Error(
        "Archivio eventi non valido"
      );
    }

    const markets = [
      ["redRate", "🟥 Espulsioni"],
      ["penaltyRate", "⚽ Rigori battuti"],
      ["varRate", "📺 Eventi VAR registrati"],
      ["varPenaltyRate", "⚽ Rigori confermati VAR"]
    ];

    const unique = new Map();

    for (const x of archive) {

      const created = Date.parse(x?.createdAt);
      const kickoff = Date.parse(x?.date);

      if (
        x?.model !== "V81" ||
        !Number.isSafeInteger(x.fixtureId) ||
        x.fixtureId <= 0 ||
        !markets.some(([key]) => key === x.market) ||
        !Number.isFinite(created) ||
        !Number.isFinite(kickoff) ||
        created >= kickoff
      ) continue;

      const id =
        x.fixtureId + ":" + x.market;

      if (!unique.has(id)) {
        unique.set(id, x);
      }
    }

    const rows = [...unique.values()];

// V85 - AUDIT EVENTI PER CAMPIONATO E STAGIONE
const cohorts = new Map();
const seenV85 = new Set();

for (const x of archive) {
  if (x?.validationVersion !== 85 ||
      x.model !== "V81" ||
      !markets.some(([key]) => key === x.market) ||
      ![x.fixtureId,x.leagueId,x.season].every(n =>
        Number.isSafeInteger(n) && n > 0) ||
      !(Date.parse(x.createdAt) < Date.parse(x.date)) ||
      x.status !== "settled" ||
      ![0,1].includes(x.result) ||
      !(Date.parse(x.settledAt) >= Date.parse(x.date)+10800000) ||
      !(Date.parse(x.settledAt) <= Date.now()) ||
      x.resultSource !== (x.market === "redRate"
        ? "statistics" : "recorded-events")) continue;

  const id = x.fixtureId + ":" + x.market;

  if (seenV85.has(id)) continue;
  seenV85.add(id);

  const key = [x.leagueId,x.season,x.market].join("|");

  const g = cohorts.get(key) || {
    leagueId:x.leagueId,
    season:x.season,
    market:x.market,
    n:0,
    positive:0
  };

  g.n++;
  g.positive += x.result;
  cohorts.set(key,g);
}

const auditV85 = `<details class="market-box">
  <summary>📊 V85 - Esiti eventi per campionato</summary>

  ${[...cohorts.values()].sort((a,b)=>b.n-a.n)
    .slice(0,20).map(g=>`<p>
      Campionato ID ${g.leagueId} - ${g.season}<br>
      ${markets.find(([k])=>k===g.market)[1]}<br>
      Eventi registrati: ${g.positive}/${g.n}<br>
      Frequenza: ${(100*g.positive/g.n).toFixed(1)}%<br>
      ${g.market==="redRate"
        ? "Wilson: "+(100*v83WilsonLower(g.positive,g.n)).toFixed(1)+"%"
        : "Copertura eventi da verificare"}
    </p>`).join("") || "<p>Nessun esito V85 disponibile.</p>"}

  <small>Solo diagnostica. Nessuna probabilita futura validata.</small>
</details>`;

    
    const cards = markets.map(([key, label]) => {

      const data = rows.filter(
        x => x.market === key
      );

      const verified = data.filter(x =>

        x.status === "settled" &&
        [0,1].includes(x.result) &&
        Date.parse(x.settledAt) >=
          Date.parse(x.date) + 10800000 &&
        x.resultSource === (
          key === "redRate"
            ? "statistics"
            : "recorded-events"
        )
      );

      const n = verified.length;

      const positive = verified.filter(
        x => x.result === 1
      ).length;

      const negative = n - positive;

      const waiting = data.filter(
        x => x.status === "pending"
      ).length;

      const excluded =
        data.length - n - waiting;

      const pct = n
        ? (positive / n * 100).toFixed(1)
        : null;

      return `

        <div class="market-box"
          style="margin:12px 0;padding:12px;">

          <strong>${label}</strong>

          <div style="
            font-size:26px;
            font-weight:bold;
          ">
            ${pct === null ? "N/D" : pct + "%"}
          </div>

          <small>
            Frequenza esiti positivi (API)
          </small>

          <div style="
            height:8px;
            background:#334155;
            border-radius:8px;
            overflow:hidden;
            margin:10px 0;
          ">

            <div style="
              height:100%;
              background:#38bdf8;
              width:${pct || 0}%;
            "></div>

          </div>

          <p>
            🟢 Positivi: ${positive} |
            🔴 Negativi: ${negative}
          </p>

          <p>
            ⏳ In attesa: ${waiting} |
            Verificati: ${n}
          </p>

<p>Wilson 95% esiti registrati:
  ${n ? (100*v83WilsonLower(positive,n)).toFixed(1)+"%" : "N/D"}
</p>
<small>Limite della frequenza osservata, non probabilita della prossima gara.</small>

          <small>
            Esclusi: ${excluded} |
            ${n < 30
              ? "Campione insufficiente per valutare l'affidabilita"
              : "Da validare con confronto indipendente"}
          </small>

        </div>
      `;

    }).join("");

    return `

      <article class="match-card">

        <h2 style="color:#38bdf8;">
          🛡️ ANTI-FALSE EVENTS V81.3
        </h2>

        <p>
          Segnali pre-match: ${rows.length} |
          Partite distinte:
          ${new Set(
            rows.map(x => x.fixtureId)
          ).size}
        </p>

${auditV85}

        ${cards}

        <small>
          Esiti secondo i dati API.
          Un evento non registrato
          non prova che non sia avvenuto.
          Frequenze osservate,
          non probabilita validate
          ne indicazioni di giocata.
        </small>

      </article>
    `;

  } catch (error) {

    console.warn(
      "Dashboard eventi:", error
    );

    return '<article class="match-card">Archivio eventi non leggibile. Nessun dato cancellato.</article>';
  }
};
resultsContainer.innerHTML =

  
`<article class="match-card">
  <h2 style="color:#38bdf8;">
    🧠 V85 PREDICTIVE EXPERT
  </h2>

  

${renderV85HistoryAudit(matches)}

<small>Solo analisi statistica. Validazione in verifica.</small>


  <h3>📅 RIEPILOGO GIORNALIERO</h3>

  ${getSearchDates().map(day => {
    const byDay = m => {
      const d = new Date(m.raw?.fixture?.date || m.date || "");
      return Number.isFinite(d.getTime()) &&
        formatApiDate(d) === day;
    };

    return `<p>
      <strong>${escapeHtml(day.split("-").reverse().join("/"))}</strong><br>
      Future rilevate: ${upcomingMatches.filter(byDay).length}<br>
      Analizzate: ${matches.filter(byDay).length}
    </p>`;
  }).join("")}

  <small>Conteggi dello scanner, non garanzia di copertura API.</small>
</article>

<details class="market-box">
  <summary>🔬 Anomalie storiche - solo studio</summary>` +
anomalyScannerHTML +
"</details>" +
  renderCornerTotalDiagnosticV851(matches) +
  await renderCornerTotalBacktestV856() +
`<details class="market-box">
  <summary>🟥 Espulsioni, rigori e VAR - studio storico</summary>` +
  
  await v80EventPanel(
    "🟥 RED CARD EXPERT V80", "red"
  ) +

  await v80EventPanel(
    "⚽ PENALTY & VAR EXPERT V80", "events"
  ) +

  `<details class="market-box">

    <summary>
      Diagnostica eventi API
    </summary>

    <p>
      ${escapeHtml(v80EventDiagnosticText())}
    </p>

    <small>
      Copertura effettiva degli eventi
      da verificare.
      VAR non equivale a revisione al monitor.
    </small>

  </details>` +

await v813EventsDashboard() +
"</details>" +
`<details class="market-box">
  <summary>🧪 Vecchi modelli e simulazioni - non validati</summary>` +
  
  renderCornerCardAiAgent(matches) +

  renderCornerCardModerateSlip(matches) +

  renderHighOddsCornerCardSlip(matches) +

  
anomalyMatches.map(renderMatchCard).join("") +
"</details>";
    // V87.4 - MOSTRA SOLO RISULTATI CLEAN
  try {
    const cleanHTML = renderV87CornerClean(matches);
    const panel = document.getElementById("v87TechnicalControls");

    if (panel) {
      let technical = document.getElementById("v87TechnicalResults");

      if (!technical) {
        technical = document.createElement("div");
        technical.id = "v87TechnicalResults";
        panel.append(technical);
      }

      technical.replaceChildren(
        ...Array.from(resultsContainer.childNodes)
      );

      resultsContainer.innerHTML = cleanHTML;
      panel.open = false;
    }
  } catch (error) {
    console.warn("Visualizzazione Clean V87:", error);
  }
  
  // V6 STUDIO TV - Esporta corner e cartellini
  try {
    const studioMatches = matches.map(match => {
      const p = match.cornerCardPrediction;

      const groups = [
        ["corners", "cornerTotal", "Corner totali",
          p?.corners?.markets?.markets, "corner"],
        ["corners", "cornerHome", "Corner casa",
          p?.corners?.homeMarkets?.markets, "corner-home"],
        ["corners", "cornerAway", "Corner ospite",
          p?.corners?.awayMarkets?.markets, "corner-away"],
        ["cards", "cardsTotal", "Cartellini totali",
          p?.yellowCards?.markets?.markets, "cards"],
        ["cards", "cardsHome", "Cartellini casa",
          p?.yellowCards?.homeMarkets?.markets, "cards-home"],
        ["cards", "cardsAway", "Cartellini ospite",
          p?.yellowCards?.awayMarkets?.markets, "cards-away"]
      ];

      return {
        home: match.home,
        away: match.away,
        date: String(match.date || "").slice(0, 10),
        league: String(match.league || ""),
        markets: groups.flatMap(
          ([category, key, title, items, type]) =>
            (Array.isArray(items) ? items : [])
              .filter(m =>
                Number.isFinite(Number(m?.line)) &&
                Number.isFinite(Number(m?.percent)) &&
                Number(m.percent) >= 1 &&
                Number(m.percent) <= 100
              )
              .slice(0, 6)
              .map(m => ({
                category,
                key,
                label: `${title} Over ${m.line}`,
                probability: Number(m.percent),
                confidence: calculateCornerCardConfidence(p, type),
                sampleSize: Number(p?.sampleSize) || 0,
                source: "V6 CORNER & CARDS"
              }))
        )
      };
    });

    localStorage.setItem(
      "v6_studio_corner_feed_v1",
      JSON.stringify({
        source: "V6 CORNER & CARDS",
        generatedAt: new Date().toISOString(),
        matches: studioMatches
      })
    );
  } catch (error) {
    console.warn("V6 Studio TV Corner:", error);
  }
  
}
// ==========================================
// AGENTE IA V6 CORNER & CARDS
// ==========================================

const CORNER_AI_MODES = {
  AUTO: "auto",
  MANUAL: "manual"
};

const CORNER_AI_BET_TYPES = {
  SINGLE: "single",
  DOUBLE: "double"
};

let cornerAiMode = CORNER_AI_MODES.AUTO;
let cornerAiBetType = CORNER_AI_BET_TYPES.SINGLE;
let cornerAiManualSelections = [];
let cornerAiCandidates = [];

function renderCornerCardAiAgent(matches) {
    cornerAiCandidates = (matches || []).filter((match) => {
    const source = match.raw || match;

    const kickoff = Date.parse(
      source?.fixture?.date ||
      source?.utcDate ||
      match.date ||
      ""
    );

    return (
      Number.isFinite(kickoff) &&
      kickoff > Date.now() &&
      !!match.cornerCardPrediction
    );
  });
    const aiMarketOptions = [];

  cornerAiCandidates.forEach((match) => {
    const prediction = match.cornerCardPrediction;

    const cornerConfidence =
      Number(match.cornerCardConfidence?.corner) || 0;

    const cardConfidence =
      Number(match.cornerCardConfidence?.cards) || 0;

    const cornerMarkets =
      prediction.corners?.markets?.markets || [];

    const cardMarkets =
      prediction.yellowCards?.markets?.markets || [];
        cornerMarkets.forEach((market) => {
      const probability = Number(market.percent);

      if (
  Number.isFinite(Number(market.line)) &&
  Number(market.line) >= 7.5 &&
  Number(market.line) <= 9.5 &&
  Number.isFinite(probability) &&
  probability >= 65 &&
  cornerConfidence >= 50
) {
      
aiMarketOptions.push({
  match,
  type: "corner",
  line: Number(market.line),
  label: `🚩 Over ${market.line} Corner totali`,
  probability,
  confidence: cornerConfidence,
  
score: probability * 0.65 + cornerConfidence * 0.35 - (cornerConfidence < 70 ? 3 : 0),
  
});
        
      }
    });
        cardMarkets.forEach((market) => {
      const probability = Number(market.percent);

      if (
  Number.isFinite(Number(market.line)) &&
  Number(market.line) >= 2.5 &&
  Number(market.line) <= 4.5 &&
  Number.isFinite(probability) &&
  probability >= 65 &&
  cardConfidence >= 50
) {
        
aiMarketOptions.push({
  match,
  type: "cards",
  line: Number(market.line),
  label: `🟨 Over ${market.line} Cartellini totali`,
  probability,
  confidence: cardConfidence,
  score: probability * 0.65 + cardConfidence * 0.35 - (cardConfidence < 70 ? 3 : 0),
});
        
      }
    });

      const teamMarkets = [
      {
        type: "corner-home",
        label: `🏠 ${match.home} Corner`,
        markets: prediction.corners?.homeMarkets?.markets
      },
      {
        type: "corner-away",
        label: `✈️ ${match.away} Corner`,
        markets: prediction.corners?.awayMarkets?.markets
      },
      {
        type: "cards-home",
        label: `🏠 ${match.home} Cartellini`,
        markets: prediction.yellowCards?.homeMarkets?.markets
      },
      {
        type: "cards-away",
        label: `✈️ ${match.away} Cartellini`,
        markets: prediction.yellowCards?.awayMarkets?.markets
      }
    ];
        teamMarkets.forEach(({ type, label, markets }) => {
      const confidence =
        calculateCornerCardConfidence(prediction, type);

      (markets || []).forEach((market) => {
        const line = Number(market.line);
        const probability = Number(market.percent);

     const minLine = type.startsWith("corner") ? 3.5 : 1.5;
const maxLine = type.startsWith("corner") ? 5.5 : 2.5;

if (
  !Number.isFinite(line) ||
  !Number.isFinite(probability) ||
  line < minLine ||
  line > maxLine ||
  probability < 65 ||
  confidence < 50
) return;

        
aiMarketOptions.push({
  match,
  type,
  line,
  label: `${label} Over ${line}`,
  probability,
  confidence,
  score: probability * 0.65 + confidence * 0.35
});
        
      });
    });

  });
  aiMarketOptions.sort((a, b) => {
  const getLine = (pick) =>
    Number(pick.label.match(/Over\s+(\d+(?:\.\d+)?)/)?.[1] || 0);

  const getCategory = (pick) =>
    pick.label.includes("Corner") ? "corner" : "cards";

  const getBalancedScore = (pick) => {
    const line = getLine(pick);
    const category = getCategory(pick);

    const baseLine = category === "corner"
      ? (pick.label.includes("totali") ? 7.5 : 3.5)
      : (pick.label.includes("totali") ? 2.5 : 1.5);

    

  const extraLine = Number.isFinite(line)
  ? Math.max(0, line - baseLine)
  : 0;

const difficultyPenalty = Math.min(8, extraLine * 2);

return pick.score - difficultyPenalty;
  };

  return getBalancedScore(b) - getBalancedScore(a);
});

  const aiBestPicks = [];
  const aiUsedMatches = new Set();

  aiMarketOptions.forEach((option) => {
    const match = option.match;
    const matchKey = `${match.home}|${match.away}|${match.date || ""}`;
    const anomalyPrefixes = {
      corner: "Corner Totali FT Over ",
      "corner-home": "Corner Casa FT Over ",
      "corner-away": "Corner Ospite FT Over ",
      cards: "Cartellini gialli Totali FT Over ",
      "cards-home": "Cartellini gialli Casa FT Over ",
      "cards-away": "Cartellini gialli Ospite FT Over "
    };

    const prefix = anomalyPrefixes[option.type];

    const confirmedAnomaly = prefix &&
      (match.realAnomalies || []).find(a =>
        a.label === prefix + option.line &&
        a.leagueConfirmed === true &&
        a.leagueN >= 25 &&
        a.homeN >= 8 &&
        a.awayN >= 8 &&
        a.frequency >= 75
      );

    if (!confirmedAnomaly) return;

    option.confirmedAnomaly = confirmedAnomaly;
    if (aiUsedMatches.has(matchKey)) return;



    if (
  option.probability < 72 ||
  option.confidence < 60 ||
  option.score < 68
) return;
    
      
    aiUsedMatches.add(matchKey);
    aiBestPicks.push(option);
  });

    const aiPickLimit =
    cornerAiBetType === CORNER_AI_BET_TYPES.DOUBLE ? 2 : 1;

  const aiSelectedPicks =
    cornerAiMode === CORNER_AI_MODES.MANUAL
      ? aiBestPicks
          .filter((pick) =>
            cornerAiManualSelections.includes(
              `${pick.match.home}|${pick.match.away}|${pick.match.date || ""}`
            )
          )
          .slice(0, aiPickLimit)
      : aiBestPicks.slice(0, aiPickLimit);
    const aiManualOptionsHtml = aiBestPicks.map((pick) => {
    const key = `${pick.match.home}|${pick.match.away}|${pick.match.date || ""}`;
    const checked = cornerAiManualSelections.includes(key);

    return `
      <label style="display:block;margin:8px 0">
        <input type="checkbox"
  data-corner-ai-key="${encodeURIComponent(key)}"
  onchange="window.cornerAiToggleManualPick(this.dataset.cornerAiKey, this.checked)"
  ${checked ? "checked" : ""}>
        ⚽ ${pick.match.home} - ${pick.match.away}
        | ${pick.label}
        | ${pick.probability.toFixed(1)}%
      </label>
    `;
  }).join("");
    window.cornerAiToggleManualPick = function(encodedKey, checked) {
    const key = decodeURIComponent(encodedKey);

    if (checked) {
      if (!cornerAiManualSelections.includes(key)) {
        cornerAiManualSelections.push(key);
      }
    } else {
      cornerAiManualSelections =
        cornerAiManualSelections.filter(item => item !== key);
    }

    const agent = document.getElementById("cornerAiAgent");
    if (agent) {
      agent.outerHTML = renderCornerCardAiAgent(cornerAiCandidates);
    }
  };
    const aiPicksHtml = aiSelectedPicks.length
    ? aiSelectedPicks.map((pick) => `
        <div class="market-box">
          <strong>⚽ ${pick.match.home} - ${pick.match.away}</strong>
          <p>🎯 ${pick.label}</p>
          <p>📊 Probabilità: ${pick.probability.toFixed(1)}%</p>
          <p>🛡️ Confidence: ${pick.confidence.toFixed(1)}%</p>
          <p>⭐ Score IA: ${pick.score.toFixed(1)}%</p>
          <p>💰 Quota equa IA: ${(100 / pick.probability).toFixed(2)}</p>
          <p>🏦 Quota bookmaker: <<input type="number" class="corner-ai-bookmaker-odd" min="1.01" step="0.01" placeholder="Es. 1.35" style="width:110px;padding:6px;border-radius:6px;"oninput="window.cornerAiCheckValue(this); window.cornerAiUpdateCombinedValue()" "></p>
          <p class="corner-ai-value-result" data-probability="${pick.probability}">📊 Inserisci la quota per valutare la convenienza.</p>
        </div>
      `).join("")
        : `<div class="market-box">
         ⚠️ Nessun pronostico supera i filtri IA.
       </div>`;
  
window.cornerAiCheckValue = function(input) {
  const result = input.closest(".market-box")
    ?.querySelector(".corner-ai-value-result");

  if (!result) return;

  const quota = Number(input.value);

  if (!Number.isFinite(quota) || quota <= 1) {
    result.textContent = "📊 Inserisci una quota valida.";
    return;
  }

  const agent = document.getElementById("cornerAiAgent");
  const inputs = Array.from(
    agent?.querySelectorAll(".corner-ai-bookmaker-odd") || []
  );

  const pick = aiSelectedPicks[inputs.indexOf(input)];

  if (!pick) {
    result.textContent = "⚠️ Pronostico non disponibile.";
    return;
  }

  const stats = getV6CalibrationStats(
    pick.type,
    pick.line,
    pick.probability,
    pick.match.league || ""
  );

  if (!stats.enoughData) {
    result.textContent =
      `🟡 VALUE NON VALIDATO • Storico ${stats.sample}/50`;
    return;
  }

  const error = Math.abs(
    stats.expectedPercent - stats.observedPercent
  );

  if (stats.lower95 < 70 || error > 10) {
    result.textContent =
      "🛑 VALUE NON CONFERMATO • Calibrazione insufficiente";
    return;
  }

  const value = (
    quota * (stats.lower95 / 100) - 1
  ) * 100;

  result.textContent = value >= 5
    ? `🟢 Vantaggio prudente stimato +${value.toFixed(1)}%`
    : `⚠️ Nessun value robusto (${value.toFixed(1)}%)`;
  // V92.7.5 - CORNER VALIDATED LEDGER

try {
  const fixture = pick.match.raw?.fixture;
  const fixtureId = Number(fixture?.id);
  const now = Date.now();

  if (
    Number.isSafeInteger(fixtureId) &&
    fixtureId > 0 &&
    ["NS", "TIMED", "SCHEDULED"]
      .includes(fixture?.status?.short) &&
    Date.parse(fixture.date) > now &&
    pick.confirmedAnomaly?.leagueConfirmed === true &&
    stats.enoughData === true &&
    stats.sample >= 50 &&
    Number.isFinite(stats.lower95) &&
    stats.lower95 >= 70 &&
    stats.lower95 <= 100 &&
    Number.isFinite(error) &&
    error <= 10 &&
    Number.isFinite(value) &&
    value >= 5 &&
    quota >= 1.25 &&
    quota <= 2.30
  ) {

    const key = "v92_corner_simulation_ledger";

    const ledger = JSON.parse(
      localStorage.getItem(key) || "[]"
    );

    if (!Array.isArray(ledger)) {
      throw new Error("Archivio non valido");
    }

    const id = [
      "corner",
      fixtureId,
      pick.type,
      pick.line
    ].join("|");

    if (!ledger.some(x => x?.id === id)) {

      ledger.push({
        id,
        fixtureId,
        sport: "football",
        home: pick.match.home,
        away: pick.match.away,
        league: pick.match.league,
        kickoff: fixture.date,
        type: pick.type,
        line: pick.line,
        market: pick.label,
        odds: quota,
        reference: stats.lower95,
        frequency: stats.observedPercent,
        sampleSize: stats.sample,
        calibrationScope: stats.scope,
        expectedValue: value,
        validated: true,
        source: "V6 CORNER & CARDS",
        approvalMode: "simulation",
        recordedAt: new Date(now).toISOString(),
        status: "pending",
        won: null,
        settledAt: null
      });

      localStorage.setItem(
        key, JSON.stringify(ledger)
      );

      console.log("V92.7.5 Corner registrata");
    }
  }

} catch (error) {
  console.warn("V92 Corner Ledger:", error);
}
};
  
  
window.cornerAiUpdateCombinedValue = function() {
  const agent = document.getElementById("cornerAiAgent");
  if (!agent) return;

  const inputs = Array.from(
    agent.querySelectorAll(".corner-ai-bookmaker-odd")
  );

  const bookmaker = document.getElementById(
    "cornerAiCombinedBookmaker"
  );

  const valueResult = document.getElementById(
    "cornerAiCombinedValue"
  );

  if (!bookmaker || !valueResult) return;

  const odds = inputs.map(input => Number(input.value));

  if (
    odds.length !== 2 ||
    odds.some(q => !Number.isFinite(q) || q <= 1)
  ) {
    bookmaker.textContent = "--";
    valueResult.textContent = "Inserisci le due quote";
    return;
  }

  const combinedOdds = odds[0] * odds[1];
  bookmaker.textContent = combinedOdds.toFixed(2);

  if (aiSelectedPicks.length !== 2) {
    valueResult.textContent = "Doppia non disponibile";
    return;
  }

  const stats = aiSelectedPicks.map(pick =>
    getV6CalibrationStats(
      pick.type,
      pick.line,
      pick.probability,
      pick.match.league || ""
    )
  );

  if (stats.some(item => !item.enoughData)) {
    valueResult.textContent =
      "🟡 VALUE NON VALIDATO • Storico insufficiente";
    return;
  }

  const reliable = stats.every(item =>
    item.lower95 >= 70 &&
    Math.abs(
      item.expectedPercent - item.observedPercent
    ) <= 10
  );

  if (!reliable) {
    valueResult.textContent =
      "🛑 VALUE NON CONFERMATO • Calibrazione insufficiente";
    return;
  }

  const conservativeProbability =
    (stats[0].lower95 / 100) *
    (stats[1].lower95 / 100);

  const value =
    (combinedOdds * conservativeProbability - 1) * 100;

  valueResult.textContent = value >= 5
    ? `🟡 Vantaggio teorico +${value.toFixed(1)}% • Da validare`
    : `⚠️ Nessun value robusto (${value.toFixed(1)}%)`;
};
  
  window.cornerAiSetMode = function(mode) {
    cornerAiMode = mode;
    const agent = document.getElementById("cornerAiAgent");
    if (agent) agent.outerHTML = renderCornerCardAiAgent(cornerAiCandidates);
  };

  window.cornerAiSetBetType = function(type) {
    cornerAiBetType = type;
    const agent = document.getElementById("cornerAiAgent");
    if (agent) agent.outerHTML = renderCornerCardAiAgent(cornerAiCandidates);
  };
  const aiActiveButtonStyle =
  "background:#16a34a !important;color:white !important;border:2px solid #22c55e !important;font-weight:bold;";

const aiInactiveButtonStyle =
  "background:#e5e7eb;color:#374151;border:2px solid #9ca3af;";
  const aiCombinedProbability =
  aiSelectedPicks.length === 2
    ? aiSelectedPicks.reduce(
        (total, pick) => total * (pick.probability / 100),
        1
      ) * 100
    : 0;

const aiCombinedFairOdds =
  aiCombinedProbability > 0
    ? 100 / aiCombinedProbability
    : 0;
return `
    <article class="match-card" id="cornerAiAgent">
      <div class="teams">
        🤖 AGENTE IA V6 CORNER & CARDS
      </div>

      <div class="market-box">
  <strong>🤖 Modalità Agente IA</strong>

  <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;">
    <button type="button" id="cornerAiAutoBtn" style="${cornerAiMode === CORNER_AI_MODES.AUTO ? aiActiveButtonStyle : aiInactiveButtonStyle}"onclick="cornerAiSetMode('auto')">
      🤖 AUTOMATICO
    </button>
    <button type="button" id="cornerAiManualBtn" style="${cornerAiMode === CORNER_AI_MODES.MANUAL ? aiActiveButtonStyle : aiInactiveButtonStyle}"onclick="cornerAiSetMode('manual')">
      ✋ MANUALE
    </button>
  </div>

  <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;">
    <button type="button" id="cornerAiSingleBtn"style="${cornerAiBetType === CORNER_AI_BET_TYPES.SINGLE ? aiActiveButtonStyle : aiInactiveButtonStyle}" onclick="cornerAiSetBetType('single')">
      🎯 SINGOLA
    </button>
    <button type="button" id="cornerAiDoubleBtn"style="${cornerAiBetType === CORNER_AI_BET_TYPES.DOUBLE ? aiActiveButtonStyle : aiInactiveButtonStyle}" onclick="cornerAiSetBetType('double')">
      🎯 DOPPIA
    </button>
  </div>
</div>

      <div class="market-box">
  <strong>
    ${cornerAiBetType === CORNER_AI_BET_TYPES.DOUBLE
      ? "🎯 DOPPIA IA"
      : "🎯 SINGOLA IA"}
  </strong>
</div>
${cornerAiMode === CORNER_AI_MODES.MANUAL
  ? `
    <div class="market-box">
      <strong>✋ Seleziona le partite manualmente</strong>
      <p>Scegli le partite per la tua Singola o Doppia.</p>
      ${aiManualOptionsHtml || "<p>Nessuna partita disponibile.</p>"}
    </div>
  `
  : ""}
${aiPicksHtml}
${cornerAiBetType === CORNER_AI_BET_TYPES.DOUBLE &&
  aiSelectedPicks.length === 2
    ? `
      <div class="market-box">
        
<strong>📊 RIEPILOGO DOPPIA IA</strong>

<p>🎯 Probabilità teorica non calibrata:
  ${aiCombinedProbability.toFixed(1)}%
</p>

<p>💰 Quota teorica grezza:
  ${aiCombinedFairOdds.toFixed(2)}
</p>

<p>🏦 Quota bookmaker combinata:
  <strong id="cornerAiCombinedBookmaker">--</strong>
</p>

<p>🛡️ Verifica Value Bet doppia:
  <strong id="cornerAiCombinedValue">
    Inserisci le due quote
  </strong>
</p>

<p style="font-size:12px;opacity:0.8;">
  ⚠️ Probabilità e quota teorica non validate.
  Il controllo Value Bet utilizza lo storico,
  ma richiede ulteriori verifiche statistiche.
</p>

      </div>
    `
    : ""}
    </article>
  `;
}
  function renderCornerCardModerateSlip(matches) {
  const candidates = [];

  matches.forEach((match) => {
    
const source = match.raw || match;

const kickoff = Date.parse(
  source?.fixture?.date ||
  source?.utcDate ||
  match.date ||
  ""
);

if (!Number.isFinite(kickoff) || kickoff <= Date.now()) {
  return;
}
    
    const prediction = match.cornerCardPrediction;

    if (!prediction) return;

    const cornerConfidence =
      Number(match.cornerCardConfidence?.corner) || 0;

    const cardConfidence =
      Number(match.cornerCardConfidence?.cards) || 0;

    const options = [];

    const cornerMarkets =
      prediction.corners?.markets?.markets || [];

    const cardMarkets =
      prediction.yellowCards?.markets?.markets || [];

    cornerMarkets.forEach((market) => {
      const probability = Number(market.percent);

      if (
        probability >= 65 &&
        cornerConfidence >= 50
      ) {
        options.push({
          label: `🚩 Over ${market.line} Corner`,
          value: probability,
          confidence: cornerConfidence
        });
      }
    });

    cardMarkets.forEach((market) => {
      const probability = Number(market.percent);

      if (
        probability >= 65 &&
        cardConfidence >= 50
      ) {
        options.push({
          label: `🟨 Over ${market.line} Cartellini`,
          value: probability,
          confidence: cardConfidence
        });
      }
    });

const teamGroups = [
  {
    type: "corner-home",
    label: `🏠 ${match.home}`,
    category: "Corner",
    markets: prediction.corners?.homeMarkets?.markets,
    lines: [3.5, 4.5, 5.5]
  },
  {
    type: "corner-away",
    label: `✈️ ${match.away}`,
    category: "Corner",
    markets: prediction.corners?.awayMarkets?.markets,
    lines: [3.5, 4.5, 5.5]
  },
  {
    type: "cards-home",
    label: `🏠 ${match.home}`,
    category: "Cartellini",
    markets: prediction.yellowCards?.homeMarkets?.markets,
    lines: [1.5, 2.5]
  },
  {
    type: "cards-away",
    label: `✈️ ${match.away}`,
    category: "Cartellini",
    markets: prediction.yellowCards?.awayMarkets?.markets,
    lines: [1.5, 2.5]
  }
];

teamGroups.forEach(({ type, label, category, markets, lines }) => {
  const confidence = calculateCornerCardConfidence(prediction, type);

  (markets || []).forEach((market) => {
    const line = Number(market.line);
    const probability = Number(market.percent);

    if (!lines.includes(line)) return;
    if (probability < 65 || confidence < 50) return;

    options.push({
      label: `${label} Over ${line} ${category}`,
      value: probability,
      confidence
    });
  });
});
    
    options.sort((a, b) => {
      const scoreA =
        a.value * 0.65 +
        a.confidence * 0.35;

      const scoreB =
        b.value * 0.65 +
        b.confidence * 0.35;

      return scoreB - scoreA;
    });

  
    options.forEach((option) => {
      candidates.push({
        match,
        prediction: option,
        score:
          option.value * 0.65 +
          option.confidence * 0.35
      });
    });
  });

  const picks = candidates
    .filter(({ match, prediction, score }) => {
      if (
        prediction.value < 68 ||
        prediction.confidence < 55 ||
        score < 65
      ) {
        return false;
      }

      const label = String(prediction.label || "");
      const lineMatch = label.match(
        /\bOver\s+(\d+(?:\.\d+)?)/i
      );

      if (!lineMatch) return false;

      const category = /Cartellini/i.test(label)
        ? "cards"
        : /Corner/i.test(label)
          ? "corner"
          : null;

      if (!category) return false;

      const side = label.startsWith("🏠")
        ? "-home"
        : label.startsWith("✈️")
          ? "-away"
          : "";

      const stats = getV6CalibrationStats(
        category + side,
        Number(lineMatch[1]),
        prediction.value,
        match.league || ""
      );

      if (!stats.enoughData) return false;

      const calibrationError = Math.abs(
        stats.expectedPercent -
        stats.observedPercent
      );

      return (
        stats.lower95 >= 70 &&
        calibrationError <= 10
      );
    })
    .sort((a, b) => b.score - a.score)
    .filter((item, index, list) =>
      list.findIndex(other =>
        other.match === item.match
      ) === index
    )
    .slice(0, 6);
                    
                                

  
if (picks.length < 5) {
  const storedHistory = loadPredictionHistory();

  const verifiedHistory = storedHistory.filter((item) => {
    const created = Date.parse(item?.createdAt || "");
    const kickoff = Date.parse(item?.date || "");

    return (
      item?.status === "settled" &&
      item?.source !== "historical-backfill" &&
      typeof item?.won === "boolean" &&
      Number.isFinite(created) &&
      Number.isFinite(kickoff) &&
      created < kickoff
    );
  });

  const verifiedMatches = new Set(
    verifiedHistory.map((item) =>
      String(
        item.fixtureId ||
        `${item.date}|${item.home}|${item.away}`
      )
    )
  ).size;

  const pendingMarkets = storedHistory.filter(
    (item) => item?.status === "pending"
  ).length;

  return `
    <article class="match-card">
      <div class="teams">
        🛡️ V6 EXPERT - CONTROLLO AFFIDABILITA'
      </div>

      <div class="market-box">
        <strong>📊 STATO CALIBRAZIONE</strong>

        <p>✅ Mercati pre-match verificati:
          ${verifiedHistory.length}
        </p>

        <p>⚽ Partite distinte verificate:
          ${verifiedMatches}
        </p>

        <p>⏳ Mercati in attesa di risultato:
          ${pendingMarkets}
        </p>
        <div class="market-box">
          <strong>🔎 DIAGNOSI STORICO CORNER</strong>

          <div>Partite analizzate: ${matches.length}</div>

          <div>Partite future valide: ${matches.filter(m => {
            const raw = m.raw || m;
            const kickoff = Date.parse(
              raw?.fixture?.date || raw?.utcDate ||
              m.date || ""
            );
            const status = String(
              raw?.fixture?.status?.short ??
              raw?.status ?? m.status ?? ""
            ).toUpperCase();

            return Number.isFinite(kickoff) &&
              kickoff > Date.now() &&
              ["NS", "SCHEDULED", "TIMED"].includes(status);
          }).length}</div>

          <div>Partite con previsioni: ${matches.filter(
            m => !!m.cornerCardPrediction
          ).length}</div>

          <div>Mercati disponibili: ${matches.reduce((sum, m) => {
            const p = m.cornerCardPrediction;
            const groups = [
              p?.corners?.markets?.markets,
              p?.corners?.homeMarkets?.markets,
              p?.corners?.awayMarkets?.markets,
              p?.yellowCards?.markets?.markets,
              p?.yellowCards?.homeMarkets?.markets,
              p?.yellowCards?.awayMarkets?.markets
            ];

            return sum + groups.reduce(
              (n, a) => n + (Array.isArray(a) ? a.length : 0),
              0
            );
          }, 0)}</div>

          <div>Record nello storico: ${storedHistory.length}</div>
                    <div>Future con previsioni: ${matches.filter(m => {
            const raw = m.raw || m;
            const time = Date.parse(
              raw?.fixture?.date || raw?.utcDate ||
              m.date || ""
            );
            return !!m.cornerCardPrediction &&
              Number.isFinite(time) &&
              time > Date.now();
          }).length}</div>

          <div>Registrabili pre-match: ${matches.filter(m => {
            const raw = m.raw || m;
            const time = Date.parse(
              raw?.fixture?.date || raw?.utcDate ||
              m.date || ""
            );
            const status = String(
              raw?.fixture?.status?.short ??
              raw?.status ?? m.status ?? ""
            ).trim().toUpperCase();

            return !!m.cornerCardPrediction &&
              Number.isFinite(time) &&
              time > Date.now() &&
              ["NS", "SCHEDULED", "TIMED"].includes(status);
          }).length}</div>

          <div>Record storici backfill:
            ${storedHistory.filter(
              x => x.source === "historical-backfill"
            ).length}
          </div>

          <div>Record non backfill:
            ${storedHistory.filter(
              x => x.source !== "historical-backfill"
            ).length}
          </div>
        </div>
<p>🕒 Mercati da controllare (inizio previsto da oltre 3 ore):
  ${storedHistory.filter((item) => {
    const kickoff = Date.parse(item?.date || "");

    return (
      item?.status === "pending" &&
      Number.isFinite(kickoff) &&
      Date.now() >= kickoff + 3 * 60 * 60 * 1000
    );
  }).length}
</p>

        <p>🎯 Selezioni idonee alla schedina:
          ${picks.length}/5
        </p>

        <p>🟡 Schedina Expert non ancora disponibile.</p>

<div class="market-box">
  <button type="button"
    style="padding:10px;background:#2563eb;color:white;border-radius:8px;"
    onclick="(async (btn) => {
      btn.disabled = true;
      const out = btn.nextElementSibling;
      out.textContent = 'Diagnostica aggiornamento...';
      try {
        const d = await updatePredictionHistoryResults();
        const target = document.getElementById('v6HistoryDiagnostic') || out;
        target.textContent =
          'Mercati arretrati: ' + d.due +
          ' | Trovati: ' + d.found +
          ' | FT: ' + d.finished +
          ' | Stats: ' + d.stats +
          ' | Invalidi: ' + d.invalid +
          ' | Errori: ' + d.errors +
          ' | Salvati ora: ' + d.saved +
          ' | Pre-match verificati: ' + d.verified +
          ' | Primo problema: ' + (d.firstIssue || 'nessuno');
                  const history = loadPredictionHistory();
        const verified = history.filter(x =>
          x.status === 'settled' &&
          x.source !== 'historical-backfill' &&
          typeof x.won === 'boolean' &&
          Date.parse(x.createdAt) < Date.parse(x.date)
        );

        const distinct = new Set(verified.map(x =>
          String(x.fixtureId || [x.date,x.home,x.away].join('|'))
        )).size;

        const pending = history.filter(x =>
          x.status === 'pending'
        );

        const due = pending.filter(x =>
          Date.now() >= Date.parse(x.date) + 10800000
        ).length;

        const counts = [
          ['Mercati pre-match verificati:', verified.length],
          ['Partite distinte verificate:', distinct],
          ['Mercati in attesa di risultato:', pending.length],
          ['Mercati da controllare (inizio previsto da oltre 3 ore):', due]
        ];

        const card = btn.closest('.match-card');

        for (const p of card.querySelectorAll('p')) {
          for (const [label, n] of counts) {
            const i = p.textContent.indexOf(label);
            if (i >= 0) {
              p.textContent = p.textContent.slice(0, i) + label + ' ' + n;
            }
          }
        }
      } catch (e) {
        out.textContent = 'Errore: ' + e.message;
      } finally {
        btn.disabled = false;
      }
    })(this)">
    🧪 TEST API RISULTATI
  </button>
  <div id="v6HistoryDiagnostic" style="margin-top:10px;font-size:13px;overflow-wrap:anywhere;">
    Premi il pulsante per verificare lo storico.
  </div>
</div>

        <small>
          Servono almeno 50 esiti per mercato,
          linea e fascia di probabilita'.
          Le linee della stessa partita non
          sono osservazioni indipendenti.
          Lo storico e' salvato su questo browser.
        </small>
      </div>
    </article>
  `;
}
    

  const totalOdds = picks.reduce(
    (total, item) =>
      total * (100 / item.prediction.value),
    1
  );

  return `
    <article class="match-card">

      <div class="teams">
        🔥 SCHEDINA EXPERT CORNER & CARDS 5-6
      </div>

<div class="market-box" style="
  border:2px solid #f59e0b;
  padding:12px;
  margin-bottom:14px;
">
  <strong>
    🟡 SCHEDINA SPERIMENTALE - NON VALIDATA
  </strong>

  <p>
    Le percentuali e le quote visualizzate
    sono stime grezze del modello V6.
  </p>

  <p>
    ⚠️ Non considerarle probabilità reali
    confermate o Value Bet verificate.
  </p>

  <p>
    Il sistema sta raccogliendo risultati
    per calibrare e verificare le previsioni.
  </p>
</div>

      <div class="market-grid">

        ${picks.map(({ match, prediction }) => `
          <div class="market-box">

      <div style="width:100%;">

  <div style="
    display:grid;
    grid-template-columns:minmax(0,1fr) minmax(0,1fr);
    gap:12px;
    align-items:start;
    margin-bottom:12px;
  ">

    <div style="
      min-width:0;
      text-align:left;
      overflow-wrap:anywhere;
    ">
      <small>🏠 CASA</small>
      <div style="font-weight:700;">
        ${escapeHtml(match.home)}
      </div>
    </div>

    <div style="
      min-width:0;
      text-align:right;
      overflow-wrap:anywhere;
    ">
      <small>✈️ OSPITE</small>
      <div style="font-weight:700;">
        ${escapeHtml(match.away)}
      </div>
    </div>

  </div>

  <div style="
    text-align:center;
    font-weight:600;
  ">
    🎯 ${escapeHtml(prediction.label)}
  </div>

</div>

            <div class="market-value">
              ${Math.round(prediction.value)}%
              <br>

              <small>
                🎯 Confidence
                ${Math.round(prediction.confidence)}%
                <br>
                Quota stimata
                ${(100 / prediction.value).toFixed(2)}
              </small>

            </div>
          </div>
        `).join("")}

      </div>

      <div class="market-box"
           style="margin-top:16px;">

        <span>
          💰 Quota totale stimata
        </span>

        <div class="market-value">
          ${totalOdds.toFixed(2)}
        </div>

      </div>

    </article>
  `;
  }
    
function selectHighOddsCornerCardPicks(matches) {
  const candidates = [];

  for (const match of matches) {
    const prediction = match.cornerCardPrediction;

    if (!prediction ||
        !(Number(prediction.sampleSize) >= 6)) continue;

    const source = match.raw || match;
    const kickoff = Date.parse(
      source?.fixture?.date ||
      source?.utcDate ||
      match.date ||
      ""
    );

    if (!Number.isFinite(kickoff) ||
        kickoff <= Date.now()) continue;

    const groups = [
      {
        label: "🚩 Corner totali",
        type: "corner",
        markets: prediction.corners?.markets?.markets,
        minLine: 8.5
      },
      {
        label: "🟨 Cartellini totali",
        type: "cards",
        markets: prediction.yellowCards?.markets?.markets,
        minLine: 3.5
      },
      {
        label: `🏠 ${match.home} Corner`,
        type: "corner-home",
        markets: prediction.corners?.homeMarkets?.markets,
        minLine: 3.5
      },
      {
        label: `✈️ ${match.away} Corner`,
        type: "corner-away",
        markets: prediction.corners?.awayMarkets?.markets,
        minLine: 3.5
      },
      {
        label: `🏠 ${match.home} Cartellini`,
        type: "cards-home",
        markets: prediction.yellowCards?.homeMarkets?.markets,
        minLine: 1.5
      },
      {
        label: `✈️ ${match.away} Cartellini`,
        type: "cards-away",
        markets: prediction.yellowCards?.awayMarkets?.markets,
        minLine: 1.5
      }
    ];

    let best = null;

    for (const group of groups) {
      const confidence =
        calculateCornerCardConfidence(prediction, group.type);

      if (confidence < 65) continue;

      for (const market of group.markets || []) {
        const line = Number(market.line);
        const probability = Number(market.percent);

        if (!Number.isFinite(line) ||
            !Number.isFinite(probability) ||
            line < group.minLine ||
            probability < 50 ||
            probability > 74) continue;

        const score =
          probability * 0.55 +
          confidence * 0.45 +
          Math.min(4, (line - group.minLine) * 2);

        if (!best || score > best.score) {
          best = {
            match,
type: group.type,
            label: `${group.label} Over ${line}`,
            probability,
            confidence,
            score
          };
        }
      }
    }

    if (best) candidates.push(best);
  }

  
const sorted = candidates.sort(
  (a, b) => b.score - a.score
);

const cards = sorted
  .filter(pick => pick.type.startsWith("cards"))
  .slice(0, 2);

const corners = sorted
  .filter(pick => pick.type.startsWith("corner"))
  .slice(0, 2);

const selected = [...cards, ...corners];

for (const pick of sorted) {
  if (selected.length >= 6) break;

  if (!selected.includes(pick)) {
    selected.push(pick);
  }
}

return selected.slice(0, 6);
  
            }

function renderHighOddsCornerCardSlip(matches) {
  const picks = selectHighOddsCornerCardPicks(matches);

  if (picks.length < 5) {
    return `
      <article class="match-card">
        <div class="teams">
          🔥 COMBO ALTA QUOTA CORNER & CARDS
        </div>
        <div class="market-box">
          ⚠️ Solo ${picks.length}/5 partite idonee.
          Nessuna selezione forzata.
        </div>
      </article>
    `;
  }

  const combinedProbability = picks.reduce(
    (total, pick) =>
      total * (pick.probability / 100),
    1
  );

  const fairOdds = combinedProbability > 0
    ? 1 / combinedProbability
    : 0;

  return `
    <article class="match-card">
      <div class="teams">
        🔥 COMBO ALTA QUOTA CORNER & CARDS
      </div>

      <div class="market-box">
        ⚠️ RISCHIO ALTO • Stime statistiche
      </div>

      <div class="market-grid">
        ${picks.map((pick) => `
          <div class="market-box">
            <strong>
              ${escapeHtml(pick.match.home)} -
              ${escapeHtml(pick.match.away)}
            </strong>
            <p>${escapeHtml(pick.label)}</p>
            <div class="market-value">
              ${clampPercent(pick.probability)}%
            </div>
            <small>
              Confidence: ${clampPercent(pick.confidence)}%
              | IA: ${pick.score.toFixed(0)}/100
            </small>
          </div>
        `).join("")}
      </div>

      <div class="market-box">
        Selezioni disponibili: ${picks.length}/6
        <br>
        Probabilità combinata teorica:
        ${(combinedProbability * 100).toFixed(1)}%
        <br>
        Quota equa teorica:
        ${fairOdds.toFixed(2)}
        <br>
        <small>
          Stime del modello, ipotizzando
          eventi indipendenti.
        </small>
      </div>
    </article>
  `;
}

function renderTop80Slip(matches) {
  const picks = matches
    .map((match) => ({
      match,
      prediction: getExpertPrediction(match.probabilities, match)
    }))
    .filter((item) => item.prediction.label.startsWith("🔥 TOP"))
    .sort(
      (a, b) =>
        Number(b.prediction.value) -
        Number(a.prediction.value)
    )
    .slice(0, 3);

  if (picks.length === 0) {
    return `
      <article class="match-card">
        <div class="teams">
          🔥 SCHEDINA TOP 80+
        </div>
        <div class="market-box">
          <span>Nessuna schedina TOP disponibile</span>
        </div>
      </article>
    `;
  }
const combinedTop80Odds = picks.reduce(
  (total, { prediction }) => {
    const probability = Number(prediction.value);

    if (!Number.isFinite(probability) || probability <= 0) {
      return total;
    }

    return total * (100 / probability);
  },
  1
);
  return `
    <article class="match-card">
      <div class="teams">
      ${picks.length === 1 ? "🔥 MIGLIORE TOP TROVATO" : "🔥 SCHEDINA TOP 80+"}
      </div>

      <div class="market-grid">
        ${picks.map(({ match, prediction }) => `
          <div class="market-box">
            <span>
              ${escapeHtml(match.home)} -
              ${escapeHtml(match.away)}
              <br>
              ${escapeHtml(prediction.label)}
            </span>

            <div class="market-value">
  ${clampPercent(prediction.value)}%
  <br>
  <span style="font-size:0.75em">
    Quota stimata ${(100 / Number(prediction.value)).toFixed(2)}
  </span>
</div>
          </div>
        `).join("")}
      </div>
      <div class="market-box" style="margin-top:16px;">
  <span>💰 Quota totale stimata</span>
  <div class="market-value">
    ${combinedTop80Odds.toFixed(2)}
  </div>
</div>
<div class="market-box" style="margin-top:12px;">
  <span>💶 Puntata</span>

  <input
    type="number"
    min="1"
    step="1"
    value="10"
    style="width:100%;margin:10px 0;padding:10px;border-radius:8px;"
    oninput="this.nextElementSibling.textContent='Vincita potenziale €' + ((Number(this.value) || 0) * ${Number(combinedTop80Odds.toFixed(2))}).toFixed(2)"
  >

  <div class="market-value">
    Vincita potenziale €${(10 * Number(combinedTop80Odds.toFixed(2))).toFixed(2)}
  </div>
</div>
    </article>
  `;
}
function renderRiskyExpertSlip(matches) {
let picks = matches
    .map((match) => {
      const p = match.probabilities || {};

      const options = [
  { label: "🏠 1 Casa", value: p.homeWin },
  { label: "✈️ 2 Ospite", value: p.awayWin },
  { label: "⚽ GG / BTTS", value: p.btts },
  { label: "🔥 Over 2.5", value: p.over25 },
  { label: "🛡️ Under 2.5", value: 100 - Number(p.over25)}
]
        .filter(
          (option) =>
            Number(option.value) >= 65 &&
            Number(option.value) < 80
        )
        .sort(
          (a, b) =>
            Number(b.value) - Number(a.value)
        );

      if (!options.length) return null;

      return {
        match,
        prediction: options[0]
      };
    })
    .filter(Boolean)
    .sort(
      (a, b) =>
        Number(a.prediction.value) -
Number(b.prediction.value)
    )
    .slice(0, 4);
  if (picks.length < 4) {
  const missing = 4 - picks.length;

  const fallbackPicks = matches
    .filter((match) => !picks.some((pick) => pick.match === match))
    .map((match) => {
      const p = match.probabilities || {};

      const options = [
        { label: "🏠 1 Casa", value: p.homeWin },
        { label: "✈️ 2 Ospite", value: p.awayWin },
        { label: "⚽ GG / BTTS", value: p.btts },
        { label: "🔥 Over 2.5", value: p.over25 },
     { label: "🛡️ Under 2.5", value: 100 - Number(p.over25) }
      ]
        .filter(
          (option) =>
          Number(option.value) >= 55 &&
            Number(option.value) < 65
        )
        .sort(
          (a, b) =>
            Number(b.value) - Number(a.value)
        );

      if (!options.length) return null;

      return {
        match,
        prediction: options[0]
      };
    })
    .filter(Boolean)
    .sort(
      (a, b) =>
        Number(a.prediction.value) -
        Number(b.prediction.value)
    )
    .slice(0, missing);

  picks = [...picks, ...fallbackPicks];
  }
const combinedEstimatedOdds = picks.reduce(
  (total, { prediction }) => {
    const probability = Number(prediction.value);

    if (!Number.isFinite(probability) || probability <= 0) {
      return total;
    }

    return total * (100 / probability);
  },
  1
);
  if (picks.length === 0) {
    return `
      <article class="match-card">
        <div class="teams">
          🎯 SCHEDINA EXPERT RISCHIOSA
        </div>

        <div class="market-box">
          <span>
            Nessuna schedina rischiosa disponibile
          </span>
        </div>
      </article>
    `;
  }

  return `
    <article class="match-card">
      <div class="teams">
        🎯 SCHEDINA EXPERT RISCHIOSA
      </div>

      <div class="market-grid">
        ${picks.map(({ match, prediction }) => `
          <div class="market-box">
            <span>
              ${escapeHtml(match.home)} -
              ${escapeHtml(match.away)}
              <br>
              ${Number(prediction.value) < 65 ? "⚠️ EXTRA • " : ""}${escapeHtml(prediction.label)}
            </span>

            <div class="market-value">
  ${clampPercent(prediction.value)}%
  <br>
  <span style="font-size:0.75em">
    Quota stimata ${(100 / Number(prediction.value)).toFixed(2)}
  </span>
</div>
          </div>
        `).join("")}
      </div>
      <div class="market-box" style="margin-top:16px;">
  <span>💰 Quota totale stimata</span>
  <div class="market-value">
    ${combinedEstimatedOdds.toFixed(2)}
  </div>
</div>
<div class="market-box" style="margin-top:12px;">
  <span>💶 Puntata</span>

  <input
    type="number"
    min="1"
    step="1"
    value="10"
    style="width:100%;margin:10px 0;padding:10px;border-radius:8px;"
    oninput="this.nextElementSibling.textContent='Vincita potenziale €' + ((Number(this.value) || 0) * ${Number(combinedEstimatedOdds.toFixed(2))}).toFixed(2)"
  >

  <div class="market-value">
    Vincita potenziale €${(10 * Number(combinedEstimatedOdds.toFixed(2))).toFixed(2)}
  </div>
</div>
    </article>
  `;
}
// ==========================================
// BLOCCO 4A - Backend V4 e gestione date
// ==========================================

const BACKEND =
  "https://football-stats-v3.onrender.com";

const LEAGUE_NAMES = {
  SA: "Serie A",
  PL: "Premier League",
  PD: "La Liga",
  BL1: "Bundesliga",
  FL1: "Ligue 1",
  FL2: "Ligue 2",
  NL2: "Eerste Divisie",
  PD2: "Segunda División",
  TR1: "Süper Lig",
  PT1: "Primeira Liga",
SC1: "Premiership",
SERIE_B: "Serie B",
  CL: "UEFA Champions League",
  EL: "UEFA Europa League",
  CH: "Championship",
  BR1: "Serie A",
  
  BR2: "Serie B",
  NO1: "Eliteserien",
  SE1: "Allsvenskan",
  CZ1: "Czech Liga",
  DK1: "Superliga",
  BE1: "Jupiler Pro League"
  

};

// Data YYYY-MM-DD senza problemi di fuso orario
function formatApiDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

// Crea le date da oggi fino al numero di giorni scelto
function getSearchDates() {
  const dates = [];
  const today = new Date();

  for (let i = 0; i < selectedDays; i++) {
    const date = new Date(today);
    date.setDate(today.getDate() + i);

    dates.push(formatApiDate(date));
  }

  return dates;
}

// Nomi dei campionati selezionato 
function getSelectedLeagueNames() {
  return getSelectedLeagues()
    .map((code) => LEAGUE_NAMES[code])
    .filter(Boolean);
}

// Scarica le partite di una singola data
async function fetchFixturesByDate(date) {
  const url =
`${BACKEND}/api/football?path=/fixtures&date=${date}`;

  const response = await fetch(url, {
    cache: "no-store"
  });

  if (!response.ok) {
    throw new Error(
      `Errore API ${response.status} per ${date}`
    );
  }

  const data = await response.json();

  return Array.isArray(data.response)
  ? data.response
  : [];
}
// Cache statistiche partita: evita richieste duplicate
const fixtureStatsCache = new Map();

// Recupera statistiche reali di una partita:
// corner, cartellini gialli, rossi, tiri, ecc.
// V76.1 - MIGRAZIONE SICURA CACHE

const v76Migrations = new Map();

function v76MigrateCache(storageKey) {
  if (v76Migrations.has(storageKey)) {
    return v76Migrations.get(storageKey);
  }

  const task = (async () => {
    const raw = localStorage.getItem(storageKey);

    if (!raw) return;

    const oldCache = JSON.parse(raw);
    const db = await openV76Database();

    await new Promise((resolve, reject) => {
      const tx = db.transaction("cache", "readwrite");
      const store = tx.objectStore("cache");

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);

      for (const [id, value] of Object.entries(oldCache)) {
        const key = storageKey + ":" + id;
        const request = store.get(key);

        request.onsuccess = () => {
          if (
            !request.result ||
            request.result.savedAt < value.savedAt
          ) {
            store.put(value, key);
          }
        };
      }
    });

    if (localStorage.getItem(storageKey) === raw) {
      localStorage.removeItem(storageKey);
    }

  })().catch(error => {
    v76Migrations.delete(storageKey);
    throw error;
  });

  v76Migrations.set(storageKey, task);
  return task;
}

// V76.1 - FIXTURE STATISTICS DATABASE

async function fetchFixtureStatistics(
  fixtureId, redBudget = null
) {
  const id = Number(fixtureId);

  if (!Number.isSafeInteger(id) || id <= 0) {
    return [];
  }

  if (fixtureStatsCache.has(id)) {
    return fixtureStatsCache.get(id);
  }

  const storageKey = "V76_FIXTURE_STATS";
  const key = storageKey + ":" + id;
  const maxAge = 30 * 24 * 60 * 60 * 1000;

  const request = (async () => {

    let saved = null;

    try {
      await v76MigrateCache(storageKey);
      saved = await v76ReadStorage(key);
    } catch (error) {
      console.warn("Migrazione statistiche:", error);

      try {
        saved = JSON.parse(
          localStorage.getItem(storageKey) || "{}"
        )[id];
      } catch (error) {
        saved = null;
      }
    }

    if (
      saved &&
      Date.now() - saved.savedAt < maxAge &&
      Array.isArray(saved.rows) &&
      saved.rows.length >= 2
    ) {
      return saved.rows;
    }
    
// V84 - ANTI WASTE CACHE
try {

  const unavailable =
    await v76ReadStorage(key + ":EMPTY");

  const age =
    Date.now() - unavailable?.savedAt;

  if (
    Number.isFinite(age) &&
    age >= 0 &&
    age < 24 * 60 * 60 * 1000
  ) {
    return [];
  }

} catch (error) {
  console.warn("Lettura cache dati assenti:", error);
}

    
// V81 - RED CARD EXTRA REQUEST BUDGET

if (redBudget) {

  const usage = readV79Usage();

  if (
    
redBudget.used >= redBudget.max ||
(
  redBudget.shared &&
  redBudget.shared.used >= redBudget.shared.max
) ||
    
    v6SearchMetrics?.guardianStop ||
    (v6SearchMetrics?.requests || 0) >=
      V79_SCAN_LIMIT - 40 ||
    usage.calls >= V76_API_DAILY_LIMIT - 40 ||
    Number(usage.blockedUntil || 0) > Date.now()
  ) {

    return [];
  }

  
redBudget.used++;

if (redBudget.shared) {
  redBudget.shared.used++;
}
  
}
    const url = BACKEND +
      "/api/football?fixture=" + id +
      "&path=%2Ffixtures%2Fstatistics&half=true";

    const response = await fetch(url, {
      cache: "no-store"
    });

    if (!response.ok) {
      throw new Error(
        "Statistiche HTTP " + response.status
      );
    }

    const data = await response.json();

    if (Object.keys(data.errors || {}).length) {
      throw new Error("Errore API statistiche");
    }

    const rows = Array.isArray(data.response)
      ? data.response : [];

    if (
      rows.length >= 2 &&
      rows.slice(0, 2).every(row =>
        Array.isArray(row.statistics) &&
        row.statistics.length > 0
      )
    ) {
      try {
        await v76WriteStorage(key, {
          savedAt: Date.now(),
          rows
        });
      } catch (error) {
        console.warn("IndexedDB statistiche:", error);
      }
    }

// V84 - CACHE STATISTICHE NON DISPONIBILI
if (
  Array.isArray(data.response) &&
  data.response.length === 0
) {
  try {
    await v76WriteStorage(key + ":EMPTY", {
      savedAt: Date.now()
    });
  } catch (error) {
    console.warn("Cache dati assenti:", error);
  }
}

    
    return rows;
  })();

  fixtureStatsCache.set(id, request);

  try {
    const rows = await request;

    if (rows.length < 2) {
      fixtureStatsCache.delete(id);
    }

    return rows;

  } catch (error) {
    fixtureStatsCache.delete(id);
    throw error;
  }
  }
const fixtureEventsCache = new Map();

// PENALTY & VAR DETECTOR V1
// V80 - EVENT RECOVERY DIAGNOSTIC

const v80EventDiag = new Map();

async function fetchFixtureEvents(
  fixtureId, profileBudget = null
) {

  const id = Number(fixtureId);

  if (!Number.isSafeInteger(id) || id <= 0) {
    return null;
  }

  const mark = reason =>
    v80EventDiag.set(id, reason);

  if (fixtureEventsCache.has(id)) {

    const events =
      await fixtureEventsCache.get(id);

    if (
      Array.isArray(events) &&
      events.length &&
      !v80EventDiag.has(id)
    ) {
      mark("cache");
    }

    return events;
  }

  const request = (async () => {

    const key = "V78_FIXTURE_EVENTS:" + id;

    try {

      const saved = await v76ReadStorage(key);
      const age = Date.now() - saved?.savedAt;

      if (
        Number.isFinite(age) &&
        age >= 0 &&
        age < 30 * 86400000 &&
        Array.isArray(saved.events) &&
        saved.events.length
      ) {

        mark("cache");

        return saved.events;
      }

    } catch (error) {

      console.warn("Lettura archivio eventi:", error);
    }

    if (v6SearchMetrics?.guardianStop) {

      mark("guardian");

      return null;
    }

    if (
      penaltyVarRequests >=
      PENALTY_VAR_MAX_REQUESTS
    ) {

      mark("budget");

      return null;
    }
// V81 - PROFILE EVENT BUDGET

if (
  profileBudget &&
  profileBudget.used >= profileBudget.max
) {

  if (!v80EventDiag.has(id)) {
    mark("budget profilo");
  }

  return null;
}

if (profileBudget) {
  profileBudget.used++;
}
    penaltyVarRequests++;

    const url = BACKEND +
      "/api/football?fixture=" + id +
      "&path=%2Ffixtures%2Fevents";

    const response = await fetch(url, {
      cache: "no-store"
    });

    if (!response.ok) {

      mark("HTTP " + response.status);

      return null;
    }

    const data = await response.json();

  // V80.2 - EVENT RESPONSE ADAPTER

const eventArray = list =>
  Array.isArray(list) && list.every(e =>
    e &&
    typeof e.type === "string" &&
    typeof e.detail === "string" &&
    e.time &&
    typeof e.time === "object"
  );

const keys = value =>
  value && typeof value === "object"
    ? Object.keys(value).slice(0, 10).join(",")
    : typeof value;

let events = null;

for (const body of [data, data?.data]) {

  if (!body) continue;

  if (Object.keys(body.errors || {}).length) {
    mark("errore API");
    return null;
  }

  for (const list of [
    body.response,
    body.events,
    body
  ]) {

    if (eventArray(list)) {
      events = list;
      break;
    }

    if (Array.isArray(list)) {

      const exact = list.find(g =>
        Number(g?.fixture?.id) === id
      );

      if (eventArray(exact?.events)) {
        events = exact.events;
        break;
      }
    }
  }

  if (events !== null) break;
}

if (events === null) {

  mark(
    "formato: " + keys(data) +
    " / response: " + keys(data?.response)
  );

  return null;
}

if (!events.length) {
  mark("vuoto");
  return null;
}

mark("ricevuti");

try {

  await v76WriteStorage(key, {
    savedAt: Date.now(),
    events
  });

} catch (error) {

  console.warn("Salvataggio eventi:", error);
}

return events;

  })();

  fixtureEventsCache.set(id, request);

  try {

    const events = await request;

    if (!Array.isArray(events) || !events.length) {

      fixtureEventsCache.delete(id);

      return null;
    }

    return events;

  } catch (error) {

    fixtureEventsCache.delete(id);

    mark(
      v6SearchMetrics?.guardianStop
        ? "guardian"
        : "errore rete/JSON"
    );

    return null;
  }
}

function v80EventDiagnosticText() {

  const totals = {};

  for (const reason of v80EventDiag.values()) {

    totals[reason] =
      (totals[reason] || 0) + 1;
  }

  return "Partite distinte: " +
    v80EventDiag.size +

    " | Tentativi nuovi: " +
    penaltyVarRequests + "/" +
    PENALTY_VAR_MAX_REQUESTS +

    " | " +

    (Object.entries(totals)
      .map(([k,v]) => k + ": " + v)
      .join(" | ") ||
      "Nessun evento richiesto");
  }
// V78 - PENALTY & VAR TEAM EVENT PARSER

function parsePenaltyVarEvents(
  events, teamId = null
) {

  if (!Array.isArray(events) || !events.length) {
    return null;
  }

  const normalize = value =>
    String(value || "").trim().toLowerCase();

  const result = {
    penaltyScored: 0,
    penaltyMissed: 0,
    varPenaltyConfirmed: 0,
    varPenaltyCancelled: 0,
    varEvents: 0,
    penaltyFor: 0,
    penaltyAgainst: 0,
    teamCoverage: teamId != null
  };

  const seen = new Set();

  for (const event of events) {

    if (!event || typeof event !== "object") {
      continue;
    }

    const type = normalize(event.type);
    const detail = normalize(event.detail);

    const key = JSON.stringify([
      event.time,
      event.team?.id,
      event.player?.id,
      type,
      detail
    ]);

    if (seen.has(key)) continue;

    seen.add(key);

    if (
      type === "goal" &&
      ["penalty", "missed penalty"].includes(detail)
    ) {

      if (detail === "penalty") {
        result.penaltyScored++;
      } else {
        result.penaltyMissed++;
      }

      if (teamId != null) {

        const id = Number(event.team?.id);

        if (!Number.isSafeInteger(id) || id <= 0) {

          result.teamCoverage = false;

        } else if (id === Number(teamId)) {

          result.penaltyFor++;

        } else {

          result.penaltyAgainst++;
        }
      }
    }

    if (type === "var") {

      result.varEvents++;

      if (detail === "penalty confirmed") {
        result.varPenaltyConfirmed++;
      }

      if (detail === "penalty cancelled") {
        result.varPenaltyCancelled++;
      }
    }
  }

  return result;
    }
// V78 - PENALTY & VAR HISTORICAL PROFILE

function buildPenaltyVarProfile(samples) {

  const valid = (samples || []).filter(
    s => s && Number.isInteger(s.penaltyScored)
  );

  const teamValid = valid.filter(
    s => s.teamCoverage === true
  );

  const rate = (list, condition) =>
    list.length
      ? Math.round(
          list.filter(condition).length /
          list.length * 1000
        ) / 10
      : null;

  return {

    sampleSize: valid.length,
    teamSampleSize: teamValid.length,

    penaltyRate: rate(valid, s =>
      s.penaltyScored + s.penaltyMissed > 0
    ),

    penaltyScoredRate: rate(valid, s =>
      s.penaltyScored > 0
    ),

    penaltyMissedRate: rate(valid, s =>
      s.penaltyMissed > 0
    ),

    varRate: rate(valid, s =>
      s.varEvents > 0
    ),

    varPenaltyRate: rate(valid, s =>
      s.varPenaltyConfirmed > 0
    ),

    varCancelledRate: rate(valid, s =>
      s.varPenaltyCancelled > 0
    ),

    penaltyForRate: rate(teamValid, s =>
      s.penaltyFor > 0
    ),

    penaltyAgainstRate: rate(teamValid, s =>
      s.penaltyAgainst > 0
    ),

    sufficientData: valid.length >= 8,

    sufficientTeamData: teamValid.length >= 8
  };
}

let penaltyVarRequests = 0;

const PENALTY_VAR_MAX_REQUESTS = 60;

async function buildHistoricalPenaltyVar(
  fixtures, teamId = null, maxFixtures = 12
) {

// V83 SMART API - PAUSA RIGORI E VAR
const pausePenaltyVar = true;

if (pausePenaltyVar) {
  return {
    ...buildPenaltyVarProfile([]),
    requestedSample: 0,
    paused: true
  };
}
  
  const samples = [];
  const seen = new Set();
// V81 - SMART PROFILE BUDGET

const profileBudget = {
  used: 0,
  max: teamId != null
    ? 8
    : maxFixtures >= 40
      ? 10
      : 4
};
  const finished = (fixtures || [])
    .filter(g =>

      g?.fixture?.status?.short === "FT" &&

      Date.parse(g?.fixture?.date) < Date.now() &&

      (teamId == null ||
        [g.teams?.home?.id, g.teams?.away?.id]
          .some(id =>
            id != null &&
            String(id) === String(teamId)
          )
      )
    )
    .sort((a, b) =>
      Date.parse(b.fixture.date) -
      Date.parse(a.fixture.date)
    )
    .slice(0, maxFixtures);

  for (const game of finished) {

    const id = Number(game.fixture.id);

    if (
      !Number.isSafeInteger(id) ||
      id <= 0 ||
      seen.has(id)
    ) continue;

    seen.add(id);

    try {

      const events =
        await fetchFixtureEvents(id, profileBudget);

      const parsed =
        parsePenaltyVarEvents(events, teamId);

      if (parsed) {

        if (teamId != null) {

          const ids = [
            game.teams?.home?.id,
            game.teams?.away?.id
          ].map(Number);

          if (
            ids.some(n =>
              !Number.isSafeInteger(n) || n <= 0
            ) ||

            ids[0] === ids[1] ||

            events.some(e =>
              String(e?.type || "")
                .trim().toLowerCase() === "goal" &&

              ["penalty", "missed penalty"].includes(
                String(e?.detail || "")
                  .trim().toLowerCase()
              ) &&

              !ids.includes(Number(e?.team?.id))
            )
          ) {
            parsed.teamCoverage = false;
          }
        }

        samples.push(parsed);
      }

    } catch (error) {

      console.warn("Storico eventi:", id);
    }
  }

  return {
    ...buildPenaltyVarProfile(samples),
    requestedSample: seen.size
  };
                      }
// ==========================================
// V6 CORNER & CARDS - DATI GIOCATORI
// ==========================================

const fixturePlayersCache = new Map();


async function fetchFixturePlayers(fixtureId) {
  const id = Number(fixtureId);

  if (!Number.isSafeInteger(id) || id <= 0) {
    return [];
  }

  if (fixturePlayersCache.has(id)) {
    return fixturePlayersCache.get(id);
  }

  // V83 SMART API - CACHE GIOCATORI
  const key = "V83_FIXTURE_PLAYERS:" + id;
  const maxAge = 30 * 24 * 60 * 60 * 1000;

  const request = (async () => {
    try {
      const saved = await v76ReadStorage(key);

      if (
        saved &&
        Array.isArray(saved.players) &&
        saved.players.length >= 2 &&
        Date.now() - saved.savedAt < maxAge
      ) {
        return saved.players;
      }
    } catch (error) {
      console.warn("Cache giocatori:", error);
    }

    try {
      const url =
        BACKEND +
        "/api/football?path=/fixtures/players&fixture=" +
        id;

      const response = await fetch(url, {
        cache: "no-store"
      });

      if (!response.ok) {
        throw new Error(
          "Giocatori HTTP " + response.status
        );
      }

      const data = await response.json();

      if (Object.keys(data.errors || {}).length) {
        throw new Error("Errore API giocatori");
      }

      const players = Array.isArray(data.response)
        ? data.response : [];

      if (
        players.length >= 2 &&
        players.every(team =>
          Array.isArray(team.players) &&
          team.players.length > 0
        )
      ) {
        try {
          await v76WriteStorage(key, {
            savedAt: Date.now(),
            players
          });
        } catch (error) {
          console.warn("Salvataggio giocatori:", error);
        }
      }

      return players;

    } catch (error) {
      console.warn("Dati giocatori:", id, error);
      return [];
    }
  })();

  fixturePlayersCache.set(id, request);

  const players = await request;

  if (players.length < 2) {
    fixturePlayersCache.delete(id);
  }

  return players;
}

// ==========================================
// PROFILO GIOCATORE - FALLI E CARTELLINI
// ==========================================

function extractPlayerCardStats(playerData, teamId) {
  const teams = Array.isArray(playerData)
    ? playerData
    : [];

  const teamBlock = teams.find(
    (item) =>
      Number(item?.team?.id) === Number(teamId)
  );

  const players = Array.isArray(teamBlock?.players)
    ? teamBlock.players
    : [];

  return players
    .map((entry) => {
      const stats =
        Array.isArray(entry?.statistics)
          ? entry.statistics[0] || {}
          : {};

      const playerId = Number(entry?.player?.id);

      if (!Number.isFinite(playerId)) {
        return null;
      }

      return {
        id: playerId,

        name:
          entry?.player?.name ||
          "Giocatore",

        position:
          stats?.games?.position ||
          "",
appearances:
  safeNumber(
    stats?.games?.appearences ??
    stats?.games?.appearances
  ),
        minutes:
          safeNumber(
            stats?.games?.minutes
          ),

// V83 - PLAYER STATISTICS EXPERT
advancedStats: Object.fromEntries(
  Object.entries({
    shots: stats?.shots?.total,
    shotsOnTarget: stats?.shots?.on,
    goals: stats?.goals?.total,
    assists: stats?.goals?.assists,
    foulsDrawn: stats?.fouls?.drawn,
    tackles: stats?.tackles?.total,
    offsides: stats?.offsides,
    saves: stats?.goals?.saves
  }).map(([key, value]) => [
    key,
    value !== null &&
    value !== undefined &&
    value !== "" &&
    Number.isInteger(Number(value)) &&
    Number(value) >= 0
      ? Number(value)
      : null
  ])
),

        
        fouls:
          safeNumber(
            stats?.fouls?.committed
          ),

        yellow:
          safeNumber(
            stats?.cards?.yellow
          ),

        red:
          safeNumber(
            stats?.cards?.red
          )
      };
    })
    .filter(Boolean);
}
// ==========================================
// YELLOW CARD SCORE 0-100
// ==========================================

function calculateYellowCardScore(player) {
  const appearances = Math.max(
    1,
    safeNumber(player?.appearances)
  );

  const minutes = safeNumber(player?.minutes);
  const fouls = safeNumber(player?.fouls);
  const yellow = safeNumber(player?.yellow);

  const yellowRate = Math.min(
    1,
    yellow / appearances
  );

  const foulsPer90 =
    minutes > 0
      ? (fouls / minutes) * 90
      : 0;

  const yellowScore =
    yellowRate * 45;

  const foulScore =
    Math.min(
      1,
      foulsPer90 / 3
    ) * 35;

  const sampleScore =
  Math.min(
    1,
    appearances / 8
  ) * 10;

  const position =
    String(player?.position || "")
      .toUpperCase();

  let positionScore = 0;

  if (
    position.includes("DEF") ||
    position.includes("MID")
  ) {
    positionScore = 10;
  } else if (
    position.includes("ATT") ||
    position.includes("FWD")
  ) {
    positionScore = 4;
  }

  const score =
    yellowScore +
    foulScore +
    sampleScore +
    positionScore;

  return Math.max(
    0,
    Math.min(
      100,
      Math.round(score)
    )
  );
}


//
// TOP 1-2 CANDIDATI AMMONIZIONE
//

async function buildYellowCardCandidates(
  teamId,
  fixtures
) {
  
const recentFixtures = Array.isArray(fixtures)
  ? [...fixtures]
      .filter((game) =>
        Number.isFinite(
          Date.parse(game?.fixture?.date || "")
        )
      )
      .sort((a, b) =>
        Date.parse(b.fixture.date) -
        Date.parse(a.fixture.date)
      )
      .slice(0, 8)
  : [];
  

  if (!recentFixtures.length) {
    return [];
  }

  const candidateCacheKey =
    "yellow_candidates_v83_2_" +
    teamId + "_" +
    recentFixtures
      .map(game => game.fixture.id)
      .join("_");

  let savedCandidates = null;

  try {
    savedCandidates = JSON.parse(
      localStorage.getItem(candidateCacheKey)
    );
  } catch (error) {
    savedCandidates = null;
  }

  if (
    savedCandidates &&
    Array.isArray(savedCandidates.players) &&
    Date.now() - savedCandidates.savedAt <
      6 * 60 * 60 * 1000
  ) {
    return savedCandidates.players;
  }
  
  const playerMap = new Map();

  const fixtureResults = await Promise.all(
    recentFixtures.map(async (fixture) => {
      const fixtureId = Number(
        fixture?.fixture?.id ??
        fixture?.id ??
        fixture?.raw?.fixture?.id
      );

      if (!Number.isFinite(fixtureId)) {
        return [];
      }

      const playerData =
        await fetchFixturePlayers(fixtureId);

      return extractPlayerCardStats(
        playerData,
        teamId
      );
    })
  );
if (
  v6SearchMetrics?.guardianStop ||
  recentFixtures.length < 6 ||
  fixtureResults.some(
    result => !Array.isArray(result) ||
      result.length === 0
  )
) {
  return [];
}
  fixtureResults
    .flat()
    .forEach((player) => {
      if (!player?.id) {
        return;
      }

      if (!playerMap.has(player.id)) {
        playerMap.set(player.id, {
          id: player.id,
          name: player.name,
          position: player.position,
          appearances: 0,
          minutes: 0,
          fouls: 0,
          yellow: 0,
          red: 0
        });
      }

      const current =
        playerMap.get(player.id);

      const minutes =
        safeNumber(player.minutes);

    
// V83 - PLAYER HISTORY EXPERT
if (minutes > 0) {

  current.appearances += 1;

  current.advancedSamples ||= {};

  for (const [market, value] of Object.entries(
    player.advancedStats || {}
  )) {

    if (
      !Number.isInteger(value) ||
      value < 0
    ) continue;

    current.advancedSamples[market] ||= [];

    current.advancedSamples[market].push({
      value,
      minutes
    });
  }
}
      

      current.minutes += minutes;
      current.fouls += safeNumber(player.fouls);
      current.yellow += safeNumber(player.yellow);
      current.red += safeNumber(player.red);

      if (!current.position && player.position) {
        current.position = player.position;
      }
    });

  
// V83 - PLAYER ANOMALIES ENGINE
const playerMarkets = {
  shots: ["Tiri totali", [0.5, 1.5, 2.5, 3.5]],
  shotsOnTarget: ["Tiri in porta", [0.5, 1.5, 2.5]],
  goals: ["Gol", [0.5, 1.5]],
  assists: ["Assist", [0.5]],
  foulsDrawn: ["Falli subiti", [0.5, 1.5, 2.5]],
  tackles: ["Contrasti", [0.5, 1.5, 2.5]],
  offsides: ["Fuorigioco", [0.5, 1.5]],
  saves: ["Parate", [1.5, 2.5, 3.5, 4.5]]
};

const candidates = Array.from(playerMap.values())
.map(player => {

  const advancedSignals = [];

  for (const [key, config] of Object.entries(
    playerMarkets
  )) {

    const samples = (
      player.advancedSamples?.[key] || []
    ).filter(s =>
      s.minutes >= 60 &&
      Number.isInteger(s.value) &&
      s.value >= 0
    );

    if (samples.length < 6) continue;

    const [label, lines] = config;

    for (const line of [...lines].reverse()) {

      const hits = samples.filter(
        s => s.value > line
      ).length;

      const frequency = Math.floor(
        hits / samples.length * 100
      );

      if (frequency < 75) continue;

      advancedSignals.push({
        market: label + " Over " + line,
        hits,
        samples: samples.length,
        frequency
      });

      break;
    }
  }

  return {
    ...player,
    advancedSignals,
    yellowCardScore:
      calculateYellowCardScore(player)
  };

}).filter(player =>
  (
    player.appearances >= 2 &&
    player.minutes >= 90 &&
    player.yellowCardScore >= 45
  ) ||
  player.advancedSignals.length > 0
);
  
  
  try {
    if (candidates.length > 0) {
      localStorage.setItem(
        candidateCacheKey,
        JSON.stringify({
          players: candidates,
          savedAt: Date.now()
        })
      );
    }
  } catch (error) {
    console.warn("Cache ammoniti:", error);
  }

  return candidates;
  
}

// Legge un singolo valore dalle statistiche
function getFixtureStat(teamStats, type) {
  const stats = Array.isArray(teamStats?.statistics)
    ? teamStats.statistics
    : [];

  const item = stats.find(
    (stat) =>
      String(stat?.type || "").toLowerCase() ===
      String(type).toLowerCase()
  );

  return safeNumber(item?.value);
}

// Estrae corner, gialli e rossi per casa e trasferta
function parseCornerCardStatistics(
  statistics,
  homeTeamId,
  awayTeamId
) {
  const rows = Array.isArray(statistics)
    ? statistics
    : [];

  const home =
    rows.find(
      (row) =>
        Number(row?.team?.id) === Number(homeTeamId)
    ) || rows[0];

  const away =
    rows.find(
      (row) =>
        Number(row?.team?.id) === Number(awayTeamId)
    ) || rows[1];

  const homeCorners = getFixtureStat(
    home,
    "Corner Kicks"
  );

  const awayCorners = getFixtureStat(
    away,
    "Corner Kicks"
  );

  const homeYellow = getFixtureStat(
    home,
    "Yellow Cards"
  );

  const awayYellow = getFixtureStat(
    away,
    "Yellow Cards"
  );

  const homeRed = getFixtureStat(
    home,
    "Red Cards"
  );

  const awayRed = getFixtureStat(
    away,
    "Red Cards"
  );

    function readRealStat(row, field, type) {
    const list = row?.[field];

    if (!Array.isArray(list)) return null;

    const item = list.find(s => s.type === type);

    if (item?.value == null || item.value === "") {
      return null;
    }

    const value = Number(item.value);

    return Number.isInteger(value) && value >= 0
      ? value
      : null;
  }

  function readHalfPair(row, type) {
    const first = readRealStat(row, "statistics_1h", type);
    const second = readRealStat(row, "statistics_2h", type);
    const full = readRealStat(row, "statistics", type);

    if (first === null || second === null || full === null) {
      return null;
    }

    if (first + second !== full) return null;

    return [first, second];
  }

  
// V83 - MERCATI STATISTICI AVANZATI
const extraTypes = {
  shots: "Total Shots",
  shotsOnTarget: "Shots on Goal",
  fouls: "Fouls",
  offsides: "Offsides"
};

function readExtra(row, teamId, halves = false) {
  return Object.fromEntries(
    Object.entries(extraTypes).map(([key, type]) => [
      key,
      Number(row?.team?.id) === Number(teamId)
        ? (
            halves
              ? readHalfPair(row, type)
              : readRealStat(row, "statistics", type)
          )
        : null
    ])
  );
}

return {
  extra: {
    home: readExtra(home, homeTeamId),
    away: readExtra(away, awayTeamId)
  },

  halves: {
    home: {
      corners: readHalfPair(home, "Corner Kicks"),
      yellowCards: readHalfPair(home, "Yellow Cards"),
      redCards: readHalfPair(home, "Red Cards"),
      ...readExtra(home, homeTeamId, true)
    },
    away: {
      corners: readHalfPair(away, "Corner Kicks"),
      yellowCards: readHalfPair(away, "Yellow Cards"),
      redCards: readHalfPair(away, "Red Cards"),
      ...readExtra(away, awayTeamId, true)
    }
  },
  
    home: {
      corners: homeCorners,
      yellowCards: homeYellow,
      redCards: homeRed
    },

    away: {
      corners: awayCorners,
      yellowCards: awayYellow,
      redCards: awayRed
    },

    total: {
      corners: homeCorners + awayCorners,
      yellowCards: homeYellow + awayYellow,
      redCards: homeRed + awayRed
    }
  };
}
const recentFixturesCache = new Map();


const leagueAnomalyCache = new Map();

// V79 - PERMANENT LEAGUE HISTORY CACHE

async function fetchLeagueAnomalyFixtures(
  leagueId, season
) {

  const id = Number(leagueId);
  const year = Number(season);

  if (
    !Number.isInteger(id) || id <= 0 ||
    !Number.isInteger(year) || year < 2000
  ) {
    return [];
  }

  const key = id + "-" + year;

  const storageKey =
    "V79_LEAGUE_HISTORY:" + key;

  const maxAge = 24 * 60 * 60 * 1000;

  if (leagueAnomalyCache.has(key)) {
    return leagueAnomalyCache.get(key);
  }

  const clean = fixtures => {

    const seen = new Set();

    return fixtures.filter(g => {

      const fid = Number(g?.fixture?.id);
      const time = Number(g?.fixture?.timestamp);

      if (
        !Number.isSafeInteger(fid) ||
        fid <= 0 ||
        seen.has(fid) ||
        g?.fixture?.status?.short !== "FT" ||
        !Number.isFinite(time) ||
        time <= 0 ||
        time * 1000 >= Date.now()
      ) return false;

      seen.add(fid);

      return true;

    }).sort((a, b) =>
      b.fixture.timestamp -
      a.fixture.timestamp
    );
  };

  const request = (async () => {

    try {

      const saved =
        await v76ReadStorage(storageKey);

      const age = Date.now() - saved?.savedAt;

      if (
        Number.isFinite(age) &&
        age >= 0 &&
        age < maxAge &&
        Array.isArray(saved.fixtures)
      ) {

        const fixtures = clean(saved.fixtures);

        if (fixtures.length) return fixtures;
      }

    } catch (error) {

      console.warn("Cache campionato:", error);
    }

    const url = BACKEND +
      "/api/football?path=%2Ffixtures&league=" +
      id + "&season=" + year;

    const response = await fetch(url, {
      cache: "no-store"
    });

    if (!response.ok) {

      throw new Error(
        "Storico campionato HTTP " +
        response.status
      );
    }

    const data = await response.json();

    if (
      !Array.isArray(data.response) ||
      Object.keys(data.errors || {}).length > 0
    ) {

      throw new Error(
        "Dati campionato non validi"
      );
    }

    const fixtures = clean(data.response);

    if (fixtures.length) {

      try {

        await v76WriteStorage(storageKey, {
          savedAt: Date.now(),
          fixtures
        });

      } catch (error) {

        console.warn(
          "Salvataggio campionato:", error
        );
      }
    }

    return fixtures;

  })();

  leagueAnomalyCache.set(key, request);

  try {

    const fixtures = await request;

    if (!fixtures.length) {
      leagueAnomalyCache.delete(key);
    }

    return fixtures;

  } catch (error) {

    leagueAnomalyCache.delete(key);

    console.warn(error);

    return [];
  }
}
const leagueAnomalySamplesCache = new Map();

async function buildLeagueAnomalySamples(leagueId, season) {

  const key = leagueId + "-" + season;

  if (leagueAnomalySamplesCache.has(key)) {
    return leagueAnomalySamplesCache.get(key);
  }
// V81.2 - PROGRESSIVE LEAGUE STATS

const budgets = v6SearchMetrics
  ? (v6SearchMetrics.leagueStatBudgets ||= new Map())
  : new Map();

if (!budgets.has(key)) {

  budgets.set(key, {
    used: 0,
    max: 12
  });
}

const leagueBudget = budgets.get(key);
  const request = (async () => {

    const fixtures = (await fetchLeagueAnomalyFixtures(
  leagueId, season
)).slice(0, 40);

    const samples = [];
    const seen = new Set();

    function read(row, type) {
      const list = row?.statistics;

      if (!Array.isArray(list)) return null;

      const item = list.find(s => s?.type === type);

      if (item?.value == null || item.value === "") {
        return null;
      }

      const n = Number(item.value);

      return Number.isInteger(n) && n >= 0
        ? n : null;
    }

    for (const game of fixtures) {

      const fixtureId = Number(game?.fixture?.id);
      const homeId = Number(game?.teams?.home?.id);
      const awayId = Number(game?.teams?.away?.id);

      if (!fixtureId || !homeId || !awayId ||
          seen.has(fixtureId)) continue;

      seen.add(fixtureId);

      try {

        const stats = await fetchFixtureStatistics(
  fixtureId, leagueBudget
);

        const h = stats.find(
          r => Number(r?.team?.id) === homeId
        );

        const a = stats.find(
          r => Number(r?.team?.id) === awayId
        );

        if (!h || !a) continue;

        const parsed = parseCornerCardStatistics(
          stats, homeId, awayId
        );

        samples.push({
          fixtureId,
          homeId,
          awayId,
          isHome: true,
...v83GoalSample(game, homeId),
// V83 - STATISTICHE AVANZATE CAMPIONATI
extraFor: parsed.extra.home,
extraAgainst: parsed.extra.away,

      
          realCornersFor: read(h, "Corner Kicks"),
          realCornersAgainst: read(a, "Corner Kicks"),

          realYellowFor: read(h, "Yellow Cards"),
          realYellowAgainst: read(a, "Yellow Cards"),

          realRedFor: read(h, "Red Cards"),
          realRedAgainst: read(a, "Red Cards"),

          halvesFor: parsed.halves.home,
          halvesAgainst: parsed.halves.away
        });

      } catch (error) {
        console.warn("Statistiche campionato:", fixtureId);
      }
    }

    return samples;

  })();

  leagueAnomalySamplesCache.set(key, request);

  try {
    const samples = await request;

    if (samples.length < 25) {
      leagueAnomalySamplesCache.delete(key);
    }

    return samples;

  } catch (error) {
    leagueAnomalySamplesCache.delete(key);
    return [];
  }
          }
const refereeAnomalyCache = new Map();

async function buildRefereeAnomalyProfile(
  leagueId, season, referee
) {

  const normalize = value =>
  String(value || "")
    .split(",")[0]
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

  const name = normalize(referee);

  if (!name || !leagueId || !season) return null;

  const key = leagueId + "-" + season + "-" + name;

  if (refereeAnomalyCache.has(key)) {
    return refereeAnomalyCache.get(key);
  }

  const request = (async () => {

    // V81 - REFEREE HISTORY RECOVERY

const history = await fetchLeagueAnomalyFixtures(
  leagueId, season
);

const collect = games => {

  const seen = new Set();

  return games.filter(g => {

    const id = Number(g?.fixture?.id);
    const date = Date.parse(g?.fixture?.date);

    if (
      !Number.isSafeInteger(id) ||
      id <= 0 ||
      seen.has(id) ||
      g?.fixture?.status?.short !== "FT" ||
      !Number.isFinite(date) ||
      date >= Date.now() ||
      normalize(g?.fixture?.referee) !== name
    ) return false;

    seen.add(id);

    return true;

  }).sort((a,b) =>
    Date.parse(b.fixture.date) -
    Date.parse(a.fixture.date)
  ).slice(0,20);
};

let fixtures = collect(history);

if (
  fixtures.length < 20 &&
  Number(season) > 2000 &&
  !v6SearchMetrics?.guardianStop &&
  (v6SearchMetrics?.requests || 0) <
    V79_SCAN_LIMIT - 40 &&
  readV79Usage().calls <
    V76_API_DAILY_LIMIT - 40
) {

  const previous =
    await fetchLeagueAnomalyFixtures(
      leagueId, Number(season) - 1
    );

  fixtures = collect([
    ...history,
    ...previous
  ]);
}


// V84 - SMART REFEREE BUDGET
const refereeBudget = {
  used: 0,
  max: 4,
  shared: v6SearchMetrics
    ? (v6SearchMetrics.refereeBudget ||= {
        used: 0,
        max: 24
      })
    : { used: 0, max: 24 }
};
    

    const samples = [];
    const seen = new Set();

    function read(row, type) {

      const item = row?.statistics?.find(
        s => s?.type === type
      );

      if (item?.value == null || item.value === "") {
        return null;
      }

      const n = Number(item.value);

      return Number.isInteger(n) && n >= 0
        ? n : null;
    }

    for (const game of fixtures) {

      const fixtureId = Number(game?.fixture?.id);
      const homeId = Number(game?.teams?.home?.id);
      const awayId = Number(game?.teams?.away?.id);

      if (!fixtureId || !homeId || !awayId ||
          seen.has(fixtureId)) continue;

      seen.add(fixtureId);

      try {

        const stats = await fetchFixtureStatistics(
          fixtureId, refereeBudget
        );

        const h = stats.find(
          r => Number(r?.team?.id) === homeId
        );

        const a = stats.find(
          r => Number(r?.team?.id) === awayId
        );

        if (!h || !a) continue;

        const parsed = parseCornerCardStatistics(
          stats, homeId, awayId
        );

        samples.push({
          fixtureId,
          isHome: true,

          realYellowFor: read(h, "Yellow Cards"),
          realYellowAgainst: read(a, "Yellow Cards"),

          realRedFor: read(h, "Red Cards"),
          realRedAgainst: read(a, "Red Cards"),

          halvesFor: parsed.halves.home,
          halvesAgainst: parsed.halves.away
        });

      } catch (error) {
        console.warn("Storico arbitro:", fixtureId);
      }
    }

    return {
      referee,
      sampleSize: samples.length,
      samples,
penaltyVar: await buildHistoricalPenaltyVar(
  fixtures, null, 20
)
    };

  })();

  refereeAnomalyCache.set(key, request);

  try {
    return await request;
  } catch (error) {
    refereeAnomalyCache.delete(key);
    return null;
  }
}
// RED CARD DETECTOR V1
function buildRedCardDetector(profile) {
  const samples = profile?.samples || [];

  const valid = samples.filter(s =>
    Number.isInteger(s.realRedFor) &&
    Number.isInteger(s.realRedAgainst) &&
    s.realRedFor >= 0 &&
    s.realRedAgainst >= 0
  );

  const total = valid.length;

  const redMatches = valid.filter(s =>
    s.realRedFor + s.realRedAgainst > 0
  ).length;

  const homeRed = valid.filter(s =>
    s.realRedFor > 0
  ).length;

  const awayRed = valid.filter(s =>
    s.realRedAgainst > 0
  ).length;

  return {
    sampleSize: total,
    redMatches,
    homeRed,
    awayRed,
    redRate: total
      ? redMatches / total * 100 : null,
    homeRate: total
      ? homeRed / total * 100 : null,
    awayRate: total
      ? awayRed / total * 100 : null,
    sufficientData: total >= 8
  };
}
function summarizeRefereeProfile(profile) {

  if (!profile) return null;

  const samples = profile.samples || [];

  function valid(n) {
    return Number.isInteger(n) && n >= 0;
  }

  function getValue(s, type, period, side) {

    if (side === "total") {
      const h = getValue(s, type, period, "home");
      const a = getValue(s, type, period, "away");

      return valid(h) && valid(a) ? h + a : null;
    }

    const own = side === "home";

    if (period === "FT") {
      const key = type === "yellowCards"
        ? "realYellow" : "realRed";

      return s[key + (own ? "For" : "Against")];
    }

    const halves = own
      ? s.halvesFor : s.halvesAgainst;

    return halves?.[type]?.[period === "1T" ? 0 : 1];
  }

  function summarize(values, lines) {

    const data = values.filter(valid);
    const n = data.length;

    if (n < 8) {
      return {
        n,
        mean: null,
        markets: []
      };
    }

    return {
      n,

      mean: Number((
        data.reduce((sum, v) => sum + v, 0) / n
      ).toFixed(2)),

      markets: lines.map(line => {

        const hits = data.filter(v => v > line).length;

        return {
          line,
          hits,
          n,
          frequency: Math.round(hits / n * 100)
        };
      })
    };
  }

  const periods = {};

  for (const period of ["FT", "1T", "2T"]) {

    periods[period] = {};

    for (const side of ["total", "home", "away"]) {

      const lines = period === "FT"
        ? (side === "total"
          ? [2.5,3.5,4.5,5.5,6.5]
          : [1.5,2.5,3.5])
        : (side === "total"
          ? [1.5,2.5,3.5]
          : [1.5,2.5]);

      periods[period][side] = {

        yellow: summarize(
          samples.map(s =>
            getValue(s, "yellowCards", period, side)
          ),
          lines
        ),

        red: summarize(
          samples.map(s =>
            getValue(s, "redCards", period, side)
          ),
          [0.5]
        )
      };
    }
  }

  const comparisons = samples.map(s => {

    const first = getValue(
      s, "yellowCards", "1T", "total"
    );

    const second = getValue(
      s, "yellowCards", "2T", "total"
    );

    if (!valid(first) || !valid(second)) return null;

    return second > first ? 2 :
           first > second ? 1 : 0;

  }).filter(v => v !== null);

  const n = comparisons.length;

  return {
    referee: profile.referee,
    sampleSize: samples.length,
    periods,

    moreCards: {
      n,

      first: n >= 8
        ? Math.round(
          comparisons.filter(v => v === 1).length / n * 100
        ) : null,

      second: n >= 8
        ? Math.round(
          comparisons.filter(v => v === 2).length / n * 100
        ) : null,

      equal: n >= 8
        ? Math.round(
          comparisons.filter(v => v === 0).length / n * 100
        ) : null
    }
  };
}
const h2hFixturesCache = new Map();


async function fetchH2HFixtures(homeId, awayId, budget = null) {

  const h = Number(homeId);
  const a = Number(awayId);

  if (
    !Number.isInteger(h) ||
    !Number.isInteger(a) ||
    h <= 0 || a <= 0 || h === a
  ) {
    return [];
  }

  const key = [h, a]
    .sort((x, y) => x - y)
    .join("-");

  const storageKey = "V83_H2H:" + key;
  const maxAge = 24 * 60 * 60 * 1000;

  if (h2hFixturesCache.has(key)) {
    return h2hFixturesCache.get(key);
  }

  const request = (async () => {

    try {
      const saved = await v76ReadStorage(storageKey);

      if (
        Array.isArray(saved?.fixtures) &&
        saved.fixtures.length > 0 &&
        Date.now() - saved.savedAt >= 0 &&
        Date.now() - saved.savedAt < maxAge
      ) {
        return saved.fixtures;
      }
    } catch (error) {
      console.warn("Cache H2H:", error);
    }

// V84 - CONTROLLO CONSUMO H2H
if (budget) {

  const usage = readV79Usage();

  if (
    budget.used >= budget.max ||
    v6SearchMetrics?.guardianStop ||
    (v6SearchMetrics?.requests || 0) >=
      V79_SCAN_LIMIT - 40 ||
    usage.calls >= V76_API_DAILY_LIMIT - 40 ||
    Number(usage.blockedUntil || 0) > Date.now()
  ) {
    return [];
  }

  budget.used++;
}

    
    const url = BACKEND +
      "/api/football?path=%2Ffixtures%2Fheadtohead" +
      "&h2h=" + key + "&last=5";

    const response = await fetch(url, {
      cache: "no-store"
    });

    if (!response.ok) {
      throw new Error("Storico H2H non disponibile");
    }

    const data = await response.json();

    if (
      !Array.isArray(data.response) ||
      Object.keys(data.errors || {}).length > 0
    ) {
      throw new Error("Dati H2H non validi");
    }

    const seen = new Set();

    const fixtures = data.response.filter(g => {

      const id = Number(g?.fixture?.id);
      const time = Number(g?.fixture?.timestamp);
      const gh = Number(g?.teams?.home?.id);
      const ga = Number(g?.teams?.away?.id);

      if (
        !id || seen.has(id) ||
        g?.fixture?.status?.short !== "FT" ||
        !(time > 0 && time * 1000 < Date.now())
      ) return false;

      if (
        !((gh === h && ga === a) ||
          (gh === a && ga === h))
      ) return false;

      seen.add(id);
      return true;

    }).sort((x, y) =>
      y.fixture.timestamp - x.fixture.timestamp
    ).slice(0, 5);

    if (fixtures.length > 0) {
      try {
        await v76WriteStorage(storageKey, {
          savedAt: Date.now(),
          fixtures
        });
      } catch (error) {
        console.warn("Salvataggio H2H:", error);
      }
    }

    return fixtures;

  })();

  h2hFixturesCache.set(key, request);

  try {
    const fixtures = await request;

    if (!fixtures.length) {
      h2hFixturesCache.delete(key);
    }

    return fixtures;

  } catch (error) {
    h2hFixturesCache.delete(key);
    console.warn("Errore H2H:", error);
    return [];
  }
                 }

async function buildH2HAnomalySamples(homeId, awayId) {

  const hId = Number(homeId);
  const aId = Number(awayId);

  
// V84 - SMART H2H BUDGET
const h2hBudget = v6SearchMetrics
  ? (v6SearchMetrics.h2hBudget ||= {
      used: 0,
      max: 24
    })
  : { used: 0, max: 24 };

const fixtures = await fetchH2HFixtures(
  hId, aId, h2hBudget
);
  

  const samples = [];

  function read(row, type) {

    const item = row?.statistics?.find(
      s => s?.type === type
    );

    if (item?.value == null || item.value === "") {
      return null;
    }

    const n = Number(item.value);

    return Number.isInteger(n) && n >= 0
      ? n : null;
  }

  for (const game of fixtures) {

    const fixtureId = Number(game?.fixture?.id);

    try {

      const stats = await fetchFixtureStatistics(
  fixtureId, h2hBudget
);

      const h = stats.find(
        r => Number(r?.team?.id) === hId
      );

      const a = stats.find(
        r => Number(r?.team?.id) === aId
      );

      if (!h || !a) continue;

      const parsed = parseCornerCardStatistics(
        stats, hId, aId
      );

      samples.push({
        fixtureId,

        date: game?.fixture?.date,

        leagueId: game?.league?.id,

        sameVenue:
          Number(game?.teams?.home?.id) === hId,

        isHome: true,
...v83GoalSample(game, hId),
// V83 - STATISTICHE AVANZATE H2H
extraFor: parsed.extra.home,
extraAgainst: parsed.extra.away,

        
        realCornersFor: read(h, "Corner Kicks"),
        realCornersAgainst: read(a, "Corner Kicks"),

        realYellowFor: read(h, "Yellow Cards"),
        realYellowAgainst: read(a, "Yellow Cards"),

        realRedFor: read(h, "Red Cards"),
        realRedAgainst: read(a, "Red Cards"),

        halvesFor: parsed.halves.home,
        halvesAgainst: parsed.halves.away
      });

    } catch (error) {
      console.warn("Statistiche H2H:", fixtureId);
    }
  }

  return samples;
}
  // V76.1 - SMART TEAM HISTORY DATABASE

async function fetchRecentTeamFixtures(teamId, last = 6) {
  const id = Number(teamId);

  const limit = Math.max(
    1, Math.min(24, Math.floor(Number(last) || 6))
  );

  if (!Number.isSafeInteger(id) || id <= 0) {
    return [];
  }

  const cacheKey = id + "-" + limit;
  const storageKey = "V76_TEAM_HISTORY";
  const key = storageKey + ":" + cacheKey;
  const maxAge = 24 * 60 * 60 * 1000;

  const cached = recentFixturesCache.get(cacheKey);

  if (cached && Date.now() < cached.expiresAt) {
    return cached.request;
  }

  const entry = { expiresAt: Infinity };

  entry.request = (async () => {

    let saved = null;

    try {
      await v76MigrateCache(storageKey);
      saved = await v76ReadStorage(key);
    } catch (error) {
      console.warn("Migrazione squadre:", error);

      try {
        saved = JSON.parse(
          localStorage.getItem(storageKey) || "{}"
        )[cacheKey];
      } catch (error) {
        saved = null;
      }
    }

    if (
      saved &&
      Date.now() - saved.savedAt < maxAge &&
      Array.isArray(saved.fixtures) &&
      saved.fixtures.length > 0
    ) {
      entry.expiresAt = saved.savedAt + maxAge;
      return saved.fixtures;
    }

    const url = BACKEND +
      "/api/football?path=/fixtures&team=" + id +
      "&last=" + limit + "&status=FT";

    const response = await fetch(url, {
      cache: "no-store"
    });

    if (!response.ok) {
      throw new Error(
        "Storico squadra HTTP " + response.status
      );
    }

    const data = await response.json();

    if (Object.keys(data.errors || {}).length) {
      throw new Error("Errore API storico squadra");
    }

    const seen = new Set();

    const fixtures = Array.isArray(data.response)
      ? data.response.filter(game => {
          const fid = Number(game?.fixture?.id);
          const time = Number(game?.fixture?.timestamp);

          if (
            !Number.isSafeInteger(fid) ||
            fid <= 0 ||
            seen.has(fid) ||
            game?.fixture?.status?.short !== "FT" ||
            !(time > 0 && time * 1000 < Date.now())
          ) return false;

          seen.add(fid);
          return true;
        })
        .sort((a, b) =>
          b.fixture.timestamp - a.fixture.timestamp
        )
        .slice(0, limit)
      : [];

    if (fixtures.length > 0) {
      entry.expiresAt = Date.now() + maxAge;

      try {
        await v76WriteStorage(key, {
          savedAt: Date.now(),
          fixtures
        });
      } catch (error) {
        console.warn("IndexedDB squadre:", error);
      }
    }

    return fixtures;
  })();

  recentFixturesCache.set(cacheKey, entry);

  try {
    const fixtures = await entry.request;

    if (!fixtures.length) {
      recentFixturesCache.delete(cacheKey);
    }

    return fixtures;

  } catch (error) {
    recentFixturesCache.delete(cacheKey);
    throw error;
  }
            }
function averageValues(values) {
  const valid = values.filter((value) =>
    Number.isFinite(Number(value))
  );

  if (!valid.length) {
    return 0;
  }

  return (
    valid.reduce(
      (sum, value) => sum + Number(value),
      0
    ) / valid.length
  );
}

// ======================================================
// BACKFILL STORICO REALE CORNER
// Usa partite già concluse per alimentare Anti-False
// ======================================================

async function backfillCornerHistoryFromFixture(game, parsed) {
  const fixtureId = Number(game?.fixture?.id);
  const totalCorners = Number(parsed?.total?.corners);

  if (
    !Number.isFinite(fixtureId) ||
    fixtureId <= 0 ||
    !Number.isFinite(totalCorners)
  ) {
    return;
  }

  const status =
    game?.fixture?.status?.short || "";

  if (!["FT", "AET", "PEN"].includes(status)) {
    return;
  }

  const league =
    String(game?.league?.name || "").trim();

  const home =
    game?.teams?.home?.name || "";

  const away =
    game?.teams?.away?.name || "";

  const date =
    game?.fixture?.date || "";

  const cornerLines = [
    7.5,
    8.5,
    9.5,
    10.5
  ];

  const history = loadPredictionHistory();

  let changed = false;

  for (const line of cornerLines) {

    const existingIndex = history.findIndex(
      (item) =>
        Number(item?.fixtureId) === fixtureId &&
        item?.type === "corner" &&
        Math.abs(Number(item?.line) - line) < 0.001
    );

    const settledItem = {
      fixtureId,
      type: "corner",
      line,
      league,
      home,
      away,
      date,
      result: totalCorners,
      won: totalCorners > line,
      status: "settled",
      source: "historical-backfill",
      settledAt: date || new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    
if (existingIndex >= 0) {
  continue;
}

history.push({
  id: `backfill-${fixtureId}-corner-${line}`,
  ...settledItem,
  createdAt: new Date().toISOString()
});

changed = true;
    
  }
  
      

  if (changed) {
    await savePredictionHistory(history);
  }
      }
async function buildTeamCornerCardProfile(
  teamId,
  fixtures, updateHistory = true
) {
  const id = Number(teamId);

  if (!Number.isFinite(id) || id <= 0) {
    return null;
  }

  const matches = Array.isArray(fixtures)
    ? fixtures
    : [];
// V81.2 - TEAM STATS BUDGET

const teamBudgets = v6SearchMetrics
  ? (v6SearchMetrics.teamStatBudgets ||= new Map())
  : new Map();

if (!teamBudgets.has(id)) {

  teamBudgets.set(id, {
    used: 0,
    max: 12
  });
}


const teamBudget = teamBudgets.get(id);

// V84 - SMART TEAM PRIORITY
teamBudget.shared =
  updateHistory && v6SearchMetrics
    ? (v6SearchMetrics.generalTeamBudget ||= {
        used: 0,
        max: 24
      })
    : null;
  
  const samples = [];

  for (const game of matches) {
    const fixtureId = Number(game?.fixture?.id);
    const homeId = Number(game?.teams?.home?.id);
    const awayId = Number(game?.teams?.away?.id);

    if (
      !Number.isFinite(fixtureId) ||
      (homeId !== id && awayId !== id)
    ) {
      continue;
    }

    try {
      const statistics =
        await fetchFixtureStatistics(
  fixtureId, teamBudget
);

      if (
        !Array.isArray(statistics) ||
        statistics.length < 2
      ) {
        continue;
      }

      const parsed =
        parseCornerCardStatistics(
          statistics,
          homeId,
          awayId
        );
const validCornerHistory = [homeId, awayId].every(
  teamId => {
    const row = statistics.find(
      r => Number(r?.team?.id) === teamId
    );

    const value = row?.statistics?.find(
      s => s.type === "Corner Kicks"
    )?.value;

    return value != null &&
      value !== "" &&
      Number.isInteger(Number(value)) &&
      Number(value) >= 0;
  }
);

if (updateHistory && validCornerHistory) {
  try {
  await backfillCornerHistoryFromFixture(
    game, parsed
  );
} catch (error) {
  console.warn("Backfill non salvato:", error);
  }
}
      const isHome = homeId === id;

      const own = isHome
        ? parsed.home
        : parsed.away;

      const opponent = isHome
        ? parsed.away
        : parsed.home;

            const ownRow = statistics.find(
        r => Number(r?.team?.id) === id
      );

      const opponentRow = statistics.find(
        r => Number(r?.team?.id) ===
          (isHome ? awayId : homeId)
      );

      function readFullStat(row, type) {
        const item = row?.statistics?.find(
          s => s.type === type
        );

        if (item?.value == null || item.value === "") {
          return null;
        }

        const n = Number(item.value);

        return Number.isInteger(n) && n >= 0
          ? n : null;
      }

      samples.push({
        fixtureId,
        isHome,

        halvesFor: ownRow && opponentRow
          ? parsed.halves[isHome ? "home" : "away"]
          : null,

        halvesAgainst: ownRow && opponentRow
          ? parsed.halves[isHome ? "away" : "home"]
          : null,
...v83GoalSample(game, id),
// V83 - STATISTICHE AVANZATE SQUADRE
extraFor: parsed.extra[isHome ? "home" : "away"],
extraAgainst: parsed.extra[isHome ? "away" : "home"],

          
        realCornersFor: readFullStat(ownRow, "Corner Kicks"),
        realCornersAgainst: readFullStat(opponentRow, "Corner Kicks"),

        realYellowFor: readFullStat(ownRow, "Yellow Cards"),
        realYellowAgainst: readFullStat(opponentRow, "Yellow Cards"),

        realRedFor: readFullStat(ownRow, "Red Cards"),
        realRedAgainst: readFullStat(opponentRow, "Red Cards"),
        cornersFor: own.corners,
        cornersAgainst: opponent.corners,

        yellowFor: own.yellowCards,
        yellowAgainst: opponent.yellowCards,

        redFor: own.redCards,
        redAgainst: opponent.redCards,

        redInMatch:
          parsed.total.redCards > 0 ? 1 : 0
      });
    } catch (error) {
      console.warn(
        "Statistiche storiche non disponibili:",
        fixtureId
      );
    }
  }

  if (!samples.length) {
    return null;
  }

  const round1 = (value) =>
    Number(value.toFixed(1));

  return {
    sampleSize: samples.length,
anomalySamples: samples,
    cornersFor: round1(
      averageValues(
        samples.map((item) => item.cornersFor)
      )
    ),

    cornersAgainst: round1(
      averageValues(
        samples.map((item) => item.cornersAgainst)
      )
    ),

    yellowFor: round1(
      averageValues(
        samples.map((item) => item.yellowFor)
      )
    ),

    yellowAgainst: round1(
      averageValues(
        samples.map((item) => item.yellowAgainst)
      )
    ),

    redForRate: Math.round(
      averageValues(
        samples.map((item) =>
          item.redFor > 0 ? 100 : 0
        )
      )
    ),

    redMatchRate: Math.round(
      averageValues(
        samples.map((item) =>
          item.redInMatch ? 100 : 0
        )
      )
    )
  };
}

// V83 - REAL GOAL STATISTICS
function v83GoalSample(game, teamId) {

  const homeId = Number(game?.teams?.home?.id);
  const awayId = Number(game?.teams?.away?.id);
  const id = Number(teamId);

  const ft = game?.score?.fulltime;
  const ht = game?.score?.halftime;

  const valid = n =>
    Number.isInteger(n) && n >= 0;

  const empty = {
    goalsFor: null,
    goalsAgainst: null,
    goalHalvesFor: null,
    goalHalvesAgainst: null
  };

  if (
    game?.fixture?.status?.short !== "FT" ||
    ![homeId, awayId].includes(id) ||
    !valid(ft?.home) ||
    !valid(ft?.away)
  ) return empty;

  const own = id === homeId ? "home" : "away";
  const other = own === "home" ? "away" : "home";

  const validHalves =
    valid(ht?.home) &&
    valid(ht?.away) &&
    ht.home <= ft.home &&
    ht.away <= ft.away;

  return {
    goalsFor: ft[own],
    goalsAgainst: ft[other],

    goalHalvesFor: validHalves
      ? [ht[own], ft[own] - ht[own]]
      : null,

    goalHalvesAgainst: validHalves
      ? [ht[other], ft[other] - ht[other]]
      : null
  };
}

    
function buildRealAnomalies(homeProfile, awayProfile, leagueSamples = [], h2hSamples = [], expertMode = true) {

  const home = (homeProfile?.anomalySamples || [])
    .filter(s => s.isHome === true);

  const away = (awayProfile?.anomalySamples || [])
    .filter(s => s.isHome === false);

    // V85.1 - CORNER TOTAL DIAGNOSTIC
  const results = [];

  const used = new Set(
    [...home, ...away].map(s => s.fixtureId)
  );

  const reference = leagueSamples.filter(
    s => !used.has(s.fixtureId)
  );

  results.cornerTotalDiagnostic = [];
  // V85.4 - CORNER TOTAL HISTORY SUMMARY
  function summarizeCorners(samples) {
    const valid = samples.filter(s =>
      Number.isInteger(s.realCornersFor) &&
      s.realCornersFor >= 0 &&
      Number.isInteger(s.realCornersAgainst) &&
      s.realCornersAgainst >= 0
    );

    const mean = (rows, getter) => rows.length
      ? rows.reduce((sum, s) => sum + getter(s), 0) /
        rows.length
      : null;

    const total = s =>
      s.realCornersFor + s.realCornersAgainst;

    return {
      n: valid.length,
      for: mean(valid, s => s.realCornersFor),
      against: mean(valid, s => s.realCornersAgainst),
      total: mean(valid, total),
      last5: {
        n: valid.slice(0, 5).length,
        total: mean(valid.slice(0, 5), total)
      },
      last10: {
        n: valid.slice(0, 10).length,
        total: mean(valid.slice(0, 10), total)
      }
    };
  }

  results.cornerTotalSummary = {
    home: summarizeCorners(home),
    away: summarizeCorners(away),
    league: summarizeCorners(reference),
    h2h: summarizeCorners(h2hSamples)
  };
  for (const line of [
    7.5, 8.5, 9.5, 10.5, 11.5, 12.5
  ]) {

    for (const direction of ["Over", "Under"]) {

      const test = s => {
        const v = getValue(
          s, "corners", "FT", "Totali"
        );

        if (v === null) return null;

        return direction === "Over"
          ? v > line : v < line;
      };

      const h = rate(home, test);
      const a = rate(away, test);
      const l = rate(reference, test);

      const minimum = Math.min(h.rate, a.rate);

      const gap = l.n >= 25
        ? (minimum - l.rate) * 100 : null;

      const reason =
        h.n < 8 || a.n < 8
          ? "Campione squadre insufficiente"
          : minimum < 0.75
            ? "Frequenza inferiore al 75%"
            : l.n < 25
              ? "Riferimento campionato insufficiente"
              : minimum - l.rate < 0.15
                ? "Scostamento inferiore a 15 punti"
                : "Criteri storici superati";

      results.cornerTotalDiagnostic.push({
        line,
        direction,
        home: h,
        away: a,
        league: l,
                homeLast5: rate(
          home.filter(s => test(s) !== null).slice(0, 5), test
        ),
        awayLast5: rate(
          away.filter(s => test(s) !== null).slice(0, 5), test
        ),
        homeLast10: rate(
          home.filter(s => test(s) !== null).slice(0, 10), test
        ),
        awayLast10: rate(
          away.filter(s => test(s) !== null).slice(0, 10), test
        ),
        h2h: rate(h2hSamples, test),
        gap,
        reason
      });
    }
  }
  // V87.3 - CORNER TOTALI PRIMO TEMPO
  results.cornerFirstHalfDiagnostic = [];

  for (const line of [3.5, 4.5, 5.5, 6.5]) {
    for (const direction of ["Over", "Under"]) {
      const test = s => {
        const value = getValue(
          s, "corners", "1T", "Totali"
        );

        if (value === null) return null;

        return direction === "Over"
          ? value > line : value < line;
      };

      results.cornerFirstHalfDiagnostic.push({
        line,
        direction,
        home: rate(home, test),
        away: rate(away, test),
        league: rate(reference, test)
      });
    }
  }
  if (home.length < 8 || away.length < 8)
    return results;

  function getValue(s, type, period, side) {
    if (side === "Totali") {
      const a = getValue(s, type, period, "Casa");
      const b = getValue(s, type, period, "Ospite");

      return a === null || b === null ? null : a + b;
    }

    const own = s.isHome === (side === "Casa");

    let value;

    

// V83 - LETTURA GOL REALI
if (type === "goals") {

  if (period === "FT") {

    value = own
      ? s.goalsFor
      : s.goalsAgainst;

  } else {

    const halves = own
      ? s.goalHalvesFor
      : s.goalHalvesAgainst;

    value = halves?.[
      period === "1T" ? 0 : 1
    ];
  }

} else if (period === "FT") {
  

  const key = {
    corners: "realCorners",
    yellowCards: "realYellow",
    redCards: "realRed"
  }[type];

  if (key) {
    value = s[key + (own ? "For" : "Against")];
  } else {
    const extra = own
      ? s.extraFor
      : s.extraAgainst;

    value = extra?.[type];
  }

} else {

  const pair = own
    ? s.halvesFor
    : s.halvesAgainst;

  value = pair?.[type]?.[
    period === "1T" ? 0 : 1
  ];
}
    

    return Number.isInteger(value) && value >= 0
      ? value : null;
  }

  function rate(samples, test) {
    const valid = samples.map(test)
      .filter(v => typeof v === "boolean");

    const hits = valid.filter(Boolean).length;

    return {
      hits,
      n: valid.length,
      rate: valid.length ? hits / valid.length : 0
    };
  }

// V83 - ANTI FALSE SAMPLE CONTROL
function v83WilsonLower(hits, total) {

  if (
    !Number.isInteger(total) ||
    !Number.isInteger(hits) ||
    total <= 0 ||
    hits < 0 ||
    hits > total
  ) return 0;

  const z = 1.96;
  const p = hits / total;
  const z2 = z * z;

  const denominator = 1 + z2 / total;

  const center = p + z2 / (2 * total);

  const margin = z * Math.sqrt(
    p * (1 - p) / total +
    z2 / (4 * total * total)
  );

  return Math.max(
    0,
    Math.min(
      1,
      (center - margin) / denominator
    )
  );
}

    
    function evaluate(label, test) {
    const h = rate(home, test);
    const a = rate(away, test);

    if (h.n < 8 || a.n < 8) return false;
    if (h.rate < 0.75 || a.rate < 0.75) return false;

    const usedIds = new Set(
      [...home, ...away].map(s => s.fixtureId)
    );

    const independentLeague = leagueSamples.filter(
      s => !usedIds.has(s.fixtureId)
    );

    const l = rate(independentLeague, test);
    const minimum = Math.min(h.rate, a.rate);

    const leagueValid = l.n >= 25;

    const leagueGap = leagueValid
      ? Math.round((minimum - l.rate) * 100)
      : null;

        const validH2H = h2hSamples.filter(
      s => typeof test(s) === "boolean"
    );

    const direct = rate(validH2H, test);

    results.push({
      label,
      homeHits: h.hits,
      homeN: h.n,
      awayHits: a.hits,
      awayN: a.n,

      
frequency: Math.floor(minimum * 100),

sampleLower95: Math.floor(
  Math.min(
    v83WilsonLower(h.hits, h.n),
    v83WilsonLower(a.hits, a.n)
  ) * 100
),
      

      leagueHits: l.hits,
      leagueN: l.n,

      leagueFrequency: leagueValid
        ? Math.round(l.rate * 100) : null,

      leagueGap,

      leagueConfirmed:
        leagueValid && minimum - l.rate >= 0.15,

      h2hHits: direct.hits,
      h2hN: direct.n,

      h2hFrequency: direct.n >= 3
        ? Math.round(direct.rate * 100) : null,

      h2hShared: validH2H.filter(
        s => usedIds.has(s.fixtureId)
      ).length,

      h2hSameVenue: validH2H.filter(
        s => s.sameVenue === true
      ).length
    });

    return true;
    }

  // V87.5 - MOTORE CORNER CLEAN
if (!expertMode) {
  const groups = [
    ["corners", "Corner", "FT", "Totali",
      [7.5, 8.5, 9.5, 10.5, 11.5]],
    ["corners", "Corner", "1T", "Totali",
      [3.5, 4.5, 5.5, 6.5]],
    ["yellowCards", "Cartellini gialli", "FT", "Totali",
      [3.5, 4.5, 5.5, 6.5, 7.5]],
    ["yellowCards", "Cartellini gialli", "FT", "Casa",
      [1.5, 2.5, 3.5, 4.5]],
    ["yellowCards", "Cartellini gialli", "FT", "Ospite",
      [1.5, 2.5, 3.5, 4.5]]
  ];

  for (const [type, name, period, side, lines] of groups) {
    for (const direction of ["Over", "Under"]) {
      const ordered = [...lines].sort((a, b) =>
        direction === "Over" ? b - a : a - b
      );

      for (const line of ordered) {
        const passed = evaluate(
          name + " " + side + " " + period +
          " " + direction + " " + line,
          sample => {
            const value = getValue(sample, type, period, side);
            if (value === null) return null;
            return direction === "Over" ? value > line : value < line;
          }
        );

        if (passed && (
          leagueSamples.length === 0 ||
          results[results.length - 1]?.leagueConfirmed === true
        )) break;
      }
    }
  }

  return results.sort((a, b) => b.frequency - a.frequency);
              }
// V83 - MOTORE ANOMALIE AVANZATO
for (const type of [
  "corners",
  "yellowCards",
  "shots",
  "shotsOnTarget",
  "fouls",
  "offsides"
]) {

  const name = {
    corners: "Corner",
    yellowCards: "Cartellini gialli",
    shots: "Tiri totali",
    shotsOnTarget: "Tiri in porta",
    fouls: "Falli",
    offsides: "Fuorigioco"
  }[type];

  for (const period of ["FT", "1T", "2T"]) {

    for (const side of ["Totali", "Casa", "Ospite"]) {

      const total = side === "Totali";
      let lines;

      if (type === "corners") {
        lines = period === "FT"
          ? (total ? [7.5,8.5,9.5,10.5,11.5]
                   : [3.5,4.5,5.5,6.5])
          : (total ? [3.5,4.5,5.5,6.5]
                   : [1.5,2.5,3.5,4.5]);

      } else if (type === "yellowCards") {
        lines = period === "FT"
          ? (total ? [3.5,4.5,5.5,6.5,7.5]
                   : [1.5,2.5,3.5,4.5])
          : (total ? [1.5,2.5,3.5,4.5]
                   : [1.5,2.5,3.5]);

      } else if (type === "shots") {
        lines = period === "FT"
          ? (total ? [19.5,21.5,23.5,25.5,27.5,29.5]
                   : [7.5,9.5,11.5,13.5,15.5])
          : (total ? [8.5,10.5,12.5,14.5]
                   : [3.5,4.5,5.5,6.5,7.5]);

      } else if (type === "shotsOnTarget") {
        lines = period === "FT"
          ? (total ? [5.5,6.5,7.5,8.5,9.5,10.5]
                   : [1.5,2.5,3.5,4.5,5.5])
          : (total ? [2.5,3.5,4.5,5.5]
                   : [0.5,1.5,2.5,3.5]);

      } else if (type === "fouls") {
        lines = period === "FT"
          ? (total ? [19.5,21.5,23.5,25.5,27.5]
                   : [8.5,10.5,12.5,14.5])
          : (total ? [8.5,10.5,12.5,14.5]
                   : [3.5,4.5,5.5,6.5]);

      } else if (type === "offsides") {
        lines = period === "FT"
          ? (total ? [1.5,2.5,3.5,4.5,5.5]
                   : [0.5,1.5,2.5,3.5])
          : (total ? [0.5,1.5,2.5,3.5]
                   : [0.5,1.5,2.5]);
      }
      

        
// V83 - SCANNER OVER
for (const line of [...lines].sort((a, b) => b - a)) {

  const passed = evaluate(
    name + " " + side + " " + period + " Over " + line,
    s => {
      const v = getValue(s, type, period, side);
      return v === null ? null : v > line;
    }
  );

  if (
    passed &&
    (
      leagueSamples.length === 0 ||
      results[results.length - 1]?.leagueConfirmed === true
    )
  ) break;
}

// V83 - SCANNER UNDER
if (type !== "redCards") {

  for (const line of [...lines].sort((a, b) => a - b)) {

    const passed = evaluate(
      name + " " + side + " " + period + " Under " + line,
      s => {
        const v = getValue(s, type, period, side);
        return v === null ? null : v < line;
      }
    );

    if (
      passed &&
      (
        leagueSamples.length === 0 ||
        results[results.length - 1]?.leagueConfirmed === true
      )
    ) break;
  }
}
        
      }

      if (type !== "redCards") {

        for (const side of ["Casa", "Ospite"]) {

          evaluate(
            side + " con più " + name + " " + period,
            s => {
              const h = getValue(s, type, period, "Casa");
              const a = getValue(s, type, period, "Ospite");

              if (h === null || a === null) return null;

              return side === "Casa" ? h > a : a > h;
            }
          );
        }
      }
    }

    if (type !== "redCards") {

      for (const period of ["1T", "2T"]) {

        evaluate(
          "Più " + name + " nel " + period,
          s => {
            const first = getValue(s, type, "1T", "Totali");
            const second = getValue(s, type, "2T", "Totali");

            if (first === null || second === null) return null;

            return period === "1T"
              ? first > second : second > first;
          }
        );
      }
    }
  }

// V83 - SCANNER ANOMALIE GOL
for (const period of ["FT", "1T", "2T"]) {

  for (const side of ["Totali", "Casa", "Ospite"]) {

    const lines = side === "Totali"
      ? (period === "FT"
          ? [0.5, 1.5, 2.5, 3.5, 4.5]
          : [0.5, 1.5, 2.5])
      : (period === "FT"
          ? [0.5, 1.5, 2.5]
          : [0.5, 1.5]);

    for (const direction of ["Over", "Under"]) {

      const ordered = [...lines].sort(
        (a, b) => direction === "Over"
          ? b - a : a - b
      );

      for (const line of ordered) {

        const passed = evaluate(
          "Gol " + side + " " + period +
          " " + direction + " " + line,
          s => {
            const v = getValue(
              s, "goals", period, side
            );

            if (v === null) return null;

            return direction === "Over"
              ? v > line : v < line;
          }
        );

        if (
          passed &&
          (
            leagueSamples.length === 0 ||
            results[results.length - 1]?.leagueConfirmed
          )
        ) break;
      }
    }
  }

  for (const both of [true, false]) {

    evaluate(
      "Gol " + period +
      (both ? " Goal" : " No Goal"),
      s => {

        const h = getValue(
          s, "goals", period, "Casa"
        );

        const a = getValue(
          s, "goals", period, "Ospite"
        );

        if (h === null || a === null) {
          return null;
        }

        return both
          ? h > 0 && a > 0
          : h === 0 || a === 0;
      }
    );
  }
}

  
  return results.sort(
    (a, b) => b.frequency - a.frequency
  );
            }
function buildMatchCornerCardPrediction(
  homeProfile,
  awayProfile
) {
  if (!homeProfile || !awayProfile) {
    return null;
  }

  const round1 = (value) =>
    Number(safeNumber(value).toFixed(1));

  // Corner previsti casa:
  // media tra corner fatti dalla casa
  // e corner concessi dall'ospite
  const homeCorners = round1(
    averageValues([
      homeProfile.cornersFor,
      awayProfile.cornersAgainst
    ])
  );

  // Corner previsti ospite
  const awayCorners = round1(
    averageValues([
      awayProfile.cornersFor,
      homeProfile.cornersAgainst
    ])
  );

  const totalCorners = round1(
    homeCorners + awayCorners
  );

  // Gialli previsti casa
  const homeYellow = round1(
    averageValues([
      homeProfile.yellowFor,
      awayProfile.yellowAgainst
    ])
  );

  // Gialli previsti ospite
  const awayYellow = round1(
    averageValues([
      awayProfile.yellowFor,
      homeProfile.yellowAgainst
    ])
  );

  const totalYellow = round1(
    homeYellow + awayYellow
  );

  // Stima prudente probabilità di almeno un rosso
  const redMatchBase = averageValues([
    homeProfile.redMatchRate,
    awayProfile.redMatchRate
  ]);

  const redTeamBase = averageValues([
    homeProfile.redForRate,
    awayProfile.redForRate
  ]);

  const redProbability = clampPercent(
    redMatchBase * 0.7 +
    redTeamBase * 0.3
  );

  return {
    sampleSize: Math.min(
      safeNumber(homeProfile.sampleSize),
      safeNumber(awayProfile.sampleSize)
    ),

    
    corners: {
      home: homeCorners,
      away: awayCorners,
      total: totalCorners,
      markets: buildCornerMarkets(totalCorners),
      homeMarkets: buildTeamCornerMarkets(homeCorners),
      awayMarkets: buildTeamCornerMarkets(awayCorners)
    },

    yellowCards: {
      home: homeYellow,
      away: awayYellow,
      total: totalYellow,
      markets: buildCardMarkets(totalYellow),
      homeMarkets: buildTeamCardMarkets(homeYellow),
      awayMarkets: buildTeamCardMarkets(awayYellow)
    },
    

    redCard: {
      probability: redProbability
    }
  };
}

function calculateCornerCardConfidence(prediction, type = "corner") {
  if (!prediction) {
    return 0;
  }

  const sampleSize = Number(prediction.sampleSize) || 0;

  
const marketMap = {
  corner: prediction.corners?.markets?.markets,
  cards: prediction.yellowCards?.markets?.markets,

  "corner-home":
    prediction.corners?.homeMarkets?.markets,

  "corner-away":
    prediction.corners?.awayMarkets?.markets,

  "cards-home":
    prediction.yellowCards?.homeMarkets?.markets,

  "cards-away":
    prediction.yellowCards?.awayMarkets?.markets
};

const markets = marketMap[type] || [];
  

  const probabilities = markets
    .map((market) => Number(market?.percent))
    .filter((value) => Number.isFinite(value));

  if (!probabilities.length || sampleSize <= 0) {
    return 0;
  }

  const bestProbability = Math.max(...probabilities);

  const sampleScore = Math.min(
    100,
    (sampleSize / 8) * 100
  );

  let confidence =
    bestProbability * 0.70 +
    sampleScore * 0.30;

  if (sampleSize < 5) {
  confidence -= 15;
} else if (sampleSize < 8) {
  confidence -= 5;
  }

  return Math.max(
    0,
    Math.min(100, Math.round(confidence))
  );
}
async function enrichMatchWithCornerCardData(match, expertMode = false) {
  try {
    const sourceGame = match.raw || match;

    const homeTeamId = Number(
      sourceGame?.teams?.home?.id
    );

    const awayTeamId = Number(
      sourceGame?.teams?.away?.id
    );

    if (
      !Number.isFinite(homeTeamId) ||
      !Number.isFinite(awayTeamId)
    ) {
      return match;
    }

  // V76.1 - PREVIOUS SEASON RECOVERY

let [homeHistory, awayHistory] =
  await Promise.all([
    fetchRecentTeamFixtures(homeTeamId, 24),
    fetchRecentTeamFixtures(awayTeamId, 24)
  ]);

function countVenue(history, teamId, side) {
  return history.filter(game =>
    Number(game?.teams?.[side]?.id) === teamId
  ).length;
}


const needsRecovery =
  homeHistory.length < 20 ||
  awayHistory.length < 20 ||
countVenue(homeHistory, homeTeamId, "home") < 15 ||
countVenue(awayHistory, awayTeamId, "away") < 15;
    

const leagueId = Number(sourceGame?.league?.id);
const previousSeason =
  Number(sourceGame?.league?.season) - 1;

if (
  needsRecovery &&
  Number.isInteger(leagueId) &&
  leagueId > 0 &&
  Number.isInteger(previousSeason) &&
  previousSeason >= 2000 &&
  !v6SearchMetrics?.guardianStop
) {
  try {
    const key = "V76_PREVIOUS_SEASON:" +
      leagueId + ":" + previousSeason;

    let saved = {};

    try {
      saved = await v76ReadStorage(key);
    } catch (error) {
      console.warn("Lettura stagione:", error);
    }

    let previousFixtures = [];

    if (
      Array.isArray(saved.fixtures) &&
      Date.now() - saved.savedAt <
        7 * 24 * 60 * 60 * 1000
    ) {
      previousFixtures = saved.fixtures;

    } else {
      const usage = JSON.parse(
        localStorage.getItem(V76_API_STORAGE)
        || "null"
      );

      const today = new Date()
        .toISOString().slice(0, 10);

      const used = usage?.day === today
        ? Number(usage.calls || 0)
        : 0;

      if (V76_API_DAILY_LIMIT - used >= 10) {
        previousFixtures =
          await fetchLeagueAnomalyFixtures(
            leagueId,
            previousSeason
          );

        if (previousFixtures.length) {
          try {
            await v76WriteStorage(key, {
              savedAt: Date.now(),
              fixtures: previousFixtures
            });
          } catch (error) {
            console.warn("Cache stagione:", error);
          }
        }
      }
    }

    function mergeHistory(history, teamId) {
      const seen = new Set();

      return [...history, ...previousFixtures]
        .filter(game => {
          const id = Number(game?.fixture?.id);
          const time = Number(game?.fixture?.timestamp);

          const belongs =
            Number(game?.teams?.home?.id) === teamId ||
            Number(game?.teams?.away?.id) === teamId;

          if (
            !belongs ||
            !Number.isSafeInteger(id) ||
            id <= 0 ||
            seen.has(id) ||
            game?.fixture?.status?.short !== "FT" ||
            !(time > 0 && time * 1000 < Date.now())
          ) return false;

          seen.add(id);
          return true;
        })
        .sort((a, b) =>
          b.fixture.timestamp - a.fixture.timestamp
        );
    }

    homeHistory = mergeHistory(
      homeHistory, homeTeamId
    );

    awayHistory = mergeHistory(
      awayHistory, awayTeamId
    );

  } catch (error) {
    console.warn("Previous Season Recovery:", error);
  }
}

const homeFixtures = homeHistory.slice(0, 20);
const awayFixtures = awayHistory.slice(0, 20);

const homeAnomalyFixtures = homeHistory.filter(
  game => Number(game?.teams?.home?.id) === homeTeamId
).slice(0, 15);

const awayAnomalyFixtures = awayHistory.filter(
  game => Number(game?.teams?.away?.id) === awayTeamId
).slice(0, 15);
// V81 - EXTENDED EVENT HISTORY

const eventVenueHistory = (
  history, teamId, side
) => {

  const seen = new Set();

  return (history || []).filter(g => {

    const id = Number(g?.fixture?.id);

    const time = Date.parse(g?.fixture?.date);

    if (
      !Number.isSafeInteger(id) ||
      id <= 0 ||
      seen.has(id) ||
      g?.fixture?.status?.short !== "FT" ||
      !Number.isFinite(time) ||
      time >= Date.now() ||
      Number(g?.teams?.[side]?.id) !== teamId
    ) return false;

    seen.add(id);

    return true;

  }).sort((a,b) =>
    Date.parse(b.fixture.date) -
    Date.parse(a.fixture.date)
  ).slice(0,30);
};

const homeEventFixtures =
  eventVenueHistory(
    homeHistory, homeTeamId, "home"
  );

const awayEventFixtures =
  eventVenueHistory(
    awayHistory, awayTeamId, "away"
  );
    
const [homeAnomalyProfile, awayAnomalyProfile] =
  await Promise.all([
    homeAnomalyFixtures.length >= 8
      ? buildTeamCornerCardProfile(
          homeTeamId,
          homeAnomalyFixtures,
          false
        )
      : Promise.resolve(null),

    awayAnomalyFixtures.length >= 8
      ? buildTeamCornerCardProfile(
          awayTeamId,
          awayAnomalyFixtures,
          false
        )
      : Promise.resolve(null)
  ]);

const [homeProfile, awayProfile] =
  await Promise.all([
    buildTeamCornerCardProfile(
      homeTeamId,
      homeFixtures
    ),

    buildTeamCornerCardProfile(
      awayTeamId,
      awayFixtures
    )
  ]);
    
    const cornerCardPrediction =
      buildMatchCornerCardPrediction(
        homeProfile,
        awayProfile
      );
const cornerConfidence =
  calculateCornerCardConfidence(
    cornerCardPrediction,
    "corner"
  );

const cardConfidence =
  calculateCornerCardConfidence(
    cornerCardPrediction,
    "cards"
  );
    // V76.1 - SMART API PRIORITY

let homeYellowCandidates = [];
let awayYellowCandidates = [];

let remainingApi = 0;

try {
  const usage = JSON.parse(
    localStorage.getItem(V76_API_STORAGE)
    || "null"
  );

  const today = new Date()
    .toISOString().slice(0, 10);

  remainingApi = V76_API_DAILY_LIMIT -
    (usage?.day === today
      ? Number(usage.calls || 0)
      : 0);

} catch (error) {
  remainingApi = 0;
}

if (
    expertMode && getStrategyKey() === "cards" &&
  remainingApi >= 26 &&
  !v6SearchMetrics?.guardianStop
) {
  [
    homeYellowCandidates,
    awayYellowCandidates
  ] = await Promise.all([
    buildYellowCardCandidates(
      homeTeamId,
      homeFixtures
    ),
    buildYellowCardCandidates(
      awayTeamId,
      awayFixtures
    )
  ]);
}

const yellowCardCandidates = [
  ...homeYellowCandidates.map((player) => ({
    ...player,
    teamSide: "Casa",
    teamName:
      sourceGame?.teams?.home?.name ||
      match?.home ||
      "Casa"
  })),

  ...awayYellowCandidates.map((player) => ({
    ...player,
    teamSide: "Ospite",
    teamName:
      sourceGame?.teams?.away?.name ||
      match?.away ||
      "Ospite"
  }))
]
  
.filter(player =>
  player.appearances >= 2 &&
  player.minutes >= 90 &&
  player.yellowCardScore >= 45
)
.sort((a, b) =>
  b.yellowCardScore - a.yellowCardScore
)
.slice(0, 2);

// V83 - PLAYER ADVANCED CANDIDATES
const playerAdvancedCandidates = [
  ...homeYellowCandidates.map(p => ({
    ...p,
    teamSide: "Casa"
  })),
  ...awayYellowCandidates.map(p => ({
    ...p,
    teamSide: "Ospite"
  }))
].flatMap(p =>
  (p.advancedSignals || []).map(signal => ({
    playerId: p.id,
    name: p.name,
    position: p.position,
    teamSide: p.teamSide,
    ...signal
  }))
).sort((a, b) =>
  b.frequency - a.frequency ||
  b.samples - a.samples
).slice(0, 12);
    
    let realAnomalies = buildRealAnomalies(
  homeAnomalyProfile,
  awayAnomalyProfile,
  [],
  [],
  expertMode
);
    // V81 - EXTENDED RED CARD HISTORY

async function v81RedProfile(fixtures, teamId) {

// V83 SMART API - PAUSA ESPULSIONI
const pauseRedCards = true;

if (pauseRedCards) {
  return {
    ...buildRedCardDetector({ samples: [] }),
    requestedSample: 0,
    paused: true
  };
}
  
  const samples = [];
  const budget = { used: 0, max: 4 };

  const readRed = row => {

    const value = row?.statistics?.find(
      item => item.type === "Red Cards"
    )?.value;

    if (
      value == null ||
      !["number", "string"].includes(typeof value) ||
      String(value).trim() === ""
    ) return null;

    const n = Number(value);

    return Number.isInteger(n) && n >= 0
      ? n : null;
  };

  for (const game of fixtures) {

    const id = Number(game.fixture.id);
    const home = Number(game.teams?.home?.id);
    const away = Number(game.teams?.away?.id);

    if (
      ![home, away].includes(teamId) ||
      !Number.isSafeInteger(home) || home <= 0 ||
      !Number.isSafeInteger(away) || away <= 0 ||
      home === away
    ) continue;

    try {

      const rows =
        await fetchFixtureStatistics(id, budget);

      const own = rows.find(
        r => Number(r?.team?.id) === teamId
      );

      const other = rows.find(
        r => Number(r?.team?.id) ===
          (home === teamId ? away : home)
      );

      samples.push({
        realRedFor: readRed(own),
        realRedAgainst: readRed(other)
      });

    } catch (error) {

      console.warn("Storico rossi:", id);
    }
  }

  return {
    ...buildRedCardDetector({ samples }),
    requestedSample: fixtures.length
  };
}

const [redHome, redAway] = await Promise.all([
  v81RedProfile(homeEventFixtures, homeTeamId),
  v81RedProfile(awayEventFixtures, awayTeamId)
]);

// V81.8 - RED CARD INDEPENDENT ANALYSIS
const redCardCandidate =
  redHome.sufficientData === true &&
  redAway.sufficientData === true;
let redCardLeague = null;
if (
  realAnomalies.length > 0 ||
  redCardCandidate ||
  realAnomalies.cornerTotalDiagnostic?.some(d =>
    d.home?.n >= 8 && d.away?.n >= 8
  )
) {

  try {

    const leagueSamples = await buildLeagueAnomalySamples(
      sourceGame?.league?.id,
      sourceGame?.league?.season
    );
    redCardLeague = buildRedCardDetector({
      samples: leagueSamples
    });

    realAnomalies = buildRealAnomalies(
      homeAnomalyProfile,
      awayAnomalyProfile,
      leagueSamples,
      [],
      expertMode
    );

    if (realAnomalies.some(a =>
      a.leagueConfirmed === true
    )) {

      try {

        const h2hSamples =
          await buildH2HAnomalySamples(
            homeTeamId,
            awayTeamId
          );

        realAnomalies = buildRealAnomalies(
          homeAnomalyProfile,
          awayAnomalyProfile,
          leagueSamples,
          h2hSamples,
          expertMode
        );

      } catch (error) {
        console.warn("Analisi H2H non disponibile");
      }
    }

  } catch (error) {
    console.warn("Confronto campionato non disponibile");
  }
}

    let refereeAnalysis = null;

const refereeName = sourceGame?.fixture?.referee || "";

const hasCardAnomalies = realAnomalies.some(a =>
  /cartellini|espulsioni/i.test(a.label)
);
    
// V83 - SMART REFEREE PRIORITY
if (
    expertMode && refereeName.trim() &&
  (
    hasCardAnomalies ||
    getStrategyKey() === "cards"
  ) &&
  !v6SearchMetrics?.guardianStop
) {
  

  try {

    const currentLeague = Number(sourceGame?.league?.id);
const season = sourceGame?.league?.season;

let refereeProfile = await buildRefereeAnomalyProfile(
  currentLeague,
  season,
  refereeName
);

let selectedLeague = currentLeague;

const countValid = profile =>
  (profile?.samples || []).filter(s =>
    Number.isInteger(s.realYellowFor) &&
    Number.isInteger(s.realYellowAgainst)
  ).length;

if (countValid(refereeProfile) < 8 &&
    [71, 72].includes(currentLeague)) {

  const alternateLeague =
    currentLeague === 72 ? 71 : 72;

  const alternateProfile =
    await buildRefereeAnomalyProfile(
      alternateLeague,
      season,
      refereeName
    );

  if (countValid(alternateProfile) >
      countValid(refereeProfile)) {

    refereeProfile = alternateProfile;
    selectedLeague = alternateLeague;
  }
}

refereeAnalysis =
  summarizeRefereeProfile(refereeProfile);

if (refereeAnalysis) {
  refereeAnalysis.sourceLeagueId = selectedLeague;
  refereeAnalysis.externalLeague =
    selectedLeague !== currentLeague;
    // RED CARD DETECTOR V1
  refereeAnalysis.redCardDetector =
    buildRedCardDetector(refereeProfile);
    refereeAnalysis.penaltyVar =
    refereeProfile?.penaltyVar || null;
}

  } catch (error) {
    console.warn("Analisi arbitro non disponibile");
  }
}
// V78 - PENALTY VAR TEAM CONNECTION

const [homePenaltyVar, awayPenaltyVar] =
  await Promise.all([

  buildHistoricalPenaltyVar(
  homeEventFixtures,
  homeTeamId, 30
    ).catch(error => {
      console.warn("Penalty VAR casa:", error);
      return null;
    }),

    buildHistoricalPenaltyVar(
  awayEventFixtures,
  awayTeamId, 30
    ).catch(error => {
      console.warn("Penalty VAR ospite:", error);
      return null;
    })

  ]);
    // V78 - PENALTY VAR LEAGUE BASELINE

let leaguePenaltyVar = null;

    
if (
  !homePenaltyVar?.paused &&
  !awayPenaltyVar?.paused &&
  !v6SearchMetrics?.guardianStop
) {
  

  try {

    const leagueFixtures =
      await fetchLeagueAnomalyFixtures(
        sourceGame?.league?.id,
        sourceGame?.league?.season
      );

    const excluded = new Set([
      Number(homeTeamId),
      Number(awayTeamId)
    ]);

    const comparisonFixtures =
      leagueFixtures.filter(g => {

        const ids = [
          Number(g.teams?.home?.id),
          Number(g.teams?.away?.id)
        ];

        return ids.every(id =>
          Number.isSafeInteger(id) &&
          id > 0 &&
          !excluded.has(id)
        ) && ids[0] !== ids[1];

      });

    const profile =
      await buildHistoricalPenaltyVar(
        comparisonFixtures, null, 40
      );

    leaguePenaltyVar = {

      ...profile,

      sufficientData:
        profile.sampleSize >= 25 &&
        profile.requestedSample >= 25 &&
        profile.sampleSize /
          profile.requestedSample >= 0.8
    };

  } catch (error) {
      console.warn("Penalty VAR campionato:", error);
  }
}
return {
  ...match,
  realAnomalies,
  refereeName,
  refereeAnalysis,
  // V78 - MATCH PENALTY VAR PROFILES

penaltyVarAnalysis: {
  home: homePenaltyVar,
  away: awayPenaltyVar,
  referee: refereeAnalysis?.penaltyVar || null,
league: leaguePenaltyVar
},
    // RED CARD TEAM INTELLIGENCE
  redCardAnalysis: {
    home: redHome,
away: redAway,
    league: redCardLeague,
    referee:
      refereeAnalysis?.redCardDetector || null
  },
anomalyDebug: {
  homeFound: homeAnomalyFixtures.length,
  awayFound: awayAnomalyFixtures.length,

  homeValid: homeAnomalyProfile?.sampleSize || 0,
  awayValid: awayAnomalyProfile?.sampleSize || 0,

  homeHalves: (homeAnomalyProfile?.anomalySamples || [])
    .filter(s => s.halvesFor?.corners &&
                 s.halvesAgainst?.corners).length,

  awayHalves: (awayAnomalyProfile?.anomalySamples || [])
    .filter(s => s.halvesFor?.corners &&
                 s.halvesAgainst?.corners).length
},
cornerCardPrediction,
  playerAdvancedCandidates,
     yellowCardCandidates,
       cornerCardConfidence: {
  corner: cornerConfidence,
  cards: cardConfidence
}, 

      cornerCardProfiles: {
        home: homeProfile,
        away: awayProfile
      }
    };
  } catch (error) {
    console.warn(
      "Errore analisi Corner/Card:",
      match?.home,
      match?.away,
      error
    );

    return {
  ...match,
  cornerCardPrediction: null,
  yellowCardCandidates: []
};
}}
// Scarica tutte le partite della finestra selezionata
async function fetchAllFixtures() {
  const dates = getSearchDates();

  const responses = await Promise.all(
    dates.map((date) => fetchFixturesByDate(date))
  );

  return responses.flat();
}

// Filtra solo i campionati scelti

function filterSelectedLeagues(games) {
  const selectedCodes = getSelectedLeagues();

  if (!selectedCodes.length) {
    return [];
  }

  return games.filter((game) => {
    const league = game.competition || game.league || {}; 

    if (
      game?.league?.name === "Serie A" ||
      game?.league?.name === "Serie B" ||
      game?.competition?.name === "Serie A" ||
      game?.competition?.name === "Serie B"
    ) {
      console.log("DEBUG CAMPIONATO", {
        league: game.league,
        competition: game.competition,
        country: game.country
      });
    }
    
    const leagueName = String(
      league?.name || (typeof league === "string" ? league : "")
    ).trim();

    
    const country = String(
      game.league?.country ||
      game.competition?.country?.name ||
      game.competition?.country ||
      game.country?.name ||
      game.country ||
      ""
    ).trim().toLowerCase();

    const leagueId = Number(
      game.league?.id ??
      game.competition?.id ??
      0
    );
    

    return selectedCodes.some((code) => {
      const expectedName = LEAGUE_NAMES[code];

      // V6 CORNER - Nuovi campionati europei
      const newCountry = {
        NO1: "norway",
        SE1: "sweden",
        CZ1: "czech",
        DK1: "denmark",
        BE1: "belgium"
      }[code];

          if (newCountry) {
        const leagueIds = {
          NO1: 103,
          SE1: 113,
          CZ1: 345,
          DK1: 119,
          BE1: 144
        };

        const names = {
          NO1: ["eliteserien"],
          SE1: ["allsvenskan"],
          CZ1: ["czech liga", "chance liga", "first league"],
          DK1: ["superliga", "superligaen", "3f superliga"],
          BE1: ["jupiler pro league", "pro league", "first division a"]
        };

        const apiName = String(
          game.league?.name || leagueName
        ).trim().toLowerCase();

        return leagueId === leagueIds[code] ||
          (country.includes(newCountry) &&
            names[code].includes(apiName));
          }
      
      
if (
  !["BR1", "BR2", "SA", "SERIE_B"].includes(code) &&
  leagueName !== expectedName
) return false;
      

      
if (code === "BR1") {
  return leagueId === 71 ||
    (leagueName === "Serie A" &&
     ["brazil", "brasil"].includes(country));
}

if (code === "BR2") {
  return leagueId === 72 ||
    (leagueName === "Serie B" &&
     ["brazil", "brasil"].includes(country));
}
      

if (code === "SA") {
  return leagueId === 135 ||
    (leagueName === "Serie A" &&
     ["italy", "italia"].includes(country));
}

if (code === "SERIE_B") {
  return leagueId === 136 ||
    (leagueName === "Serie B" &&
     ["italy", "italia"].includes(country));
}
      
    

      return true;
    });
  });
}

// ==========================================
// BLOCCO 4B - Normalizzazione dati partite
// ==========================================

function normalizeFixture(game) {
  return {
    raw: game,

    home:
      game.homeTeam?.name ||
      game.teams?.home?.name ||
      game.home ||
      "Casa",

    away:
      game.awayTeam?.name ||
      game.teams?.away?.name ||
      game.away ||
      "Ospite",

    league:
      game.competition?.name ||
      game.league?.name ||
      game.league ||
      "Campionato",

    date:
      game.utcDate ||
      game.fixture?.date ||
      game.date ||
      "",

    status:
      game.status ||
      game.fixture?.status?.short ||
      ""
  };
}

function normalizeFixtures(games) {
  if (!Array.isArray(games)) {
    return [];
  }

  return games.map(normalizeFixture);
}
// ==========================================
// BLOCCO 4C - Motore matematico Poisson
// ==========================================

// Fattoriale
function factorial(n) {
  if (n <= 1) return 1;

  let result = 1;

  for (let i = 2; i <= n; i++) {
    result *= i;
  }

  return result;
}

// Probabilità di segnare esattamente N gol
function poissonProbability(goals, lambda) {
  return (
    Math.exp(-lambda) *
    Math.pow(lambda, goals) /
    factorial(goals)
  );
}

// Calcolo completo delle probabilità
function calculatePoissonProbabilities(
  homeExpectedGoals,
  awayExpectedGoals
) {
  const homeLambda = Math.max(
    0.05,
    Math.min(6, safeNumber(homeExpectedGoals))
  );

  const awayLambda = Math.max(
    0.05,
    Math.min(6, safeNumber(awayExpectedGoals))
  );

  const totalLambda = homeLambda + awayLambda;

  // GG / BTTS
  const bttsProbability =
    1 -
    Math.exp(-homeLambda) -
    Math.exp(-awayLambda) +
    Math.exp(-totalLambda);

  // Under 1.5
  const under15Probability =
    Math.exp(-totalLambda) *
    (1 + totalLambda);

  // Under 2.5
  const under25Probability =
    Math.exp(-totalLambda) *
    (
      1 +
      totalLambda +
      Math.pow(totalLambda, 2) / 2
    );

  const over15Probability =
    1 - under15Probability;

  const over25Probability =
    1 - under25Probability;

  // 1X2
  let homeWin = 0;
  let draw = 0;
  let awayWin = 0;

  const MAX_GOALS = 10;

  for (let homeGoals = 0; homeGoals <= MAX_GOALS; homeGoals++) {
    const homeProbability =
      poissonProbability(homeGoals, homeLambda);

    for (let awayGoals = 0; awayGoals <= MAX_GOALS; awayGoals++) {
      const awayProbability =
        poissonProbability(awayGoals, awayLambda);

      const probability =
        homeProbability * awayProbability;

      if (homeGoals > awayGoals) {
        homeWin += probability;
      } else if (homeGoals === awayGoals) {
        draw += probability;
      } else {
        awayWin += probability;
      }
    }
  }

  const resultTotal =
    homeWin + draw + awayWin;

  if (resultTotal > 0) {
    homeWin /= resultTotal;
    draw /= resultTotal;
    awayWin /= resultTotal;
  }

  return {
    homeExpectedGoals: homeLambda,
    awayExpectedGoals: awayLambda,

    btts: clampPercent(
      bttsProbability * 100
    ),

    over15: clampPercent(
      over15Probability * 100
    ),

    over25: clampPercent(
      over25Probability * 100
    ),

    under25: clampPercent(
      under25Probability * 100
    ),

    homeWin: clampPercent(
      homeWin * 100
    ),

    draw: clampPercent(
      draw * 100
    ),

    awayWin: clampPercent(
      awayWin * 100
    )
  };
}
// ==========================================
// BLOCCO 4D - Classifica e forma squadre
// ==========================================

const standingsCache = {};
const standingsPending = {};
// Scarica la classifica del campionato
async function fetchStandings(leagueId, season) {
  const emptyStandings = {
    total: [],
    home: [],
    away: []
  };

  if (!leagueId || !season) {
    return emptyStandings;
  }

  const key = `${leagueId}-${season}`;

  if (standingsCache[key]) {
    return standingsCache[key];
  }

  if (standingsPending[key]) {
    return standingsPending[key];
  }

  standingsPending[key] = (async () => {
    try {
      const url =
        `${BACKEND}/api/football?path=/standings` +
        `&league=${leagueId}&season=${season}`;

      const response = await fetch(url, {
        cache: "no-store"
      });

      if (!response.ok) {
        console.warn(
          "Standings API errore:",
          leagueId,
          season,
          response.status
        );
        return emptyStandings;
      }

      const data = await response.json();

      const allStandings =
        Array.isArray(data.standings)
          ? data.standings
          : [];

      const total =
        allStandings.find((s) => s.type === "TOTAL")?.table ||
        allStandings[0]?.table ||
        [];

      const home =
        allStandings.find((s) => s.type === "HOME")?.table ||
        total;

      const away =
        allStandings.find((s) => s.type === "AWAY")?.table ||
        total;

      const standings = {
        total,
        home,
        away
      };

            if (total.length) {
        standingsCache[key] = standings;
      }

      return standings;

    } catch (error) {
      console.error("Errore fetchStandings:", error);
      return emptyStandings;

    } finally {
      delete standingsPending[key];
    }
  })();

  return standingsPending[key];
  }


// Converte la forma recente in valore 0-1
function calculateFormScore(form) {
  const results = String(form || "")
    .replace(/,/g, "")
    .slice(-5);

  if (!results) {
    return 0.5;
  }

  let points = 0;

  for (const result of results) {
    if (result === "W") {
      points += 3;
    } else if (result === "D") {
      points += 1;
    }
  }

  return points / (results.length * 3);
}


// Media corretta con smoothing
function smoothGoalRate(
  value,
  played,
  leagueAverage,
  priorGames = 5
) {
  return (
    safeNumber(value) +
    leagueAverage * priorGames
  ) / (
    safeNumber(played) + priorGames
  );
                           }
// ==========================================
// BLOCCO 4E - Calcolo xG Casa / Ospite
// ==========================================

// Normalizza il nome di una squadra
function normalizeTeamName(name) {
  return String(name || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}


// Trova una squadra nella classifica
function findStandingTeam(standings, team) {
  if (!Array.isArray(standings) || !team) {
    return null;
  }

  const teamId = safeNumber(team.id);
  const teamName = normalizeTeamName(team.name);

  return standings.find((row) => {
    const rowId = safeNumber(row.team?.id);
    const rowName = normalizeTeamName(row.team?.name);

    if (teamId && rowId === teamId) {
      return true;
    }

    return teamName && rowName === teamName;
  }) || null;
}


// Media gol del campionato
function calculateLeagueGoalAverage(standings) {
  let totalGoals = 0;
  let totalPlayed = 0;

  for (const row of standings) {
    totalGoals += safeNumber(
      row.goalsFor
    );

    totalPlayed += safeNumber(
      row.playedGames
    );
  }

  if (!totalPlayed) {
    return 1.35;
  }

  const average =
    totalGoals / totalPlayed;

  return Math.max(
    0.8,
    Math.min(2.2, average)
  );
}


// Calcola gli Expected Goals
async function calculateExpectedGoals(game) {

  const leagueId =
    game.league?.id;

  const season =
    game.league?.season;

  const homeTeam =
    game.teams?.home;

  const awayTeam =
    game.teams?.away;

  if (
    !leagueId ||
    !season ||
    !homeTeam ||
    !awayTeam
  ) {
    return null;
  }

  const standingsData =
  await fetchStandings(
    leagueId,
    season
  );

const totalStandings =
  standingsData?.total || [];

const homeStandings =
  standingsData?.home || totalStandings;

const awayStandings =
  standingsData?.away || totalStandings;

if (!totalStandings.length) {
  return null;
}

const homeRow =
  findStandingTeam(
    homeStandings,
    homeTeam
  ) ||
  findStandingTeam(
    totalStandings,
    homeTeam
  );

const awayRow =
  findStandingTeam(
    awayStandings,
    awayTeam
  ) ||
  findStandingTeam(
    totalStandings,
    awayTeam
  );

if (!homeRow || !awayRow) {
  return null;
}

const homeTotalRow =
  findStandingTeam(
    totalStandings,
    homeTeam
  ) || homeRow;

const awayTotalRow =
  findStandingTeam(
    totalStandings,
    awayTeam
  ) || awayRow;

const leagueAverage =
  calculateLeagueGoalAverage(
    totalStandings
  );


  // CASA
  const homePlayed =
    safeNumber(
      homeRow.playedGames
    );

  const homeGF =
    safeNumber(
      homeRow.goalsFor
    );

  const homeGA =
    safeNumber(
      homeRow.goalsAgainst
    );


  // OSPITE
  const awayPlayed =
    safeNumber(
      awayRow.playedGames
    );

  const awayGF =
    safeNumber(
      awayRow.goalsFor
    );

  const awayGA =
    safeNumber(
      awayRow.goalsAgainst
    );


  // Medie con smoothing
  const homeAttack =
    smoothGoalRate(
      homeGF,
      homePlayed,
      leagueAverage
    );

  const homeDefense =
    smoothGoalRate(
      homeGA,
      homePlayed,
      leagueAverage
    );

  const awayAttack =
    smoothGoalRate(
      awayGF,
      awayPlayed,
      leagueAverage
    );

  const awayDefense =
    smoothGoalRate(
      awayGA,
      awayPlayed,
      leagueAverage
    );


  // Forma ultime 5
  const homeForm =
    calculateFormScore(
      homeTotalRow.form
    );

  const awayForm =
    calculateFormScore(
      awayTotalRow.form
    );


  const homeFormFactor =
    0.90 + homeForm * 0.20;

  const awayFormFactor =
    0.90 + awayForm * 0.20;


  // xG stimati
  let homeExpectedGoals =
    leagueAverage *
    (homeAttack / leagueAverage) *
    (awayDefense / leagueAverage) *
    1.00 *
    homeFormFactor;

  let awayExpectedGoals =
    leagueAverage *
    (awayAttack / leagueAverage) *
    (homeDefense / leagueAverage) *
    1.00 *
    awayFormFactor;


  // Limiti di sicurezza
  homeExpectedGoals =
    Math.max(
      0.15,
      Math.min(4.5, homeExpectedGoals)
    );

  awayExpectedGoals =
    Math.max(
      0.15,
      Math.min(4.5, awayExpectedGoals)
    );


  return {
  homeExpectedGoals,
  awayExpectedGoals,
  homeForm,
  awayForm,
  leagueAverage,
  homePlayed,
  awayPlayed
};
}

// V76.1 - AUTOMATIC STORAGE RECOVERY

async function v76AutomaticStorageRecovery() {
  const info = document.createElement("div");

  info.id = "v76StorageStatus";
  info.style.padding = "10px";
  info.style.fontSize = "14px";
  info.style.color = "#fbbf24";

  resultsInfo.after(info);

  info.textContent =
    "⏳ V76.1 - Controllo memoria...";

  try {
    await openV76Database();

    await v76MigrateCache("V76_FIXTURE_STATS");
    await v76MigrateCache("V76_TEAM_HISTORY");

    if (
      localStorage.getItem("V76_FIXTURE_STATS") !== null ||
      localStorage.getItem("V76_TEAM_HISTORY") !== null
    ) {
      throw new Error("Migrazione non completata");
    }

    await window.V81History.init();

const history = loadPredictionHistory();

const backupInfo =
  document.getElementById("v6BackupInfo");

if (backupInfo) {
  backupInfo.textContent =
    "Archivio IndexedDB: " +
    history.length + " record";
}

    info.style.color = "#22c55e";

    info.textContent =
      "🟢 V76.1 - IndexedDB OK | " +
      "Migrazione OK | Storico OK: " +
      history.length + " record";

// V84 - CACHE MEMORY MONITOR
try {

  const db = await openV76Database();

  const keys = await new Promise(
    (resolve, reject) => {

      const tx = db.transaction(
        "cache", "readonly"
      );

      const request =
        tx.objectStore("cache").getAllKeys();

      request.onsuccess = () =>
        resolve(request.result);

      request.onerror = () =>
        reject(request.error);
    }
  );

  const count = prefix =>
    keys.filter(key =>
      String(key).startsWith(prefix)
    ).length;

  info.textContent +=
    " | 🧠 CACHE V84" +
    " | Statistiche: " +
    keys.filter(key =>
      String(key).startsWith(
        "V76_FIXTURE_STATS:"
      ) &&
      !String(key).endsWith(":EMPTY")
    ).length +
    " | Squadre: " +
    count("V76_TEAM_HISTORY:") +
    " | Campionati: " +
    count("V79_LEAGUE_HISTORY:") +
    " | H2H: " +
    count("V83_H2H:") +
    " | Giocatori: " +
    count("V83_FIXTURE_PLAYERS:") +
    " | Totale chiavi: " +
    keys.length;

} catch (error) {
  console.warn("Monitor cache V84:", error);
}

    
  } catch (error) {
    info.style.color = "#ef4444";

    info.textContent =
      "🔴 V76.1 - Errore memoria: " +
      error.message;

    console.warn("Storage Recovery:", error);
  }
}

v76AutomaticStorageRecovery();
// V86 - CORNER REFEREE STUDIO EXPORT

let v86CornerReport = null;

const v86CornerExportBtn =
  document.createElement("button");

v86CornerExportBtn.type = "button";

v86CornerExportBtn.textContent =
  "📺 ESPORTA CORNER & REFEREE STUDIO";

v86CornerExportBtn.style.cssText =
  "width:100%;padding:14px;" +
  "background:#b91c1c;color:white;" +
  "border:0;border-radius:10px;" +
  "font-weight:bold;margin:12px 0;";

searchBtn.after(v86CornerExportBtn);

searchBtn.addEventListener("click", () => {

  v86CornerReport = null;

  v86CornerExportBtn.textContent =
    "⏳ IN ATTESA DI ANALISI";

  // V90.16 - BACKUP SECURITY GUARDIAN

try {
  const key = "v86_studio_referee_feed_v1";
  const raw = localStorage.getItem(key);

  if (raw) {
    const old = JSON.parse(raw);
    const now = Date.now();
    const age = now - Date.parse(old.generatedAt);

    const valid =
      old.format === "V86-REFEREE" &&
      old.source === "V6 CORNER & CARDS" &&
      age >= 0 && age < 86400000 &&
      Array.isArray(old.matches) &&
      old.matches.some(m =>
        m && Date.parse(m.kickoff) > now
      );

    if (valid) {
      localStorage.setItem(key + "_backup", raw);

      if (localStorage.getItem(key + "_backup") !== raw) {
        throw new Error("Backup non verificato");
      }

      console.log("🛡️ V90.16 Backup verificato");
    }

    localStorage.removeItem(key);
  }

} catch (error) {
  console.warn("V90.16 Protezione:", error);

  v86CornerExportBtn.textContent =
    "🟠 REPORT PRECEDENTE CONSERVATO";
}

}, true);

function v86CaptureCornerReport(matches) {

  const rows = matches.flatMap(m => {

    const raw = m.raw || m;
    const fixture = raw.fixture;
    const fixtureId = Number(fixture?.id);

    if (
      !Number.isSafeInteger(fixtureId) ||
      fixtureId <= 0 ||
      !(Date.parse(fixture?.date) > Date.now()) ||
      !["NS", "TIMED", "SCHEDULED"]
        .includes(fixture?.status?.short)
    ) return [];

    return [{
      fixtureId,
      sport: "football",
      home: m.home,
      away: m.away,
      league: m.league || "",
      kickoff: fixture.date,

      refereeName: m.refereeName || null,

      redCardAnalysis:
        m.redCardAnalysis || null,

      penaltyVar:
        m.refereeAnalysis?.penaltyVar || null,

// V90 - STUDIO DISCIPLINE PROFILES
penaltyVarAnalysis: m.penaltyVarAnalysis || null,
refereePeriods: m.refereeAnalysis?.periods || null,
refereeMoreCards: m.refereeAnalysis?.moreCards || null,

      
      anomalies: (m.realAnomalies || [])
        .filter(a =>
          a.leagueConfirmed === true &&
          a.homeN >= 8 &&
          a.awayN >= 8 &&
          a.leagueN >= 25 &&
          Number.isFinite(a.frequency) &&
          a.frequency >= 75 &&
          a.frequency <= 100 &&
          a.leagueGap >= 15
        )
    }];
  });

  v86CornerReport = {
    format: "V86-REFEREE",
    source: "V6 CORNER & CARDS",
    generatedAt: new Date().toISOString(),
    matches: rows
  };
    // V86.1 - AUTOMATIC STUDIO SYNC

  try {
    localStorage.setItem(
      "v86_studio_referee_feed_v1",
      JSON.stringify(v86CornerReport)
    );

    v86CornerExportBtn.textContent =
      "🟢 STUDIO SINCRONIZZATA - ESPORTA";

    console.log(
      "V86 Auto Sync:",
      v86CornerReport.matches.length
    );

  } catch (error) {

    v86CornerExportBtn.textContent =
      "🟠 SYNC NON RIUSCITA - ESPORTA JSON";

    console.warn("V86 Auto Sync:", error);
  }
}

v86CornerExportBtn.onclick = () => {

  if (!v86CornerReport) {
    alert("Nessuna analisi disponibile.");
    return;
  }

  const age = Date.now() -
    Date.parse(v86CornerReport.generatedAt);

  if (age < 0 || age >= 86400000) {
    alert("Report scaduto.");
    return;
  }

  const payload = {
    ...v86CornerReport,
    matches: v86CornerReport.matches.filter(m =>
      Date.parse(m.kickoff) > Date.now()
    )
  };

  const blob = new Blob(
    [JSON.stringify(payload, null, 2)],
    { type: "application/json" }
  );

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = "V86-STUDIO-REFEREE.json";

  link.click();

  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);

  alert(
    "Partite esportate: " +
    payload.matches.length
  );
};
// V81.5 - SMART EVENTS RECOVERY

const v815Btn = document.createElement("button");

v815Btn.type = "button";
v815Btn.className = "scan-button";

v815Btn.textContent =
  "🔄 RECUPERA EVENTI STORICI";

v815Btn.style.cssText =
  "width:100%;padding:14px;" +
  "background:#0e7490;color:white;" +
  "border:0;border-radius:10px;" +
  "font-weight:bold;margin:12px 0;";

const v815Out = document.createElement("pre");

v815Out.style.cssText =
  "white-space:pre-wrap;color:#38bdf8;";

searchBtn.before(v815Btn, v815Out);

v815Btn.onclick = async () => {

  if (searchBtn.disabled || v6SearchMetrics) return;

  v815Btn.disabled = true;
  searchBtn.disabled = true;

  const oldBudget = penaltyVarRequests;

  penaltyVarRequests = 0;

  const metrics = {
    requests: 0,
    startedAt: performance.now()
  };

  v6SearchMetrics = metrics;

  try {

    const rows = await window.V814Backtest.load();

    const covered = row =>
      ["penaltyRate", "varRate", "varPenaltyRate"]
        .every(k =>
          [0, 1].includes(row.outcomes?.[k])
        );

    const before = rows.filter(covered).length;

    const priority = new Map();

    for (const row of rows.filter(covered)) {
      priority.set(
        row.leagueId,
        (priority.get(row.leagueId) || 0) + 1
      );
    }

    const key = "V815_EVENT_ATTEMPTS";

    const attempts =
      await v76ReadStorage(key) || {};

    // V82.0 - SERIE A EVENTS RECOVERY

const missing = rows
  .filter(row =>
    row.leagueId === 135 &&
    !covered(row) &&
    Date.now() -
      (attempts[row.fixtureId] || 0) >= 86400000
  )
  .sort((a, b) => b.kickoff - a.kickoff)
  .slice(0, 30);

    let checked = 0;

    for (const row of missing) {

      const usage = readV79Usage();

      if (
        metrics.requests >= 30 ||
        metrics.guardianStop ||
        usage.calls >= V76_API_DAILY_LIMIT ||
        Number(usage.blockedUntil || 0) > Date.now()
      ) break;

      v815Out.textContent =
        "V81.5 - Recupero " +
        (checked + 1) + "/" + missing.length;

      await fetchFixtureEvents(row.fixtureId);

      checked++;

      attempts[row.fixtureId] = Date.now();

      await v76WriteStorage(key, attempts);
    }

    const updated =
      await window.V814Backtest.load();

    const after = updated.filter(covered).length;

    v815Out.textContent = [
      "SMART EVENTS RECOVERY V81.5",
      "Partite archiviate: " + updated.length,
      "Copertura iniziale: " + before,
      "Copertura aggiornata: " + after,
      "Nuovi eventi validi: " + (after - before),
      "Partite controllate: " + checked,
      "Richieste backend: " + metrics.requests
    ].join("\n");

  } catch (error) {

    v815Out.textContent =
      "V81.5 ERRORE: " + error.message;

  } finally {

    penaltyVarRequests = oldBudget;
    v6SearchMetrics = null;

    v815Btn.disabled = false;
    searchBtn.disabled = false;

    renderV79ApiInfo();
  }
};
// V81.6 - SMART RED CARD RECOVERY

const v816Btn = document.createElement("button");

v816Btn.type = "button";

v816Btn.textContent =
  "🟥 RECUPERA STORICO ESPULSIONI";

v816Btn.style.cssText =
  "width:100%;padding:14px;" +
  "background:#b91c1c;color:white;" +
  "border:0;border-radius:10px;" +
  "font-weight:bold;margin:12px 0;";

const v816Out = document.createElement("pre");

v816Out.style.cssText =
  "white-space:pre-wrap;color:#38bdf8;";

v815Out.after(v816Btn, v816Out);

v816Btn.onclick = async () => {

  if (searchBtn.disabled || v6SearchMetrics) return;

  v816Btn.disabled = true;
  v815Btn.disabled = true;
  searchBtn.disabled = true;

  const metrics = {
    requests: 0,
    startedAt: performance.now()
  };

  v6SearchMetrics = metrics;

  try {

    const rows = await window.V814Backtest.load();

    const covered = row =>
      [0, 1].includes(row.outcomes?.redRate);

    const before = rows.filter(covered).length;

    const priority = new Map();

    for (const row of rows.filter(covered)) {
      priority.set(
        row.leagueId,
        (priority.get(row.leagueId) || 0) + 1
      );
    }

    const key = "V816_RED_ATTEMPTS";

    const attempts =
      await v76ReadStorage(key) || {};

    // V82.3 - SKIP ALREADY ARCHIVED RED STATS

const missing = rows
  .filter(row =>
    row.leagueId === 135 &&
    !covered(row) &&
    (!row.redDiagnostic ||
      row.redDiagnostic.startsWith(
        "Statistiche non archiviate"
      )) &&
    Date.now() -
      (attempts[row.fixtureId] || 0) >= 86400000
  )
  .sort((a, b) => b.kickoff - a.kickoff)
  .slice(0, 30);

    const budget = { used: 0, max: 30 };

    let checked = 0;

    for (const row of missing) {

      const usage = readV79Usage();

      if (
        metrics.requests >= 30 ||
        metrics.guardianStop ||
        usage.calls >= V76_API_DAILY_LIMIT - 40 ||
        Number(usage.blockedUntil || 0) > Date.now()
      ) break;

      v816Out.textContent =
        "V81.6 - Recupero " +
        (checked + 1) + "/" + missing.length;

      await fetchFixtureStatistics(
        row.fixtureId, budget
      );

      checked++;

      attempts[row.fixtureId] = Date.now();

      await v76WriteStorage(key, attempts);
    }

    const updated =
      await window.V814Backtest.load();

    const after = updated.filter(covered).length;

    v816Out.textContent = [
      "SMART RED CARD RECOVERY V81.6",
      "Partite archiviate: " + updated.length,
      "Copertura iniziale: " + before,
      "Copertura aggiornata: " + after,
      "Nuovi dati validi: " + (after - before),
      "Partite controllate: " + checked,
      "Richieste backend: " + metrics.requests
    ].join("\n");

  } catch (error) {

    v816Out.textContent =
      "V81.6 ERRORE: " + error.message;

  } finally {

    v6SearchMetrics = null;

    v816Btn.disabled = false;
    v815Btn.disabled = false;
    searchBtn.disabled = false;

    renderV79ApiInfo();
  }
};
// V81.9 - TARGETED LEAGUE HISTORY

const v819Btn = document.createElement("button");

v819Btn.type = "button";
v819Btn.className = "scan-button";

v819Btn.textContent =
  "📚 RECUPERA CALENDARIO SERIE A";

v819Btn.style.cssText =
  "width:100%;padding:14px;" +
  "background:#1d4ed8;color:white;" +
  "border:0;border-radius:10px;" +
  "font-weight:bold;margin:12px 0;";

const v819Out = document.createElement("pre");

v819Out.style.cssText =
  "white-space:pre-wrap;color:#38bdf8;";

searchBtn.before(v819Btn, v819Out);

v819Btn.onclick = async () => {

  if (searchBtn.disabled || v6SearchMetrics) return;

  const buttons = [
    searchBtn, v815Btn, v816Btn, v819Btn
  ];

  const states = buttons.map(b => b.disabled);

  buttons.forEach(b => b.disabled = true);

  const metrics = {
    requests: 0,
    startedAt: performance.now()
  };

  v6SearchMetrics = metrics;

  try {

    const before =
      (await window.V814Backtest.load())
        .filter(r => r.leagueId === 135).length;

    const lines = [
      "SERIE A - SMART HISTORY V81.9",
      "Archivio iniziale: " + before
    ];

    for (const season of [2025, 2026]) {

      const usage = readV79Usage();

      if (
        metrics.guardianStop ||
        metrics.requests >= 2 ||
        usage.calls >= V76_API_DAILY_LIMIT - 40 ||
        Number(usage.blockedUntil || 0) > Date.now()
      ) {
        lines.push("Recupero sospeso: API Guardian");
        break;
      }

      v819Out.textContent =
        "Recupero Serie A " + season + "...";

      const games =
        await fetchLeagueAnomalyFixtures(135, season);

      lines.push(
        "Stagione " + season + ": " +
        games.length +
        (games.length
          ? " partite concluse"
          : " - dati non disponibili")
      );
    }

    const after =
      (await window.V814Backtest.load())
        .filter(r => r.leagueId === 135).length;

    lines.push(
      "Archivio finale: " + after,
      "Nuove partite: " + (after - before),
      "Richieste backend: " + metrics.requests,
      "Eventi e statistiche da recuperare separatamente."
    );

    v819Out.textContent = lines.join("\n");

  } catch (error) {

    v819Out.textContent =
      "V81.9: " + error.message;

  } finally {

    v6SearchMetrics = null;

    buttons.forEach((b, i) =>
      b.disabled = states[i]
    );

    renderV79ApiInfo();
  }
};
// V82.4 - BATCH API TEST

const v824Btn = document.createElement("button");

v824Btn.type = "button";
v824Btn.textContent =
  "TEST RECUPERO MULTIPLO SERIE A";

v824Btn.style.cssText =
  "width:100%;padding:14px;" +
  "background:#1d4ed8;color:white;" +
  "border:0;border-radius:10px;margin:12px 0;";

const v824Out = document.createElement("pre");

v824Out.style.cssText =
  "white-space:pre-wrap;color:#38bdf8;";

searchBtn.before(v824Btn, v824Out);

v824Btn.onclick = async () => {

  if (searchBtn.disabled || v6SearchMetrics) return;

  const buttons = [
    searchBtn, v815Btn, v816Btn,
    v819Btn, v824Btn
  ];

  const states = buttons.map(b => b.disabled);

  buttons.forEach(b => b.disabled = true);

  const metrics = {
    requests: 0,
    startedAt: performance.now()
  };

  v6SearchMetrics = metrics;

  try {

    const rows = await window.V814Backtest.load();

    const ids = rows.filter(r =>
      r.leagueId === 135 &&
      ![0,1].includes(r.outcomes?.penaltyRate)
    ).sort((a,b) => b.kickoff-a.kickoff)
      .slice(0,5).map(r => r.fixtureId);

    if (!ids.length)
      throw new Error("Nessuna partita da testare");

    v824Out.textContent = "Test in corso...";

    const response = await fetch(BACKEND +
      "/api/football?path=%2Ffixtures&ids=" +
      encodeURIComponent(ids.join("-")),
      {cache:"no-store"});

    if (!response.ok)
      throw new Error("HTTP " + response.status);

    const raw = await response.json();

    const body =
      raw?.data?.response ? raw.data : raw;

    if (Object.keys(body?.errors || {}).length)
      throw new Error(JSON.stringify(body.errors));

    if (!Array.isArray(body?.response))
      throw new Error("Formato risposta non riconosciuto");

    const games = new Map(body.response.filter(g =>
      ids.includes(Number(g?.fixture?.id)) &&
      Number(g?.league?.id) === 135 &&
      g?.fixture?.status?.short === "FT"
    ).map(g => [Number(g.fixture.id),g]));

    const lines = [
      "TEST BATCH V82.4",
      "Partite richieste: " + ids.length,
      "Partite corrispondenti: " + games.size,

      "Con eventi: " + [...games.values()].filter(g =>
        Array.isArray(g.events) &&
        g.events.length > 0).length,

      "Con statistiche: " + [...games.values()].filter(g =>
        Array.isArray(g.statistics) &&
        g.statistics.length >= 2).length,

      "Nessuna modifica allo storico"
    ];

    v824Out.textContent = lines.join("\n");

  } catch (e) {

    v824Out.textContent = "TEST BATCH: " + e.message;

  } finally {

    v824Out.textContent +=
      "\nRichieste backend: " + metrics.requests;

    v6SearchMetrics = null;

    buttons.forEach((b,i) =>
      b.disabled = states[i]);

    renderV79ApiInfo();
  }
};
// V85.1 - CORNER TOTAL EXPERT UI

function renderCornerTotalDiagnosticV851(matches) {

  const fmt = s => s?.n
    ? Math.round(100 * s.rate) + "% (" +
      s.hits + "/" + s.n + ")"
    : "N/D (0)";

  const cards = matches.map(m => {

    const rows =
      m.realAnomalies?.cornerTotalDiagnostic || [];

    const shown = new Set(
      (m.realAnomalies || [])
        .filter(a =>
          a.leagueConfirmed === true &&
          a.leagueN >= 25 &&
          a.homeN >= 8 &&
          a.awayN >= 8 &&
          a.frequency >= 75 &&
          a.leagueGap >= 15
        )
        .map(a => a.label)
    );

    return `
      <details class="market-box">

        <summary>
          ${escapeHtml(m.home)} -
          ${escapeHtml(m.away)}
        </summary>
<p style="font-size:13px;color:#94a3b8;">
  Storico casa:
  ${m.anomalyDebug?.homeFound ?? "N/D"} trovate,
  ${rows[0]?.home?.n ?? "N/D"} valide corner
  <br>
  Storico ospite:
  ${m.anomalyDebug?.awayFound ?? "N/D"} trovate,
  ${rows[0]?.away?.n ?? "N/D"} valide corner
  <br>
  Campionato indipendente:
  ${rows[0]?.league?.n ?? "N/D"} valide corner
</p>
        ${(() => {
          const s = m.realAnomalies?.cornerTotalSummary;
          if (!s) return "";

          const avg = v => Number.isFinite(v)
            ? v.toFixed(1) : "N/D";

          const team = (label, x) => `
            <p>
              <strong>${label} (${x?.n ?? 0})</strong><br>
              Fatti: ${avg(x?.for)} | Subiti: ${avg(x?.against)}<br>
              Totali: ${avg(x?.total)}<br>
              Ultime 5 valide: ${avg(x?.last5?.total)}
              (n=${x?.last5?.n ?? 0})<br>
              Ultime 10 valide: ${avg(x?.last10?.total)}
              (n=${x?.last10?.n ?? 0})
            </p>`;

          return `
            <div style="padding:10px;border:1px solid #334155;
                 border-radius:12px;margin:10px 0;">
              <strong style="color:#38bdf8;">
                📊 MEDIE CORNER FT V85.4
              </strong>
              ${team("Casa", s.home)}
              ${team("Ospite", s.away)}
              <p>Campionato: ${avg(s.league?.total)}
                 (n=${s.league?.n ?? 0})<br>
                 Scontri diretti: ${avg(s.h2h?.total)}
                 (n=${s.h2h?.n ?? 0})</p>
              <small>Medie storiche, non previsioni.</small>
            </div>`;
        })()}
        ${rows.length ? rows.map(d => {

          const label =
            "Corner Totali FT " +
            d.direction + " " + d.line;

          const passed =
            d.reason === "Criteri storici superati";

          return `
            <div style="
              padding:10px;
              border-bottom:1px solid #334155;
            ">

              <strong>
                ${d.direction} ${d.line}
              </strong>

              <br>

              Casa: ${fmt(d.home)}
              | Ospite: ${fmt(d.away)}

              <br>

              Campionato: ${fmt(d.league)}

              <br>
              <small style="display:block;color:#94a3b8;margin:6px 0;">
                <strong>Ultime 5 valide</strong><br>
                Casa: ${fmt(d.homeLast5)} | Ospite: ${fmt(d.awayLast5)}<br>
                <strong>Ultime 10 valide</strong><br>
                Casa: ${fmt(d.homeLast10)} | Ospite: ${fmt(d.awayLast10)}<br>
                Scontri diretti: ${fmt(d.h2h)}
              </small>
              Scostamento:
              ${d.gap === null
                ? "N/D"
                : d.gap.toFixed(1) + " punti"}

              <br>

              <span style="
                color:${passed
                  ? "#22c55e" : "#eab308"};
              ">
                ${escapeHtml(d.reason)}
              </span>

              <br>

              <small>
                ${shown.has(label)
                  ? "Presente nello scanner"
                  : passed
                    ? "Solo diagnostica; non selezionato dallo scanner"
                    : "Non selezionato"}
              </small>

            </div>`;

        }).join("") :
          "<p>Diagnostica non disponibile per questa partita.</p>"}

      </details>`;

  }).join("");

  return `
    <details class="market-box">

      <summary style="
        color:#38bdf8;
        font-weight:bold;
      ">
        🚩 CORNER TOTAL EXPERT V85.1
      </summary>

      <p>Over e Under FT: tutte le 12 soglie/direzioni.</p>

      ${cards || "<p>Nessuna partita analizzata.</p>"}

      <small>
        Solo studio: frequenze storiche,
        non probabilità validate.
        La soglia 12.5 è solo diagnostica.
      </small>

    </details>`;
}
// V85.6 - CORNER TOTAL BACKTESTING
async function renderCornerTotalBacktestV856() {
  try {
    const archive = await window.V813Events.read();
    const unique = new Map();

    for (const x of archive) {
      if (
        x?.model !== "V856-CORNER-FT" ||
        x.source !== "corner-total-diagnostic" ||
        !Number.isSafeInteger(x.fixtureId) ||
        x.fixtureId <= 0 ||
        !(Date.parse(x.createdAt) < Date.parse(x.date)) ||
        !Array.isArray(x.diagnostics) ||
        x.diagnostics.length !== 12
      ) continue;

      const old = unique.get(x.fixtureId);
      if (!old || Date.parse(x.createdAt) <
          Date.parse(old.createdAt)) {
        unique.set(x.fixtureId, x);
      }
    }

    const rows = [...unique.values()];
    const settled = rows.filter(x =>
      x.status === "settled" &&
      x.resultSource === "V85-verified-corner-history" &&
      Number.isInteger(x.result) && x.result >= 0 &&
      Date.parse(x.settledAt) > Date.parse(x.date) &&
      Date.parse(x.settledAt) <= Date.now()
    );

    const pending = rows.filter(x =>
      x.status === "pending"
    ).length;

    const score = data => {
      const n = data.length;
      const hits = data.filter(x => x.hit).length;
      return n
        ? Math.round(100 * hits / n) + "% (" +
          hits + "/" + n + ")"
        : "N/D (0)";
    };

    const cards = [];
    for (const line of [7.5, 8.5, 9.5, 10.5, 11.5, 12.5]) {
      for (const direction of ["Over", "Under"]) {
        const data = settled.flatMap(x => {
          const d = x.diagnostics.find(d =>
            d.line === line && d.direction === direction
          );

          if (!d) return [];

          return [{
            d,
            hit: direction === "Over"
              ? x.result > line : x.result < line
          }];
        });

        const passed = data.filter(x =>
          x.d.reason === "Criteri storici superati"
        );

        const recent = data.filter(x =>
          x.d.homeLast5?.n === 5 &&
          x.d.awayLast5?.n === 5 &&
          x.d.homeLast5.hits >= 4 &&
          x.d.awayLast5.hits >= 4
        );

        cards.push(`
          <div style="padding:8px;border-top:1px solid #334155;">
            <strong>${direction} ${line}</strong><br>
            Tutte: ${score(data)}<br>
            Criteri diagnostici: ${score(passed)}<br>
            Forma recente: ${score(recent)}
          </div>`);
      }
    }

    return `
      <details class="market-box">
        <summary style="color:#38bdf8;font-weight:bold;">
          📊 CORNER TOTAL BACKTESTING V85.6
        </summary>
        <p>Partite archiviate: ${rows.length}<br>
           Esiti verificati: ${settled.length}<br>
           In attesa: ${pending}</p>
        ${cards.join("")}
        <small>
          Criteri diagnostici: regole storiche V85.5.
          Forma recente: almeno 4/5 per entrambe.
          Gruppi di studio anche sovrapposti.
          Percentuali osservate, non probabilita validate.
        </small>
      </details>`;
  } catch (error) {
    console.warn("Backtesting Corner FT:", error);
    return '<p>Archivio Corner FT non leggibile.</p>';
  }
}
// V87.2 - AREA TECNICA COMPATTA
function mountV87TechnicalControls() {
  if (document.getElementById("v87TechnicalControls")) return;

  const panel = document.createElement("details");
  panel.id = "v87TechnicalControls";
  panel.className = "market-box";
  panel.style.marginTop = "16px";

  const heading = document.createElement("summary");
  heading.textContent = "⚙️ Area tecnica";
  panel.append(heading);

  const items = [
    document.getElementById("v6BackupExport")?.parentElement,
    document.getElementById("v6BackupImport")?.parentElement,
    document.getElementById("v76StorageStatus"),
    document.getElementById("v79ApiInfo"),
    v815Btn, v815Out,
    v816Btn, v816Out,
    v819Btn, v819Out,
    v824Btn, v824Out,
    document.getElementById("v814BacktestPanel"),
    v86CornerExportBtn
  ];

  for (const item of items) {
    if (item) panel.append(item);
  }

  resultsContainer.after(panel);

  const title = resultsInfo.previousElementSibling;
  if (title?.tagName === "H2") title.textContent = "Risultati";

  for (const value of ["PL", "CH", "SC1"]) {
    const flag = document.querySelector(
      '.v87-leagues input[value="' + value + '"] + span'
    );
    if (flag) flag.textContent = "🇬🇧";
  }
}

if (document.readyState === "loading") {
  document.addEventListener(
    "DOMContentLoaded", mountV87TechnicalControls,
    { once: true }
  );
} else {
  mountV87TechnicalControls();
}
// V87.3 - MERCATI VISIBILI DA 70%
function v87CornerPublicMarkets(match) {
  const p = match.cornerCardPrediction;
  const markets = new Map();

  function add(type, title, direction, line, percent,
               source, confidence = null) {
    if (
      !Number.isFinite(line) ||
      !Number.isFinite(percent) ||
      percent < 70 || percent > 100 ||
      !["Over", "Under"].includes(direction)
    ) return;

    const key = [type, direction, line].join("|");

    if (!markets.has(key)) {
      markets.set(key, {
        type, direction, line, percent,
        label: title + " " + direction + " " + line,
        source, confidence
      });
    }
  }

  const titles = {
    corner: "Corner totali",
    "corner-1t": "Corner 1° tempo",
    cards: "Cartellini totali",
    "cards-home": "Cartellini " + match.home,
    "cards-away": "Cartellini " + match.away
  };

  if (p?.sampleSize >= 8) {
    const models = [
      ["corner", p.corners?.markets?.markets],
      ["cards", p.yellowCards?.markets?.markets],
      ["cards-home", p.yellowCards?.homeMarkets?.markets],
      ["cards-away", p.yellowCards?.awayMarkets?.markets]
    ];

    for (const [type, list] of models) {
      const confidence = type === "corner" || type === "cards"
        ? match.cornerCardConfidence?.[type]
        : calculateCornerCardConfidence(p, type);

      for (const m of list || []) {
        add(type, titles[type], "Over",
            m.line, m.percent, "stima", confidence);
      }
    }
  }

  const history = [
    ["corner", match.realAnomalies?.cornerTotalDiagnostic],
    ["corner-1t", match.realAnomalies?.cornerFirstHalfDiagnostic]
  ];

  for (const [type, list] of history) {
    for (const d of list || []) {
      if (!(d.home?.n >= 8 && d.away?.n >= 8)) continue;

      const percent = Math.floor(
        100 * Math.min(d.home.rate, d.away.rate) + 1e-8
      );

      add(type, titles[type], d.direction,
          d.line, percent, "storico");
    }
  }

  for (const a of match.realAnomalies || []) {
    const m = String(a.label || "").match(
      /^Cartellini gialli (Totali|Casa|Ospite) FT (Over|Under) (\d+(?:\.\d+)?)$/
    );

    if (!m || !(a.homeN >= 8 && a.awayN >= 8)) continue;

    const type = {
      Totali: "cards",
      Casa: "cards-home",
      Ospite: "cards-away"
    }[m[1]];

    add(type, titles[type], m[2], Number(m[3]),
        a.frequency, "storico");
  }

  const order = Object.keys(titles);

  return [...markets.values()].sort((a, b) =>
    order.indexOf(a.type) - order.indexOf(b.type) ||
    b.percent - a.percent || a.line - b.line
  );
}
// V87.4 - CONTROLLO STATISTICO CONDIVISO
function v83WilsonLower(hits, total) {
  if (!Number.isInteger(hits) ||
      !Number.isInteger(total) ||
      total <= 0 || hits < 0 || hits > total) return 0;

  const z = 1.96;
  const p = hits / total;
  const z2 = z * z;
  const denominator = 1 + z2 / total;
  const center = p + z2 / (2 * total);
  const margin = z * Math.sqrt(
    p * (1 - p) / total + z2 / (4 * total * total)
  );

  return Math.max(0, Math.min(1,
    (center - margin) / denominator
  ));
}

// V87.4 - RISULTATI CLEAN EDITION
function renderV87CornerClean(matches) {
  const approved = [];
  const proposed = [];
  const seen = new Set();
  const validated = window.v87ValidatedCorner || new Set();

  const flags = {
    Italy: "🇮🇹", England: "🇬🇧", Scotland: "🇬🇧",
    Spain: "🇪🇸", Germany: "🇩🇪", France: "🇫🇷",
    Netherlands: "🇳🇱", Portugal: "🇵🇹", Turkey: "🇹🇷",
    Brazil: "🇧🇷", Norway: "🇳🇴", Sweden: "🇸🇪",
    "Czech Republic": "🇨🇿", Denmark: "🇩🇰", Belgium: "🇧🇪"
  };

  function card(m, items, green) {
    const raw = m.raw || m;
    const color = green ? "#22c55e" : "#fbbf24";

    return `
      <article class="match-card" style="margin-top:8px;">
        <small style="color:#94a3b8;">
          ${flags[raw.league?.country] || "🏆"}
          ${escapeHtml(m.league || "")}
          · ${escapeHtml(formatMatchDate(raw.fixture?.date || m.date))}
        </small>

        <div class="teams" style="margin:8px 0;">
          ${escapeHtml(m.home)} – ${escapeHtml(m.away)}
        </div>

        ${items.map(x => `
          <div style="display:flex;align-items:center;
             justify-content:space-between;gap:8px;
             padding:8px 0;border-top:1px solid #334155;">
            <div>
              ${escapeHtml(x.label)}
              <small style="display:block;color:#94a3b8;">
                ${x.source === "stima" ? "Stima" : "Frequenza storica"}
              </small>
            </div>
            <strong style="color:${color};font-size:20px;">
              ${Math.floor(x.percent)}%
            </strong>
          </div>`).join("")}
      </article>`;
  }

  for (const m of matches || []) {
    const raw = m.raw || m;
    const id = Number(raw.fixture?.id);

    if (
      !Number.isSafeInteger(id) || id <= 0 || seen.has(id) ||
      !(Date.parse(raw.fixture?.date) > Date.now()) ||
      !["NS", "TIMED", "SCHEDULED"].includes(raw.fixture?.status?.short)
    ) continue;

    seen.add(id);
    const yes = [];
    const study = [];

    for (const x of v87CornerPublicMarkets(m)) {
      const key = [id, x.type, x.line, x.percent].join("|");

      let ok = false;

      if (
        x.source === "stima" && x.direction === "Over" &&
        validated.has(key)
      ) {
        try {
          ok = evaluateAntiFalseTop(
            x.type, x.line, x.percent,
            x.confidence, m.league || ""
          ).isTop === true;
        } catch (error) {
          console.warn("Controllo V87:", error);
        }
      }

      (ok ? yes : study).push(x);
    }

    if (yes.length) approved.push(card(m, yes, true));
    if (study.length) proposed.push(card(m, study, false));
  }

  return `
    <div style="grid-column:1/-1;">
      <div class="market-box" style="border-color:#22c55e;">
        <strong style="color:#22c55e;">
          🟢 APPROVATE DAL SISTEMA (${approved.length})
        </strong>
        ${approved.join("") ||
          "<p>Nessun segnale supera tutti i controlli.</p>"}
        <small>Controlli statistici, non garanzia di esito.</small>
      </div>

      <h3>Partite proposte (${proposed.length})</h3>

      <small style="color:#94a3b8;">
        Da studiare · Frequenze e stime ≥70%
      </small>

      ${proposed.join("") ||
        "<p>Nessun mercato disponibile con i criteri richiesti.</p>"}
    </div>`;
        }
