/* =====================================================================
   SPARK – Admin · Contenu du site
   Lecture d’abord : chaque rubrique s’affiche en cartes repliées.
   Un clic ouvre sa fenêtre (aperçu, langues, auteur) ; « Modifier »
   y propose le formulaire. « Enregistrer et publier » met aussitôt en ligne
   et retraduit automatiquement les langues ; « Publier » sert à réessayer.
   ===================================================================== */
import {
  S, A, LANGS, LANG_CODES, I18N, hooks, esc, getP, setP, uniqueId, previewUrl, blankLangs, fmtDate,
  toast, markDirty, icon, nameOf, field, select, check, colorField, imgField,
  EDIT, clone, openModal, closeModal, confirmDialog, infoRow
} from "./core.js";
import { syncTranslations, AUTO_LANGS } from "./translate.js";

const SOCIALS = window.SparkStore.SOCIALS;
const socialIcon = window.SparkStore.socialIcon;
const CAT_OPTS = Object.entries(I18N.fr.prd.catsLong);
const WCAT_OPTS = Object.entries(I18N.fr.work.cats);
const THEME_OPTS = [["0", "Sombre"], ["1", "Clair"], ["2", "Jaune"]];
export const SVC_ICONS = [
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
  ["Formation (chapeau)", "M2 9l10-5 10 5-10 5z M6 11v5c3 2 9 2 12 0v-5"],
  ["Lecture animée (motion design)", "M8 5h13v14H8z M12.5 9.5v5l4-2.5z M2 9h3.5 M1 12h4.5 M2 15h3.5"],
  ["Clap (vidéo publicitaire)", "M3 10h18v10H3z M3 10L2.4 6 19.6 3.2l.6 4 M6.8 5.4l2.6 3.9 M12.4 4.4l2.6 3.9 M10 13v4.5l3.8-2.25z"]
];

/* Champs texte (traduisibles) de chaque rubrique : [clé, libellé, type] */
export const FIELDS = {
  products: [["tag", "Accroche", "textarea"], ["ben", "Avantages (un par ligne)", "lines"], ["feat", "Fonctionnalités (une par ligne)", "lines"], ["price", "Prix affiché", "text"], ["per", "Période (ex. / mois)", "text"], ["plan", "Modalités d’abonnement", "textarea"]],
  projects: [["t", "Titre", "text"], ["s", "Secteur", "text"], ["d", "Description", "textarea"]],
  services: [["t", "Titre", "text"], ["d", "Description courte", "textarea"], ["x", "Détail (page Services)", "textarea"]],
  faq: [["q", "Question", "text"], ["a", "Réponse", "textarea"]],
  "about.values": [["t", "Valeur", "text"], ["d", "Description", "textarea"]],
  about: [["title", "Titre de la page", "text"], ["story", "Raison d’être, en une phrase", "textarea"], ["story2", "Raison d’être, développement", "textarea"], ["mission", "Mission", "textarea"], ["vision", "Vision", "textarea"], ["innov", "Approche de l’innovation", "textarea"], ["ambs", "Ambitions (une par ligne)", "lines"]]
};
const META = {
  products: { one: "produit", add: "Ajouter un produit", hint: "Cliquez sur un produit pour le voir et le modifier. L’ordre est celui du site." },
  projects: { one: "réalisation", add: "Ajouter une réalisation", hint: "Cliquez sur une réalisation pour la voir et la modifier." },
  services: { one: "service", add: "Ajouter un service", hint: "Les services alimentent l’accueil, la page Services, le formulaire de devis et le pied de page." },
  faq: { one: "question", add: "Ajouter une question", hint: "Questions fréquentes de la page Services. La première est ouverte par défaut sur le site." },
  "about.values": { one: "valeur", add: "Ajouter une valeur", hint: "" }
};
const UIc = { lang: "fr", fresh: null };     // langue d’aperçu dans les fenêtres

/* ------------------------------ utilitaires ------------------------------ */
/* Chaque modification validée est publiée aussitôt : plus de brouillon oublié
   qui disparaît à l’actualisation. Le bouton « Publier » reste pour réessayer. */
function commit() { markDirty(); return hooks.publish(); }
/* Lien saisi sans « https:// » (ex. www.monsite.com) : on le complète. */
export function normUrl(u) {
  u = String(u || "").trim();
  if (!u) return "";
  if (/^[a-z][a-z0-9+.-]*:/i.test(u)) return u;
  return "https://" + u.replace(/^\/+/, "");
}
const LINK_FIELDS = [["url", "Site web ou lien principal"], ["appStore", "App Store (iPhone)"], ["playStore", "Google Play (Android)"]];
function linkFields(intro) {
  return `<div class="box-links"><p class="hint">${esc(intro)}</p><div class="grid3">${LINK_FIELDS.map(([k, l]) => field("@." + k, l + " (facultatif)", { type: "url", ph: "https://…" })).join("")}</div></div>`;
}
const linksText = (x) => LINK_FIELDS.filter(([k]) => x[k]).map(([k, l]) => l.split(" (")[0] + " : " + x[k]).join(" · ") || "Aucun";
const filled = (v) => (Array.isArray(v) ? v.length > 0 : !!(v && String(v).trim()));
function langState(map, keys, manual) {
  return LANG_CODES.map((l) => {
    const ok = keys.every((k) => !filled((map?.fr || {})[k]) || filled((map?.[l] || {})[k]));
    const man = l !== "fr" && manual && manual[l] && Object.keys(manual[l]).length;
    return { l, ok, man };
  });
}
function langDots(map, keys, manual) {
  return `<span class="ldots" title="Langues">${langState(map, keys, manual).map((s) => `<i class="${s.ok ? "" : "miss"}" title="${s.l.toUpperCase()} : ${s.ok ? "traduit" : "à traduire"}">${s.l.toUpperCase()}</i>`).join("")}</span>`;
}
export const byLine = (x) => (x && x._at ? `<span class="byline">${icon("pencil", 12)} ${esc(x._by ? nameOf(x._by) : "Modifié")} · ${esc(fmtDate(x._at))}</span>` : "");
const titleOf = (coll, x) => { const fr = (x.i18n && x.i18n.fr) || {}; return coll === "products" ? x.name : coll === "faq" ? fr.q : fr.t || x.id; };
const subOf = (coll, x) => { const fr = (x.i18n && x.i18n.fr) || {}; return coll === "products" ? (I18N.fr.prd.catsLong[x.cat] || x.cat) : coll === "projects" ? (I18N.fr.work.cats[x.cat] || x.cat) + (fr.s ? " — " + fr.s : "") : coll === "faq" ? fr.a : fr.d || ""; };
function media(coll, x, i, big) {
  const img = previewUrl(coll === "products" ? (big ? x.image || x.logo : x.image || x.logo) : x.image);
  if (coll === "services") return `<span class="cmedia cmedia--ic"><svg width="${big ? 40 : 28}" height="${big ? 40 : 28}" viewBox="0 0 24 24" fill="none" stroke="#FFC928" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${esc(x.icon)}"/></svg></span>`;
  if (coll === "faq") return `<span class="cmedia cmedia--ic"><span class="cmedia__q">?</span></span>`;
  if (coll === "about.values") return `<span class="cmedia cmedia--ic"><span class="cmedia__q">${esc(((x.i18n?.fr?.t) || "V").slice(0, 1))}</span></span>`;
  if (img) return `<span class="cmedia"><img src="${esc(img)}" alt="" loading="lazy"></span>`;
  return `<span class="cmedia cmedia--tile" style="background:${esc(x.color || "#2A2B2F")}">${coll === "products" ? esc(x.mono || "") : ""}</span>`;
}

/* ------------------------------ vues en cartes ------------------------------ */
export function viewList(coll) {
  const m = META[coll], arr = getP(A.draft, coll), keys = FIELDS[coll].map((f) => f[0]);
  const cards = arr.map((x, i) => `<button class="ccard${x.visible === false ? " is-off" : ""}${UIc.fresh === x ? " is-fresh" : ""}" type="button" data-act="item-open" data-coll="${coll}" data-i="${i}">
      ${media(coll, x, i)}
      <span class="ccard__body"><b>${esc(titleOf(coll, x) || "Sans titre")}</b><span class="ccard__sub">${esc(subOf(coll, x) || "")}</span>
        <span class="ccard__chips">${x.visible === false ? `<span class="pill pill--off">Masqué</span>` : `<span class="pill pill--ok">En ligne</span>`}${langDots(x.i18n, keys, x._manual)}</span>
        ${byLine(x)}</span></button>`).join("");
  return `<div class="listhead"><p class="hint">${esc(m.hint)}</p><button class="btn btn-d" type="button" data-act="item-new" data-coll="${coll}">${icon("plus", 18)} ${esc(m.add)}</button></div>
    <div class="cgrid${coll === "faq" ? " cgrid--wide" : ""}">${cards || `<p class="empty">Rien pour l’instant. Ajoutez le premier élément.</p>`}</div>`;
}

/* Fenêtre « aperçu » d’un élément */
function itemView(coll, i) {
  const x = getP(A.draft, coll)[i], keys = FIELDS[coll], arr = getP(A.draft, coll);
  const L = UIc.lang, t = (x.i18n && x.i18n[L]) || {}, fr = (x.i18n && x.i18n.fr) || {};
  const tabs = `<div class="ltabs" role="tablist">${langState(x.i18n, keys.map((k) => k[0]), x._manual).map((s) => `<button type="button" role="tab" aria-selected="${L === s.l}" data-act="view-lang" data-l="${s.l}" data-coll="${coll}" data-i="${i}"><i class="${s.ok ? "" : "miss"}"></i>${s.l.toUpperCase()}</button>`).join("")}</div>`;
  const rows = keys.map(([k, label, type]) => {
    const v = t[k], fallback = !filled(v) && filled(fr[k]) && L !== "fr";
    const shown = filled(v) ? v : fallback ? fr[k] : "";
    const tag = L === "fr" ? "" : x._manual?.[L]?.[k] ? `<em class="ltag">corrigé à la main</em>` : fallback ? `<em class="ltag ltag--miss">à traduire · le français s’affiche</em>` : filled(v) ? `<em class="ltag ltag--auto">traduit</em>` : "";
    const val = Array.isArray(shown) ? `<ul>${shown.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>` : `<p>${esc(shown || "—")}</p>`;
    return `<div class="vrow${fallback ? " vrow--fb" : ""}"><small>${esc(label.replace(/ \(.*\)$/, ""))}${tag}</small>${val}</div>`;
  }).join("");
  const facts = [];
  if (coll === "products") facts.push(["Catégorie", I18N.fr.prd.catsLong[x.cat]], ["Liens", linksText(x)], ["Page sur le site", "produits.html#" + x.id]);
  if (coll === "projects") facts.push(["Catégorie", I18N.fr.work.cats[x.cat]], ["Technologies", x.stack], ["Liens", linksText(x)], ["Page sur le site", "realisations.html#" + x.id]);
  if (coll === "services") facts.push(["Lien", "services.html#svc-" + x.id]);
  const body = `<div class="iview">
      <div class="iview__media">${media(coll, x, i, true)}</div>
      <div class="iview__main">
        <div class="iview__head"><h3>${esc(titleOf(coll, x) || "Sans titre")}</h3>
          <div class="ccard__chips">${x.visible === false ? `<span class="pill pill--off">Masqué sur le site</span>` : `<span class="pill pill--ok">En ligne</span>`}</div>
          ${byLine(x)}</div>
        ${facts.length ? `<dl class="facts">${facts.map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b || "—")}</dd></div>`).join("")}</dl>` : ""}
        ${tabs}<div class="vrows">${rows}</div>
      </div></div>`;
  const foot = `<button class="btn btn-danger" type="button" data-act="item-del" data-coll="${coll}" data-i="${i}">${icon("trash", 16)} Supprimer</button>
    <span class="foot__sp"></span>
    <button class="btn btn-ic" type="button" data-act="item-move" data-coll="${coll}" data-i="${i}" data-d="-1" aria-label="Avancer dans l’ordre"${i === 0 ? " disabled" : ""}>↑</button>
    <button class="btn btn-ic" type="button" data-act="item-move" data-coll="${coll}" data-i="${i}" data-d="1" aria-label="Reculer dans l’ordre"${i === arr.length - 1 ? " disabled" : ""}>↓</button>
    <button class="btn" type="button" data-act="item-toggle-vis" data-coll="${coll}" data-i="${i}">${icon(x.visible === false ? "eye" : "eyeoff", 16)} ${x.visible === false ? "Afficher" : "Masquer"}</button>
    <button class="btn btn-d" type="button" data-act="item-edit" data-coll="${coll}" data-i="${i}">${icon("pencil", 16)} Modifier</button>`;
  openModal({ title: esc(META[coll] ? META[coll].one.charAt(0).toUpperCase() + META[coll].one.slice(1) : "Élément"), body, footer: foot, size: "lg" });
}

/* ------------------------------ fenêtre de modification ------------------------------ */
function langEditor(keys) {
  const L = EDIT.ctx.lang || "fr";
  const tabs = `<div class="ltabs" role="tablist">${LANGS.map((l) => `<button type="button" role="tab" aria-selected="${L === l.code}" data-act="edit-lang" data-l="${l.code}">${l.code === "fr" ? "Français (source)" : esc(l.short)}${l.code !== "fr" && EDIT.obj._manual?.[l.code] && Object.keys(EDIT.obj._manual[l.code]).length ? " ✎" : ""}</button>`).join("")}</div>`;
  const note = L === "fr" ? `<p class="hint">Écrivez en français : à l’application, l’anglais, l’espagnol, le portugais et le swahili sont retraduits automatiquement. Le lingala reste à traduire à la main (le site affiche le français en attendant).</p>`
    : `<p class="hint">${AUTO_LANGS.includes(L) ? "Traduction automatique. Si vous corrigez un champ ici, il ne sera plus écrasé par la traduction automatique." : "Ce service gratuit ne traduit pas le lingala : saisissez le texte ici. Un champ vide affiche le français."}</p>`;
  return `<div class="box-lang">${tabs}${note}${keys.map(([k, label, type]) => field(`@.i18n.${L}.${k}`, label, { type: type === "text" ? "text" : type })).join("")}</div>`;
}

function editForm(coll) {
  const p = EDIT.obj, i = EDIT.ctx.i;
  let top = "";
  if (coll === "products") top = `<div class="grid3">${field("@.name", "Nom du produit")}${field("@.mono", "Monogramme", { max: 3, hint: "2 lettres, si pas de logo." })}${colorField("@.color", "Couleur", p.color)}${select("@.cat", "Catégorie", p.cat, CAT_OPTS)}${field("@.id", "Identifiant de la fiche", { slug: true, coll, index: i, hint: "Court, sans espaces : produits.html#" + p.id })}</div>
      <div class="row">${check("@.visible", "Visible sur le site", p.visible !== false)}</div>
      ${linkFields("Liens du produit : chaque lien renseigné ajoute un bouton sur sa carte du site (site web, App Store, Google Play ou toute autre adresse).")}
      ${imgField("@.logo", "Logo du produit", "Carré, 256×256 px minimum. Remplace le monogramme.", "logo")}
      ${imgField("@.image", "Visuel du produit", "16:10, 1600×1000 px conseillé.", "photo")}`;
  if (coll === "projects") top = `<div class="grid3">${select("@.cat", "Catégorie", p.cat, WCAT_OPTS)}${select("@.theme", "Style du visuel généré", String(p.theme || 0), THEME_OPTS)}${field("@.stack", "Technologies")}${field("@.id", "Identifiant (lien)", { slug: true, coll, index: i })}</div>
      <div class="row">${check("@.visible", "Visible sur le site", p.visible !== false)}</div>
      ${linkFields("Liens de la réalisation : chaque lien renseigné ajoute un bouton sur sa carte du site (site en ligne, App Store, Google Play ou toute autre adresse).")}
      ${imgField("@.image", "Image du projet", "16:10, 1600×1000 px conseillé.", "photo")}`;
  if (coll === "services") {
    const known = SVC_ICONS.some((x) => x[1] === p.icon);
    top = `<div class="grid2">${select("@.icon", "Pictogramme", known ? p.icon : "", (known ? [] : [["", "Personnalisé"]]).concat(SVC_ICONS.map(([l, d]) => [d, l])))}${field("@.id", "Identifiant (lien)", { slug: true, coll, index: i })}</div>
      <div class="row">${check("@.visible", "Visible sur le site", p.visible !== false)}</div>`;
  }
  if (coll === "faq" || coll === "about.values") top = `<div class="row">${check("@.visible", "Visible sur le site", p.visible !== false)}</div>`;
  /* Les textes d’abord (le plus souvent modifiés), puis réglages et images. */
  const cut = top.indexOf("<div class=\"row\">");
  const head = cut > 0 ? top.slice(0, cut) : "", rest = cut > 0 ? top.slice(cut) : top;
  return `<div class="eform">${head}${langEditor(FIELDS[coll])}${rest}</div>`;
}

function openEdit(coll, i, isNew) {
  const src = isNew ? newItem(coll) : getP(A.draft, coll)[i];
  EDIT.obj = clone(src);
  EDIT.obj._manual = EDIT.obj._manual || {};
  EDIT.ctx = { coll, i: isNew ? getP(A.draft, coll).length : i, isNew, lang: "fr", beforeFr: clone((src.i18n && src.i18n.fr) || {}) };
  renderEdit();
}
const ART = { products: ["le produit", "Nouveau produit"], projects: ["la réalisation", "Nouvelle réalisation"], services: ["le service", "Nouveau service"], faq: ["la question", "Nouvelle question"], "about.values": ["la valeur", "Nouvelle valeur"], about: ["les textes de la page À propos", ""] };
function renderEdit() {
  const { coll, isNew } = EDIT.ctx;
  openModal({
    title: esc(isNew ? ART[coll][1] : "Modifier " + ART[coll][0]),
    body: coll === "about" ? `<div class="eform">${langEditor(FIELDS.about)}</div>` : editForm(coll),
    footer: `<span class="foot__sp"></span><button class="btn" type="button" data-act="modal-close">Annuler</button><button class="btn btn-y" type="button" data-act="edit-apply">${icon("check", 16)} Enregistrer et publier</button>`,
    size: "lg", kind: "mdl--edit"
  });
}

function newItem(coll) {
  const by = { _by: S.user ? S.user.id : null, _at: new Date().toISOString() };
  if (coll === "products") return Object.assign({ id: uniqueId(coll, "nouveau-produit"), name: "Nouveau produit", mono: "Np", color: "#1F4E79", cat: "saas", logo: "", image: "", url: "", appStore: "", playStore: "", visible: true, i18n: blankLangs({ tag: "", ben: [], feat: [], plan: "", price: "", per: "" }) }, by);
  if (coll === "projects") return Object.assign({ id: uniqueId(coll, "nouveau-projet"), cat: "web", theme: 0, stack: "", image: "", url: "", appStore: "", playStore: "", visible: true, i18n: blankLangs({ t: "", s: "", d: "" }) }, by);
  if (coll === "services") return Object.assign({ id: uniqueId(coll, "nouveau-service"), icon: SVC_ICONS[0][1], visible: true, i18n: blankLangs({ t: "", d: "", x: "" }) }, by);
  if (coll === "faq") return Object.assign({ id: uniqueId(coll, "question"), visible: true, i18n: blankLangs({ q: "", a: "" }) }, by);
  return Object.assign({ id: uniqueId(coll, "valeur"), visible: true, i18n: blankLangs({ t: "", d: "" }) }, by);
}

/* Applique la copie de travail au brouillon, avec traduction automatique. */
async function applyEdit(btn) {
  const { coll, i, isNew, beforeFr } = EDIT.ctx;
  const obj = EDIT.obj;
  const fr = (obj.i18n && obj.i18n.fr) || {};
  const first = FIELDS[coll][0][0];
  if (coll !== "about" && coll !== "products" && !filled(fr[first])) { toast("Renseignez au moins « " + FIELDS[coll][0][1] + " » en français.", true); return; }
  if (coll === "products" && !String(obj.name || "").trim()) { toast("Donnez un nom au produit.", true); return; }
  if (coll === "products" || coll === "projects") {
    for (const [k, l] of LINK_FIELDS) {
      obj[k] = normUrl(obj[k]);
      if (obj[k] && !/^https?:\/\/[^\s.\/]+\.[^\s]+$/i.test(obj[k])) { toast("Le lien « " + l + " » ne semble pas valide. Exemple : https://monsite.com", true); return; }
    }
  }
  btn.disabled = true; btn.innerHTML = `<span class="spin"></span> Traduction…`;
  const rep = await syncTranslations(obj.i18n, beforeFr, obj._manual, LANG_CODES, FIELDS[coll].map((f) => f[0]));
  obj._by = S.user ? S.user.id : null; obj._at = new Date().toISOString();
  if (coll === "about") { A.draft.about.i18n = obj.i18n; A.draft.about._manual = obj._manual; A.draft.about._by = obj._by; A.draft.about._at = obj._at; }
  else { const arr = getP(A.draft, coll); if (isNew) arr.push(obj); else arr[i] = obj; }
  UIc.fresh = obj;
  closeModal();
  hooks.renderShell();
  setTimeout(() => { UIc.fresh = null; }, 50);
  toast(applyMessage(rep));
  await commit();
}
function applyMessage(rep) {
  const parts = ["Modifications enregistrées."];
  if (rep.changed && rep.changed.length) {
    if (rep.done.size) parts.push("Traduit en " + [...rep.done].map((l) => l.toUpperCase()).join(", ") + ".");
    if (rep.failed.size) parts.push("Traduction indisponible pour " + [...rep.failed].map((l) => l.toUpperCase()).join(", ") + " : le français s’affiche en attendant.");
    if (rep.pending.size) parts.push("Lingala à traduire.");
  }
  parts.push("Publication en cours…");
  return parts.join(" ");
}

/* ------------------------------ Général ------------------------------ */
export function viewGeneral() {
  const s = A.draft.settings, social = s.social || {};
  const logo = (k, label) => { const u = previewUrl(s[k]); return `<figure class="logo-fig"><span class="logo-fig__img">${u ? `<img src="${esc(u)}" alt="">` : "Aucune image"}</span><figcaption>${esc(label)}</figcaption></figure>`; };
  const active = SOCIALS.filter((n) => social[n.id]).length;
  return `<section class="card"><div class="card__head"><div><h2>Identité visuelle</h2><p class="sub">Logos et image d’accueil du site.</p></div><button class="btn" type="button" data-act="gen-edit" data-part="identity">${icon("pencil", 16)} Modifier</button></div>
      <div class="logo-row">${logo("logoWide", "Logo principal")}${logo("logoIcon", "Icône de marque")}${logo("heroImage", "Image d’accueil (facultative)")}</div>${byLine(s)}</section>
    <section class="card"><div class="card__head"><div><h2>Coordonnées</h2><p class="sub">Page Contact et pied de page. Une information vide n’apparaît pas sur le site. Cliquez sur une ligne pour la modifier.</p></div></div>
      <div class="irows">${[["mail", "E-mail", s.email], ["phone", "Téléphone", s.phone], ["chat", "WhatsApp", s.whatsapp], ["home", "Adresse", (s.address || {}).fr], ["history", "Horaires", (s.hours || {}).fr]].map(([ic, l, v]) => infoRow(ic, l, v, "gen-edit", 'data-part="contact"')).join("")}</div></section>
    <section class="card"><div class="card__head"><div><h2>Réseaux sociaux</h2><p class="sub">${active ? active + " réseau(x) affiché(s) sur le site." : "Aucun réseau affiché pour l’instant."} Ajoutez un lien : l’icône s’active aussitôt sur le site.</p></div></div>
      <div class="sgrid">${SOCIALS.map((n) => { const on = !!social[n.id]; return `<button class="stile${on ? " is-on" : ""}" type="button" data-act="social-edit" data-net="${n.id}" style="--brand:#${n.color}">
        <span class="stile__ic"><img src="${esc(socialIcon(n))}" alt="" width="26" height="26" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('b'),{textContent:'${n.label.slice(0, 2)}'}))"></span>
        <span class="stile__txt"><b>${esc(n.label)}</b><small>${on ? "Actif" : "Ajouter le lien"}</small></span>${on ? `<i class="stile__dot" aria-label="actif"></i>` : ""}</button>`; }).join("")}</div></section>`;
}

function genEdit(part) {
  EDIT.obj = clone(A.draft.settings);
  EDIT.ctx = { coll: "settings", part, beforeAddr: { address: (A.draft.settings.address || {}).fr, hours: (A.draft.settings.hours || {}).fr } };
  if (part === "identity") {
    openModal({ title: "Identité visuelle", size: "lg", kind: "mdl--edit",
      body: `<div class="eform">${imgField("@.logoWide", "Logo principal (horizontal)", "PNG sur fond noir ou transparent, environ 500×180 px.", "logo")}${imgField("@.logoIcon", "Icône de marque (carrée)", "PNG carré, 256×256 px minimum.", "logo")}${imgField("@.heroImage", "Image d’accueil (facultative)", "Remplace l’illustration du haut de l’accueil. 4:3, 1600×1200 px. Laissez vide pour garder l’illustration.", "photo")}</div>`,
      footer: `<span class="foot__sp"></span><button class="btn" type="button" data-act="modal-close">Annuler</button><button class="btn btn-y" type="button" data-act="gen-apply">${icon("check", 16)} Enregistrer et publier</button>` });
  } else {
    openModal({ title: "Coordonnées", size: "md", kind: "mdl--edit",
      body: `<div class="eform"><div class="grid2">${field("@.email", "Adresse e-mail", { type: "email" })}${field("@.phone", "Téléphone", { type: "tel" })}</div>${field("@.whatsapp", "WhatsApp (facultatif)", { type: "tel", ph: "+243 …", hint: "Format international ; le site crée un lien direct." })}
        ${field("@.address.fr", "Adresse")}${field("@.hours.fr", "Horaires")}<p class="hint">Adresse et horaires sont retraduits automatiquement dans les autres langues. Laissez un champ vide pour le masquer sur le site.</p></div>`,
      footer: `<span class="foot__sp"></span><button class="btn" type="button" data-act="modal-close">Annuler</button><button class="btn btn-y" type="button" data-act="gen-apply">${icon("check", 16)} Enregistrer et publier</button>` });
  }
}
async function genApply(btn) {
  const obj = EDIT.obj, ctx = EDIT.ctx;
  if (ctx.part === "contact") {
    btn.disabled = true; btn.innerHTML = `<span class="spin"></span> Traduction…`;
    const map = {}; LANG_CODES.forEach((l) => { map[l] = { address: (obj.address || {})[l] || "", hours: (obj.hours || {})[l] || "" }; });
    const rep = await syncTranslations(map, ctx.beforeAddr, obj._manual, LANG_CODES, ["address", "hours"]);
    obj.address = {}; obj.hours = {};
    LANG_CODES.forEach((l) => { obj.address[l] = map[l].address; obj.hours[l] = map[l].hours; });
    finishSettings(obj); toast(applyMessage(rep));
  } else { finishSettings(obj); toast(applyMessage({ changed: [] })); }
}
function finishSettings(obj) {
  obj._by = S.user ? S.user.id : null; obj._at = new Date().toISOString();
  A.draft.settings = obj; closeModal(); hooks.renderShell(); commit();
}

function socialEdit(id) {
  const n = SOCIALS.find((x) => x.id === id), cur = (A.draft.settings.social || {})[id] || "";
  openModal({ title: esc(n.label), size: "sm", kind: "mdl--edit",
    body: `<div class="eform"><div class="social-head" style="--brand:#${n.color}"><img src="${esc(socialIcon(n))}" alt="" width="40" height="40" onerror="this.remove()"><p>Collez l’adresse de votre page ${esc(n.label)}. L’icône apparaît sur le site dès la publication.</p></div>
      <div><label class="l" for="soc-url">Lien de la page</label><input class="fld" id="soc-url" type="url" value="${esc(cur)}" placeholder="https://…" inputmode="url"></div></div>`,
    footer: `${cur ? `<button class="btn btn-danger" type="button" data-act="social-remove" data-net="${id}">${icon("trash", 16)} Retirer le lien</button>` : ""}<span class="foot__sp"></span><button class="btn" type="button" data-act="modal-close">Annuler</button><button class="btn btn-y" type="button" data-act="social-save" data-net="${id}">${icon("check", 16)} Enregistrer</button>` });
}
function socialSave(id, remove) {
  let url = remove ? "" : (document.getElementById("soc-url").value || "").trim();
  if (url && !/^https?:\/\//i.test(url)) url = "https://" + url;
  if (url && !/^https?:\/\/[^\s.]+\.[^\s]+$/i.test(url)) { toast("Cette adresse ne semble pas valide. Exemple : https://facebook.com/votrepage", true); return; }
  const s = A.draft.settings; s.social = Object.assign({}, s.social, { [id]: url });
  if (!url) delete s.social[id];
  s._by = S.user ? S.user.id : null; s._at = new Date().toISOString();
  closeModal(); hooks.renderShell(); commit();
}

/* ------------------------------ À propos ------------------------------ */
export function viewAbout() {
  const ab = A.draft.about, L = UIc.lang, t = (ab.i18n && ab.i18n[L]) || {}, fr = ab.i18n.fr || {};
  const keys = FIELDS.about;
  const tabs = `<div class="ltabs" role="tablist">${langState(ab.i18n, keys.map((k) => k[0]), ab._manual).map((s) => `<button type="button" role="tab" aria-selected="${L === s.l}" data-act="about-lang" data-l="${s.l}"><i class="${s.ok ? "" : "miss"}"></i>${s.l.toUpperCase()}</button>`).join("")}</div>`;
  const val = (k) => { const v = filled(t[k]) ? t[k] : fr[k]; return Array.isArray(v) ? `<ul>${v.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : `<p>${esc(v || "—")}</p>`; };
  return `<section class="card"><div class="card__head"><div><h2>Textes de la page</h2><p class="sub">Aperçu dans la langue choisie.</p></div><button class="btn" type="button" data-act="about-edit">${icon("pencil", 16)} Modifier les textes</button></div>
      ${tabs}<div class="vrows vrows--page">${keys.map(([k, label]) => `<div class="vrow"><small>${esc(label.replace(/ \(.*\)$/, ""))}</small>${val(k)}</div>`).join("")}</div>${byLine(ab)}</section>
    <section class="card"><div class="card__head"><div><h2>Valeurs</h2><p class="sub">Cartes de la section « Nos valeurs ».</p></div></div>${viewList("about.values")}</section>`;
}

/* ------------------------------ événements ------------------------------ */
export async function onClick(act, b) {
  const coll = b.dataset.coll, i = Number(b.dataset.i);
  switch (act) {
    case "item-open": UIc.lang = "fr"; itemView(coll, i); return true;
    case "view-lang": UIc.lang = b.dataset.l; itemView(coll, i); return true;
    case "item-new": openEdit(coll, 0, true); return true;
    case "item-edit": openEdit(coll, i, false); return true;
    case "edit-lang": EDIT.ctx.lang = b.dataset.l; renderEdit(); return true;
    case "edit-apply": await applyEdit(b); return true;
    case "item-move": {
      const arr = getP(A.draft, coll), j = i + Number(b.dataset.d);
      if (j < 0 || j >= arr.length) return true;
      [arr[i], arr[j]] = [arr[j], arr[i]];
      hooks.renderView(); itemView(coll, j); commit(); return true;
    }
    case "item-toggle-vis": {
      const x = getP(A.draft, coll)[i]; x.visible = x.visible === false; x._by = S.user ? S.user.id : null; x._at = new Date().toISOString();
      hooks.renderView(); itemView(coll, i); commit();
      return true;
    }
    case "item-del": {
      const x = getP(A.draft, coll)[i];
      if (!(await confirmDialog({ title: "Supprimer « " + (titleOf(coll, x) || "cet élément") + " » ?", text: "Il disparaîtra aussitôt du site. Vous pourrez le retrouver dans l’historique des publications.", ok: "Supprimer", danger: true }))) return true;
      getP(A.draft, coll).splice(i, 1); closeModal(); hooks.renderShell(); commit();
      return true;
    }
    case "gen-edit": genEdit(b.dataset.part); return true;
    case "gen-apply": await genApply(b); return true;
    case "social-edit": socialEdit(b.dataset.net); return true;
    case "social-save": socialSave(b.dataset.net, false); return true;
    case "social-remove": socialSave(b.dataset.net, true); return true;
    case "about-lang": UIc.lang = b.dataset.l; hooks.renderView(); return true;
    case "about-edit": {
      EDIT.obj = { i18n: clone(A.draft.about.i18n), _manual: clone(A.draft.about._manual || {}) };
      EDIT.ctx = { coll: "about", lang: "fr", beforeFr: clone(A.draft.about.i18n.fr || {}) };
      renderEdit(); return true;
    }
  }
  return false;
}

/* Marque « corrigé à la main » un champ d’une autre langue modifié dans la fenêtre. */
export function noteManual(path) {
  const m = path.match(/^@\.i18n\.([a-z]{2})\.([a-zA-Z0-9]+)$/);
  if (!m || m[1] === "fr" || !EDIT.obj) return;
  EDIT.obj._manual = EDIT.obj._manual || {};
  (EDIT.obj._manual[m[1]] = EDIT.obj._manual[m[1]] || {})[m[2]] = true;
}
