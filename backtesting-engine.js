(function () {
  "use strict";

  const markets = [
    "redRate",
    "penaltyRate",
    "varRate",
    "varPenaltyRate"
  ];

  const DAY = 86400000;

  function known(row, key) {

    return [0, 1].includes(
      row.outcomes?.[key]
    );
  }

  function profile(list, key, min) {

    const valid = list.filter(
      x => known(x, key)
    );

    if (
      valid.length < min ||
      valid.length / list.length < 0.8
    ) return null;

    return {

      n: valid.length,

      rate: 100 * valid.reduce(
        (sum, x) => sum + x.outcomes[key],
        0
      ) / valid.length

    };
  }

  function run(input) {

    const unique = new Map();

    for (const x of input || []) {

      if (
        !Number.isSafeInteger(x?.fixtureId) ||
        x.fixtureId <= 0 ||
        !Number.isSafeInteger(x.leagueId) ||
        x.leagueId <= 0 ||
        !Number.isSafeInteger(x.homeId) ||
        x.homeId <= 0 ||
        !Number.isSafeInteger(x.awayId) ||
        x.awayId <= 0 ||
        x.homeId === x.awayId ||
        !Number.isFinite(x.kickoff) ||
        x.kickoff >= Date.now()
      ) continue;

      if (!unique.has(x.fixtureId)) {
        unique.set(x.fixtureId, x);
      }
    }

    const groups = new Map();

    for (const x of unique.values()) {

      if (!groups.has(x.leagueId)) {
        groups.set(x.leagueId, []);
      }

      groups.get(x.leagueId).push(x);
    }

    const stats = Object.fromEntries(

      markets.map(key => [key, {

        eligible: 0,
        signals: 0,

        hit: 0,
        miss: 0,
        unknown: 0,

        baselineSum: 0

      }])
    );

    let testMatches = 0;

    for (const list of groups.values()) {

      list.sort(
        (a,b) => a.kickoff - b.kickoff
      );

      const split =
        Math.floor(list.length * 0.7);

      if (
        split < 1 ||
        split >= list.length
      ) continue;

      const cutoff = list[split].kickoff;

      for (const target of list) {

        if (target.kickoff < cutoff) {
          continue;
        }

        testMatches++;

        const past = list.filter(x =>
          x.kickoff <= target.kickoff - DAY
        ).reverse();

        const home = past.filter(x =>
          x.homeId === target.homeId
        ).slice(0,30);

        const away = past.filter(x =>
          x.awayId === target.awayId
        ).slice(0,30);

        const baseline = past.filter(x =>

          ![target.homeId, target.awayId]
            .includes(x.homeId) &&

          ![target.homeId, target.awayId]
            .includes(x.awayId)

        ).slice(0,40);

        const signals = [];

        for (const key of markets) {

          const h = profile(home, key, 8);
          const a = profile(away, key, 8);
          const l = profile(baseline, key, 25);

          if (!h || !a || !l) continue;

          stats[key].eligible++;

          const rate =
            Math.min(h.rate, a.rate);

          const gap = rate - l.rate;

          if (gap >= 15 && rate > 0) {

            signals.push({
              key,
              rate,
              gap,
              base: l.rate
            });
          }
        }

        const red = signals.find(
          x => x.key === "redRate"
        );

        const event = signals.filter(
          x => x.key !== "redRate"
        ).sort((a,b) =>
          b.gap - a.gap ||
          b.rate - a.rate
        )[0];

        for (const signal of [red, event]) {

          if (!signal) continue;

          const s = stats[signal.key];

          s.signals++;

          if (!known(target, signal.key)) {

            s.unknown++;

            continue;
          }

          if (
            target.outcomes[signal.key] === 1
          ) {

            s.hit++;

          } else {

            s.miss++;
          }

          s.baselineSum += signal.base;
        }
      }
    }

    for (const s of Object.values(stats)) {

      s.verified = s.hit + s.miss;

      s.rate = s.verified
        ? 100 * s.hit / s.verified
        : null;

      s.baseline = s.verified
        ? s.baselineSum / s.verified
        : null;

      s.lift = s.verified
        ? s.rate - s.baseline
        : null;
    }

    return {

      fixtures: unique.size,

      leagues: groups.size,

      testMatches,

      markets: stats

    };
  }

  window.V814Backtest = {
    run
  };

})();
// V81.4 - READ ONLY HISTORICAL DATA

window.V814Backtest.load = async function () {

  const db = await openV76Database();

  const fixtures = new Map();

  function scan(prefix, visit) {

    return new Promise((resolve, reject) => {

      const tx = db.transaction(
        "cache", "readonly"
      );

      const range = IDBKeyRange.bound(
        prefix, prefix + "\uffff"
      );

      const req = tx.objectStore("cache")
        .openCursor(range);

      let failure;

      tx.oncomplete = () => resolve();

      tx.onerror = tx.onabort = () =>
        reject(
          failure ||
          tx.error ||
          new Error("Lettura storico fallita")
        );

      req.onsuccess = () => {

        const c = req.result;

        if (!c) return;

        try {

          visit(c.value, String(c.key));

          c.continue();

        } catch (error) {

          failure = error;

          tx.abort();
        }
      };
    });
  }

  function addGames(saved) {

    if (!Array.isArray(saved?.fixtures)) {
      return;
    }

    for (const g of saved.fixtures) {

      const fixtureId =
        Number(g?.fixture?.id);

      const leagueId =
        Number(g?.league?.id);

      const homeId =
        Number(g?.teams?.home?.id);

      const awayId =
        Number(g?.teams?.away?.id);

      const kickoff =
        Date.parse(g?.fixture?.date);

      if (
        g?.fixture?.status?.short !== "FT" ||

        ![fixtureId, leagueId, homeId, awayId]
          .every(n =>
            Number.isSafeInteger(n) && n > 0
          ) ||

        homeId === awayId ||
        !Number.isFinite(kickoff) ||
        kickoff + 10800000 > Date.now() ||
        fixtures.has(fixtureId)
      ) continue;

      fixtures.set(fixtureId, {

        fixtureId,
        leagueId,
        homeId,
        awayId,
        kickoff,

        outcomes: {}

      });
    }
  }

  await scan(
    "V79_LEAGUE_HISTORY:", addGames
  );

  await scan(
    "V76_PREVIOUS_SEASON:", addGames
  );
// V81.4.1 - TEAM HISTORY RECOVERY

await scan(
  "V76_TEAM_HISTORY:", addGames
);
  function getFixture(saved, key) {

    const id =
      Number(key.split(":").pop());

    const row = fixtures.get(id);

    if (
      !row ||
      !Number.isFinite(saved?.savedAt) ||
      saved.savedAt < row.kickoff + 10800000
    ) {
      return null;
    }

    return row;
  }

  await scan(
    "V76_FIXTURE_STATS:", (saved, key) => {

    const row = getFixture(saved, key);
// V82.1 - RED DATA DIAGNOSTIC

const target = fixtures.get(
  Number(key.split(":").pop())
);

if (target) {

  if (!row) {

    target.redDiagnostic =
      "Salvataggio non valido o anticipato";

  } else if (!Array.isArray(saved.rows)) {

    target.redDiagnostic =
      "Formato statistiche non valido";

  } else {

    const teams = [row.homeId, row.awayId]
      .map(id => saved.rows.find(
        x => Number(x?.team?.id) === id
      ));

    const cards = teams.map(t =>
      Array.isArray(t?.statistics)
        ? t.statistics.find(
            s => s?.type === "Red Cards"
          )
        : undefined
    );

    target.redDiagnostic =
      teams.some(t => !t)
        ? "Squadra mancante"
        : cards.some(c => !c)
          ? "Campo Red Cards assente"
          : cards.some(c =>
              c.value == null ||
              String(c.value).trim() === ""
            )
            ? "Campo Red Cards nullo o vuoto"
            : "Valore Red Cards non valido";
  }
}
    if (
      !row ||
      !Array.isArray(saved.rows)
    ) return;

    const values = [
      row.homeId,
      row.awayId
    ].map(id => {

      const team = saved.rows.find(
        x => Number(x?.team?.id) === id
      );

      const value = team?.statistics?.find(
        x => x.type === "Red Cards"
      )?.value;

      if (
        value == null ||
        !["number","string"].includes(typeof value) ||
        String(value).trim() === ""
      ) return NaN;

      return Number(value);
    });

    if (values.every(n =>
      Number.isInteger(n) && n >= 0
    )) {

      row.outcomes.redRate = Number(
        values.some(n => n > 0)
      );
    }
  });

  await scan(
    "V78_FIXTURE_EVENTS:", (saved, key) => {

    const row = getFixture(saved, key);

    const events = saved?.events;

    if (
      !row ||
      !Array.isArray(events) ||
      !events.length ||

      !events.every(e =>
        e &&
        typeof e.type === "string" &&
        typeof e.detail === "string" &&
        e.time &&
        typeof e.time === "object"
      )

    ) return;
// V82.2 - RED CARD EVENT CROSSCHECK

if (
  row.leagueId === 135 &&
  ![0, 1].includes(row.outcomes?.redRate)
) {

  const hasRed = events.some(e =>
    e.type.trim().toLowerCase() === "card" &&

    ["red card", "second yellow card", "second yellow"]
      .includes(e.detail.trim().toLowerCase()) &&

    [row.homeId, row.awayId]
      .includes(Number(e.team?.id))
  );

  const reason = row.redDiagnostic ||
    "Statistiche non archiviate";

  row.redDiagnostic = reason +
    (hasRed
      ? " | Rosso negli eventi"
      : " | Nessun rosso identificato negli eventi");
}
    const parsed =
      parsePenaltyVarEvents(events);

    if (!parsed) return;

    row.outcomes.penaltyRate = Number(
      parsed.penaltyScored +
      parsed.penaltyMissed > 0
    );

    row.outcomes.varRate = Number(
      parsed.varEvents > 0
    );

    row.outcomes.varPenaltyRate = Number(
      parsed.varPenaltyConfirmed > 0
    );

  });

  return [...fixtures.values()];

};
// V81.4 - BACKTESTING DASHBOARD

(function () {

  const engine = window.V814Backtest;

  function pct(n) {

    return Number.isFinite(n)
      ? n.toFixed(1) + "%"
      : "N/D";
  }

  function render(report, rows) {

    const labels = [
      ["redRate", "🟥 Espulsioni"],
      ["penaltyRate", "⚽ Rigori battuti"],
      ["varRate", "📺 Eventi VAR"],
      ["varPenaltyRate", "⚽ Rigori confermati VAR"]
    ];

    const cards = labels.map(([key, label]) => {

      const m = report.markets[key];

      const coverage = rows.filter(x =>
        [0,1].includes(x.outcomes?.[key])
      ).length;

      const lift = Number.isFinite(m.lift)
        ? (m.lift > 0 ? "+" : "") +
          m.lift.toFixed(1) + " pp"
        : "N/D";

      return `

        <div class="market-box"
          style="padding:12px;margin:10px 0;">

          <strong>${label}</strong>

          <p>
            Copertura archivio:
            ${coverage}/${report.fixtures}
          </p>

          <p>
            Test con campione valido:
            ${m.eligible}
          </p>

          <p>
            Segnali: ${m.signals} |
            Verificati: ${m.verified}
          </p>

          <p>
            🟢 Positivi: ${m.hit} |
            🔴 Negativi: ${m.miss} |
            Sconosciuti: ${m.unknown}
          </p>

          <p>
            Frequenza positiva:
            <b>${pct(m.rate)}</b>
          </p>

          <p>
            Riferimento storico:
            ${pct(m.baseline)} |
            Differenza: ${lift}
          </p>

          <small>
            ${m.verified < 30
              ? "Campione di test insufficiente"
              : "Risultato esplorativo da validare"}
          </small>

        </div>
      `;

    }).join("");

    return `

      <p>
        Partite archiviate: ${report.fixtures} |
        Campionati: ${report.leagues}
      </p>

      <p>
        Partite nel periodo di test:
        ${report.testMatches}
      </p>

      ${cards}

      <small>
        Simulazione cronologica
        su archivio locale.
        Frequenze API e riferimento storico,
        non rendimento economico
        o probabilita calibrate.
        Copertura incompleta e selezione
        dei dati possono alterare i risultati.
      </small>
    `;
  }

  function mount() {

    const anchor =
      document.getElementById("searchBtn");

    if (
      !anchor ||
      document.getElementById("v814BacktestPanel")
    ) return;

    const panel =
      document.createElement("article");

    panel.id = "v814BacktestPanel";

    panel.className = "match-card";

    panel.style.margin = "12px 0";

    panel.innerHTML = `

      <h2 style="color:#38bdf8;">
        📊 BACKTESTING EXPERT V81.4
      </h2>

      <button type="button"
        id="v814BacktestBtn"
        style="
          padding:12px;
          background:#1d4ed8;
          color:white;
          border-radius:8px;
        ">

        ESEGUI BACKTESTING (0 API)

      </button>

      <div id="v814BacktestOutput"
        aria-live="polite">

        Premi il pulsante per
        analizzare lo storico locale.

      </div>
    `;

  anchor.before(panel);

    const btn =
      document.getElementById("v814BacktestBtn");

    const out =
      document.getElementById("v814BacktestOutput");

    btn.addEventListener("click", async () => {

      if (
        document.getElementById("searchBtn")?.disabled
      ) {

        out.textContent =
          "Attendi la fine della scansione.";

        return;
      }

      btn.disabled = true;

      out.textContent =
        "Analisi storico locale in corso...";

      try {

        const rows = await engine.load();

        const report = engine.run(rows);

        out.innerHTML = render(report, rows);

// V81.7 - SMART COVERAGE DIAGNOSTIC

const groups = new Map();

for (const row of rows) {

  if (!groups.has(row.leagueId)) {
    groups.set(row.leagueId, []);
  }

  groups.get(row.leagueId).push(row);
}

const coverage = [];

for (const [id, list] of groups) {

  list.sort((a, b) => a.kickoff - b.kickoff);

  const split = Math.floor(list.length * 0.7);

  let potential = 0;

  if (split > 0 && split < list.length) {

    const cutoff = list[split].kickoff;

    for (const target of list) {

      if (target.kickoff < cutoff) continue;

      const past = list.filter(x =>
        x.kickoff <= target.kickoff - 86400000
      ).reverse();

      const home = past.filter(x =>
        x.homeId === target.homeId
      ).slice(0, 30);

      const away = past.filter(x =>
        x.awayId === target.awayId
      ).slice(0, 30);

      const baseline = past.filter(x =>
        ![target.homeId, target.awayId]
          .includes(x.homeId) &&
        ![target.homeId, target.awayId]
          .includes(x.awayId)
      ).slice(0, 40);

      if (
        home.length >= 8 &&
        away.length >= 8 &&
        baseline.length >= 25
      ) potential++;
    }
  }

  coverage.push({
    id,
    total: list.length,
    potential,
    red: list.filter(x =>
      [0, 1].includes(x.outcomes?.redRate)
    ).length,
    events: list.filter(x =>
      [0, 1].includes(x.outcomes?.penaltyRate)
    ).length
  });
}

coverage.sort((a, b) =>
  b.potential - a.potential ||
  b.total - a.total
);

const diagnostic = document.createElement("pre");

diagnostic.style.cssText =
  "white-space:pre-wrap;color:#38bdf8;" +
  "padding:12px;font-size:13px;";

diagnostic.textContent = [
  "SMART COVERAGE V81.7",
  "Richieste API: 0",
  "Test potenziali: " +
    coverage.reduce((s, x) => s + x.potential, 0),
  "",
  ...coverage.slice(0, 10).map(x =>
    "Campionato ID: " + x.id +
    "\nPartite: " + x.total +
    " | Rossi: " + x.red +
    " | Eventi: " + x.events +
    "\nTest potenziali: " + x.potential +
    "\n"
  )
].join("\n");

out.prepend(diagnostic);
// V82.1 - RED COVERAGE REPORT

const redDiag = new Map();

for (const row of rows.filter(
  r => r.leagueId === 135
)) {

  const reason =
    [0, 1].includes(row.outcomes?.redRate)
      ? "Validi"
      : row.redDiagnostic ||
        "Statistiche non archiviate";

  redDiag.set(
    reason,
    (redDiag.get(reason) || 0) + 1
  );
}

diagnostic.textContent +=
  "\n\nSERIE A - DIAGNOSTICA ROSSI V82.1\n" +
  [...redDiag].map(
    ([reason, n]) => reason + ": " + n
  ).join("\n");
      } catch (error) {

        out.textContent =
          "Errore backtesting: " + error.message;

      } finally {

        btn.disabled = false;
      }
    });
  }

  if (document.readyState === "loading") {

    document.addEventListener(
      "DOMContentLoaded",
      mount,
      {once:true}
    );

  } else {

    mount();
  }

})();
