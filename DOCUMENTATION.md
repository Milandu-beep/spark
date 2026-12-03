# SPARK – CRÉER · Documentation du site vitrine

Site vitrine statique (HTML, CSS, JavaScript natif, sans framework ni étape de compilation), multilingue (6 langues), avec une interface d’administration pour piloter le contenu (produits, images, réalisations, services, coordonnées) et une intégration Supabase prête à brancher pour l’authentification admin, le stockage du contenu, les images et les formulaires.

---

## 1. Contenu du dossier

```
spark-site/
├── index.html               Accueil
├── services.html            Spark Services (prestations, méthode, FAQ, formulaire de devis)
├── produits.html            Spark Products (catalogue, filtres, fiche produit)
├── a-propos.html            Histoire, mission, vision, valeurs, ambitions
├── realisations.html        Portfolio filtrable avec fiches projet
├── contact.html             Formulaire de contact et coordonnées
├── mentions-legales.html    Page légale (texte à rédiger)
├── confidentialite.html     Politique de confidentialité (texte à rédiger)
├── robots.txt               Exclut /admin/ des moteurs de recherche
├── css/style.css            Toute l’identité visuelle « Creative Tech Premium »
├── js/
│   ├── config.js            ⚙️ Réglages : clés Supabase, noms de tables, langue par défaut
│   ├── i18n.js              Textes fixes de l’interface, 6 langues
│   ├── content.js           Contenu par défaut pilotable par l’admin
│   ├── store.js             Couche de données (Supabase ou mode démo)
│   └── app.js               Rendu des pages et interactions
├── admin/
│   ├── index.html           Interface d’administration (URL : /admin/)
│   ├── admin.css
│   └── admin.js
├── assets/img/              Logos, favicon
├── supabase/schema.sql      Tables, règles de sécurité et bucket d’images
└── DOCUMENTATION.md         Ce fichier
```

## 2. Fonctionnement en bref

Chaque page HTML est une coquille légère : `<body data-page="...">` + un conteneur `#app`. Le script `js/app.js` :

1. choisit la langue : paramètre `?lang=en` dans l’URL, sinon le dernier choix mémorisé (localStorage), sinon `defaultLang` ;
2. charge le contenu via `js/store.js` (Supabase si configuré, sinon modifications locales du mode démo, sinon `js/content.js`) ;
3. affiche l’en-tête, la page, l’appel à l’action et le pied de page ;
4. gère les interactions : menu mobile, sélecteur de langue, filtres, fiches produit et projet, FAQ, formulaires, notifications.

Deux sources de textes :

| Fichier | Contient | Modifié par |
|---|---|---|
| `js/i18n.js` | Textes fixes : navigation, titres de sections, boutons, formulaires, FAQ, À propos… | Un développeur (édition du fichier) |
| `js/content.js` / Supabase | Produits, réalisations, services, logos, image d’accueil, coordonnées, réseaux sociaux | L’interface admin |

Le site s’affiche d’abord avec le contenu par défaut, puis se met à jour dès que le contenu Supabase est reçu.

## 3. Tester en local

L’admin utilise un module JavaScript : il faut un petit serveur web (pas d’ouverture par double-clic).

```bash
cd spark-site
python3 -m http.server 8080
# puis ouvrir http://localhost:8080  et  http://localhost:8080/admin/
```

Alternatives : `npx serve .`, l’extension « Live Server » de VS Code, etc.

## 4. Héberger le site

Le dossier se dépose tel quel sur n’importe quel hébergement statique : Netlify, Vercel, Cloudflare Pages, GitHub Pages, un hébergement mutualisé (FTP dans `public_html`), etc. Aucun serveur applicatif n’est nécessaire.

- **Netlify / Cloudflare Pages / Vercel** : glisser-déposer le dossier, ou le connecter à un dépôt Git. Pas de commande de build, dossier de publication = la racine.
- **Hébergement mutualisé** : envoyer tout le contenu de `spark-site/` dans le dossier web.
- **HTTPS** obligatoire pour l’admin en production (fourni gratuitement par ces hébergeurs).
- Pensez à protéger `/admin/` : avec Supabase, la connexion est obligatoire et toutes les écritures sont vérifiées côté base (voir §6). La page `/admin/` reste accessible mais inutile sans compte admin.

## 5. L’interface d’administration (`/admin/`)

| Section | Ce qu’on y pilote |
|---|---|
| Tableau de bord | Compteurs, source du contenu, liste de contrôle avant mise en ligne |
| Général & coordonnées | Logo principal, icône de marque, image d’accueil facultative, e-mail, téléphone, adresse et horaires (par langue), badge « coordonnées fictives », réseaux sociaux |
| Produits | Ajouter, modifier, masquer, réordonner, supprimer. Nom, monogramme, couleur, catégorie, identifiant d’URL, **logo**, **visuel**, accroche, avantages, fonctionnalités, prix, période, modalités, dans chaque langue. Badge « Concept · démo » activable |
| Réalisations | Catégorie, technologies, **image**, style du visuel généré, titre, secteur, description par langue. Badge « Exemple de démonstration » activable |
| Services | Pictogramme, titre, description courte, détail par langue, visibilité et ordre |
| Demandes reçues | Messages et demandes de devis envoyés depuis le site ; marquer comme traité, supprimer, répondre par e-mail |
| Import / export | Télécharger `content.js` / `content.json`, importer un export, revenir au contenu par défaut |

Règles pratiques :

- Les pastilles de langue indiquent les traductions complètes (vert) ou incomplètes (orange). **Un champ laissé vide affiche le texte français** : on peut donc traduire progressivement.
- Un élément ajouté est **masqué** par défaut : cochez « Visible sur le site » quand il est prêt.
- Les images téléversées sont redimensionnées dans le navigateur (1600 px pour les visuels en WebP, 800 px pour les logos en PNG) avant l’envoi.
- Sans image, un visuel généré aux couleurs de Spark s’affiche (réalisations) ou le monogramme (produits).
- Rien n’est publié tant que vous n’avez pas cliqué **Enregistrer** (mode démo) ou **Publier les modifications** (Supabase). Un avertissement apparaît si vous quittez la page avec des modifications en attente.

### Mode démo (sans Supabase)

Actif tant que `supabaseUrl` et `supabaseAnonKey` sont vides dans `js/config.js`.

- Pas d’authentification : à utiliser seulement pour tester ou préparer le contenu.
- Les modifications sont enregistrées dans le navigateur (localStorage, environ 5 Mo) et visibles uniquement par ce navigateur.
- Pour publier : **Import / export › Télécharger content.js**, puis remplacer `js/content.js` sur l’hébergement. Les images téléversées sont intégrées au fichier ; pour un site plus léger, déposez plutôt vos images dans `assets/img/` et saisissez leur chemin (ex. `assets/img/produits/gestio.webp`) dans le champ d’adresse de l’image.
- Les formulaires du site sont simulés ; les envois faits depuis ce navigateur apparaissent dans « Demandes reçues ».

## 6. Brancher Supabase (authentification admin, contenu, images, formulaires)

1. **Créer un projet** sur [supabase.com](https://supabase.com) (région proche de vos visiteurs).
2. **Créer les tables et règles** : *SQL Editor › New query*, coller le contenu de `supabase/schema.sql`, puis *Run*. Le script crée :
   - `site_content` : une ligne `main` contenant tout le contenu (JSON). Lecture publique, écriture réservée aux admins ;
   - `admins` : la liste des comptes autorisés à administrer ;
   - `contact_requests` : les demandes envoyées par les formulaires. Écriture publique (envoi), lecture/modification réservées aux admins ;
   - le bucket public `spark-media` pour les images (5 Mo max, PNG/JPG/WebP), écriture réservée aux admins ;
   - la fonction `is_admin()` utilisée par toutes les règles (RLS).
3. **Créer le compte admin** : *Authentication › Users › Add user* (e-mail + mot de passe, cocher *Auto Confirm User*). Dans *Authentication › Sign In / Providers*, vous pouvez désactiver les inscriptions publiques (*Allow new users to sign up*) : seuls les comptes que vous créez pourront se connecter.
4. **Déclarer ce compte comme admin** (SQL Editor) :
   ```sql
   insert into public.admins (user_id)
   select id from auth.users where email = 'admin@votre-domaine.com'
   on conflict do nothing;
   ```
5. **Renseigner `js/config.js`** avec *Project Settings › API* :
   ```js
   supabaseUrl: "https://VOTRE-PROJET.supabase.co",
   supabaseAnonKey: "eyJhbGciOi...",   // clé « anon public »
   ```
   ⚠️ Ne jamais mettre la clé `service_role` dans le site : elle contourne toutes les règles de sécurité.
6. **URL du site** : dans *Authentication › URL Configuration*, indiquez l’adresse de production dans *Site URL*.
7. **Première publication** : ouvrez `/admin/`, connectez-vous, vérifiez le contenu (repris de `js/content.js`) et cliquez **Publier les modifications**. Le site lit désormais Supabase.

Comment c’est sécurisé : la clé `anon` est publique par nature ; ce sont les règles RLS de `schema.sql` qui décident. Un visiteur peut lire le contenu et envoyer un formulaire, rien d’autre. Seul un utilisateur connecté **et** présent dans `admins` peut modifier le contenu, téléverser des images et lire les demandes, même s’il contournait l’interface.

Pour ajouter un autre admin, répétez les étapes 3 et 4. Pour retirer un admin : `delete from public.admins where user_id = '...';`

Mot de passe oublié : réinitialisez-le depuis *Authentication › Users* dans le tableau de bord Supabase.

## 7. Langues

Six langues : français (défaut), anglais, espagnol, swahili, portugais, lingala. Le choix est mémorisé d’une page et d’une visite à l’autre ; un lien peut forcer une langue (`produits.html?lang=sw`).

- **Modifier un texte fixe** : éditer `js/i18n.js` (même clé dans chaque langue).
- **Ajouter une langue** : ajouter une entrée dans `window.SPARK_LANGS` (code ISO, abréviation, nom), copier le bloc `fr` de `window.SPARK_I18N` sous le nouveau code et le traduire. Dans l’admin, la langue apparaît automatiquement ; les champs non traduits retombent sur le français.
- **Langue par défaut** : `defaultLang` dans `js/config.js`.
- Les traductions swahili et lingala ont été soignées mais **doivent être relues par des locuteurs natifs** avant la mise en ligne (le lingala garde volontairement certains termes techniques en français, comme à Kinshasa).

## 8. Personnalisation courante

| Besoin | Où |
|---|---|
| Couleurs, typographies, espacements | Variables en tête de `css/style.css` (`--y`, `--k`, `--off`, `--slate`…) |
| Logos | Admin › Général (ou remplacer les fichiers de `assets/img/`) |
| Favicon | `assets/img/favicon.png` et `apple-touch-icon.png` |
| Coordonnées, réseaux sociaux | Admin › Général |
| Textes des mentions légales | `legal.body` dans `js/i18n.js` (ou remplacer le contenu de la page) |
| Titres et descriptions SEO de base | Balises `<title>` / `<meta name="description">` de chaque page HTML (mises à jour automatiquement selon la langue) |
| Nouvelle catégorie de produits | Ajouter la clé dans `prd.cats` et `prd.catsLong` de chaque langue (`js/i18n.js`) et dans la liste des filtres de `pFilters()` (`js/app.js`) |

## 9. Modèle de données (`content.js` / colonne `data` de Supabase)

```js
{
  version: 1,
  settings: {
    logoWide, logoIcon, heroImage,          // chemins ou URL d’images
    email, phone, demoContact,               // demoContact:false retire les badges « fictif »
    address: { fr, en, ... }, hours: { fr, en, ... },
    socials: [ { label, url } ]
  },
  services: [ { id, icon, visible, i18n: { fr: { t, d, x }, en: {...}, ... } } ],
  products: [ { id, name, mono, color, cat, logo, image, visible, demo,
                i18n: { fr: { tag, ben:[], feat:[], plan, price, per }, ... } } ],
  projects: [ { id, cat, theme, stack, image, visible, demo,
                i18n: { fr: { t, s, d }, ... } } ]
}
```

- `cat` produit : `gestion` | `saas` | `mobile` ; `cat` projet : `web` | `app` | `digit` | `auto`.
- `id` sert dans les liens : `produits.html#gestio`, `realisations.html#p3`, `services.html#svc-web`.
- L’ordre des tableaux est l’ordre d’affichage.

## 10. Formulaires

Le formulaire de devis (page Services) et le formulaire de contact enregistrent la demande :

- **avec Supabase** dans la table `contact_requests`, consultable dans *Admin › Demandes reçues* ;
- **en mode démo** dans le navigateur (simulation).

Pistes avant une forte audience : ajouter une protection anti-spam (Cloudflare Turnstile ou hCaptcha via une Edge Function Supabase) et une notification e-mail à chaque demande (Database Webhook ou Edge Function vers un service d’e-mail).

## 11. Accessibilité, performance, SEO

- HTML sémantique, navigation au clavier, focus visible, libellés de formulaires, `aria-current`, `aria-expanded`, `aria-pressed`, contrastes AA (le gris ardoise est assombri en `#526075` pour les petits textes), lien d’évitement « Aller au contenu ».
- Animations discrètes, désactivées si l’utilisateur a demandé « réduire les animations ».
- Aucune bibliothèque côté site public (environ 180 Ko de JS non compressé, dont l’essentiel est le texte des 6 langues ; 40 Ko environ une fois compressé par l’hébergeur). Images chargées à la demande (`loading="lazy"`).
- Le contenu est rendu en JavaScript : les moteurs principaux (Google, Bing) l’indexent, mais pour un SEO maximal on pourra plus tard pré-générer les pages (script de build ou framework statique). Les balises `<title>`, `description` et Open Graph de base sont en place ; `/admin/` est exclu via `robots.txt` et `noindex`.

## 12. Limites connues et prochaines étapes

- Produits, tarifs, projets et coordonnées sont **fictifs** et signalés comme tels ; à remplacer avant la mise en ligne.
- Les mentions légales et la politique de confidentialité sont des emplacements réservés à rédiger.
- Les images remplacées dans Supabase Storage ne sont pas supprimées automatiquement (nettoyage possible dans *Storage › spark-media*).
- Pas de gestion d’historique des versions du contenu : utilisez *Import / export* pour garder des sauvegardes.
- Le bouton « Être informé du lancement » d’un produit est une simulation (à relier à une table d’inscriptions ou à un outil d’e-mailing).
