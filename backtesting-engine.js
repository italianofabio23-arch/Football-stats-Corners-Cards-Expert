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
