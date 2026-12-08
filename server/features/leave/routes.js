const { handle } = require('../../core/http');
const leave = require('./logic');

module.exports = (app) => {
  app.get('/api/leave-sort', handle(() => leave.listLeaveSort()));
  app.put('/api/leave-sort', handle((req) => leave.setLeaveSort(req.body.sort)));

  app.get('/api/leave-classes', handle(() => leave.listLeaveClasses()));
  app.put('/api/leave-classes', handle((req) => leave.setLeaveClasses(req.body.classes)));

  app.get('/api/leaves', handle(() => leave.listLeaves()));
  app.post('/api/leaves', handle((req) => leave.addLeave(req.body)));
  app.put('/api/leaves/:id', handle((req) => leave.updateLeave(req.params.id, req.body)));
  app.delete('/api/leaves/:id', handle((req) => leave.deleteLeave(req.params.id)));
};
