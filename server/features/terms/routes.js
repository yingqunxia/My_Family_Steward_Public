const { handle } = require('../../core/http');
const terms = require('./logic');

module.exports = (app) => {
  app.post('/api/terms', handle((req) => terms.addTerm(req.body)));
  app.put('/api/terms/:id', handle((req) => terms.updateTerm(req.params.id, req.body)));
  app.delete('/api/terms/:id', handle((req) => terms.deleteTerm(req.params.id)));
};
