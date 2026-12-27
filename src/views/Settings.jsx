import { useState } from 'react';

export default function Settings({ googleKey, onExport, onImport, onKey, onLook }) {
  const [key, setKey] = useState(googleKey);
  return (
    <div className="sheet plain">
      <h2>Réglages et sauvegarde</h2>
      <div>
        <h3>Sauvegarde</h3>
        <p className="text">Votre carnet est enregistré uniquement sur cet appareil. Créez une sauvegarde de temps en temps, et avant de changer de téléphone.</p>
        <div className="actions">
          <button type="button" className="btn pink" onClick={onExport}>Créer une sauvegarde</button>
          <label className="btn line file">Restaurer une sauvegarde
            <input type="file" accept=".json,application/json" onChange={async (e) => {
              const file = e.target.files[0];
              e.target.value = '';
              if (file) onImport(await file.text());
            }} />
          </label>
        </div>
        <p className="small muted">Une restauration ajoute les livres du fichier. Ceux déjà présents reprennent la version du fichier.</p>
      </div>
      <form onSubmit={(e) => { e.preventDefault(); onKey(key.trim()); }}>
        <h3>Google Livres (facultatif)</h3>
        <p className="text">La recherche marche sans rien régler. Une clé d’API Google Books gratuite ajoute encore des résultats, car Google limite les demandes sans clé.</p>
        <label className="field">Clé d’API<input type="text" value={key} autoComplete="off" autoCapitalize="off" spellCheck="false" onChange={(e) => setKey(e.target.value)} /></label>
        <div className="actions"><button type="submit" className="btn purple">Enregistrer la clé</button></div>
      </form>
      <div>
        <h3>Version {__APP_VERSION__}</h3>
        <p className="text">Les nouvelles versions vous sont proposées en haut de l’écran. Vos livres sont conservés.</p>
        {onLook && <div className="actions"><button type="button" className="btn line" onClick={onLook}>Chercher une mise à jour</button></div>}
      </div>
      <p className="small muted">Informations fournies par Apple Books, la Bibliothèque nationale de France, Google Livres, Open Library et Wikipédia (textes sous licence CC BY-SA).</p>
    </div>
  );
}
