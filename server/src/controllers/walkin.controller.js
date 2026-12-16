const service = require('../services/walkin.service');

async function lookup(req, res, next) {
  try {
    res.json(await service.lookup(req.query));
  } catch (err) {
    next(err);
  }
}

async function preview(req, res, next) {
  try {
    res.json(await service.preview(req.body));
  } catch (err) {
    next(err);
  }
}

async function create(req, res, next) {
  try {
    res
      .status(201)
      .json(await service.create(req.user, req.body, req.get('Idempotency-Key')));
  } catch (err) {
    next(err);
  }
}

module.exports = { lookup, preview, create };
