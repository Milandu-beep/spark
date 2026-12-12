/* =====================================================================
   SPARK – CRÉER · Application du site public (JavaScript natif)
   ---------------------------------------------------------------------
   Chaque page HTML contient <body data-page="..."> et un conteneur #app.
   Ce script :
     1. choisit la langue (?lang=, puis choix mémorisé, puis défaut) ;
     2. charge le contenu (Supabase, mode démo local, ou js/content.js) ;
     3. affiche en-tête, page, appel à l’action et pied de page ;
     4. gère les interactions (filtres, fiches, FAQ, formulaires, menu).
   Les textes fixes viennent de js/i18n.js ; les contenus pilotés par
   l’admin (produits, réalisations, services, coordonnées) de la couche
   de données (js/store.js).
   ===================================================================== */
(function () {
  "use strict";

  /* Lien « mot de passe oublié » arrivé sur le site public : on le relaie à l’espace équipe. */
  if (/(access_token|error_code)=/.test(location.hash) && /type=recovery|error_code=/.test(location.hash)) {
    location.replace("admin/" + location.hash);
    return;
  }

  var C = window.SPARK_CONFIG;
  var I18N = window.SPARK_I18N;
  var LANGS = window.SPARK_LANGS;
  var PAGE = document.body.getAttribute("data-page") || "home";
  var APP = document.getElementById("app");

  var PAGES = [["home", "index.html"], ["services", "services.html"], ["products", "produits.html"], ["about", "a-propos.html"], ["work", "realisations.html"], ["contact", "contact.html"]];
  var THEMES = [
    { bg: "#151515", paper: "#262626", ink: "#3A3A3A", acc: "#FFC928" },
    { bg: "#E7E7E1", paper: "#FFFFFF", ink: "#D3D3CC", acc: "#111111" },
    { bg: "#FFC928", paper: "#111111", ink: "#3A3A3A", acc: "#F5F5F2" }
  ];
  /* Messages d’envoi réel (mode Supabase) et d’erreur. */
  var SEND_TXT = {
    fr: { ok: "Merci ! Votre demande a bien été transmise à l’équipe Spark. Nous revenons vers vous rapidement.", err: "L’envoi a échoué. Vérifiez votre connexion et réessayez.", codeL: "Votre code de suivi", codeB: "Un e-mail de confirmation vous a été envoyé avec ce code. Notez-le : il vous permet de suivre votre demande.", waBtn: "Poursuivre sur WhatsApp", waMsg: "Bonjour Spark, je vous écris pour suivre le parcours de ma demande {code}.", many: "Vous avez déjà envoyé plusieurs demandes récemment. Réessayez dans une heure ou écrivez-nous sur WhatsApp." },
    en: { ok: "Thank you! Your request has been sent to the Spark team. We will get back to you shortly.", err: "Sending failed. Check your connection and try again.", codeL: "Your tracking code", codeB: "A confirmation email with this code has been sent to you. Keep it: it lets you follow your request.", waBtn: "Continue on WhatsApp", waMsg: "Hello Spark, I am writing to follow up on my request {code}.", many: "You have already sent several requests recently. Try again in an hour or message us on WhatsApp." },
    es: { ok: "¡Gracias! Tu solicitud se ha enviado al equipo de Spark. Te responderemos pronto.", err: "El envío ha fallado. Comprueba tu conexión e inténtalo de nuevo.", codeL: "Tu código de seguimiento", codeB: "Te hemos enviado un correo de confirmación con este código. Guárdalo: te permite seguir tu solicitud.", waBtn: "Continuar en WhatsApp", waMsg: "Hola Spark, les escribo para seguir el avance de mi solicitud {code}.", many: "Ya has enviado varias solicitudes recientemente. Inténtalo de nuevo en una hora o escríbenos por WhatsApp." },
    sw: { ok: "Asante! Ombi lako limetumwa kwa timu ya Spark. Tutakujibu hivi karibuni.", err: "Utumaji umeshindikana. Angalia mtandao wako na ujaribu tena.", codeL: "Namba yako ya ufuatiliaji", codeB: "Tumekutumia barua pepe ya uthibitisho yenye namba hii. Ihifadhi: inakuwezesha kufuatilia ombi lako.", waBtn: "Endelea kwenye WhatsApp", waMsg: "Habari Spark, nawaandikia kufuatilia ombi langu {code}.", many: "Umeshatuma maombi kadhaa hivi karibuni. Jaribu tena baada ya saa moja au tuandikie kwenye WhatsApp." },
    pt: { ok: "Obrigado! O seu pedido foi enviado à equipa Spark. Responderemos em breve.", err: "O envio falhou. Verifique a sua ligação e tente novamente.", codeL: "O seu código de acompanhamento", codeB: "Enviámos-lhe um e-mail de confirmação com este código. Guarde-o: permite-lhe acompanhar o seu pedido.", waBtn: "Continuar no WhatsApp", waMsg: "Olá Spark, escrevo para acompanhar o andamento do meu pedido {code}.", many: "Já enviou vários pedidos recentemente. Tente novamente dentro de uma hora ou escreva-nos no WhatsApp." },
    ln: { ok: "Matondi! Bosenga na yo etindami epai ya ekipe ya Spark. Tokozongisela yo eyano noki.", err: "Kotinda esimbi te. Tala internet na yo mpe meka lisusu.", codeL: "Code na yo ya kolanda", codeB: "Totindeli yo e-mail ya kondimisa na code oyo. Bomba yango: ekosalisa yo olanda bosenga na yo.", waBtn: "Kokoba na WhatsApp", waMsg: "Mbote Spark, nakomeli bino mpo na kolanda bosenga na ngai {code}.", many: "Otindi deja ba bosenga ebele mwa ntango oyo. Meka lisusu nsima ya ngonga moko to tokomela na WhatsApp." }
  };




  /* Page « Suivre ma demande » et bouton « Copier le code ». */
  var TRK = {
    fr: { nav: "Suivre ma demande", k: "Suivi", title: "Suivre ma demande", lead: "Entrez le code de suivi reçu par e-mail et l’adresse e-mail utilisée pour votre demande de devis.", code: "Code de suivi", codePh: "SPARK-2612-AB", email: "Adresse e-mail", go: "Voir l’état de ma demande", copy: "Copier le code", copied: "Code copié", notFound: "Aucune demande ne correspond à ce code et à cette adresse e-mail. Vérifiez-les et réessayez.", many: "Trop d’essais. Réessayez dans une heure ou écrivez-nous sur WhatsApp.", err: "La recherche a échoué. Vérifiez votre connexion et réessayez.", demo: "Le suivi en ligne n’est pas disponible sur cette version du site.", st: { new: "Reçue", review: "En étude", done: "Traitée" }, stB: { new: "Votre demande est bien arrivée. Notre équipe va l’étudier très vite.", review: "Notre équipe étudie votre projet et prépare votre devis.", done: "Votre demande est traitée. Retrouvez notre réponse ci-dessous." }, sent: "Envoyée le", need: "Besoin", replyT: "Réponse de l’équipe Spark", repliedAt: "Réponse du", waBtn: "Poursuivre sur WhatsApp", waMsg: "Bonjour Spark, je vous écris au sujet de ma demande {code}.", other: "Suivre une autre demande", cta: "Vous avez déjà un code ?" },
    en: { nav: "Track my request", k: "Tracking", title: "Track my request", lead: "Enter the tracking code you received by email and the email address used for your quote request.", code: "Tracking code", codePh: "SPARK-2612-AB", email: "Email address", go: "See my request status", copy: "Copy code", copied: "Code copied", notFound: "No request matches this code and email address. Check them and try again.", many: "Too many attempts. Try again in an hour or message us on WhatsApp.", err: "The search failed. Check your connection and try again.", demo: "Online tracking is not available on this version of the site.", st: { new: "Received", review: "Under review", done: "Completed" }, stB: { new: "Your request has arrived. Our team will review it very soon.", review: "Our team is reviewing your project and preparing your quote.", done: "Your request has been handled. See our reply below." }, sent: "Sent on", need: "Need", replyT: "Reply from the Spark team", repliedAt: "Reply of", waBtn: "Continue on WhatsApp", waMsg: "Hello Spark, I am writing about my request {code}.", other: "Track another request", cta: "Already have a code?" },
    es: { nav: "Seguir mi solicitud", k: "Seguimiento", title: "Seguir mi solicitud", lead: "Introduce el código de seguimiento recibido por correo y la dirección de correo usada en tu solicitud de presupuesto.", code: "Código de seguimiento", codePh: "SPARK-2612-AB", email: "Correo electrónico", go: "Ver el estado de mi solicitud", copy: "Copiar el código", copied: "Código copiado", notFound: "Ninguna solicitud coincide con este código y este correo. Compruébalos e inténtalo de nuevo.", many: "Demasiados intentos. Inténtalo de nuevo en una hora o escríbenos por WhatsApp.", err: "La búsqueda ha fallado. Comprueba tu conexión e inténtalo de nuevo.", demo: "El seguimiento en línea no está disponible en esta versión del sitio.", st: { new: "Recibida", review: "En estudio", done: "Atendida" }, stB: { new: "Tu solicitud ha llegado. Nuestro equipo la estudiará muy pronto.", review: "Nuestro equipo estudia tu proyecto y prepara tu presupuesto.", done: "Tu solicitud ha sido atendida. Consulta nuestra respuesta abajo." }, sent: "Enviada el", need: "Necesidad", replyT: "Respuesta del equipo de Spark", repliedAt: "Respuesta del", waBtn: "Continuar en WhatsApp", waMsg: "Hola Spark, les escribo sobre mi solicitud {code}.", other: "Seguir otra solicitud", cta: "¿Ya tienes un código?" },
    sw: { nav: "Fuatilia ombi langu", k: "Ufuatiliaji", title: "Fuatilia ombi langu", lead: "Weka namba ya ufuatiliaji uliyopokea kwa barua pepe na anwani ya barua pepe uliyotumia kwa ombi lako la makadirio.", code: "Namba ya ufuatiliaji", codePh: "SPARK-2612-AB", email: "Barua pepe", go: "Ona hali ya ombi langu", copy: "Nakili namba", copied: "Namba imenakiliwa", notFound: "Hakuna ombi linalolingana na namba hii na barua pepe hii. Zihakiki na ujaribu tena.", many: "Majaribio mengi mno. Jaribu tena baada ya saa moja au tuandikie kwenye WhatsApp.", err: "Utafutaji umeshindikana. Angalia mtandao wako na ujaribu tena.", demo: "Ufuatiliaji mtandaoni haupatikani kwenye toleo hili la tovuti.", st: { new: "Limepokelewa", review: "Linachunguzwa", done: "Limeshughulikiwa" }, stB: { new: "Ombi lako limefika. Timu yetu italichunguza hivi karibuni.", review: "Timu yetu inachunguza mradi wako na kuandaa makadirio yako.", done: "Ombi lako limeshughulikiwa. Tazama jibu letu hapa chini." }, sent: "Lilitumwa tarehe", need: "Hitaji", replyT: "Jibu la timu ya Spark", repliedAt: "Jibu la", waBtn: "Endelea kwenye WhatsApp", waMsg: "Habari Spark, nawaandikia kuhusu ombi langu {code}.", other: "Fuatilia ombi jingine", cta: "Una namba tayari?" },
    pt: { nav: "Acompanhar o meu pedido", k: "Acompanhamento", title: "Acompanhar o meu pedido", lead: "Introduza o código de acompanhamento recebido por e-mail e o endereço de e-mail usado no seu pedido de orçamento.", code: "Código de acompanhamento", codePh: "SPARK-2612-AB", email: "Endereço de e-mail", go: "Ver o estado do meu pedido", copy: "Copiar o código", copied: "Código copiado", notFound: "Nenhum pedido corresponde a este código e a este e-mail. Verifique-os e tente novamente.", many: "Demasiadas tentativas. Tente novamente dentro de uma hora ou escreva-nos no WhatsApp.", err: "A pesquisa falhou. Verifique a sua ligação e tente novamente.", demo: "O acompanhamento online não está disponível nesta versão do site.", st: { new: "Recebido", review: "Em análise", done: "Concluído" }, stB: { new: "O seu pedido chegou. A nossa equipa vai analisá-lo muito em breve.", review: "A nossa equipa está a analisar o seu projeto e a preparar o seu orçamento.", done: "O seu pedido foi tratado. Veja a nossa resposta abaixo." }, sent: "Enviado em", need: "Necessidade", replyT: "Resposta da equipa Spark", repliedAt: "Resposta de", waBtn: "Continuar no WhatsApp", waMsg: "Olá Spark, escrevo sobre o meu pedido {code}.", other: "Acompanhar outro pedido", cta: "Já tem um código?" },
    ln: { nav: "Kolanda bosenga na ngai", k: "Kolanda", title: "Kolanda bosenga na ngai", lead: "Koma code ya kolanda oyo ozwaki na e-mail mpe adresse e-mail oyo osalelaki mpo na bosenga ya devis.", code: "Code ya kolanda", codePh: "SPARK-2612-AB", email: "Adresse e-mail", go: "Kotala ndenge bosenga na ngai ezali", copy: "Kokopia code", copied: "Code ekopiami", notFound: "Bosenga moko te ekokani na code oyo mpe e-mail oyo. Tala yango malamu mpe meka lisusu.", many: "Bomeki mingi koleka. Meka lisusu nsima ya ngonga moko to tokomela na WhatsApp.", err: "Koluka esimbi te. Tala internet na yo mpe meka lisusu.", demo: "Kolanda na internet ezali te na version oyo ya site.", st: { new: "Ezwami", review: "Bazali kotala yango", done: "Esilisami" }, stB: { new: "Bosenga na yo ekomi. Ekipe na biso ekotala yango noki.", review: "Ekipe na biso ezali kotala projet na yo mpe kobongisa devis na yo.", done: "Bosenga na yo esilisami. Tala eyano na biso awa na nse." }, sent: "Etindamaki na", need: "Bosenga", replyT: "Eyano ya ekipe ya Spark", repliedAt: "Eyano ya", waBtn: "Kokoba na WhatsApp", waMsg: "Mbote Spark, nakomeli bino mpo na bosenga na ngai {code}.", other: "Kolanda bosenga mosusu", cta: "Ozali na code deja?" }
  };
  function TR() { return TRK[S.lang] || TRK.fr; }


  /* Textes de l’accueil « bento » (v5). */
  var BENTO = {
    fr: { h1a: "On transforme vos idées en", h1b: "outils qui rapportent.", lead: "Sites web, applications et outils sur mesure, conçus à Kinshasa pour l’Afrique et le monde.", start: "Démarrer mon projet", seeWork: "Voir nos réalisations", fast: "Le plus rapide", waT: "Écrivez-nous sur WhatsApp", waB: "Une vraie personne vous répond, sans formulaire.", waMsg: "Bonjour Spark, j’ai un projet :", quoteT: "Devis gratuit", quoteB: "Décrivez votre besoin, nous revenons vers vous rapidement.", svcK: "Service", more: "Toutes nos prestations", moreN: "{n} autres services", workT: "Nos réalisations", seeAll: "Tout voir", prodB: "Nos propres applications", yourT: "Votre projet ici ?", yourB: "Parlons-en, c’est gratuit.", howT: "Comment ça marche", ctaT: "Une idée ? Parlons-en.", ctaB: "Devis gratuit et sans engagement.", quote: "Demander un devis", visit: "Voir le projet" },
    en: { h1a: "We turn your ideas into", h1b: "tools that pay off.", lead: "Websites, apps and custom tools, built in Kinshasa for Africa and the world.", start: "Start my project", seeWork: "See our work", fast: "Fastest", waT: "Message us on WhatsApp", waB: "A real person answers, no form needed.", waMsg: "Hello Spark, I have a project:", quoteT: "Free quote", quoteB: "Describe your need and we will get back to you quickly.", svcK: "Service", more: "All our services", moreN: "{n} more services", workT: "Our work", seeAll: "See all", prodB: "Our own apps", yourT: "Your project here?", yourB: "Let’s talk, it’s free.", howT: "How it works", ctaT: "Got an idea? Let’s talk.", ctaB: "Free quote, no commitment.", quote: "Get a quote", visit: "View project" },
    es: { h1a: "Convertimos tus ideas en", h1b: "herramientas rentables.", lead: "Sitios web, aplicaciones y herramientas a medida, creados en Kinshasa para África y el mundo.", start: "Empezar mi proyecto", seeWork: "Ver nuestros proyectos", fast: "Lo más rápido", waT: "Escríbenos por WhatsApp", waB: "Te responde una persona real, sin formularios.", waMsg: "Hola Spark, tengo un proyecto:", quoteT: "Presupuesto gratis", quoteB: "Describe tu necesidad y te responderemos pronto.", svcK: "Servicio", more: "Todos nuestros servicios", moreN: "{n} servicios más", workT: "Nuestros proyectos", seeAll: "Ver todo", prodB: "Nuestras propias apps", yourT: "¿Tu proyecto aquí?", yourB: "Hablemos, es gratis.", howT: "Cómo funciona", ctaT: "¿Una idea? Hablemos.", ctaB: "Presupuesto gratis y sin compromiso.", quote: "Pedir presupuesto", visit: "Ver el proyecto" },
    sw: { h1a: "Tunageuza mawazo yako kuwa", h1b: "zana zenye faida.", lead: "Tovuti, programu na zana maalum, zilizotengenezwa Kinshasa kwa Afrika na dunia.", start: "Anzisha mradi wangu", seeWork: "Tazama kazi zetu", fast: "Njia ya haraka", waT: "Tuandikie kwenye WhatsApp", waB: "Mtu halisi atakujibu, bila fomu.", waMsg: "Habari Spark, nina mradi:", quoteT: "Makadirio bure", quoteB: "Eleza hitaji lako, tutakujibu haraka.", svcK: "Huduma", more: "Huduma zetu zote", moreN: "Huduma {n} zaidi", workT: "Kazi zetu", seeAll: "Tazama zote", prodB: "Programu zetu wenyewe", yourT: "Mradi wako hapa?", yourB: "Tuongee, ni bure.", howT: "Inavyofanya kazi", ctaT: "Una wazo? Tuongee.", ctaB: "Makadirio bure, bila masharti.", quote: "Omba makadirio", visit: "Tazama mradi" },
    pt: { h1a: "Transformamos as suas ideias em", h1b: "ferramentas que rendem.", lead: "Sites, aplicações e ferramentas à medida, criados em Kinshasa para África e o mundo.", start: "Iniciar o meu projeto", seeWork: "Ver os nossos projetos", fast: "O mais rápido", waT: "Escreva-nos no WhatsApp", waB: "Responde-lhe uma pessoa real, sem formulários.", waMsg: "Olá Spark, tenho um projeto:", quoteT: "Orçamento grátis", quoteB: "Descreva a sua necessidade e respondemos rapidamente.", svcK: "Serviço", more: "Todos os nossos serviços", moreN: "Mais {n} serviços", workT: "Os nossos projetos", seeAll: "Ver tudo", prodB: "As nossas próprias apps", yourT: "O seu projeto aqui?", yourB: "Vamos conversar, é grátis.", howT: "Como funciona", ctaT: "Tem uma ideia? Vamos conversar.", ctaB: "Orçamento grátis e sem compromisso.", quote: "Pedir orçamento", visit: "Ver o projeto" },
    ln: { h1a: "Tobongolaka makanisi na yo na", h1b: "bisaleli oyo ezali kobimisa litomba.", lead: "Ba sites web, ba applications mpe bisaleli ya ndenge na yo, esalemi na Kinshasa mpo na Afrika mpe mokili mobimba.", start: "Kobanda projet na ngai", seeWork: "Tala misala na biso", fast: "Nzela ya noki", waT: "Tokomela na WhatsApp", waB: "Moto ya solo akozongisela yo, formulaire te.", waMsg: "Mbote Spark, nazali na projet:", quoteT: "Devis ofele", quoteB: "Limbola bosenga na yo, tokozongisela yo noki.", svcK: "Mosala", more: "Misala na biso nyonso", moreN: "Misala {n} mosusu", workT: "Misala na biso", seeAll: "Tala nyonso", prodB: "Ba applications na biso moko", yourT: "Projet na yo awa?", yourB: "Tosolola, ezali ofele.", howT: "Ndenge esalemaka", ctaT: "Ozali na likanisi? Tosolola.", ctaB: "Devis ofele, kondima eloko te.", quote: "Kosenga devis", visit: "Tala projet" }
  };
  function B() { return BENTO[S.lang] || BENTO.fr; }
  var WA_IC = '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.5 14.4c-.3-.1-1.7-.8-2-.9-.3-.1-.5-.1-.7.1-.2.3-.8.9-.9 1.1-.2.2-.3.2-.6.1-.3-.1-1.2-.5-2.3-1.4-.9-.8-1.4-1.7-1.6-2-.2-.3 0-.5.1-.6l.4-.5c.1-.2.2-.3.3-.5.1-.2 0-.4 0-.5l-.9-2.2c-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4-.3.3-1 1-1 2.4s1 2.8 1.2 3c.1.2 2 3.1 4.9 4.3 2.4 1 2.9.8 3.4.7.5-.1 1.7-.7 2-1.4.2-.7.2-1.2.2-1.4-.1-.1-.3-.2-.6-.3zM12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2z"/></svg>';
  var ARR = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M8 7h9v9"/></svg>';
  function waLink() {
    var n = String(S.content.settings.whatsapp || "").replace(/\D/g, "");
    return n ? "https://wa.me/" + n + "?text=" + encodeURIComponent(B().waMsg) : "";
  }

  var S = {
    lang: initLang(),
    content: window.SparkStore.normalize(null),
    source: "default",
    pcat: "all", product: null,
    wcat: "all", project: null,
    sent: { quote: false, contact: false },
    quoteRes: null,  // { code, emailSent, whatsapp } renvoyé par /api/demande
    track: { busy: false, res: null, err: "" }   // page « Suivre ma demande »
  };

  /* ---------------------------- utilitaires ---------------------------- */
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  /* N’accepte que des adresses d’images ou de liens sûres (pas de javascript:). */
  /* Lien externe saisi dans l’admin (site, App Store, Google Play…) : complète « https:// » si absent. */
  function extUrl(u) {
    u = String(u || "").trim();
    if (!u) return "";
    if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) u = "https://" + u.replace(/^\/+/, "");
    return /^https?:\/\//i.test(u) ? u : "";
  }
  /* Boutons de liens d’un produit ou d’une réalisation (site, App Store, Google Play). */
  var LINK_IC = {
    url: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"/></svg>',
    appStore: '<img src="https://cdn.simpleicons.org/apple/FFFFFF" alt="" width="18" height="18" loading="lazy">',
    playStore: '<img src="https://cdn.simpleicons.org/googleplay/FFFFFF" alt="" width="18" height="18" loading="lazy">'
  };
  function linkBtns(p, mainLabel) {
    var out = [["url", mainLabel], ["appStore", "App Store"], ["playStore", "Google Play"]].map(function (k) {
      var u = extUrl(p[k[0]]);
      return u ? '<a class="olink olink--' + k[0] + '" href="' + esc(u) + '" target="_blank" rel="noopener noreferrer">' + LINK_IC[k[0]] + "<span>" + esc(k[1]) + "</span></a>" : "";
    }).join("");
    return out ? '<div class="olinks">' + out + "</div>" : "";
  }
  function safeUrl(u) {
    u = String(u || "").trim();
    if (!u) return "";
    if (/^(https?:\/\/|data:image\/(png|jpe?g|webp|gif);|\/|\.{0,2}\/|assets\/|mailto:|tel:)/i.test(u)) return u;
    if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) return u;
    return "";
  }
  function pad2(n) { return (n < 10 ? "0" : "") + n; }
  function T() { return I18N[S.lang] || I18N[C.defaultLang] || I18N.fr; }
  function filled(v) { return v != null && v !== "" && !(Array.isArray(v) && !v.length); }
  /* Textes d’un élément dans la langue active ; chaque champ vide retombe sur la langue par défaut puis le français. */
  function L(map) {
    var out = {};
    if (!map) return out;
    [map.fr, map[C.defaultLang], map[S.lang]].forEach(function (m) {
      if (m) Object.keys(m).forEach(function (k) { if (filled(m[k])) out[k] = m[k]; });
    });
    return out;
  }
  function txt(map) {
    if (typeof map === "string") return map;
    if (!map) return "";
    return [map[S.lang], map[C.defaultLang], map.fr].filter(filled)[0] || "";
  }

  function initLang() {
    var q = new URLSearchParams(location.search).get("lang");
    if (q && I18N[q]) { try { localStorage.setItem(C.langStorageKey, q); } catch (e) {} return q; }
    try { var s = localStorage.getItem(C.langStorageKey); if (s && I18N[s]) return s; } catch (e) {}
    return C.defaultLang;
  }

  var AR = ""; /* plus de flèche décorative sur les boutons (v4) */
  function CHK(color, size, w) { return '<svg width="' + (size || 16) + '" height="' + (size || 16) + '" viewBox="0 0 24 24" fill="none" stroke="' + color + '" stroke-width="' + (w || 2.6) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>'; }
  var GLOBE = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z"/></svg>';
  var CHEV = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
  var BURGER = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h10"/></svg>';
  var MOON = '<svg class="i-moon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
  var SUN = '<svg class="i-sun" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.5"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  var CLOSE = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
  var PLUS = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#111" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
  var INFO = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" style="flex:none;margin-top:1px"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16.5v.5"/></svg>';

  /* ------------------------- données visibles ------------------------- */
  function services() {
    return S.content.services.filter(function (s) { return s.visible !== false; }).map(function (s, i) {
      return Object.assign({}, s, L(s.i18n), { n: pad2(i + 1) });
    });
  }
  function products() {
    var t = T();
    return S.content.products.filter(function (p) { return p.visible !== false; }).map(function (p) {
      var x = L(p.i18n);
      return Object.assign({}, p, x, {
        ben: x.ben || [], feat: x.feat || [],
        catLabel: (t.prd.catsLong[p.cat] || p.cat), catShort: (t.prd.cats[p.cat] || p.cat)
      });
    });
  }
  function projects() {
    var t = T();
    return S.content.projects.filter(function (p) { return p.visible !== false; }).map(function (p) {
      return Object.assign({}, p, L(p.i18n), { catLabel: t.work.cats[p.cat] || p.cat });
    });
  }

  function faqs() {
    return (S.content.faq || []).filter(function (f) { return f.visible !== false; }).map(function (f) { return L(f.i18n); }).filter(function (f) { return f.q; });
  }
  function about() { return L(S.content.about && S.content.about.i18n); }
  function values() {
    return ((S.content.about && S.content.about.values) || []).filter(function (v) { return v.visible !== false; }).map(function (v) { return L(v.i18n); });
  }

  /* --------------------------- composants --------------------------- */
  function kicker(k) { return '<p class="kicker">' + esc(k) + "</p>"; }

  function ptile(p, cls) {
    var logo = safeUrl(p.logo);
    return '<div class="ptile ' + (cls || "") + '" style="background:' + esc(p.color || "#333") + '">' +
      (logo ? '<img src="' + esc(logo) + '" alt="" loading="lazy">' : esc(p.mono || (p.name || "?").slice(0, 2))) + "</div>";
  }

  function drawing(cat) {
    if (cat === "app") return '<div class="t-app"><div class="t-phone"><span class="t-l" style="width:36%;margin:0 auto 4px;height:5px"></span><span class="hd"></span><span class="t-l" style="height:12px"></span><span class="t-l" style="height:12px;width:80%"></span><span class="t-l" style="height:12px;width:60%"></span></div><div class="t-phone t-phone--s"><span class="t-l" style="width:36%;margin:0 auto 4px;height:5px"></span><span class="dz"></span><span class="pl"></span></div></div>';
    if (cat === "digit") return '<div class="t-dig"><div class="t-doc"><i></i><i style="width:80%"></i><i></i><i style="width:60%"></i><i style="width:75%"></i></div><svg width="30" height="16" viewBox="0 0 30 16" fill="none"><path d="M1 8h26M21 2l6 6-6 6" stroke="var(--acc)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg><div class="t-tab"><div><b></b><i></i></div><div><b></b><i></i></div><div><b class="o"></b><i style="flex:0 0 60%"></i></div></div></div>';
    if (cat === "auto") return '<div class="t-auto"><span class="nd"></span><span class="ln"></span><span class="nd c"></span><span class="ln"></span><span class="nd"><svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M21 12a9 9 0 1 1-3-6.7M21 3v6h-6" stroke="var(--acc)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></span><span class="ln"></span><span class="nd a">' + CHK("var(--acc)", 20) + "</span></div>";
    return '<div class="t-web"><div class="t-web__bar"><i></i><i></i><i></i></div><div class="t-web__b"><span class="t-a"></span><span class="t-l" style="width:85%"></span><span class="t-l" style="width:68%"></span><div class="t-3"><i></i><i></i><i></i></div></div></div>';
  }

  function thumb(p) {
    var th = THEMES[(p.theme | 0) % THEMES.length];
    var img = safeUrl(p.image);
    return '<div class="thumb" style="--bg:' + th.bg + ";--paper:" + th.paper + ";--ink:" + th.ink + ";--acc:" + th.acc + '">' +
      (img ? '<img src="' + esc(img) + '" alt="" loading="lazy">' : '<div aria-hidden="true" style="display:contents">' + drawing(p.cat) + "</div>") + "</div>";
  }

  /* Carte de réalisation complète : tout est visible sans ouvrir de fiche. */
  function workCard(p) {
    var t = T();
    var stack = String(p.stack || "").split(/[,·;\/]+/).map(function (x) { return x.trim(); }).filter(Boolean);
    return '<article class="wk card" id="' + esc(p.id) + '">' + thumb(p) +
      '<div class="wk__body"><p class="wk__meta"><span>' + esc(p.catLabel) + (p.s ? '</span><span>' + esc(p.s) : "") + "</span></p><h3>" + esc(p.t) + '</h3><p class="d">' + esc(p.d) + "</p>" +
      (stack.length ? '<ul class="stack" aria-label="' + esc(t.work.stack) + '">' + stack.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>" : "") +
      linkBtns(p, t.work.open) + "</div></article>";
  }

  function wFilters() {
    var t = T();
    return '<div class="chips" role="group" aria-label="' + esc(t.work.category) + '">' +
      ["all", "web", "app", "digit", "auto"].map(function (c) {
        return '<button type="button" class="chip" data-wcat="' + c + '" aria-pressed="' + (S.wcat === c) + '">' + esc(c === "all" ? t.work.all : t.work.cats[c]) + "</button>";
      }).join("") + "</div>";
  }

  function stepsList() {
    return '<ol class="steps">' + T().appr.steps.map(function (s, i) {
      return '<li><span class="n">' + pad2(i + 1) + "</span><h3>" + esc(s.t) + "</h3><p>" + esc(s.d) + "</p></li>";
    }).join("") + "</ol>";
  }

  function emptyBox() { return '<p class="empty">' + esc(T().ui.noItems) + "</p>"; }

  /* ----------------------------- en-tête ----------------------------- */
  function header() {
    var t = T(), st = S.content.settings;
    var cur = LANGS.filter(function (l) { return l.code === S.lang; })[0] || LANGS[0];
    var links = function (cls) {
      return PAGES.map(function (p) {
        return '<a class="' + cls + '" href="' + p[1] + '"' + (p[0] === PAGE ? ' aria-current="page"' : "") + ">" + esc(t.nav[p[0]]) + "</a>";
      }).join("");
    };
    return '<header class="hdr" id="hdr"><div class="wrap hdr__in">' +
      '<a class="hdr__logo" href="index.html" aria-label="SPARK – ' + esc(t.nav.home) + '"><img src="' + esc(safeUrl(st.logoIcon)) + '" alt="" width="40" height="40"><span>Spark</span></a>' +
      '<div class="hdr__sp"></div>' +
      '<nav class="nav" aria-label="' + esc(t.foot.nav) + '">' + links("nv") + "</nav>" +
      '<div class="lsel">' + GLOBE + "<span>" + esc(cur.short) + "</span>" + CHEV +
      '<select id="lang-select" aria-label="' + esc(t.nav.lang) + '">' +
      LANGS.map(function (l) { return '<option value="' + l.code + '"' + (l.code === S.lang ? " selected" : "") + ">" + esc(l.label) + "</option>"; }).join("") +
      "</select></div>" +
      '<button class="thm" id="theme-toggle" type="button" aria-label="' + (S.lang === "fr" ? "Mode sombre / clair" : "Dark / light mode") + '" title="' + (S.lang === "fr" ? "Mode sombre / clair" : "Dark / light mode") + '">' + MOON + SUN + "</button>" +
      '<a class="btn btn-y hdr__cta" href="contact.html">' + esc(t.nav.cta) + "</a>" +
      '<button class="burger" id="burger" type="button" aria-expanded="false" aria-controls="mnav" aria-label="' + esc(t.nav.open) + '">' + BURGER + "</button>" +
      '</div><div class="mnav" id="mnav"><nav aria-label="' + esc(t.foot.nav) + '">' + links("mnv") + '<a class="mnv" href="suivi.html"' + (PAGE === "track" ? ' aria-current="page"' : "") + ">" + esc(TR().nav) + '</a></nav><a class="btn btn-y" href="contact.html">' + esc(t.nav.cta) + "</a></div></header>";
  }

  /* ------------------------------ pages ------------------------------ */
  function pageHome() {
    var t = T(), b = B(), wa = waLink();
    var svcs = services(), projs = projects(), prods = products();

    var side = wa
      ? '<a class="b b--wa b--r2" href="' + esc(wa) + '" target="_blank" rel="noopener noreferrer"><p class="b__k">' + esc(b.fast) + '</p><div><h2 class="b__t">' + esc(b.waT) + '</h2><p class="b__p">' + esc(b.waB) + '</p></div><span class="b__ic">' + WA_IC + "</span></a>"
      : '<a class="b b--y b--r2" href="services.html#devis"><p class="b__k">' + esc(t.nav.cta) + '</p><div><h2 class="b__t">' + esc(b.quoteT) + '</h2><p class="b__p">' + esc(b.quoteB) + '</p></div><span class="b__arr">' + ARR + "</span></a>";

    var hero = '<section class="bsec bsec--top"><div class="wrap"><div class="bento">' +
      '<div class="b b--hero b--c3 b--r2"><span class="b__glow" aria-hidden="true"></span>' +
      "<h1>" + esc(b.h1a) + " <em>" + esc(b.h1b) + "</em></h1>" +
      '<p class="b__lead">' + esc(b.lead) + "</p>" +
      '<div class="btns"><a class="btn btn-y" href="services.html#devis">' + esc(b.start) + "</a>" +
      (projs.length ? '<a class="btn btn-o" href="realisations.html">' + esc(b.seeWork) + "</a>" : "") + "</div></div>" +
      side +
      svcs.slice(0, 3).map(function (s) {
        return '<a class="b b--svc" href="services.html#svc-' + encodeURIComponent(s.id) + '"><span class="b__arr">' + ARR + '</span><p class="b__k">' + esc(b.svcK) + '</p><h3 class="b__t">' + esc(s.t) + '</h3><p class="b__p">' + esc(s.d) + "</p></a>";
      }).join("") +
      '<a class="b b--y" href="services.html#prestations"><span class="b__arr">' + ARR + '</span><p class="b__big">+' + Math.max(svcs.length - 3, 0) + '</p><p class="b__p">' + esc(svcs.length > 3 ? b.moreN.replace("{n}", svcs.length - 3) : b.more) + "</p></a>" +
      "</div></div></section>";

    var work = "";
    if (projs.length) {
      var shown = projs.slice(0, 3);
      var tiles = shown.map(function (p, i) {
        var img = safeUrl(p.image), href = extUrl(p.url);
        var cls = "b b--prj " + (i === 0 ? "b--c2 b--r2" : "b--c2");
        var inner = (img ? '<img class="b__img" src="' + esc(img) + '" alt="" loading="lazy" onerror="this.remove()">' : '<div class="b__draw">' + thumb(p) + "</div>") +
          '<div class="b__cap"><p class="b__k">' + esc(p.catLabel) + (p.s ? " · " + esc(p.s) : "") + '</p><h3 class="b__t">' + esc(p.t) + "</h3></div>" + (href ? '<span class="b__arr">' + ARR + "</span>" : "");
        return href ? '<a class="' + cls + '" href="' + esc(href) + '" target="_blank" rel="noopener noreferrer" aria-label="' + esc(b.visit + " : " + p.t) + '">' + inner + "</a>"
          : '<a class="' + cls + '" href="realisations.html#' + encodeURIComponent(p.id) + '">' + inner + "</a>";
      });
      var free = shown.length === 1 ? 4 : shown.length === 2 ? 2 : 0;
      if (free >= 2) {
        tiles.push(prods.length
          ? '<a class="b b--dark" href="produits.html"><span class="b__arr">' + ARR + '</span><p class="b__k">Spark Products</p><h3 class="b__t">' + esc(b.prodB) + "</h3></a>"
          : '<a class="b b--dark" href="realisations.html"><span class="b__arr">' + ARR + '</span><p class="b__k">' + esc(t.work.title) + '</p><h3 class="b__t">' + esc(b.seeAll) + "</h3></a>");
        tiles.push('<a class="b b--y" href="services.html#devis"><span class="b__arr">' + ARR + '</span><h3 class="b__t">' + esc(b.yourT) + '</h3><p class="b__p">' + esc(b.yourB) + "</p></a>");
      }
      if (free === 4) tiles.push('<a class="b b--svc b--c2" href="services.html"><span class="b__arr">' + ARR + '</span><p class="b__k">' + esc(b.svcK) + '</p><h3 class="b__t">' + esc(b.more) + "</h3></a>");
      work = '<section class="bsec"><div class="wrap"><div class="bhead"><h2>' + esc(b.workT) + '</h2><a class="bhead__lnk" href="realisations.html">' + esc(b.seeAll) + " →</a></div>" +
        '<div class="bento bento--work">' + tiles.join("") + "</div></div></section>";
    }

    var prd = "";
    if (prods.length) {
      prd = '<section class="bsec"><div class="wrap"><div class="bhead"><h2>Spark Products</h2><a class="bhead__lnk" href="produits.html">' + esc(t.prd.all) + ' →</a></div><div class="bento">' +
        prods.slice(0, 4).map(function (p) {
          return '<a class="b b--svc" href="produits.html#' + encodeURIComponent(p.id) + '">' + ptile(p, "b__logo") + '<h3 class="b__t">' + esc(p.name) + '</h3><p class="b__p">' + esc(p.tag) + "</p></a>";
        }).join("") + "</div></div></section>";
    }

    var how = '<section class="bsec"><div class="wrap"><div class="bhead"><h2>' + esc(b.howT) + '</h2></div><div class="bento">' +
      t.appr.steps.map(function (st, i) {
        return '<div class="b b--step' + (i === t.appr.steps.length - 1 ? " b--y" : "") + '"><p class="b__num">' + pad2(i + 1) + '</p><h3 class="b__t">' + esc(st.t) + '</h3><p class="b__p">' + esc(st.d) + "</p></div>";
      }).join("") + "</div></div></section>";

    return hero + work + prd + how;
  }

  function phero(k, title, lead, extra, cls) {
    return '<section class="phero ' + (cls || "") + '"><div class="wrap phero__in"><div><p class="eyebrow">' + esc(k) + "</p><h1>" + esc(title) + "</h1>" + (lead ? '<p class="l">' + esc(lead) + "</p>" : "") + (extra || "") + "</div>" + "</div></section>";
  }

  function pageServices() {
    var t = T();
    var hero = phero(t.sp.k, t.sp.title, t.sp.lead, '<div class="btns"><a class="btn btn-y" href="#devis">' + esc(t.sp.b1) + '</a><a class="btn btn-o" href="#prestations">' + esc(t.sp.b2) + "</a></div>");
    var philo = '<section class="sec sec--off"><div class="wrap split"><div>' + kicker(t.sp.philoK) + '<h2 class="h2 h2--s">' + esc(t.sp.philoT) + '</h2></div><p class="body-l">' + esc(t.sp.philoB) + "</p></div></section>";
    var dom = '<section class="sec sec--white"><div class="wrap">' + kicker(t.sp.domK) + '<h2 class="h2 h2--s">' + esc(t.sp.domT) + '</h2><div class="grid g240 mt-l">' +
      t.sp.doms.map(function (d) { return '<div class="dom"><span class="bar"></span><h3>' + esc(d.t) + "</h3><p>" + esc(d.d) + "</p></div>"; }).join("") + "</div></div></section>";
    var det = '<section class="sec sec--off" id="prestations" style="scroll-margin-top:76px"><div class="wrap">' + kicker(t.sp.detK) + '<h2 class="h2 h2--s">' + esc(t.sp.detT) + '</h2><div class="grid g340 mt-l">' +
      services().map(function (s) {
        return '<article class="svc svc--detail" id="svc-' + esc(s.id) + '"><div class="svc__top"><span class="ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + esc(s.icon) + '"/></svg></span><h3>' + esc(s.t) + '</h3><span class="num">' + s.n + '</span></div><p class="d">' + esc(s.d) + '</p><p class="x">' + esc(s.x) + '</p><a class="lnk" href="#devis">' + esc(t.sp.b1) + AR + "</a></article>";
      }).join("") + "</div></div></section>";
    var meth = '<section class="sec sec--white"><div class="wrap">' + kicker(t.sp.methK) + '<h2 class="h2 h2--s" style="max-width:760px">' + esc(t.appr.title) + "</h2>" + stepsList() + "</div></section>";
    var adv = '<section class="sec sec--dark"><div class="wrap">' + kicker(t.sp.advK) + '<h2 class="h2 h2--s">' + esc(t.sp.advT) + '</h2><div class="grid g240 mt-l">' +
      t.sp.advs.map(function (a) { return '<div class="adv"><span class="okdot">' + CHK("#111", 18, 2.8) + "</span><h3>" + esc(a.t) + "</h3><p>" + esc(a.d) + "</p></div>"; }).join("") + "</div></div></section>";
    var faq = '<section class="sec sec--off"><div class="wrap split"><div style="flex:1 1 340px">' + kicker(t.sp.faqK) + '<h2 class="h2 h2--s">' + esc(t.sp.faqT) + '</h2><a class="btn btn-d mt-m" href="contact.html">' + esc(t.pp.askBtn) + '</a></div><div class="faq" style="flex:1.6 1 480px">' +
      faqs().map(function (f, i) {
        var open = i === 0;
        return '<div class="faq__item"><h3 style="font:inherit;letter-spacing:0"><button class="faq__q" type="button" id="fq' + i + '" aria-expanded="' + open + '" aria-controls="fa' + i + '" data-faq="' + i + '">' + esc(f.q) + '<span class="faq__ic">' + PLUS + '</span></button></h3><div class="faq__a" id="fa' + i + '" role="region" aria-labelledby="fq' + i + '"' + (open ? "" : " hidden") + ">" + esc(f.a) + "</div></div>";
      }).join("") + "</div></div></section>";
    var quote = '<section class="sec sec--white" id="devis" style="scroll-margin-top:76px"><div class="wrap split"><div style="flex:1 1 340px">' + kicker(t.form.k) + '<h2 class="h2 h2--s">' + esc(t.form.title) + '</h2><p class="lead">' + esc(t.form.lead) + "</p>" +
      (window.SparkStore.hasSupabase() ? '<p class="trk__cta">' + esc(TR().cta) + ' <a href="suivi.html">' + esc(TR().nav) + " →</a></p>" : '<p class="note">' + INFO + esc(t.form.sim) + "</p>") +
      '</div><div style="flex:1.5 1 480px" id="quote-box">' + quoteBox() + "</div></div></section>";
    return hero + det + meth + faq + quote;
  }

  function quoteBox() {
    var t = T();
    if (S.sent.quote) return S.quoteRes && S.quoteRes.code ? quoteOkBox(t) : okBox("quote", "dark", t.form.okT, sentMsg(t.form.okB), t.form.again);
    var svcOpts = services().map(function (s) { return '<option value="' + esc(s.t) + '">' + esc(s.t) + "</option>"; }).join("");
    return '<form class="form" data-form="quote" novalidate>' +
      '<div class="form-row"><div><label for="q-name">' + esc(t.form.name) + ' <span class="req" aria-hidden="true">*</span></label><input class="fld" id="q-name" name="name" type="text" required autocomplete="name"></div>' +
      '<div><label for="q-email">' + esc(t.form.email) + ' <span class="req" aria-hidden="true">*</span></label><input class="fld" id="q-email" name="email" type="email" required autocomplete="email"></div></div>' +
      '<div class="form-row"><div><label for="q-org">' + esc(t.form.org) + ' <span class="opt">(' + esc(t.form.opt) + ')</span></label><input class="fld" id="q-org" name="organisation" type="text" autocomplete="organization"></div>' +
      '<div><label for="q-need">' + esc(t.form.need) + ' <span class="req" aria-hidden="true">*</span></label><select class="fld" id="q-need" name="need" required><option value="">' + esc(t.form.needPh) + "</option>" + svcOpts + '<option value="' + esc(t.form.other) + '">' + esc(t.form.other) + "</option></select></div></div>" +
      '<div><label for="q-desc">' + esc(t.form.desc) + ' <span class="req" aria-hidden="true">*</span></label><textarea class="fld" id="q-desc" name="message" rows="5" required placeholder="' + esc(t.form.descPh) + '"></textarea></div>' +
      '<div aria-hidden="true" style="position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden"><label for="q-website">Website</label><input id="q-website" name="website" type="text" tabindex="-1" autocomplete="off"></div>' +
      '<p class="form-err" role="alert" hidden></p>' +
      '<div class="form-foot"><span></span><button class="btn btn-d" type="submit">' + esc(t.form.submit) + AR + "</button></div></form>";
  }

  function contactBox() {
    var t = T();
    if (S.sent.contact) return okBox("contact", "light", t.ct.okT, sentMsg(t.ct.okB), t.ct.again);
    return '<form class="form form--white" data-form="contact" novalidate>' +
      '<div class="form-row"><div><label for="c-name">' + esc(t.form.name) + ' <span class="req" aria-hidden="true">*</span></label><input class="fld" id="c-name" name="name" type="text" required autocomplete="name"></div>' +
      '<div><label for="c-email">' + esc(t.form.email) + ' <span class="req" aria-hidden="true">*</span></label><input class="fld" id="c-email" name="email" type="email" required autocomplete="email"></div></div>' +
      '<div><label for="c-subj">' + esc(t.ct.subject) + '</label><select class="fld" id="c-subj" name="subject">' + t.ct.subjects.map(function (s) { return '<option value="' + esc(s) + '">' + esc(s) + "</option>"; }).join("") + "</select></div>" +
      '<div><label for="c-msg">' + esc(t.ct.message) + ' <span class="req" aria-hidden="true">*</span></label><textarea class="fld" id="c-msg" name="message" rows="6" required placeholder="' + esc(t.ct.msgPh) + '"></textarea></div>' +
      '<p class="form-err" role="alert" hidden></p>' +
      '<div class="form-foot"><p>' + (window.SparkStore.hasSupabase() ? "" : esc(t.form.sim)) + '</p><button class="btn btn-d" type="submit">' + esc(t.ct.send) + AR + "</button></div></form>";
  }

  function sentMsg(demoText) { return window.SparkStore.hasSupabase() ? (SEND_TXT[S.lang] || SEND_TXT.fr).ok : demoText; }
  /* Confirmation d’une demande de devis avec son code de suivi et le bouton WhatsApp. */
  function quoteOkBox(t) {
    var st = SEND_TXT[S.lang] || SEND_TXT.fr, code = S.quoteRes.code;
    var n = String(S.content.settings.whatsapp || "").replace(/\D/g, "");
    var wa = n ? "https://wa.me/" + n + "?text=" + encodeURIComponent(st.waMsg.replace("{code}", code)) : "";
    return '<div class="ok ok--dark" role="status" tabindex="-1"><span class="ok__ic">' + CHK("#111", 28, 2.8) + "</span><h3>" + esc(t.form.okT) + "</h3><p>" + esc(st.ok) + "</p>" +
      '<p class="ok__codeL">' + esc(st.codeL) + "</p>" +
      '<p class="ok__code">' + esc(code) + "</p>" +
      copyBtn(code, "ok__copy") +
      (S.quoteRes.emailSent ? "<p>" + esc(st.codeB) + "</p>" : "") +
      '<div class="btns ok__btns">' +
      (wa ? '<a class="btn btn-wa" href="' + esc(wa) + '" target="_blank" rel="noopener noreferrer">' + WA_IC + esc(st.waBtn) + "</a>" : "") +
      '<a class="btn btn-o" href="suivi.html?code=' + encodeURIComponent(code) + '">' + esc(TR().nav) + "</a>" +
      '<button class="btn btn-y" type="button" data-again="quote">' + esc(t.form.again) + "</button></div></div>";
  }
  function okBox(kind, tone, title, body, again) {
    return '<div class="ok ok--' + tone + '" role="status" tabindex="-1"><span class="ok__ic">' + CHK("#111", 28, 2.8) + "</span><h3>" + esc(title) + "</h3><p>" + esc(body) + '</p><button class="btn ' + (tone === "dark" ? "btn-y" : "btn-d") + '" type="button" data-again="' + kind + '">' + esc(again) + "</button></div>";
  }

  function pageProducts() {
    var t = T();
    var hero = phero(t.pp.k, t.pp.title, t.pp.lead);
    var cat = '<section class="sec sec--off" style="padding-top:clamp(48px,6vw,80px);padding-bottom:clamp(48px,6vw,80px)"><div class="wrap"><div id="pfilters">' + pFilters() + '</div><div class="grid g260 mt-m" id="pgrid">' + productGridHtml() + "</div></div></section>";
    return hero + cat;
  }
  function pFilters() {
    var t = T();
    return '<div class="chips" role="group" aria-label="' + esc(t.work.category) + '">' + ["all", "gestion", "saas", "mobile"].map(function (c) {
      return '<button type="button" class="chip" data-pcat="' + c + '" aria-pressed="' + (S.pcat === c) + '">' + esc(c === "all" ? t.pp.all : t.prd.cats[c]) + "</button>";
    }).join("") + "</div>";
  }
  /* Carte produit complète : description, fonctionnalités, avantages, prix et liens. */
  function productGridHtml() {
    var t = T(), list = products();
    var shown = list.filter(function (p) { return S.pcat === "all" || p.cat === S.pcat; });
    return (shown.length ? shown.map(function (p) {
      var img = safeUrl(p.image);
      return '<article class="prd prd--light prd--full card" id="' + esc(p.id) + '">' + (img ? '<img class="prd__media" src="' + esc(img) + '" alt="" loading="lazy">' : "") +
        '<div class="prd__top">' + ptile(p) + '<span class="badge badge--off">' + esc(p.catShort) + "</span></div>" +
        "<div><h3>" + esc(p.name) + '</h3><p class="prd__meta"><span>' + esc(t.prd.by) + "</span>" + '</p></div>' + (p.tag ? '<p class="prd__tag">' + esc(p.tag) + "</p>" : "") +
        (p.feat.length ? '<div><p class="prd__k">' + esc(t.pp.feat) + '</p><ul class="pfeat">' + p.feat.map(function (f) { return "<li>" + CHK("#111", 12, 3) + "<span>" + esc(f) + "</span></li>"; }).join("") + "</ul></div>" : "") +
        (p.ben.length ? '<div><p class="prd__k">' + esc(t.pp.ben) + '</p><ul class="pfeat pfeat--ben">' + p.ben.map(function (b) { return "<li>" + CHK("#111", 12, 3) + "<span>" + esc(b) + "</span></li>"; }).join("") + "</ul></div>" : "") +
        (p.price || p.plan ? '<div class="pprice">' + (p.price ? '<p class="pprice__v">' + esc(p.price) + " <small>" + esc(p.per) + "</small></p>" : "") + (p.plan ? "<p>" + esc(p.plan) + "</p>" : "") + "</div>" : "") +
        '<div class="prd__foot">' + linkBtns(p, t.pp.open) + '<a class="lnk" href="contact.html">' + esc(t.pp.askBtn) + AR + "</a></div></article>";
    }).join("") : emptyBox()) +
      '<article class="prd prd--next"><span class="ptile ptile--next">' + PLUS + "</span><h3 style=\"font-size:19px;font-weight:600\">" + esc(t.pp.nextT) + '</h3><p class="prd__tag" style="color:var(--muted);flex:1">' + esc(t.pp.nextB) + '</p><a class="btn btn-o btn-sm" href="contact.html">' + esc(t.pp.nextBtn) + "</a></article>";
  }

  function pageAbout() {
    var t = T(), st = S.content.settings, ab = about();
    var hero = '<section class="phero phero--logo"><div class="wrap phero__in"><div><p class="eyebrow">' + esc(t.ab.k) + "</p><h1>" + esc(ab.title) + '</h1></div><img src="' + esc(safeUrl(st.logoIcon)) + '" alt="" width="200" height="200"></div></section>';
    var story = '<section class="sec sec--off"><div class="wrap split"><div style="flex:1 1 300px">' + kicker(t.ab.storyK) + '</div><div style="flex:2 1 520px"><p class="story-lead">' + esc(ab.story) + '</p><p class="body-l" style="margin-top:24px">' + esc(ab.story2) + "</p></div></div></section>";
    var mv = '<section class="sec sec--white"><div class="wrap mv"><div style="background:var(--y)"><p class="k">' + esc(t.ab.missionT) + "</p><blockquote>« " + esc(ab.mission) + ' »</blockquote></div><div style="background:var(--k);color:#F5F5F2"><p class="k" style="color:var(--y)">' + esc(t.ab.visionT) + "</p><blockquote>« " + esc(ab.vision) + " »</blockquote></div></div></section>";
    var vals = '<section class="sec sec--off"><div class="wrap">' + kicker(t.ab.valK) + '<h2 class="h2 h2--s">' + esc(t.ab.valT) + '</h2><div class="grid g220 mt-l">' +
      values().map(function (v, i) { return '<div class="val card"><p class="num">' + pad2(i + 1) + "</p><h3>" + esc(v.t) + '</h3><span class="bar"></span><p>' + esc(v.d) + "</p></div>"; }).join("") + "</div></div></section>";
    var inno = '<section class="sec sec--dark"><div class="wrap split"><div>' + kicker(t.ab.innovK) + '<h2 class="h2 h2--s">' + esc(t.ab.innovT) + '</h2><p class="body-l" style="color:#C9C9C4;margin-top:20px">' + esc(ab.innov) + "</p></div><div>" + kicker(t.ab.ambK) + '<h2 class="h2 h2--s">' + esc(t.ab.ambT) + '</h2><ol class="amb">' +
      (ab.ambs || []).map(function (a, i) { return "<li><b>" + pad2(i + 1) + "</b><span>" + esc(a) + "</span></li>"; }).join("") + "</ol></div></div></section>";
    return hero + story + mv + vals + inno;
  }

  function pageWork() {
    var t = T();
    return phero(t.wp.k, t.wp.title, t.work.lead) +
      '<section class="sec sec--off" style="padding-top:clamp(48px,6vw,80px)"><div class="wrap"><div id="wfilters">' + wFilters() + '</div><div class="grid g300 mt-m" id="wgrid">' + workGridHtml("page") + "</div></div></section>";
  }
  function workGridHtml(mode) {
    var list = projects().filter(function (p) { return S.wcat === "all" || p.cat === S.wcat; });
    if (mode === "home") list = list.slice(0, 6);
    return list.length ? list.map(function (p) { return workCard(p); }).join("") : emptyBox();
  }
  /* Coordonnées : une ligne n’apparaît que si l’information est renseignée dans l’admin. */
  function contactRows() {
    var t = T(), st = S.content.settings, rows = [];
    if (st.email) rows.push([t.ct.emailL, '<a href="mailto:' + esc(st.email) + '">' + esc(st.email) + "</a>"]);
    if (st.phone) rows.push([t.ct.phoneL, '<a href="tel:' + esc(String(st.phone).replace(/[^+\d]/g, "")) + '">' + esc(st.phone) + "</a>"]);
    if (st.whatsapp) rows.push([t.ct.whatsappL, '<a href="https://wa.me/' + esc(String(st.whatsapp).replace(/\D/g, "")) + '" target="_blank" rel="noopener noreferrer">' + esc(st.whatsapp) + "</a>"]);
    if (txt(st.address)) rows.push([t.ct.addrL, esc(txt(st.address))]);
    if (txt(st.hours)) rows.push([t.ct.hoursL, esc(txt(st.hours))]);
    return rows;
  }
  function pageContact() {
    var t = T(), rows = contactRows();
    var socials = socialButtons();
    var aside = rows.length || socials ? '<aside class="info">' + (rows.length ? '<h2>' + esc(t.ct.infoT) + "</h2><dl>" + rows.map(function (r) { return "<div><dt>" + esc(r[0]) + "</dt><dd>" + r[1] + "</dd></div>"; }).join("") + "</dl>" : "") +
      (socials ? '<h3 style="font-size:16px;font-weight:600;margin-top:' + (rows.length ? 28 : 0) + 'px">' + esc(t.ct.socialT) + '</h3><div class="socs">' + socials + "</div>" : "") + "</aside>" : "";
    return phero(t.ct.k, t.ct.title, t.ct.lead) +
      '<section class="sec sec--off" style="padding-top:clamp(48px,6vw,88px)"><div class="wrap" style="display:flex;flex-wrap:wrap;gap:20px;align-items:flex-start"><div style="flex:1.5 1 480px;min-width:0" id="contact-box">' + contactBox() + "</div>" + aside + "</div></section>";
  }


  var COPY_IC = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>';
  function copyBtn(code, cls) {
    return '<button class="btn btn-sm copy ' + (cls || "") + '" type="button" data-copy="' + esc(code) + '">' + COPY_IC + "<span>" + esc(TR().copy) + "</span></button>";
  }
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise(function (res, rej) {
      var ta = document.createElement("textarea");
      ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy") ? res() : rej(); } catch (e) { rej(e); }
      ta.remove();
    });
  }
  function fmtDay(d) {
    try { return new Date(d).toLocaleDateString(S.lang === "ln" || S.lang === "sw" ? "fr-FR" : S.lang, { day: "numeric", month: "long", year: "numeric" }); } catch (e) { return String(d).slice(0, 10); }
  }
  function lastRequest() { try { return JSON.parse(localStorage.getItem("spark-last-request") || "null") || {}; } catch (e) { return {}; } }

  function trackResult() {
    var tr = TR(), r = S.track.res;
    if (!r) return "";
    var steps = ["new", "review", "done"], cur = Math.max(0, steps.indexOf(r.status));
    var n = String(S.content.settings.whatsapp || "").replace(/\D/g, "");
    var wa = n ? "https://wa.me/" + n + "?text=" + encodeURIComponent(tr.waMsg.replace("{code}", r.code)) : "";
    var reply = r.reply ? '<div class="trk__reply"><h3>' + esc(tr.replyT) + "</h3>" + (r.replied_at ? '<p class="trk__meta">' + esc(tr.repliedAt) + " " + esc(fmtDay(r.replied_at)) + "</p>" : "") +
      String(r.reply).split(/\n{2,}/).map(function (p) { return "<p>" + esc(p).replace(/\n/g, "<br>") + "</p>"; }).join("") + "</div>" : "";
    return '<div class="trk__res" tabindex="-1" id="trk-res">' +
      '<div class="trk__head"><div><p class="ok__codeL">' + esc(tr.code) + '</p><p class="trk__code">' + esc(r.code) + "</p></div>" + copyBtn(r.code) + "</div>" +
      '<p class="trk__meta">' + esc(tr.sent) + " " + esc(fmtDay(r.created_at)) + (r.need ? " · " + esc(tr.need) + " : " + esc(r.need) : "") + "</p>" +
      '<ol class="trk__steps">' + steps.map(function (k, i) {
        return '<li class="' + (i < cur ? "is-done" : i === cur ? "is-cur" : "") + '"' + (i === cur ? ' aria-current="step"' : "") + '><span class="trk__dot">' + (i < cur || (i === cur && k === "done") ? CHK("#111", 14, 3) : i + 1) + "</span><span>" + esc(tr.st[k]) + "</span></li>";
      }).join("") + "</ol>" +
      '<p class="trk__state">' + esc(tr.stB[steps[cur]]) + "</p>" + reply +
      '<div class="btns" style="margin-top:20px">' + (wa ? '<a class="btn btn-wa" href="' + esc(wa) + '" target="_blank" rel="noopener noreferrer">' + WA_IC + esc(tr.waBtn) + "</a>" : "") +
      '<button class="btn btn-o" type="button" data-track-reset>' + esc(tr.other) + "</button></div></div>";
  }
  function trackBox() {
    var tr = TR();
    if (!window.SparkStore.hasSupabase()) return '<p class="note">' + INFO + esc(tr.demo) + "</p>";
    if (S.track.res) return trackResult();
    var q = new URLSearchParams(location.search), last = lastRequest();
    var code = (q.get("code") || last.code || "").toUpperCase().slice(0, 20);
    var email = last.code && last.code === code ? last.email || "" : "";
    return '<form class="form form--white" data-track novalidate>' +
      '<div class="form-row"><div><label for="t-code">' + esc(tr.code) + ' <span class="req" aria-hidden="true">*</span></label><input class="fld trk__in" id="t-code" name="code" type="text" required autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="20" placeholder="' + esc(tr.codePh) + '" value="' + esc(code) + '"></div>' +
      '<div><label for="t-email">' + esc(tr.email) + ' <span class="req" aria-hidden="true">*</span></label><input class="fld" id="t-email" name="email" type="email" required autocomplete="email" value="' + esc(email) + '"></div></div>' +
      '<p class="form-err" role="alert"' + (S.track.err ? "" : " hidden") + ">" + esc(S.track.err) + "</p>" +
      '<div class="form-foot"><span></span><button class="btn btn-d" type="submit"' + (S.track.busy ? " disabled" : "") + ">" + esc(tr.go) + AR + "</button></div></form>";
  }
  function pageTrack() {
    var tr = TR();
    return phero(tr.k, tr.title, tr.lead) +
      '<section class="sec sec--off" style="padding-top:clamp(48px,6vw,88px)"><div class="wrap"><div class="trk" id="track-box">' + trackBox() + "</div></div></section>";
  }

  function pageLegal(kind) {
    var t = T();
    var title = kind === "privacy" ? t.legal.privacyT : t.legal.legalT;
    return phero("SPARK – Créer", title, "") +
      '<section class="sec sec--white"><div class="wrap legal"><p>' + esc(kind === "privacy" ? t.legal.privacyB : t.legal.legalB) + '</p><a class="btn btn-d mt-m" href="index.html">' + esc(t.ui.backHome) + "</a></div></section>";
  }

  /* Réseaux sociaux : seuls ceux qui ont un lien (renseigné dans l’admin) apparaissent. */
  function socialList() {
    var map = S.content.settings.social || {};
    return (window.SparkStore.SOCIALS || []).filter(function (n) { return safeUrl(map[n.id]); });
  }
  function socialButtons() {
    var map = S.content.settings.social || {};
    return socialList().map(function (n) {
      return '<a class="soc" href="' + esc(safeUrl(map[n.id])) + '" target="_blank" rel="noopener noreferrer" aria-label="' + esc(n.label) + '" title="' + esc(n.label) + '" style="--brand:#' + n.color + '">' +
        '<img src="' + esc(window.SparkStore.socialIcon(n, "F5F5F2")) + '" alt="" width="20" height="20" loading="lazy" onerror="this.replaceWith(document.createTextNode(\'' + n.label.slice(0, 2) + '\'))"></a>';
    }).join("");
  }

  function cta() {
    var b = B(), wa = waLink();
    return '<section class="bsec bsec--cta"><div class="wrap"><div class="bcta"><div><h2>' + esc(b.ctaT) + "</h2><p>" + esc(b.ctaB) + '</p></div><div class="btns"><a class="btn btn-y" href="services.html#devis">' + esc(b.quote) + "</a>" +
      (wa ? '<a class="btn btn-wa" href="' + esc(wa) + '" target="_blank" rel="noopener noreferrer">' + WA_IC + "WhatsApp</a>" : "") + "</div></div></div></section>";
  }

  function waFloat() {
    var wa = waLink();
    return wa ? '<a class="wafab" href="' + esc(wa) + '" target="_blank" rel="noopener noreferrer" aria-label="WhatsApp">' + WA_IC + "</a>" : "";
  }

  function footer() {
    var t = T(), st = S.content.settings, prods = products();
    return '<footer class="ftr"><div class="wrap ftr__in"><div class="ftr__cols">' +
      '<div class="ftr__brand"><img src="' + esc(safeUrl(st.logoWide)) + '" alt="SPARK – Créer" width="167" height="60"><p>' + esc(t.foot.about) + "</p>" + (socialList().length ? '<p class="ftr__cap">' + esc(t.foot.social) + '</p><div class="socs">' + socialButtons() + "</div>" : "") + "</div>" +
      '<nav class="ftr__col" aria-label="' + esc(t.foot.nav) + '"><h4>' + esc(t.foot.nav) + '</h4><div class="ftr__links">' + PAGES.map(function (p) { return '<a class="flk" href="' + p[1] + '">' + esc(t.nav[p[0]]) + "</a>"; }).join("") + "</div></nav>" +
      '<div class="ftr__col"><h4>' + esc(t.foot.svc) + '</h4><div class="ftr__links">' + services().slice(0, 5).map(function (s) { return '<a class="flk" href="services.html#svc-' + encodeURIComponent(s.id) + '">' + esc(s.t) + "</a>"; }).join("") + "</div></div>" +
      (prods.length ? '<div class="ftr__col"><h4>' + esc(t.foot.prd) + '</h4><div class="ftr__links">' + prods.map(function (p) { return '<a class="flk" href="produits.html#' + encodeURIComponent(p.id) + '">' + esc(p.name) + "</a>"; }).join("") + "</div></div>" : "") +
      '<div class="ftr__col"><h4>' + esc(t.foot.contact) + "</h4>" +
      (st.email ? '<p style="font-size:14.5px;margin-top:12px;word-break:break-word">' + esc(st.email) + "</p>" : "") + (st.phone ? '<p style="font-size:14.5px;margin-top:6px">' + esc(st.phone) + "</p>" : "") + '<a class="flk" href="contact.html" style="color:var(--y);font-weight:600;margin-top:6px">' + esc(t.nav.cta) + "</a>" + '<a class="flk" href="suivi.html" style="margin-top:6px">' + esc(TR().nav) + "</a></div></div>" +
      '<div class="ftr__bottom"><p>© ' + new Date().getFullYear() + " SPARK – Créer. " + esc(t.foot.rights) + '</p><div class="ftr__legal"><a class="flk" href="mentions-legales.html">' + esc(t.foot.legal) + '</a><a class="flk" href="confidentialite.html">' + esc(t.foot.privacy) + "</a></div></div></div></footer>";
  }

  /* ---------------------------- rendu global ---------------------------- */
  function pageBody() {
    switch (PAGE) {
      case "services": return pageServices();
      case "products": return pageProducts();
      case "about": return pageAbout();
      case "work": return pageWork();
      case "contact": return pageContact();
      case "legal": return pageLegal("legal");
      case "privacy": return pageLegal("privacy");
      case "track": return pageTrack();
      default: return pageHome();
    }
  }

  function updateMeta() {
    var t = T();
    var titles = { home: "SPARK – Créer · " + t.hero.t1 + " " + t.hero.t2, legal: t.legal.legalT + " · SPARK – Créer", privacy: t.legal.privacyT + " · SPARK – Créer", track: TR().title + " · SPARK – Créer" };
    var descs = { track: TR().lead, home: t.hero.lead, services: t.sp.lead, products: t.pp.lead, about: about().story, work: t.work.lead, contact: t.ct.lead, legal: t.legal.legalB, privacy: t.legal.privacyB };
    document.documentElement.lang = S.lang;
    document.title = titles[PAGE] || (t.nav[PAGE] + " · SPARK – Créer");
    var m = document.querySelector('meta[name="description"]');
    if (m) m.setAttribute("content", descs[PAGE] || t.foot.about);
    var skip = document.querySelector(".skip");
    if (skip) skip.textContent = t.ui.skip;
  }

  /* Conserve la saisie des formulaires lors d’un changement de langue. */
  function snapshotForms() {
    var snap = {};
    APP.querySelectorAll("form[data-form] [name]").forEach(function (el) { snap[el.closest("form").dataset.form + ":" + el.name] = el.value; });
    return snap;
  }
  function restoreForms(snap) {
    APP.querySelectorAll("form[data-form] [name]").forEach(function (el) {
      var v = snap[el.closest("form").dataset.form + ":" + el.name];
      if (v != null) el.value = v;
    });
  }

  function render() {
    var snap = snapshotForms();
    var showCta = PAGE !== "contact" && PAGE !== "legal" && PAGE !== "privacy" && PAGE !== "track";
    APP.innerHTML = header() + '<main id="main" tabindex="-1">' + pageBody() + "</main>" + (showCta ? cta() : "") + footer() + waFloat();
    restoreForms(snap);
    updateMeta();
  }

  function refresh(id, html) { var el = document.getElementById(id); if (el) el.innerHTML = html; }

  function scrollToId(id, smooth) {
    var el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: smooth === false ? "auto" : "smooth", block: "start" });
  }

  var toastTimer;
  function toast(msg) {
    var old = document.querySelector(".toast"); if (old) old.remove();
    var d = document.createElement("div");
    d.className = "toast"; d.setAttribute("role", "status"); d.textContent = msg;
    document.body.appendChild(d);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { d.remove(); }, 3400);
  }

  /* --------------------------- interactions --------------------------- */
  function applyHash(smooth) {
    var h = decodeURIComponent(location.hash.replace(/^#/, ""));
    if (!h) return;
    if (PAGE === "products" && S.content.products.some(function (p) { return p.id === h; })) {
      S.pcat = "all"; refresh("pfilters", pFilters()); refresh("pgrid", productGridHtml());
    }
    if (PAGE === "work" && S.content.projects.some(function (p) { return p.id === h; })) {
      S.wcat = "all"; refresh("wfilters", wFilters()); refresh("wgrid", workGridHtml("page"));
    }
    scrollToId(h, smooth);
  }

  APP.addEventListener("click", function (e) {
    var el;
    if ((el = e.target.closest("#theme-toggle"))) {
      var th = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", th);
      try { localStorage.setItem("spark-theme", th); } catch (err) { /* stockage indisponible */ }
      return;
    }
    if ((el = e.target.closest("#burger"))) {
      var hdr = document.getElementById("hdr"), open = !hdr.classList.contains("is-open");
      hdr.classList.toggle("is-open", open);
      el.setAttribute("aria-expanded", open);
      el.setAttribute("aria-label", open ? T().nav.close : T().nav.open);
      el.innerHTML = open ? CLOSE : BURGER;
      return;
    }
    if ((el = e.target.closest("[data-faq]"))) {
      var exp = el.getAttribute("aria-expanded") === "true";
      el.setAttribute("aria-expanded", !exp);
      document.getElementById(el.getAttribute("aria-controls")).hidden = exp;
      return;
    }
    if ((el = e.target.closest("[data-pcat]"))) {
      S.pcat = el.dataset.pcat; refresh("pfilters", pFilters()); refresh("pgrid", productGridHtml()); return;
    }
    if ((el = e.target.closest("[data-wcat]"))) {
      S.wcat = el.dataset.wcat; refresh("wfilters", wFilters()); refresh("wgrid", workGridHtml(PAGE === "work" ? "page" : "home")); return;
    }
    if ((el = e.target.closest("[data-again]"))) {
      var k = el.dataset.again; S.sent[k] = false;
      refresh(k === "quote" ? "quote-box" : "contact-box", k === "quote" ? quoteBox() : contactBox());
      var f = document.querySelector('form[data-form="' + k + '"] .fld'); if (f) f.focus();
      return;
    }
    if ((el = e.target.closest("[data-copy]"))) {
      var btn = el, lab = btn.querySelector("span");
      copyText(btn.dataset.copy).then(function () {
        if (lab) lab.textContent = TR().copied;
        btn.classList.add("is-copied");
        toast(TR().copied + " : " + btn.dataset.copy);
        setTimeout(function () { if (lab) lab.textContent = TR().copy; btn.classList.remove("is-copied"); }, 2200);
      }, function () { toast(btn.dataset.copy); });
      return;
    }
    if (e.target.closest("[data-track-reset]")) {
      S.track = { busy: false, res: null, err: "" };
      refresh("track-box", trackBox());
      var tc = document.getElementById("t-code"); if (tc) { tc.value = ""; tc.focus(); }
      return;
    }
    /* Ferme le menu mobile après un clic sur un lien d’ancre de la même page. */
    if (e.target.closest(".mnav a")) document.getElementById("hdr").classList.remove("is-open");
  });

  APP.addEventListener("change", function (e) {
    if (e.target.id === "lang-select") {
      S.lang = e.target.value;
      try { localStorage.setItem(C.langStorageKey, S.lang); } catch (err) {}
      render();
      var sel = document.getElementById("lang-select"); if (sel) sel.focus();
    }
  });

  APP.addEventListener("submit", async function (e) {
    var tf = e.target.closest("form[data-track]");
    if (tf) {
      e.preventDefault();
      if (!tf.checkValidity()) { tf.reportValidity(); return; }
      var tr = TR(), code = tf.code.value.trim().toUpperCase(), email = tf.email.value.trim();
      S.track.busy = true; S.track.err = "";
      tf.querySelector('[type="submit"]').disabled = true;
      try {
        var row = await window.SparkStore.trackRequest(code, email);
        if (row) {
          S.track.res = row;
          try { localStorage.setItem("spark-last-request", JSON.stringify({ code: row.code, email: email })); } catch (err) {}
        } else S.track.err = tr.notFound;
      } catch (ex) { S.track.err = ex && ex.code === "too_many" ? tr.many : tr.err; }
      S.track.busy = false;
      refresh("track-box", trackBox());
      if (S.track.res) { var rb = document.getElementById("trk-res"); if (rb) rb.focus(); }
      else { var ti = document.getElementById("t-code"); if (ti) { ti.value = code; document.getElementById("t-email").value = email; } }
      return;
    }
    var form = e.target.closest("form[data-form]");
    if (!form) return;
    e.preventDefault();
    var err = form.querySelector(".form-err");
    if (!form.checkValidity()) { form.reportValidity(); return; }
    var kind = form.dataset.form;
    var data = Object.fromEntries(new FormData(form).entries());
    var btn = form.querySelector('[type="submit"]');
    btn.disabled = true;
    try {
      var res = await window.SparkStore.submitRequest({
        kind: kind, lang: S.lang, page: PAGE, website: data.website || "",
        name: (data.name || "").trim().slice(0, 200), email: (data.email || "").trim().slice(0, 200),
        organisation: (data.organisation || "").trim().slice(0, 200) || null,
        need: data.need || null, subject: data.subject || null,
        message: (data.message || "").trim().slice(0, 5000)
      });
      S.sent[kind] = true;
      if (kind === "quote") S.quoteRes = res && res.code ? res : null;
      if (S.quoteRes) { try { localStorage.setItem("spark-last-request", JSON.stringify({ code: S.quoteRes.code, email: (data.email || "").trim() })); } catch (err) {} }
      var box = kind === "quote" ? "quote-box" : "contact-box";
      refresh(box, kind === "quote" ? quoteBox() : contactBox());
      var ok = document.querySelector("#" + box + " .ok"); if (ok) ok.focus();
    } catch (ex) {
      btn.disabled = false;
      var st = SEND_TXT[S.lang] || SEND_TXT.fr;
      err.hidden = false; err.textContent = ex && ex.status === 429 ? st.many : st.err;
    }
  });

  window.addEventListener("hashchange", function () { applyHash(true); });

  /* ------------------------------ démarrage ------------------------------ */
  render();
  window.SparkStore.loadContent().then(function (res) {
    S.content = res.content; S.source = res.source;
    if (res.source !== "default") render();
    applyHash(false);
  });

})();
