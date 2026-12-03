/* =====================================================================
   SPARK – CRÉER · Configuration du site
   ---------------------------------------------------------------------
   Sans Supabase (valeurs vides) : le site lit js/content.js, et l’admin
   fonctionne en « mode démo » (modifications enregistrées dans ce
   navigateur uniquement, exportables en fichier).

   Avec Supabase : renseignez l’URL du projet et la clé « anon » publique
   (Project Settings › API). Ne mettez JAMAIS la clé « service_role » ici.
   Voir DOCUMENTATION.md, section « Brancher Supabase ».
   ===================================================================== */
window.SPARK_CONFIG = {
  supabaseUrl: "",            // ex. "https://abcdefgh.supabase.co"
  supabaseAnonKey: "",        // clé publique « anon »

  contentTable: "site_content",       // table qui stocke le contenu (une ligne JSON)
  contentRowId: "main",               // identifiant de la ligne
  requestsTable: "contact_requests",  // demandes de devis et messages
  storageBucket: "spark-media",       // bucket public pour les images

  defaultLang: "fr",
  langStorageKey: "spark.lang",
  localContentKey: "spark.content.local",     // mode démo : contenu modifié par l’admin
  localRequestsKey: "spark.requests.local"    // mode démo : formulaires reçus
};
