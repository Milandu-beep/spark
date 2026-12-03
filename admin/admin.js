/* =====================================================================
   SPARK – Interface d’administration (JavaScript natif, module ES)
   ---------------------------------------------------------------------
   Deux modes, choisis automatiquement selon js/config.js :
   • Mode Supabase : connexion (e-mail + mot de passe) via Supabase Auth,
     vérification dans la table « admins », lecture/écriture du contenu
     dans « site_content », images dans le bucket Storage, lecture des
     demandes reçues dans « contact_requests ».
   • Mode démo (Supabase non configuré) : pas d’authentification ; le
     contenu modifié est enregistré dans ce navigateur et peut être
     exporté en js/content.js pour être publié.
   ===================================================================== */
const C = window.SPARK_CONFIG;
const LANGS = window.SPARK_LANGS;
const I18N = window.SPARK_I18N;
const Store = window.SparkStore;
const ROOT = document.getElementById("admin");
const LANG_CODES = LANGS.map((l) => l.code);

const CAT_OPTS = Object.entries(I18N.fr.prd.catsLong);         // gestion / saas / mobile
const WCAT_OPTS = Object.entries(I18N.fr.work.cats);           // web / app / digit / auto
const THEME_OPTS = [["0", "Sombre"], ["1", "Clair"], ["2", "Jaune"]];
const ICONS = [
  ["Écran (site web)", "M3 4h18v12H3z M8 20h8 M12 16v4"],
  ["Fenêtre (application web)", "M3 3h18v18H3z M3 9h18 M9 21V9"],
  ["Téléphone (mobile)", "M7 2h10v20H7z M11 18h2"],
  ["Document (digitalisation)", "M14 2H6v20h12V6z M14 2v4h4 M9 13h6 M9 17h4"],
  ["Flèche circulaire (automatisation)", "M21 12a9 9 0 1 1-3-6.7 M21 3v6h-6"],
  ["Blocs (sur mesure)", "M4 4h7v7H4z M13 4h7v7h-7z M4 13h7v7H4z M16.5 13v7 M13 16.5h7"],
  ["Bulle (conseil)", "M21 12a8 8 0 0 1-11.6 7.1L4 21l1.9-5.4A8 8 0 1 1 21 12z"],
  ["Courbe (visibilité)", "M3 17l6-6 4 4 8-8 M15 7h6v6"],
  ["Bouclier (sécurité)", "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"],
  ["Base de données", "M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3z M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6 M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"],
  ["Formation (chapeau)", "M2 9l10-5 10 5-10 5z M6 11v5c3 2 9 2 12 0v-5"]
];
const TABS = [
  ["dash", "Tableau de bord"], ["general", "Général & coordonnées"], ["products", "Produits"],
  ["projects", "Réalisations"], ["services", "Services"], ["requests", "Demandes reçues"], ["data", "Import / export"]
];

let sb = null;      // client Supabase (mode Supabase uniquement)
let user = null;    // utilisateur connecté
const A = { view: "dash", open: { products: null, projects: null, services: null }, editLang: "fr", draft: null, dirty: false, savedAt: null, requests: null, source: "" };

/* ------------------------------ utilitaires ------------------------------ */
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const getP = (o, path) => path.split(".").reduce((x, k) => (x == null ? undefined : x[k]), o);
function setP(o, path, val) {
  const ks = path.split(".");
  let x = o;
  for (let i = 0; i < ks.length - 1; i++) {
    if (x[ks[i]] == null) x[ks[i]] = /^\d+$/.test(ks[i + 1]) ? [] : {};
    x = x[ks[i]];
  }
  x[ks[ks.length - 1]] = val;
}
const slugify = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "element";
function uniqueId(coll, base, exceptIndex) {
  const ids = A.draft[coll].filter((_, i) => i !== exceptIndex).map((x) => x.id);
  let id = slugify(base), n = 2;
  while (ids.includes(id)) id = slugify(base) + "-" + n++;
  return id;
}
const previewUrl = (u) => (!u ? "" : /^(https?:|data:|\/)/i.test(u) ? u : "../" + u);
const blankLangs = (tpl) => Object.fromEntries(LANG_CODES.map((l) => [l, JSON.parse(JSON.stringify(tpl))]));
const fmtDate = (d) => { try { return new Date(d).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" }); } catch (e) { return d; } };

let toastTimer;
function toast(msg, isErr) {
  document.querySelector(".toast")?.remove();
  const d = document.createElement("div");
  d.className = "toast" + (isErr ? " err" : "");
  d.setAttribute("role", isErr ? "alert" : "status");
  d.textContent = msg;
  document.body.appendChild(d);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => d.remove(), isErr ? 7000 : 3500);
}
function markDirty() { A.dirty = true; updateState(); }
function updateState() {
  const el = document.getElementById("state");
  if (!el) return;
  el.className = "state" + (A.dirty ? " dirty" : A.savedAt ? " saved" : "");
  el.textContent = A.dirty ? "Modifications non enregistrées" : A.savedAt ? "Enregistré · " + fmtDate(A.savedAt) : "Aucune modification";
}
function fatal(msg) { ROOT.innerHTML = `<div class="login"><div class="login__card"><h1>Administration</h1><p class="banner" role="alert" style="margin-top:16px">${esc(msg)}</p></div></div>`; }

/* ------------------------------ démarrage ------------------------------ */
async function boot() {
  if (Store.hasSupabase()) {
    try {
      const mod = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm");
      sb = mod.createClient(C.supabaseUrl, C.supabaseAnonKey);
    } catch (e) {
      return fatal("Impossible de charger la bibliothèque Supabase. Vérifiez votre connexion internet.");
    }
    const { data } = await sb.auth.getSession();
    if (!data.session) return renderLogin();
    return afterLogin(data.session.user);
  }
  await loadDraft();
  renderShell();
}

async function afterLogin(u) {
  user = u;
  const { data, error } = await sb.from("admins").select("user_id").eq("user_id", u.id).maybeSingle();
  if (error || !data) return renderLogin("Ce compte (" + u.email + ") n’a pas les droits d’administration. Ajoutez-le à la table « admins » (voir DOCUMENTATION.md).", true);
  await loadDraft();
  renderShell();
}

async function loadDraft() {
  if (sb) {
    const { data, error } = await sb.from(C.contentTable).select("data, updated_at").eq("id", C.contentRowId).maybeSingle();
    if (error) toast("Lecture du contenu impossible : " + error.message, true);
    A.draft = Store.normalize(data && data.data);
    A.source = data ? "supabase" : "default";
    A.savedAt = data ? data.updated_at : null;
  } else {
    const r = await Store.loadContent();
    A.draft = r.content;
    A.source = r.source;
  }
}

/* ------------------------------ connexion ------------------------------ */
function renderLogin(msg, signedIn) {
  ROOT.innerHTML = `<div class="login"><div class="login__card">
    <img src="../assets/img/logo-wide.png" alt="SPARK – Créer">
    <h1>Administration</h1><p class="s">Connectez-vous avec votre compte administrateur.</p>
    ${msg ? `<p class="banner" role="alert" style="margin-top:16px">${esc(msg)}</p>` : ""}
    ${signedIn ? `<div class="row" style="margin-top:16px"><button class="btn" data-act="logout">Se déconnecter</button></div>` : `
    <form id="login-form" novalidate>
      <div><label class="l" for="lg-email">Adresse e-mail</label><input class="fld" id="lg-email" name="email" type="email" required autocomplete="username"></div>
      <div><label class="l" for="lg-pass">Mot de passe</label><input class="fld" id="lg-pass" name="password" type="password" required autocomplete="current-password"></div>
      <button class="btn btn-d" type="submit">Se connecter</button>
      <p class="hint" id="lg-err" role="alert"></p>
    </form>`}
    <p class="hint" style="margin-top:18px"><a href="../index.html">← Retour au site</a></p>
  </div></div>`;
  document.getElementById("lg-email")?.focus();
}

async function doLogin(form) {
  const err = document.getElementById("lg-err");
  if (!form.checkValidity()) { form.reportValidity(); return; }
  const btn = form.querySelector("button"); btn.disabled = true; err.textContent = "";
  const { data, error } = await sb.auth.signInWithPassword({ email: form.email.value.trim(), password: form.password.value });
  btn.disabled = false;
  if (error) { err.textContent = "Connexion refusée : " + error.message; return; }
  afterLogin(data.user);
}

/* ------------------------------ structure ------------------------------ */
function renderShell() {
  ROOT.innerHTML = `<div class="shell">
    <aside class="side" aria-label="Sections">
      <div class="side__logo"><img src="../assets/img/logo-icon.png" alt=""><div>SPARK<small>Administration</small></div></div>
      ${TABS.map(([id, label]) => `<button class="tab" type="button" data-act="tab" data-v="${id}"${A.view === id ? ' aria-current="page"' : ""}>${esc(label)}${countFor(id)}</button>`).join("")}
      <div class="side__foot">${user ? esc(user.email) + `<div class="row" style="margin-top:8px"><button class="btn btn-sm" data-act="logout">Déconnexion</button></div>` : "Mode démo (sans connexion)"}</div>
    </aside>
    <div>
      <header class="top">
        <h1>${esc((TABS.find((t) => t[0] === A.view) || TABS[0])[1])}</h1>
        <span class="state" id="state"></span>
        <a class="btn" href="../index.html" target="_blank" rel="noopener">Voir le site ↗</a>
        <button class="btn btn-y" type="button" data-act="save">${sb ? "Publier les modifications" : "Enregistrer"}</button>
      </header>
      <main class="content" id="view"></main>
    </div></div>`;
  renderView();
  updateState();
}
function countFor(id) {
  const n = id === "products" ? A.draft.products.length : id === "projects" ? A.draft.projects.length : id === "services" ? A.draft.services.length : id === "requests" && A.requests ? A.requests.filter((r) => r.status !== "done").length : null;
  return n == null ? "" : `<span class="count">${n}</span>`;
}

function demoBanner() {
  return sb ? "" : `<div class="banner"><span>⚠</span><div><b>Mode démo — aucune authentification.</b> Les modifications sont enregistrées dans <i>ce navigateur</i> uniquement. Pour les publier : <b>Import / export › Télécharger content.js</b>, puis remplacez <code>js/content.js</code> sur l’hébergement. Branchez Supabase pour une vraie connexion admin (voir DOCUMENTATION.md).</div></div>`;
}

function renderView() {
  const v = document.getElementById("view");
  if (!v) return;
  const views = { dash: viewDash, general: viewGeneral, products: () => viewList("products"), projects: () => viewList("projects"), services: () => viewList("services"), requests: viewRequests, data: viewData };
  v.innerHTML = demoBanner() + (views[A.view] || viewDash)();
  if (A.view === "requests" && A.requests === null) loadRequests();
}

/* ------------------------------ composants de formulaire ------------------------------ */
let uid = 0;
function field(path, label, opts = {}) {
  const id = "f" + uid++;
  const v = getP(A.draft, path);
  const attrs = `id="${id}" data-bind="${path}"${opts.slug ? ` data-slug="${opts.coll}:${opts.index}"` : ""}${opts.max ? ` maxlength="${opts.max}"` : ""}${opts.ph ? ` placeholder="${esc(opts.ph)}"` : ""}`;
  let input;
  if (opts.type === "textarea") input = `<textarea class="fld" ${attrs} rows="${opts.rows || 3}">${esc(v || "")}</textarea>`;
  else if (opts.type === "lines") input = `<textarea class="fld" ${attrs} data-lines rows="4">${esc((v || []).join("\n"))}</textarea>`;
  else input = `<input class="fld" type="${opts.type || "text"}" ${attrs} value="${esc(v == null ? "" : v)}">`;
  return `<div><label class="l" for="${id}">${esc(label)}</label>${input}${opts.hint ? `<p class="hint">${esc(opts.hint)}</p>` : ""}</div>`;
}
function select(path, label, value, options, hint) {
  const id = "f" + uid++;
  return `<div><label class="l" for="${id}">${esc(label)}</label><select class="fld" id="${id}" data-bind="${path}"${path.endsWith(".theme") ? " data-num" : ""}>${options.map(([k, l]) => `<option value="${esc(k)}"${String(k) === String(value) ? " selected" : ""}>${esc(l)}</option>`).join("")}</select>${hint ? `<p class="hint">${esc(hint)}</p>` : ""}</div>`;
}
function check(path, label, checked) {
  return `<label class="check"><input type="checkbox" data-bind="${path}"${checked ? " checked" : ""}> ${esc(label)}</label>`;
}
function colorField(path, label, value) {
  const id = "f" + uid++;
  return `<div><label class="l" for="${id}">${esc(label)}</label><div class="color"><input type="color" id="${id}" data-bind="${path}" value="${esc(value || "#333333")}"><input class="fld" type="text" value="${esc(value || "")}" aria-label="${esc(label)} (hexadécimal)" data-bind="${path}" data-hex maxlength="7"></div></div>`;
}
function imgField(path, label, hint, kind) {
  const v = getP(A.draft, path) || "";
  const pv = previewUrl(v);
  const isData = v.startsWith("data:");
  return `<div><span class="l">${esc(label)}</span><div class="imgf">
    <div class="imgf__pv" data-pv="${path}">${pv ? `<img src="${esc(pv)}" alt="">` : "Aucune image"}</div>
    <div>
      <input class="fld" type="text" data-bind="${path}" data-img value="${isData ? "" : esc(v)}" placeholder="${isData ? "Image téléversée (intégrée)" : "https://… ou assets/img/…"}" aria-label="${esc(label)} : adresse de l’image">
      <div class="row"><label class="btn btn-sm upl">Téléverser une image…<input type="file" accept="image/png,image/jpeg,image/webp" data-upload="${path}" data-kind="${kind || "photo"}"></label>
      ${v ? `<button class="btn btn-sm btn-danger" type="button" data-act="clear-img" data-path="${path}">Retirer</button>` : ""}</div>
      <p class="hint">${esc(hint)}</p>
    </div></div></div>`;
}
function langComplete(map, keys) {
  return (l) => keys.every((k) => { const v = map && map[l] && map[l][k]; return Array.isArray(v) ? v.length > 0 : !!(v && String(v).trim()); });
}
function langBar(isDone) {
  return `<div class="langbar" role="group" aria-label="Langue d’édition"><span class="hint" style="margin:0 6px 0 0">Langue :</span>${LANGS.map((l) => `<button type="button" data-act="lang" data-l="${l.code}" aria-pressed="${A.editLang === l.code}" title="${isDone && !isDone(l.code) ? "Traduction incomplète" : "Traduction complète"}">${isDone ? `<i class="${isDone(l.code) ? "" : "miss"}"></i>` : ""}${esc(l.short)}</button>`).join("")}</div>`;
}
function langBox(base, map, fields) {
  const L = A.editLang;
  const done = langComplete(map, fields.map((f) => f[0]));
  return `<div class="box-lang">${langBar(done)}<p>Textes · ${esc((LANGS.find((x) => x.code === L) || {}).label)}${L !== "fr" ? " — si un champ reste vide, le texte français s’affiche" : ""}</p>
    ${fields.map(([k, label, type]) => field(`${base}.i18n.${L}.${k}`, label, { type: type === "text" ? "text" : type })).join("")}</div>`;
}

/* ------------------------------ vues ------------------------------ */
function viewDash() {
  const d = A.draft;
  const vis = (arr) => arr.filter((x) => x.visible !== false).length;
  const noImg = d.products.filter((p) => !p.image).length + d.projects.filter((p) => !p.image).length;
  const demoFlags = d.products.filter((p) => p.demo !== false).length + d.projects.filter((p) => p.demo !== false).length;
  return `<div class="stats">
      <div class="stat"><b>${vis(d.products)}/${d.products.length}</b><span>produits visibles</span></div>
      <div class="stat"><b>${vis(d.projects)}/${d.projects.length}</b><span>réalisations visibles</span></div>
      <div class="stat"><b>${vis(d.services)}</b><span>services affichés</span></div>
      <div class="stat"><b>${A.requests ? A.requests.length : "—"}</b><span>demandes reçues</span></div>
    </div>
    <div class="card"><h2>Source du contenu</h2><p class="sub">${sb ? "Supabase · table « " + esc(C.contentTable) + " »" + (A.source === "default" ? " — aucune publication pour l’instant, le site affiche le contenu par défaut." : "") : A.source === "local" ? "Modifications locales de ce navigateur (mode démo)." : "Contenu par défaut (js/content.js)."}</p></div>
    <div class="card"><h2>Avant la mise en ligne</h2><p class="sub">Points à vérifier pour passer de la maquette au site réel.</p>
      <ul style="margin:14px 0 0;padding-left:18px;display:grid;gap:8px">
        <li>${d.settings.demoContact !== false ? "⬜" : "✅"} Remplacer les coordonnées fictives et décocher « coordonnées fictives » (Général).</li>
        <li>${demoFlags ? "⬜ " + demoFlags + " produit(s)/réalisation(s) portent encore le badge « démo »." : "✅ Plus aucun badge « démo »."}</li>
        <li>${noImg ? "⬜ " + noImg + " produit(s)/réalisation(s) sans image (un visuel généré s’affiche)." : "✅ Toutes les images sont renseignées."}</li>
        <li>${(d.settings.socials || []).every((s) => s.url) ? "✅" : "⬜"} Renseigner les liens des réseaux sociaux.</li>
        <li>${sb ? "✅ Supabase branché." : "⬜ Brancher Supabase (authentification, contenu, images, formulaires)."}</li>
        <li>⬜ Rédiger les mentions légales et la politique de confidentialité.</li>
      </ul></div>`;
}

function viewGeneral() {
  const s = A.draft.settings;
  const L = A.editLang;
  return `<div class="card"><h2>Identité visuelle</h2><p class="sub">Logos affichés dans l’en-tête, le pied de page et les visuels.</p><div class="sect">
      ${imgField("settings.logoWide", "Logo principal (horizontal)", "PNG sur fond noir ou transparent, environ 500×180 px.", "logo")}
      ${imgField("settings.logoIcon", "Icône de marque (carrée)", "PNG carré, 256×256 px minimum.", "logo")}
      ${imgField("settings.heroImage", "Image d’accueil (facultative)", "Remplace l’illustration du haut de la page d’accueil. Format 4:3, 1600×1200 px. Laissez vide pour garder l’illustration.", "photo")}
    </div></div>
    <div class="card"><h2>Coordonnées</h2><p class="sub">Affichées sur la page Contact et dans le pied de page.</p><div class="sect">
      <div class="grid2">${field("settings.email", "Adresse e-mail", { type: "email" })}${field("settings.phone", "Téléphone", { type: "tel" })}</div>
      ${check("settings.demoContact", "Afficher le badge « Coordonnées fictives — maquette »", s.demoContact !== false)}
      <div class="box-lang">${langBar(null)}<p>Adresse et horaires · ${esc((LANGS.find((x) => x.code === L) || {}).label)}</p>
        ${field("settings.address." + L, "Adresse")}${field("settings.hours." + L, "Horaires")}</div>
    </div></div>
    <div class="card"><h2>Réseaux sociaux</h2><p class="sub">Sans adresse, le bouton affiche « lien de démonstration ».</p><div class="sect">
      ${(s.socials || []).map((so, i) => `<div class="row" style="align-items:flex-end">
        <div style="flex:1 1 160px">${field(`settings.socials.${i}.label`, "Nom")}</div>
        <div style="flex:3 1 280px">${field(`settings.socials.${i}.url`, "Adresse (https://…)", { type: "url", ph: "https://" })}</div>
        <button class="btn btn-danger" type="button" data-act="del-social" data-i="${i}">Supprimer</button></div>`).join("")}
      <div><button class="btn" type="button" data-act="add-social">+ Ajouter un réseau</button></div>
    </div></div>`;
}

const LIST_META = {
  products: { title: "Produits", add: "Ajouter un produit", hint: "L’ordre ci-dessous est celui du site. Un nouveau produit est masqué jusqu’à ce que vous cochiez « Visible »." },
  projects: { title: "Réalisations", add: "Ajouter une réalisation", hint: "Ajoutez une image réelle pour remplacer le visuel généré. Décochez « démonstration » pour un projet réel." },
  services: { title: "Services", add: "Ajouter un service", hint: "Les services alimentent la page d’accueil, la page Services, le formulaire de devis et le pied de page." }
};

function viewList(coll) {
  const m = LIST_META[coll], arr = A.draft[coll];
  return `<div class="row" style="justify-content:space-between;margin-bottom:16px"><p class="hint" style="margin:0;max-width:640px">${esc(m.hint)}</p><button class="btn btn-d" type="button" data-act="add" data-coll="${coll}">+ ${esc(m.add)}</button></div>
    <div class="list">${arr.length ? arr.map((x, i) => itemCard(coll, x, i)).join("") : `<p class="empty">Aucun élément.</p>`}</div>`;
}

function itemCard(coll, x, i) {
  const open = A.open[coll] === i;
  const fr = (x.i18n && x.i18n.fr) || {};
  const title = coll === "products" ? x.name : fr.t || x.id;
  const sub = coll === "products" ? (I18N.fr.prd.catsLong[x.cat] || x.cat) : coll === "projects" ? (I18N.fr.work.cats[x.cat] || x.cat) + " · " + (fr.s || "") : fr.d || "";
  const img = previewUrl(coll === "products" ? x.logo || x.image : x.image);
  const thumb = coll === "services"
    ? `<span class="item__thumb" style="background:#111"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#FFC928" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${esc(x.icon)}"/></svg></span>`
    : `<span class="item__thumb" style="background:${esc(x.color || "#E7E7E1")}">${img ? `<img src="${esc(img)}" alt="">` : coll === "products" ? esc(x.mono) : ""}</span>`;
  return `<div class="item${open ? " open" : ""}"><div class="item__head">${thumb}
      <div class="item__title"><b>${esc(title)}</b><span>${esc(sub)}</span></div>
      ${x.visible === false ? `<span class="pill pill--off">Masqué</span>` : ""}${coll !== "services" && x.demo !== false ? `<span class="pill">Démo</span>` : ""}
      <button class="btn btn-ic" type="button" data-act="move" data-coll="${coll}" data-i="${i}" data-d="-1" aria-label="Monter"${i === 0 ? " disabled" : ""}>↑</button>
      <button class="btn btn-ic" type="button" data-act="move" data-coll="${coll}" data-i="${i}" data-d="1" aria-label="Descendre"${i === A.draft[coll].length - 1 ? " disabled" : ""}>↓</button>
      <button class="btn btn-sm${open ? " btn-d" : ""}" type="button" data-act="toggle" data-coll="${coll}" data-i="${i}" aria-expanded="${open}">${open ? "Fermer" : "Modifier"}</button>
      <button class="btn btn-sm btn-danger" type="button" data-act="del" data-coll="${coll}" data-i="${i}">Supprimer</button>
    </div>${open ? `<div class="item__body">${coll === "products" ? productForm(x, i) : coll === "projects" ? projectForm(x, i) : serviceForm(x, i)}</div>` : ""}</div>`;
}

function productForm(p, i) {
  const b = `products.${i}`;
  return `<div class="grid3">
      ${field(b + ".name", "Nom du produit")}
      ${field(b + ".mono", "Monogramme", { max: 3, hint: "2 lettres, affichées sans logo." })}
      ${colorField(b + ".color", "Couleur du produit", p.color)}
      ${select(b + ".cat", "Catégorie", p.cat, CAT_OPTS)}
      ${field(b + ".id", "Identifiant (lien)", { slug: true, coll: "products", index: i, hint: "produits.html#" + p.id })}
    </div>
    <div class="row">${check(b + ".visible", "Visible sur le site", p.visible !== false)}${check(b + ".demo", "Badge « Concept · démo » et tarif fictif", p.demo !== false)}</div>
    ${imgField(b + ".logo", "Logo du produit (remplace le monogramme)", "Carré, 256×256 px minimum.", "logo")}
    ${imgField(b + ".image", "Visuel du produit", "Capture d’écran ou visuel 16:10, 1600×1000 px conseillé. Affiché sur les cartes et la fiche.", "photo")}
    ${langBox(b, p.i18n, [["tag", "Accroche", "textarea"], ["ben", "Avantages (un par ligne)", "lines"], ["feat", "Fonctionnalités (une par ligne)", "lines"], ["price", "Prix affiché (ex. 19 $ ou Sur devis)", "text"], ["per", "Période (ex. / mois)", "text"], ["plan", "Modalités d’abonnement", "textarea"]])}`;
}
function projectForm(p, i) {
  const b = `projects.${i}`;
  return `<div class="grid3">
      ${select(b + ".cat", "Catégorie", p.cat, WCAT_OPTS)}
      ${select(b + ".theme", "Style du visuel généré", String(p.theme || 0), THEME_OPTS, "Utilisé quand il n’y a pas d’image.")}
      ${field(b + ".stack", "Technologies")}
      ${field(b + ".id", "Identifiant (lien)", { slug: true, coll: "projects", index: i, hint: "realisations.html#" + p.id })}
    </div>
    <div class="row">${check(b + ".visible", "Visible sur le site", p.visible !== false)}${check(b + ".demo", "Badge « Exemple de démonstration »", p.demo !== false)}</div>
    ${imgField(b + ".image", "Image du projet", "Capture 16:10, 1600×1000 px conseillé.", "photo")}
    ${langBox(b, p.i18n, [["t", "Titre", "text"], ["s", "Secteur", "text"], ["d", "Description", "textarea"]])}`;
}
function serviceForm(s, i) {
  const b = `services.${i}`;
  const known = ICONS.some((x) => x[1] === s.icon);
  return `<div class="grid2">
      ${select(b + ".icon", "Pictogramme", known ? s.icon : "", (known ? [] : [["", "Personnalisé"]]).concat(ICONS.map(([l, d]) => [d, l])))}
      ${field(b + ".icon", "Tracé SVG personnalisé (avancé)", { hint: "Attribut « d » d’une icône 24×24 (style Lucide)." })}
      ${field(b + ".id", "Identifiant (lien)", { slug: true, coll: "services", index: i, hint: "services.html#svc-" + s.id })}
    </div>
    <div class="row">${check(b + ".visible", "Visible sur le site", s.visible !== false)}</div>
    ${langBox(b, s.i18n, [["t", "Titre", "text"], ["d", "Description courte", "textarea"], ["x", "Détail (page Services)", "textarea"]])}`;
}

function viewRequests() {
  if (A.requests === null) return `<p class="empty">Chargement des demandes…</p>`;
  const head = `<div class="row" style="justify-content:space-between;margin-bottom:16px"><p class="hint" style="margin:0">${sb ? "Demandes envoyées depuis les formulaires du site (table « " + esc(C.requestsTable) + " »)." : "Mode démo : seules les demandes envoyées depuis ce navigateur apparaissent ici."}</p><button class="btn" type="button" data-act="reload-req">Actualiser</button></div>`;
  if (!A.requests.length) return head + `<p class="empty">Aucune demande pour le moment.</p>`;
  return head + `<div class="list">${A.requests.map((r) => `<article class="req">
      <div class="req__h"><span class="pill">${r.kind === "quote" ? "Devis" : "Contact"}</span><b>${esc(r.name)}</b>
        <a href="mailto:${esc(r.email)}">${esc(r.email)}</a>${r.status === "done" ? `<span class="pill" style="background:#ECFDF3;color:#166534">Traitée</span>` : ""}
        <span class="meta" style="margin-left:auto">${esc(fmtDate(r.created_at))} · ${esc((r.lang || "").toUpperCase())}</span></div>
      <p class="meta" style="margin-top:6px">${[r.organisation, r.need, r.subject].filter(Boolean).map(esc).join(" · ")}</p>
      <p class="m">${esc(r.message)}</p>
      <div class="row" style="margin-top:12px"><button class="btn btn-sm" type="button" data-act="req-status" data-id="${esc(r.id)}">${r.status === "done" ? "Marquer à traiter" : "Marquer traitée"}</button><button class="btn btn-sm btn-danger" type="button" data-act="req-del" data-id="${esc(r.id)}">Supprimer</button></div>
    </article>`).join("")}</div>`;
}

function viewData() {
  return `<div class="card"><h2>Exporter le contenu</h2><p class="sub">${sb ? "Sauvegarde du contenu publié (copie de sécurité)." : "Pour publier en mode démo : téléchargez <b>content.js</b> et remplacez le fichier <code>js/content.js</code> de l’hébergement. Les images téléversées sont intégrées au fichier."}</p>
      <div class="row" style="margin-top:14px"><button class="btn btn-d" type="button" data-act="export-js">Télécharger content.js</button><button class="btn" type="button" data-act="export-json">Télécharger content.json</button></div></div>
    <div class="card"><h2>Importer un contenu</h2><p class="sub">Fichier <b>.json</b> exporté depuis cette interface. Le contenu importé remplace le brouillon ; il faut ensuite ${sb ? "publier" : "enregistrer"}.</p>
      <div class="row" style="margin-top:14px"><label class="btn upl">Choisir un fichier .json…<input type="file" accept="application/json,.json" id="import-file"></label></div></div>
    <div class="card"><h2>Réinitialiser</h2><p class="sub">Revient au contenu d’origine de <code>js/content.js</code> (brouillon ; rien n’est perdu tant que vous n’avez pas ${sb ? "publié" : "enregistré"}).</p>
      <div class="row" style="margin-top:14px"><button class="btn btn-danger" type="button" data-act="reset">Revenir au contenu par défaut</button>${sb ? "" : `<button class="btn btn-danger" type="button" data-act="clear-local">Effacer les données de ce navigateur</button>`}</div></div>`;
}

/* ------------------------------ demandes ------------------------------ */
async function loadRequests() {
  if (sb) {
    const { data, error } = await sb.from(C.requestsTable).select("*").order("created_at", { ascending: false }).limit(300);
    if (error) { toast("Lecture des demandes impossible : " + error.message, true); A.requests = []; }
    else A.requests = data;
  } else {
    try { A.requests = JSON.parse(localStorage.getItem(C.localRequestsKey) || "[]"); } catch (e) { A.requests = []; }
  }
  if (A.view === "requests") renderShell();
}
async function updateRequest(id, patch, remove) {
  if (sb) {
    const q = sb.from(C.requestsTable);
    const { error } = remove ? await q.delete().eq("id", id) : await q.update(patch).eq("id", id);
    if (error) return toast("Action impossible : " + error.message, true);
  } else {
    let list = JSON.parse(localStorage.getItem(C.localRequestsKey) || "[]");
    list = remove ? list.filter((r) => String(r.id) !== String(id)) : list.map((r) => (String(r.id) === String(id) ? Object.assign(r, patch) : r));
    localStorage.setItem(C.localRequestsKey, JSON.stringify(list));
  }
  A.requests = null;
  loadRequests();
}

/* ------------------------------ images ------------------------------ */
async function compress(file, kind) {
  const maxW = kind === "logo" ? 800 : 1600;
  const url = URL.createObjectURL(file);
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
  const scale = Math.min(1, maxW / img.naturalWidth);
  const cv = document.createElement("canvas");
  cv.width = Math.round(img.naturalWidth * scale);
  cv.height = Math.round(img.naturalHeight * scale);
  cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
  URL.revokeObjectURL(url);
  const type = kind === "logo" ? "image/png" : "image/webp";
  let blob = await new Promise((r) => cv.toBlob(r, type, 0.85));
  if (!blob || blob.type !== type) blob = await new Promise((r) => cv.toBlob(r, "image/jpeg", 0.85));
  return blob;
}
const blobToDataUrl = (blob) => new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(blob); });

async function handleUpload(input) {
  const path = input.dataset.upload, file = input.files[0];
  if (!file) return;
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return toast("Format non pris en charge : utilisez PNG, JPG ou WebP.", true);
  if (file.size > 15e6) return toast("Image trop lourde (15 Mo maximum).", true);
  toast("Traitement de l’image…");
  let blob;
  try { blob = await compress(file, input.dataset.kind); } catch (e) { return toast("Image illisible.", true); }
  let url;
  if (sb) {
    const ext = blob.type.split("/")[1].replace("jpeg", "jpg");
    const name = `${path.split(".")[0]}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
    const { error } = await sb.storage.from(C.storageBucket).upload(name, blob, { contentType: blob.type, cacheControl: "31536000", upsert: false });
    if (error) return toast("Téléversement échoué : " + error.message, true);
    url = sb.storage.from(C.storageBucket).getPublicUrl(name).data.publicUrl;
  } else {
    url = await blobToDataUrl(blob);
    if (url.length > 800000) toast("Image volumineuse : en mode démo, le stockage du navigateur est limité (environ 5 Mo au total).");
  }
  setP(A.draft, path, url);
  markDirty();
  renderView();
  toast("Image mise à jour. N’oubliez pas d’" + (sb ? "publier." : "enregistrer."));
}

/* ------------------------------ enregistrement ------------------------------ */
async function save() {
  const btn = document.querySelector('[data-act="save"]');
  if (btn) btn.disabled = true;
  try {
    if (sb) {
      const { error } = await sb.from(C.contentTable).upsert({ id: C.contentRowId, data: A.draft, updated_at: new Date().toISOString(), updated_by: user.id });
      if (error) return toast("Publication impossible : " + error.message, true);
    } else {
      try { localStorage.setItem(C.localContentKey, JSON.stringify(A.draft)); }
      catch (e) { return toast("Stockage du navigateur plein : réduisez ou retirez des images, ou exportez le contenu.", true); }
    }
    A.dirty = false; A.savedAt = new Date().toISOString(); A.source = sb ? "supabase" : "local";
    updateState();
    toast(sb ? "Contenu publié : le site est à jour." : "Enregistré dans ce navigateur. Exportez content.js pour publier.");
  } finally { if (btn) btn.disabled = false; }
}

function download(name, text, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/* ------------------------------ ajout d’éléments ------------------------------ */
function addItem(coll) {
  const arr = A.draft[coll];
  if (coll === "products") arr.push({ id: uniqueId("products", "nouveau-produit"), name: "Nouveau produit", mono: "Np", color: "#1F4E79", cat: "saas", logo: "", image: "", visible: false, demo: true, i18n: blankLangs({ tag: "", ben: [], feat: [], plan: "", price: "", per: "" }) });
  if (coll === "projects") arr.push({ id: uniqueId("projects", "nouveau-projet"), cat: "web", theme: 0, stack: "", image: "", visible: false, demo: false, i18n: blankLangs({ t: "Nouveau projet", s: "", d: "" }) });
  if (coll === "services") arr.push({ id: uniqueId("services", "nouveau-service"), icon: ICONS[0][1], visible: false, i18n: blankLangs({ t: "Nouveau service", d: "", x: "" }) });
  A.open[coll] = arr.length - 1;
  A.editLang = "fr";
  markDirty();
  renderShell();
  document.querySelector(".item.open")?.scrollIntoView({ behavior: "smooth", block: "start" });
}

/* ------------------------------ événements ------------------------------ */
ROOT.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-act]");
  if (!b || b.disabled) return;
  const act = b.dataset.act, coll = b.dataset.coll, i = Number(b.dataset.i);
  switch (act) {
    case "tab": A.view = b.dataset.v; renderShell(); window.scrollTo(0, 0); break;
    case "save": save(); break;
    case "logout": if (A.dirty && !confirm("Des modifications ne sont pas publiées. Se déconnecter quand même ?")) return; await sb.auth.signOut(); location.reload(); break;
    case "lang": A.editLang = b.dataset.l; renderView(); break;
    case "toggle": A.open[coll] = A.open[coll] === i ? null : i; renderView(); break;
    case "add": addItem(coll); break;
    case "move": {
      const arr = A.draft[coll], j = i + Number(b.dataset.d);
      if (j < 0 || j >= arr.length) return;
      [arr[i], arr[j]] = [arr[j], arr[i]];
      if (A.open[coll] === i) A.open[coll] = j; else if (A.open[coll] === j) A.open[coll] = i;
      markDirty(); renderView(); break;
    }
    case "del":
      if (!confirm("Supprimer cet élément ? (définitif après " + (sb ? "publication" : "enregistrement") + ")")) return;
      A.draft[coll].splice(i, 1); A.open[coll] = null; markDirty(); renderShell(); break;
    case "clear-img": setP(A.draft, b.dataset.path, ""); markDirty(); renderView(); break;
    case "add-social": A.draft.settings.socials = (A.draft.settings.socials || []).concat([{ label: "", url: "" }]); markDirty(); renderView(); break;
    case "del-social": A.draft.settings.socials.splice(i, 1); markDirty(); renderView(); break;
    case "reload-req": A.requests = null; renderView(); break;
    case "req-status": { const r = A.requests.find((x) => String(x.id) === b.dataset.id); updateRequest(b.dataset.id, { status: r && r.status === "done" ? "new" : "done" }); break; }
    case "req-del": if (confirm("Supprimer cette demande ?")) updateRequest(b.dataset.id, null, true); break;
    case "export-json": download("content.json", JSON.stringify(A.draft, null, 2), "application/json"); break;
    case "export-js": download("content.js", "/* Contenu SPARK exporté depuis l’admin le " + new Date().toLocaleString("fr-FR") + " */\nwindow.SPARK_DEFAULT_CONTENT = " + JSON.stringify(A.draft, null, 2) + ";\n", "text/javascript"); break;
    case "reset": if (confirm("Remplacer le brouillon par le contenu par défaut ?")) { A.draft = Store.normalize(null); A.open = { products: null, projects: null, services: null }; markDirty(); renderShell(); } break;
    case "clear-local": if (confirm("Effacer le contenu et les demandes enregistrés dans ce navigateur ?")) { localStorage.removeItem(C.localContentKey); localStorage.removeItem(C.localRequestsKey); A.dirty = false; location.reload(); } break;
  }
});

function applyBind(el) {
  let v;
  if (el.type === "checkbox") v = el.checked;
  else if (el.dataset.lines != null) v = el.value.split("\n").map((s) => s.trim()).filter(Boolean);
  else if (el.dataset.num != null) v = Number(el.value);
  else v = el.value;
  if (el.dataset.hex != null && !/^#[0-9a-f]{6}$/i.test(v)) return;
  setP(A.draft, el.dataset.bind, v);
  markDirty();
  if (el.dataset.img != null) {
    const pv = ROOT.querySelector(`[data-pv="${CSS.escape(el.dataset.bind)}"]`);
    const u = previewUrl(v);
    if (pv) pv.innerHTML = u ? `<img src="${esc(u)}" alt="">` : "Aucune image";
  }
}

ROOT.addEventListener("input", (e) => {
  const el = e.target;
  if (!el.dataset || !el.dataset.bind || el.type === "checkbox" || el.tagName === "SELECT" || el.dataset.slug != null) return;
  applyBind(el);
});
ROOT.addEventListener("change", (e) => {
  const el = e.target;
  if (el.dataset.upload) return handleUpload(el);
  if (el.id === "import-file") return importFile(el);
  if (!el.dataset.bind) return;
  if (el.dataset.slug != null) {
    const [coll, idx] = el.dataset.slug.split(":");
    el.value = uniqueId(coll, el.value, Number(idx));
  }
  applyBind(el);
  if (el.type === "checkbox" || el.tagName === "SELECT" || el.dataset.slug != null || el.type === "color" || el.dataset.hex != null) renderView();
});
ROOT.addEventListener("submit", (e) => {
  if (e.target.id === "login-form") { e.preventDefault(); doLogin(e.target); }
});

async function importFile(input) {
  const f = input.files[0];
  if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    if (!data || !Array.isArray(data.products) || !data.settings) throw new Error("structure");
    A.draft = Store.normalize(data);
    A.open = { products: null, projects: null, services: null };
    markDirty(); renderShell();
    toast("Contenu importé. Vérifiez puis " + (sb ? "publiez." : "enregistrez."));
  } catch (err) { toast("Fichier invalide : ce n’est pas un export de l’admin SPARK.", true); }
}

window.addEventListener("beforeunload", (e) => { if (A.dirty) { e.preventDefault(); e.returnValue = ""; } });

boot();
