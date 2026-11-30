/* Safe key/value store: localStorage when available, in-memory otherwise (private windows etc.). */
(function () {
  const DOR = (window.DOR = window.DOR || {});

  DOR.makeStore = function (backend) {
    const mem = new Map();
    return {
      get(key, fallback) {
        let raw = null;
        try { raw = backend ? backend.getItem(key) : null; } catch (e) { raw = null; }
        if (raw == null) return mem.has(key) ? mem.get(key) : fallback;
        try { return JSON.parse(raw); } catch (e) { return fallback; }
      },
      remove(key) {
        mem.delete(key);
        try { if (backend) backend.removeItem(key); } catch (e) { /* storage blocked */ }
      },
      set(key, value) {
        mem.set(key, value);
        try { if (backend) backend.setItem(key, JSON.stringify(value)); } catch (e) { /* storage blocked */ }
      },
    };
  };

  let backend = null;
  try { backend = window.localStorage; } catch (e) { backend = null; }
  DOR.store = DOR.makeStore(backend);
})();
