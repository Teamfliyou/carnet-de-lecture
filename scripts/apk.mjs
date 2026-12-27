// npm run apk : construit l'application web, la copie dans le projet Android et produit l'APK.
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const android = join(root, 'android');
const win = process.platform === 'win32';
const exe = (name) => (win ? `${name}.exe` : name);

function fail(message) {
  console.error(`\n✖ ${message}\n`);
  process.exit(1);
}

function run(label, command, args, options = {}) {
  console.log(`\n▸ ${label}`);
  const res = spawnSync(command, args, { cwd: root, stdio: 'inherit', ...options });
  if (res.error || res.status !== 0) fail(`Échec à l'étape « ${label} ». Le détail est affiché juste au-dessus.`);
}

function findSdk() {
  const home = homedir();
  return [
    process.env.ANDROID_HOME, process.env.ANDROID_SDK_ROOT,
    process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'Android', 'Sdk'),
    join(home, 'Library', 'Android', 'sdk'), join(home, 'Android', 'Sdk'),
  ].find((p) => p && existsSync(p));
}

function javaVersion(home) {
  const bin = home ? join(home, 'bin', exe('java')) : 'java';
  const res = spawnSync(bin, ['-version'], { encoding: 'utf8' });
  const match = `${res.stderr || ''}${res.stdout || ''}`.match(/version "(\d+)/);
  return match ? Number(match[1]) : 0;
}

// Java 21 : celui du système, sinon celui livré avec Android Studio.
function findJava() {
  const homes = [
    process.env.JAVA_HOME, '',
    '/Applications/Android Studio.app/Contents/jbr/Contents/Home',
    'C:\\Program Files\\Android\\Android Studio\\jbr',
    '/opt/android-studio/jbr', join(homedir(), 'android-studio', 'jbr'), '/snap/android-studio/current/jbr',
  ];
  return homes.find((h) => h !== undefined && (h === '' || existsSync(h)) && [21, 22, 23, 24].includes(javaVersion(h)));
}

if (!existsSync(join(root, 'node_modules'))) fail('Lancez d\'abord « npm install ».');
const sdk = findSdk();
if (!sdk) fail('SDK Android introuvable. Installez Android Studio (https://developer.android.com/studio), ouvrez-le une fois pour qu\'il installe le SDK, puis relancez « npm run apk ».');
const java = findJava();
if (java === undefined) fail('Java 21 introuvable. Il est fourni avec Android Studio ; sinon, installez un JDK 21 et définissez JAVA_HOME.');

const env = { ...process.env, ANDROID_HOME: sdk, ANDROID_SDK_ROOT: sdk };
if (java) env.JAVA_HOME = java;

// La clé n'est pas sur GitHub : sans elle, on en crée une, mais l'APK ne pourra pas
// mettre à jour une application signée avec l'ancienne.
const key = join(android, 'app', 'carnet.keystore');
if (!existsSync(key)) {
  console.warn('\n⚠ Clé carnet.keystore absente : création d\'une nouvelle. Si l\'application est déjà installée, remettez plutôt l\'ancienne clé dans android/app.');
  run('Création de la clé', java ? join(java, 'bin', exe('keytool')) : 'keytool', ['-genkeypair', '-keystore', key, '-storepass', 'carnet-de-lecture', '-keypass', 'carnet-de-lecture', '-alias', 'carnet', '-keyalg', 'RSA', '-keysize', '2048', '-validity', '20000', '-dname', 'CN=Carnet de lecture']);
}

run('Construction de l\'application', process.execPath, [join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'build']);
run('Copie dans le projet Android', process.execPath, [join(root, 'node_modules', '@capacitor', 'cli', 'bin', 'capacitor'), 'sync', 'android']);
if (win) run('Fabrication de l\'APK', 'gradlew.bat', ['assembleRelease'], { cwd: android, env, shell: true });
else run('Fabrication de l\'APK', 'sh', ['./gradlew', 'assembleRelease'], { cwd: android, env });

const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const name = `carnet-de-lecture-${version}.apk`;
copyFileSync(join(android, 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk'), join(root, name));
console.log(`\n✔ APK prêt : ${name} (${(statSync(join(root, name)).size / 1e6).toFixed(1)} Mo)`);

if (process.argv.includes('--install')) {
  run('Installation sur le téléphone branché en USB', join(sdk, 'platform-tools', exe('adb')), ['install', '-r', join(root, name)]);
}
