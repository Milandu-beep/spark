/* =====================================================================
   SPARK – Fonction serveur Vercel « /api/demande »
   ---------------------------------------------------------------------
   Reçoit une demande de devis envoyée par le site, puis :
     1. l’enregistre dans Supabase (table contact_requests) : la base
        génère le code de suivi unique SPARK-AAMM-XX ;
     2. envoie au client, via Brevo, un e-mail d’accusé de réception
        avec son code et un bouton « Poursuivre sur WhatsApp » ;
     3. renvoie le code au navigateur pour l’afficher à l’écran.

   Aucune clé n’est dans ce fichier. Variables d’environnement à créer
   dans Vercel › Project › Settings › Environment Variables :
     BREVO_API_KEY         clé API Brevo (xkeysib-…)                 obligatoire
     SUPABASE_SECRET_KEY   clé secrète Supabase (sb_secret_… ou
                           ancienne clé service_role)                obligatoire
     BREVO_SENDER_EMAIL    adresse d’expéditeur validée dans Brevo   obligatoire
     BREVO_SENDER_NAME     nom affiché (par défaut « Spark »)        facultatif
     SPARK_WHATSAPP        numéro WhatsApp si absent du contenu      facultatif
     SUPABASE_URL          adresse du projet (par défaut celle de
                           js/config.js)                             facultatif
   Voir DOCUMENTATION.md, section 8.3.
   ===================================================================== */

const DEFAULT_SUPABASE_URL = "https://ajyfzouegvsplhkdeyif.supabase.co";
const SITE_URL = "https://spark-alpha-gold.vercel.app";
const LANGS = ["fr", "en", "es", "sw", "pt", "ln"];
const MAX_PER_HOUR = 3;   // demandes de devis par adresse e-mail et par heure
const EMAIL_RE = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/;

/* ------------------------------ textes ------------------------------ */
const TXT = {
  fr: {
    subject: "Spark a bien reçu votre demande ({code})",
    hello: "Bonjour {name},",
    p1: "Merci pour votre confiance ! Nous avons bien reçu votre projet et notre équipe prépare dès maintenant votre devis personnalisé.",
    codeL: "Votre code de suivi",
    p2: "Gardez ce code : il vous permet de suivre l’avancement de votre demande. Pour toute question, ou pour ajouter des précisions, écrivez-nous directement sur WhatsApp.",
    btn: "Poursuivre sur WhatsApp",
    track: "Suivre ma demande",
    wa: "Bonjour Spark, je vous écris pour suivre le parcours de ma demande {code}.",
    needL: "Besoin indiqué",
    sign: "L’équipe Spark",
    foot: "Vous recevez cet e-mail parce qu’une demande de devis a été envoyée avec cette adresse sur le site de Spark. Si ce n’est pas vous, ignorez simplement ce message."
  },
  en: {
    subject: "Spark has received your request ({code})",
    hello: "Hello {name},",
    p1: "Thank you for your trust! We have received your project and our team is now preparing your personalised quote.",
    codeL: "Your tracking code",
    p2: "Keep this code: it lets you follow the progress of your request. For any question, or to add details, message us directly on WhatsApp.",
    btn: "Continue on WhatsApp",
    track: "Track my request",
    wa: "Hello Spark, I am writing to follow up on my request {code}.",
    needL: "Requested service",
    sign: "The Spark team",
    foot: "You are receiving this email because a quote request was sent with this address on the Spark website. If it was not you, simply ignore this message."
  },
  es: {
    subject: "Spark ha recibido tu solicitud ({code})",
    hello: "Hola {name}:",
    p1: "¡Gracias por tu confianza! Hemos recibido tu proyecto y nuestro equipo ya está preparando tu presupuesto personalizado.",
    codeL: "Tu código de seguimiento",
    p2: "Guarda este código: te permite seguir el avance de tu solicitud. Para cualquier pregunta, o para añadir detalles, escríbenos directamente por WhatsApp.",
    btn: "Continuar en WhatsApp",
    track: "Seguir mi solicitud",
    wa: "Hola Spark, les escribo para seguir el avance de mi solicitud {code}.",
    needL: "Servicio solicitado",
    sign: "El equipo de Spark",
    foot: "Recibes este correo porque se envió una solicitud de presupuesto con esta dirección en el sitio de Spark. Si no fuiste tú, ignora este mensaje."
  },
  pt: {
    subject: "A Spark recebeu o seu pedido ({code})",
    hello: "Olá {name},",
    p1: "Obrigado pela sua confiança! Recebemos o seu projeto e a nossa equipa já está a preparar o seu orçamento personalizado.",
    codeL: "O seu código de acompanhamento",
    p2: "Guarde este código: permite-lhe acompanhar o andamento do seu pedido. Para qualquer questão, ou para acrescentar detalhes, escreva-nos diretamente no WhatsApp.",
    btn: "Continuar no WhatsApp",
    track: "Acompanhar o meu pedido",
    wa: "Olá Spark, escrevo para acompanhar o andamento do meu pedido {code}.",
    needL: "Serviço pedido",
    sign: "A equipa Spark",
    foot: "Recebe este e-mail porque foi enviado um pedido de orçamento com este endereço no site da Spark. Se não foi você, ignore esta mensagem."
  },
  sw: {
    subject: "Spark imepokea ombi lako ({code})",
    hello: "Habari {name},",
    p1: "Asante kwa kutuamini! Tumepokea mradi wako na timu yetu inaandaa sasa makadirio yako maalum.",
    codeL: "Namba yako ya ufuatiliaji",
    p2: "Hifadhi namba hii: inakuwezesha kufuatilia maendeleo ya ombi lako. Kwa swali lolote, au kuongeza maelezo, tuandikie moja kwa moja kwenye WhatsApp.",
    btn: "Endelea kwenye WhatsApp",
    track: "Fuatilia ombi langu",
    wa: "Habari Spark, nawaandikia kufuatilia ombi langu {code}.",
    needL: "Huduma iliyoombwa",
    sign: "Timu ya Spark",
    foot: "Unapokea barua pepe hii kwa sababu ombi la makadirio lilitumwa kwa anwani hii kwenye tovuti ya Spark. Ikiwa si wewe, puuza ujumbe huu."
  },
  ln: {
    subject: "Spark ezwi bosenga na yo ({code})",
    hello: "Mbote {name},",
    p1: "Matondi mpo na elikya na yo! Tozwi projet na yo mpe ekipe na biso ebandi kobongisa devis na yo.",
    codeL: "Code na yo ya kolanda",
    p2: "Bomba code oyo: ekosalisa yo olanda ndenge bosenga na yo ezali kokende. Soki ozali na motuna, to olingi kobakisa makambo, tokomela na WhatsApp.",
    btn: "Kokoba na WhatsApp",
    track: "Kolanda bosenga na ngai",
    wa: "Mbote Spark, nakomeli bino mpo na kolanda bosenga na ngai {code}.",
    needL: "Mosala osengi",
    sign: "Ekipe ya Spark",
    foot: "Ozwi e-mail oyo mpo bosenga ya devis etindamaki na adresse oyo na site ya Spark. Soki ezali yo te, tika message oyo."
  }
};

/* ------------------------------ outils ------------------------------ */
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => (v[k] == null ? "" : v[k]));
const clean = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");

function sbHeaders(key) {
  const h = { apikey: key, "Content-Type": "application/json" };
  if (!/^sb_/.test(key)) h.Authorization = "Bearer " + key;   // ancienne clé service_role (JWT)
  return h;
}

function isPublicKey(key) {
  if (/^sb_publishable_/.test(key)) return true;
  const parts = key.split(".");
  if (parts.length === 3) {
    try { return JSON.parse(Buffer.from(parts[1], "base64").toString("utf8")).role === "anon"; } catch (_) { /* clé illisible */ }
  }
  return false;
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

function buildEmail(t, v) {
  const btn = v.waUrl
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px;"><tr>
          <td style="background:#25D366;border-radius:999px;">
            <a href="${esc(v.waUrl)}" style="display:inline-block;padding:14px 28px;font-size:15px;font-weight:bold;color:#FFFFFF;text-decoration:none;">${esc(t.btn)}</a>
          </td></tr></table>`
    : "";
  const track = v.trackUrl
    ? `<p style="margin:0 0 24px;font-size:14px;line-height:1.6;"><a href="${esc(v.trackUrl)}" style="color:#111111;font-weight:bold;text-decoration:underline;">${esc(t.track)} →</a></p>`
    : "";
  const need = v.need ? `<p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#555555;">${esc(t.needL)} : <b style="color:#111111;">${esc(v.need)}</b></p>` : "";
  const html = `<!DOCTYPE html>
<html lang="${esc(v.lang)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(v.subject)}</title></head>
<body style="margin:0;padding:0;background:#F5F5F2;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#F5F5F2;">
  <tr><td align="center" style="padding:32px 16px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;">
      <tr><td style="background:#111111;border-radius:20px 20px 0 0;padding:24px 32px;">
        <img src="${SITE_URL}/assets/img/logo-wide.png" width="139" height="50" alt="SPARK – Créer" style="display:block;border:0;">
      </td></tr>
      <tr><td style="background:#FFFFFF;border-radius:0 0 20px 20px;padding:32px;font-family:Arial,Helvetica,sans-serif;color:#111111;">
        <p style="margin:0 0 12px;font-size:16px;line-height:1.6;">${esc(fill(t.hello, { name: v.name }))}</p>
        <p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:#333333;">${esc(t.p1)}</p>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px;"><tr>
          <td style="background:#FFC928;border-radius:14px;padding:18px 20px;text-align:center;">
            <p style="margin:0 0 4px;font-size:12px;letter-spacing:1px;text-transform:uppercase;color:#111111;">${esc(t.codeL)}</p>
            <p style="margin:0;font-size:26px;font-weight:bold;letter-spacing:2px;color:#111111;font-family:'Courier New',Courier,monospace;">${esc(v.code)}</p>
          </td></tr></table>
        ${need}
        <p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:#333333;">${esc(t.p2)}</p>
        ${btn}
        ${track}
        <p style="margin:0;font-size:15px;line-height:1.6;color:#111111;">${esc(t.sign)}</p>
      </td></tr>
      <tr><td style="padding:20px 32px 0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.5;color:#777777;text-align:center;">${esc(t.foot)}</td></tr>
    </table>
  </td></tr>
</table>
</body></html>`;
  const text = [fill(t.hello, { name: v.name }), "", t.p1, "", t.codeL + " : " + v.code, v.need ? t.needL + " : " + v.need : "", "", t.p2, v.waUrl ? t.btn + " : " + v.waUrl : "", v.trackUrl ? t.track + " : " + v.trackUrl : "", "", t.sign, "", t.foot]
    .filter((l, i, a) => !(l === "" && a[i - 1] === "")).join("\n");
  return { html, text };
}

async function sendEmail(t, v) {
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
      tags: ["devis-accuse-reception"]
    })
  });
  if (!r.ok) throw new Error("Brevo HTTP " + r.status + " " + (await r.text()).slice(0, 300));
}

/* ------------------------------ point d’entrée ------------------------------ */
module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).json({ error: "method_not_allowed" }); }

  const sbUrl = (process.env.SUPABASE_URL || DEFAULT_SUPABASE_URL).replace(/\/+$/, "");
  const sbKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!sbKey) { console.error("[demande] SUPABASE_SECRET_KEY manquante"); return res.status(503).json({ error: "not_configured" }); }
  if (isPublicKey(sbKey)) {
    // Clé publique (sb_publishable_… ou anon) à la place de la clé secrète : le
    // site enregistre alors la demande directement dans Supabase (sans code ni e-mail).
    console.error("[demande] SUPABASE_SECRET_KEY contient la clé publique : mettez la clé secrète sb_secret_… dans Vercel");
    return res.status(503).json({ error: "not_configured" });
  }

  let b = req.body;
  if (typeof b === "string") { try { b = JSON.parse(b); } catch (_) { b = null; } }
  if (!b || typeof b !== "object") return res.status(400).json({ error: "bad_request" });
  if (clean(b.website, 200)) return res.status(200).json({ ok: true, code: null });   // champ piège anti-robots

  const row = {
    kind: "quote",
    name: clean(b.name, 200),
    email: clean(b.email, 200).toLowerCase(),
    organisation: clean(b.organisation, 200) || null,
    need: clean(b.need, 200) || null,
    message: clean(b.message, 5000),
    lang: LANGS.includes(b.lang) ? b.lang : "fr",
    page: clean(b.page, 30) || null
  };
  if (!row.name || !row.message || !EMAIL_RE.test(row.email)) return res.status(400).json({ error: "invalid_fields" });

  try {
    // Limite simple contre les abus : quelques demandes par adresse et par heure.
    const since = new Date(Date.now() - 3600 * 1000).toISOString();
    const q = await fetch(sbUrl + "/rest/v1/contact_requests?select=id&kind=eq.quote&email=eq." + encodeURIComponent(row.email) + "&created_at=gte." + encodeURIComponent(since), { headers: sbHeaders(sbKey) });
    if (q.ok && (await q.json()).length >= MAX_PER_HOUR) return res.status(429).json({ error: "too_many_requests" });

    // Enregistrement : la base génère le code de suivi (déclencheur contact_requests_code).
    let saved = null;
    let select = "id,code";
    for (let attempt = 0; attempt < 4 && !saved; attempt++) {
      const r = await fetch(sbUrl + "/rest/v1/contact_requests?select=" + select, {
        method: "POST",
        headers: Object.assign(sbHeaders(sbKey), { Prefer: "return=representation" }),
        body: JSON.stringify(row)
      });
      if (r.ok) { saved = (await r.json())[0]; break; }
      const errText = await r.text();
      if (r.status === 409) continue;   // collision de code très improbable : on réessaie
      // Colonne « code » absente (supabase/code-suivi.sql pas encore exécuté) :
      // on enregistre quand même la demande, sans code de suivi.
      if (select !== "id" && /42703|PGRST204|code/.test(errText) && r.status === 400) {
        console.error("[demande] colonne code absente : exécutez supabase/code-suivi.sql");
        select = "id";
        continue;
      }
      throw new Error("Supabase HTTP " + r.status + " " + errText.slice(0, 300));
    }
    if (!saved) throw new Error("Enregistrement impossible");
    if (!saved.code) {   // demande bien enregistrée, mais la base n’a pas encore le déclencheur
      console.error("[demande] code de suivi absent : exécutez supabase/code-suivi.sql");
      return res.status(200).json({ ok: true, code: null, emailSent: false, whatsapp: null });
    }

    // E-mail d’accusé de réception (la demande reste enregistrée même s’il échoue).
    let emailSent = false;
    let emailError = null;   // raison courte, sans détail sensible, pour le diagnostic
    const t = TXT[row.lang] || TXT.fr;
    const wa = await whatsappNumber(sbUrl, sbKey);
    const waText = fill(t.wa, { code: saved.code });
    const waUrl = wa ? "https://wa.me/" + wa + "?text=" + encodeURIComponent(waText) : "";
    if (process.env.BREVO_API_KEY && process.env.BREVO_SENDER_EMAIL) {
      try {
        await sendEmail(t, { lang: row.lang, name: row.name.slice(0, 80), email: row.email, need: row.need, code: saved.code, waUrl, trackUrl: SITE_URL + "/suivi.html?code=" + encodeURIComponent(saved.code) + "&lang=" + row.lang, subject: fill(t.subject, { code: saved.code }) });
        emailSent = true;
      } catch (e) {
        console.error("[demande] envoi Brevo impossible :", e.message);
        const m = /Brevo HTTP (\d+)/.exec(e.message);
        emailError = m ? "brevo_" + m[1] : "brevo_network";
      }
    } else {
      console.error("[demande] BREVO_API_KEY ou BREVO_SENDER_EMAIL manquante : e-mail non envoyé");
      emailError = !process.env.BREVO_API_KEY ? "missing_brevo_api_key" : "missing_brevo_sender_email";
    }

    return res.status(200).json({ ok: true, code: saved.code, emailSent, emailError, whatsapp: waUrl || null });
  } catch (e) {
    console.error("[demande]", e.message);
    return res.status(500).json({ error: "server_error" });
  }
};
