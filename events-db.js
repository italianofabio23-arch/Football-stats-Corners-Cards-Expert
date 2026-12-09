(function () {
  "use strict";

  const legacyKey = "V81_EVENT_VALIDATION";
  const dbKey = "V81_EVENT_VALIDATION_DB";

  let ready = null;

  function merge(old, incoming) {

    const rows = old.slice();

    const ids = new Map(
      rows.map((x, i) => [x?.id, i])
    );

    for (const x of incoming) {

      if (!x?.id || !ids.has(x.id)) {

        rows.push(x);

        if (x?.id) {
          ids.set(x.id, rows.length - 1);
        }

      } else {

        const i = ids.get(x.id);

        if (
          rows[i]?.status === "pending" &&
          x.status === "settled"
        ) {

          rows[i] = x;
        }
      }
    }

    return rows;
  }

  async function transaction(change) {

    const db = await openV76Database();

    return new Promise((resolve, reject) => {

      const tx = db.transaction(
        "cache", "readwrite"
      );

      const store = tx.objectStore("cache");

      const request = store.get(dbKey);

      let next;
      let failure;

      tx.oncomplete = () => resolve(next);

      tx.onerror = tx.onabort = () =>
        reject(
          failure ||
          tx.error ||
          new Error("Scrittura eventi fallita")
        );

      request.onsuccess = () => {

        try {

          const old =
            request.result === undefined
              ? [] : request.result;

          if (!Array.isArray(old)) {
            throw new Error(
              "Archivio eventi DB non valido"
            );
          }

          next = change(old);

          if (!Array.isArray(next)) {
            throw new Error(
              "Aggiornamento eventi non valido"
            );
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

      const old =
        raw === null ? [] : JSON.parse(raw);

      if (!Array.isArray(old)) {
        throw new Error(
          "Archivio eventi originale non valido"
        );
      }

      const saved = await transaction(current =>
        current.length
          ? merge(current, old)
          : old.slice()
      );

      const confirmed =
        await v76ReadStorage(dbKey);

      if (
        !Array.isArray(confirmed) ||
        JSON.stringify(confirmed) !==
          JSON.stringify(saved)
      ) {
        throw new Error(
          "Verifica archivio eventi fallita"
        );
      }

      if (
        localStorage.getItem(legacyKey) !== raw
      ) {
        throw new Error(
          "Archivio eventi cambiato: ricaricare"
        );
      }

      if (raw !== null) {
        localStorage.removeItem(legacyKey);
      }

      return confirmed.length;

    })().catch(error => {

      ready = null;
      throw error;

    });

    return ready;
  }

  async function read() {

    await init();

    const rows =
      await v76ReadStorage(dbKey);

    if (!Array.isArray(rows)) {
      throw new Error(
        "Archivio eventi non leggibile"
      );
    }

    return rows;
  }

  async function update(change) {

    await init();

    return transaction(change);
  }

  window.V813Events = {
    init,
    read,
    update
  };

})();
