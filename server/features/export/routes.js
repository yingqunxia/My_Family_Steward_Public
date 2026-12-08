// "Export all data as JSON": a downloadable copy of everything, for backups.
const { handle } = require('../../core/http');
const { snapshot } = require('../../core/meta');

module.exports = (app) => {
  app.get('/api/export', handle(() => snapshot()));
};
