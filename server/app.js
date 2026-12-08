// Builds the Express app for local use (API plus the static files). Used by server.js.
// The deployed (Firebase) app has no server: the same feature routes run in the browser, see server/browser/entry.js.
const express = require('express');
const FEATURES = require('./features');

function createApp({ staticDir } = {}) {
  const app = express();
  app.use(express.json());
  if (staticDir) app.use(express.static(staticDir));
  for (const name of FEATURES) require(`./features/${name}/routes`)(app);
  return app;
}

module.exports = { createApp };
