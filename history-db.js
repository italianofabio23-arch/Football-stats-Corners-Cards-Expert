(function () {
  "use strict";

  const legacyKey =
    "corner_cards_prediction_history_v1";

  const dbKey = "V81_PREDICTION_HISTORY";

  let rows = null;
  let ready = null;

  function merge(current, incoming) {

    if (
      !Array.isArray(current) ||
      !Array.isArray(incoming)
    ) {
      throw new Error("Archivio storico non valido");
    }

    const out = current.slice();
    const indexes = new Map();
    const unnamed = new Set();

    out.forEach((x, i) => {
      if (x?.id) indexes.set(x.id, i);
      else unnamed.add(JSON.stringify(x));
    });

    for (const x of incoming) {

      if (!x?.id) {
        const signature = JSON.stringify(x);

        if (!unnamed.has(signature)) {
          out.push(x);
          unnamed.add(signature);
        }

        continue;
      }

      if (!indexes.has(x.id)) {

        indexes.set(x.id, out.length);
        out.push(x);

        continue;
      }

      const i = indexes.get(x.id);
      const old = out[i];

      if (
        old.status === "pending" &&
        x.status === "settled" &&
        Number.isInteger(x.result) &&
        x.result >= 0 &&
        old.line != null &&
        Number.isFinite(Number(old.line)) &&
        x.won === (x.result > Number(old.line))
      ) {

        out[i] = {
          ...old,
          result: x.result,
          won: x.won,
          status: "settled",
          settledAt: x.settledAt
        };
      }
    }

    return out;
  }

  async function transaction(change) {

    const db = await openV76Database();

    return new Promise((resolve, reject) => {

      const tx = db.transaction(
        "cache", "readwrite"
      );

      const store = tx.objectStore("cache");
      const req = store.get(dbKey);

      let next;
      let failure;

      tx.oncomplete = () => resolve(next);

      tx.onerror = tx.onabort = () =>
        reject(
          failure ||
          tx.error ||
          new Error("Scrittura DB fallita")
        );

      req.onsuccess = () => {

        try {

          const old = req.result;

          if (
            old !== undefined &&
            !Array.isArray(old)
          ) {
            throw new Error("Archivio DB non valido");
          }

          next = change(
            old === undefined ? [] : old
          );

          if (!Array.isArray(next)) {
            throw new Error("Aggiornamento non valido");
          }

          store.put(next, dbKey);

        } catch (error) {

          failure = error;
          tx.abort();
        }
      };
    });
  }

  function init() {

    if (ready) return ready;

    ready = (async () => {

      const raw =
        localStorage.getItem(legacyKey);

      const legacy =
        raw === null ? [] : JSON.parse(raw);

      if (!Array.isArray(legacy)) {
        throw new Error("Archivio originale non valido");
      }

      const saved = await transaction(old =>
        old.length
          ? merge(old, legacy)
          : legacy.slice()
      );

      const confirmed =
        await v76ReadStorage(dbKey);

      if (
        !Array.isArray(confirmed) ||
        JSON.stringify(confirmed) !==
          JSON.stringify(saved)
      ) {
        throw new Error("Verifica copia IndexedDB fallita");
      }

      if (
        localStorage.getItem(legacyKey) !== raw
      ) {
        throw new Error(
          "Archivio originale cambiato: ricaricare"
        );
      }

      if (raw !== null) {
        localStorage.removeItem(legacyKey);
      }

      rows = confirmed;

      return rows.length;

    })().catch(error => {

      ready = null;
      throw error;

    });

    return ready;
  }

  function read() {

    if (rows === null) {
      throw new Error(
        "Archivio non ancora inizializzato"
      );
    }

    return JSON.parse(
      JSON.stringify(rows)
    );
  }

  async function update(change) {

    await init();

    rows = await transaction(change);

    return rows.length;
  }

  async function save(incoming) {

    return update(old =>
      merge(old, incoming)
    );
  }

  window.V81History = {
    init,
    read,
    save,
    update
  };

})();
