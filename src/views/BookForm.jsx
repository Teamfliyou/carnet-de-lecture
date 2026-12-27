import { useState } from 'react';
import { STATUS, today } from '../lib/reading.js';
import { coverFromFile } from '../lib/device.js';
import { Cover, GenrePicker, StarPicker, genreVars } from './ui.jsx';

export default function BookForm({ initial, onSave, onCancel }) {
  const [f, setF] = useState({ ...initial, pages: initial.pages || '', chapters: initial.chapters || '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k, v) => { setF((x) => ({ ...x, [k]: v })); setError(''); };
  const input = (k) => ({ value: f[k], onChange: (e) => set(k, e.target.value) });
  const setStatus = (status) => { setF((x) => ({ ...x, status, date: status === 'done' ? x.date || today() : x.date })); setError(''); };

  const pickCover = async (file) => {
    if (!file) return;
    try { set('cover', await coverFromFile(file)); } catch { setError('Cette image ne peut pas être lue.'); }
  };
  const submit = async (e) => {
    e.preventDefault();
    if (!f.title.trim()) { setError('Ajoutez au moins un titre.'); return; }
    if (f.status === 'done' && !f.date) { setError('Ajoutez la date de fin de lecture.'); return; }
    if (f.status === 'done' && f.date > today()) { setError('La date de fin ne peut pas être dans le futur.'); return; }
    setBusy(true);
    await onSave(f);
    setBusy(false);
  };

  return (
    <form className="sheet" style={genreVars(f.genre)} onSubmit={submit}>
      <h2>{f.id ? 'Modifier la fiche' : 'Nouvelle fiche'}</h2>
      <div className="coverpick">
        <Cover src={f.cover} title={f.title || 'Couverture'} className="tiny" />
        <label className="btn line file">Choisir une couverture
          <input type="file" accept="image/*" onChange={(e) => pickCover(e.target.files[0])} />
        </label>
      </div>
      <label className="field">Titre<input type="text" {...input('title')} /></label>
      <label className="field">Auteur<input type="text" {...input('author')} /></label>
      <div className="group"><b>Statut</b>
        <div className="tabs" role="group" aria-label="Statut">
          {Object.entries(STATUS).map(([id, label]) => <button key={id} type="button" aria-pressed={f.status === id} onClick={() => setStatus(id)}>{label}</button>)}
        </div>
      </div>
      <div className="row">
        <label className="field">Pages<input type="number" inputMode="numeric" min="0" {...input('pages')} /></label>
        <label className="field">Chapitres<input type="number" inputMode="numeric" min="0" {...input('chapters')} /></label>
        {f.status === 'done' && <label className="field date">Date de fin<input type="date" max={today()} {...input('date')} /></label>}
      </div>
      <div className="group"><b>Genre</b><GenrePicker value={f.genre} onPick={(g) => set('genre', g)} /></div>
      {f.status === 'done' && <div className="group"><b>Note sur 5</b><StarPicker value={f.rating} onPick={(n) => set('rating', n)} /></div>}
      <label className="field">Résumé<textarea rows="6" {...input('summary')} /></label>
      {error && <div role="alert" className="error">{error}</div>}
      <div className="actions">
        <button type="submit" className="btn pink" disabled={busy}>Enregistrer</button>
        <button type="button" className="btn line" onClick={onCancel}>Annuler</button>
      </div>
    </form>
  );
}
