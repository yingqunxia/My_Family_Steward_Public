const { handle } = require('../../core/http');
const goals = require('./logic');

module.exports = (app) => {
  app.post('/api/goals', handle((req) => goals.addGoal(req.body)));
  app.put('/api/goals/:id', handle((req) => goals.updateGoal(req.params.id, req.body)));
  app.delete('/api/goals/:id', handle((req) => goals.deleteGoal(req.params.id)));
};
