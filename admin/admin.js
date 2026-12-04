/* =====================================================================
   SPARK – Espace équipe (point d’entrée, module ES)
   ---------------------------------------------------------------------
   • Mode Supabase : connexion par identifiant ou e-mail, mot de passe
     oublié (e-mail + demande à l’administrateur), changement de mot de
     passe obligatoire à la première connexion. Chaque membre voit son
     interface selon son rôle (administrateur / adjoint).
   • Mode démo (Supabase non configuré) : sans connexion, contenu
     enregistré dans ce navigateur et exportable en js/content.js.
   Modules : core.js (état, champs, icônes), team.js (profil, équipe),
   chat.js (messagerie).
   ===================================================================== */
import {
  C, LANGS, I18N, Store, S, A, hooks, isDemo, isAdmin, can,
  esc, getP, setP, uniqueId, previewUrl, blankLangs, fmtDate, fullName, avatar,
  toast, markDirty, updateState, storeImage, icon, skeleton, DIR, nameOf, logActivity, ACTION_LABELS,
  field, select, check, colorField, imgField, langBar, langBox
} from "./core.js";
import * as Team from "./team.js";
import * as Chat from "./chat.js";

const ROOT = document.getElementById("admin");
const RECOVERY_IN_URL = /type=recovery/.test(location.hash + location.search);

const CAT_OPTS = Object.entries(I18N.fr.prd.catsLong);
const WCAT_OPTS = Object.entries(I18N.fr.work.cats);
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

/* Menu : [id, libellé, groupe, icône, condition d’accès] */
const TABS = [
  ["dash", "Accueil", "", "home", () => true],
  ["chat", "Messagerie", "", "chat", () => true],
  ["general", "Général & coordonnées", "Contenu du site", "settings", () => can("content")],
  ["products", "Produits", "Contenu du site", "box", () => can("content")],
  ["projects", "Réalisations", "Contenu du site", "image", () => can("content")],
  ["services", "Services", "Contenu du site", "layers", () => can("content")],
  ["faq", "FAQ", "Contenu du site", "help", () => can("content")],
  ["about", "Page À propos", "Contenu du site", "info", () => can("content")],
  ["requests", "Demandes reçues", "Activité", "inbox", () => can("requests")],
  ["history", "Historique & sauvegardes", "Activité", "history", () => can("content")],
  ["team", "Équipe", "Administration", "users", () => isAdmin()],
  ["journal", "Journal d’activité", "Administration", "activity", () => isAdmin() && !isDemo()],
  ["profile", "Mon profil", "Mon compte", "user", () => true]
];
const CONTENT_VIEWS = ["general", "products", "projects", "services", "faq", "about", "history"];
const allowed = (id) => { const t = TABS.find((x) => x[0] === id); return !!t && t[4](); };
const UI = { rail: localStorage.getItem("spark.admin.rail") === "1", navOpen: false, auth: "login", journal: null, history: null, published: null };

/* ------------------------------ démarrage ------------------------------ */
async function boot() {
  if (Store.hasSupabase()) {
    try {
      const mod = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm");
      S.sb = mod.createClient(C.supabaseUrl, C.supabaseAnonKey);
    } catch (e) {
      return fatal("Impossible de charger la bibliothèque Supabase. Vérifiez votre connexion internet puis rechargez la page.");
    }
    let recovery = RECOVERY_IN_URL;
    S.sb.auth.onAuthStateChange((evt) => {
      if (evt === "PASSWORD_RECOVERY") { recovery = true; if (S.user || document.getElementById("login-form")) renderSetPassword("recovery"); }
      if (evt === "SIGNED_OUT" && S.user) location.reload();
    });
    const { data } = await S.sb.auth.getSession();
    if (!data.session) return renderAuth(RECOVERY_IN_URL ? "Ce lien de réinitialisation a expiré ou a déjà été utilisé. Demandez-en un nouveau." : null, RECOVERY_IN_URL ? "forgot" : "login");
    S.user = data.session.user;
    if (recovery) return renderSetPassword("recovery");
    return afterLogin(data.session.user);
  }
  await loadDraft();
  renderShell();
}

async function afterLogin(u) {
  S.user = u;
  const { data: me, error } = await S.sb.from("staff").select("*").eq("user_id", u.id).maybeSingle();
  if (error || !me) return renderAuth("Ce compte (" + u.email + ") ne fait pas partie de l’équipe. Un administrateur doit l’ajouter.", "signed");
  if (!me.active) return renderAuth("Ce compte a été désactivé. Contactez un administrateur.", "signed");
  S.me = me;
  if (me.must_change_password) return renderSetPassword("first");
  S.sb.from("staff").update({ last_seen_at: new Date().toISOString() }).eq("user_id", u.id).then(() => {});
  renderShell(true);
  await Team.loadTeam();
  if (can("content")) await loadDraft();
  renderShell();
  Chat.initChat();
}

async function loadDraft() {
  if (S.sb) {
    const { data, error } = await S.sb.from(C.contentTable).select("data, updated_at, updated_by").eq("id", C.contentRowId).maybeSingle();
    if (error) toast("Lecture du contenu impossible : " + error.message, true);
    A.draft = Store.normalize(data && data.data);
    A.source = data ? "supabase" : "default";
    A.savedAt = data ? data.updated_at : null;
    A.savedBy = data ? data.updated_by : null;
  } else {
    const r = await Store.loadContent();
    A.draft = r.content;
    A.source = r.source;
  }
  UI.published = JSON.parse(JSON.stringify(A.draft));
}

function fatal(msg) { ROOT.innerHTML = `<div class="login"><div class="login__card"><img class="login__logo" src="../assets/img/logo-wide.png" alt="SPARK – Créer"><p class="banner" role="alert" style="margin-top:20px">${esc(msg)}</p><button class="btn btn-d" type="button" onclick="location.reload()">Réessayer</button></div></div>`; }

/* ------------------------------ connexion ------------------------------ */
function authFrame(inner) {
  return `<div class="login"><div class="login__card"><img class="login__logo" src="../assets/img/logo-wide.png" alt="SPARK – Créer">${inner}
    <p class="hint" style="margin-top:22px"><a href="../index.html">← Retour au site</a></p></div></div>`;
}

function renderAuth(msg, mode) {
  UI.auth = mode || "login";
  const banner = msg ? `<p class="banner" role="alert">${esc(msg)}</p>` : "";
  let inner;
  if (UI.auth === "signed") {
    inner = `<h1>Espace équipe</h1>${banner}<div class="row"><button class="btn" data-act="logout">Se déconnecter</button></div>`;
  } else if (UI.auth === "forgot") {
    inner = `<h1>Mot de passe oublié</h1><p class="s">Indiquez votre identifiant ou votre adresse e-mail.</p>${banner}
      <form id="forgot-form" novalidate>
        <div><label class="l" for="fg-id">Identifiant ou e-mail</label><input class="fld" id="fg-id" name="login" type="text" required autocomplete="username" autocapitalize="none" spellcheck="false"></div>
        <button class="btn btn-d" type="submit">Réinitialiser mon mot de passe</button>
      </form>
      <p class="hint" style="margin-top:14px"><button class="linkbtn" type="button" data-act="auth-mode" data-mode="login">← Retour à la connexion</button></p>`;
  } else if (UI.auth === "forgot-sent") {
    inner = `<h1>Demande envoyée</h1><div class="banner banner--ok">${icon("key")}<div>Si ce compte existe :<ul style="margin:6px 0 0;padding-left:18px"><li>un <b>e-mail de réinitialisation</b> vient de vous être envoyé (pensez aux courriers indésirables) ;</li><li>votre <b>administrateur a été prévenu</b> et peut vous attribuer un mot de passe provisoire.</li></ul></div></div>
      <div class="row"><button class="btn btn-d" type="button" data-act="auth-mode" data-mode="login">Retour à la connexion</button></div>`;
  } else {
    inner = `<h1>Espace équipe</h1><p class="s">Connectez-vous avec votre identifiant (ou votre e-mail) et votre mot de passe.</p>${banner}
      <form id="login-form" novalidate>
        <div><label class="l" for="lg-id">Identifiant ou e-mail</label><input class="fld" id="lg-id" name="login" type="text" required autocomplete="username" autocapitalize="none" spellcheck="false"></div>
        <div><div class="row" style="justify-content:space-between;align-items:baseline"><label class="l" for="lg-pass">Mot de passe</label><button class="linkbtn" type="button" data-act="auth-mode" data-mode="forgot">Mot de passe oublié ?</button></div>
          <div class="pw"><input class="fld" id="lg-pass" name="password" type="password" required autocomplete="current-password"><button class="pw__eye" type="button" data-act="pw-toggle" aria-label="Afficher le mot de passe">👁</button></div></div>
        <button class="btn btn-d" type="submit">Se connecter</button>
        <p class="hint" id="lg-err" role="alert"></p>
      </form>`;
  }
  ROOT.innerHTML = authFrame(inner);
  (document.getElementById("lg-id") || document.getElementById("fg-id"))?.focus();
}

async function doLogin(form) {
  const err = document.getElementById("lg-err");
  if (!form.checkValidity()) { form.reportValidity(); return; }
  const btn = form.querySelector('[type="submit"]'); btn.disabled = true; btn.textContent = "Connexion…"; err.textContent = "";
  let login = form.login.value.trim();
  try {
    if (!login.includes("@")) {
      const { data } = await S.sb.rpc("staff_login_email", { p_login: login });
      if (!data) throw new Error("bad");
      login = data;
    }
    const { data, error } = await S.sb.auth.signInWithPassword({ email: login, password: form.password.value });
    if (error) throw error;
    await afterLogin(data.user);
  } catch (e) {
    err.textContent = "Identifiant ou mot de passe incorrect.";
    btn.disabled = false; btn.textContent = "Se connecter";
  }
}

async function doForgot(form) {
  if (!form.checkValidity()) { form.reportValidity(); return; }
  const btn = form.querySelector('[type="submit"]'); btn.disabled = true; btn.textContent = "Envoi…";
  const login = form.login.value.trim();
  try {
    await S.sb.rpc("request_password_reset", { p_login: login });           // prévient l’administrateur (gratuit, sans e-mail)
    let email = login.includes("@") ? login : null;
    if (!email) { const { data } = await S.sb.rpc("staff_login_email", { p_login: login }); email = data; }
    if (email) await S.sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
  } catch (e) { /* même réponse dans tous les cas : ne révèle pas si le compte existe */ }
  renderAuth(null, "forgot-sent");
}

/* Nouveau mot de passe : après un lien de réinitialisation, ou à la première connexion. */
function renderSetPassword(kind) {
  const me = S.me;
  const first = kind === "first";
  ROOT.innerHTML = authFrame(`<h1>${first ? `Bienvenue ${esc(me.first_name || "")} 👋` : "Nouveau mot de passe"}</h1>
    <p class="s">${first ? "Pour sécuriser votre compte, choisissez votre propre mot de passe. Vous pouvez aussi ajouter votre photo de profil." : "Choisissez un nouveau mot de passe pour votre compte."}</p>
    ${first ? `<div class="welcome-av">${avatar(me, 72)}<label class="btn btn-sm upl">${icon("camera", 16)} Ajouter une photo<input type="file" accept="image/png,image/jpeg,image/webp" data-welcome-avatar></label></div>` : ""}
    <form id="setpw-form" novalidate>
      <div><label class="l" for="np1">Nouveau mot de passe</label><div class="pw"><input class="fld" id="np1" name="password" type="password" required minlength="8" autocomplete="new-password"><button class="pw__eye" type="button" data-act="pw-toggle" aria-label="Afficher le mot de passe">👁</button></div><p class="hint">8 caractères minimum ; mélangez lettres, chiffres et symboles.</p></div>
      <div><label class="l" for="np2">Confirmer</label><input class="fld" id="np2" name="confirm" type="password" required autocomplete="new-password"></div>
      <button class="btn btn-d" type="submit">Enregistrer et continuer</button>
      <p class="hint" id="np-err" role="alert"></p>
    </form>
    <p class="hint" style="margin-top:14px"><button class="linkbtn" type="button" data-act="logout">Se déconnecter</button></p>`);
  ROOT.dataset.pwkind = kind;
  document.getElementById("np1")?.focus();
}

async function doSetPassword(form) {
  const err = document.getElementById("np-err");
  const p1 = form.password.value, p2 = form.confirm.value;
  if (p1.length < 8) { err.textContent = "8 caractères minimum."; return; }
  if (p1 !== p2) { err.textContent = "Les deux mots de passe ne correspondent pas."; return; }
  const btn = form.querySelector('[type="submit"]'); btn.disabled = true; btn.textContent = "Enregistrement…";
  const { error } = await S.sb.auth.updateUser({ password: p1 });
  if (error) { err.textContent = "Impossible d’enregistrer : " + error.message; btn.disabled = false; btn.textContent = "Enregistrer et continuer"; return; }
  await S.sb.from("staff").update({ must_change_password: false }).eq("user_id", S.user.id);
  logActivity("profile.password", S.me ? fullName(S.me) : S.user.email);
  if (/type=recovery|access_token/.test(location.hash)) history.replaceState(null, "", location.pathname);
  toast("Mot de passe enregistré.");
  afterLogin(S.user);
}

/* ------------------------------ structure ------------------------------ */
function renderShell(loading) {
  if (!allowed(A.view)) A.view = "dash";
  const me = S.me;
  let lastGroup = null;
  const nav = TABS.filter((t) => t[4]()).map(([id, label, group, ic]) => {
    const head = group && group !== lastGroup ? `<p class="side__group">${esc(group)}</p>` : "";
    lastGroup = group || lastGroup;
    return head + `<button class="tab" type="button" data-act="tab" data-v="${id}" title="${esc(label)}"${A.view === id ? ' aria-current="page"' : ""}>${icon(ic)}<span class="tab__label">${esc(label)}</span><span class="count-slot" data-count="${id}">${countFor(id)}</span></button>`;
  }).join("");
  const showSave = CONTENT_VIEWS.includes(A.view) && A.view !== "history" && can("content");
  const title = (TABS.find((t) => t[0] === A.view) || TABS[0])[1];
  ROOT.innerHTML = `<div class="shell${UI.rail ? " shell--rail" : ""}${UI.navOpen ? " nav-open" : ""}">
    <aside class="side" id="side" aria-label="Menu principal">
      <div class="side__top"><img class="side__mark" src="../assets/img/logo-icon.png" alt=""><div class="side__brand">SPARK<small>Espace équipe</small></div>
        <button class="side__collapse" type="button" data-act="rail" aria-label="${UI.rail ? "Déplier" : "Replier"} le menu" title="${UI.rail ? "Déplier" : "Replier"} le menu">${icon("collapse", 18)}</button></div>
      <nav class="side__nav">${nav}</nav>
      <div class="side__foot">${me ? `<button class="side__me" type="button" data-act="tab" data-v="profile" title="Mon profil">${avatar(me, 38)}<span class="side__who"><b>${esc(fullName(me))}</b><small>${me.role === "admin" ? "Administrateur" : "Adjoint"}</small></span></button>
        <button class="side__out" type="button" data-act="logout" title="Déconnexion" aria-label="Déconnexion">${icon("logout", 18)}</button>` : `<span class="side__demo">Mode démo</span>`}</div>
    </aside>
    <button class="scrim" type="button" data-act="nav-close" aria-label="Fermer le menu" tabindex="-1"></button>
    <div class="main">
      <header class="top">
        <button class="btn btn-ic top__menu" type="button" data-act="nav-open" aria-label="Ouvrir le menu">${icon("menu")}</button>
        <h1>${esc(title)}</h1>
        ${showSave ? `<span class="state" id="state"></span>` : ""}
        <a class="btn top__site" href="../index.html" target="_blank" rel="noopener">${icon("external", 16)}<span>Voir le site</span></a>
        ${showSave ? `<button class="btn btn-y" type="button" data-act="save">${S.sb ? "Publier" : "Enregistrer"}</button>` : ""}
        ${me ? `<button class="top__me" type="button" data-act="tab" data-v="profile" aria-label="Mon profil">${avatar(me, 36)}</button>` : ""}
      </header>
      <main class="content${A.view === "chat" ? " content--chat" : ""}" id="view">${loading ? skeleton("cards", 4) + skeleton("list", 3) : ""}</main>
    </div></div>`;
  if (!loading) renderView();
  updateState();
}

function countFor(id) {
  let n = null;
  if (id === "chat" && !isDemo()) n = Chat.unreadTotal() || null;
  else if (id === "team" && !isDemo()) n = new Set((Team.T.resets || []).map((r) => r.user_id)).size || null;
  else if (A.draft && id === "products") n = A.draft.products.length;
  else if (A.draft && id === "projects") n = A.draft.projects.length;
  else if (A.draft && id === "services") n = A.draft.services.length;
  else if (A.draft && id === "faq") n = A.draft.faq.length;
  else if (id === "requests" && A.requests) n = A.requests.filter((r) => r.status !== "done").length || null;
  const hot = id === "chat" || id === "team";
  return n == null ? "" : `<span class="count${hot ? " count--y" : ""}">${n}</span>`;
}
function refreshBadges() {
  document.querySelectorAll("[data-count]").forEach((el) => { el.innerHTML = countFor(el.dataset.count); });
  const u = isDemo() ? 0 : Chat.unreadTotal();
  document.title = (u ? `(${u}) ` : "") + "Espace équipe · SPARK – Créer";
}

function demoBanner() {
  return S.sb ? "" : `<div class="banner"><span>⚠</span><div><b>Mode démo — aucune authentification.</b> Les modifications sont enregistrées dans <i>ce navigateur</i> uniquement. Pour publier : <b>Historique & sauvegardes › Télécharger content.js</b>, puis remplacez <code>js/content.js</code>. Branchez Supabase pour les comptes, la messagerie et la publication directe.</div></div>`;
}

function renderView() {
  const v = document.getElementById("view");
  if (!v) return;
  const views = {
    dash: viewDash, general: viewGeneral, products: () => viewList("products"), projects: () => viewList("projects"),
    services: () => viewList("services"), faq: () => viewList("faq"), about: viewAbout, requests: viewRequests, history: viewHistory,
    team: Team.viewTeam, profile: Team.viewProfile, chat: Chat.viewChat, journal: viewJournal
  };
  if (CONTENT_VIEWS.includes(A.view) && !A.draft) { v.innerHTML = skeleton("list", 4); return; }
  v.innerHTML = (A.view === "chat" ? "" : demoBanner()) + (views[A.view] || viewDash)();
  if (A.view === "chat") { const m = document.getElementById("chat-msgs"); if (m) m.scrollTop = m.scrollHeight; }
  if ((A.view === "requests" || A.view === "dash") && A.requests === null && can("requests")) loadRequests();
  refreshBadges();
}

hooks.renderView = renderView;
hooks.renderShell = renderShell;
hooks.refreshBadges = refreshBadges;

/* ------------------------------ traçabilité ------------------------------ */
const ITEM_RE = /^(products|projects|services|faq|about\.values)\.(\d+)\./;
/* Note l’auteur et la date sur l’élément modifié (produit, réalisation, réglages…). */
function touch(path) {
  const stamp = { _by: S.user ? S.user.id : null, _at: new Date().toISOString() };
  const m = path.match(ITEM_RE);
  if (m) { const item = getP(A.draft, m[1])[Number(m[2])]; if (item) Object.assign(item, stamp); return; }
  if (path.startsWith("settings.")) Object.assign(A.draft.settings, stamp);
  else if (path.startsWith("about.")) Object.assign(A.draft.about, stamp);
}
const byLine = (x) => (x && x._at ? `<span class="byline">Modifié${x._by ? " par " + esc(nameOf(x._by)) : ""} · ${esc(fmtDate(x._at))}</span>` : "");

/* Résumé lisible de ce qui change entre la dernière publication et le brouillon. */
function changesSummary() {
  const before = UI.published || {}, after = A.draft, out = [];
  const label = { settings: "Général", services: "Services", products: "Produits", projects: "Réalisations", faq: "FAQ", about: "À propos" };
  const nameOfItem = (k, x) => k === "products" ? x.name : k === "faq" ? (x.i18n?.fr?.q || x.id) : (x.i18n?.fr?.t || x.id);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  if (!same(before.settings, after.settings)) out.push("Général");
  ["products", "projects", "services", "faq"].forEach((k) => {
    const b = (before[k] || []), a = (after[k] || []);
    if (same(b, a)) return;
    const changed = a.filter((x) => !same(x, b.find((y) => y.id === x.id))).map((x) => nameOfItem(k, x));
    const removed = b.filter((y) => !a.some((x) => x.id === y.id)).map((y) => nameOfItem(k, y) + " (supprimé)");
    const items = changed.concat(removed);
    out.push(label[k] + (items.length ? " : " + items.slice(0, 5).join(", ") + (items.length > 5 ? "…" : "") : " (ordre)"));
  });
  if (!same(before.about, after.about)) out.push("À propos");
  return out;
}

/* ------------------------------ vues ------------------------------ */
function viewDash() {
  const me = S.me;
  const hello = me ? `<div class="card hello">${avatar(me, 56)}<div><h2 style="font-size:22px">Bonjour ${esc(me.first_name || fullName(me))} 👋</h2><p class="sub">${me.role === "admin" ? "Administrateur · accès complet" : "Administrateur adjoint"}${me.job_title ? " · " + esc(me.job_title) : ""}</p></div></div>` : "";
  const tiles = [];
  const tile = (v, n, label, ic) => `<button class="stat stat--btn" type="button" data-act="tab" data-v="${v}"><span class="stat__ic">${icon(ic)}</span><b>${n}</b><span>${label}</span></button>`;
  if (!isDemo()) tiles.push(tile("chat", Chat.unreadTotal(), "message(s) non lu(s)", "chat"));
  if (can("requests")) tiles.push(tile("requests", A.requests ? A.requests.filter((r) => r.status !== "done").length : "…", "demande(s) à traiter", "inbox"));
  if (can("content") && A.draft) {
    const vis = (arr) => arr.filter((x) => x.visible !== false).length;
    tiles.push(tile("products", `${vis(A.draft.products)}/${A.draft.products.length}`, "produits visibles", "box"));
    tiles.push(tile("projects", `${vis(A.draft.projects)}/${A.draft.projects.length}`, "réalisations visibles", "image"));
  }
  if (isAdmin() && !isDemo()) tiles.push(tile("team", Team.T.members ? Team.T.members.length : "…", "membre(s) de l’équipe", "users"));

  let checklist = "";
  if (isAdmin() && can("content") && A.draft) {
    const d = A.draft;
    const noImg = d.products.filter((p) => !p.image).length + d.projects.filter((p) => !p.image).length;
    const demoFlags = d.products.filter((p) => p.demo !== false).length + d.projects.filter((p) => p.demo !== false).length;
    checklist = `<div class="card"><h2>Avant la mise en ligne</h2><p class="sub">Dernière publication : ${A.savedAt ? esc(fmtDate(A.savedAt)) + (A.savedBy ? " par " + esc(nameOf(A.savedBy)) : "") : "aucune (le site affiche le contenu par défaut)"}.</p>
      <ul class="todo">
        <li>${d.settings.demoContact !== false ? "⬜" : "✅"} Remplacer les coordonnées fictives et décocher « coordonnées fictives » (Général).</li>
        <li>${demoFlags ? "⬜ " + demoFlags + " produit(s)/réalisation(s) portent encore le badge « démo »." : "✅ Plus aucun badge « démo »."}</li>
        <li>${noImg ? "⬜ " + noImg + " produit(s)/réalisation(s) sans image." : "✅ Toutes les images sont renseignées."}</li>
        <li>${(d.settings.socials || []).every((s) => s.url) ? "✅" : "⬜"} Renseigner les liens des réseaux sociaux.</li>
        <li>${S.sb ? "✅ Supabase branché." : "⬜ Brancher Supabase (comptes, messagerie, publication, formulaires)."}</li>
        <li>⬜ Rédiger les mentions légales et la politique de confidentialité.</li>
      </ul></div>`;
  }
  return hello + `<div class="stats">${tiles.join("")}</div>` + checklist;
}

function viewGeneral() {
  const s = A.draft.settings, L = A.editLang;
  return `<p class="byline-top">${byLine(s)}</p>
    <div class="card"><h2>Identité visuelle</h2><p class="sub">Logos affichés dans l’en-tête, le pied de page et les visuels.</p><div class="sect">
      ${imgField("settings.logoWide", "Logo principal (horizontal)", "PNG sur fond noir ou transparent, environ 500×180 px.", "logo")}
      ${imgField("settings.logoIcon", "Icône de marque (carrée)", "PNG carré, 256×256 px minimum.", "logo")}
      ${imgField("settings.heroImage", "Image d’accueil (facultative)", "Remplace l’illustration du haut de la page d’accueil. Format 4:3, 1600×1200 px. Laissez vide pour garder l’illustration.", "photo")}
    </div></div>
    <div class="card"><h2>Coordonnées</h2><p class="sub">Affichées sur la page Contact et dans le pied de page.</p><div class="sect">
      <div class="grid3">${field("settings.email", "Adresse e-mail", { type: "email" })}${field("settings.phone", "Téléphone", { type: "tel" })}${field("settings.whatsapp", "WhatsApp (facultatif)", { type: "tel", ph: "+243 …", hint: "Numéro au format international ; crée un lien direct." })}</div>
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

function viewAbout() {
  return `<p class="byline-top">${byLine(A.draft.about)}</p>
    <div class="card"><h2>Textes de la page</h2><p class="sub">Titre, histoire, mission, vision, approche de l’innovation et ambitions.</p><div class="sect">
      ${langBox("about", A.draft.about.i18n, [["title", "Titre de la page", "text"], ["story", "Raison d’être (phrase d’accroche)", "textarea"], ["story2", "Raison d’être (suite)", "textarea"], ["mission", "Mission", "textarea"], ["vision", "Vision", "textarea"], ["innov", "Approche de l’innovation", "textarea"], ["ambs", "Ambitions (une par ligne)", "lines"]])}
    </div></div>
    <div class="card"><div class="row" style="justify-content:space-between"><div><h2>Valeurs</h2><p class="sub">Cartes affichées dans la section « Nos valeurs ».</p></div><button class="btn btn-d" type="button" data-act="add" data-coll="about.values">+ Ajouter une valeur</button></div>
      <div class="list" style="margin-top:16px">${A.draft.about.values.map((x, i) => itemCard("about.values", x, i)).join("") || `<p class="empty">Aucune valeur.</p>`}</div></div>`;
}

const LIST_META = {
  products: { add: "Ajouter un produit", hint: "L’ordre ci-dessous est celui du site. Un nouvel élément est masqué jusqu’à ce que vous cochiez « Visible »." },
  projects: { add: "Ajouter une réalisation", hint: "Ajoutez une image réelle pour remplacer le visuel généré. Décochez « démonstration » pour un projet réel." },
  services: { add: "Ajouter un service", hint: "Les services alimentent la page d’accueil, la page Services, le formulaire de devis et le pied de page." },
  faq: { add: "Ajouter une question", hint: "Questions fréquentes de la page Services. La première est ouverte par défaut." }
};

function viewList(coll) {
  const m = LIST_META[coll], arr = getP(A.draft, coll);
  return `<div class="row" style="justify-content:space-between;margin-bottom:16px"><p class="hint" style="margin:0;max-width:640px">${esc(m.hint)}</p><button class="btn btn-d" type="button" data-act="add" data-coll="${coll}">+ ${esc(m.add)}</button></div>
    <div class="list">${arr.length ? arr.map((x, i) => itemCard(coll, x, i)).join("") : `<p class="empty">Aucun élément.</p>`}</div>`;
}

function itemCard(coll, x, i) {
  const open = A.open[coll] === i;
  const fr = (x.i18n && x.i18n.fr) || {};
  const len = getP(A.draft, coll).length;
  const title = coll === "products" ? x.name : coll === "faq" ? fr.q : fr.t || x.id;
  const sub = coll === "products" ? (I18N.fr.prd.catsLong[x.cat] || x.cat) : coll === "projects" ? (I18N.fr.work.cats[x.cat] || x.cat) + " · " + (fr.s || "") : coll === "faq" ? fr.a : fr.d || "";
  const img = previewUrl(coll === "products" ? x.logo || x.image : x.image);
  let thumb;
  if (coll === "services") thumb = `<span class="item__thumb" style="background:#111"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#FFC928" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${esc(x.icon)}"/></svg></span>`;
  else if (coll === "faq" || coll === "about.values") thumb = `<span class="item__thumb" style="background:#111;color:#FFC928">${coll === "faq" ? "?" : String(i + 1).padStart(2, "0")}</span>`;
  else thumb = `<span class="item__thumb" style="background:${esc(x.color || "#E7E7E1")}">${img ? `<img src="${esc(img)}" alt="">` : coll === "products" ? esc(x.mono) : ""}</span>`;
  const form = coll === "products" ? productForm(x, i) : coll === "projects" ? projectForm(x, i) : coll === "services" ? serviceForm(x, i) : coll === "faq" ? faqForm(x, i) : valueForm(x, i);
  return `<div class="item${open ? " open" : ""}"><div class="item__head">${thumb}
      <div class="item__title"><b>${esc(title || "(sans titre)")}</b><span>${esc(sub || "")}</span>${byLine(x)}</div>
      ${x.visible === false ? `<span class="pill pill--off">Masqué</span>` : ""}${(coll === "products" || coll === "projects") && x.demo !== false ? `<span class="pill">Démo</span>` : ""}
      <button class="btn btn-ic" type="button" data-act="move" data-coll="${coll}" data-i="${i}" data-d="-1" aria-label="Monter"${i === 0 ? " disabled" : ""}>↑</button>
      <button class="btn btn-ic" type="button" data-act="move" data-coll="${coll}" data-i="${i}" data-d="1" aria-label="Descendre"${i === len - 1 ? " disabled" : ""}>↓</button>
      <button class="btn btn-sm${open ? " btn-d" : ""}" type="button" data-act="toggle" data-coll="${coll}" data-i="${i}" aria-expanded="${open}">${open ? "Fermer" : "Modifier"}</button>
      <button class="btn btn-sm btn-danger" type="button" data-act="del" data-coll="${coll}" data-i="${i}">Supprimer</button>
    </div>${open ? `<div class="item__body">${form}</div>` : ""}</div>`;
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
function faqForm(f, i) {
  const b = `faq.${i}`;
  return `<div class="row">${check(b + ".visible", "Visible sur le site", f.visible !== false)}</div>
    ${langBox(b, f.i18n, [["q", "Question", "text"], ["a", "Réponse", "textarea"]])}`;
}
function valueForm(v, i) {
  const b = `about.values.${i}`;
  return `<div class="row">${check(b + ".visible", "Visible sur le site", v.visible !== false)}</div>
    ${langBox(b, v.i18n, [["t", "Valeur", "text"], ["d", "Description", "textarea"]])}`;
}

function viewRequests() {
  if (A.requests === null) return skeleton("list", 3);
  const head = `<div class="row" style="justify-content:space-between;margin-bottom:16px"><p class="hint" style="margin:0">${S.sb ? "Demandes envoyées depuis les formulaires du site." : "Mode démo : seules les demandes envoyées depuis ce navigateur apparaissent ici."}</p><button class="btn" type="button" data-act="reload-req">Actualiser</button></div>`;
  if (!A.requests.length) return head + `<p class="empty">Aucune demande pour le moment.</p>`;
  return head + `<div class="list">${A.requests.map((r) => `<article class="req">
      <div class="req__h"><span class="pill">${r.kind === "quote" ? "Devis" : "Contact"}</span><b>${esc(r.name)}</b>
        <a href="mailto:${esc(r.email)}">${esc(r.email)}</a>${r.status === "done" ? `<span class="pill pill--ok">Traitée</span>` : ""}
        <span class="meta" style="margin-left:auto">${esc(fmtDate(r.created_at))} · ${esc((r.lang || "").toUpperCase())}</span></div>
      <p class="meta" style="margin-top:6px">${[r.organisation, r.need, r.subject].filter(Boolean).map(esc).join(" · ")}</p>
      <p class="m">${esc(r.message)}</p>
      <div class="row" style="margin-top:12px"><button class="btn btn-sm" type="button" data-act="req-status" data-id="${esc(r.id)}">${r.status === "done" ? "Marquer à traiter" : "Marquer traitée"}</button><button class="btn btn-sm btn-danger" type="button" data-act="req-del" data-id="${esc(r.id)}">Supprimer</button></div>
    </article>`).join("")}</div>`;
}

function viewHistory() {
  let hist = "";
  if (S.sb) {
    if (UI.history === null) { loadHistory(); hist = `<div class="card"><h2>Publications</h2>${skeleton("list", 3)}</div>`; }
    else hist = `<div class="card"><h2>Publications</h2><p class="sub">Les 50 dernières versions publiées, avec leur auteur. « Restaurer » recharge une version dans le brouillon ; publiez ensuite pour la remettre en ligne.</p>
      <div class="list" style="margin-top:14px">${UI.history.length ? UI.history.map((h, i) => `<div class="item"><div class="item__head">${avatar(DIR[h.published_by] || { first_name: "?" }, 36)}
        <div class="item__title"><b>${esc(fmtDate(h.published_at))}${i === 0 ? " · version en ligne" : ""}</b><span>par ${esc(nameOf(h.published_by))}</span></div>
        ${i === 0 ? "" : `<button class="btn btn-sm" type="button" data-act="restore" data-id="${esc(h.id)}">Restaurer</button>`}</div></div>`).join("") : `<p class="empty">Aucune publication pour le moment.</p>`}</div></div>`;
  }
  const admin = isAdmin() ? `<div class="card"><h2>Exporter le contenu</h2><p class="sub">${S.sb ? "Copie de sécurité du brouillon actuel." : "Pour publier en mode démo : téléchargez <b>content.js</b> et remplacez le fichier <code>js/content.js</code> de l’hébergement."}</p>
      <div class="row" style="margin-top:14px"><button class="btn btn-d" type="button" data-act="export-js">Télécharger content.js</button><button class="btn" type="button" data-act="export-json">Télécharger content.json</button></div></div>
    <div class="card"><h2>Importer un contenu</h2><p class="sub">Fichier <b>.json</b> exporté depuis cette interface. Le contenu importé remplace le brouillon ; il faut ensuite ${S.sb ? "publier" : "enregistrer"}.</p>
      <div class="row" style="margin-top:14px"><label class="btn upl">Choisir un fichier .json…<input type="file" accept="application/json,.json" id="import-file"></label></div></div>
    <div class="card"><h2>Réinitialiser</h2><p class="sub">Revient au contenu d’origine de <code>js/content.js</code> (dans le brouillon).</p>
      <div class="row" style="margin-top:14px"><button class="btn btn-danger" type="button" data-act="reset">Revenir au contenu par défaut</button>${S.sb ? "" : `<button class="btn btn-danger" type="button" data-act="clear-local">Effacer les données de ce navigateur</button>`}</div></div>` : "";
  return hist + admin;
}

function viewJournal() {
  if (UI.journal === null) { loadJournal(); return skeleton("list", 6); }
  if (!UI.journal.length) return `<p class="empty">Aucune activité enregistrée pour le moment.</p>`;
  let lastDay = "";
  return `<p class="hint" style="margin:0 0 14px">Qui a fait quoi : publications, images téléversées, comptes, demandes. 200 dernières actions.</p><div class="journal">` + UI.journal.map((e) => {
    const day = new Date(e.created_at).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
    const head = day !== lastDay ? `<p class="journal__day">${esc(day)}</p>` : "";
    lastDay = day;
    const changes = e.details && Array.isArray(e.details.changes) && e.details.changes.length ? `<span class="journal__det">${esc(e.details.changes.join(" · "))}</span>` : "";
    return head + `<div class="journal__row">${avatar(DIR[e.actor_id] || { first_name: "?" }, 34)}<div><p><b>${esc(nameOf(e.actor_id))}</b> ${esc(ACTION_LABELS[e.action] || e.action)} <b>${esc(e.target || "")}</b></p>${changes}</div><time>${esc(new Date(e.created_at).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }))}</time></div>`;
  }).join("") + `</div>`;
}

async function loadJournal() {
  const { data, error } = await S.sb.from("activity_log").select("*").order("created_at", { ascending: false }).limit(200);
  UI.journal = error ? [] : data;
  if (error) toast("Journal indisponible : " + error.message, true);
  if (A.view === "journal") renderView();
}
async function loadHistory() {
  const { data, error } = await S.sb.from("site_content_history").select("id, published_at, published_by").eq("content_id", C.contentRowId).order("published_at", { ascending: false }).limit(50);
  UI.history = error ? [] : data;
  if (error) toast("Historique indisponible : " + error.message, true);
  if (A.view === "history") renderView();
}

/* ------------------------------ demandes ------------------------------ */
async function loadRequests() {
  if (S.sb) {
    const { data, error } = await S.sb.from(C.requestsTable).select("*").order("created_at", { ascending: false }).limit(300);
    if (error) { toast("Lecture des demandes impossible : " + error.message, true); A.requests = []; }
    else A.requests = data;
  } else {
    try { A.requests = JSON.parse(localStorage.getItem(C.localRequestsKey) || "[]"); } catch (e) { A.requests = []; }
  }
  if (A.view === "requests" || A.view === "dash") renderView(); else refreshBadges();
}
async function updateRequest(id, patch, remove) {
  const r = (A.requests || []).find((x) => String(x.id) === String(id));
  if (S.sb) {
    const q = S.sb.from(C.requestsTable);
    const { error } = remove ? await q.delete().eq("id", id) : await q.update(patch).eq("id", id);
    if (error) return toast("Action impossible : " + error.message, true);
    logActivity(remove ? "request.delete" : "request.status", r ? `${r.name} (${r.kind === "quote" ? "devis" : "contact"})` : String(id), patch || null);
  } else {
    let list = JSON.parse(localStorage.getItem(C.localRequestsKey) || "[]");
    list = remove ? list.filter((x) => String(x.id) !== String(id)) : list.map((x) => (String(x.id) === String(id) ? Object.assign(x, patch) : x));
    localStorage.setItem(C.localRequestsKey, JSON.stringify(list));
  }
  A.requests = null;
  loadRequests();
}

/* ------------------------------ images, publication ------------------------------ */
async function handleUpload(input) {
  const path = input.dataset.upload, file = input.files[0];
  if (!file) return;
  const pv = ROOT.querySelector(`[data-pv="${CSS.escape(path)}"]`);
  if (pv) pv.innerHTML = `<span class="skel" style="width:100%;height:100%;border-radius:10px"></span>`;
  try {
    const url = await storeImage(file, input.dataset.kind, path.split(".")[0]);
    if (!S.sb && url.length > 800000) toast("Image volumineuse : en mode démo, le stockage du navigateur est limité (environ 5 Mo au total).");
    setP(A.draft, path, url);
    touch(path);
    markDirty(); renderView();
    const m = path.match(ITEM_RE);
    const label = m ? (TABS.find((t) => t[0] === m[1])?.[1] || m[1]) + " › " + (getP(A.draft, m[1])[Number(m[2])].name || getP(A.draft, m[1])[Number(m[2])].i18n?.fr?.t || "") : "Général";
    logActivity("image.upload", label, { path, url: S.sb ? url : null });
    toast("Image mise à jour. N’oubliez pas de " + (S.sb ? "publier." : "enregistrer."));
  } catch (e) { toast(e.message, true); renderView(); }
}

async function save() {
  const btn = document.querySelector('[data-act="save"]');
  if (btn) { btn.disabled = true; btn.textContent = S.sb ? "Publication…" : "Enregistrement…"; }
  try {
    const changes = changesSummary();
    if (S.sb) {
      const now = new Date().toISOString();
      const { error } = await S.sb.from(C.contentTable).upsert({ id: C.contentRowId, data: A.draft, updated_at: now, updated_by: S.user.id });
      if (error) return toast("Publication impossible : " + error.message, true);
      logActivity("content.publish", changes.length ? changes.map((c) => c.split(" :")[0]).join(", ") : "contenu", { changes });
      A.savedBy = S.user.id; UI.history = null;
    } else {
      try { localStorage.setItem(C.localContentKey, JSON.stringify(A.draft)); }
      catch (e) { return toast("Stockage du navigateur plein : réduisez ou retirez des images, ou exportez le contenu.", true); }
    }
    UI.published = JSON.parse(JSON.stringify(A.draft));
    A.dirty = false; A.savedAt = new Date().toISOString(); A.source = S.sb ? "supabase" : "local";
    updateState();
    toast(S.sb ? "Contenu publié : le site est à jour." : "Enregistré dans ce navigateur. Exportez content.js pour publier.");
  } finally { if (btn) { btn.disabled = false; btn.textContent = S.sb ? "Publier" : "Enregistrer"; } }
}

function download(name, text, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

function addItem(coll) {
  const arr = getP(A.draft, coll);
  const stamp = { _by: S.user ? S.user.id : null, _at: new Date().toISOString() };
  if (coll === "products") arr.push(Object.assign({ id: uniqueId(coll, "nouveau-produit"), name: "Nouveau produit", mono: "Np", color: "#1F4E79", cat: "saas", logo: "", image: "", visible: false, demo: true, i18n: blankLangs({ tag: "", ben: [], feat: [], plan: "", price: "", per: "" }) }, stamp));
  if (coll === "projects") arr.push(Object.assign({ id: uniqueId(coll, "nouveau-projet"), cat: "web", theme: 0, stack: "", image: "", visible: false, demo: false, i18n: blankLangs({ t: "Nouveau projet", s: "", d: "" }) }, stamp));
  if (coll === "services") arr.push(Object.assign({ id: uniqueId(coll, "nouveau-service"), icon: ICONS[0][1], visible: false, i18n: blankLangs({ t: "Nouveau service", d: "", x: "" }) }, stamp));
  if (coll === "faq") arr.push(Object.assign({ id: uniqueId(coll, "question"), visible: false, i18n: blankLangs({ q: "Nouvelle question", a: "" }) }, stamp));
  if (coll === "about.values") arr.push(Object.assign({ id: uniqueId(coll, "valeur"), visible: false, i18n: blankLangs({ t: "Nouvelle valeur", d: "" }) }, stamp));
  A.open[coll] = arr.length - 1;
  A.editLang = "fr";
  markDirty(); renderShell();
  document.querySelectorAll(".item.open").forEach((el, i, all) => { if (i === all.length - 1) el.scrollIntoView({ behavior: "smooth", block: "start" }); });
}

/* ------------------------------ événements ------------------------------ */
function go(view) {
  if (A.dirty && CONTENT_VIEWS.includes(A.view) && !CONTENT_VIEWS.includes(view) && !confirm("Des modifications ne sont pas encore publiées. Changer de section quand même ? (elles restent en brouillon tant que la page est ouverte)")) return;
  A.view = view; UI.navOpen = false;
  if (view === "journal") UI.journal = null;
  renderShell(); window.scrollTo(0, 0);
}

ROOT.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-act]");
  if (!b || b.disabled) return;
  const act = b.dataset.act, coll = b.dataset.coll, i = Number(b.dataset.i);
  if (await Team.onClick(act, b)) return;
  if (!isDemo() && await Chat.onClick(act, b)) return;
  switch (act) {
    case "tab": go(b.dataset.v); break;
    case "rail": UI.rail = !UI.rail; localStorage.setItem("spark.admin.rail", UI.rail ? "1" : "0"); document.querySelector(".shell")?.classList.toggle("shell--rail", UI.rail); b.setAttribute("aria-label", (UI.rail ? "Déplier" : "Replier") + " le menu"); break;
    case "nav-open": UI.navOpen = true; document.querySelector(".shell")?.classList.add("nav-open"); document.querySelector(".side .tab")?.focus(); break;
    case "nav-close": UI.navOpen = false; document.querySelector(".shell")?.classList.remove("nav-open"); break;
    case "auth-mode": renderAuth(null, b.dataset.mode); break;
    case "pw-toggle": { const inp = b.parentElement.querySelector("input"); inp.type = inp.type === "password" ? "text" : "password"; break; }
    case "save": save(); break;
    case "logout":
      if (A.dirty && !confirm("Des modifications ne sont pas publiées. Se déconnecter quand même ?")) return;
      A.dirty = false; S.user = null; await S.sb.auth.signOut(); location.replace(location.pathname); break;
    case "lang": A.editLang = b.dataset.l; renderView(); break;
    case "toggle": A.open[coll] = A.open[coll] === i ? null : i; renderView(); break;
    case "add": addItem(coll); break;
    case "move": {
      const arr = getP(A.draft, coll), j = i + Number(b.dataset.d);
      if (j < 0 || j >= arr.length) return;
      [arr[i], arr[j]] = [arr[j], arr[i]];
      if (A.open[coll] === i) A.open[coll] = j; else if (A.open[coll] === j) A.open[coll] = i;
      markDirty(); renderView(); break;
    }
    case "del":
      if (!confirm("Supprimer cet élément ? (définitif après " + (S.sb ? "publication" : "enregistrement") + ")")) return;
      getP(A.draft, coll).splice(i, 1); A.open[coll] = null; markDirty(); renderShell(); break;
    case "clear-img": setP(A.draft, b.dataset.path, ""); touch(b.dataset.path); markDirty(); renderView(); break;
    case "add-social": A.draft.settings.socials = (A.draft.settings.socials || []).concat([{ label: "", url: "" }]); touch("settings.socials"); markDirty(); renderView(); break;
    case "del-social": A.draft.settings.socials.splice(i, 1); touch("settings.socials"); markDirty(); renderView(); break;
    case "reload-req": A.requests = null; renderView(); break;
    case "req-status": { const r = A.requests.find((x) => String(x.id) === b.dataset.id); updateRequest(b.dataset.id, { status: r && r.status === "done" ? "new" : "done" }); break; }
    case "req-del": if (confirm("Supprimer cette demande ?")) updateRequest(b.dataset.id, null, true); break;
    case "restore": {
      if (A.dirty && !confirm("Le brouillon actuel contient des modifications non publiées. Les remplacer par cette version ?")) return;
      const { data, error } = await S.sb.from("site_content_history").select("data, published_at").eq("id", b.dataset.id).maybeSingle();
      if (error || !data) return toast("Version introuvable.", true);
      A.draft = Store.normalize(data.data); A.open = {}; markDirty();
      logActivity("content.restore", fmtDate(data.published_at));
      toast("Version du " + fmtDate(data.published_at) + " chargée dans le brouillon. Vérifiez puis publiez.");
      go("dash");
      break;
    }
    case "export-json": download("content.json", JSON.stringify(A.draft, null, 2), "application/json"); break;
    case "export-js": download("content.js", "/* Contenu SPARK exporté depuis l’admin le " + new Date().toLocaleString("fr-FR") + " */\nwindow.SPARK_DEFAULT_CONTENT = " + JSON.stringify(A.draft, null, 2) + ";\n", "text/javascript"); break;
    case "reset": if (confirm("Remplacer le brouillon par le contenu par défaut ?")) { A.draft = Store.normalize(null); A.open = {}; markDirty(); renderShell(); } break;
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
  touch(el.dataset.bind);
  markDirty();
  if (el.dataset.img != null) {
    const pv = ROOT.querySelector(`[data-pv="${CSS.escape(el.dataset.bind)}"]`);
    const u = previewUrl(v);
    if (pv) pv.innerHTML = u ? `<img src="${esc(u)}" alt="">` : "Aucune image";
  }
}

ROOT.addEventListener("input", (e) => {
  const el = e.target;
  if (!isDemo() && Chat.onInput(el)) return;
  if (!el.dataset || !el.dataset.bind || el.type === "checkbox" || el.tagName === "SELECT" || el.dataset.slug != null) return;
  applyBind(el);
});
ROOT.addEventListener("change", async (e) => {
  const el = e.target;
  if (el.dataset.welcomeAvatar != null && el.files[0]) {
    try {
      const url = await storeImage(el.files[0], "avatar", "avatars/" + S.user.id);
      await S.sb.from("staff").update({ avatar_url: url }).eq("user_id", S.user.id);
      S.me.avatar_url = url;
      const wrap = ROOT.querySelector(".welcome-av .av"); if (wrap) wrap.outerHTML = avatar(S.me, 72);
      toast("Photo ajoutée.");
    } catch (err) { toast(err.message, true); }
    return;
  }
  if (await Team.onChange(el)) return;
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
ROOT.addEventListener("submit", async (e) => {
  const f = e.target;
  e.preventDefault();
  if (f.id === "login-form") return doLogin(f);
  if (f.id === "forgot-form") return doForgot(f);
  if (f.id === "setpw-form") return doSetPassword(f);
  if (await Team.onSubmit(f)) return;
  if (!isDemo()) await Chat.onSubmit(f);
});
ROOT.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && UI.navOpen) { UI.navOpen = false; document.querySelector(".shell")?.classList.remove("nav-open"); return; }
  if (!isDemo()) Chat.onKeydown(e);
});

async function importFile(input) {
  const f = input.files[0];
  if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    if (!data || !Array.isArray(data.products) || !data.settings) throw new Error("structure");
    A.draft = Store.normalize(data);
    A.open = {};
    markDirty(); renderShell();
    toast("Contenu importé. Vérifiez puis " + (S.sb ? "publiez." : "enregistrez."));
  } catch (err) { toast("Fichier invalide : ce n’est pas un export de l’admin SPARK.", true); }
}

window.addEventListener("beforeunload", (e) => { if (A.dirty) { e.preventDefault(); e.returnValue = ""; } });

boot();
