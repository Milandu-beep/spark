/* =====================================================================
   SPARK – Espace équipe (point d’entrée, module ES)
   ---------------------------------------------------------------------
   • Mode Supabase : connexion par identifiant ou e-mail, mot de passe
     oublié (lien par e-mail), changement de mot de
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
  toast, markDirty, updateState, readDraftBackup, clearDraftBackup, storeImage, icon, skeleton, DIR, nameOf, logActivity, ACTION_LABELS,
  readP, writeP, EDIT, MODAL, closeModal, modalOpen, confirmDialog
} from "./core.js";
import * as Content from "./content.js";
import * as Team from "./team.js";
import * as Chat from "./chat.js";

const ROOT = document.getElementById("admin");
const RECOVERY_IN_URL = /type=recovery/.test(location.hash + location.search);
/* Lien d’e-mail invalide : Supabase renvoie #error_code=otp_expired (sans type=recovery). */
const LINK_ERROR = (/error_code=([^&]+)/.exec(location.hash) || [])[1] || null;
const LINK_ERROR_MSG = {
  otp_expired: "Ce lien de réinitialisation a expiré ou a déjà été utilisé. Demandez-en un nouveau ci-dessous : chaque lien n’est valable qu’une fois, pendant une heure.",
  access_denied: "Ce lien n’est plus valide. Demandez un nouvel e-mail ci-dessous."
};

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
/* Bibliothèque Supabase : version figée, servie localement (admin/vendor/),
   avec des CDN de secours si la copie locale ne se charge pas. */
const SB_VERSION = "2.120.0";
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms))]);
function loadUmd(url) {
  return new Promise((res, rej) => {
    const sc = document.createElement("script");
    sc.src = url; sc.async = true; sc.crossOrigin = "anonymous";
    sc.onload = () => (window.supabase && window.supabase.createClient ? res(window.supabase) : rej(new Error("umd")));
    sc.onerror = () => rej(new Error("umd"));
    document.head.appendChild(sc);
  });
}
async function loadSupabaseLib() {
  const tries = [
    /* Copie servie par le site lui-même (Vercel) : ne dépend d’aucun CDN externe,
       qui peut être lent ou inaccessible depuis certains réseaux mobiles. */
    () => import(`./vendor/supabase-js-${SB_VERSION}.js`),
    () => import(`https://cdn.jsdelivr.net/npm/@supabase/supabase-js@${SB_VERSION}/+esm`),
    () => import(`https://esm.sh/@supabase/supabase-js@${SB_VERSION}`),
    () => loadUmd(`https://unpkg.com/@supabase/supabase-js@${SB_VERSION}/dist/umd/supabase.js`)
  ];
  for (const t of tries) {
    try { const m = await withTimeout(t(), 9000); if (m && m.createClient) return m; } catch (e) { /* source suivante */ }
  }
  throw new Error("Supabase indisponible");
}

async function boot() {
  if (Store.hasSupabase()) {
    try {
      const lib = await loadSupabaseLib();
      S.sb = lib.createClient(C.supabaseUrl, C.supabaseAnonKey);
    } catch (e) {
      return fatal("Impossible de charger la bibliothèque Supabase. Vérifiez votre connexion internet puis réessayez.");
    }
    let recovery = RECOVERY_IN_URL;
    S.sb.auth.onAuthStateChange((evt) => {
      if (evt === "PASSWORD_RECOVERY") { recovery = true; if (S.user || document.getElementById("login-form")) renderSetPassword("recovery"); }
      if (evt === "SIGNED_OUT" && S.user) location.reload();
    });
    let data;
    try { ({ data } = await withTimeout(S.sb.auth.getSession(), 12000)); }
    catch (e) { return fatal("La connexion au serveur ne répond pas. Vérifiez votre connexion internet puis réessayez."); }
    if (LINK_ERROR || RECOVERY_IN_URL) history.replaceState(null, "", location.pathname);   // retire les jetons de l’adresse
    if (!data.session && LINK_ERROR) return renderAuth(LINK_ERROR_MSG[LINK_ERROR] || LINK_ERROR_MSG.access_denied, "forgot");
    if (!data.session) return renderAuth(RECOVERY_IN_URL ? LINK_ERROR_MSG.otp_expired : null, RECOVERY_IN_URL ? "forgot" : "login");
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
  /* Brouillon non publié laissé dans ce navigateur (page actualisée, publication échouée) :
     on le reprend s’il part bien de la version actuellement en ligne. */
  const bk = readDraftBackup();
  if (bk && bk.data) {
    if ((bk.base || null) === (A.savedAt || null) || (bk.base && A.savedAt && new Date(bk.base).getTime() === new Date(A.savedAt).getTime())) {
      A.draft = Store.normalize(bk.data);
      A.dirty = true;
      setTimeout(() => toast("Modifications non publiées retrouvées dans ce navigateur. Cliquez sur « Publier » pour les mettre en ligne."), 600);
    } else clearDraftBackup();
  }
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
    inner = `<h1>Demande envoyée</h1><div class="banner banner--ok">${icon("key")}<div>Si ce compte existe, un <b>e-mail de réinitialisation</b> vient d’être envoyé à son adresse (pensez aux courriers indésirables). Par sécurité, personne d’autre que vous ne peut changer votre mot de passe.</div></div>
      <p class="hint">L’e-mail vient de « SPARK – Créer ». Le lien est valable une heure et une seule fois.</p>
      <div class="row"><button class="btn btn-d" type="button" data-act="auth-mode" data-mode="login">Retour à la connexion</button><button class="btn" type="button" data-act="forgot-resend" disabled>Renvoyer l’e-mail</button></div>`;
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
  UI.forgotLogin = login;
  await sendReset(login);
  renderAuth(null, "forgot-sent");
  startResendTimer();
}
function startResendTimer() {
  let left = 60;
  const tick = () => {
    const b = document.querySelector('[data-act="forgot-resend"]');
    if (!b) return;
    if (left <= 0) { b.disabled = false; b.textContent = "Renvoyer l’e-mail"; return; }
    b.disabled = true; b.textContent = "Renvoyer l’e-mail (" + left-- + " s)";
    setTimeout(tick, 1000);
  };
  tick();
}
async function sendReset(login) {
  try {
    let email = login.includes("@") ? login : null;
    if (!email) { const { data } = await S.sb.rpc("staff_login_email", { p_login: login }); email = data; }
    if (email) await S.sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
  } catch (e) { /* même réponse dans tous les cas : ne révèle pas si le compte existe */ }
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
        <button class="btn btn-ic theme-btn" type="button" data-act="theme-toggle" aria-label="Basculer le mode sombre" title="Mode sombre / clair"><span class="ic-moon">${icon("moon", 18)}</span><span class="ic-sun">${icon("sun", 18)}</span></button>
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
    dash: viewDash, general: Content.viewGeneral, products: () => Content.viewList("products"), projects: () => Content.viewList("projects"),
    services: () => Content.viewList("services"), faq: () => Content.viewList("faq"), about: Content.viewAbout, requests: viewRequests, history: viewHistory,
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
hooks.publish = save;

/* ------------------------------ traçabilité ------------------------------ */
const ITEM_RE = /^(products|projects|services|faq|about\.values)\.(\d+)\./;
/* Note l’auteur et la date sur l’élément modifié (produit, réalisation, réglages…). */
function touch(path) {
  if (path.startsWith("@.")) return;
  const stamp = { _by: S.user ? S.user.id : null, _at: new Date().toISOString() };
  const m = path.match(ITEM_RE);
  if (m) { const item = getP(A.draft, m[1])[Number(m[2])]; if (item) Object.assign(item, stamp); return; }
  if (path.startsWith("settings.")) Object.assign(A.draft.settings, stamp);
  else if (path.startsWith("about.")) Object.assign(A.draft.about, stamp);
}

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
    const noImg = d.products.filter((p) => !p.image && !p.logo).length + d.projects.filter((p) => !p.image).length;
    const noTxt = d.products.filter((p) => !(p.i18n?.fr?.tag || "").trim()).map((p) => p.name);
    const missLn = [...d.products, ...d.projects, ...d.services, ...d.faq].filter((x) => Object.values(x.i18n?.fr || {}).some((v) => (Array.isArray(v) ? v.length : String(v).trim())) && !Object.values(x.i18n?.ln || {}).some((v) => (Array.isArray(v) ? v.length : String(v).trim()))).length;
    const nSoc = Object.keys(d.settings.social || {}).length;
    const ok = (c) => (c ? "✅" : "⬜");
    checklist = `<div class="card"><h2>À compléter</h2><p class="sub">Dernière publication : ${A.savedAt ? esc(fmtDate(A.savedAt)) + (A.savedBy ? " par " + esc(nameOf(A.savedBy)) : "") : "aucune (le site affiche le contenu par défaut)"}.</p>
      <ul class="todo">
        <li>${ok(d.settings.email && d.settings.phone)} Adresse e-mail et téléphone de contact (Général).</li>
        <li>${noTxt.length ? "⬜ Ajouter une accroche à : " + esc(noTxt.join(", ")) + " (Produits)." : "✅ Tous les produits ont une accroche."}</li>
        <li>${noImg ? "⬜ " + noImg + " produit(s)/réalisation(s) sans image." : "✅ Toutes les images sont renseignées."}</li>
        <li>${ok(nSoc)} ${nSoc ? nSoc + " réseau(x) social(aux) affiché(s)." : "Ajouter au moins un réseau social (Général)."}</li>
        <li>${missLn ? "⬜ " + missLn + " élément(s) sans traduction en lingala (le français s’affiche)." : "✅ Lingala renseigné partout."}</li>
        <li>${S.sb ? "✅ Supabase branché." : "⬜ Brancher Supabase (comptes, messagerie, publication, formulaires)."}</li>
      </ul></div>`;
  }
  return hello + `<div class="stats">${tiles.join("")}</div>` + checklist;
}

const REQ_ST = { new: ["Reçue", ""], review: ["En étude", "pill--warn"], done: ["Traitée", "pill--ok"] };
const REQ_FILTERS = [["open", "À traiter"], ["new", "Reçues"], ["review", "En étude"], ["done", "Traitées"], ["all", "Toutes"]];
function reqMatches(r, f) { return f === "all" ? true : f === "open" ? r.status !== "done" : r.status === f; }
function viewRequests() {
  if (A.requests === null) return skeleton("list", 3);
  const f = UI.reqFilter || "open";
  const head = `<div class="row" style="justify-content:space-between;margin-bottom:12px"><p class="hint" style="margin:0">${S.sb ? "Demandes envoyées depuis les formulaires du site. Le client suit l’état de sa demande de devis sur la page « Suivre ma demande » avec son code." : "Mode démo : seules les demandes envoyées depuis ce navigateur apparaissent ici."}</p><button class="btn" type="button" data-act="reload-req">Actualiser</button></div>
    <div class="row reqf" role="group" aria-label="Filtrer les demandes" style="margin-bottom:16px">${REQ_FILTERS.map(([k, l]) => `<button class="btn btn-sm${k === f ? " btn-d" : ""}" type="button" data-act="req-filter" data-v="${k}" aria-pressed="${k === f}">${l} <span class="meta">${A.requests.filter((r) => reqMatches(r, k)).length}</span></button>`).join("")}</div>`;
  const list = A.requests.filter((r) => reqMatches(r, f));
  if (!list.length) return head + `<p class="empty">${A.requests.length ? "Aucune demande dans cette catégorie." : "Aucune demande pour le moment."}</p>`;
  return head + `<div class="list">${list.map((r) => {
    const st = REQ_ST[r.status] || REQ_ST.new;
    const quote = r.kind === "quote";
    const open = UI.replyOpen && UI.replyOpen[r.id];
    const draft = (UI.replyDraft && UI.replyDraft[r.id]) ?? r.reply ?? "";
    const reply = quote && r.reply && !open ? `<div class="req__reply"><p class="meta">Réponse envoyée${r.replied_at ? " le " + esc(fmtDate(r.replied_at)) : ""}${r.replied_by ? " par " + esc(nameOf(r.replied_by)) : ""}</p><p class="m">${esc(r.reply)}</p></div>` : "";
    const form = quote && open ? `<div class="req__reply"><label class="meta" for="reply-${esc(r.id)}">Réponse au client (le devis). Elle lui est envoyée par e-mail dans sa langue (${esc((r.lang || "fr").toUpperCase())}) et s’affiche sur sa page de suivi. La demande passe à « Traitée ».</label>
        <textarea class="fld" id="reply-${esc(r.id)}" data-reply-for="${esc(r.id)}" rows="8" maxlength="8000" placeholder="Bonjour ${esc(r.name)},&#10;&#10;Voici notre proposition pour votre projet : …&#10;Montant : …&#10;Délai : …">${esc(draft)}</textarea>
        <div class="row" style="margin-top:10px"><button class="btn btn-sm btn-d" type="button" data-act="req-reply-send" data-id="${esc(r.id)}">${S.sb ? "Envoyer la réponse par e-mail" : "Enregistrer la réponse (démo)"}</button><button class="btn btn-sm" type="button" data-act="req-reply-close" data-id="${esc(r.id)}">Annuler</button></div></div>` : "";
    const stBtns = Object.keys(REQ_ST).map((k) => `<button class="btn btn-sm${r.status === k ? " btn-d" : ""}" type="button" data-act="req-set" data-id="${esc(r.id)}" data-st="${k}" aria-pressed="${r.status === k}">${REQ_ST[k][0]}</button>`).join("");
    return `<article class="req">
      <div class="req__h"><span class="pill">${quote ? "Devis" : "Contact"}</span>${r.code ? `<span class="pill" title="Code de suivi communiqué au client" style="font-family:ui-monospace,Menlo,Consolas,monospace">${esc(r.code)}</span>` : ""}<b>${esc(r.name)}</b>
        <a href="mailto:${esc(r.email)}">${esc(r.email)}</a><span class="pill ${st[1]}">${st[0]}</span>
        <span class="meta" style="margin-left:auto">${esc(fmtDate(r.created_at))} · ${esc((r.lang || "").toUpperCase())}</span></div>
      <p class="meta" style="margin-top:6px">${[r.organisation, r.need, r.subject].filter(Boolean).map(esc).join(" · ")}</p>
      <p class="m">${esc(r.message)}</p>
      ${reply}${form}
      <div class="row" style="margin-top:12px;gap:8px;flex-wrap:wrap"><span class="meta">État :</span>${stBtns}
        <span style="flex:1"></span>
        ${quote && !open ? `<button class="btn btn-sm btn-y" type="button" data-act="req-reply-open" data-id="${esc(r.id)}">${r.reply ? "Modifier et renvoyer la réponse" : "Répondre au client"}</button>` : ""}
        <button class="btn btn-sm btn-danger" type="button" data-act="req-del" data-id="${esc(r.id)}">Supprimer</button></div>
    </article>`;
  }).join("")}</div>`;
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

/* Réponse au client : enregistrée, passée à « Traitée » et envoyée par e-mail (fonction /api/reponse). */
async function sendReply(b) {
  const id = b.dataset.id;
  const r = (A.requests || []).find((x) => String(x.id) === String(id));
  const text = (document.getElementById("reply-" + id)?.value || "").trim();
  if (!r) return;
  if (!text) { toast("Écrivez la réponse avant de l’envoyer.", true); return; }
  if (S.sb && !(await confirmDialog({ title: "Envoyer cette réponse à " + r.name + " ?", text: "Elle part par e-mail à " + r.email + " et s’affiche sur sa page de suivi. La demande passera à « Traitée ».", ok: "Envoyer" }))) return;
  b.disabled = true;
  if (!S.sb) {
    let list = JSON.parse(localStorage.getItem(C.localRequestsKey) || "[]");
    list = list.map((x) => (String(x.id) === String(id) ? Object.assign(x, { reply: text, status: "done", replied_at: new Date().toISOString() }) : x));
    localStorage.setItem(C.localRequestsKey, JSON.stringify(list));
    toast("Réponse enregistrée (mode démo : aucun e-mail envoyé).");
  } else {
    try {
      const { data } = await S.sb.auth.getSession();
      const token = data && data.session && data.session.access_token;
      const res = await fetch("../api/reponse", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token }, body: JSON.stringify({ id: r.id, reply: text }) });
      const j = await res.json().catch(() => null);
      if (!res.ok || !j || !j.ok) {
        b.disabled = false;
        const why = { forbidden: "vous n’avez pas la permission de traiter les demandes", unauthorized: "session expirée, reconnectez-vous", not_configured: "le serveur n’est pas configuré (clés Vercel)", invalid_fields: "réponse vide ou trop longue" }[j && j.error] || "erreur serveur";
        return toast("Réponse non envoyée : " + why + ".", true);
      }
      logActivity("request.reply", `${r.name}${r.code ? " (" + r.code + ")" : ""}`);
      toast(j.emailSent ? "Réponse envoyée à " + r.email + "." : "Réponse enregistrée et visible sur la page de suivi, mais l’e-mail n’est pas parti (" + (j.emailError || "Brevo") + ").", !j.emailSent);
    } catch (err) { b.disabled = false; return toast("Réponse non envoyée : vérifiez la connexion.", true); }
  }
  if (UI.replyOpen) delete UI.replyOpen[id];
  if (UI.replyDraft) delete UI.replyDraft[id];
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
    writeP(path, url);
    if (path.startsWith("@.")) { refreshImg(path, url); toast("Image chargée. Cliquez sur « Enregistrer et publier » pour la garder."); return; }
    touch(path);
    markDirty(); renderView();
    const m = path.match(ITEM_RE);
    const label = m ? (TABS.find((t) => t[0] === m[1])?.[1] || m[1]) + " › " + (getP(A.draft, m[1])[Number(m[2])].name || getP(A.draft, m[1])[Number(m[2])].i18n?.fr?.t || "") : "Général";
    logActivity("image.upload", label, { path, url: S.sb ? url : null });
    toast("Image mise à jour. Publication en cours…");
    await save();
  } catch (e) { toast(e.message, true); if (path.startsWith("@.")) refreshImg(path, readP(path)); else renderView(); }
}
function refreshImg(path, v) {
  const pv = document.querySelector(`[data-pv="${CSS.escape(path)}"]`);
  const u = previewUrl(v);
  if (pv) pv.innerHTML = u ? `<img src="${esc(u)}" alt="">` : "Aucune image";
  const inp = document.querySelector(`input[data-img][data-bind="${CSS.escape(path)}"]`);
  if (inp) inp.value = v && !String(v).startsWith("data:") ? v : "";
}

let saving = null, saveAgain = false;
async function save() {
  /* Une publication à la fois ; une demande arrivée pendant l’envoi repart juste après. */
  if (saving) { saveAgain = true; return saving; }
  saving = doSave();
  try { await saving; } finally { saving = null; }
  if (saveAgain) { saveAgain = false; if (A.dirty) await save(); }
}
async function doSave() {
  const btn = document.querySelector('[data-act="save"]');
  if (btn) { btn.disabled = true; btn.textContent = S.sb ? "Publication…" : "Enregistrement…"; }
  try {
    const changes = changesSummary();
    const now = new Date().toISOString();
    if (S.sb) {
      const { error } = await S.sb.from(C.contentTable).upsert({ id: C.contentRowId, data: A.draft, updated_at: now, updated_by: S.user.id });
      if (error) return toast("Publication impossible : " + error.message + ". Vos modifications sont gardées dans ce navigateur : réessayez avec « Publier ».", true);
      logActivity("content.publish", changes.length ? changes.map((c) => c.split(" :")[0]).join(", ") : "contenu", { changes });
      A.savedBy = S.user.id; UI.history = null;
    } else {
      try { localStorage.setItem(C.localContentKey, JSON.stringify(A.draft)); }
      catch (e) { return toast("Stockage du navigateur plein : réduisez ou retirez des images, ou exportez le contenu.", true); }
    }
    UI.published = JSON.parse(JSON.stringify(A.draft));
    A.dirty = false; A.savedAt = S.sb ? now : new Date().toISOString(); A.source = S.sb ? "supabase" : "local";
    clearDraftBackup();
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

/* ------------------------------ événements ------------------------------ */
function go(view) {
  if (modalOpen()) closeModal();
  A.view = view; UI.navOpen = false;
  if (view === "journal") UI.journal = null;
  renderShell(); window.scrollTo(0, 0);
}

async function onClick(e) {
  const b = e.target.closest("[data-act]");
  if (!b || b.disabled) return;
  const act = b.dataset.act, coll = b.dataset.coll, i = Number(b.dataset.i);
  if (act === "modal-close") { closeModal(); return; }
  if (await Content.onClick(act, b)) return;
  if (await Team.onClick(act, b)) return;
  if (!isDemo() && await Chat.onClick(act, b)) return;
  switch (act) {
    case "tab": go(b.dataset.v); break;
    case "rail": UI.rail = !UI.rail; localStorage.setItem("spark.admin.rail", UI.rail ? "1" : "0"); document.querySelector(".shell")?.classList.toggle("shell--rail", UI.rail); b.setAttribute("aria-label", (UI.rail ? "Déplier" : "Replier") + " le menu"); break;
    case "nav-open": UI.navOpen = true; document.querySelector(".shell")?.classList.add("nav-open"); document.querySelector(".side .tab")?.focus(); break;
    case "nav-close": UI.navOpen = false; document.querySelector(".shell")?.classList.remove("nav-open"); break;
    case "auth-mode": renderAuth(null, b.dataset.mode); break;
    case "theme-toggle": { const t = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark"; document.documentElement.setAttribute("data-theme", t); try { localStorage.setItem("spark-admin-theme", t); } catch (e) { /* stockage indisponible */ } break; }
    case "forgot-resend": b.disabled = true; await sendReset(UI.forgotLogin || ""); toast("Nouvel e-mail envoyé si ce compte existe."); startResendTimer(); break;
    case "pw-toggle": { const inp = b.parentElement.querySelector("input"); inp.type = inp.type === "password" ? "text" : "password"; break; }
    case "save": save(); break;
    case "logout": {
      const ok = await confirmDialog({ title: "Voulez-vous vraiment vous déconnecter ?", text: A.dirty ? "Des modifications ne sont pas encore publiées : elles seront perdues." : "Vous devrez saisir à nouveau votre identifiant et votre mot de passe.", ok: "Se déconnecter", danger: A.dirty });
      if (!ok) return;
      A.dirty = false; S.user = null; await S.sb.auth.signOut(); location.replace(location.pathname); break;
    }
    case "clear-img": {
      const pth = b.dataset.path; writeP(pth, "");
      if (pth.startsWith("@.")) { refreshImg(pth, ""); b.remove(); break; }
      touch(pth); markDirty(); renderView(); break;
    }
    case "reload-req": A.requests = null; renderView(); break;
    case "req-filter": UI.reqFilter = b.dataset.v; renderView(); break;
    case "req-set": { const r = A.requests.find((x) => String(x.id) === b.dataset.id); if (r && r.status !== b.dataset.st) updateRequest(b.dataset.id, { status: b.dataset.st }); break; }
    case "req-reply-open": UI.replyOpen = Object.assign(UI.replyOpen || {}, { [b.dataset.id]: true }); renderView(); document.getElementById("reply-" + b.dataset.id)?.focus(); break;
    case "req-reply-close": if (UI.replyOpen) delete UI.replyOpen[b.dataset.id]; if (UI.replyDraft) delete UI.replyDraft[b.dataset.id]; renderView(); break;
    case "req-reply-send": sendReply(b); break;
    case "req-del": if (await confirmDialog({ title: "Supprimer cette demande ?", text: "Elle sera effacée définitivement.", ok: "Supprimer", danger: true })) updateRequest(b.dataset.id, null, true); break;
    case "restore": {
      if (!(await confirmDialog({ title: "Restaurer cette version ?", text: A.dirty ? "Le brouillon contient des modifications non publiées : elles seront remplacées." : "Elle sera chargée dans le brouillon ; vous pourrez vérifier avant de publier.", ok: "Restaurer" }))) return;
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
    case "reset": if (await confirmDialog({ title: "Revenir au contenu par défaut ?", text: "Le brouillon sera remplacé par le contenu d’origine. Rien n’est publié tant que vous ne cliquez pas sur « Publier ».", ok: "Remplacer le brouillon", danger: true })) { A.draft = Store.normalize(null); A.open = {}; markDirty(); renderShell(); } break;
    case "clear-local": if (await confirmDialog({ title: "Effacer les données de ce navigateur ?", text: "Le contenu et les demandes enregistrés ici seront supprimés.", ok: "Effacer", danger: true })) { localStorage.removeItem(C.localContentKey); localStorage.removeItem(C.localRequestsKey); A.dirty = false; location.reload(); } break;
  }
}
ROOT.addEventListener("click", onClick);
MODAL.addEventListener("click", onClick);

function applyBind(el) {
  if (el.dataset.bind.startsWith("@.") && !EDIT.obj) return;   // fenêtre déjà fermée
  let v;
  if (el.type === "checkbox") v = el.checked;
  else if (el.dataset.lines != null) v = el.value.split("\n").map((s) => s.trim()).filter(Boolean);
  else if (el.dataset.num != null) v = Number(el.value);
  else v = el.value;
  if (el.dataset.hex != null && !/^#[0-9a-f]{6}$/i.test(v)) return;
  const path = el.dataset.bind;
  writeP(path, v);
  if (path.startsWith("@.")) Content.noteManual(path);
  else { touch(path); markDirty(); }
  if (el.dataset.img != null) {
    const pv = ROOT.querySelector(`[data-pv="${CSS.escape(el.dataset.bind)}"]`);
    const u = previewUrl(v);
    if (pv) pv.innerHTML = u ? `<img src="${esc(u)}" alt="">` : "Aucune image";
  }
}

function onInput(e) {
  const el = e.target;
  if (!isDemo() && Chat.onInput(el)) return;
  if (el.dataset && el.dataset.replyFor) { UI.replyDraft = Object.assign(UI.replyDraft || {}, { [el.dataset.replyFor]: el.value }); return; }
  if (!el.dataset || !el.dataset.bind || el.type === "checkbox" || el.tagName === "SELECT" || el.dataset.slug != null) return;
  applyBind(el);
}
ROOT.addEventListener("input", onInput);
MODAL.addEventListener("input", onInput);
async function onChange(e) {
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
  if (el.dataset.bind.startsWith("@.")) {
    if (el.type === "color" || el.dataset.hex != null) el.closest(".color")?.querySelectorAll("input").forEach((x) => { if (x !== el) x.value = el.value; });
    return;
  }
  if (el.type === "checkbox" || el.tagName === "SELECT" || el.dataset.slug != null || el.type === "color" || el.dataset.hex != null) renderView();
}
ROOT.addEventListener("change", onChange);
MODAL.addEventListener("change", onChange);
async function onSubmit(e) {
  const f = e.target;
  e.preventDefault();
  if (f.id === "login-form") return doLogin(f);
  if (f.id === "forgot-form") return doForgot(f);
  if (f.id === "setpw-form") return doSetPassword(f);
  if (await Team.onSubmit(f)) return;
  if (!isDemo()) await Chat.onSubmit(f);
}
ROOT.addEventListener("submit", onSubmit);
MODAL.addEventListener("submit", onSubmit);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && modalOpen()) { closeModal(); return; }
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

boot().catch((e) => { console.error(e); fatal("Une erreur a empêché l’ouverture de l’espace équipe. Réessayez ; si le problème continue, videz le cache du navigateur."); });
