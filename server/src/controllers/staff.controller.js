const staffService = require('../services/staff.service');

async function list(req, res, next) {
  try {
    const data = await staffService.list(req.user, req.query);
    res.json(data);
  } catch (err) {
    next(err);
  }
}

async function setStatus(req, res, next) {
  try {
    const data = await staffService.setStatus(req.user, req.params.id, req.body);
    res.json(data);
  } catch (err) {
    next(err);
  }
}

module.exports = { list, setStatus };