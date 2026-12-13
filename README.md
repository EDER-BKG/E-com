# LABOUTIK

Monorepo de la boutique LABOUTIK : vitrine Next.js, API NestJS et contrats partagés TypeScript.

## Prérequis

- Node.js 22 LTS (Node.js 20.9+ minimum)
- Corepack (fourni avec Node.js) et pnpm 10.27.0
- Docker Desktop pour démarrer PostgreSQL et Redis

## Démarrer en local

```powershell
corepack pnpm install
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
corepack pnpm docker:up
corepack pnpm dev
```

La boutique est disponible sur [http://localhost:3000](http://localhost:3000), l’API de santé sur [http://localhost:3001/api/v1/health](http://localhost:3001/api/v1/health) et sa documentation OpenAPI sur [http://localhost:3001/api/docs](http://localhost:3001/api/docs).

Le serveur web écoute sur `0.0.0.0` en développement pour permettre un aperçu depuis un téléphone sur le même réseau Wi-Fi. Le pare-feu Windows peut demander d’autoriser Node.js sur le réseau privé.

Pour arrêter les services locaux : `corepack pnpm docker:down`.

## Configuration locale

La copie de `.env.example` crée une configuration de développement uniquement, et ne remplace pas un `.env` déjà existant. Le numéro WhatsApp Business doit être au format international, sans espaces ni `+`. Comme Next.js charge ses variables depuis `apps/web`, ajoute aussi `NEXT_PUBLIC_WHATSAPP_NUMBER=<numéro>` dans `apps/web/.env.local` pour activer les liens et commandes WhatsApp de la vitrine. Ces fichiers locaux sont ignorés par Git; ne réutilise jamais leurs valeurs comme secrets de production.

Avant le premier démarrage de l’API, renseigne `JWT_ACCESS_SECRET` avec une valeur aléatoire d’au moins 32 octets, ainsi que `ADMIN_EMAIL` et `ADMIN_PASSWORD` (12 caractères minimum) pour créer le compte administrateur initial. Sur PowerShell, génère un secret avec `node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"` puis copie le résultat dans `.env`. Ne partage pas et ne versionne pas ce fichier.

Après avoir configuré `.env` et démarré Docker, initialise la base et crée les données de démonstration avec :

```powershell
corepack pnpm db:generate
corepack pnpm db:migrate
corepack pnpm db:seed
```

Le seed ajoute huit produits de démonstration au catalogue avec un stock initial de 20 unités par variante créée; ajuste ces quantités dans `/admin` avant toute vente réelle. La boutique passe par le proxy Next.js `/api/v1/*`, ce qui permet de conserver une URL relative depuis un téléphone connecté au même réseau.

### Parcours de vente et administration

- Catalogue public : `GET /api/v1/catalog/categories`, `GET /api/v1/catalog/products` (recherche et filtres), `GET /api/v1/catalog/products/:slug`.
- Commande : `POST /api/v1/orders`. Le serveur vérifie le stock et recalcule les prix depuis la base dans une transaction; le statut initial est `PENDING_CONTACT`. Les annulations remettent les quantités en stock. Les frais de livraison sont confirmés séparément avec l’équipe.
- Demande grossiste : `POST /api/v1/wholesale-inquiries`. La vitrine enregistre la demande avant d’ouvrir WhatsApp, lorsqu’un numéro est configuré.
- Authentification : `POST /api/v1/auth/login`, `POST /api/v1/auth/refresh`, `POST /api/v1/auth/logout`, `GET /api/v1/auth/me`. Le jeton d’accès de courte durée est retourné au client; le jeton de renouvellement est placé dans un cookie HTTP-only, et seule son empreinte est persistée.
- Administration protégée par le rôle `ADMIN` : ouvrez `/admin` pour gérer les produits, leur stock, leur poids, leurs médias, les commandes et les demandes grossistes. Les routes correspondantes restent disponibles sous `/api/v1/admin/*`.

La documentation OpenAPI (`/api/docs`) permet d’explorer et d’essayer les routes. L’administration accepte des URL directes ou des fichiers image JPEG/PNG/WebP (15 Mo maximum) et vidéo MP4/WebM (100 Mo maximum). Les fichiers sont vérifiés puis stockés sous `UPLOAD_DIR`; configure un volume persistant avant tout hébergement. Le paiement en ligne et le calcul automatique des frais de livraison ne sont pas implémentés.

## Préparation de production

Les images de l’API et de la vitrine se construisent depuis la racine du dépôt avec `docker build -f apps/api/Dockerfile -t laboutik-api .` et `docker build -f apps/web/Dockerfile -t laboutik-web --build-arg API_INTERNAL_URL=<URL_API_INTERNE> --build-arg NEXT_PUBLIC_WHATSAPP_NUMBER=<NUMERO_INTERNATIONAL> .`. Le second paramètre WhatsApp est public; les secrets restent uniquement dans les variables d’environnement de l’hébergeur.

Avant le premier démarrage en production :

- Créer PostgreSQL managé et configurer `DATABASE_URL`, `JWT_ACCESS_SECRET` (au moins 32 octets aléatoires), `ADMIN_EMAIL`, `ADMIN_PASSWORD` (12 caractères minimum), `ADMIN_NAME`, `WEB_ORIGIN`, `TRUST_PROXY=true`, `PORT` et un `UPLOAD_DIR` monté sur du stockage persistant. Le compte admin est créé ou réinitialisé séparément avec `pnpm admin:bootstrap` depuis `apps/api`; ne lance cette commande que volontairement, car elle remplace le mot de passe du compte indiqué.
- Exécuter `pnpm exec prisma migrate deploy --schema prisma/schema.prisma` depuis `apps/api` avant de lancer une nouvelle version. Ne lance pas `db:seed` sur une base réelle : il ajoute les catégories et produits de démonstration.
- Définir `API_INTERNAL_URL` pour la vitrine et `NEXT_PUBLIC_WHATSAPP_NUMBER` au moment de son build. La route `/uploads/*` est relayée par Next.js vers l’API.
- Vérifier la sauvegarde et la restauration de PostgreSQL, la persistance du volume médias et l’accès HTTPS avant d’ouvrir la boutique.

Les Dockerfiles sont des bases portables pour un hébergeur de conteneurs géré; aucune ressource distante n’est créée par ces commandes. La limitation de connexion est de cinq tentatives par minute et par adresse IP, en mémoire dans chaque instance; un déploiement multi-instance nécessitera un stockage partagé de limitation. L’image API doit être exécutée avec `NODE_ENV=production` afin d’activer le cookie sécurisé.

## Commandes utiles

```powershell
corepack pnpm typecheck
corepack pnpm build
corepack pnpm dev:web
corepack pnpm dev:api
```

## Structure

- `apps/web` : boutique Next.js responsive
- `apps/api` : API NestJS versionnée sous `/api/v1` et documentation OpenAPI
- `packages/shared` : contrats TypeScript partagés, dont les statuts de commande et la devise par défaut
- `docs/adr` : décisions d’architecture

## État

Le MVP comprend une vitrine responsive connectée au catalogue PostgreSQL, un panier navigateur, une interface admin protégée, la gestion du stock et des médias téléversés, ainsi que l’enregistrement des commandes et demandes grossistes. Le paiement reste accompagné via WhatsApp; aucun paiement en ligne n’est activé.
