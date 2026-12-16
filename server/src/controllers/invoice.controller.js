const invoiceService = require('../services/invoice.service');

async function list(req, res, next) {
  try {
    const data = await invoiceService.list(req.query);
    res.json(data);
  } catch (err) {
    next(err);
  }
}

async function getByBooking(req, res, next) {
  try {
    const data = await invoiceService.getByBooking(req.params.maLH);
    res.json(data);
  } catch (err) {
    next(err);
  }
}

async function preview(req, res, next) {
  try {
    const data = await invoiceService.preview(req.params.maLH);
    res.json(data);
  } catch (err) {
    next(err);
  }
}

async function create(req, res, next) {
  try {
    const data = await invoiceService.create(req.user, req.body);
    res.status(201).json(data);
  } catch (err) {
    next(err);
  }
}

module.exports = { list, getByBooking, preview, create };