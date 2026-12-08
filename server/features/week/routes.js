const { handle } = require('../../core/http');
const { getMeta } = require('../../core/meta');
const week = require('./logic');

module.exports = (app) => {
  app.get('/api/meta', handle(() => getMeta()));
  app.get('/api/week', handle((req) => week.getWeek(req.query.date)));

  app.post('/api/weeks/:date/events', handle((req) => week.addWeekEvent(req.params.date, req.body)));
  app.put('/api/weeks/:date/events/:id', handle((req) => week.updateWeekEvent(req.params.date, req.params.id, req.body)));
  app.delete('/api/weeks/:date/events/:id', handle((req) => week.deleteWeekEvent(req.params.date, req.params.id)));
  app.post('/api/weeks/:date/events/:id/restore', handle((req) => week.restoreWeekEvent(req.params.date, req.params.id)));
  app.put('/api/weeks/:date/notes/:day', handle((req) => week.setWeekNote(req.params.date, req.params.day, req.body.text)));
  app.post('/api/weeks/:date/events/:id/reschedule', handle((req) => week.moveToPending(req.params.date, req.params.id, req.body.reason)));
  app.delete('/api/weeks/:date/pending/:pid', handle((req) => week.deletePending(req.params.date, req.params.pid)));
};
