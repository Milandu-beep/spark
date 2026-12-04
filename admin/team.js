/* =====================================================================
   SPARK – Admin · Mon profil et gestion de l’équipe
   ===================================================================== */
import { S, esc, toast, fmtDate, fullName, avatar, storeImage, fnError, isDemo, isAdmin, needSupabase, nextId, hooks, skeleton, DIR, logActivity, icon } from "./core.js";

export const T = { members: null, resets: [], showCreate: false, editing: null, pwFor: null };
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
  if (isAdmin()) await loadResets();
}

/* Demandes « mot de passe oublié » en attente (administrateurs). */
export async function loadResets() {
  const { data } = await S.sb.from("password_reset_requests").select("id, user_id, created_at").eq("status", "pending").order("created_at", { ascending: false });
  T.resets = data || [];
  hooks.refreshBadges();
}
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
  return `<div class="profile-head card">
      ${avatar(m, 88)}
      <div style="flex:1;min-width:0"><h2 style="font-size:22px">${esc(fullName(m))}</h2>
        <p class="sub">@${esc(m.username || "—")} · ${esc(ROLE_LABELS[m.role])}${m.job_title ? " · " + esc(m.job_title) : ""}</p>
        <div class="row" style="margin-top:12px"><label class="btn btn-sm upl">${icon("camera", 16)} ${m.avatar_url ? "Changer la photo" : "Ajouter une photo"}<input type="file" accept="image/png,image/jpeg,image/webp" data-avatar="me"></label>
        ${m.avatar_url ? `<button class="btn btn-sm btn-danger" type="button" data-act="avatar-clear">Retirer la photo</button>` : ""}</div></div>
    </div>
    <form class="card" id="profile-form" novalidate><h2>Informations personnelles</h2><div class="sect">
      <div class="grid2">${inp("first_name", "Prénom", m.first_name, { max: 80, req: true, ac: "given-name" })}${inp("last_name", "Nom", m.last_name, { max: 80, req: true, ac: "family-name" })}</div>
      <div class="grid2">${inp("phone", "Numéro de téléphone", m.phone, { type: "tel", max: 40, ac: "tel" })}${inp("job_title", "Fonction", m.job_title, { max: 80, ac: "organization-title" })}</div>
      <div class="grid2">${inp("email", "Adresse e-mail", m.email, { ro: true, hint: "Modifiable par un administrateur." })}${inp("username", "Identifiant de connexion", m.username, { ro: true, hint: "Vous pouvez vous connecter avec cet identifiant ou votre e-mail." })}</div>
      ${inp("bio", "Présentation courte", m.bio, { type: "textarea", max: 600 })}
      <div><span class="l">Accès</span><p class="sub">${esc(ROLE_LABELS[m.role])} — ${m.role === "admin" ? "tous les droits" : (m.permissions || []).map((p) => esc(PERM_LABELS[p])).join(" · ") || "messagerie uniquement"}</p></div>
      <div><button class="btn btn-d" type="submit">Enregistrer mon profil</button></div>
    </div></form>
    <form class="card" id="password-form" novalidate><h2>Mot de passe</h2><div class="sect">
      <div class="grid2">${inp("password", "Nouveau mot de passe", "", { type: "password", req: true, ac: "new-password", hint: "8 caractères minimum." })}${inp("confirm", "Confirmer", "", { type: "password", req: true, ac: "new-password" })}</div>
      <div><button class="btn" type="submit">Changer le mot de passe</button></div>
    </div></form>
    <div class="card"><h2>Session</h2><p class="sub">Déconnectez-vous sur les ordinateurs partagés.</p><div class="row" style="margin-top:12px"><button class="btn btn-danger" type="button" data-act="logout">Se déconnecter</button></div></div>`;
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

function createForm() {
  return `<form class="card" id="team-create" novalidate><h2>Nouveau membre</h2><p class="sub">Le compte est créé immédiatement. Transmettez l’identifiant et le mot de passe provisoire à la personne de façon sûre ; elle pourra le changer dans « Mon profil ».</p><div class="sect">
      <div class="grid2">${inp("first_name", "Prénom", "", { req: true, max: 80 })}${inp("last_name", "Nom", "", { req: true, max: 80 })}</div>
      <div class="grid2">${inp("email", "Adresse e-mail", "", { type: "email", req: true, max: 200 })}${inp("username", "Identifiant de connexion", "", { req: true, max: 30, pattern: "[a-z0-9][a-z0-9._\\-]{2,29}", hint: "Ex. jean.kabila — minuscules, chiffres, . _ -" })}</div>
      <div class="grid2">${inp("phone", "Numéro de téléphone", "", { type: "tel", max: 40 })}${inp("job_title", "Fonction", "", { max: 80 })}</div>
      <div class="grid2">${roleSelect("role", "adjoint")}<div><span class="l">Autorisations (adjoint)</span>${permChecks("", ["content", "requests"], false)}<p class="hint">Tout le monde a accès à la messagerie et à son profil.</p></div></div>
      <div class="row" style="align-items:flex-end"><div style="flex:1 1 260px">${inp("password", "Mot de passe provisoire", genPassword(), { req: true, max: 72, hint: "8 caractères minimum." })}</div><button class="btn" type="button" data-act="gen-pass">Générer</button></div>
      <div class="row"><button class="btn btn-d" type="submit">Créer le compte</button><button class="btn" type="button" data-act="team-cancel">Annuler</button></div>
    </div></form>`;
}

function editForm(m) {
  const self = m.user_id === S.user.id;
  return `<form class="item__body" id="member-form" data-uid="${esc(m.user_id)}" novalidate>
      <div class="grid2">${inp("first_name", "Prénom", m.first_name, { req: true, max: 80 })}${inp("last_name", "Nom", m.last_name, { req: true, max: 80 })}</div>
      <div class="grid2">${inp("phone", "Numéro de téléphone", m.phone, { type: "tel", max: 40 })}${inp("job_title", "Fonction", m.job_title, { max: 80 })}</div>
      <div class="grid2">${inp("email", "Adresse e-mail (profil)", m.email, { type: "email", max: 200, hint: "L’e-mail de connexion se change dans Supabase › Authentication." })}${inp("username", "Identifiant de connexion", m.username, { max: 30, pattern: "[a-z0-9][a-z0-9._\\-]{2,29}" })}</div>
      <div class="grid2">${roleSelect("role", m.role)}<div><span class="l">Autorisations (adjoint)</span>${permChecks("", m.permissions, m.role === "admin")}</div></div>
      <label class="check"><input type="checkbox" name="active"${m.active ? " checked" : ""}${self ? " disabled" : ""}> Compte actif ${self ? "(vous ne pouvez pas désactiver votre propre compte)" : "— décocher bloque l’accès sans supprimer le compte"}</label>
      <div class="row"><button class="btn btn-d" type="submit">Enregistrer</button>
        <button class="btn" type="button" data-act="member-pass" data-uid="${esc(m.user_id)}">Nouveau mot de passe…</button>
        ${self ? "" : `<button class="btn btn-danger" type="button" data-act="member-del" data-uid="${esc(m.user_id)}">Supprimer le compte</button>`}</div>
      ${T.pwFor === m.user_id ? `<div class="row" style="align-items:flex-end"><div style="flex:1 1 260px">${inp("new_password", "Nouveau mot de passe", genPassword(), { max: 72 })}</div><button class="btn btn-y" type="button" data-act="member-pass-save" data-uid="${esc(m.user_id)}">Définir ce mot de passe</button></div>` : ""}
    </form>`;
}

export function viewTeam() {
  if (isDemo()) return needSupabase("Équipe", "L’administrateur crée des comptes d’administrateurs adjoints (nom, prénom, e-mail, téléphone, fonction, identifiant), choisit leurs autorisations, peut les désactiver ou les supprimer.");
  if (!isAdmin()) return `<p class="empty">Réservé aux administrateurs.</p>`;
  if (T.members === null) { loadTeam().then(() => hooks.renderView()); return skeleton("list", 4); }
  const list = T.members.map((m) => {
    const open = T.editing === m.user_id;
    return `<div class="item${open ? " open" : ""}"><div class="item__head">${avatar(m, 44)}
      <div class="item__title"><b>${esc(fullName(m))}${m.user_id === S.user.id ? " (vous)" : ""}</b><span>@${esc(m.username || "—")} · ${esc(m.job_title || ROLE_LABELS[m.role])} · ${esc(m.email || "")}${m.phone ? " · " + esc(m.phone) : ""}</span></div>
      <span class="pill${m.role === "admin" ? " pill--k" : ""}">${esc(ROLE_LABELS[m.role])}</span>
      ${m.active ? "" : `<span class="pill pill--off">Désactivé</span>`}${m.must_change_password ? `<span class="pill pill--warn">Mot de passe provisoire</span>` : ""}
      <span class="hint" style="margin:0;min-width:120px;text-align:right">${m.last_seen_at ? "Vu " + esc(fmtDate(m.last_seen_at)) : "Jamais connecté"}</span>
      <button class="btn btn-sm${open ? " btn-d" : ""}" type="button" data-act="member-edit" data-uid="${esc(m.user_id)}" aria-expanded="${open}">${open ? "Fermer" : "Modifier"}</button>
    </div>${open ? editForm(m) : ""}</div>`;
  }).join("");
  const seen = new Set();
  const resets = T.resets.filter((r) => !seen.has(r.user_id) && seen.add(r.user_id));
  const banner = resets.length ? `<div class="banner banner--warn">${icon("key")}<div><b>${resets.length} demande(s) de mot de passe oublié.</b> ${resets.map((r) => `<button class="btn btn-sm" type="button" data-act="reset-help" data-uid="${esc(r.user_id)}">${esc(fullName(DIR[r.user_id]))} · ${esc(fmtDate(r.created_at))}</button>`).join(" ")}<p class="hint" style="margin:6px 0 0">Vérifiez l’identité de la personne (appel, message), puis attribuez-lui un mot de passe provisoire : elle devra le changer à la connexion.</p></div></div>` : "";
  return banner + `<div class="row" style="justify-content:space-between;margin-bottom:16px"><p class="hint" style="margin:0;max-width:640px">${T.members.length} membre(s). Les adjoints voient uniquement leur tableau de bord, leur profil, la messagerie et les sections autorisées.</p>
      ${T.showCreate ? "" : `<button class="btn btn-d" type="button" data-act="team-new">+ Ajouter un membre</button>`}</div>
    ${T.showCreate ? createForm() : ""}<div class="list" style="margin-top:16px">${list}</div>`;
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
    case "team-new": T.showCreate = true; hooks.renderView(); document.querySelector("#team-create input")?.focus(); return true;
    case "team-cancel": T.showCreate = false; hooks.renderView(); return true;
    case "gen-pass": { const f = b.closest("form").querySelector('[name="password"]'); f.value = genPassword(); f.type = "text"; return true; }
    case "member-edit": T.editing = T.editing === b.dataset.uid ? null : b.dataset.uid; T.pwFor = null; hooks.renderView(); return true;
    case "member-pass": T.pwFor = b.dataset.uid; hooks.renderView(); return true;
    case "reset-help": T.editing = b.dataset.uid; T.pwFor = b.dataset.uid; hooks.renderView(); document.querySelector("#member-form")?.scrollIntoView({ behavior: "smooth", block: "center" }); return true;
    case "member-pass-save": {
      const pw = b.closest("form").querySelector('[name="new_password"]').value;
      try { await invoke({ action: "set_password", user_id: b.dataset.uid, password: pw }); T.pwFor = null; hooks.renderView(); toast("Mot de passe provisoire défini. Communiquez-le de façon sûre : il devra être changé à la connexion."); await loadTeam(); hooks.renderView(); }
      catch (e) { toast(e.message, true); }
      return true;
    }
    case "member-del": {
      const m = T.members.find((x) => x.user_id === b.dataset.uid);
      if (!confirm(`Supprimer définitivement le compte de ${fullName(m)} ? Ses messages resteront visibles sans nom.`)) return true;
      try { await invoke({ action: "delete", user_id: b.dataset.uid }); T.editing = null; await loadTeam(); hooks.renderView(); toast("Compte supprimé."); }
      catch (e) { toast(e.message, true); }
      return true;
    }
    case "avatar-clear": await saveMe({ avatar_url: null }); return true;
  }
  return false;
}

async function saveMe(patch) {
  const { error } = await S.sb.from("staff").update(patch).eq("user_id", S.user.id);
  if (error) { toast("Enregistrement impossible : " + error.message, true); return false; }
  await refreshMe(); await loadTeam(); hooks.renderShell(); toast("Profil enregistré.");
  return true;
}

export async function onSubmit(form) {
  if (!["profile-form", "password-form", "team-create", "member-form"].includes(form.id)) return false;
  if (!form.checkValidity()) { form.reportValidity(); return true; }
  const v = (n) => (form.elements[n] ? form.elements[n].value.trim() : "");
  const btn = form.querySelector('[type="submit"]'); if (btn) btn.disabled = true;
  try {
    if (form.id === "profile-form") {
      if (await saveMe({ first_name: v("first_name"), last_name: v("last_name"), phone: v("phone") || null, job_title: v("job_title") || null, bio: v("bio") || null })) logActivity("profile.update", fullName(S.me));
    }
    if (form.id === "password-form") {
      if (v("password").length < 8) return toast("8 caractères minimum.", true), true;
      if (v("password") !== v("confirm")) return toast("Les deux mots de passe ne correspondent pas.", true), true;
      const { error } = await S.sb.auth.updateUser({ password: v("password") });
      if (error) toast("Changement impossible : " + error.message, true);
      else { form.reset(); toast("Mot de passe changé."); logActivity("profile.password", fullName(S.me)); if (S.me.must_change_password) await S.sb.from("staff").update({ must_change_password: false }).eq("user_id", S.user.id); }
    }
    if (form.id === "team-create") {
      const role = v("role");
      await invoke({ action: "create", first_name: v("first_name"), last_name: v("last_name"), email: v("email"), username: v("username").toLowerCase(),
        phone: v("phone"), job_title: v("job_title"), role, permissions: role === "admin" ? ["content", "requests"] : formPerms(form), password: v("password") });
      T.showCreate = false; await loadTeam(); hooks.renderView(); toast("Compte créé pour " + v("first_name") + ".");
    }
    if (form.id === "member-form") {
      const role = v("role");
      const patch = { first_name: v("first_name"), last_name: v("last_name"), phone: v("phone") || null, job_title: v("job_title") || null,
        email: v("email") || null, username: v("username").toLowerCase() || null, role, permissions: role === "admin" ? ["content", "requests"] : formPerms(form) };
      if (form.elements.active && !form.elements.active.disabled) patch.active = form.elements.active.checked;
      const { error } = await S.sb.from("staff").update(patch).eq("user_id", form.dataset.uid);
      if (error) toast("Enregistrement impossible : " + (/unique/i.test(error.message) ? "identifiant déjà utilisé." : error.message), true);
      else { logActivity("team.update", `${patch.first_name} ${patch.last_name} (@${patch.username || ""})`, { user_id: form.dataset.uid }); if (form.dataset.uid === S.user.id) await refreshMe(); T.editing = null; await loadTeam(); hooks.renderShell(); toast("Membre mis à jour."); }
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
    try { toast("Envoi de la photo…"); const url = await storeImage(el.files[0], "avatar", "avatars/" + S.user.id); await saveMe({ avatar_url: url }); }
    catch (e) { toast(e.message, true); }
    return true;
  }
  return false;
}
