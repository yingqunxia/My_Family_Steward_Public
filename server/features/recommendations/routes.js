const { handle } = require('../../core/http');
const insights = require('./insights');
const rules = require('./rules');

module.exports = (app) => {
  app.get('/api/insights', handle((req) => insights.analyse(req.query.date, req.query.person)));

  app.post('/api/rules', handle((req) => rules.addRule(req.body)));
  app.put('/api/rules/:id', handle((req) => rules.updateRule(req.params.id, req.body)));
  app.delete('/api/rules/:id', handle((req) => rules.deleteRule(req.params.id)));
};
