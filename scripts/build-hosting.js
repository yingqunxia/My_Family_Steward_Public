// Builds the folder Firebase Hosting serves (build/hosting) from public/ and the server's feature code:
// one bundled, minified, content-hashed app instead of ~25 separate files, so phones need far fewer round trips.
// Tabs still load lazily (separate chunks). Runs before every deploy (firebase.json predeploy). Local `npm start` does not use it.
const fs = require('fs');
const path = require('path');
const esbuild = require('esbuild');

const root = path.join(__dirname, '..');
const here = (...p) => path.join(root, ...p);
const out = here('build', 'hosting');
const FIREBASE_SDK = ['firebase-app', 'firebase-auth', 'firebase-firestore'].map((n) => `https://www.gstatic.com/firebasejs/10.14.1/${n}.js`);

// shared/cloud.js loads the in-browser API from '../server-bundle.js' (a file made by `npm run build`);
// here it is bundled straight from the server source instead. The local JSON-file backend is left out.
const serverCode = {
  name: 'server-code',
  setup(build) {
    build.onResolve({ filter: /server-bundle\.js$/ }, () => ({ path: here('server/browser/entry.js') }));
    build.onResolve({ filter: /storage-file$/ }, () => ({ path: here('server/browser/no-file-storage.js') }));
  },
};

async function main() {
  fs.rmSync(out, { recursive: true, force: true });
  const shared = { bundle: true, minify: true, outdir: path.join(out, 'assets'), entryNames: '[name]-[hash]', metafile: true, logLevel: 'error' };

  const js = await esbuild.build({
    ...shared,
    entryPoints: [here('public/app.js')],
    format: 'esm', splitting: true, chunkNames: 'chunk-[hash]', target: 'es2020', platform: 'browser',
    alias: { async_hooks: here('server/browser/async_hooks.js'), crypto: here('server/browser/crypto.js') },
    plugins: [serverCode],
  });
  const css = await esbuild.build({ ...shared, entryPoints: [here('public/styles.css')], loader: { '.jpg': 'file' } }); // the painting becomes a hashed file in assets/

  const built = (result, ext) => path.basename(Object.keys(result.metafile.outputs).find((f) => f.endsWith(ext) && !path.basename(f).startsWith('chunk-')));
  const preloads = [
    '<link rel="preload" href="/__/firebase/init.json" as="fetch" crossorigin="anonymous">',
    ...FIREBASE_SDK.map((u) => `<link rel="modulepreload" href="${u}">`),
  ].join('\n  ');

  const html = fs.readFileSync(here('public/index.html'), 'utf8')
    .replace('href="styles.css"', `href="assets/${built(css, '.css')}"`)
    .replace('src="app.js"', `src="assets/${built(js, '.js')}"`)
    .replace('</head>', `  ${preloads}\n</head>`);
  fs.writeFileSync(path.join(out, 'index.html'), html);
  console.log(`Built build/hosting (${fs.readdirSync(path.join(out, 'assets')).length} files)`);
}

main().catch((err) => { console.error(err); process.exit(1); });
