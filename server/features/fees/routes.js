const { handle } = require('../../core/http');
const fees = require('./logic');

module.exports = (app) => {
  app.get('/api/fee-classes', handle(() => fees.listFeeClasses()));
  app.put('/api/fee-classes', handle((req) => fees.setFeeClasses(req.body.classes)));

  app.get('/api/fee-sort', handle(() => fees.listFeeSort()));
  app.put('/api/fee-sort', handle((req) => fees.setFeeSort(req.body.sort)));

  app.get('/api/fees', handle(() => fees.listFees()));
  app.post('/api/fees', handle((req) => fees.addFee(req.body)));
  app.put('/api/fees/:id', handle((req) => fees.updateFee(req.params.id, req.body)));
  app.delete('/api/fees/:id', handle((req) => fees.deleteFee(req.params.id)));
};
