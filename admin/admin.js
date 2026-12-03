/* =====================================================================
   SPARK – Interface d’administration (point d’entrée, module ES)
   ---------------------------------------------------------------------
   • Mode Supabase : connexion par identifiant ou e-mail + mot de passe.
     Chaque membre voit son interface selon son rôle :
       – Administrateur : tout, dont l’équipe et l’import/export ;
       – Adjoint : tableau de bord, profil, messagerie, et les sections
         autorisées (contenu du site et/ou demandes reçues).
   • Mode démo (Supabase non configuré) : sans connexion, contenu
     enregistré dans ce navigateur et exportable en js/content.js.
   Modules : core.js (état, champs), team.js (profil, équipe),
   chat.js (messagerie).
   ===================================================================== */
import {
  C, LANGS, I18N, Store, S, A, hooks, isDemo, isAdmin, can,
  esc, getP, setP, uniqueId, previewUrl, blankLangs, fmtDate, fullName, avatar,
  toast, markDirty, updateState, storeImage,
  field, select, check, colorField, imgField, langBar, langBox
} from "./core.js";
import * as Team from "./team.js";
import * as Chat from "./chat.js";

const ROOT = document.getElementById("admin");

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

/* Sections du menu : [id, libellé, groupe, condition d’accès] */
const TABS = [
  ["dash", "Accueil", "", () => true],
  ["chat", "Messagerie", "", () => true],
  ["general", "Général & coordonnées", "Contenu du site", () => can("content")],
  ["products", "Produits", "Contenu du site", () => can("content")],
  ["projects", "Réalisations", "Contenu du site", () => can("content")],
  ["services", "Services", "Contenu du site", () => can("content")],
  ["faq", "FAQ", "Contenu du site", () => can("content")],
  ["about", "Page À propos", "Contenu du site", () => can("content")],
  ["requests", "Demandes reçues", "Activité", () => can("requests")],
  ["team", "Équipe", "Administration", () => isAdmin()],
  ["data", "Import / export", "Administration", () => isAdmin() && can("content")],
  ["profile", "Mon profil", "Mon compte", () => true]
];
const CONTENT_VIEWS = ["general", "products", "projects", "services", "faq", "about", "data"];
const allowed = (id) => { const t = TABS.find((x) => x[0] === id); return !!t && t[3](); };

/* ------------------------------ démarrage ------------------------------ */
async function boot() {
  if (Store.hasSupabase()) {
    try {
      const mod = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm");
      S.sb = mod.createClient(C.supabaseUrl, C.supabaseAnonKey);
    } catch (e) {
      return fatal("Impossible de charger la bibliothèque Supabase. Vérifiez votre connexion internet.");
    }
    const { data } = await S.sb.auth.getSession();
    if (!data.session) return renderLogin();
    return afterLogin(data.session.user);
  }
  await loadDraft();
  renderShell();
}

async function afterLogin(u) {
  S.user = u;
  const { data: me, error } = await S.sb.from("staff").select("*").eq("user_id", u.id).maybeSingle();
  if (error || !me) return renderLogin("Ce compte (" + u.email + ") ne fait pas partie de l’équipe. Un administrateur doit l’ajouter (voir DOCUMENTATION.md).", true);
  if (!me.active) return renderLogin("Ce compte a été désactivé. Contactez un administrateur.", true);
  S.me = me;
  S.sb.from("staff").update({ last_seen_at: new Date().toISOString() }).eq("user_id", u.id).then(() => {});
  S.sb.auth.onAuthStateChange((evt) => { if (evt === "SIGNED_OUT") location.reload(); });
  if (can("content")) await loadDraft();
  renderShell();
  Chat.initChat();
}

async function loadDraft() {
  if (S.sb) {
    const { data, error } = await S.sb.from(C.contentTable).select("data, updated_at").eq("id", C.contentRowId).maybeSingle();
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

function fatal(msg) { ROOT.innerHTML = `<div class="login"><div class="login__card"><h1>Administration</h1><p class="banner" role="alert" style="margin-top:16px">${esc(msg)}</p></div></div>`; }

/* ------------------------------ connexion ------------------------------ */
function renderLogin(msg, signedIn) {
  ROOT.innerHTML = `<div class="login"><div class="login__card">
    <img src="../assets/img/logo-wide.png" alt="SPARK – Créer">
    <h1>Espace équipe</h1><p class="s">Connectez-vous avec votre identifiant (ou votre e-mail) et votre mot de passe.</p>
    ${msg ? `<p class="banner" role="alert" style="margin-top:16px">${esc(msg)}</p>` : ""}
    ${signedIn ? `<div class="row" style="margin-top:16px"><button class="btn" data-act="logout">Se déconnecter</button></div>` : `
    <form id="login-form" novalidate>
      <div><label class="l" for="lg-id">Identifiant ou e-mail</label><input class="fld" id="lg-id" name="login" type="text" required autocomplete="username" autocapitalize="none" spellcheck="false"></div>
      <div><label class="l" for="lg-pass">Mot de passe</label><input class="fld" id="lg-pass" name="password" type="password" required autocomplete="current-password"></div>
      <button class="btn btn-d" type="submit">Se connecter</button>
      <p class="hint" id="lg-err" role="alert"></p>
    </form>`}
    <p class="hint" style="margin-top:18px"><a href="../index.html">← Retour au site</a></p>
  </div></div>`;
  document.getElementById("lg-id")?.focus();
}

async function doLogin(form) {
  const err = document.getElementById("lg-err");
  if (!form.checkValidity()) { form.reportValidity(); return; }
  const btn = form.querySelector("button"); btn.disabled = true; err.textContent = "";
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
    btn.disabled = false;
  }
}

/* ------------------------------ structure ------------------------------ */
function renderShell() {
  if (!allowed(A.view)) A.view = "dash";
  const me = S.me;
  let lastGroup = null;
  const nav = TABS.filter((t) => t[3]()).map(([id, label, group]) => {
    const head = group && group !== lastGroup ? `<p class="side__group">${esc(group)}</p>` : "";
    lastGroup = group || lastGroup;
    return head + `<button class="tab" type="button" data-act="tab" data-v="${id}"${A.view === id ? ' aria-current="page"' : ""}>${esc(label)}<span class="count-slot" data-count="${id}">${countFor(id)}</span></button>`;
  }).join("");
  const showSave = CONTENT_VIEWS.includes(A.view) && can("content");
  ROOT.innerHTML = `<div class="shell">
    <aside class="side" aria-label="Sections">
      <div class="side__logo"><img src="../assets/img/logo-icon.png" alt=""><div>SPARK<small>Espace équipe</small></div></div>
      ${nav}
      <div class="side__foot">${me ? `<button class="side__me" type="button" data-act="tab" data-v="profile">${avatar(me, 36)}<span><b>${esc(fullName(me))}</b><small>${me.role === "admin" ? "Administrateur" : "Adjoint"}</small></span></button>
        <button class="btn btn-sm" type="button" data-act="logout" style="margin-top:10px">Déconnexion</button>` : "Mode démo (sans connexion)"}</div>
    </aside>
    <div class="main">
      <header class="top">
        <h1>${esc((TABS.find((t) => t[0] === A.view) || TABS[0])[1])}</h1>
        ${showSave ? `<span class="state" id="state"></span>` : ""}
        <a class="btn" href="../index.html" target="_blank" rel="noopener">Voir le site ↗</a>
        ${showSave ? `<button class="btn btn-y" type="button" data-act="save">${S.sb ? "Publier les modifications" : "Enregistrer"}</button>` : ""}
      </header>
      <main class="content${A.view === "chat" ? " content--chat" : ""}" id="view"></main>
    </div></div>`;
  renderView();
  updateState();
}

function countFor(id) {
  let n = null;
  if (id === "chat" && !isDemo()) n = Chat.unreadTotal() || null;
  else if (A.draft && id === "products") n = A.draft.products.length;
  else if (A.draft && id === "projects") n = A.draft.projects.length;
  else if (A.draft && id === "services") n = A.draft.services.length;
  else if (A.draft && id === "faq") n = A.draft.faq.length;
  else if (id === "requests" && A.requests) n = A.requests.filter((r) => r.status !== "done").length || null;
  return n == null ? "" : `<span class="count${id === "chat" ? " count--y" : ""}">${n}</span>`;
}
function refreshBadges() {
  document.querySelectorAll("[data-count]").forEach((el) => { el.innerHTML = countFor(el.dataset.count); });
  const u = isDemo() ? 0 : Chat.unreadTotal();
  document.title = (u ? `(${u}) ` : "") + "Espace équipe · SPARK – Créer";
}

function demoBanner() {
  return S.sb ? "" : `<div class="banner"><span>⚠</span><div><b>Mode démo — aucune authentification.</b> Les modifications sont enregistrées dans <i>ce navigateur</i> uniquement. Pour publier : <b>Import / export › Télécharger content.js</b>, puis remplacez <code>js/content.js</code>. Branchez Supabase pour les comptes, la messagerie et la publication directe (voir DOCUMENTATION.md).</div></div>`;
}

function renderView() {
  const v = document.getElementById("view");
  if (!v) return;
  const views = {
    dash: viewDash, general: viewGeneral, products: () => viewList("products"), projects: () => viewList("projects"),
    services: () => viewList("services"), faq: () => viewList("faq"), about: viewAbout, requests: viewRequests, data: viewData,
    team: Team.viewTeam, profile: Team.viewProfile, chat: Chat.viewChat
  };
  v.innerHTML = (A.view === "chat" ? "" : demoBanner()) + (views[A.view] || viewDash)();
  if (A.view === "chat") { const m = document.getElementById("chat-msgs"); if (m) m.scrollTop = m.scrollHeight; }
  if ((A.view === "requests" || A.view === "dash") && A.requests === null && can("requests")) loadRequests();
  refreshBadges();
}

hooks.renderView = renderView;
hooks.renderShell = renderShell;
hooks.refreshBadges = refreshBadges;

/* ------------------------------ vues ------------------------------ */
function viewDash() {
  const me = S.me;
  const hello = me ? `<div class="card hello">${avatar(me, 56)}<div><h2 style="font-size:22px">Bonjour ${esc(me.first_name || fullName(me))} 👋</h2><p class="sub">${me.role === "admin" ? "Administrateur · accès complet" : "Administrateur adjoint"}${me.job_title ? " · " + esc(me.job_title) : ""}</p></div></div>` : "";
  const tiles = [];
  if (!isDemo()) tiles.push(`<button class="stat stat--btn" type="button" data-act="tab" data-v="chat"><b>${Chat.unreadTotal()}</b><span>message(s) non lu(s)</span></button>`);
  if (can("requests")) tiles.push(`<button class="stat stat--btn" type="button" data-act="tab" data-v="requests"><b>${A.requests ? A.requests.filter((r) => r.status !== "done").length : "—"}</b><span>demande(s) à traiter</span></button>`);
  if (can("content") && A.draft) {
    const vis = (arr) => arr.filter((x) => x.visible !== false).length;
    tiles.push(`<button class="stat stat--btn" type="button" data-act="tab" data-v="products"><b>${vis(A.draft.products)}/${A.draft.products.length}</b><span>produits visibles</span></button>`);
    tiles.push(`<button class="stat stat--btn" type="button" data-act="tab" data-v="projects"><b>${vis(A.draft.projects)}/${A.draft.projects.length}</b><span>réalisations visibles</span></button>`);
  }
  if (isAdmin() && !isDemo()) tiles.push(`<button class="stat stat--btn" type="button" data-act="tab" data-v="team"><b>${Team.T.members ? Team.T.members.length : "…"}</b><span>membre(s) de l’équipe</span></button>`);
  if (isAdmin() && !isDemo() && Team.T.members === null) Team.loadTeam().then(() => { if (A.view === "dash") renderView(); });

  let checklist = "";
  if (isAdmin() && can("content") && A.draft) {
    const d = A.draft;
    const noImg = d.products.filter((p) => !p.image).length + d.projects.filter((p) => !p.image).length;
    const demoFlags = d.products.filter((p) => p.demo !== false).length + d.projects.filter((p) => p.demo !== false).length;
    checklist = `<div class="card"><h2>Avant la mise en ligne</h2><p class="sub">Source du contenu : ${S.sb ? "Supabase" + (A.source === "default" ? " (pas encore publié : le site affiche le contenu par défaut)" : "") : A.source === "local" ? "modifications de ce navigateur (démo)" : "js/content.js"}.</p>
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
  return `<div class="card"><h2>Identité visuelle</h2><p class="sub">Logos affichés dans l’en-tête, le pied de page et les visuels.</p><div class="sect">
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
  return `<div class="card"><h2>Textes de la page</h2><p class="sub">Titre, histoire, mission, vision, approche de l’innovation et ambitions.</p><div class="sect">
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
      <div class="item__title"><b>${esc(title || "(sans titre)")}</b><span>${esc(sub || "")}</span></div>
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
  if (A.requests === null) return `<p class="empty">Chargement des demandes…</p>`;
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

function viewData() {
  return `<div class="card"><h2>Exporter le contenu</h2><p class="sub">${S.sb ? "Sauvegarde du contenu (copie de sécurité)." : "Pour publier en mode démo : téléchargez <b>content.js</b> et remplacez le fichier <code>js/content.js</code> de l’hébergement. Les images téléversées sont intégrées au fichier."}</p>
      <div class="row" style="margin-top:14px"><button class="btn btn-d" type="button" data-act="export-js">Télécharger content.js</button><button class="btn" type="button" data-act="export-json">Télécharger content.json</button></div></div>
    <div class="card"><h2>Importer un contenu</h2><p class="sub">Fichier <b>.json</b> exporté depuis cette interface. Le contenu importé remplace le brouillon ; il faut ensuite ${S.sb ? "publier" : "enregistrer"}.</p>
      <div class="row" style="margin-top:14px"><label class="btn upl">Choisir un fichier .json…<input type="file" accept="application/json,.json" id="import-file"></label></div></div>
    <div class="card"><h2>Réinitialiser</h2><p class="sub">Revient au contenu d’origine de <code>js/content.js</code> (brouillon ; rien n’est perdu tant que vous n’avez pas ${S.sb ? "publié" : "enregistré"}).</p>
      <div class="row" style="margin-top:14px"><button class="btn btn-danger" type="button" data-act="reset">Revenir au contenu par défaut</button>${S.sb ? "" : `<button class="btn btn-danger" type="button" data-act="clear-local">Effacer les données de ce navigateur</button>`}</div></div>`;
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
  if (S.sb) {
    const q = S.sb.from(C.requestsTable);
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

/* ------------------------------ contenu : images, enregistrement ------------------------------ */
async function handleUpload(input) {
  const path = input.dataset.upload, file = input.files[0];
  if (!file) return;
  toast("Traitement de l’image…");
  try {
    const url = await storeImage(file, input.dataset.kind, path.split(".")[0]);
    if (!S.sb && url.length > 800000) toast("Image volumineuse : en mode démo, le stockage du navigateur est limité (environ 5 Mo au total).");
    setP(A.draft, path, url);
    markDirty(); renderView();
    toast("Image mise à jour. N’oubliez pas d’" + (S.sb ? "publier." : "enregistrer."));
  } catch (e) { toast(e.message, true); }
}

async function save() {
  const btn = document.querySelector('[data-act="save"]');
  if (btn) btn.disabled = true;
  try {
    if (S.sb) {
      const { error } = await S.sb.from(C.contentTable).upsert({ id: C.contentRowId, data: A.draft, updated_at: new Date().toISOString(), updated_by: S.user.id });
      if (error) return toast("Publication impossible : " + error.message, true);
    } else {
      try { localStorage.setItem(C.localContentKey, JSON.stringify(A.draft)); }
      catch (e) { return toast("Stockage du navigateur plein : réduisez ou retirez des images, ou exportez le contenu.", true); }
    }
    A.dirty = false; A.savedAt = new Date().toISOString(); A.source = S.sb ? "supabase" : "local";
    updateState();
    toast(S.sb ? "Contenu publié : le site est à jour." : "Enregistré dans ce navigateur. Exportez content.js pour publier.");
  } finally { if (btn) btn.disabled = false; }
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
  if (coll === "products") arr.push({ id: uniqueId(coll, "nouveau-produit"), name: "Nouveau produit", mono: "Np", color: "#1F4E79", cat: "saas", logo: "", image: "", visible: false, demo: true, i18n: blankLangs({ tag: "", ben: [], feat: [], plan: "", price: "", per: "" }) });
  if (coll === "projects") arr.push({ id: uniqueId(coll, "nouveau-projet"), cat: "web", theme: 0, stack: "", image: "", visible: false, demo: false, i18n: blankLangs({ t: "Nouveau projet", s: "", d: "" }) });
  if (coll === "services") arr.push({ id: uniqueId(coll, "nouveau-service"), icon: ICONS[0][1], visible: false, i18n: blankLangs({ t: "Nouveau service", d: "", x: "" }) });
  if (coll === "faq") arr.push({ id: uniqueId(coll, "question"), visible: false, i18n: blankLangs({ q: "Nouvelle question", a: "" }) });
  if (coll === "about.values") arr.push({ id: uniqueId(coll, "valeur"), visible: false, i18n: blankLangs({ t: "Nouvelle valeur", d: "" }) });
  A.open[coll] = arr.length - 1;
  A.editLang = "fr";
  markDirty(); renderShell();
  document.querySelectorAll(".item.open").forEach((el, i, all) => { if (i === all.length - 1) el.scrollIntoView({ behavior: "smooth", block: "start" }); });
}

/* ------------------------------ événements ------------------------------ */
ROOT.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-act]");
  if (!b || b.disabled) return;
  const act = b.dataset.act, coll = b.dataset.coll, i = Number(b.dataset.i);
  if (await Team.onClick(act, b)) return;
  if (!isDemo() && await Chat.onClick(act, b)) return;
  switch (act) {
    case "tab":
      if (A.dirty && CONTENT_VIEWS.includes(A.view) && !CONTENT_VIEWS.includes(b.dataset.v) && !confirm("Des modifications ne sont pas encore publiées. Changer de section quand même ? (elles restent en brouillon tant que la page est ouverte)")) return;
      A.view = b.dataset.v; renderShell(); window.scrollTo(0, 0); break;
    case "save": save(); break;
    case "logout":
      if (A.dirty && !confirm("Des modifications ne sont pas publiées. Se déconnecter quand même ?")) return;
      A.dirty = false; await S.sb.auth.signOut(); location.reload(); break;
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
    case "clear-img": setP(A.draft, b.dataset.path, ""); markDirty(); renderView(); break;
    case "add-social": A.draft.settings.socials = (A.draft.settings.socials || []).concat([{ label: "", url: "" }]); markDirty(); renderView(); break;
    case "del-social": A.draft.settings.socials.splice(i, 1); markDirty(); renderView(); break;
    case "reload-req": A.requests = null; renderView(); break;
    case "req-status": { const r = A.requests.find((x) => String(x.id) === b.dataset.id); updateRequest(b.dataset.id, { status: r && r.status === "done" ? "new" : "done" }); break; }
    case "req-del": if (confirm("Supprimer cette demande ?")) updateRequest(b.dataset.id, null, true); break;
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
  if (await Team.onSubmit(f)) return;
  if (!isDemo()) await Chat.onSubmit(f);
});
ROOT.addEventListener("keydown", (e) => { if (!isDemo()) Chat.onKeydown(e); });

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
