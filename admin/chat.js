/* =====================================================================
   SPARK – Admin · Messagerie interne de l’équipe (temps réel Supabase)
   - discussions à deux et groupes (« Équipe Spark » réunit tout le monde)
   - temps réel, non-lus, présence « en ligne »
   - thème de discussion (partagé entre les membres, comme Messenger)
   - retirer un message pour tout le monde (les siens) ou pour soi
   ===================================================================== */
import { S, A, esc, toast, fmtTime, fullName, avatar, isDemo, needSupabase, hooks, skeleton, icon, confirmDialog } from "./core.js";
import { T, loadTeam, memberById } from "./team.js";

export const THEMES = {
  spark:   { label: "Spark",   bubble: "#FFC928", fg: "#111111", thread: "#F5F5F2" },
  ocean:   { label: "Océan",   bubble: "#2563EB", fg: "#FFFFFF", thread: "#EEF4FF" },
  foret:   { label: "Forêt",   bubble: "#15803D", fg: "#FFFFFF", thread: "#EEF7F0" },
  lavande: { label: "Lavande", bubble: "#7C3AED", fg: "#FFFFFF", thread: "#F4F0FE" },
  corail:  { label: "Corail",  bubble: "#C2410C", fg: "#FFFFFF", thread: "#FFF2EA" },
  rose:    { label: "Rose",    bubble: "#BE185D", fg: "#FFFFFF", thread: "#FDF0F6" },
  nuit:    { label: "Nuit",    bubble: "#111111", fg: "#F5F5F2", thread: "#E7E7E2" }
};
const COLS = "id, conversation_id, sender_id, body, created_at, kind, deleted_at";
export const CH = { convs: [], current: null, messages: [], members: [], hidden: new Set(), online: new Set(), picker: null, ready: false, loading: false, mobileThread: false, hasOlder: false, menuFor: null, themeOpen: false };
const PAGE = 50;

/* ------------------------------ démarrage ------------------------------ */
export async function initChat() {
  if (isDemo() || CH.ready || CH.loading) return;
  CH.loading = true;
  if (T.members === null) await loadTeam();
  const { data: hid } = await S.sb.from("chat_hidden").select("message_id");
  CH.hidden = new Set((hid || []).map((h) => h.message_id));
  await loadInbox();
  CH.ready = true; CH.loading = false;

  S.sb.channel("spark-chat")
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "chat_messages" }, (p) => onIncoming(p.new))
    .on("postgres_changes", { event: "UPDATE", schema: "public", table: "chat_messages" }, (p) => onUpdated(p.new))
    .on("postgres_changes", { event: "UPDATE", schema: "public", table: "chat_conversations" }, (p) => onConvUpdated(p.new))
    .subscribe();

  const pres = S.sb.channel("spark-presence", { config: { presence: { key: S.user.id } } });
  pres.on("presence", { event: "sync" }, () => {
    CH.online = new Set(Object.keys(pres.presenceState()));
    if (A.view === "chat") { renderList(); renderHead(); }
  });
  pres.subscribe(async (status) => { if (status === "SUBSCRIBED") await pres.track({ at: Date.now() }); });

  document.addEventListener("visibilitychange", () => { if (!document.hidden && A.view === "chat" && CH.current) markRead(CH.current); });
  document.addEventListener("click", (e) => {
    if ((CH.menuFor || CH.themeOpen) && !e.target.closest(".msg__menu, .msg__more, .theme-pop, [data-act=chat-theme]")) {
      CH.menuFor = null; CH.themeOpen = false;
      if (A.view === "chat") { renderMsgs(true); renderHead(); }
    }
  });
}

export async function loadInbox() {
  const { data, error } = await S.sb.rpc("chat_inbox");
  if (error) { toast("Messagerie indisponible : " + error.message, true); return; }
  CH.convs = data || [];
  hooks.refreshBadges();
  if (A.view === "chat") renderList();
}

export const unreadTotal = () => CH.convs.reduce((n, c) => n + (c.unread || 0), 0);

/* ------------------------------ affichage ------------------------------ */
const curConv = () => CH.convs.find((x) => x.id === CH.current);
const themeOf = (c) => THEMES[(c && c.theme) || "spark"] || THEMES.spark;
function convName(c) {
  if (!c) return "";
  if (c.kind === "group") return c.title || "Groupe";
  return fullName(memberById(c.other_id));
}
function convAvatar(c, size) {
  if (c.kind === "group") return `<span class="av av--group" style="width:${size}px;height:${size}px;font-size:${Math.round(size * 0.4)}px;background:${themeOf(c).bubble};color:${themeOf(c).fg}">${esc((c.title || "G").slice(0, 1).toUpperCase())}</span>`;
  return avatar(memberById(c.other_id), size, CH.online.has(c.other_id));
}
const linkify = (s) => esc(s).replace(/\bhttps?:\/\/[^\s<]+/g, (u) => `<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>`);
function dayLabel(d) {
  const x = new Date(d), today = new Date(); const y = new Date(); y.setDate(today.getDate() - 1);
  if (x.toDateString() === today.toDateString()) return "Aujourd’hui";
  if (x.toDateString() === y.toDateString()) return "Hier";
  return x.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
}
function shortTime(d) {
  const x = new Date(d);
  return x.toDateString() === new Date().toDateString() ? fmtTime(d) : x.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

export function viewChat() {
  if (isDemo()) return needSupabase("Messagerie", "Une messagerie interne façon Messenger : discussions à deux, groupes, thèmes, retrait de messages, notifications et indicateur « en ligne », réservée aux membres de l’équipe.");
  if (!CH.ready) { initChat().then(() => hooks.renderView()); return skeleton("chat"); }
  const th = themeOf(curConv());
  return `<div class="chat${CH.mobileThread ? " chat--thread" : ""}">
    <aside class="chat__side">
      <div class="chat__tools"><input class="fld" type="search" id="chat-search" placeholder="Rechercher…" aria-label="Rechercher une conversation">
        <button class="btn btn-sm btn-d" type="button" data-act="chat-new">+ Discussion</button>
        <button class="btn btn-sm" type="button" data-act="chat-group">+ Groupe</button></div>
      <div id="chat-picker">${pickerHtml()}</div>
      <ul class="chat__list" id="chat-list" role="list">${listHtml("")}</ul>
    </aside>
    <section class="chat__main" id="chat-main" aria-label="Conversation" style="--bubble:${th.bubble};--bubble-fg:${th.fg};--thread:${th.thread}">
      <header class="chat__head" id="chat-head">${headHtml()}</header>
      <div class="chat__msgs" id="chat-msgs" aria-live="polite">${msgsHtml()}</div>
      ${CH.current ? `<form class="chat__composer" id="chat-form"><textarea class="fld" id="chat-input" name="body" rows="1" maxlength="4000" placeholder="Écrire un message…" aria-label="Message"></textarea><button class="btn chat__send" type="submit" aria-label="Envoyer">${icon("send", 18)}</button></form>` : ""}
    </section></div>`;
}

function preview(c) {
  if (!c.last_kind) return "<i>Pas encore de message</i>";
  if (c.last_kind === "system") return `<i>${esc(c.last_body)}</i>`;
  const who = c.last_sender === S.user.id ? "Vous" : (memberById(c.last_sender)?.first_name || "");
  if (c.last_deleted) return `<i>${esc(who)} a retiré un message</i>`;
  const prefix = c.last_sender === S.user.id ? "Vous : " : c.kind === "group" ? who + " : " : "";
  return esc((prefix + c.last_body).slice(0, 90));
}

function listHtml(q) {
  q = (q || "").toLowerCase();
  const items = CH.convs.filter((c) => !q || convName(c).toLowerCase().includes(q));
  if (!items.length) return `<li class="hint" style="padding:16px">${CH.convs.length ? "Aucun résultat." : "Aucune conversation. Commencez une discussion avec « + Discussion »."}</li>`;
  return items.map((c) => `<li><button type="button" class="chat__item${CH.current === c.id ? " is-on" : ""}${c.unread ? " is-unread" : ""}" data-act="chat-open" data-id="${esc(c.id)}">
      ${convAvatar(c, 44)}<span class="chat__meta"><b>${esc(convName(c))}</b><span>${preview(c)}</span></span>
      <span class="chat__right"><small>${c.last_kind ? esc(shortTime(c.last_message_at)) : ""}</small>${c.unread ? `<span class="count">${c.unread}</span>` : ""}</span></button></li>`).join("");
}

function headHtml() {
  const c = curConv();
  if (!c) return `<p class="hint" style="margin:0">Choisissez une conversation.</p>`;
  let sub;
  if (c.kind === "group") sub = CH.members.map((id) => memberById(id)?.first_name).filter(Boolean).join(", ");
  else { const m = memberById(c.other_id); sub = CH.online.has(c.other_id) ? "En ligne" : (m && m.job_title) || ""; }
  const cur = c.theme || "spark";
  const pop = CH.themeOpen ? `<div class="theme-pop" role="dialog" aria-label="Thème de la discussion"><p class="l">Thème de la discussion</p><div class="theme-grid">${Object.entries(THEMES).map(([k, t]) =>
    `<button type="button" class="theme-sw${cur === k ? " is-on" : ""}" data-act="chat-set-theme" data-theme="${k}" style="--sw:${t.bubble};--swbg:${t.thread}" aria-pressed="${cur === k}"><i></i>${esc(t.label)}</button>`).join("")}</div><p class="hint">Le thème change pour tous les membres de la discussion.</p></div>` : "";
  return `<button class="btn btn-ic chat__back" type="button" data-act="chat-back" aria-label="Retour à la liste">←</button>${convAvatar(c, 40)}<div style="min-width:0;flex:1"><b>${esc(convName(c))}</b><p class="hint" style="margin:0">${esc(sub)}</p></div>
    <div class="theme-wrap"><button class="btn btn-ic" type="button" data-act="chat-theme" aria-label="Changer le thème" aria-expanded="${CH.themeOpen}" title="Thème">${icon("palette", 18)}</button>${pop}</div>`;
}

function msgsHtml() {
  if (!CH.current) return `<div class="chat__empty"><p>Sélectionnez une conversation ou démarrez-en une nouvelle.</p></div>`;
  const list = CH.messages.filter((m) => !CH.hidden.has(m.id));
  if (!list.length) return `<div class="chat__empty"><p>Aucun message. Dites bonjour 👋</p></div>`;
  const c = curConv() || {};
  let html = CH.hasOlder ? `<div class="chat__older"><button class="btn btn-sm" type="button" data-act="chat-older">Messages précédents</button></div>` : "";
  let lastDay = "", lastSender = null;
  list.forEach((m, i) => {
    const day = new Date(m.created_at).toDateString();
    if (day !== lastDay) { html += `<p class="chat__day">${esc(dayLabel(m.created_at))}</p>`; lastDay = day; lastSender = null; }
    if (m.kind === "system") { html += `<p class="chat__sys">${esc(m.body)}</p>`; lastSender = null; return; }
    const mine = m.sender_id === S.user.id;
    const next = list[i + 1];
    const lastOfRun = !next || next.kind === "system" || next.sender_id !== m.sender_id || new Date(next.created_at).toDateString() !== day;
    const firstOfRun = lastSender !== m.sender_id;
    const who = memberById(m.sender_id);
    const deleted = !!m.deleted_at;
    const bubble = deleted
      ? `<div class="msg__bubble msg__bubble--gone">${mine ? "Vous avez retiré un message" : esc(who?.first_name || "Un membre") + " a retiré un message"}</div>`
      : `<div class="msg__bubble" title="${esc(new Date(m.created_at).toLocaleString("fr-FR"))}">${linkify(m.body)}</div>`;
    const menu = CH.menuFor === m.id ? `<div class="msg__menu" role="menu">${mine && !deleted ? `<button type="button" role="menuitem" data-act="msg-unsend" data-id="${m.id}">Retirer pour tout le monde</button>` : ""}<button type="button" role="menuitem" data-act="msg-hide" data-id="${m.id}">Retirer pour moi</button></div>` : "";
    html += `<div class="msg${mine ? " msg--me" : ""}">
      ${mine ? "" : `<span class="msg__av">${lastOfRun ? avatar(who, 30) : ""}</span>`}
      <div class="msg__col">${!mine && firstOfRun && c.kind === "group" ? `<small class="msg__who">${esc(fullName(who))}</small>` : ""}
        <div class="msg__line">${bubble}<span class="msg__tools"><button class="msg__more" type="button" data-act="msg-menu" data-id="${m.id}" aria-label="Options du message" aria-expanded="${CH.menuFor === m.id}">${icon("more", 16)}</button>${menu}</span></div>
        ${lastOfRun ? `<small class="msg__time">${esc(fmtTime(m.created_at))}</small>` : ""}</div></div>`;
    lastSender = m.sender_id;
  });
  return html;
}

function pickerHtml() {
  if (!CH.picker) return "";
  const others = (T.members || []).filter((m) => m.user_id !== S.user.id && m.active);
  if (CH.picker === "direct") {
    return `<div class="chat__picker"><p class="l">Discuter avec…</p>${others.map((m) => `<button type="button" class="chat__item" data-act="chat-direct" data-uid="${esc(m.user_id)}">${avatar(m, 36, CH.online.has(m.user_id))}<span class="chat__meta"><b>${esc(fullName(m))}</b><span>${esc(m.job_title || "@" + (m.username || ""))}</span></span></button>`).join("") || `<p class="hint">Aucun autre membre pour l’instant.</p>`}<button class="btn btn-sm" type="button" data-act="chat-pick-close">Fermer</button></div>`;
  }
  return `<form class="chat__picker" id="chat-group-form"><label class="l" for="grp-title">Nom du groupe</label><input class="fld" id="grp-title" name="title" maxlength="80" required>
    <p class="l" style="margin-top:10px">Membres</p>${others.map((m) => `<label class="check">${avatar(m, 28)}<input type="checkbox" name="m" value="${esc(m.user_id)}"> ${esc(fullName(m))}</label>`).join("")}
    <div class="row" style="margin-top:8px"><button class="btn btn-sm btn-d" type="submit">Créer le groupe</button><button class="btn btn-sm" type="button" data-act="chat-pick-close">Annuler</button></div></form>`;
}

function renderList() { const el = document.getElementById("chat-list"); if (el) el.innerHTML = listHtml(document.getElementById("chat-search")?.value); }
function renderHead() { const el = document.getElementById("chat-head"); if (el) el.innerHTML = headHtml(); }
function applyTheme() {
  const el = document.getElementById("chat-main"); if (!el) return;
  const th = themeOf(curConv());
  el.style.setProperty("--bubble", th.bubble); el.style.setProperty("--bubble-fg", th.fg); el.style.setProperty("--thread", th.thread);
}
function renderMsgs(keepScroll) {
  const el = document.getElementById("chat-msgs"); if (!el) return;
  const fromBottom = el.scrollHeight - el.scrollTop;
  el.innerHTML = msgsHtml();
  el.scrollTop = keepScroll ? el.scrollHeight - fromBottom : el.scrollHeight;
  const menu = el.querySelector(".msg__menu");
  if (menu && menu.getBoundingClientRect().top < el.getBoundingClientRect().top + 4) menu.classList.add("msg__menu--down");
}
const nearBottom = () => { const el = document.getElementById("chat-msgs"); return !el || el.scrollHeight - el.scrollTop - el.clientHeight < 120; };

/* ------------------------------ données ------------------------------ */
async function openConv(id) {
  CH.current = id; CH.messages = []; CH.mobileThread = true; CH.menuFor = null; CH.themeOpen = false;
  hooks.renderView();
  const msgsEl = document.getElementById("chat-msgs");
  if (msgsEl) msgsEl.innerHTML = `<div class="skel-thread">${[45, 30, 55].map((w, i) => `<span class="skel skel--bubble" style="width:${w}%;align-self:${i % 2 ? "flex-end" : "flex-start"}"></span>`).join("")}</div>`;
  const [{ data: msgs, error }, { data: mem }] = await Promise.all([
    S.sb.from("chat_messages").select(COLS).eq("conversation_id", id).order("created_at", { ascending: false }).limit(PAGE),
    S.sb.from("chat_members").select("user_id").eq("conversation_id", id)
  ]);
  if (error) return toast("Lecture impossible : " + error.message, true);
  if (CH.current !== id) return;
  CH.messages = (msgs || []).reverse();
  CH.hasOlder = (msgs || []).length === PAGE;
  CH.members = (mem || []).map((m) => m.user_id);
  renderHead(); renderMsgs(false);
  document.getElementById("chat-input")?.focus();
  markRead(id);
}
async function loadOlder() {
  if (!CH.messages.length) return;
  const { data } = await S.sb.from("chat_messages").select(COLS)
    .eq("conversation_id", CH.current).lt("created_at", CH.messages[0].created_at).order("created_at", { ascending: false }).limit(PAGE);
  CH.messages = (data || []).reverse().concat(CH.messages);
  CH.hasOlder = (data || []).length === PAGE;
  renderMsgs(true);
}
async function markRead(id) {
  const c = CH.convs.find((x) => x.id === id);
  if (c && c.unread) { c.unread = 0; renderList(); hooks.refreshBadges(); }
  await S.sb.rpc("chat_mark_read", { p_conv: id });
}

function onIncoming(m) {
  if (CH.messages.some((x) => x.id === m.id)) return;
  const c = CH.convs.find((x) => x.id === m.conversation_id);
  if (!c) { loadInbox(); return; }
  Object.assign(c, { last_body: m.body, last_sender: m.sender_id, last_message_at: m.created_at, last_kind: m.kind || "text", last_deleted: !!m.deleted_at });
  CH.convs.sort((a, b) => new Date(b.last_message_at) - new Date(a.last_message_at));
  const viewing = A.view === "chat" && CH.current === m.conversation_id && !document.hidden;
  if (CH.current === m.conversation_id) {
    const stick = nearBottom();
    CH.messages.push(m);
    if (A.view === "chat") renderMsgs(!(stick || m.sender_id === S.user.id));
  }
  if (m.sender_id !== S.user.id && (m.kind || "text") === "text") {
    if (viewing) markRead(m.conversation_id);
    else {
      c.unread = (c.unread || 0) + 1;
      toast("Nouveau message de " + (memberById(m.sender_id)?.first_name || "l’équipe") + (c.kind === "group" ? " dans « " + (c.title || "Groupe") + " »" : ""));
    }
  }
  if (A.view === "chat") renderList();
  hooks.refreshBadges();
}

function onUpdated(m) {
  const local = CH.messages.find((x) => x.id === m.id);
  if (local) { Object.assign(local, m); if (A.view === "chat") renderMsgs(true); }
  const c = CH.convs.find((x) => x.id === m.conversation_id);
  if (c && m.deleted_at && c.last_sender === m.sender_id) { c.last_deleted = true; if (A.view === "chat") renderList(); }
}

function onConvUpdated(row) {
  const c = CH.convs.find((x) => x.id === row.id);
  if (!c) return;
  c.theme = row.theme;
  if (A.view === "chat") { renderList(); if (CH.current === row.id) { applyTheme(); renderHead(); } }
}

/* ------------------------------ événements ------------------------------ */
export async function onClick(act, b) {
  switch (act) {
    case "chat-open": openConv(b.dataset.id); return true;
    case "chat-back": CH.mobileThread = false; hooks.renderView(); return true;
    case "chat-older": loadOlder(); return true;
    case "chat-new": CH.picker = "direct"; document.getElementById("chat-picker").innerHTML = pickerHtml(); return true;
    case "chat-group": CH.picker = "group"; document.getElementById("chat-picker").innerHTML = pickerHtml(); document.getElementById("grp-title")?.focus(); return true;
    case "chat-pick-close": CH.picker = null; document.getElementById("chat-picker").innerHTML = ""; return true;
    case "chat-direct": {
      const { data, error } = await S.sb.rpc("chat_open_direct", { p_other: b.dataset.uid });
      if (error) return toast(error.message, true), true;
      CH.picker = null; await loadInbox(); openConv(data); return true;
    }
    case "chat-theme": CH.themeOpen = !CH.themeOpen; renderHead(); return true;
    case "chat-set-theme": {
      const c = curConv(); if (!c) return true;
      const prev = c.theme; c.theme = b.dataset.theme; CH.themeOpen = false;
      applyTheme(); renderHead(); renderList();
      const { error } = await S.sb.rpc("chat_set_theme", { p_conv: c.id, p_theme: b.dataset.theme });
      if (error) { c.theme = prev; applyTheme(); renderHead(); toast("Thème non modifié : " + error.message, true); }
      return true;
    }
    case "msg-menu": { const id = Number(b.dataset.id); CH.menuFor = CH.menuFor === id ? null : id; renderMsgs(true); return true; }
    case "msg-unsend": {
      const id = Number(b.dataset.id); CH.menuFor = null;
      if (!(await confirmDialog({ title: "Retirer ce message pour tout le monde ?", text: "Son texte sera effacé définitivement.", ok: "Retirer", danger: true }))) { renderMsgs(true); return true; }
      const { error } = await S.sb.rpc("chat_unsend", { p_msg: id });
      if (error) { toast("Impossible de retirer le message : " + error.message, true); renderMsgs(true); return true; }
      onUpdated(Object.assign({}, CH.messages.find((x) => x.id === id), { body: "", deleted_at: new Date().toISOString() }));
      return true;
    }
    case "msg-hide": {
      const id = Number(b.dataset.id); CH.menuFor = null;
      const { error } = await S.sb.rpc("chat_hide", { p_msg: id });
      if (error) { toast("Impossible de retirer le message : " + error.message, true); renderMsgs(true); return true; }
      CH.hidden.add(id); renderMsgs(true); loadInbox();
      return true;
    }
  }
  return false;
}

export async function onSubmit(form) {
  if (form.id === "chat-form") {
    const ta = form.elements.body, body = ta.value.trim();
    if (!body) return true;
    ta.value = ""; ta.style.height = "";
    const { data, error } = await S.sb.from("chat_messages").insert({ conversation_id: CH.current, body }).select(COLS).single();
    if (error) { ta.value = body; toast("Message non envoyé : " + error.message, true); return true; }
    onIncoming(data);
    ta.focus();
    return true;
  }
  if (form.id === "chat-group-form") {
    const ids = Array.from(form.querySelectorAll('input[name="m"]:checked')).map((i) => i.value);
    const { data, error } = await S.sb.rpc("chat_create_group", { p_title: form.elements.title.value, p_members: ids });
    if (error) return toast(error.message, true), true;
    CH.picker = null; await loadInbox(); openConv(data);
    return true;
  }
  return false;
}

export function onInput(el) {
  if (el.id === "chat-search") { renderList(); return true; }
  if (el.id === "chat-input") { el.style.height = "auto"; el.style.height = Math.min(el.scrollHeight, 160) + "px"; return true; }
  return false;
}

export function onKeydown(e) {
  if (e.key === "Escape" && (CH.menuFor || CH.themeOpen)) { CH.menuFor = null; CH.themeOpen = false; renderMsgs(true); renderHead(); return; }
  if (e.target.id === "chat-input" && e.key === "Enter" && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    e.target.form.requestSubmit();
  }
}
