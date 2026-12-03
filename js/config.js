/* =====================================================================
   SPARK – CRÉER · Configuration du site
   ---------------------------------------------------------------------
   Sans Supabase (valeurs vides) : le site lit js/content.js, et l’admin
   fonctionne en « mode démo » (modifications enregistrées dans ce
   navigateur uniquement, exportables en fichier).

   Avec Supabase : renseignez l’URL du projet et la clé publique
   (« Publishable key » sb_publishable_…, ou l’ancienne clé « anon »),
   dans Project Settings › API Keys. Ne mettez JAMAIS la clé secrète
   (sb_secret_… ou « service_role ») ici.
   Le mode Supabase s’active quand les DEUX valeurs sont renseignées.
   Voir DOCUMENTATION.md, section « Brancher Supabase ».
   ===================================================================== */
window.SPARK_CONFIG = {
  supabaseUrl: "",            // ex. "https://abcdefgh.supabase.co"  ← à compléter
  supabaseAnonKey: "sb_publishable_7INpqlZGMBEtmSeCUPp9XA_4EUjevna",   // clé publique (publishable / anon)

  contentTable: "site_content",       // table qui stocke le contenu (une ligne JSON)
  contentRowId: "main",               // identifiant de la ligne
  requestsTable: "contact_requests",  // demandes de devis et messages
  storageBucket: "spark-media",       // bucket public pour les images

  defaultLang: "fr",
  langStorageKey: "spark.lang",
  localContentKey: "spark.content.local",     // mode démo : contenu modifié par l’admin
  localRequestsKey: "spark.requests.local"    // mode démo : formulaires reçus
};
