/* =====================================================================
   SPARK – Couche de données (partagée par le site et l’admin)
   - Mode Supabase : lecture du contenu via l’API REST publique.
   - Mode démo     : lecture du contenu modifié dans ce navigateur,
                     sinon du contenu par défaut (js/content.js).
   ===================================================================== */
(function () {
  var C = window.SPARK_CONFIG;

  function hasSupabase() { return !!(C.supabaseUrl && C.supabaseAnonKey); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  /* Complète un contenu partiel avec les valeurs par défaut. */
  function normalize(data, def) {
    def = def || clone(window.SPARK_DEFAULT_CONTENT);
    if (!data || typeof data !== "object") return def;
    var out = Object.assign({}, def, data);
    out.settings = Object.assign({}, def.settings, data.settings || {});
    ["services", "products", "projects", "faq"].forEach(function (k) {
      if (!Array.isArray(out[k])) out[k] = def[k];
    });
    var ab = data.about && typeof data.about === "object" ? data.about : {};
    out.about = {
      i18n: ab.i18n && typeof ab.i18n === "object" ? ab.i18n : def.about.i18n,
      values: Array.isArray(ab.values) ? ab.values : def.about.values
    };
    return out;
  }

  /* Les nouvelles clés « sb_publishable_… » ne sont pas des JWT : on les envoie
     uniquement dans l’en-tête apikey. Les anciennes clés « anon » (JWT) aussi
     dans Authorization. */
  function restHeaders() {
    var h = { apikey: C.supabaseAnonKey, "Content-Type": "application/json" };
    if (!/^sb_/.test(C.supabaseAnonKey)) h.Authorization = "Bearer " + C.supabaseAnonKey;
    return h;
  }

  async function loadContent() {
    var def = clone(window.SPARK_DEFAULT_CONTENT);
    if (hasSupabase()) {
      try {
        var url = C.supabaseUrl + "/rest/v1/" + C.contentTable + "?id=eq." + encodeURIComponent(C.contentRowId) + "&select=data";
        var r = await fetch(url, { headers: restHeaders() });
        if (r.ok) {
          var rows = await r.json();
          if (rows[0] && rows[0].data) return { content: normalize(rows[0].data, def), source: "supabase" };
        }
      } catch (e) { console.warn("[SPARK] Contenu Supabase indisponible, contenu par défaut utilisé.", e); }
      return { content: def, source: "default" };
    }
    try {
      var raw = localStorage.getItem(C.localContentKey);
      if (raw) return { content: normalize(JSON.parse(raw), def), source: "local" };
    } catch (e) {}
    return { content: def, source: "default" };
  }

  /* Envoi d’un formulaire (devis ou contact). */
  async function submitRequest(payload) {
    payload = Object.assign({ created_at: new Date().toISOString() }, payload);
    if (hasSupabase()) {
      var body = Object.assign({}, payload); delete body.created_at;
      var r = await fetch(C.supabaseUrl + "/rest/v1/" + C.requestsTable, {
        method: "POST",
        headers: Object.assign(restHeaders(), { Prefer: "return=minimal" }),
        body: JSON.stringify(body)
      });
      if (!r.ok) throw new Error("HTTP " + r.status);
      return { mode: "supabase" };
    }
    try {
      var list = JSON.parse(localStorage.getItem(C.localRequestsKey) || "[]");
      payload.id = Date.now();
      list.unshift(payload);
      localStorage.setItem(C.localRequestsKey, JSON.stringify(list.slice(0, 200)));
    } catch (e) {}
    return { mode: "demo" };
  }

  window.SparkStore = { hasSupabase: hasSupabase, clone: clone, normalize: normalize, loadContent: loadContent, submitRequest: submitRequest };
})();
