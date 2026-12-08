/* =====================================================================
   SPARK – CRÉER · Application du site public (JavaScript natif)
   ---------------------------------------------------------------------
   Chaque page HTML contient <body data-page="..."> et un conteneur #app.
   Ce script :
     1. choisit la langue (?lang=, puis choix mémorisé, puis défaut) ;
     2. charge le contenu (Supabase, mode démo local, ou js/content.js) ;
     3. affiche en-tête, page, appel à l’action et pied de page ;
     4. gère les interactions (filtres, fiches, FAQ, formulaires, menu).
   Les textes fixes viennent de js/i18n.js ; les contenus pilotés par
   l’admin (produits, réalisations, services, coordonnées) de la couche
   de données (js/store.js).
   ===================================================================== */
(function () {
  "use strict";

  /* Lien « mot de passe oublié » arrivé sur le site public : on le relaie à l’espace équipe. */
  if (/(access_token|error_code)=/.test(location.hash) && /type=recovery|error_code=/.test(location.hash)) {
    location.replace("admin/" + location.hash);
    return;
  }

  var C = window.SPARK_CONFIG;
  var I18N = window.SPARK_I18N;
  var LANGS = window.SPARK_LANGS;
  var PAGE = document.body.getAttribute("data-page") || "home";
  var APP = document.getElementById("app");

  var PAGES = [["home", "index.html"], ["services", "services.html"], ["products", "produits.html"], ["about", "a-propos.html"], ["work", "realisations.html"], ["contact", "contact.html"]];
  var THEMES = [
    { bg: "#151515", paper: "#262626", ink: "#3A3A3A", acc: "#FFC928" },
    { bg: "#E7E7E1", paper: "#FFFFFF", ink: "#D3D3CC", acc: "#111111" },
    { bg: "#FFC928", paper: "#111111", ink: "#3A3A3A", acc: "#F5F5F2" }
  ];
  /* Messages d’envoi réel (mode Supabase) et d’erreur. */
  var SEND_TXT = {
    fr: { ok: "Merci ! Votre demande a bien été transmise à l’équipe Spark. Nous revenons vers vous rapidement.", err: "L’envoi a échoué. Vérifiez votre connexion et réessayez." },
    en: { ok: "Thank you! Your request has been sent to the Spark team. We will get back to you shortly.", err: "Sending failed. Check your connection and try again." },
    es: { ok: "¡Gracias! Tu solicitud se ha enviado al equipo de Spark. Te responderemos pronto.", err: "El envío ha fallado. Comprueba tu conexión e inténtalo de nuevo." },
    sw: { ok: "Asante! Ombi lako limetumwa kwa timu ya Spark. Tutakujibu hivi karibuni.", err: "Utumaji umeshindikana. Angalia mtandao wako na ujaribu tena." },
    pt: { ok: "Obrigado! O seu pedido foi enviado à equipa Spark. Responderemos em breve.", err: "O envio falhou. Verifique a sua ligação e tente novamente." },
    ln: { ok: "Matondi! Bosenga na yo etindami epai ya ekipe ya Spark. Tokozongisela yo eyano noki.", err: "Kotinda esimbi te. Tala internet na yo mpe meka lisusu." }
  };

  /* Illustrations des deux branches (SVG, sans texte). */
  var ILL_SERVICES = '<svg class="ill" viewBox="0 0 320 140" fill="none" aria-hidden="true"><rect x="1" y="1" width="230" height="138" rx="12" stroke="#3A3A3A" stroke-width="2"/><path d="M1 30h230" stroke="#3A3A3A" stroke-width="2"/><circle cx="18" cy="16" r="4" fill="#FFC928"/><circle cx="32" cy="16" r="4" fill="#3A3A3A"/><circle cx="46" cy="16" r="4" fill="#3A3A3A"/><path d="M60 64 44 84l16 20M120 64l16 20-16 20M100 58l-20 52" stroke="#FFC928" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><rect x="156" y="56" width="56" height="8" rx="4" fill="#3A3A3A"/><rect x="156" y="74" width="40" height="8" rx="4" fill="#3A3A3A"/><rect x="156" y="92" width="48" height="8" rx="4" fill="#3A3A3A"/><rect x="250" y="40" width="68" height="98" rx="12" stroke="#F5F5F2" stroke-width="2"/><path d="M274 52h20" stroke="#F5F5F2" stroke-width="2" stroke-linecap="round"/><rect x="262" y="64" width="44" height="26" rx="6" fill="#FFC928"/><rect x="262" y="100" width="44" height="6" rx="3" fill="#3A3A3A"/><rect x="262" y="112" width="30" height="6" rx="3" fill="#3A3A3A"/></svg>';
  var ILL_PRODUCTS = '<svg class="ill" viewBox="0 0 320 140" fill="none" aria-hidden="true"><rect x="1" y="10" width="92" height="92" rx="22" fill="#111"/><path d="M28 44h36M28 58h22M28 72h30" stroke="#FFC928" stroke-width="4" stroke-linecap="round"/><rect x="113" y="10" width="92" height="92" rx="22" stroke="#111" stroke-width="2.5"/><circle cx="159" cy="46" r="15" stroke="#111" stroke-width="2.5"/><path d="M141 80h36" stroke="#111" stroke-width="2.5" stroke-linecap="round"/><rect x="225" y="10" width="92" height="92" rx="22" stroke="#111" stroke-width="2.5" stroke-dasharray="6 6"/><path d="M271 42v28M257 56h28" stroke="#111" stroke-width="2.5" stroke-linecap="round"/><path d="M1 128h316" stroke="#111" stroke-opacity=".3" stroke-width="2"/></svg>';

  var S = {
    lang: initLang(),
    content: window.SparkStore.normalize(null),
    source: "default",
    pcat: "all", product: null,
    wcat: "all", project: null,
    sent: { quote: false, contact: false }
  };

  /* ---------------------------- utilitaires ---------------------------- */
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  /* N’accepte que des adresses d’images ou de liens sûres (pas de javascript:). */
  /* Lien externe saisi dans l’admin (site, App Store, Google Play…) : complète « https:// » si absent. */
  function extUrl(u) {
    u = String(u || "").trim();
    if (!u) return "";
    if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) u = "https://" + u.replace(/^\/+/, "");
    return /^https?:\/\//i.test(u) ? u : "";
  }
  /* Boutons de liens d’un produit ou d’une réalisation. */
  function linkBtns(p, mainLabel, cls) {
    return [["url", mainLabel], ["appStore", "App Store"], ["playStore", "Google Play"]].map(function (k) {
      var u = extUrl(p[k[0]]);
      return u ? '<a class="btn ' + (k[0] === "url" ? "btn-y" : "btn-o") + (cls ? " " + cls : "") + '" href="' + esc(u) + '" target="_blank" rel="noopener noreferrer">' + esc(k[1]) + "</a>" : "";
    }).join("");
  }
  function safeUrl(u) {
    u = String(u || "").trim();
    if (!u) return "";
    if (/^(https?:\/\/|data:image\/(png|jpe?g|webp|gif);|\/|\.{0,2}\/|assets\/|mailto:|tel:)/i.test(u)) return u;
    if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) return u;
    return "";
  }
  function pad2(n) { return (n < 10 ? "0" : "") + n; }
  function T() { return I18N[S.lang] || I18N[C.defaultLang] || I18N.fr; }
  function filled(v) { return v != null && v !== "" && !(Array.isArray(v) && !v.length); }
  /* Textes d’un élément dans la langue active ; chaque champ vide retombe sur la langue par défaut puis le français. */
  function L(map) {
    var out = {};
    if (!map) return out;
    [map.fr, map[C.defaultLang], map[S.lang]].forEach(function (m) {
      if (m) Object.keys(m).forEach(function (k) { if (filled(m[k])) out[k] = m[k]; });
    });
    return out;
  }
  function txt(map) {
    if (typeof map === "string") return map;
    if (!map) return "";
    return [map[S.lang], map[C.defaultLang], map.fr].filter(filled)[0] || "";
  }

  function initLang() {
    var q = new URLSearchParams(location.search).get("lang");
    if (q && I18N[q]) { try { localStorage.setItem(C.langStorageKey, q); } catch (e) {} return q; }
    try { var s = localStorage.getItem(C.langStorageKey); if (s && I18N[s]) return s; } catch (e) {}
    return C.defaultLang;
  }

  var AR = ""; /* plus de flèche décorative sur les boutons (v4) */
  function CHK(color, size, w) { return '<svg width="' + (size || 16) + '" height="' + (size || 16) + '" viewBox="0 0 24 24" fill="none" stroke="' + color + '" stroke-width="' + (w || 2.6) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>'; }
  var GLOBE = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z"/></svg>';
  var CHEV = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
  var BURGER = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h10"/></svg>';
  var CLOSE = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
  var PLUS = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#111" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
  var INFO = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" style="flex:none;margin-top:1px"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16.5v.5"/></svg>';

  /* ------------------------- données visibles ------------------------- */
  function services() {
    return S.content.services.filter(function (s) { return s.visible !== false; }).map(function (s, i) {
      return Object.assign({}, s, L(s.i18n), { n: pad2(i + 1) });
    });
  }
  function products() {
    var t = T();
    return S.content.products.filter(function (p) { return p.visible !== false; }).map(function (p) {
      var x = L(p.i18n);
      return Object.assign({}, p, x, {
        ben: x.ben || [], feat: x.feat || [],
        catLabel: (t.prd.catsLong[p.cat] || p.cat), catShort: (t.prd.cats[p.cat] || p.cat)
      });
    });
  }
  function projects() {
    var t = T();
    return S.content.projects.filter(function (p) { return p.visible !== false; }).map(function (p) {
      return Object.assign({}, p, L(p.i18n), { catLabel: t.work.cats[p.cat] || p.cat });
    });
  }

  function faqs() {
    return (S.content.faq || []).filter(function (f) { return f.visible !== false; }).map(function (f) { return L(f.i18n); }).filter(function (f) { return f.q; });
  }
  function about() { return L(S.content.about && S.content.about.i18n); }
  function values() {
    return ((S.content.about && S.content.about.values) || []).filter(function (v) { return v.visible !== false; }).map(function (v) { return L(v.i18n); });
  }

  /* --------------------------- composants --------------------------- */
  function kicker(k) { return '<p class="kicker">' + esc(k) + "</p>"; }

  function ptile(p, cls) {
    var logo = safeUrl(p.logo);
    return '<div class="ptile ' + (cls || "") + '" style="background:' + esc(p.color || "#333") + '">' +
      (logo ? '<img src="' + esc(logo) + '" alt="" loading="lazy">' : esc(p.mono || (p.name || "?").slice(0, 2))) + "</div>";
  }

  function drawing(cat) {
    if (cat === "app") return '<div class="t-app"><div class="t-phone"><span class="t-l" style="width:36%;margin:0 auto 4px;height:5px"></span><span class="hd"></span><span class="t-l" style="height:12px"></span><span class="t-l" style="height:12px;width:80%"></span><span class="t-l" style="height:12px;width:60%"></span></div><div class="t-phone t-phone--s"><span class="t-l" style="width:36%;margin:0 auto 4px;height:5px"></span><span class="dz"></span><span class="pl"></span></div></div>';
    if (cat === "digit") return '<div class="t-dig"><div class="t-doc"><i></i><i style="width:80%"></i><i></i><i style="width:60%"></i><i style="width:75%"></i></div><svg width="30" height="16" viewBox="0 0 30 16" fill="none"><path d="M1 8h26M21 2l6 6-6 6" stroke="var(--acc)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg><div class="t-tab"><div><b></b><i></i></div><div><b></b><i></i></div><div><b class="o"></b><i style="flex:0 0 60%"></i></div></div></div>';
    if (cat === "auto") return '<div class="t-auto"><span class="nd"></span><span class="ln"></span><span class="nd c"></span><span class="ln"></span><span class="nd"><svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M21 12a9 9 0 1 1-3-6.7M21 3v6h-6" stroke="var(--acc)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></span><span class="ln"></span><span class="nd a">' + CHK("var(--acc)", 20) + "</span></div>";
    return '<div class="t-web"><div class="t-web__bar"><i></i><i></i><i></i></div><div class="t-web__b"><span class="t-a"></span><span class="t-l" style="width:85%"></span><span class="t-l" style="width:68%"></span><div class="t-3"><i></i><i></i><i></i></div></div></div>';
  }

  function thumb(p) {
    var th = THEMES[(p.theme | 0) % THEMES.length];
    var img = safeUrl(p.image);
    return '<div class="thumb" style="--bg:' + th.bg + ";--paper:" + th.paper + ";--ink:" + th.ink + ";--acc:" + th.acc + '">' +
      (img ? '<img src="' + esc(img) + '" alt="" loading="lazy">' : '<div aria-hidden="true" style="display:contents">' + drawing(p.cat) + "</div>") + "</div>";
  }

  function workCard(p, mode) {
    var t = T();
    var action = mode === "page"
      ? '<button class="lnk" type="button" data-project="' + esc(p.id) + '">' + esc(t.work.view) + AR + "</button>"
      : '<a class="lnk" href="realisations.html#' + encodeURIComponent(p.id) + '">' + esc(t.work.view) + AR + "</a>";
    return '<article class="wk card' + (S.project === p.id ? " is-sel" : "") + '">' + thumb(p) +
      '<div class="wk__body"><p class="wk__meta"><span>' + esc(p.catLabel) + (p.s ? '</span><span>' + esc(p.s) : "") + "</span></p><h3>" + esc(p.t) + '</h3><p class="d">' + esc(p.d) + "</p>" + action + "</div></article>";
  }

  function wFilters() {
    var t = T();
    return '<div class="chips" role="group" aria-label="' + esc(t.work.category) + '">' +
      ["all", "web", "app", "digit", "auto"].map(function (c) {
        return '<button type="button" class="chip" data-wcat="' + c + '" aria-pressed="' + (S.wcat === c) + '">' + esc(c === "all" ? t.work.all : t.work.cats[c]) + "</button>";
      }).join("") + "</div>";
  }

  function stepsList() {
    return '<ol class="steps">' + T().appr.steps.map(function (s, i) {
      return '<li><span class="n">' + pad2(i + 1) + "</span><h3>" + esc(s.t) + "</h3><p>" + esc(s.d) + "</p></li>";
    }).join("") + "</ol>";
  }

  function emptyBox() { return '<p class="empty">' + esc(T().ui.noItems) + "</p>"; }

  /* ----------------------------- en-tête ----------------------------- */
  function header() {
    var t = T(), st = S.content.settings;
    var cur = LANGS.filter(function (l) { return l.code === S.lang; })[0] || LANGS[0];
    var links = function (cls) {
      return PAGES.map(function (p) {
        return '<a class="' + cls + '" href="' + p[1] + '"' + (p[0] === PAGE ? ' aria-current="page"' : "") + ">" + esc(t.nav[p[0]]) + "</a>";
      }).join("");
    };
    return '<header class="hdr" id="hdr"><div class="wrap hdr__in">' +
      '<a class="hdr__logo" href="index.html" aria-label="SPARK – ' + esc(t.nav.home) + '"><img src="' + esc(safeUrl(st.logoWide)) + '" alt="SPARK – Créer" width="139" height="50"></a>' +
      '<div class="hdr__sp"></div>' +
      '<nav class="nav" aria-label="' + esc(t.foot.nav) + '">' + links("nv") + "</nav>" +
      '<div class="lsel">' + GLOBE + "<span>" + esc(cur.short) + "</span>" + CHEV +
      '<select id="lang-select" aria-label="' + esc(t.nav.lang) + '">' +
      LANGS.map(function (l) { return '<option value="' + l.code + '"' + (l.code === S.lang ? " selected" : "") + ">" + esc(l.label) + "</option>"; }).join("") +
      "</select></div>" +
      '<a class="btn btn-y hdr__cta" href="contact.html">' + esc(t.nav.cta) + "</a>" +
      '<button class="burger" id="burger" type="button" aria-expanded="false" aria-controls="mnav" aria-label="' + esc(t.nav.open) + '">' + BURGER + "</button>" +
      '</div><div class="mnav" id="mnav"><nav aria-label="' + esc(t.foot.nav) + '">' + links("mnv") + '</nav><a class="btn btn-y" href="contact.html">' + esc(t.nav.cta) + "</a></div></header>";
  }

  /* ------------------------------ pages ------------------------------ */
  function pageHome() {
    var t = T(), st = S.content.settings;
    var hero = '<section class="hero"><div class="wrap hero__in"><div class="hero__txt">' +
      '<p class="eyebrow">' + esc(t.hero.eyebrow) + "</p>" +
      "<h1>" + esc(t.hero.t1) + "<br><span>" + esc(t.hero.t2) + "</span></h1>" +
      '<p class="hero__lead">' + esc(t.hero.lead) + "</p>" +
      '<div class="btns"><a class="btn btn-y" href="services.html">' + esc(t.hero.b1) + AR + '</a><a class="btn btn-o" href="produits.html">' + esc(t.hero.b2) + "</a></div></div>" +
      '<div class="hero__vis">' + (safeUrl(st.heroImage) ? '<img class="vis__img" src="' + esc(safeUrl(st.heroImage)) + '" alt="">' : heroVisual()) + "</div></div></section>";

    var who = '<section class="sec sec--off"><div class="wrap split"><div>' + kicker(t.who.k) + '<h2 class="h2">' + esc(t.who.title) + "</h2></div>" +
      '<div><p class="body-l">' + esc(t.who.body) + '</p><div class="who-links">' +
      '<a class="who-link card" href="services.html"><span class="tag tag--k">Services</span><span>' + esc(t.who.s) + "</span>" + AR + "</a>" +
      '<a class="who-link card" href="produits.html"><span class="tag tag--y">Products</span><span>' + esc(t.who.p) + "</span>" + AR + "</a></div></div></div></section>";

    var acts = '<section class="sec sec--white"><div class="wrap">' + kicker(t.act.k) + '<h2 class="h2" style="max-width:760px">' + esc(t.act.title) + "</h2>" +
      '<div class="tree"><div class="tree__root"><img src="' + esc(safeUrl(st.logoIcon)) + '" alt="">' + esc(t.act.root) + '</div><div class="tree__stem" aria-hidden="true"></div><div class="tree__fork" aria-hidden="true"></div></div>' +
      '<div class="acts">' +
      '<article class="act act--dark card"><p class="act__k">' + esc(t.act.b1) + "</p>" + ILL_SERVICES + '<h3>Spark Services</h3><p class="act__label">' + esc(t.act.sLabel) + '</p><p class="act__body">' + esc(t.act.sBody) + '</p><a class="lnk" href="services.html">' + esc(t.act.sLink) + AR + "</a></article>" +
      '<article class="act act--y card"><p class="act__k">' + esc(t.act.b2) + "</p>" + ILL_PRODUCTS + '<h3>Spark Products</h3><p class="act__label">' + esc(t.act.pLabel) + '</p><p class="act__body">' + esc(t.act.pBody) + '</p><a class="lnk" href="produits.html">' + esc(t.act.pLink) + AR + "</a></article>" +
      '</div><p class="acts-note">' + esc(t.act.note) + "</p></div></section>";

    var svc = '<section class="sec sec--off"><div class="wrap"><div class="head-row"><div>' + kicker(t.svc.k) + '<h2 class="h2">' + esc(t.svc.title) + '</h2><p class="lead">' + esc(t.svc.lead) + '</p></div><a class="btn btn-d" href="services.html">' + esc(t.svc.all) + "</a></div>" +
      '<div class="grid g250 mt-l">' + services().map(function (s) {
        return '<article class="svc card"><div class="svc__top"><span class="ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + esc(s.icon) + '"/></svg></span><span class="num">' + s.n + "</span></div><h3>" + esc(s.t) + "</h3><p>" + esc(s.d) + '</p><a class="lnk" href="services.html#svc-' + encodeURIComponent(s.id) + '">' + esc(t.svc.more) + AR + "</a></article>";
      }).join("") + "</div></div></section>";

    var prods = products();
    var prd = '<section class="sec sec--dark"><div class="wrap"><div class="head-row"><div>' + kicker(t.prd.k) + '<h2 class="h2">' + esc(t.prd.title) + '</h2><p class="lead">' + esc(t.prd.lead) + '</p></div><a class="btn btn-o" href="produits.html">' + esc(t.prd.all) + "</a></div>" +
      '<div class="grid g260 mt-l">' + (prods.length ? prods.map(function (p) {
        var img = safeUrl(p.image);
        return '<article class="prd prd--dark card">' + (img ? '<img class="prd__media" src="' + esc(img) + '" alt="" loading="lazy">' : "") +
          '<div class="prd__top">' + ptile(p) + "</div>" +
          "<div><h3>" + esc(p.name) + '</h3><p class="prd__meta"><span>' + esc(p.catLabel) + "</span><span>" + esc(t.prd.by) + '</span></p></div><p class="prd__tag">' + esc(p.tag) + "</p>" +
          '<ul class="ticks">' + p.ben.map(function (b) { return "<li>" + CHK("#FFC928") + "<span>" + esc(b) + "</span></li>"; }).join("") + "</ul>" +
          '<a class="btn btn-o btn-sm" href="produits.html#' + encodeURIComponent(p.id) + '">' + esc(t.prd.discover) + "</a></article>";
      }).join("") : emptyBox()) + "</div></div></section>";
    if (!prods.length) prd = "";

    var appr = '<section class="sec sec--off"><div class="wrap">' + kicker(t.appr.k) + '<h2 class="h2" style="max-width:760px">' + esc(t.appr.title) + "</h2>" + stepsList() + "</div></section>";

    var work = '<section class="sec sec--white"><div class="wrap"><div class="head-row"><div>' + kicker(t.work.k) + '<h2 class="h2">' + esc(t.work.title) + '</h2><p class="lead">' + esc(t.work.lead) + '</p></div><a class="btn btn-d" href="realisations.html">' + esc(t.work.more) + "</a></div>" +
      '<div class="mt-m" id="wfilters">' + wFilters() + '</div><div class="grid g300 mt-m" id="wgrid">' + workGridHtml("home") + "</div></div></section>";

    if (!projects().length) work = "";
    return hero + who + acts + svc + prd + appr + work;
  }

  function heroVisual() {
    var t = T(), st = S.content.settings;
    return '<div class="vis" aria-hidden="true">' +
      '<div class="vis-c vis-c--1"><p class="vis-k"><b>01</b>' + esc(t.hero.v1k) + '</p><p class="vis-t">' + esc(t.hero.v1) + '</p><div class="vis-scatter"><i style="width:46px;transform:rotate(-5deg)"></i><i style="width:22px;transform:rotate(8deg)"></i><i style="width:60px;transform:rotate(3deg)"></i><i style="width:30px;transform:rotate(-9deg)"></i><i style="width:38px;transform:rotate(6deg)"></i></div></div>' +
      '<div class="vis-link"></div>' +
      '<div class="vis-c vis-c--2"><img src="' + esc(safeUrl(st.logoIcon)) + '" alt=""><div><p class="vis-k"><b>02</b>' + esc(t.hero.v2k) + '</p><p class="vis-t">' + esc(t.hero.v2) + "</p></div></div>" +
      '<div class="vis-link vis-link--y"></div>' +
      '<div class="vis-c vis-c--3"><div class="vis-row"><p class="vis-k"><b>03</b>' + esc(t.hero.v3k) + '</p><span class="vis-ok">' + CHK("#111", 14, 3) + '</span></div><p class="vis-t">' + esc(t.hero.v3) + '</p><div class="vis-bars"><i style="height:30%"></i><i style="height:45%"></i><i style="height:40%"></i><i class="k" style="height:62%"></i><i class="k" style="height:70%"></i><i class="k" style="height:84%"></i><i class="y" style="height:100%"></i></div></div></div>';
  }

  function phero(k, title, lead, extra, cls) {
    return '<section class="phero ' + (cls || "") + '"><div class="wrap phero__in"><div><p class="eyebrow">' + esc(k) + "</p><h1>" + esc(title) + "</h1>" + (lead ? '<p class="l">' + esc(lead) + "</p>" : "") + (extra || "") + "</div>" + "</div></section>";
  }

  function pageServices() {
    var t = T();
    var hero = phero(t.sp.k, t.sp.title, t.sp.lead, '<div class="btns"><a class="btn btn-y" href="#devis">' + esc(t.sp.b1) + '</a><a class="btn btn-o" href="#prestations">' + esc(t.sp.b2) + "</a></div>");
    var philo = '<section class="sec sec--off"><div class="wrap split"><div>' + kicker(t.sp.philoK) + '<h2 class="h2 h2--s">' + esc(t.sp.philoT) + '</h2></div><p class="body-l">' + esc(t.sp.philoB) + "</p></div></section>";
    var dom = '<section class="sec sec--white"><div class="wrap">' + kicker(t.sp.domK) + '<h2 class="h2 h2--s">' + esc(t.sp.domT) + '</h2><div class="grid g240 mt-l">' +
      t.sp.doms.map(function (d) { return '<div class="dom"><span class="bar"></span><h3>' + esc(d.t) + "</h3><p>" + esc(d.d) + "</p></div>"; }).join("") + "</div></div></section>";
    var det = '<section class="sec sec--off" id="prestations" style="scroll-margin-top:76px"><div class="wrap">' + kicker(t.sp.detK) + '<h2 class="h2 h2--s">' + esc(t.sp.detT) + '</h2><div class="grid g340 mt-l">' +
      services().map(function (s) {
        return '<article class="svc svc--detail" id="svc-' + esc(s.id) + '"><div class="svc__top"><span class="ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + esc(s.icon) + '"/></svg></span><h3>' + esc(s.t) + '</h3><span class="num">' + s.n + '</span></div><p class="d">' + esc(s.d) + '</p><p class="x">' + esc(s.x) + '</p><a class="lnk" href="#devis">' + esc(t.sp.b1) + AR + "</a></article>";
      }).join("") + "</div></div></section>";
    var meth = '<section class="sec sec--white"><div class="wrap">' + kicker(t.sp.methK) + '<h2 class="h2 h2--s" style="max-width:760px">' + esc(t.appr.title) + "</h2>" + stepsList() + "</div></section>";
    var adv = '<section class="sec sec--dark"><div class="wrap">' + kicker(t.sp.advK) + '<h2 class="h2 h2--s">' + esc(t.sp.advT) + '</h2><div class="grid g240 mt-l">' +
      t.sp.advs.map(function (a) { return '<div class="adv"><span class="okdot">' + CHK("#111", 18, 2.8) + "</span><h3>" + esc(a.t) + "</h3><p>" + esc(a.d) + "</p></div>"; }).join("") + "</div></div></section>";
    var faq = '<section class="sec sec--off"><div class="wrap split"><div style="flex:1 1 340px">' + kicker(t.sp.faqK) + '<h2 class="h2 h2--s">' + esc(t.sp.faqT) + '</h2><a class="btn btn-d mt-m" href="contact.html">' + esc(t.pp.askBtn) + '</a></div><div class="faq" style="flex:1.6 1 480px">' +
      faqs().map(function (f, i) {
        var open = i === 0;
        return '<div class="faq__item"><h3 style="font:inherit;letter-spacing:0"><button class="faq__q" type="button" id="fq' + i + '" aria-expanded="' + open + '" aria-controls="fa' + i + '" data-faq="' + i + '">' + esc(f.q) + '<span class="faq__ic">' + PLUS + '</span></button></h3><div class="faq__a" id="fa' + i + '" role="region" aria-labelledby="fq' + i + '"' + (open ? "" : " hidden") + ">" + esc(f.a) + "</div></div>";
      }).join("") + "</div></div></section>";
    var quote = '<section class="sec sec--white" id="devis" style="scroll-margin-top:76px"><div class="wrap split"><div style="flex:1 1 340px">' + kicker(t.form.k) + '<h2 class="h2 h2--s">' + esc(t.form.title) + '</h2><p class="lead">' + esc(t.form.lead) + "</p>" +
      (window.SparkStore.hasSupabase() ? "" : '<p class="note">' + INFO + esc(t.form.sim) + "</p>") +
      '</div><div style="flex:1.5 1 480px" id="quote-box">' + quoteBox() + "</div></div></section>";
    return hero + philo + dom + det + meth + adv + faq + quote;
  }

  function quoteBox() {
    var t = T();
    if (S.sent.quote) return okBox("quote", "dark", t.form.okT, sentMsg(t.form.okB), t.form.again);
    var svcOpts = services().map(function (s) { return '<option value="' + esc(s.t) + '">' + esc(s.t) + "</option>"; }).join("");
    return '<form class="form" data-form="quote" novalidate>' +
      '<div class="form-row"><div><label for="q-name">' + esc(t.form.name) + ' <span class="req" aria-hidden="true">*</span></label><input class="fld" id="q-name" name="name" type="text" required autocomplete="name"></div>' +
      '<div><label for="q-email">' + esc(t.form.email) + ' <span class="req" aria-hidden="true">*</span></label><input class="fld" id="q-email" name="email" type="email" required autocomplete="email"></div></div>' +
      '<div class="form-row"><div><label for="q-org">' + esc(t.form.org) + ' <span class="opt">(' + esc(t.form.opt) + ')</span></label><input class="fld" id="q-org" name="organisation" type="text" autocomplete="organization"></div>' +
      '<div><label for="q-need">' + esc(t.form.need) + ' <span class="req" aria-hidden="true">*</span></label><select class="fld" id="q-need" name="need" required><option value="">' + esc(t.form.needPh) + "</option>" + svcOpts + '<option value="' + esc(t.form.other) + '">' + esc(t.form.other) + "</option></select></div></div>" +
      '<div><label for="q-desc">' + esc(t.form.desc) + ' <span class="req" aria-hidden="true">*</span></label><textarea class="fld" id="q-desc" name="message" rows="5" required placeholder="' + esc(t.form.descPh) + '"></textarea></div>' +
      '<p class="form-err" role="alert" hidden></p>' +
      '<div class="form-foot"><span></span><button class="btn btn-d" type="submit">' + esc(t.form.submit) + AR + "</button></div></form>";
  }

  function contactBox() {
    var t = T();
    if (S.sent.contact) return okBox("contact", "light", t.ct.okT, sentMsg(t.ct.okB), t.ct.again);
    return '<form class="form form--white" data-form="contact" novalidate>' +
      '<div class="form-row"><div><label for="c-name">' + esc(t.form.name) + ' <span class="req" aria-hidden="true">*</span></label><input class="fld" id="c-name" name="name" type="text" required autocomplete="name"></div>' +
      '<div><label for="c-email">' + esc(t.form.email) + ' <span class="req" aria-hidden="true">*</span></label><input class="fld" id="c-email" name="email" type="email" required autocomplete="email"></div></div>' +
      '<div><label for="c-subj">' + esc(t.ct.subject) + '</label><select class="fld" id="c-subj" name="subject">' + t.ct.subjects.map(function (s) { return '<option value="' + esc(s) + '">' + esc(s) + "</option>"; }).join("") + "</select></div>" +
      '<div><label for="c-msg">' + esc(t.ct.message) + ' <span class="req" aria-hidden="true">*</span></label><textarea class="fld" id="c-msg" name="message" rows="6" required placeholder="' + esc(t.ct.msgPh) + '"></textarea></div>' +
      '<p class="form-err" role="alert" hidden></p>' +
      '<div class="form-foot"><p>' + (window.SparkStore.hasSupabase() ? "" : esc(t.form.sim)) + '</p><button class="btn btn-d" type="submit">' + esc(t.ct.send) + AR + "</button></div></form>";
  }

  function sentMsg(demoText) { return window.SparkStore.hasSupabase() ? (SEND_TXT[S.lang] || SEND_TXT.fr).ok : demoText; }
  function okBox(kind, tone, title, body, again) {
    return '<div class="ok ok--' + tone + '" role="status" tabindex="-1"><span class="ok__ic">' + CHK("#111", 28, 2.8) + "</span><h3>" + esc(title) + "</h3><p>" + esc(body) + '</p><button class="btn ' + (tone === "dark" ? "btn-y" : "btn-d") + '" type="button" data-again="' + kind + '">' + esc(again) + "</button></div>";
  }

  function pageProducts() {
    var t = T();
    var hero = phero(t.pp.k, t.pp.title, t.pp.lead);
    var cat = '<section class="sec sec--off" style="padding-top:clamp(48px,6vw,80px);padding-bottom:clamp(48px,6vw,80px)"><div class="wrap"><div id="pfilters">' + pFilters() + '</div><div class="grid g260 mt-m" id="pgrid">' + productGridHtml() + "</div></div></section>";
    var fiche = '<section class="sec sec--white" id="fiche" style="scroll-margin-top:76px"><div class="wrap" id="fiche-box">' + ficheHtml() + "</div></section>";
    return hero + cat + fiche;
  }
  function pFilters() {
    var t = T();
    return '<div class="chips" role="group" aria-label="' + esc(t.work.category) + '">' + ["all", "gestion", "saas", "mobile"].map(function (c) {
      return '<button type="button" class="chip" data-pcat="' + c + '" aria-pressed="' + (S.pcat === c) + '">' + esc(c === "all" ? t.pp.all : t.prd.cats[c]) + "</button>";
    }).join("") + "</div>";
  }
  function currentProduct(list) {
    list = list || products();
    return list.filter(function (p) { return p.id === S.product; })[0] || list[0] || null;
  }
  function productGridHtml() {
    var t = T(), list = products(), cur = currentProduct(list);
    var shown = list.filter(function (p) { return S.pcat === "all" || p.cat === S.pcat; });
    return (shown.length ? shown.map(function (p) {
      var sel = cur && cur.id === p.id;
      var img = safeUrl(p.image);
      return '<article class="prd prd--light card' + (sel ? " is-sel" : "") + '">' + (img ? '<img class="prd__media" src="' + esc(img) + '" alt="" loading="lazy">' : "") +
        '<div class="prd__top">' + ptile(p) + '<span class="badge badge--off">' + esc(p.catShort) + "</span></div>" +
        "<div><h3>" + esc(p.name) + '</h3><p class="prd__meta"><span>' + esc(t.prd.by) + "</span>" + '</p></div><p class="prd__tag">' + esc(p.tag) + "</p>" +
        '<button class="btn btn-d btn-sm" type="button" data-product="' + esc(p.id) + '" aria-pressed="' + !!sel + '">' + esc(t.pp.sel) + "</button></article>";
    }).join("") : emptyBox()) +
      '<article class="prd prd--next"><span class="ptile ptile--next">' + PLUS + "</span><h3 style=\"font-size:19px;font-weight:600\">" + esc(t.pp.nextT) + '</h3><p class="prd__tag" style="color:var(--muted);flex:1">' + esc(t.pp.nextB) + '</p><a class="btn btn-o btn-sm" href="contact.html">' + esc(t.pp.nextBtn) + "</a></article>";
  }
  function ficheHtml() {
    var t = T(), p = currentProduct();
    if (!p) return emptyBox();
    var img = safeUrl(p.image);
    var mock = '<div class="fiche__mock" aria-hidden="true"><div style="display:grid;gap:8px;align-content:start"><i style="height:10px;width:70%;background:' + esc(p.color) + '"></i><i></i><i style="width:80%"></i><i style="width:60%"></i></div><div style="display:grid;gap:8px"><div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px"><i style="height:44px;background:#fff;border:1px solid #E4E4DE"></i><i style="height:44px;background:#fff;border:1px solid #E4E4DE"></i><i style="height:44px;background:#FFC928"></i></div><i style="height:58px;background:#fff;border:1px solid #E4E4DE"></i></div></div>';
    return kicker(p.name) +
      '<div class="fiche"><div class="fiche__id" style="background:' + esc(p.color) + '">' +
      '<div class="prd__top" style="flex-wrap:wrap">' + ptile(p, "fiche__tile") + "</div>" +
      "<div><h2>" + esc(p.name) + '</h2><p style="font-size:14px;margin-top:8px;color:rgba(245,245,242,.85)">' + esc(p.catLabel) + ", " + esc(t.prd.by) + '</p></div><p style="font-size:18px;line-height:1.6;max-width:520px">' + esc(p.tag) + "</p>" +
      (img ? '<img class="fiche__img" src="' + esc(img) + '" alt="' + esc(p.name) + '">' : mock) + "</div>" +
      '<div class="fiche__side">' + ficheSide(p) + "</div></div>";
  }

  function pageAbout() {
    var t = T(), st = S.content.settings, ab = about();
    var hero = '<section class="phero phero--logo"><div class="wrap phero__in"><div><p class="eyebrow">' + esc(t.ab.k) + "</p><h1>" + esc(ab.title) + '</h1></div><img src="' + esc(safeUrl(st.logoIcon)) + '" alt="" width="200" height="200"></div></section>';
    var story = '<section class="sec sec--off"><div class="wrap split"><div style="flex:1 1 300px">' + kicker(t.ab.storyK) + '</div><div style="flex:2 1 520px"><p class="story-lead">' + esc(ab.story) + '</p><p class="body-l" style="margin-top:24px">' + esc(ab.story2) + "</p></div></div></section>";
    var mv = '<section class="sec sec--white"><div class="wrap mv"><div style="background:var(--y)"><p class="k">' + esc(t.ab.missionT) + "</p><blockquote>« " + esc(ab.mission) + ' »</blockquote></div><div style="background:var(--k);color:#F5F5F2"><p class="k" style="color:var(--y)">' + esc(t.ab.visionT) + "</p><blockquote>« " + esc(ab.vision) + " »</blockquote></div></div></section>";
    var vals = '<section class="sec sec--off"><div class="wrap">' + kicker(t.ab.valK) + '<h2 class="h2 h2--s">' + esc(t.ab.valT) + '</h2><div class="grid g220 mt-l">' +
      values().map(function (v, i) { return '<div class="val card"><p class="num">' + pad2(i + 1) + "</p><h3>" + esc(v.t) + '</h3><span class="bar"></span><p>' + esc(v.d) + "</p></div>"; }).join("") + "</div></div></section>";
    var inno = '<section class="sec sec--dark"><div class="wrap split"><div>' + kicker(t.ab.innovK) + '<h2 class="h2 h2--s">' + esc(t.ab.innovT) + '</h2><p class="body-l" style="color:#C9C9C4;margin-top:20px">' + esc(ab.innov) + "</p></div><div>" + kicker(t.ab.ambK) + '<h2 class="h2 h2--s">' + esc(t.ab.ambT) + '</h2><ol class="amb">' +
      (ab.ambs || []).map(function (a, i) { return "<li><b>" + pad2(i + 1) + "</b><span>" + esc(a) + "</span></li>"; }).join("") + "</ol></div></div></section>";
    return hero + story + mv + vals + inno;
  }

  function pageWork() {
    var t = T();
    return phero(t.wp.k, t.wp.title, t.work.lead) +
      '<section class="sec sec--off" style="padding-top:clamp(48px,6vw,80px)"><div class="wrap"><div id="wfilters">' + wFilters() + '</div><div id="detail" style="scroll-margin-top:96px">' + detailHtml() + '</div><div class="grid g300 mt-m" id="wgrid">' + workGridHtml("page") + "</div></div></section>";
  }
  function workGridHtml(mode) {
    var list = projects().filter(function (p) { return S.wcat === "all" || p.cat === S.wcat; });
    if (mode === "home") list = list.slice(0, 6);
    return list.length ? list.map(function (p) { return workCard(p, mode); }).join("") : emptyBox();
  }
  function detailHtml() {
    var t = T();
    var p = projects().filter(function (x) { return x.id === S.project; })[0];
    if (!p) return "";
    return '<article class="detail" aria-label="' + esc(p.t) + '"><div class="detail__media">' + thumb(p) + '</div><div class="detail__body">' +
"<h2>" + esc(p.t) + '</h2><p class="body-l" style="font-size:17px">' + esc(p.d) + "</p>" +
      '<dl class="facts"><div><dt>' + esc(t.work.category) + "</dt><dd>" + esc(p.catLabel) + "</dd></div><div><dt>" + esc(t.work.sector) + "</dt><dd>" + esc(p.s) + "</dd></div><div><dt>" + esc(t.work.stack) + "</dt><dd>" + esc(p.stack) + "</dd></div></dl>" +
      '<div class="btns" style="margin-top:auto;padding-top:8px">' + linkBtns(p, t.work.open) + '<a class="btn btn-d" href="services.html#devis">' + esc(t.cta.b1) + '</a><button class="btn btn-o" type="button" data-close-project>' + esc(t.work.close) + "</button></div></div></article>";
  }

  /* Coordonnées : une ligne n’apparaît que si l’information est renseignée dans l’admin. */
  function contactRows() {
    var t = T(), st = S.content.settings, rows = [];
    if (st.email) rows.push([t.ct.emailL, '<a href="mailto:' + esc(st.email) + '">' + esc(st.email) + "</a>"]);
    if (st.phone) rows.push([t.ct.phoneL, '<a href="tel:' + esc(String(st.phone).replace(/[^+\d]/g, "")) + '">' + esc(st.phone) + "</a>"]);
    if (st.whatsapp) rows.push([t.ct.whatsappL, '<a href="https://wa.me/' + esc(String(st.whatsapp).replace(/\D/g, "")) + '" target="_blank" rel="noopener noreferrer">' + esc(st.whatsapp) + "</a>"]);
    if (txt(st.address)) rows.push([t.ct.addrL, esc(txt(st.address))]);
    if (txt(st.hours)) rows.push([t.ct.hoursL, esc(txt(st.hours))]);
    return rows;
  }
  function pageContact() {
    var t = T(), rows = contactRows();
    var socials = socialButtons();
    var aside = rows.length || socials ? '<aside class="info">' + (rows.length ? '<h2>' + esc(t.ct.infoT) + "</h2><dl>" + rows.map(function (r) { return "<div><dt>" + esc(r[0]) + "</dt><dd>" + r[1] + "</dd></div>"; }).join("") + "</dl>" : "") +
      (socials ? '<h3 style="font-size:16px;font-weight:600;margin-top:' + (rows.length ? 28 : 0) + 'px">' + esc(t.ct.socialT) + '</h3><div class="socs">' + socials + "</div>" : "") + "</aside>" : "";
    return phero(t.ct.k, t.ct.title, t.ct.lead) +
      '<section class="sec sec--off" style="padding-top:clamp(48px,6vw,88px)"><div class="wrap" style="display:flex;flex-wrap:wrap;gap:20px;align-items:flex-start"><div style="flex:1.5 1 480px;min-width:0" id="contact-box">' + contactBox() + "</div>" + aside + "</div></section>";
  }

  function pageLegal(kind) {
    var t = T();
    var title = kind === "privacy" ? t.legal.privacyT : t.legal.legalT;
    return phero("SPARK – Créer", title, "") +
      '<section class="sec sec--white"><div class="wrap legal"><p>' + esc(kind === "privacy" ? t.legal.privacyB : t.legal.legalB) + '</p><a class="btn btn-d mt-m" href="index.html">' + esc(t.ui.backHome) + "</a></div></section>";
  }

  /* Réseaux sociaux : seuls ceux qui ont un lien (renseigné dans l’admin) apparaissent. */
  function socialList() {
    var map = S.content.settings.social || {};
    return (window.SparkStore.SOCIALS || []).filter(function (n) { return safeUrl(map[n.id]); });
  }
  function socialButtons() {
    var map = S.content.settings.social || {};
    return socialList().map(function (n) {
      return '<a class="soc" href="' + esc(safeUrl(map[n.id])) + '" target="_blank" rel="noopener noreferrer" aria-label="' + esc(n.label) + '" title="' + esc(n.label) + '" style="--brand:#' + n.color + '">' +
        '<img src="' + esc(window.SparkStore.socialIcon(n, "F5F5F2")) + '" alt="" width="20" height="20" loading="lazy" onerror="this.replaceWith(document.createTextNode(\'' + n.label.slice(0, 2) + '\'))"></a>';
    }).join("");
  }

  function cta() {
    var t = T();
    return '<section class="cta sec--yellow"><div class="wrap cta__in"><div><h2>' + esc(t.cta.title) + "</h2><p>" + esc(t.cta.body) + '</p></div><div class="btns"><a class="btn btn-d" href="services.html#devis">' + esc(t.cta.b1) + AR + '</a><a class="btn btn-o" href="produits.html">' + esc(t.cta.b2) + "</a></div></div></section>";
  }

  /* Colonne de droite de la fiche produit : seuls les blocs renseignés s’affichent. */
  function ficheSide(p) {
    var t = T(), out = "";
    if (p.feat.length || p.ben.length) {
      out += '<div class="panel">' +
        (p.feat.length ? "<h3>" + esc(t.pp.feat) + '</h3><ul class="feat">' + p.feat.map(function (f) { return '<li><span class="chk">' + CHK("#111", 12, 3) + "</span><span>" + esc(f) + "</span></li>"; }).join("") + "</ul>" : "") +
        (p.ben.length ? '<h3' + (p.feat.length ? ' style="margin-top:24px"' : "") + ">" + esc(t.pp.ben) + '</h3><ul class="bens">' + p.ben.map(function (b) { return "<li>" + CHK("#FFC928", 14, 3) + "<span>" + esc(b) + "</span></li>"; }).join("") + "</ul>" : "") + "</div>";
    }
    var btns = '<div class="btns" style="margin-top:' + (p.price || p.plan ? 22 : 0) + 'px">' + linkBtns(p, t.pp.open, "btn-sm") + '<a class="btn btn-o btn-sm" href="contact.html">' + esc(t.pp.askBtn) + "</a></div>";
    out += '<div class="price">' + (p.price ? '<h3 style="font-size:18px;font-weight:600">' + esc(t.pp.price) + '</h3><p class="price__v">' + esc(p.price) + " <small>" + esc(p.per) + "</small></p>" : "") +
      (p.plan ? '<p class="price__k">' + esc(t.pp.plan) + '</p><p style="margin-top:6px;font-size:15px;line-height:1.6;color:#E5E5E0">' + esc(p.plan) + "</p>" : "") + btns + "</div>";
    return out;
  }

  function footer() {
    var t = T(), st = S.content.settings, prods = products();
    return '<footer class="ftr"><div class="wrap ftr__in"><div class="ftr__cols">' +
      '<div class="ftr__brand"><img src="' + esc(safeUrl(st.logoWide)) + '" alt="SPARK – Créer" width="167" height="60"><p>' + esc(t.foot.about) + "</p>" + (socialList().length ? '<p class="ftr__cap">' + esc(t.foot.social) + '</p><div class="socs">' + socialButtons() + "</div>" : "") + "</div>" +
      '<nav class="ftr__col" aria-label="' + esc(t.foot.nav) + '"><h4>' + esc(t.foot.nav) + '</h4><div class="ftr__links">' + PAGES.map(function (p) { return '<a class="flk" href="' + p[1] + '">' + esc(t.nav[p[0]]) + "</a>"; }).join("") + "</div></nav>" +
      '<div class="ftr__col"><h4>' + esc(t.foot.svc) + '</h4><div class="ftr__links">' + services().slice(0, 5).map(function (s) { return '<a class="flk" href="services.html#svc-' + encodeURIComponent(s.id) + '">' + esc(s.t) + "</a>"; }).join("") + "</div></div>" +
      (prods.length ? '<div class="ftr__col"><h4>' + esc(t.foot.prd) + '</h4><div class="ftr__links">' + prods.map(function (p) { return '<a class="flk" href="produits.html#' + encodeURIComponent(p.id) + '">' + esc(p.name) + "</a>"; }).join("") + "</div></div>" : "") +
      '<div class="ftr__col"><h4>' + esc(t.foot.contact) + "</h4>" +
      (st.email ? '<p style="font-size:14.5px;margin-top:12px;word-break:break-word">' + esc(st.email) + "</p>" : "") + (st.phone ? '<p style="font-size:14.5px;margin-top:6px">' + esc(st.phone) + "</p>" : "") + '<a class="flk" href="contact.html" style="color:var(--y);font-weight:600;margin-top:6px">' + esc(t.nav.cta) + "</a></div></div>" +
      '<div class="ftr__bottom"><p>© ' + new Date().getFullYear() + " SPARK – Créer. " + esc(t.foot.rights) + '</p><div class="ftr__legal"><a class="flk" href="mentions-legales.html">' + esc(t.foot.legal) + '</a><a class="flk" href="confidentialite.html">' + esc(t.foot.privacy) + "</a></div></div></div></footer>";
  }

  /* ---------------------------- rendu global ---------------------------- */
  function pageBody() {
    switch (PAGE) {
      case "services": return pageServices();
      case "products": return pageProducts();
      case "about": return pageAbout();
      case "work": return pageWork();
      case "contact": return pageContact();
      case "legal": return pageLegal("legal");
      case "privacy": return pageLegal("privacy");
      default: return pageHome();
    }
  }

  function updateMeta() {
    var t = T();
    var titles = { home: "SPARK – Créer · " + t.hero.t1 + " " + t.hero.t2, legal: t.legal.legalT + " · SPARK – Créer", privacy: t.legal.privacyT + " · SPARK – Créer" };
    var descs = { home: t.hero.lead, services: t.sp.lead, products: t.pp.lead, about: about().story, work: t.work.lead, contact: t.ct.lead, legal: t.legal.legalB, privacy: t.legal.privacyB };
    document.documentElement.lang = S.lang;
    document.title = titles[PAGE] || (t.nav[PAGE] + " · SPARK – Créer");
    var m = document.querySelector('meta[name="description"]');
    if (m) m.setAttribute("content", descs[PAGE] || t.foot.about);
    var skip = document.querySelector(".skip");
    if (skip) skip.textContent = t.ui.skip;
  }

  /* Conserve la saisie des formulaires lors d’un changement de langue. */
  function snapshotForms() {
    var snap = {};
    APP.querySelectorAll("form[data-form] [name]").forEach(function (el) { snap[el.closest("form").dataset.form + ":" + el.name] = el.value; });
    return snap;
  }
  function restoreForms(snap) {
    APP.querySelectorAll("form[data-form] [name]").forEach(function (el) {
      var v = snap[el.closest("form").dataset.form + ":" + el.name];
      if (v != null) el.value = v;
    });
  }

  function render() {
    var snap = snapshotForms();
    var showCta = PAGE !== "contact" && PAGE !== "legal" && PAGE !== "privacy";
    APP.innerHTML = header() + '<main id="main" tabindex="-1">' + pageBody() + "</main>" + (showCta ? cta() : "") + footer();
    restoreForms(snap);
    updateMeta();
  }

  function refresh(id, html) { var el = document.getElementById(id); if (el) el.innerHTML = html; }

  function scrollToId(id, smooth) {
    var el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: smooth === false ? "auto" : "smooth", block: "start" });
  }

  var toastTimer;
  function toast(msg) {
    var old = document.querySelector(".toast"); if (old) old.remove();
    var d = document.createElement("div");
    d.className = "toast"; d.setAttribute("role", "status"); d.textContent = msg;
    document.body.appendChild(d);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { d.remove(); }, 3400);
  }

  /* --------------------------- interactions --------------------------- */
  function applyHash(smooth) {
    var h = decodeURIComponent(location.hash.replace(/^#/, ""));
    if (!h) return;
    if (PAGE === "products" && S.content.products.some(function (p) { return p.id === h; })) {
      S.product = h; S.pcat = "all";
      refresh("pfilters", pFilters()); refresh("pgrid", productGridHtml()); refresh("fiche-box", ficheHtml());
      scrollToId("fiche", smooth); return;
    }
    if (PAGE === "work" && S.content.projects.some(function (p) { return p.id === h; })) {
      S.project = h; S.wcat = "all";
      refresh("wfilters", wFilters()); refresh("detail", detailHtml()); refresh("wgrid", workGridHtml("page"));
      scrollToId("detail", smooth); return;
    }
    scrollToId(h, smooth);
  }

  APP.addEventListener("click", function (e) {
    var el;
    if ((el = e.target.closest("#burger"))) {
      var hdr = document.getElementById("hdr"), open = !hdr.classList.contains("is-open");
      hdr.classList.toggle("is-open", open);
      el.setAttribute("aria-expanded", open);
      el.setAttribute("aria-label", open ? T().nav.close : T().nav.open);
      el.innerHTML = open ? CLOSE : BURGER;
      return;
    }
    if ((el = e.target.closest("[data-faq]"))) {
      var exp = el.getAttribute("aria-expanded") === "true";
      el.setAttribute("aria-expanded", !exp);
      document.getElementById(el.getAttribute("aria-controls")).hidden = exp;
      return;
    }
    if ((el = e.target.closest("[data-pcat]"))) {
      S.pcat = el.dataset.pcat; refresh("pfilters", pFilters()); refresh("pgrid", productGridHtml()); return;
    }
    if ((el = e.target.closest("[data-product]"))) {
      S.product = el.dataset.product;
      history.replaceState(null, "", "#" + encodeURIComponent(S.product));
      refresh("pgrid", productGridHtml()); refresh("fiche-box", ficheHtml()); scrollToId("fiche"); return;
    }
    if ((el = e.target.closest("[data-wcat]"))) {
      S.wcat = el.dataset.wcat; refresh("wfilters", wFilters()); refresh("wgrid", workGridHtml(PAGE === "work" ? "page" : "home")); return;
    }
    if ((el = e.target.closest("[data-project]"))) {
      S.project = el.dataset.project;
      history.replaceState(null, "", "#" + encodeURIComponent(S.project));
      refresh("detail", detailHtml()); refresh("wgrid", workGridHtml("page")); scrollToId("detail"); return;
    }
    if (e.target.closest("[data-close-project]")) {
      S.project = null; history.replaceState(null, "", location.pathname + location.search);
      refresh("detail", ""); refresh("wgrid", workGridHtml("page")); return;
    }
    if ((el = e.target.closest("[data-again]"))) {
      var k = el.dataset.again; S.sent[k] = false;
      refresh(k === "quote" ? "quote-box" : "contact-box", k === "quote" ? quoteBox() : contactBox());
      var f = document.querySelector('form[data-form="' + k + '"] .fld'); if (f) f.focus();
      return;
    }
    /* Ferme le menu mobile après un clic sur un lien d’ancre de la même page. */
    if (e.target.closest(".mnav a")) document.getElementById("hdr").classList.remove("is-open");
  });

  APP.addEventListener("change", function (e) {
    if (e.target.id === "lang-select") {
      S.lang = e.target.value;
      try { localStorage.setItem(C.langStorageKey, S.lang); } catch (err) {}
      render();
      var sel = document.getElementById("lang-select"); if (sel) sel.focus();
    }
  });

  APP.addEventListener("submit", async function (e) {
    var form = e.target.closest("form[data-form]");
    if (!form) return;
    e.preventDefault();
    var err = form.querySelector(".form-err");
    if (!form.checkValidity()) { form.reportValidity(); return; }
    var kind = form.dataset.form;
    var data = Object.fromEntries(new FormData(form).entries());
    var btn = form.querySelector('[type="submit"]');
    btn.disabled = true;
    try {
      await window.SparkStore.submitRequest({
        kind: kind, lang: S.lang, page: PAGE,
        name: (data.name || "").trim().slice(0, 200), email: (data.email || "").trim().slice(0, 200),
        organisation: (data.organisation || "").trim().slice(0, 200) || null,
        need: data.need || null, subject: data.subject || null,
        message: (data.message || "").trim().slice(0, 5000)
      });
      S.sent[kind] = true;
      var box = kind === "quote" ? "quote-box" : "contact-box";
      refresh(box, kind === "quote" ? quoteBox() : contactBox());
      var ok = document.querySelector("#" + box + " .ok"); if (ok) ok.focus();
    } catch (ex) {
      btn.disabled = false;
      err.hidden = false; err.textContent = (SEND_TXT[S.lang] || SEND_TXT.fr).err;
    }
  });

  window.addEventListener("hashchange", function () { applyHash(true); });

  /* ------------------------------ démarrage ------------------------------ */
  render();
  window.SparkStore.loadContent().then(function (res) {
    S.content = res.content; S.source = res.source;
    if (res.source !== "default") render();
    applyHash(false);
  });

})();
