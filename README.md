# Mon carnet de lecture

Application Android (Node.js, React, Capacitor). Tapez le titre d'un livre, choisissez-le, puis notez votre page et votre chapitre : les statistiques se calculent toutes seules.

## Fabriquer l'APK

Il faut Node.js 22 ou plus récent et [Android Studio](https://developer.android.com/studio), ouvert une fois pour qu'il installe le SDK Android. Il fournit aussi Java 21.

```
npm install
npm run apk
```

L'APK apparaît à la racine : `carnet-de-lecture-1.1.0.apk`. Copiez-le sur le téléphone et ouvrez-le. Android demande d'autoriser l'installation depuis cette source.

| Commande | Effet |
| --- | --- |
| `npm run dev` | ouvre l'application dans le navigateur |
| `npm run apk` | fabrique l'APK |
| `npm run apk:install` | fabrique l'APK et l'installe sur le téléphone branché en USB |
| `npm run maj` | publie une mise à jour |
| `npm test` | lance les tests |

## Publier une mise à jour

```
npm run maj -- "ce qui change"
```

La commande lance les tests puis envoie le code sur GitHub. GitHub fabrique l'APK, lui donne un nouveau numéro et le publie dans les Releases. L'application le propose ensuite en haut de l'écran ; Android demande une confirmation avant d'installer. Les livres sont conservés.

La clé `android/app/carnet.keystore` signe les versions. Elle n'est pas dans le dépôt : gardez-en une copie. GitHub la reçoit par le secret `ANDROID_KEYSTORE_BASE64` (Settings, Secrets and variables, Actions).

## Où sont les données

- Le carnet est enregistré sur le téléphone. Les réglages (icône en haut à droite) permettent de créer et de restaurer une sauvegarde.
- Les nouveautés, couvertures et résumés viennent d'Apple Books ; les pages de chaque édition, du catalogue de la BnF. Google Livres, Open Library et Wikipédia complètent. La recherche demande internet ; le reste marche hors connexion.
- Le nombre de chapitres est rarement connu de ces bases : ajoutez-le avec « Modifier ».
