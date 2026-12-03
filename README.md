# SPARK – CRÉER · Site vitrine

Site vitrine statique (HTML, CSS, JavaScript natif) de SPARK, en 6 langues (français, anglais, espagnol, swahili, portugais, lingala), avec un espace équipe (`/admin/`) : pilotage du contenu, comptes administrateur / adjoint avec profils, connexion par identifiant et messagerie interne en temps réel (Supabase).

- Tester en local : `python3 -m http.server 8080`, puis ouvrir http://localhost:8080 et http://localhost:8080/admin/
- Héberger : déposer le dossier tel quel sur un hébergement statique (Netlify, Vercel, Cloudflare Pages, GitHub Pages, mutualisé).
- Brancher Supabase : renseigner `js/config.js`, exécuter `supabase/schema.sql`, déployer la fonction Edge `supabase/functions/staff-admin`.

Toute la documentation : [DOCUMENTATION.md](DOCUMENTATION.md).
