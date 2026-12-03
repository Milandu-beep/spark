/* =====================================================================
   SPARK – Admin · Messagerie interne de l’équipe (temps réel Supabase)
   - discussions à deux et groupes (le groupe « Équipe Spark » inclut tout le monde)
   - messages en temps réel, compteur de non-lus, présence « en ligne »
   ===================================================================== */
import { S, A, esc, toast, fmtTime, fullName, avatar, isDemo, needSupabase, hooks } from "./core.js";
import { T, loadTeam, memberById } from "./team.js";

export const CH = { convs: [], current: null, messages: [], members: [], online: new Set(), picker: null, ready: false, mobileThread: false, hasOlder: false };
const PAGE = 50;

/* ------------------------------ démarrage ------------------------------ */
export async function initChat() {
  if (isDemo() || CH.ready) return;
  CH.ready = true;
  if (T.members === null) await loadTeam();
  await loadInbox();

  S.sb.channel("spark-chat")
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "chat_messages" }, (p) => onIncoming(p.new))
    .subscribe();

  const pres = S.sb.channel("spark-presence", { config: { presence: { key: S.user.id } } });
  pres.on("presence", { event: "sync" }, () => {
    CH.online = new Set(Object.keys(pres.presenceState()));
    if (A.view === "chat") { renderList(); renderHead(); }
  });
  pres.subscribe(async (status) => { if (status === "SUBSCRIBED") await pres.track({ at: Date.now() }); });

  document.addEventListener("visibilitychange", () => { if (!document.hidden && A.view === "chat" && CH.current) markRead(CH.current); });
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
function convName(c) {
  if (!c) return "";
  if (c.kind === "group") return c.title || "Groupe";
  return fullName(memberById(c.other_id));
}
function convAvatar(c, size) {
  if (c.kind === "group") return `<span class="av av--group" style="width:${size}px;height:${size}px;font-size:${Math.round(size * 0.4)}px">${esc((c.title || "G").slice(0, 1).toUpperCase())}</span>`;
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
  if (isDemo()) return needSupabase("Messagerie", "Une messagerie interne façon Messenger : discussions à deux, groupes, notifications de nouveaux messages et indicateur « en ligne », réservée aux membres de l’équipe.");
  if (!CH.ready) { initChat().then(() => hooks.renderView()); return `<p class="empty">Connexion à la messagerie…</p>`; }
  return `<div class="chat${CH.mobileThread ? " chat--thread" : ""}">
    <aside class="chat__side">
      <div class="chat__tools"><input class="fld" type="search" id="chat-search" placeholder="Rechercher…" aria-label="Rechercher une conversation">
        <button class="btn btn-sm btn-d" type="button" data-act="chat-new" title="Nouvelle discussion">+ Discussion</button>
        <button class="btn btn-sm" type="button" data-act="chat-group" title="Nouveau groupe">+ Groupe</button></div>
      <div id="chat-picker">${pickerHtml()}</div>
      <ul class="chat__list" id="chat-list" role="list">${listHtml("")}</ul>
    </aside>
    <section class="chat__main" aria-label="Conversation">
      <header class="chat__head" id="chat-head">${headHtml()}</header>
      <div class="chat__msgs" id="chat-msgs" aria-live="polite">${msgsHtml()}</div>
      ${CH.current ? `<form class="chat__composer" id="chat-form"><textarea class="fld" id="chat-input" name="body" rows="1" maxlength="4000" placeholder="Écrire un message…" aria-label="Message"></textarea><button class="btn btn-y" type="submit" aria-label="Envoyer">Envoyer</button></form>` : ""}
    </section></div>`;
}

function listHtml(q) {
  q = (q || "").toLowerCase();
  const items = CH.convs.filter((c) => !q || convName(c).toLowerCase().includes(q));
  if (!items.length) return `<li class="hint" style="padding:16px">${CH.convs.length ? "Aucun résultat." : "Aucune conversation. Commencez une discussion avec « + Discussion »."}</li>`;
  return items.map((c) => {
    const sender = c.last_sender === S.user.id ? "Vous : " : c.kind === "group" && c.last_sender ? (memberById(c.last_sender)?.first_name || "") + " : " : "";
    return `<li><button type="button" class="chat__item${CH.current === c.id ? " is-on" : ""}${c.unread ? " is-unread" : ""}" data-act="chat-open" data-id="${esc(c.id)}">
      ${convAvatar(c, 44)}<span class="chat__meta"><b>${esc(convName(c))}</b><span>${c.last_body ? esc(sender + c.last_body).slice(0, 90) : "<i>Pas encore de message</i>"}</span></span>
      <span class="chat__right"><small>${c.last_body ? esc(shortTime(c.last_message_at)) : ""}</small>${c.unread ? `<span class="count">${c.unread}</span>` : ""}</span></button></li>`;
  }).join("");
}

function headHtml() {
  const c = CH.convs.find((x) => x.id === CH.current);
  if (!c) return `<p class="hint" style="margin:0">Choisissez une conversation.</p>`;
  let sub;
  if (c.kind === "group") sub = CH.members.map((id) => memberById(id)?.first_name).filter(Boolean).join(", ");
  else { const m = memberById(c.other_id); sub = CH.online.has(c.other_id) ? "En ligne" : (m && m.job_title) || ""; }
  return `<button class="btn btn-ic chat__back" type="button" data-act="chat-back" aria-label="Retour à la liste">←</button>${convAvatar(c, 40)}<div style="min-width:0"><b>${esc(convName(c))}</b><p class="hint" style="margin:0">${esc(sub)}</p></div>`;
}

function msgsHtml() {
  if (!CH.current) return `<div class="chat__empty"><p>Sélectionnez une conversation ou démarrez-en une nouvelle.</p></div>`;
  if (!CH.messages.length) return `<div class="chat__empty"><p>Aucun message. Dites bonjour 👋</p></div>`;
  const c = CH.convs.find((x) => x.id === CH.current) || {};
  let html = CH.hasOlder ? `<div class="chat__older"><button class="btn btn-sm" type="button" data-act="chat-older">Messages précédents</button></div>` : "";
  let lastDay = "", lastSender = null;
  CH.messages.forEach((m, i) => {
    const day = new Date(m.created_at).toDateString();
    if (day !== lastDay) { html += `<p class="chat__day">${esc(dayLabel(m.created_at))}</p>`; lastDay = day; lastSender = null; }
    const mine = m.sender_id === S.user.id;
    const next = CH.messages[i + 1];
    const lastOfRun = !next || next.sender_id !== m.sender_id || new Date(next.created_at).toDateString() !== day;
    const firstOfRun = lastSender !== m.sender_id;
    const who = memberById(m.sender_id);
    html += `<div class="msg${mine ? " msg--me" : ""}">
      ${mine ? "" : `<span class="msg__av">${lastOfRun ? avatar(who, 30) : ""}</span>`}
      <div class="msg__col">${!mine && firstOfRun && c.kind === "group" ? `<small class="msg__who">${esc(fullName(who))}</small>` : ""}
        <div class="msg__bubble" title="${esc(new Date(m.created_at).toLocaleString("fr-FR"))}">${linkify(m.body)}</div>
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
function renderMsgs(keepScroll) {
  const el = document.getElementById("chat-msgs"); if (!el) return;
  const fromBottom = el.scrollHeight - el.scrollTop;
  el.innerHTML = msgsHtml();
  el.scrollTop = keepScroll ? el.scrollHeight - fromBottom : el.scrollHeight;
}
const nearBottom = () => { const el = document.getElementById("chat-msgs"); return !el || el.scrollHeight - el.scrollTop - el.clientHeight < 120; };

/* ------------------------------ données ------------------------------ */
async function openConv(id) {
  CH.current = id; CH.messages = []; CH.mobileThread = true;
  const [{ data: msgs, error }, { data: mem }] = await Promise.all([
    S.sb.from("chat_messages").select("id, conversation_id, sender_id, body, created_at").eq("conversation_id", id).order("created_at", { ascending: false }).limit(PAGE),
    S.sb.from("chat_members").select("user_id").eq("conversation_id", id)
  ]);
  if (error) return toast("Lecture impossible : " + error.message, true);
  CH.messages = (msgs || []).reverse();
  CH.hasOlder = (msgs || []).length === PAGE;
  CH.members = (mem || []).map((m) => m.user_id);
  hooks.renderView();
  document.getElementById("chat-input")?.focus();
  markRead(id);
}
async function loadOlder() {
  if (!CH.messages.length) return;
  const { data } = await S.sb.from("chat_messages").select("id, conversation_id, sender_id, body, created_at")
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
  if (CH.current === m.conversation_id && CH.messages.some((x) => x.id === m.id)) return;
  const c = CH.convs.find((x) => x.id === m.conversation_id);
  if (!c) { loadInbox(); return; }
  c.last_body = m.body; c.last_sender = m.sender_id; c.last_message_at = m.created_at;
  CH.convs.sort((a, b) => new Date(b.last_message_at) - new Date(a.last_message_at));
  const viewing = A.view === "chat" && CH.current === m.conversation_id && !document.hidden;
  if (CH.current === m.conversation_id) {
    const stick = nearBottom();
    CH.messages.push(m);
    if (A.view === "chat") renderMsgs(!(stick || m.sender_id === S.user.id));
  }
  if (m.sender_id !== S.user.id) {
    if (viewing) markRead(m.conversation_id);
    else {
      c.unread = (c.unread || 0) + 1;
      toast("Nouveau message de " + (memberById(m.sender_id)?.first_name || "l’équipe") + (c.kind === "group" ? " dans « " + (c.title || "Groupe") + " »" : ""));
    }
  }
  if (A.view === "chat") renderList();
  hooks.refreshBadges();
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
  }
  return false;
}

export async function onSubmit(form) {
  if (form.id === "chat-form") {
    const ta = form.elements.body, body = ta.value.trim();
    if (!body) return true;
    ta.value = ""; ta.style.height = "";
    const { data, error } = await S.sb.from("chat_messages").insert({ conversation_id: CH.current, body }).select("id, conversation_id, sender_id, body, created_at").single();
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
  if (e.target.id === "chat-input" && e.key === "Enter" && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    e.target.form.requestSubmit();
  }
}
