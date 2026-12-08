// The API, running in the browser. Registers every feature's routes on a tiny router and answers api() calls from the
// front end, reading and saving through the storage backend it is given (Firestore, see public/shared/cloud.js).
// Built into public/server-bundle.js by scripts/build-browser.js. Keep this list in step with server/features.js.
const { ConflictError, ValidationError } = require('../core/errors');
const { setBackend } = require('../core/storage');

const ROUTES = [
  require('../features/baseline/routes'), require('../features/week/routes'), require('../features/terms/routes'),
  require('../features/goals/routes'), require('../features/recommendations/routes'), require('../features/leave/routes'),
  require('../features/milestones/routes'), require('../features/fees/routes'), require('../features/export/routes'),
];

const routes = [];
const app = {};
for (const method of ['get', 'post', 'put', 'delete']) {
  app[method] = (pattern, handler) => {
    const names = [];
    const re = new RegExp(`^${pattern.replace(/:(\w+)/g, (_, n) => { names.push(n); return '([^/]+)'; })}$`);
    routes.push({ method: method.toUpperCase(), re, names, handler });
  };
}
for (const register of ROUTES) register(app);

// Same contract as fetch + the Express API: resolves with the JSON, or throws an Error with a readable message.
async function request(method, url, body, user) {
  const [path, queryString] = url.split('?');
  const route = routes.find((r) => r.method === method && r.re.test(path));
  if (!route) throw new Error(`No such page: ${method} ${path}`);
  const match = route.re.exec(path);
  const req = {
    params: Object.fromEntries(route.names.map((n, i) => [n, decodeURIComponent(match[i + 1])])),
    query: Object.fromEntries(new URLSearchParams(queryString || '')),
    body: body === undefined ? {} : JSON.parse(JSON.stringify(body)),
    user,
  };
  let status = 200;
  let payload;
  const res = {
    status(code) { status = code; return res; },
    json(value) { payload = value; return res; },
  };
  await route.handler(req, res);
  if (status >= 400) throw new Error((payload && payload.error) || `Request failed (${status})`);
  return payload;
}

module.exports = { request, setBackend, ConflictError, ValidationError };
