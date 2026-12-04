/* =====================================================================
   SPARK – Traduction automatique des contenus (gratuite)
   ---------------------------------------------------------------------
   Quand un texte français change, les autres langues sont retraduites
   automatiquement, sauf celles qu’un membre a corrigées à la main.
   Service : MyMemory (gratuit, sans clé ; 50 000 caractères/jour avec
   l’adresse e-mail de la personne connectée, 5 000 sinon).
   Le lingala n’est pas proposé par ce service : il reste « à traduire »
   et le site affiche le texte français en attendant.
   ===================================================================== */
import { S } from "./core.js";

export const SOURCE = "fr";
export const AUTO_LANGS = ["en", "es", "pt", "sw"];
const ENDPOINT = "https://api.mymemory.translated.net/get";
const MAX = 450;                       // MyMemory accepte ~500 octets par requête
const cache = new Map();

function chunks(text) {
  if (text.length <= MAX) return [text];
  const parts = text.match(/[^.!?;:\n]+[.!?;:\n]*\s*/g) || [text];
  const out = []; let cur = "";
  parts.forEach((p) => {
    if ((cur + p).length > MAX && cur) { out.push(cur); cur = ""; }
    while (p.length > MAX) { out.push(p.slice(0, MAX)); p = p.slice(MAX); }
    cur += p;
  });
  if (cur) out.push(cur);
  return out;
}

async function translateOne(text, to) {
  const key = to + "|" + text;
  if (cache.has(key)) return cache.get(key);
  const params = new URLSearchParams({ q: text, langpair: SOURCE + "|" + to });
  const email = S.user && S.user.email;
  if (email) params.set("de", email);
  const r = await fetch(ENDPOINT + "?" + params.toString());
  if (!r.ok) throw new Error("HTTP " + r.status);
  const j = await r.json();
  if (j.responseStatus !== 200 && j.responseStatus !== "200") throw new Error(j.responseDetails || "Traduction refusée");
  if (j.quotaFinished) throw new Error("Quota de traduction du jour atteint");
  let t = (j.responseData && j.responseData.translatedText) || "";
  if (/^MYMEMORY WARNING|^QUERY LENGTH LIMIT/i.test(t)) throw new Error(t);
  t = t.replace(/&#39;/g, "’").replace(/&quot;/g, "\"").replace(/&amp;/g, "&");
  cache.set(key, t);
  return t;
}

export async function translateText(text, to) {
  if (!text || !String(text).trim()) return "";
  const parts = chunks(String(text));
  const out = [];
  for (const p of parts) out.push(await translateOne(p.trim(), to));
  return out.join(" ").replace(/\s+([.,;:!?])/g, "$1").trim();
}

async function translateValue(v, to) {
  if (Array.isArray(v)) { const out = []; for (const line of v) out.push(await translateText(line, to)); return out; }
  return translateText(v, to);
}

/* Met à jour les traductions d’une carte i18n après modification du français.
   - map : { fr: {...}, en: {...}, ... }
   - before : ancienne version française (pour savoir quels champs ont changé)
   - manual : { en: { champ: true } } — langues corrigées à la main, à ne pas écraser
   Renvoie { done: [...], pending: [...], failed: [...] } (langues). */
export async function syncTranslations(map, before, manual, langs, keys) {
  const fr = map[SOURCE] || {};
  const changed = keys.filter((k) => JSON.stringify(fr[k] ?? "") !== JSON.stringify((before || {})[k] ?? ""));
  const report = { done: new Set(), pending: new Set(), failed: new Set(), changed };
  if (!changed.length) return report;
  for (const lang of langs) {
    if (lang === SOURCE) continue;
    map[lang] = map[lang] || {};
    for (const k of changed) {
      if (manual && manual[lang] && manual[lang][k]) continue;
      if (!AUTO_LANGS.includes(lang)) { map[lang][k] = Array.isArray(fr[k]) ? [] : ""; report.pending.add(lang); continue; }
      try { map[lang][k] = await translateValue(fr[k], lang); report.done.add(lang); }
      catch (e) { map[lang][k] = Array.isArray(fr[k]) ? [] : ""; report.failed.add(lang); }
    }
  }
  return report;
}
