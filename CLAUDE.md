# Carnet de lecture

Application Android en français : React + Vite, empaquetée avec Capacitor 8 (Node 22 minimum).

- `src/lib/` : logique sans interface (`reading.js` progression et statistiques, `sources.js` et `search.js` catalogues, `update.js` mises à jour). `src/views/` : écrans.
- Vérifier avec `npm test` ; ajouter un test pour chaque règle modifiée.
- **Après chaque modification demandée et vérifiée, publier avec `npm run maj -- "ce qui change"`** : le propriétaire veut que toute mise à jour parte sur GitHub, qui fabrique l'APK et le propose aux téléphones.
- Le dépôt est public. Ne jamais y mettre `android/app/carnet.keystore`, de clé d'API ni de donnée personnelle.
- Ne jamais remplacer `carnet.keystore` : les téléphones refuseraient les mises à jour.
