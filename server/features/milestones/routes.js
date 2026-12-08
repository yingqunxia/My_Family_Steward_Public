const { handle } = require('../../core/http');
const milestones = require('./logic');

module.exports = (app) => {
  app.get('/api/milestones', handle(() => milestones.listMilestones()));
  app.post('/api/milestones', handle((req) => milestones.addMilestone(req.body)));
  app.put('/api/milestones/:id', handle((req) => milestones.updateMilestone(req.params.id, req.body)));
  app.delete('/api/milestones/:id', handle((req) => milestones.deleteMilestone(req.params.id)));
};
