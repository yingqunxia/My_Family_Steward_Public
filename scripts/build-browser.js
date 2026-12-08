// Bundles the server's feature code for the browser: public/server-bundle.js (used on Firebase Hosting, where there is no server).
// Runs before every deploy (firebase.json predeploy) and in `npm test`.
const path = require('path');
const esbuild = require('esbuild');

const root = path.join(__dirname, '..');
const here = (p) => path.join(root, p);

// The local JSON-file backend is not part of the browser build.
const noFileStorage = {
  name: 'no-file-storage',
  setup(build) {
    build.onResolve({ filter: /storage-file$/ }, () => ({ path: here('server/browser/no-file-storage.js') }));
  },
};

module.exports = esbuild.build({
  entryPoints: [here('server/browser/entry.js')],
  outfile: here('public/server-bundle.js'),
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2020',
  minify: true,
  alias: { async_hooks: here('server/browser/async_hooks.js'), crypto: here('server/browser/crypto.js') },
  plugins: [noFileStorage],
  logLevel: 'warning',
}).then(() => console.log('Built public/server-bundle.js'));
