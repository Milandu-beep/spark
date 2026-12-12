/* =====================================================================
   SPARK – Fonction serveur Vercel « /api/reponse »
   ---------------------------------------------------------------------
   Appelée par l’espace équipe (admin) quand un membre répond à une
   demande de devis :
     1. vérifie que la personne connectée a la permission « requests » ;
     2. enregistre la réponse (le devis) et passe la demande à « traitée » ;
     3. envoie la réponse au client par e-mail via Brevo, avec un lien
        vers la page « Suivre ma demande ».
   Le client retrouve aussi la réponse sur suivi.html (code + e-mail).
   Mêmes variables d’environnement que /api/demande (voir ce fichier).
   ===================================================================== */

const DEFAULT_SUPABASE_URL = "https://ajyfzouegvsplhkdeyif.supabase.co";
const SITE_URL = "https://spark-alpha-gold.vercel.app";
const MAX_REPLY = 8000;

const TXT = {
  fr: {
    subject: "Votre devis Spark est prêt ({code})",
    subjectNoCode: "Réponse de Spark à votre demande",
    hello: "Bonjour {name},",
    p1: "Notre équipe a étudié votre demande. Voici notre réponse :",
    codeL: "Code de suivi",
    track: "Voir ma demande en ligne",
    p2: "Pour toute question sur ce devis, ou pour le valider, écrivez-nous directement sur WhatsApp.",
    btn: "Poursuivre sur WhatsApp",
    wa: "Bonjour Spark, je vous écris au sujet du devis de ma demande {code}.",
    sign: "L’équipe Spark",
    foot: "Vous recevez cet e-mail parce que vous avez envoyé une demande de devis sur le site de Spark."
  },
  en: {
    subject: "Your Spark quote is ready ({code})",
    subjectNoCode: "Spark’s reply to your request",
    hello: "Hello {name},",
    p1: "Our team has reviewed your request. Here is our reply:",
    codeL: "Tracking code",
    track: "View my request online",
    p2: "For any question about this quote, or to approve it, message us directly on WhatsApp.",
    btn: "Continue on WhatsApp",
    wa: "Hello Spark, I am writing about the quote for my request {code}.",
    sign: "The Spark team",
    foot: "You are receiving this email because you sent a quote request on the Spark website."
  },
  es: {
    subject: "Tu presupuesto de Spark está listo ({code})",
    subjectNoCode: "Respuesta de Spark a tu solicitud",
    hello: "Hola {name}:",
    p1: "Nuestro equipo ha estudiado tu solicitud. Esta es nuestra respuesta:",
    codeL: "Código de seguimiento",
    track: "Ver mi solicitud en línea",
    p2: "Para cualquier pregunta sobre este presupuesto, o para aceptarlo, escríbenos directamente por WhatsApp.",
    btn: "Continuar en WhatsApp",
    wa: "Hola Spark, les escribo sobre el presupuesto de mi solicitud {code}.",
    sign: "El equipo de Spark",
    foot: "Recibes este correo porque enviaste una solicitud de presupuesto en el sitio de Spark."
  },
  pt: {
    subject: "O seu orçamento Spark está pronto ({code})",
    subjectNoCode: "Resposta da Spark ao seu pedido",
    hello: "Olá {name},",
    p1: "A nossa equipa analisou o seu pedido. Eis a nossa resposta:",
    codeL: "Código de acompanhamento",
    track: "Ver o meu pedido online",
    p2: "Para qualquer questão sobre este orçamento, ou para o aprovar, escreva-nos diretamente no WhatsApp.",
    btn: "Continuar no WhatsApp",
    wa: "Olá Spark, escrevo sobre o orçamento do meu pedido {code}.",
    sign: "A equipa Spark",
    foot: "Recebe este e-mail porque enviou um pedido de orçamento no site da Spark."
  },
  sw: {
    subject: "Makadirio yako ya Spark yako tayari ({code})",
    subjectNoCode: "Jibu la Spark kwa ombi lako",
    hello: "Habari {name},",
    p1: "Timu yetu imechunguza ombi lako. Hili ndilo jibu letu:",
    codeL: "Namba ya ufuatiliaji",
    track: "Tazama ombi langu mtandaoni",
    p2: "Kwa swali lolote kuhusu makadirio haya, au kuyakubali, tuandikie moja kwa moja kwenye WhatsApp.",
    btn: "Endelea kwenye WhatsApp",
    wa: "Habari Spark, nawaandikia kuhusu makadirio ya ombi langu {code}.",
    sign: "Timu ya Spark",
    foot: "Unapokea barua pepe hii kwa sababu ulituma ombi la makadirio kwenye tovuti ya Spark."
  },
  ln: {
    subject: "Devis na yo ya Spark ezali prêt ({code})",
    subjectNoCode: "Eyano ya Spark na bosenga na yo",
    hello: "Mbote {name},",
    p1: "Ekipe na biso etali bosenga na yo. Tala eyano na biso:",
    codeL: "Code ya kolanda",
    track: "Kotala bosenga na ngai na internet",
    p2: "Soki ozali na motuna na ntina na devis oyo, to olingi kondima yango, tokomela na WhatsApp.",
    btn: "Kokoba na WhatsApp",
    wa: "Mbote Spark, nakomeli bino mpo na devis ya bosenga na ngai {code}.",
    sign: "Ekipe ya Spark",
    foot: "Ozwi e-mail oyo mpo otindaki bosenga ya devis na site ya Spark."
  }
};

const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => (v[k] == null ? "" : v[k]));

function sbHeaders(key) {
  const h = { apikey: key, "Content-Type": "application/json" };
  if (!/^sb_/.test(key)) h.Authorization = "Bearer " + key;
  return h;
}

async function whatsappNumber(sbUrl, key) {
  try {
    const r = await fetch(sbUrl + "/rest/v1/site_content?id=eq.main&select=data", { headers: sbHeaders(key) });
    if (r.ok) {
      const rows = await r.json();
      const n = rows[0] && rows[0].data && rows[0].data.settings && rows[0].data.settings.whatsapp;
      if (n) return String(n).replace(/\D/g, "");
    }
  } catch (_) { /* numéro de secours ci-dessous */ }
  return String(process.env.SPARK_WHATSAPP || "").replace(/\D/g, "");
}

/* La personne connectée à l’admin a-t-elle le droit de traiter les demandes ? */
async function staffFromToken(sbUrl, key, token) {
  const u = await fetch(sbUrl + "/auth/v1/user", { headers: { apikey: key, Authorization: "Bearer " + token } });
  if (!u.ok) return null;
  const user = await u.json();
  if (!user || !user.id) return null;
  const r = await fetch(sbUrl + "/rest/v1/staff?select=user_id,role,permissions,active&user_id=eq." + encodeURIComponent(user.id), { headers: sbHeaders(key) });
  if (!r.ok) return null;
  const s = (await r.json())[0];
  if (!s || !s.active || !(s.role === "admin" || (s.permissions || []).includes("requests"))) return null;
  return s;
}

function buildEmail(t, v) {
  const paras = String(v.reply).split(/\n{2,}/).map((p) => `<p style="margin:0 0 12px;font-size:15px;line-height:1.6;color:#111111;">${esc(p).replace(/\n/g, "<br>")}</p>`).join("");
  const code = v.code
    ? `<p style="margin:0 0 20px;font-size:13px;color:#555555;">${esc(t.codeL)} : <b style="font-family:'Courier New',Courier,monospace;font-size:15px;letter-spacing:1px;color:#111111;">${esc(v.code)}</b></p>`
    : "";
  const wa = v.waUrl
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 16px;"><tr>
          <td style="background:#25D366;border-radius:999px;">
            <a href="${esc(v.waUrl)}" style="display:inline-block;padding:14px 28px;font-size:15px;font-weight:bold;color:#FFFFFF;text-decoration:none;">${esc(t.btn)}</a>
          </td></tr></table>`
    : "";
  const track = v.trackUrl
    ? `<p style="margin:0 0 24px;font-size:14px;line-height:1.6;"><a href="${esc(v.trackUrl)}" style="color:#111111;font-weight:bold;text-decoration:underline;">${esc(t.track)} →</a></p>`
    : "";
  const html = `<!DOCTYPE html>
<html lang="${esc(v.lang)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(v.subject)}</title></head>
<body style="margin:0;padding:0;background:#F5F5F2;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#F5F5F2;">
  <tr><td align="center" style="padding:32px 16px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">
      <tr><td style="background:#111111;border-radius:20px 20px 0 0;padding:24px 32px;">
        <img src="${SITE_URL}/assets/img/logo-wide.png" width="139" height="50" alt="SPARK – Créer" style="display:block;border:0;">
      </td></tr>
      <tr><td style="background:#FFFFFF;border-radius:0 0 20px 20px;padding:32px;font-family:Arial,Helvetica,sans-serif;color:#111111;">
        <p style="margin:0 0 12px;font-size:16px;line-height:1.6;">${esc(fill(t.hello, { name: v.name }))}</p>
        <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#333333;">${esc(t.p1)}</p>
        ${code}
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px;"><tr>
          <td style="background:#F5F5F2;border-left:4px solid #FFC928;border-radius:10px;padding:18px 20px;">${paras}</td></tr></table>
        <p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:#333333;">${esc(t.p2)}</p>
        ${wa}
        ${track}
        <p style="margin:0;font-size:15px;line-height:1.6;color:#111111;">${esc(t.sign)}</p>
      </td></tr>
      <tr><td style="padding:20px 32px 0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.5;color:#777777;text-align:center;">${esc(t.foot)}</td></tr>
    </table>
  </td></tr>
</table>
</body></html>`;
  const text = [fill(t.hello, { name: v.name }), "", t.p1, "", v.code ? t.codeL + " : " + v.code : "", "", v.reply, "", t.p2, v.waUrl ? t.btn + " : " + v.waUrl : "", v.trackUrl ? t.track + " : " + v.trackUrl : "", "", t.sign, "", t.foot]
    .filter((l, i, a) => !(l === "" && a[i - 1] === "")).join("\n");
  return { html, text };
}

async function sendEmail(v) {
  const t = TXT[v.lang] || TXT.fr;
  const { html, text } = buildEmail(t, v);
  const r = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": process.env.BREVO_API_KEY, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      sender: { name: process.env.BREVO_SENDER_NAME || "Spark", email: process.env.BREVO_SENDER_EMAIL },
      to: [{ email: v.email, name: v.name }],
      subject: v.subject,
      htmlContent: html,
      textContent: text,
      tags: ["devis-reponse"]
    })
  });
  if (!r.ok) throw new Error("Brevo HTTP " + r.status + " " + (await r.text()).slice(0, 300));
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).json({ error: "method_not_allowed" }); }

  const sbUrl = (process.env.SUPABASE_URL || DEFAULT_SUPABASE_URL).replace(/\/+$/, "");
  const sbKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!sbKey) return res.status(503).json({ error: "not_configured" });

  const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!token) return res.status(401).json({ error: "unauthorized" });

  let b = req.body;
  if (typeof b === "string") { try { b = JSON.parse(b); } catch (_) { b = null; } }
  const id = b && /^\d{1,18}$/.test(String(b.id)) ? String(b.id) : null;
  const reply = b && typeof b.reply === "string" ? b.reply.replace(/\r\n/g, "\n").trim() : "";
  if (!id || !reply || reply.length > MAX_REPLY) return res.status(400).json({ error: "invalid_fields" });

  try {
    const staff = await staffFromToken(sbUrl, sbKey, token);
    if (!staff) return res.status(403).json({ error: "forbidden" });

    const patch = { status: "done", reply, replied_at: new Date().toISOString(), replied_by: staff.user_id };
    const r = await fetch(sbUrl + "/rest/v1/contact_requests?id=eq." + id + "&select=id,code,name,email,lang,kind", {
      method: "PATCH",
      headers: Object.assign(sbHeaders(sbKey), { Prefer: "return=representation" }),
      body: JSON.stringify(patch)
    });
    if (!r.ok) throw new Error("Supabase HTTP " + r.status + " " + (await r.text()).slice(0, 300));
    const row = (await r.json())[0];
    if (!row) return res.status(404).json({ error: "not_found" });

    let emailSent = false, emailError = null;
    if (process.env.BREVO_API_KEY && process.env.BREVO_SENDER_EMAIL) {
      const lang = TXT[row.lang] ? row.lang : "fr";
      const t = TXT[lang];
      const wa = await whatsappNumber(sbUrl, sbKey);
      const waUrl = wa ? "https://wa.me/" + wa + "?text=" + encodeURIComponent(fill(t.wa, { code: row.code || "" }).replace(/\s+\./, ".")) : "";
      const trackUrl = row.code ? SITE_URL + "/suivi.html?code=" + encodeURIComponent(row.code) + "&lang=" + lang : "";
      try {
        await sendEmail({ lang, name: String(row.name).slice(0, 80), email: row.email, code: row.code, reply, waUrl, trackUrl, subject: row.code ? fill(t.subject, { code: row.code }) : t.subjectNoCode });
        emailSent = true;
      } catch (e) {
        console.error("[reponse] envoi Brevo impossible :", e.message);
        const m = /Brevo HTTP (\d+)/.exec(e.message);
        emailError = m ? "brevo_" + m[1] : "brevo_network";
      }
    } else emailError = !process.env.BREVO_API_KEY ? "missing_brevo_api_key" : "missing_brevo_sender_email";

    return res.status(200).json({ ok: true, emailSent, emailError, replied_at: patch.replied_at });
  } catch (e) {
    console.error("[reponse]", e.message);
    return res.status(500).json({ error: "server_error" });
  }
};
