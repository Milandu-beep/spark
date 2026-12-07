/* =====================================================================
   SPARK – Admin · Mon profil et gestion de l’équipe
   ===================================================================== */
import { S, esc, toast, fmtDate, fullName, avatar, storeImage, fnError, isDemo, isAdmin, needSupabase, nextId, hooks, skeleton, DIR, logActivity, icon, openModal, closeModal, confirmDialog, infoRow } from "./core.js";

export const T = { members: null, resets: [] };
const PERM_LABELS = { content: "Contenu du site (pages, produits, images…)", requests: "Demandes reçues (devis et contact)" };
const ROLE_LABELS = { admin: "Administrateur", adjoint: "Administrateur adjoint" };

export async function loadTeam() {
  if (isDemo()) { T.members = []; return; }
  const { data, error } = await S.sb.from("staff")
    .select("user_id, username, first_name, last_name, email, phone, job_title, avatar_url, bio, role, permissions, active, created_at, last_seen_at, must_change_password")
    .order("role").order("first_name");
  if (error) { toast("Lecture de l’équipe impossible : " + error.message, true); T.members = []; return; }
  T.members = data;
  Object.keys(DIR).forEach((k) => delete DIR[k]);
  data.forEach((m) => { DIR[m.user_id] = m; });
}

/* Les administrateurs ne traitent plus les « mot de passe oublié » : chaque membre
   réinitialise lui-même son mot de passe par e-mail (séparation des rôles). */
export async function loadResets() { T.resets = []; }
export const memberById = (id) => (T.members || []).find((m) => m.user_id === id);

async function refreshMe() {
  const { data } = await S.sb.from("staff").select("*").eq("user_id", S.user.id).maybeSingle();
  if (data) S.me = data;
}

/* ------------------------------ Mon profil ------------------------------ */
function inp(name, label, value, opts = {}) {
  const id = nextId();
  const input = opts.type === "textarea"
    ? `<textarea class="fld" id="${id}" name="${name}" rows="3" maxlength="${opts.max || 600}">${esc(value || "")}</textarea>`
    : `<input class="fld" id="${id}" name="${name}" type="${opts.type || "text"}" value="${esc(value || "")}"${opts.max ? ` maxlength="${opts.max}"` : ""}${opts.ro ? " readonly" : ""}${opts.req ? " required" : ""}${opts.ac ? ` autocomplete="${opts.ac}"` : ""}${opts.pattern ? ` pattern="${opts.pattern}"` : ""}>`;
  return `<div><label class="l" for="${id}">${esc(label)}</label>${input}${opts.hint ? `<p class="hint">${esc(opts.hint)}</p>` : ""}</div>`;
}

export function viewProfile() {
  if (isDemo()) return needSupabase("Mon profil", "Chaque membre de l’équipe y gère son nom, prénom, téléphone, fonction, photo de profil et son mot de passe.");
  const m = S.me;
  const access = m.role === "admin" ? "Tous les droits" : (m.permissions || []).map((p) => PERM_SHORT[p]).join(", ") || "Messagerie uniquement";
  return `<div class="wa">
    <section class="wa__hero">
      <button class="wa__photo" type="button" data-act="photo-menu" aria-label="Photo de profil : voir ou changer">${avatar(m, 168)}<span class="wa__cam">${icon("camera", 20)}</span></button>
      <h2 class="wa__name">${esc(fullName(m))}</h2>
      <p class="wa__role">${esc(ROLE_LABELS[m.role])}${m.job_title ? ", " + esc(m.job_title) : ""}</p>
    </section>
    <section class="wa__group" aria-label="Informations">
      ${infoRow("user", "Nom", fullName(m), "pf-edit", 'data-f="name"')}
      ${infoRow("info", "Infos", m.bio, "pf-edit", 'data-f="bio"')}
      ${infoRow("phone", "Téléphone", m.phone, "pf-edit", 'data-f="phone"')}
      ${infoRow("briefcase", "Fonction", m.job_title, "pf-edit", 'data-f="job_title"')}
    </section>
    <section class="wa__group" aria-label="Compte">
      ${infoRow("mail", "E-mail (connexion)", m.email, "pf-login", 'data-f="email"')}
      ${infoRow("at", "Identifiant de connexion", m.username ? "@" + m.username : "", "pf-login", 'data-f="username"')}
      ${infoRow("shield", "Rôle et accès", ROLE_LABELS[m.role] + " · " + access)}
      <p class="wa__note">Vos informations personnelles et votre mot de passe ne sont modifiables que par vous. Le rôle et les accès sont attribués par un administrateur.</p>
    </section>
    <section class="wa__group" aria-label="Sécurité">
      <button class="irow" type="button" data-act="pf-password"><span class="irow__ic">${icon("key", 20)}</span><span class="irow__txt"><span>Changer le mot de passe</span></span><span class="irow__edit">${icon("chev", 18)}</span></button>
      <button class="irow irow--danger" type="button" data-act="logout"><span class="irow__ic">${icon("logout", 20)}</span><span class="irow__txt"><span>Se déconnecter</span></span></button>
    </section></div>`;
}
const PERM_SHORT = { content: "contenu du site", requests: "demandes reçues" };

/* Petites fenêtres d’édition du profil, une information à la fois. */
const PF = {
  name: { title: "Votre nom", body: (m) => `<div class="grid2">${inp("first_name", "Prénom", m.first_name, { max: 80, req: true, ac: "given-name" })}${inp("last_name", "Nom", m.last_name, { max: 80, req: true, ac: "family-name" })}</div><p class="hint">Visible par l’équipe dans la messagerie et l’historique.</p>` },
  bio: { title: "Infos", body: (m) => `${inp("bio", "Une phrase sur vous", m.bio, { type: "textarea", max: 140 })}<p class="hint">140 caractères maximum. Visible par l’équipe.</p>` },
  phone: { title: "Téléphone", body: (m) => inp("phone", "Numéro de téléphone", m.phone, { type: "tel", max: 40, ac: "tel", hint: "Format international conseillé, ex. +243 …" }) },
  job_title: { title: "Fonction", body: (m) => inp("job_title", "Votre fonction", m.job_title, { max: 80, ac: "organization-title", hint: "Ex. Responsable commercial" }) }
};
function profileField(f) {
  const d = PF[f];
  openModal({ title: d.title, size: "sm", kind: "mdl--edit",
    body: `<form id="pf-form" data-f="${f}" class="eform" novalidate>${d.body(S.me)}</form>`,
    footer: `<span class="foot__sp"></span><button class="btn" type="button" data-act="modal-close">Annuler</button><button class="btn btn-y" type="submit" form="pf-form">Enregistrer</button>` });
}
function photoMenu() {
  const m = S.me;
  openModal({ title: "Photo de profil", size: "sm",
    body: `<div class="photo-sheet">${m.avatar_url ? `<button class="photo-sheet__img" type="button" data-act="photo-view" aria-label="Voir la photo en grand">${avatar(m, 220)}</button>` : `<div class="photo-sheet__img">${avatar(m, 220)}</div>`}
      <div class="sheet">
        ${m.avatar_url ? `<button class="sheet__row" type="button" data-act="photo-view">${icon("eye", 20)} Voir la photo</button>` : ""}
        <label class="sheet__row">${icon("camera", 20)} ${m.avatar_url ? "Changer la photo" : "Ajouter une photo"}<input class="sr-file" type="file" accept="image/png,image/jpeg,image/webp" data-avatar="me"></label>
        ${m.avatar_url ? `<button class="sheet__row sheet__row--danger" type="button" data-act="avatar-clear">${icon("trash", 20)} Supprimer la photo</button>` : ""}
      </div></div>` });
}
function photoView() {
  const m = S.me;
  openModal({ title: esc(fullName(m)), size: "photo", kind: "mdl--photo",
    body: `<img class="photo-full" src="${esc(m.avatar_url)}" alt="Photo de profil de ${esc(fullName(m))}">` });
}
function loginModal(f) {
  const m = S.me;
  const field = f === "email"
    ? inp("email", "Nouvelle adresse e-mail", m.email, { type: "email", req: true, max: 200, ac: "email", hint: "Elle sert à vous connecter et à recevoir le lien « Mot de passe oublié »." })
    : inp("username", "Nouvel identifiant", m.username, { req: true, max: 30, pattern: "[a-z0-9][a-z0-9._\\-]{2,29}", ac: "username", hint: "Minuscules, chiffres, . _ - (3 à 30 caractères). Ex. jean.kabila" });
  openModal({ title: f === "email" ? "Changer d’adresse e-mail" : "Changer d’identifiant", size: "sm", kind: "mdl--edit",
    body: `<form id="login-form" data-f="${f}" class="eform" novalidate>${field}${inp("current_password", "Mot de passe actuel", "", { type: "password", req: true, ac: "current-password", hint: "Pour confirmer que c’est bien vous." })}</form>`,
    footer: `<span class="foot__sp"></span><button class="btn" type="button" data-act="modal-close">Annuler</button><button class="btn btn-y" type="submit" form="login-form">Enregistrer</button>` });
}
function passwordModal() {
  openModal({ title: "Changer le mot de passe", size: "sm", kind: "mdl--edit",
    body: `<form id="password-form" class="eform" novalidate>${inp("password", "Nouveau mot de passe", "", { type: "password", req: true, ac: "new-password", hint: "8 caractères minimum ; mélangez lettres, chiffres et symboles." })}${inp("confirm", "Confirmer le mot de passe", "", { type: "password", req: true, ac: "new-password" })}</form>`,
    footer: `<span class="foot__sp"></span><button class="btn" type="button" data-act="modal-close">Annuler</button><button class="btn btn-y" type="submit" form="password-form">Changer le mot de passe</button>` });
}

/* ------------------------------ Équipe (admins) ------------------------------ */
function permChecks(prefix, perms, disabled) {
  return Object.entries(PERM_LABELS).map(([k, l]) =>
    `<label class="check"><input type="checkbox" name="${prefix}perm" value="${k}"${(perms || []).includes(k) ? " checked" : ""}${disabled ? " disabled" : ""}> ${esc(l)}</label>`).join("");
}
function roleSelect(name, value) {
  const id = nextId();
  return `<div><label class="l" for="${id}">Rôle</label><select class="fld" id="${id}" name="${name}" data-role-select>${Object.entries(ROLE_LABELS).map(([k, l]) => `<option value="${k}"${k === value ? " selected" : ""}>${esc(l)}</option>`).join("")}</select><p class="hint">L’administrateur a tous les droits, dont la gestion de l’équipe.</p></div>`;
}
const genPassword = () => {
  const a = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const r = crypto.getRandomValues(new Uint32Array(12));
  return Array.from(r, (n) => a[n % a.length]).join("") + "!7";
};

function memberForm(m) {
  const isNew = !m, self = m && m.user_id === S.user.id;
  m = m || { role: "adjoint", permissions: ["content", "requests"], active: true };
  if (!isNew) return `<form id="member-form" class="eform" data-uid="${esc(m.user_id)}" novalidate>
      <div class="banner">${icon("lock")}<div>Nom, prénom, e-mail, téléphone, photo, identifiant et mot de passe ne sont modifiables que par ${self ? "vous, depuis « Mon profil »" : esc(fullName(m)) + " depuis son profil"}. Vous gérez ici son rôle, ses autorisations, sa fonction et l’activation du compte.</div></div>
      <div class="grid2">${roleSelect("role", m.role)}<div><span class="l">Autorisations (adjoint)</span>${permChecks("", m.permissions, m.role === "admin")}<p class="hint">Tout le monde a accès à la messagerie et à son profil.</p></div></div>
      ${inp("job_title", "Fonction", m.job_title, { max: 80 })}
      <label class="check"><input type="checkbox" name="active"${m.active ? " checked" : ""}${self ? " disabled" : ""}> Compte actif${self ? " (vous ne pouvez pas désactiver votre propre compte)" : " : décocher bloque l’accès sans supprimer le compte"}</label>
    </form>`;
  return `<form id="${isNew ? "team-create" : "member-form"}" class="eform" data-uid="${esc(m.user_id || "")}" novalidate>
      ${isNew ? `<p class="hint">Le compte est créé immédiatement. Transmettez l’identifiant et le mot de passe provisoire de façon sûre : la personne devra le changer à sa première connexion.</p>` : ""}
      <div class="grid2">${inp("first_name", "Prénom", m.first_name, { req: true, max: 80 })}${inp("last_name", "Nom", m.last_name, { req: true, max: 80 })}</div>
      <div class="grid2">${inp("email", isNew ? "Adresse e-mail" : "Adresse e-mail (profil)", m.email, { type: "email", req: isNew, max: 200, hint: isNew ? "" : "L’e-mail de connexion se change dans Supabase › Authentication." })}${inp("username", "Identifiant de connexion", m.username, { req: isNew, max: 30, pattern: "[a-z0-9][a-z0-9._\\-]{2,29}", hint: "Ex. jean.kabila : minuscules, chiffres, . _ -" })}</div>
      <div class="grid2">${inp("phone", "Numéro de téléphone", m.phone, { type: "tel", max: 40 })}${inp("job_title", "Fonction", m.job_title, { max: 80 })}</div>
      <div class="grid2">${roleSelect("role", m.role)}<div><span class="l">Autorisations (adjoint)</span>${permChecks("", m.permissions, m.role === "admin")}<p class="hint">Tout le monde a accès à la messagerie et à son profil.</p></div></div>
      ${isNew ? `<div class="row" style="align-items:flex-end"><div style="flex:1 1 220px">${inp("password", "Mot de passe provisoire", genPassword(), { req: true, max: 72, hint: "8 caractères minimum." })}</div><button class="btn" type="button" data-act="gen-pass">Générer</button></div>`
        : `<label class="check"><input type="checkbox" name="active"${m.active ? " checked" : ""}${self ? " disabled" : ""}> Compte actif${self ? " (vous ne pouvez pas désactiver votre propre compte)" : " : décocher bloque l’accès sans supprimer le compte"}</label>`}
    </form>`;
}
function memberView(uid) {
  const m = T.members.find((x) => x.user_id === uid);
  if (!m) return;
  const self = uid === S.user.id;
  const access = m.role === "admin" ? "Tous les droits" : (m.permissions || []).map((p) => PERM_SHORT[p]).join(", ") || "Messagerie uniquement";
  openModal({ title: "Fiche du membre", size: "md",
    body: `<div class="wa wa--modal"><section class="wa__hero">${m.avatar_url ? `<span class="wa__photo">${avatar(m, 120)}</span>` : avatar(m, 120)}<h2 class="wa__name">${esc(fullName(m))}${self ? " (vous)" : ""}</h2>
        <p class="wa__role">${esc(ROLE_LABELS[m.role])}${m.job_title ? ", " + esc(m.job_title) : ""}</p>
        <div class="ccard__chips" style="justify-content:center">${m.active ? `<span class="pill pill--ok">Actif</span>` : `<span class="pill pill--off">Désactivé</span>`}${m.must_change_password ? `<span class="pill pill--warn">Mot de passe provisoire</span>` : ""}</div></section>
      <section class="wa__group">${[["at", "Identifiant", m.username ? "@" + m.username : ""], ["mail", "E-mail", m.email], ["phone", "Téléphone", m.phone]].map(([ic, l, v]) => infoRow(ic, l, v)).join("")}${[["briefcase", "Fonction", m.job_title], ["shield", "Rôle et accès", ROLE_LABELS[m.role] + " · " + access]].map(([ic, l, v]) => infoRow(ic, l, v, "member-edit", `data-uid="${esc(uid)}"`)).join("")}${infoRow("info", "Infos (écrites par la personne)", m.bio)}${infoRow("history", "Dernière connexion", m.last_seen_at ? fmtDate(m.last_seen_at) : "Jamais connecté")}</section></div>`,
    footer: `${self ? "" : `<button class="btn btn-danger" type="button" data-act="member-del" data-uid="${esc(uid)}">${icon("trash", 16)} Supprimer</button>`}<span class="foot__sp"></span>
      <button class="btn btn-d" type="button" data-act="member-edit" data-uid="${esc(uid)}">${icon("shield", 16)} Rôle et accès</button>` });
}
function memberEdit(uid) {
  const m = uid ? T.members.find((x) => x.user_id === uid) : null;
  const id = m ? "member-form" : "team-create";
  openModal({ title: m ? "Rôle et accès de " + esc(fullName(m)) : "Nouveau membre", size: m ? "md" : "lg", kind: "mdl--edit", body: memberForm(m),
    footer: `<span class="foot__sp"></span><button class="btn" type="button" data-act="${m ? "member-open" : "modal-close"}" data-uid="${esc(uid || "")}">Annuler</button><button class="btn btn-y" type="submit" form="${id}">${m ? "Enregistrer" : "Créer le compte"}</button>` });
}
export function viewTeam() {
  if (isDemo()) return needSupabase("Équipe", "L’administrateur crée des comptes d’administrateurs adjoints (nom, prénom, e-mail, téléphone, fonction, identifiant), choisit leurs autorisations, peut les désactiver ou les supprimer.");
  if (!isAdmin()) return `<p class="empty">Réservé aux administrateurs.</p>`;
  if (T.members === null) { loadTeam().then(() => hooks.renderView()); return skeleton("list", 4); }
  const list = T.members.map((m) => `<button class="mrow" type="button" data-act="member-open" data-uid="${esc(m.user_id)}">${avatar(m, 48)}
      <span class="mrow__txt"><b>${esc(fullName(m))}${m.user_id === S.user.id ? " (vous)" : ""}</b><small>${esc(m.job_title || ROLE_LABELS[m.role])}${m.username ? ", @" + esc(m.username) : ""}</small></span>
      <span class="mrow__end">${m.role === "admin" ? `<span class="pill pill--k">Admin</span>` : `<span class="pill">Adjoint</span>`}${m.active ? "" : `<span class="pill pill--off">Désactivé</span>`}${m.must_change_password ? `<span class="pill pill--warn">Provisoire</span>` : ""}
      <small>${m.last_seen_at ? "Vu " + esc(fmtDate(m.last_seen_at)) : "Jamais connecté"}</small></span></button>`).join("");
  return `<div class="listhead"><p class="hint">${T.members.length} membre(s). Cliquez sur un membre pour voir sa fiche. Vous gérez le rôle, les autorisations et l’activation des comptes ; les informations personnelles et le mot de passe de chacun ne sont modifiables que par la personne elle-même.</p>
      <button class="btn btn-d" type="button" data-act="team-new">${icon("plus", 18)} Ajouter un membre</button></div>
    <div class="mlist">${list}</div>`;
}

/* ------------------------------ actions ------------------------------ */
async function invoke(body) {
  const { data, error } = await S.sb.functions.invoke("staff-admin", { body });
  if (error || (data && data.error)) throw new Error(await fnError(error, data));
  return data;
}
const formPerms = (form) => Array.from(form.querySelectorAll('input[name="perm"]:checked')).map((i) => i.value);

export async function onClick(act, b) {
  switch (act) {
    case "photo-menu": photoMenu(); return true;
    case "photo-view": photoView(); return true;
    case "pf-edit": profileField(b.dataset.f); return true;
    case "pf-password": passwordModal(); return true;
    case "pf-login": loginModal(b.dataset.f); return true;
    case "team-new": memberEdit(null); return true;
    case "gen-pass": { const f = b.closest(".mdl__body, form").querySelector('[name="password"]'); f.value = genPassword(); f.type = "text"; return true; }
    case "member-open": memberView(b.dataset.uid); return true;
    case "member-edit": memberEdit(b.dataset.uid); return true;
    case "member-del": {
      const m = T.members.find((x) => x.user_id === b.dataset.uid);
      if (!(await confirmDialog({ title: `Supprimer le compte de ${fullName(m)} ?`, text: "La personne ne pourra plus se connecter. Ses messages restent visibles sans nom. Cette action est définitive.", ok: "Supprimer le compte", danger: true }))) return true;
      try { await invoke({ action: "delete", user_id: b.dataset.uid }); closeModal(); await loadTeam(); hooks.renderView(); toast("Compte supprimé."); }
      catch (e) { toast(e.message, true); }
      return true;
    }
    case "avatar-clear": {
      if (!(await confirmDialog({ title: "Supprimer votre photo de profil ?", text: "Vos initiales s’afficheront à la place.", ok: "Supprimer", danger: true }))) return true;
      if (await saveMe({ avatar_url: null }, "Photo supprimée.")) closeModal();
      return true;
    }
  }
  return false;
}

async function saveMe(patch, msg) {
  const { error } = await S.sb.from("staff").update(patch).eq("user_id", S.user.id);
  if (error) { toast("Enregistrement impossible : " + error.message, true); return false; }
  await refreshMe(); await loadTeam(); hooks.renderShell(); toast(msg || "Profil enregistré.");
  return true;
}

export async function onSubmit(form) {
  if (!["pf-form", "login-form", "password-form", "team-create", "member-form"].includes(form.id)) return false;
  if (!form.checkValidity()) { form.reportValidity(); return true; }
  const v = (n) => (form.elements[n] ? form.elements[n].value.trim() : "");
  const btn = document.querySelector(`[type="submit"][form="${form.id}"]`) || form.querySelector('[type="submit"]'); if (btn) btn.disabled = true;
  try {
    if (form.id === "pf-form") {
      const f = form.dataset.f;
      const patch = f === "name" ? { first_name: v("first_name"), last_name: v("last_name") } : { [f]: v(f) || null };
      if (await saveMe(patch)) { logActivity("profile.update", fullName(S.me)); closeModal(); }
    }
    if (form.id === "login-form") {
      const f = form.dataset.f;
      await invoke({ action: "self_login", [f]: f === "username" ? v(f).toLowerCase() : v(f), current_password: form.elements.current_password.value });
      await refreshMe(); await loadTeam(); hooks.renderShell(); closeModal();
      toast(f === "email" ? "Adresse e-mail changée. Utilisez-la (ou votre identifiant) pour vous connecter." : "Identifiant changé : @" + S.me.username);
    }
    if (form.id === "password-form") {
      if (v("password").length < 8) return toast("8 caractères minimum.", true), true;
      if (v("password") !== v("confirm")) return toast("Les deux mots de passe ne correspondent pas.", true), true;
      const { error } = await S.sb.auth.updateUser({ password: v("password") });
      if (error) toast("Changement impossible : " + error.message, true);
      else { closeModal(); toast("Mot de passe changé."); logActivity("profile.password", fullName(S.me)); if (S.me.must_change_password) await S.sb.from("staff").update({ must_change_password: false }).eq("user_id", S.user.id); }
    }
    if (form.id === "team-create") {
      const role = v("role");
      await invoke({ action: "create", first_name: v("first_name"), last_name: v("last_name"), email: v("email"), username: v("username").toLowerCase(),
        phone: v("phone"), job_title: v("job_title"), role, permissions: role === "admin" ? ["content", "requests"] : formPerms(form), password: v("password") });
      closeModal(); await loadTeam(); hooks.renderView(); toast("Compte créé pour " + v("first_name") + ".");
    }
    if (form.id === "member-form") {
      const role = v("role");
      const m = memberById(form.dataset.uid) || {};
      const patch = { job_title: v("job_title") || null, role, permissions: role === "admin" ? ["content", "requests"] : formPerms(form) };
      if (form.elements.active && !form.elements.active.disabled) patch.active = form.elements.active.checked;
      const { error } = await S.sb.from("staff").update(patch).eq("user_id", form.dataset.uid);
      if (error) toast("Enregistrement impossible : " + error.message, true);
      else { logActivity("team.update", `${fullName(m)} (@${m.username || ""})`, { user_id: form.dataset.uid, role, permissions: patch.permissions, active: patch.active }); if (form.dataset.uid === S.user.id) await refreshMe(); await loadTeam(); hooks.renderShell(); memberView(form.dataset.uid); toast("Rôle et accès mis à jour."); }
    }
  } catch (e) { toast(e.message, true); }
  finally { if (btn && document.body.contains(btn)) btn.disabled = false; }
  return true;
}

export async function onChange(el) {
  if (el.matches("[data-role-select]")) {
    el.closest("form").querySelectorAll('input[name="perm"]').forEach((c) => { c.disabled = el.value === "admin"; if (el.value === "admin") c.checked = true; });
    return true;
  }
  if (el.dataset.avatar && el.files[0]) {
    try { toast("Envoi de la photo…"); const url = await storeImage(el.files[0], "avatar", "avatars/" + S.user.id); if (await saveMe({ avatar_url: url }, "Photo de profil mise à jour.")) closeModal(); }
    catch (e) { toast(e.message, true); }
    return true;
  }
  return false;
}
