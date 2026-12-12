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
export const hooks = { renderView: () => {}, renderShell: () => {}, refreshBadges: () => {}, publish: async () => {} };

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
  return `<span class="av" style="width:${size}px;height:${size}px;font-size:${Math.round(size * 0.38)}px;background:${col}">${u ? `<img src="${esc(previewUrl(u))}" alt="" onerror="this.replaceWith(this.dataset.i)" data-i="${esc(initials(p))}">` : esc(initials(p))}${online ? '<i class="av__on" title="En ligne"></i>' : ""}</span>`;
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
export function markDirty() { A.dirty = true; updateState(); backupDraft(); }

/* Copie de secours du brouillon dans ce navigateur : une actualisation de la page
   ou une publication échouée ne fait plus perdre le travail en cours. */
const draftKey = () => "spark.admin.draft." + (S.user ? S.user.id : "demo");
export function backupDraft() {
  try { if (A.draft) localStorage.setItem(draftKey(), JSON.stringify({ base: A.savedAt || null, at: new Date().toISOString(), data: A.draft })); } catch (e) { /* stockage plein ou indisponible */ }
}
export function readDraftBackup() {
  try { const raw = localStorage.getItem(draftKey()); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
}
export function clearDraftBackup() { try { localStorage.removeItem(draftKey()); } catch (e) { /* ignore */ } }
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
  const v = readP(path);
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
  const v = readP(path) || "";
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

/* ------------------------------ icônes (style Lucide, 24×24) ------------------------------ */
export const ICON = {
  home: "M3 10.5 12 3l9 7.5V21a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z",
  chat: "M21 12a8 8 0 0 1-11.6 7.1L4 21l1.9-5.4A8 8 0 1 1 21 12z",
  settings: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z",
  box: "M21 8 12 3 3 8v8l9 5 9-5z M3 8l9 5 9-5 M12 13v8",
  image: "M3 5h18v14H3z M3 16l5-5 4 4 3-3 6 6 M15.5 9.5a1.5 1.5 0 1 0 0-.01",
  layers: "M12 3 2 8l10 5 10-5z M2 13l10 5 10-5 M2 18l10 5 10-5",
  help: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3 M12 17h.01",
  info: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 16v-4 M12 8h.01",
  inbox: "M22 12h-6l-2 3h-4l-2-3H2 M5.5 5h13L22 12v7a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-7z",
  users: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M22 21v-2a4 4 0 0 0-3-3.9 M16 3.1a4 4 0 0 1 0 7.8",
  activity: "M22 12h-4l-3 9L9 3l-3 9H2",
  history: "M3 12a9 9 0 1 0 3-6.7L3 8 M3 3v5h5 M12 7v5l4 2",
  user: "M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
  logout: "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4 M16 17l5-5-5-5 M21 12H9",
  menu: "M4 6h16 M4 12h16 M4 18h16",
  collapse: "M15 18l-6-6 6-6",
  external: "M15 3h6v6 M10 14 21 3 M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6",
  palette: "M12 22a10 10 0 1 1 10-10c0 2.8-2.2 4-4 4h-2a2 2 0 0 0-1.5 3.3A1.6 1.6 0 0 1 12 22z M7.5 10.5h.01 M10.5 7.5h.01 M14.5 7.5h.01 M17.5 10.5h.01",
  more: "M12 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2z M19 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2z M5 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2z",
  send: "M22 2 11 13 M22 2l-7 20-4-9-9-4z",
  key: "M21 2l-2 2m-7.6 7.6a5.5 5.5 0 1 1-7.8 7.8 5.5 5.5 0 0 1 7.8-7.8zm0 0L15.5 7.5m0 0 3 3L22 7l-3-3m-3.5 3.5L19 4",
  shield: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z",
  chev: "M9 6l6 6-6 6",
  check: "M20 6 9 17l-5-5",
  close: "M18 6 6 18 M6 6l12 12",
  pencil: "M12 20h9 M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z",
  lock: "M5 11h14v10H5z M8 11V7a4 4 0 0 1 8 0v4",
  phone: "M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z",
  mail: "M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z M22 6l-10 7L2 6",
  at: "M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-3.9 7.9",
  briefcase: "M2 7h20v14H2z M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16",
  eye: "M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
  eyeoff: "M17.9 17.9A10.1 10.1 0 0 1 12 20c-7 0-11-8-11-8a18.5 18.5 0 0 1 5.1-5.9 M9.9 4.2A9.1 9.1 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.2 3.2 M1 1l22 22",
  trash: "M3 6h18 M8 6V4h8v2 M19 6l-1 14H6L5 6",
  globe: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M3 12h18 M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z",
  link: "M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7 M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7",
  plus: "M12 5v14 M5 12h14",
  moon: "M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z",
  sun: "M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10z M12 1v2 M12 21v2 M4.2 4.2l1.4 1.4 M18.4 18.4l1.4 1.4 M1 12h2 M21 12h2 M4.2 19.8l1.4-1.4 M18.4 5.6l1.4-1.4",
  camera: "M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z M12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z"
};
export const icon = (name, size = 20) => `<svg class="ic-svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICON[name] || ""}"/></svg>`;

/* Squelettes de chargement : jamais de zone vide pendant un chargement. */
export function skeleton(kind = "list", n = 4) {
  if (kind === "chat") {
    return `<div class="skel-chat" aria-busy="true" aria-label="Chargement"><div>${Array.from({ length: 6 }, () => `<div class="skel-row"><span class="skel skel--av"></span><span style="flex:1"><span class="skel skel--line" style="width:60%"></span><span class="skel skel--line" style="width:85%"></span></span></div>`).join("")}</div><div class="skel-thread">${[50, 35, 60, 40].map((w, i) => `<span class="skel skel--bubble" style="width:${w}%;align-self:${i % 2 ? "flex-end" : "flex-start"}"></span>`).join("")}</div></div>`;
  }
  if (kind === "cards") return `<div class="stats" aria-busy="true">${Array.from({ length: n }, () => `<div class="stat"><span class="skel skel--line" style="width:40%;height:28px"></span><span class="skel skel--line" style="width:70%"></span></div>`).join("")}</div>`;
  return `<div class="list" aria-busy="true" aria-label="Chargement">${Array.from({ length: n }, () => `<div class="item"><div class="item__head"><span class="skel skel--av"></span><span style="flex:1"><span class="skel skel--line" style="width:35%"></span><span class="skel skel--line" style="width:60%"></span></span></div></div>`).join("")}</div>`;
}

/* Annuaire de l’équipe (id → profil), tenu à jour par team.js. */
export const DIR = {};
export const nameOf = (id) => (id && DIR[id] ? fullName(DIR[id]) : id ? "Membre supprimé" : "—");

/* Journal d’activité (mode Supabase uniquement ; une erreur n’interrompt jamais l’action). */
export async function logActivity(action, target, details) {
  if (!S.sb || !S.user) return;
  try { await S.sb.from("activity_log").insert({ actor_id: S.user.id, action, target: String(target || "").slice(0, 300), details: details || null }); } catch (e) { /* ignore */ }
}
export const ACTION_LABELS = {
  "content.publish": "a publié le contenu", "image.upload": "a téléversé une image", "content.restore": "a restauré une version",
  "request.status": "a changé l’état d’une demande", "request.reply": "a répondu à la demande de", "request.delete": "a supprimé une demande",
  "team.create": "a créé le compte de", "team.update": "a modifié le profil de", "team.password": "a défini un mot de passe provisoire pour",
  "team.delete": "a supprimé le compte de", "profile.update": "a mis à jour son profil", "profile.password": "a changé son mot de passe"
};


/* ------------------------------ copie de travail ------------------------------ */
/* Dans une fenêtre de modification, les champs pointent vers « @.chemin » :
   une copie de l’élément, qui n’est appliquée au contenu qu’à la validation. */
export const EDIT = { obj: null, ctx: null };
export const readP = (path) => (path.startsWith("@.") ? getP(EDIT.obj, path.slice(2)) : getP(A.draft, path));
export const writeP = (path, v) => (path.startsWith("@.") ? (EDIT.obj ? setP(EDIT.obj, path.slice(2), v) : undefined) : setP(A.draft, path, v));
export const clone = (o) => JSON.parse(JSON.stringify(o));

/* ------------------------------ fenêtres ------------------------------ */
export const MODAL = document.createElement("div");
MODAL.id = "modal-root";
document.body.appendChild(MODAL);
let lastFocus = null;
let lastPt = null;
document.addEventListener("pointerdown", (e) => { lastPt = [e.clientX, e.clientY]; }, true);
document.addEventListener("keydown", () => { lastPt = null; }, true);

export function openModal({ title, body, footer = "", size = "md", kind = "" }) {
  if (!MODAL.firstChild) lastFocus = document.activeElement;
  const fresh = !MODAL.firstChild;
  MODAL.innerHTML = `<div class="mdl${fresh ? " mdl--in" : ""} ${kind}" role="dialog" aria-modal="true" aria-labelledby="mdl-t">
    <div class="mdl__bg" data-act="modal-close"></div>
    <div class="mdl__panel mdl__panel--${size}">
      <header class="mdl__head"><h2 id="mdl-t">${title}</h2><button class="mdl__x" type="button" data-act="modal-close" aria-label="Fermer">${icon("close", 20)}</button></header>
      <div class="mdl__body">${body}</div>
      ${footer ? `<footer class="mdl__foot">${footer}</footer>` : ""}
    </div></div>`;
  document.body.classList.add("has-modal");
  const panel = MODAL.querySelector(".mdl__panel");
  if (fresh && lastPt && panel) { const r = panel.getBoundingClientRect(); panel.style.setProperty("--ox", (lastPt[0] - r.left) + "px"); panel.style.setProperty("--oy", (lastPt[1] - r.top) + "px"); }
  const f = MODAL.querySelector(".mdl__body input:not([type=hidden]):not([type=file]), .mdl__body textarea, .mdl__body select, .mdl__foot .btn-d, .mdl__foot .btn-y, .mdl__x");
  if (f) f.focus({ preventScroll: true });
}
export const modalOpen = () => !!MODAL.firstChild;
export function closeModal() {
  MODAL.innerHTML = "";
  EDIT.obj = null; EDIT.ctx = null;
  document.body.classList.remove("has-modal");
  if (lastFocus && document.contains(lastFocus)) lastFocus.focus({ preventScroll: true });
}

/* Boîte de confirmation (remplace confirm()) : renvoie une promesse true/false. */
export function confirmDialog({ title, text = "", ok = "Confirmer", cancel = "Annuler", danger = false }) {
  return new Promise((resolve) => {
    const el = document.createElement("div");
    el.className = "cfm";
    el.innerHTML = `<div class="cfm__bg"></div><div class="cfm__box" role="alertdialog" aria-modal="true" aria-labelledby="cfm-t" aria-describedby="cfm-d">
      <h2 id="cfm-t">${esc(title)}</h2>${text ? `<p id="cfm-d">${esc(text)}</p>` : ""}
      <div class="cfm__btns"><button class="btn" type="button" data-r="0">${esc(cancel)}</button><button class="btn ${danger ? "btn-danger-solid" : "btn-d"}" type="button" data-r="1">${esc(ok)}</button></div></div>`;
    const prev = document.activeElement;
    const done = (v) => { el.remove(); document.removeEventListener("keydown", onKey, true); if (prev && document.contains(prev)) prev.focus({ preventScroll: true }); resolve(v); };
    const onKey = (e) => { if (e.key === "Escape") { e.stopPropagation(); done(false); } };
    el.addEventListener("click", (e) => { const b = e.target.closest("[data-r]"); if (b) done(b.dataset.r === "1"); else if (e.target.classList.contains("cfm__bg")) done(false); });
    document.addEventListener("keydown", onKey, true);
    document.body.appendChild(el);
    el.querySelector('[data-r="1"]').focus();
  });
}

/* Ligne d’information façon « fiche » (lecture seule, avec crayon facultatif). */
export function infoRow(ic, label, value, act, extra = "") {
  const empty = value == null || value === "";
  const inner = `<span class="irow__ic">${icon(ic, 20)}</span><span class="irow__txt"><small>${esc(label)}</small><span class="${empty ? "irow__empty" : ""}">${empty ? "Non renseigné" : esc(value)}</span></span>`;
  return act ? `<button class="irow" type="button" data-act="${act}" ${extra}>${inner}<span class="irow__edit">${icon("pencil", 18)}</span></button>`
    : `<div class="irow irow--ro">${inner}<span class="irow__lock" title="Non modifiable ici">${icon("lock", 16)}</span></div>`;
}
