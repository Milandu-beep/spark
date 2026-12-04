/* =====================================================================
   SPARK – Couche de données (partagée par le site et l’admin)
   - Mode Supabase : lecture du contenu via l’API REST publique.
   - Mode démo     : lecture du contenu modifié dans ce navigateur,
                     sinon du contenu par défaut (js/content.js).
   ===================================================================== */
(function () {
  var C = window.SPARK_CONFIG;

  /* Réseaux sociaux pris en charge. Un réseau s’affiche sur le site dès qu’il a un lien.
     Les icônes viennent de la bibliothèque libre Simple Icons (cdn.simpleicons.org). */
  var SOCIALS = [
    { id: "facebook", label: "Facebook", icon: "facebook", color: "0866FF" },
    { id: "instagram", label: "Instagram", icon: "instagram", color: "E4405F" },
    { id: "x", label: "X", icon: "x", color: "111111" },
    { id: "linkedin", label: "LinkedIn", icon: "linkedin", color: "0A66C2" },
    { id: "tiktok", label: "TikTok", icon: "tiktok", color: "111111" },
    { id: "youtube", label: "YouTube", icon: "youtube", color: "FF0000" },
    { id: "whatsapp", label: "WhatsApp", icon: "whatsapp", color: "25D366" },
    { id: "telegram", label: "Telegram", icon: "telegram", color: "26A5E4" },
    { id: "threads", label: "Threads", icon: "threads", color: "111111" },
    { id: "snapchat", label: "Snapchat", icon: "snapchat", color: "E8C500" },
    { id: "pinterest", label: "Pinterest", icon: "pinterest", color: "BD081C" },
    { id: "github", label: "GitHub", icon: "github", color: "181717" }
  ];
  function socialIcon(net, color) { return "https://cdn.simpleicons.org/" + net.icon + "/" + (color || net.color); }

  function hasSupabase() { return !!(C.supabaseUrl && C.supabaseAnonKey); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  /* Complète un contenu partiel avec les valeurs par défaut. */
  function normalize(data, def) {
    def = def || clone(window.SPARK_DEFAULT_CONTENT);
    if (!data || typeof data !== "object") return def;
    var out = Object.assign({}, def, data);
    out.settings = Object.assign({}, def.settings, data.settings || {});
    /* v1/v2 : liste « socials » [{label,url}] → v3 : table « social » {facebook: url, …} */
    if (!out.settings.social || typeof out.settings.social !== "object") {
      var map = {};
      (out.settings.socials || []).forEach(function (so) {
        var key = String(so.label || "").toLowerCase().replace(/[^a-z]/g, "");
        if (key === "twitter") key = "x";
        if (so.url && SOCIALS.some(function (n) { return n.id === key; })) map[key] = so.url;
      });
      out.settings.social = map;
    }
    delete out.settings.socials;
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

  window.SparkStore = { SOCIALS: SOCIALS, socialIcon: socialIcon, hasSupabase: hasSupabase, clone: clone, normalize: normalize, loadContent: loadContent, submitRequest: submitRequest };
})();
