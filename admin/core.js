/* =====================================================================
   SPARK – Admin · noyau partagé (état, utilitaires, champs de formulaire)
   ===================================================================== */
export const C = window.SPARK_CONFIG;
export const LANGS = window.SPARK_LANGS;
export const I18N = window.SPARK_I18N;
export const Store = window.SparkStore;
export const LANG_CODES = LANGS.map((l) => l.code);

/* Session : client Supabase, utilisateur connecté, son profil (staff). */
export const S = { sb: null, user: null, me: null };

/* État de l’interface et brouillon du contenu. */
export const A = {
  view: "dash", open: {}, editLang: "fr", draft: null, dirty: false, savedAt: null,
  requests: null, source: ""
};

/* Rappels fournis par admin.js (évite les imports circulaires). */
export const hooks = { renderView: () => {}, renderShell: () => {}, refreshBadges: () => {} };

export const isDemo = () => !S.sb;
export const isAdmin = () => isDemo() || (S.me && S.me.role === "admin");
export const can = (perm) => isDemo() || (S.me && S.me.active && (S.me.role === "admin" || (S.me.permissions || []).includes(perm)));

/* ------------------------------ utilitaires ------------------------------ */
export const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const getP = (o, path) => path.split(".").reduce((x, k) => (x == null ? undefined : x[k]), o);
export function setP(o, path, val) {
  const ks = path.split(".");
  let x = o;
  for (let i = 0; i < ks.length - 1; i++) {
    if (x[ks[i]] == null) x[ks[i]] = /^\d+$/.test(ks[i + 1]) ? [] : {};
    x = x[ks[i]];
  }
  x[ks[ks.length - 1]] = val;
}
export const slugify = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "element";
export function uniqueId(coll, base, exceptIndex) {
  const ids = (getP(A.draft, coll) || []).filter((_, i) => i !== exceptIndex).map((x) => x.id);
  let id = slugify(base), n = 2;
  while (ids.includes(id)) id = slugify(base) + "-" + n++;
  return id;
}
export const previewUrl = (u) => (!u ? "" : /^(https?:|data:|\/)/i.test(u) ? u : "../" + u);
export const blankLangs = (tpl) => Object.fromEntries(LANG_CODES.map((l) => [l, JSON.parse(JSON.stringify(tpl))]));
export const fmtDate = (d) => { try { return new Date(d).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" }); } catch (e) { return String(d); } };
export const fmtTime = (d) => { try { return new Date(d).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }); } catch (e) { return ""; } };
export const fullName = (p) => (p ? ((p.first_name || "") + " " + (p.last_name || "")).trim() || p.username || p.email || "Membre" : "Membre supprimé");
export const initials = (p) => {
  const n = fullName(p).split(/\s+/).filter(Boolean);
  return ((n[0] || "?")[0] + (n[1] ? n[1][0] : "")).toUpperCase();
};
const AV_COLORS = ["#1F4E79", "#2F5D50", "#8A3B2B", "#4B3F72", "#7A5C12", "#3D4B5C"];
export function avatar(p, size = 40, online) {
  const u = p && p.avatar_url;
  const col = AV_COLORS[(p && p.user_id ? p.user_id.charCodeAt(0) + p.user_id.charCodeAt(1) : 0) % AV_COLORS.length];
  return `<span class="av" style="width:${size}px;height:${size}px;font-size:${Math.round(size * 0.38)}px;background:${col}">${u ? `<img src="${esc(previewUrl(u))}" alt="">` : esc(initials(p))}${online ? '<i class="av__on" title="En ligne"></i>' : ""}</span>`;
}

let toastTimer;
export function toast(msg, isErr) {
  document.querySelector(".toast")?.remove();
  const d = document.createElement("div");
  d.className = "toast" + (isErr ? " err" : "");
  d.setAttribute("role", isErr ? "alert" : "status");
  d.textContent = msg;
  document.body.appendChild(d);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => d.remove(), isErr ? 7000 : 3500);
}
export function markDirty() { A.dirty = true; updateState(); }
export function updateState() {
  const el = document.getElementById("state");
  if (!el) return;
  el.className = "state" + (A.dirty ? " dirty" : A.savedAt ? " saved" : "");
  el.textContent = A.dirty ? "Modifications non publiées" : A.savedAt ? "À jour · " + fmtDate(A.savedAt) : "Aucune modification";
}

/* Message d’erreur lisible d’une fonction Edge. */
export async function fnError(error, data) {
  if (data && data.error) return data.error;
  try { const j = await error.context.json(); if (j && j.error) return j.error; } catch (e) { /* ignore */ }
  return (error && error.message) || "Erreur inconnue";
}

/* ------------------------------ images ------------------------------ */
export async function compress(file, kind) {
  const maxW = kind === "logo" ? 800 : kind === "avatar" ? 400 : 1600;
  const url = URL.createObjectURL(file);
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
  let sw = img.naturalWidth, sh = img.naturalHeight, sx = 0, sy = 0;
  if (kind === "avatar") { const m = Math.min(sw, sh); sx = (sw - m) / 2; sy = (sh - m) / 2; sw = sh = m; }
  const scale = Math.min(1, maxW / sw);
  const cv = document.createElement("canvas");
  cv.width = Math.round(sw * scale); cv.height = Math.round(sh * scale);
  cv.getContext("2d").drawImage(img, sx, sy, sw, sh, 0, 0, cv.width, cv.height);
  URL.revokeObjectURL(url);
  const type = kind === "logo" ? "image/png" : "image/webp";
  let blob = await new Promise((r) => cv.toBlob(r, type, 0.85));
  if (!blob || blob.type !== type) blob = await new Promise((r) => cv.toBlob(r, "image/jpeg", 0.85));
  return blob;
}
export const blobToDataUrl = (blob) => new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(blob); });

/* Envoie une image dans le bucket (Supabase) ou l’intègre en data URL (démo). */
export async function storeImage(file, kind, folder) {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error("Format non pris en charge : utilisez PNG, JPG ou WebP.");
  if (file.size > 15e6) throw new Error("Image trop lourde (15 Mo maximum).");
  const blob = await compress(file, kind);
  if (!S.sb) return blobToDataUrl(blob);
  const ext = blob.type.split("/")[1].replace("jpeg", "jpg");
  const name = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
  const { error } = await S.sb.storage.from(C.storageBucket).upload(name, blob, { contentType: blob.type, cacheControl: "31536000", upsert: false });
  if (error) throw new Error("Téléversement échoué : " + error.message);
  return S.sb.storage.from(C.storageBucket).getPublicUrl(name).data.publicUrl;
}

/* ------------------------------ champs de formulaire ------------------------------ */
let uid = 0;
export const nextId = () => "f" + uid++;

export function field(path, label, opts = {}) {
  const id = nextId();
  const v = getP(A.draft, path);
  const attrs = `id="${id}" data-bind="${path}"${opts.slug ? ` data-slug="${opts.coll}:${opts.index}"` : ""}${opts.max ? ` maxlength="${opts.max}"` : ""}${opts.ph ? ` placeholder="${esc(opts.ph)}"` : ""}`;
  let input;
  if (opts.type === "textarea") input = `<textarea class="fld" ${attrs} rows="${opts.rows || 3}">${esc(v || "")}</textarea>`;
  else if (opts.type === "lines") input = `<textarea class="fld" ${attrs} data-lines rows="4">${esc((v || []).join("\n"))}</textarea>`;
  else input = `<input class="fld" type="${opts.type || "text"}" ${attrs} value="${esc(v == null ? "" : v)}">`;
  return `<div><label class="l" for="${id}">${esc(label)}</label>${input}${opts.hint ? `<p class="hint">${esc(opts.hint)}</p>` : ""}</div>`;
}
export function select(path, label, value, options, hint) {
  const id = nextId();
  return `<div><label class="l" for="${id}">${esc(label)}</label><select class="fld" id="${id}" data-bind="${path}"${path.endsWith(".theme") ? " data-num" : ""}>${options.map(([k, l]) => `<option value="${esc(k)}"${String(k) === String(value) ? " selected" : ""}>${esc(l)}</option>`).join("")}</select>${hint ? `<p class="hint">${esc(hint)}</p>` : ""}</div>`;
}
export const check = (path, label, checked) => `<label class="check"><input type="checkbox" data-bind="${path}"${checked ? " checked" : ""}> ${esc(label)}</label>`;
export function colorField(path, label, value) {
  const id = nextId();
  return `<div><label class="l" for="${id}">${esc(label)}</label><div class="color"><input type="color" id="${id}" data-bind="${path}" value="${esc(value || "#333333")}"><input class="fld" type="text" value="${esc(value || "")}" aria-label="${esc(label)} (hexadécimal)" data-bind="${path}" data-hex maxlength="7"></div></div>`;
}
export function imgField(path, label, hint, kind) {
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
export function langBar(isDone) {
  return `<div class="langbar" role="group" aria-label="Langue d’édition"><span class="hint" style="margin:0 6px 0 0">Langue :</span>${LANGS.map((l) => `<button type="button" data-act="lang" data-l="${l.code}" aria-pressed="${A.editLang === l.code}" title="${isDone && !isDone(l.code) ? "Traduction incomplète" : "Traduction complète"}">${isDone ? `<i class="${isDone(l.code) ? "" : "miss"}"></i>` : ""}${esc(l.short)}</button>`).join("")}</div>`;
}
export function langBox(base, map, fields) {
  const L = A.editLang;
  const keys = fields.map((f) => f[0]);
  const done = (l) => keys.every((k) => { const v = map && map[l] && map[l][k]; return Array.isArray(v) ? v.length > 0 : !!(v && String(v).trim()); });
  return `<div class="box-lang">${langBar(done)}<p>Textes · ${esc((LANGS.find((x) => x.code === L) || {}).label)}${L !== "fr" ? " — si un champ reste vide, le texte français s’affiche" : ""}</p>
    ${fields.map(([k, label, type]) => field(`${base}.i18n.${L}.${k}`, label, { type: type === "text" ? "text" : type })).join("")}</div>`;
}

export function needSupabase(title, what) {
  return `<div class="card"><h2>${esc(title)}</h2><p class="sub" style="margin-top:8px">${what}</p>
    <p class="sub" style="margin-top:12px">Cette fonction a besoin de Supabase (comptes et données partagées entre plusieurs personnes). Renseignez <code>js/config.js</code> puis suivez la section « Brancher Supabase » de DOCUMENTATION.md.</p></div>`;
}
