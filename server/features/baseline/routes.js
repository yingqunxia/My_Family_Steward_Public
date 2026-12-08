const { handle } = require('../../core/http');
const baseline = require('./logic');

module.exports = (app) => {
  app.get('/api/classes', handle(() => baseline.listClasses()));
  app.post('/api/classes', handle((req) => baseline.addClass(req.body)));
  app.put('/api/classes/:id', handle((req) => baseline.updateClass(req.params.id, req.body)));
  app.put('/api/classes/:id/from-week/:week', handle((req) => baseline.updateClassFromWeek(req.params.id, req.params.week, req.body)));
  app.delete('/api/classes/:id', handle((req) => baseline.deleteClass(req.params.id)));
};
