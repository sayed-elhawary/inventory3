const mongoose = require('mongoose');

/**
 * Run one write endpoint inside a MongoDB transaction. Response JSON is held
 * until commit succeeds so clients are never told that a rolled-back write won.
 * Requires MongoDB replica set (configured by docker-compose.yml).
 */
function transactional(handler) {
  return async (req, res, next) => {
    const originalJson = res.json.bind(res);
    let queued = null;
    res.json = (body) => {
      queued = { status: res.statusCode, body };
      return res;
    };

    try {
      await mongoose.connection.transaction(async () => {
        queued = null;
        await handler(req, res, next);
        if (res.statusCode >= 400) {
          const error = new Error(queued?.body?.message || 'تم إلغاء العملية بسبب خطأ');
          error.status = res.statusCode;
          error.rollbackResponse = queued;
          throw error;
        }
      });
      res.json = originalJson;
      if (queued) return res.status(queued.status).json(queued.body);
      return res.end();
    } catch (error) {
      res.json = originalJson;
      if (error.rollbackResponse) {
        return res.status(error.rollbackResponse.status).json(error.rollbackResponse.body);
      }
      return next(error);
    }
  };
}

module.exports = transactional;
