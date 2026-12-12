# SPARK – CRÉER · Documentation

Site vitrine statique (HTML, CSS, JavaScript natif, sans framework ni étape de compilation), en 6 langues, avec un **espace équipe** (`/admin/`) :

- pilotage du contenu du site : logos, coordonnées, WhatsApp, réseaux sociaux, produits et leurs images, réalisations, services, FAQ, page À propos ;
- comptes nominatifs pour l’équipe : **administrateurs** et **administrateurs adjoints**, profil complet (nom, prénom, e-mail, téléphone, fonction, photo, présentation), connexion par **identifiant** ou e-mail ;
- **mode sombre** dans l’espace équipe (bouton lune / soleil en haut ; par défaut, suit le réglage de l’appareil) ;
- chaque membre ne voit que **son interface** : son tableau de bord, son profil, la messagerie et les sections que l’administrateur lui a autorisées ;
- **messagerie interne** façon Messenger : discussions à deux, groupes, temps réel, non-lus, présence « en ligne » ;
- demandes reçues par les formulaires du site.

Tout ce qui est partagé entre plusieurs personnes (comptes, messagerie, publication directe, formulaires) repose sur **Supabase**.

---

## 1. Contenu du dossier

```
├── index.html, services.html, produits.html, a-propos.html,
│   realisations.html, contact.html, mentions-legales.html, confidentialite.html,
│   suivi.html                 « Suivre ma demande » (code + e-mail)
├── api/
│   ├── demande.js             Demande de devis : enregistrement, code de suivi, e-mail Brevo
│   └── reponse.js             Réponse de l’équipe au devis : enregistrement + e-mail Brevo
├── robots.txt                 Exclut /admin/ des moteurs de recherche
├── css/style.css              Identité visuelle « Creative Tech Premium »
├── js/
│   ├── config.js              ⚙️ URL et clé publique Supabase, noms des tables, langue par défaut
│   ├── i18n.js                Textes fixes de l’interface (menus, boutons, titres de sections…), 6 langues
│   ├── content.js             Contenu par défaut pilotable par l’admin
│   ├── store.js               Couche de données (Supabase ou mode démo)
│   └── app.js                 Rendu des pages et interactions du site
├── admin/
│   ├── index.html             Espace équipe (URL : /admin/)
│   ├── admin.js               Connexion, menu selon le rôle, publication, historique
│   ├── content.js             Contenu du site : cartes, fenêtres d’aperçu et de modification, réseaux sociaux
│   ├── translate.js           Traduction automatique gratuite (MyMemory)
│   ├── core.js                État partagé, fenêtres, confirmations, champs, envoi d’images
│   ├── team.js                Mon profil, gestion de l’équipe
│   ├── chat.js                Messagerie interne
│   └── admin.css
├── assets/img/                Logos, favicon
├── supabase/
│   ├── schema.sql             Tables, règles de sécurité (RLS), bucket d’images, messagerie
│   ├── code-suivi.sql, suivi-demandes.sql   Mises à niveau (code de suivi, états et réponse)
│   └── functions/staff-admin/index.ts   Fonction Edge : créer / supprimer des comptes
└── DOCUMENTATION.md
```

## 2. Fonctionnement du site public

Chaque page HTML est une coquille légère (`<body data-page="...">` + `#app`). `js/app.js` choisit la langue (`?lang=en`, sinon le dernier choix mémorisé, sinon `defaultLang`), charge le contenu (Supabase, sinon modifications locales du mode démo, sinon `js/content.js`) et affiche la page.

| Source | Contient | Modifié par |
|---|---|---|
| `js/i18n.js` | Textes fixes : menus, titres de sections, boutons, formulaires, mentions légales | Un développeur |
| Contenu (`js/content.js` ou Supabase) | Logos, coordonnées, WhatsApp, réseaux sociaux, produits, réalisations, services, **FAQ**, **page À propos** (titre, histoire, mission, vision, valeurs, innovation, ambitions) | L’espace équipe |

## 3. Tester en local

L’espace équipe utilise des modules JavaScript : il faut un petit serveur web (pas d’ouverture par double-clic).

```bash
python3 -m http.server 8080
# site : http://localhost:8080     espace équipe : http://localhost:8080/admin/
```

## 4. Héberger

Déposez le dossier tel quel sur un hébergement statique : GitHub Pages, Netlify, Vercel, Cloudflare Pages ou un hébergement mutualisé. Pas de commande de build. HTTPS obligatoire pour l’espace équipe (fourni par ces hébergeurs).

**GitHub Pages** : dépôt › *Settings › Pages* › *Deploy from a branch* › `main` / `/ (root)`. Le site est publié à `https://<compte>.github.io/<dépôt>/`.

## 5. Les deux modes de l’espace équipe

| | Mode démo | Mode Supabase |
|---|---|---|
| Activation | `supabaseUrl` **ou** `supabaseAnonKey` vide dans `js/config.js` | les deux renseignés |
| Connexion | aucune (à n’utiliser que pour tester) | identifiant ou e-mail + mot de passe |
| Publication | Import / export › Télécharger `content.js`, puis remplacer `js/content.js` | bouton **Publier les modifications** : le site est à jour immédiatement |
| Images | intégrées au contenu | stockées dans Supabase Storage |
| Équipe, profils, messagerie | indisponibles (un message l’explique) | disponibles |
| Formulaires du site | simulés | enregistrés dans « Demandes reçues » |

## 6. Brancher Supabase

### 6.1 Clés

Dans Supabase › *Project Settings › API Keys* :

- **Project URL** (`https://xxxxx.supabase.co`) → `supabaseUrl` dans `js/config.js` ;
- **Publishable key** (`sb_publishable_…`) → `supabaseAnonKey`. C’est la nouvelle forme de l’ancienne clé « anon public » : elle est faite pour être visible dans le navigateur ; ce sont les règles de sécurité (RLS) qui protègent les données. L’ancienne clé `anon` (qui commence par `eyJ…`) fonctionne aussi.
- ⚠️ La **Secret key** (`sb_secret_…`) ou l’ancienne `service_role` ne doit **jamais** apparaître dans le site ni dans le dépôt GitHub. Elle n’est utilisée que par la fonction Edge, côté serveur, où Supabase la fournit automatiquement.

### 6.2 Base de données

*SQL Editor › New query* : collez `supabase/schema.sql` et cliquez *Run*. Le script peut être relancé sans risque et met à niveau une base créée avec la première version (ancienne table `admins`). Il crée :

| Élément | Rôle |
|---|---|
| `staff` | Profils de l’équipe : identifiant, prénom, nom, e-mail, téléphone, fonction, photo, présentation, rôle, autorisations, compte actif |
| `site_content` | Le contenu du site (une ligne JSON `main`), lisible par tous, modifiable par les membres autorisés « contenu » |
| `contact_requests` | Demandes envoyées par les formulaires ; envoi public, lecture par les membres autorisés « demandes » |
| `chat_conversations`, `chat_members`, `chat_messages`, `chat_hidden` | Messagerie (thème, messages retirés, messages masqués pour soi) ; chaque membre ne lit que ses conversations |
| `activity_log` | Journal d’activité (lecture : administrateurs ; chacun voit ses propres actions) |
| `site_content_history` | 50 dernières versions publiées du contenu, avec leur auteur |
| `password_reset_requests` | Ancien suivi des demandes « mot de passe oublié » (n’est plus utilisé) |
| bucket `spark-media` | Images publiques (5 Mo max, PNG/JPG/WebP) ; dossier `avatars/<id>/` réservé à la photo de chaque membre |
| fonctions | `is_staff`, `is_admin`, `has_perm`, connexion par identifiant, boîte de réception, ouverture de discussions, création de groupes, lecture des messages |
| groupe « Équipe Spark » | Chaque nouveau membre y est ajouté automatiquement |
| temps réel | La table `chat_messages` est ajoutée à la publication Realtime |

Ce schéma a été testé sur PostgreSQL 16 : droits de chaque rôle, protections et messagerie.

### 6.3 Premier administrateur

1. *Authentication › Users › Add user* : e-mail + mot de passe, cochez **Auto Confirm User**.
2. *SQL Editor* (adaptez l’e-mail, l’identifiant, le prénom et le nom) :
   ```sql
   insert into public.staff (user_id, role, username, first_name, last_name, email)
   select id, 'admin', 'admin', 'Prénom', 'Nom', email
   from auth.users where email = 'admin@votre-domaine.com'
   on conflict (user_id) do update set role = 'admin', active = true;
   ```
3. Recommandé : *Authentication › Sign In / Providers* › désactivez **Allow new users to sign up**. Seuls les comptes créés par un administrateur pourront se connecter.
4. *Authentication › URL Configuration* › **Site URL** : l’adresse de production du site.

### 6.4 Fonction Edge « staff-admin » (création des comptes adjoints)

Créer un compte de connexion exige la clé secrète : cela se fait donc côté serveur, dans une fonction Edge.

**Depuis le tableau de bord (sans installation)** : *Edge Functions › Deploy a new function › Via Editor* → nom **`staff-admin`** → collez `supabase/functions/staff-admin/index.ts` → *Deploy*. Puis, dans les réglages de la fonction, désactivez **Verify JWT** (la fonction vérifie elle-même que l’appelant est un administrateur actif).

**Avec la CLI** : `supabase functions deploy staff-admin --no-verify-jwt`.

Actions : `create` (compte + profil, mot de passe provisoire à changer à la 1re connexion), `self_login` (le membre connecté change son propre e-mail et/ou identifiant, après vérification de son mot de passe actuel), `delete` (suppression ; impossible sur son propre compte ou le dernier administrateur). Chaque action est inscrite au journal d’activité.

### 6.5 Vérification après branchement

1. Ouvrez `/admin/` et connectez-vous avec l’**identifiant** (ex. `admin`), puis avec l’e-mail.
2. *Page À propos* : modifiez un texte, cliquez **Publier**, rechargez `a-propos.html`.
3. *Produits* : téléversez une image, publiez, vérifiez sur `produits.html`.
4. *Équipe* › **Ajouter un membre** (rôle adjoint, autorisation « Demandes » seulement).
5. Dans une fenêtre de navigation privée, connectez-vous avec ce compte : le menu ne montre que Accueil, Messagerie, Demandes reçues et Mon profil.
6. Échangez des messages entre les deux fenêtres : ils arrivent en temps réel, avec compteur de non-lus.
7. Envoyez le formulaire de contact du site : la demande apparaît dans *Demandes reçues*.

## 7. Rôles et autorisations

| | Administrateur | Adjoint |
|---|---|---|
| Accueil personnel, Mon profil, Messagerie | ✅ | ✅ |
| Contenu du site (général, produits, réalisations, services, FAQ, À propos, images) | ✅ | si autorisation **Contenu** |
| Demandes reçues | ✅ | si autorisation **Demandes** |
| Historique des publications (et restauration) | ✅ | si autorisation **Contenu** |
| Équipe (créer un compte, attribuer rôle / autorisations / fonction, désactiver, supprimer) | ✅ | ❌ |
| Modifier les informations personnelles ou le mot de passe d’un **autre** membre | ❌ | ❌ |
| Journal d’activité de toute l’équipe | ✅ | ❌ |
| Import / export du contenu | ✅ | ❌ |

- Ces règles sont appliquées **dans la base** (RLS), pas seulement dans l’interface : un adjoint sans autorisation « Contenu » ne peut pas publier, même en contournant l’interface.
- **Séparation des rôles** : chaque membre (admin ou adjoint) est seul à pouvoir modifier ses informations personnelles : prénom, nom, e-mail, identifiant de connexion, téléphone, photo, présentation et mot de passe (*Mon profil*). Changer d’e-mail ou d’identifiant demande le mot de passe actuel.
- Un administrateur ne gère, pour les autres membres, que le **rôle**, les **autorisations**, la **fonction** et l’**activation** du compte (et sa suppression). La base refuse toute autre modification, même en contournant l’interface.
- Il reste toujours au moins un administrateur actif : la base refuse de rétrograder, désactiver ou supprimer le dernier.
- **Désactiver** un compte coupe immédiatement l’accès (contenu, demandes, messagerie, connexion par identifiant) sans le supprimer.
- L’autorisation « Contenu » porte sur l’ensemble du contenu du site (il est stocké dans une seule ligne JSON) : on ne peut pas, à ce stade, limiter un adjoint aux seuls produits, par exemple.

## 8. Connexion, première connexion et mot de passe oublié

- Connexion avec l’**identifiant** (ex. `jean.kabila`) ou l’**adresse e-mail**, et le mot de passe (bouton 👁 pour l’afficher).
- L’identifiant est choisi par l’administrateur à la création : 3 à 30 caractères, minuscules, chiffres, `.`, `_`, `-`.
- Un message d’erreur unique (« Identifiant ou mot de passe incorrect ») ne révèle pas si l’identifiant existe.

**Première connexion** : un compte créé par un administrateur reçoit un mot de passe provisoire. À la première connexion, un écran de bienvenue oblige à choisir son propre mot de passe et propose d’ajouter sa photo de profil.

**Mot de passe oublié** (lien sous le champ mot de passe) : la personne saisit son identifiant ou son e-mail. Sans révéler si le compte existe, **un e-mail de réinitialisation** est envoyé par Supabase à l’adresse du compte. Le lien ouvre l’écran « Nouveau mot de passe » de l’espace équipe. Personne d’autre (pas même un administrateur) ne peut changer le mot de passe d’un membre : l’envoi d’e-mails (8.1) doit donc être activé.

Si le lien a expiré ou a déjà servi, l’espace équipe l’explique et ouvre directement « Mot de passe oublié ». Après une demande, le bouton **Renvoyer l’e-mail** se réactive au bout de 60 secondes.

### 8.1 Activer l’envoi des e-mails avec Brevo (gratuit)

Sans réglage, Supabase n’envoie qu’aux membres de l’organisation Supabase, et seulement 2 e-mails par heure : vos adjoints ne reçoivent rien. Brevo (offre gratuite permanente : 300 e-mails par jour, sans carte bancaire) lève cette limite. Environ 15 minutes.

**A. Côté Brevo**

1. Créez un compte gratuit sur brevo.com.
2. *Senders, Domains & Dedicated IPs* › **Senders** › ajoutez l’adresse d’expédition et validez le code reçu par e-mail. Utilisez une adresse **que vous contrôlez réellement** (l’adresse doit recevoir le code de vérification).
   - Idéal : une adresse sur votre propre nom de domaine (ex. `no-reply@spark-creer.com`) et, dans *Domains*, ajoutez les enregistrements SPF et DKIM fournis par Brevo : les e-mails n’arrivent plus dans les indésirables.
   - Pour démarrer sans nom de domaine : une adresse Gmail vérifiée fonctionne, mais les e-mails ont plus de risques d’arriver dans les courriers indésirables.
3. *Settings* › **SMTP & API** › onglet **SMTP** › **Generate a new SMTP key**. Notez l’identifiant (« Login », une adresse se terminant souvent par `@smtp-brevo.com`) et la clé (commence par `xsmtpsib-`). **C’est un secret : ne la mettez jamais dans le code ni dans le dépôt GitHub.**

**B. Côté Supabase** (tableau de bord du projet)

1. *Authentication › Emails › SMTP Settings* › activez **Enable custom SMTP** :

| Champ | Valeur |
|---|---|
| Sender email | l’adresse vérifiée à l’étape A.2 |
| Sender name | `SPARK – Créer` |
| Host | `smtp-relay.brevo.com` |
| Port | `587` |
| Username | le « Login » SMTP de Brevo |
| Password | la clé SMTP `xsmtpsib-…` |
| Minimum interval per user | 60 secondes (par défaut) |

2. *Authentication › Emails › Templates* › **Reset Password** : objet `Réinitialisez votre mot de passe Spark`, puis collez le contenu de `supabase/templates/reset-password.html` (e-mail en français aux couleurs de Spark).
3. *Authentication › URL Configuration* : **Site URL** = `https://spark-alpha-gold.vercel.app` et, dans **Redirect URLs**, ajoutez `https://spark-alpha-gold.vercel.app/**`.
4. *Authentication › Rate Limits* : la limite d’e-mails passe à 30 par heure avec un SMTP personnalisé, ce qui suffit largement (et reste sous les 300 par jour de Brevo).

**C. Tester** : ouvrez l’espace équipe › *Mot de passe oublié ?* › saisissez l’identifiant d’un adjoint. L’e-mail doit arriver en moins d’une minute ; le lien ouvre l’écran « Nouveau mot de passe ». S’il n’arrive pas : regardez les courriers indésirables, puis Brevo › *Transactional › Logs*. Erreur à l’enregistrement dans Supabase : vérifiez que vous avez utilisé la clé **SMTP** (pas une clé API) et que l’expéditeur est exactement l’adresse vérifiée.

### 8.2 Dernier recours

Si un membre n’a plus accès à son adresse e-mail, le propriétaire du projet Supabase peut lui envoyer un lien depuis Supabase › *Authentication › Users*. L’espace équipe ne permet plus à un administrateur d’imposer un mot de passe.

### 8.3 E-mail automatique au client et code de suivi (Brevo)

Quand un client envoie une **demande de devis**, le site passe par la fonction serveur `api/demande.js` (hébergée par Vercel, déployée automatiquement avec le site) :

1. la demande est enregistrée dans `contact_requests` ; la base lui attribue un **code de suivi unique** `SPARK-AAMM-XX` (ex. `SPARK-2612-KB` pour décembre 2026) ;
2. le client reçoit par Brevo un e-mail « Demande bien reçue, devis en préparation » dans sa langue, avec son code et un bouton **Poursuivre sur WhatsApp** dont le message est pré-rempli : « Bonjour Spark, je vous écris pour suivre le parcours de ma demande SPARK-2612-KB. » ;
3. l’écran de confirmation du site affiche aussi le code et le même bouton WhatsApp.

Le code apparaît dans l’espace équipe › *Demandes reçues*, à côté du nom du client : quand un client écrit sur WhatsApp avec son code, retrouvez sa demande avec Ctrl + F.

Le numéro WhatsApp utilisé est celui de l’admin › *Réglages* (le même que sur le site). Une adresse e-mail ne peut pas envoyer plus de 3 demandes de devis par heure, et un champ invisible piège les robots.

**Mise en route (une seule fois)**

1. Supabase › *SQL Editor* : exécutez `supabase/code-suivi.sql` (ou tout `schema.sql`, qui le contient).
2. Brevo › *Senders, Domains & Dedicated IPs* › **Domains** : authentifiez le domaine de votre adresse d’expédition (enregistrements DKIM, SPF et DMARC à ajouter chez votre registraire), sinon les e-mails risquent d’arriver dans les indésirables. Une adresse Gmail ou Yahoo ne convient pas comme expéditeur.
3. Brevo › *Settings* › **SMTP & API** › onglet **API Keys** › *Generate a new API key* (commence par `xkeysib-`). C’est différent de la clé SMTP de la section 8.1.
4. Vercel › votre projet › *Settings* › **Environment Variables** (environnement *Production*, et *Preview* si vous voulez tester les aperçus) :

| Nom | Valeur |
|---|---|
| `BREVO_API_KEY` | la clé API Brevo `xkeysib-…` |
| `BREVO_SENDER_EMAIL` | l’adresse d’expédition validée dans Brevo (ex. `contact@spark-creer.com`) |
| `BREVO_SENDER_NAME` | facultatif, par défaut `Spark` |
| `SUPABASE_SECRET_KEY` | Supabase › *Project Settings › API Keys* › clé secrète `sb_secret_…` (ou l’ancienne `service_role`) |
| `SPARK_WHATSAPP` | facultatif : numéro de secours si aucun numéro n’est renseigné dans l’admin |

5. Vercel › *Deployments* › **Redeploy** le dernier déploiement : les variables ne sont prises en compte qu’au déploiement suivant.
6. Testez : envoyez une demande de devis depuis le site avec votre propre adresse. En cas de souci : Vercel › *Logs* (lignes `[demande]`) et Brevo › *Transactional › Logs*.

Ces clés sont des secrets : elles vivent uniquement dans Vercel, jamais dans le code ni dans le dépôt GitHub. Si `SUPABASE_SECRET_KEY` manque, ou en test local (`python3 -m http.server`), le site enregistre la demande directement comme avant, sans e-mail (le code est tout de même généré par la base).

### 8.4 Suivi des demandes et réponse au devis

**Trois états.** Dans l’espace équipe › *Demandes reçues*, chaque demande a un état : **Reçue** (à l’arrivée), **En étude** et **Traitée**. Les boutons « État » sous la demande le changent ; les filtres du haut (À traiter, Reçues, En étude, Traitées, Toutes) trient la liste.

**Répondre au client.** Sur une demande de devis, **Répondre au client** ouvre une zone de texte : écrivez le devis (montant, délai, détails), puis **Envoyer la réponse par e-mail**. La fonction serveur `api/reponse.js` :

1. vérifie que la personne connectée a la permission « Demandes » ;
2. enregistre la réponse et passe la demande à **Traitée** ;
3. envoie la réponse au client par Brevo, dans sa langue, avec son code, un bouton WhatsApp et un lien vers sa page de suivi.

« Modifier et renvoyer la réponse » remplace la réponse et renvoie un e-mail. La suite de l’échange sur WhatsApp reste manuelle.

**Côté client.** La page `suivi.html` (« Suivre ma demande », liens dans le pied de page, le menu mobile, la section devis et l’écran de confirmation) demande le **code** et l’**adresse e-mail** de la demande : il faut les deux, pour qu’on ne puisse pas consulter la demande de quelqu’un d’autre avec un code deviné. Le client y voit l’état (Reçue → En étude → Traitée) et, une fois la réponse envoyée, le message du devis. Les e-mails contiennent un lien qui pré-remplit le code ; le navigateur qui a envoyé la demande pré-remplit aussi l’e-mail. Après 20 essais ratés en une heure pour une même adresse, la recherche est bloquée une heure.

Un bouton **Copier le code** figure sur l’écran de confirmation et sur la page de suivi. Dans l’e-mail, le code est affiché en grand pour être sélectionné : les messageries (Gmail, Outlook…) bloquent les boutons de copie dans les e-mails.

**Mise en route (une seule fois)** : Supabase › *SQL Editor* › exécutez `supabase/suivi-demandes.sql` (déjà fait sur le projet en ligne le 12 décembre 2026). Aucune nouvelle variable Vercel : `api/reponse.js` utilise les mêmes que `api/demande.js`.

## 9. Messagerie interne

- **+ Discussion** : discussion à deux avec un collègue (réutilisée si elle existe déjà).
- **+ Groupe** : nom + membres choisis. Le groupe **Équipe Spark** réunit automatiquement tout le monde.
- Messages en temps réel, séparateurs par jour, liens cliquables, 50 derniers messages puis « Messages précédents ».
- Compteur de non-lus dans le menu et dans le titre de l’onglet, notification à l’arrivée d’un message, point vert « en ligne ».
- **Entrée** envoie, **Maj + Entrée** fait un retour à la ligne.
- **Thème de la discussion** (icône palette en haut à droite) : Spark, Océan, Forêt, Lavande, Corail, Rose, Nuit. Comme sur Messenger, le thème s’applique pour tous les membres de la discussion, et un message « X a changé le thème » apparaît.
- **Retirer un message** (bouton ⋯ au survol d’un message) :
  - *Retirer pour tout le monde* (ses propres messages) : le texte est effacé définitivement ; les autres voient « X a retiré un message » ;
  - *Retirer pour moi* (n’importe quel message) : il disparaît seulement de votre écran.
- Limites actuelles : pas de pièces jointes, pas de modification de message, pas de notifications quand l’onglet est fermé.

## 10. Traçabilité : qui a modifié quoi

- **Sur chaque élément** (produit, réalisation, service, question, valeur, réglages généraux, page À propos) : « Modifié par *Prénom Nom* · date ». L’information est enregistrée avec le contenu.
- **Journal d’activité** (administrateurs) : publications (avec la liste des éléments modifiés), images téléversées (avec leur auteur), restaurations, comptes créés, modifiés ou supprimés, mots de passe provisoires, changements de mot de passe, demandes traitées ou supprimées. Les 200 dernières actions, par jour. Personne ne peut modifier ni effacer le journal.
- **Historique & sauvegardes** : les 50 dernières versions publiées du contenu, avec leur auteur. *Restaurer* recharge une ancienne version dans le brouillon ; il suffit ensuite de publier.
- Les images envoyées dans Supabase Storage gardent aussi leur propriétaire (colonne `owner` de Storage).

## 10 bis. Interface

- **Barre latérale** avec icônes, regroupée par thème (Contenu du site, Activité, Administration, Mon compte), compteurs (messages non lus, demandes, mots de passe oubliés), carte de profil et bouton de déconnexion en bas.
- **Repliable** en barre d’icônes (bouton ‹ en haut, choix mémorisé) pour gagner de la place.
- **Sur téléphone** : menu en tiroir (bouton ☰ en haut à gauche), fermé d’un geste sur le fond ou avec Échap.
- **Jamais de page blanche** : écran de chargement aux couleurs de Spark au démarrage (site et espace équipe), puis blocs de chargement animés à la place de chaque zone en attente.
- **Avatars** : initiales colorées par défaut ; photo de profil depuis *Mon profil* ou l’écran de bienvenue.
- **Lecture d’abord, modification en fenêtre** : aucune page n’affiche de formulaire ouvert. Chaque rubrique (produits, réalisations, services, FAQ, valeurs, coordonnées, membres) s’affiche en cartes ou en lignes repliées ; un clic ouvre sa **fenêtre** (aperçu, langues, auteur de la dernière modification) avec le bouton **Modifier**. Dans la fenêtre de modification, **Appliquer** enregistre dans le brouillon, **Annuler** ou Échap ne change rien. La carte modifiée s’allume brièvement en jaune.
- **Mon profil façon WhatsApp** : grande photo ronde ; un clic dessus propose *Voir la photo*, *Changer la photo*, *Supprimer la photo*. Chaque information (nom, infos, téléphone, fonction) s’édite seule via le crayon. E-mail, identifiant et accès sont en lecture (gérés par un administrateur).
- **Confirmations** : déconnexion (« Voulez-vous vraiment vous déconnecter ? »), suppressions, restauration et retour au contenu par défaut passent par une boîte de confirmation de l’interface (plus de fenêtre du navigateur).
- **Sur téléphone**, les fenêtres s’ouvrent depuis le bas de l’écran.

## 11. Pilotage du contenu

| Section | Contenu |
|---|---|
| Général & coordonnées | Logo principal, icône, image d’accueil facultative, e-mail, téléphone, **WhatsApp** (lien direct `wa.me`), adresse et horaires (traduits automatiquement), réseaux sociaux. **Une information laissée vide n’apparaît pas sur le site.** |
| Produits | Nom, monogramme, couleur, catégorie, identifiant de lien, logo, visuel, accroche, avantages, fonctionnalités, prix, période, modalités, **lien du produit** (bouton « Ouvrir le produit ») ; visible / masqué. Les blocs vides (fonctionnalités, tarif…) ne s’affichent pas |
| Réalisations | Catégorie, technologies, image, style du visuel généré, titre, secteur, description ; visible / masqué |
| Services | Pictogramme, titre, description, détail |
| FAQ | Questions et réponses de la page Services, ordre, visibilité |
| Page À propos | Titre, raison d’être, mission, vision, innovation, ambitions (une par ligne) et cartes de valeurs |
| Demandes reçues | Marquer traité, supprimer, répondre par e-mail |
| Import / export | Sauvegarde `content.json` / `content.js`, import, retour au contenu par défaut |

### Réseaux sociaux

Douze réseaux sont prévus : Facebook, Instagram, X, LinkedIn, TikTok, YouTube, WhatsApp, Telegram, Threads, Snapchat, Pinterest, GitHub. Cliquez sur une tuile, collez l’adresse de la page (le `https://` est ajouté si besoin) puis **Enregistrer** : la tuile passe en « Actif » et, après publication, **l’icône apparaît automatiquement** dans le pied de page et sur la page Contact. Sans lien, le réseau n’est pas affiché sur le site. *Retirer le lien* le masque à nouveau. Les icônes proviennent de la bibliothèque libre Simple Icons (`cdn.simpleicons.org`).

Conseils :

- Les pastilles de langue (FR, EN, ES, SW, PT, LN) indiquent les traductions complètes (noires) ou à faire (contour gris). **Un champ vide affiche le texte français** sur le site.
- Un élément ajouté est **masqué** jusqu’à ce que vous cochiez « Visible sur le site ».
- Les images sont redimensionnées dans le navigateur avant l’envoi (1600 px en WebP pour les visuels, 800 px en PNG pour les logos, 400 px pour les photos de profil).
- Rien n’est publié avant **Publier les modifications**. Un avertissement apparaît si vous quittez avec des modifications en attente.

## 12. Langues

Français (défaut), anglais, espagnol, swahili, portugais, lingala. Le choix est mémorisé ; un lien peut imposer une langue (`?lang=sw`).

- Textes fixes : `js/i18n.js` (même clé dans chaque langue).
- Ajouter une langue : une entrée dans `window.SPARK_LANGS`, puis copier le bloc `fr` de `window.SPARK_I18N` sous le nouveau code et le traduire. L’espace équipe l’affiche automatiquement.
- Les traductions swahili et lingala doivent être **relues par des locuteurs natifs** avant la mise en ligne.

### Traduction automatique des contenus

On écrit **en français** (onglet « Français (source) » de la fenêtre de modification). À **Appliquer**, chaque champ français modifié est retraduit en **anglais, espagnol, portugais et swahili** ; le message de confirmation indique les langues traduites.

- **Service** : MyMemory (gratuit, sans clé ni compte). Limite : 50 000 caractères par jour et par adresse e-mail de la personne connectée (5 000 sans e-mail), largement suffisant pour l’usage courant.
- **Corrections manuelles respectées** : si vous modifiez un champ dans une autre langue, il est marqué « corrigé à la main » et **n’est plus écrasé** par les traductions suivantes de ce champ.
- **Lingala** : le service ne le prend pas en charge. Le champ est vidé quand le français change, la pastille LN passe à « à traduire » et le site affiche le français en attendant la saisie manuelle.
- **Service indisponible** (hors connexion, quota atteint) : les champs concernés sont vidés plutôt que de garder une ancienne traduction devenue fausse ; le site affiche le français et la pastille signale la langue à traduire.
- Traduction automatique = premier jet : faites relire les pages importantes.

## 13. Modèle de contenu (version 3)

```js
{
  version: 3,
  settings: { logoWide, logoIcon, heroImage, email, phone, whatsapp,
              address: { fr, en, … }, hours: { fr, en, … },
              social: { facebook: "https://…", x: "https://…", … } },   // réseau sans lien = masqué
  services: [ { id, icon, visible, i18n: { fr: { t, d, x }, … } } ],
  products: [ { id, name, mono, color, cat, logo, image, visible, demo,
                i18n: { fr: { tag, ben: [], feat: [], plan, price, per }, … } } ],
  projects: [ { id, cat, theme, stack, image, visible, demo, i18n: { fr: { t, s, d }, … } } ],
  faq:      [ { id, visible, i18n: { fr: { q, a }, … } } ],
  about:    { i18n: { fr: { title, story, story2, mission, vision, innov, ambs: [] }, … },
              values: [ { id, visible, i18n: { fr: { t, d }, … } } ] }
}
```

Un contenu publié avec la version 1 (sans `faq` ni `about`) est complété automatiquement par les valeurs par défaut ; l’ancienne liste `socials` est convertie automatiquement en `social`. Chaque élément modifié porte aussi `_by` (identifiant de l’auteur), `_at` (date) et, si besoin, `_manual` (champs corrigés à la main par langue).

### Contenu réel uniquement

Depuis la mise en production, le site ne contient plus aucune donnée fictive : pas de produits ni de réalisations d’exemple, pas de coordonnées factices, pas de mentions « démo » ou « maquette ». Une section sans contenu (par exemple aucune réalisation) est masquée sur l’accueil et affiche un message neutre sur sa page. Les mentions légales et la politique de confidentialité décrivent le fonctionnement réel du site (hébergement Vercel, formulaires stockés chez Supabase, aucun cookie publicitaire). **Complétez les mentions légales** avec les informations d’immatriculation de l’entreprise (RCCM, numéro d’identification nationale, adresse du siège) dès qu’elles sont disponibles : elles se modifient dans `js/i18n.js` (clés `legal.legalB` et `legal.privacyB`).

### Référencement Google

Le site fournit `sitemap.xml` (déclaré dans `robots.txt`), une adresse canonique par page, une image de partage en adresse complète et une fiche « Organisation » (schema.org) sur l’accueil. L’espace équipe (`/admin/`) est exclu des moteurs.

Pour apparaître dans Google : ouvrez Google Search Console, ajoutez la propriété « Préfixe d’URL » `https://spark-alpha-gold.vercel.app/`, validez avec la méthode « Balise HTML » (ajoutez la balise fournie dans le `<head>` de `index.html`), puis soumettez `sitemap.xml` et demandez l’indexation de l’accueil. Si vous passez à votre propre nom de domaine, remplacez l’adresse dans `sitemap.xml`, `robots.txt` et les balises `canonical` / `og:url` des pages.

## 14. Sécurité : l’essentiel

- Le dépôt GitHub est **public** : n’y mettez jamais la clé secrète ni de mot de passe.
- Les droits sont vérifiés par la base de données (RLS), quel que soit l’outil utilisé.
- Les formulaires publics sont ouverts à l’envoi : avant une forte audience, ajoutez un anti-spam (Cloudflare Turnstile ou hCaptcha via une fonction Edge).
- La connexion par identifiant permet de savoir quelle adresse e-mail correspond à un identifiant d’équipe : choisissez des mots de passe solides (l’administrateur en génère par défaut).

## 15. Limites connues et prochaines étapes

- Produits, tarifs, projets et coordonnées sont fictifs et signalés comme tels.
- Mentions légales et politique de confidentialité à rédiger.
- Pas d’historique des versions du contenu : utilisez *Import / export* pour des sauvegardes.
- Les images remplacées dans Storage ne sont pas supprimées automatiquement.
- Le bouton « Être informé du lancement » d’un produit est simulé.
- Messagerie : pas de pièces jointes, pas de notifications quand l’onglet est fermé.
