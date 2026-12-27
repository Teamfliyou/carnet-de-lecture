// npm run maj -- "ce qui change" : teste, enregistre et envoie sur GitHub, qui fabrique et publie l'APK.
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const git = (...args) => spawnSync('git', args, { cwd: root, encoding: 'utf8' });
const fail = (text) => { console.error(`\n✖ ${text}\n`); process.exit(1); };
const must = (what, ...args) => {
  const r = git(...args);
  if (r.status !== 0) fail(`${what}\n${r.stderr || r.stdout || r.error?.message || ''}`);
  return r.stdout.trim();
};

if (git('remote', 'get-url', 'origin').status !== 0) fail('Ce dossier n\'est pas relié à GitHub.');
if (must('Branche illisible.', 'rev-parse', '--abbrev-ref', 'HEAD') !== 'main') fail('Passez d\'abord sur la branche main.');

console.log('▸ Tests');
if (spawnSync(process.execPath, ['--test'], { cwd: root, stdio: 'inherit' }).status !== 0) fail('Un test échoue : rien n\'a été envoyé.');

must('Ajout impossible.', 'add', '-A');
if (/\.(keystore|jks)$/m.test(must('Lecture impossible.', 'diff', '--cached', '--name-only'))) fail('Une clé de signature allait être envoyée : retirez-la avec « git reset ».');
if (git('diff', '--cached', '--quiet').status !== 0) {
  const message = process.argv.slice(2).join(' ').trim() || `Mise à jour du ${new Date().toLocaleDateString('fr-FR')}`;
  must('Enregistrement impossible.', 'commit', '-m', message);
  console.log(`▸ Enregistré : ${message}`);
}
if (git('ls-remote', '--exit-code', '--heads', 'origin', 'main').status === 0) must('GitHub contient des changements qui se contredisent avec les vôtres.', 'pull', '--rebase', 'origin', 'main');
must('Envoi sur GitHub refusé.', 'push', '-u', 'origin', 'main');
console.log('\n✔ Envoyé. L\'APK sera prêt dans quelques minutes : https://github.com/Teamfliyou/carnet-de-lecture/actions\n');
