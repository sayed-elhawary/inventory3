require('dotenv').config();
const mongoose = require('mongoose');
const Product = require('../models/Product');
const Client = require('../models/Client');
const Supplier = require('../models/Supplier');
const Invoice = require('../models/Invoice');
const Transaction = require('../models/Transaction');
const StockMovement = require('../models/StockMovement');
const Company = require('../models/Company');
const PosSession = require('../models/PosSession');

const close = (a, b) => Math.abs(Number(a || 0) - Number(b || 0)) > 0.0001;

(async () => {
  await mongoose.connect(process.env.MONGO_URI);
  const report = { generatedAt: new Date().toISOString(), companies: 0, totals: {}, issues: [] };
  report.companies = await Company.countDocuments();
  const openSessions = await PosSession.aggregate([{ $match: { status: 'open' } }, { $group: { _id: '$company', count: { $sum: 1 } } }, { $match: { count: { $gt: 1 } } }]);
  for (const item of openSessions) report.issues.push({ type: 'multiple_open_pos_sessions', company: String(item._id), count: item.count });
  for (const [name, Model] of Object.entries({ products: Product, clients: Client, suppliers: Supplier, invoices: Invoice, transactions: Transaction, stockMovements: StockMovement })) {
    report.totals[name] = await Model.countDocuments();
  }

  const products = await Product.find().select('_id company name currentBalance openingBalance').lean();
  const movementGroups = await StockMovement.aggregate([
    { $group: { _id: { product: '$product', company: '$company' }, quantity: { $sum: '$quantity' } } },
  ]);
  const movementMap = new Map(movementGroups.map((row) => [`${row._id.product}:${row._id.company}`, row.quantity]));
  for (const p of products) {
    const key = `${p._id}:${p.company}`;
    const movementSum = movementMap.get(key);
    if (movementSum !== undefined && close(p.currentBalance, movementSum)) {
      report.issues.push({ type: 'stock_movement_mismatch', product: p.name, company: String(p.company), currentBalance: p.currentBalance, movementSum });
    } else if (movementSum === undefined && Number(p.currentBalance || 0) !== 0) {
      report.issues.push({ type: 'stock_movement_missing', product: p.name, company: String(p.company), currentBalance: p.currentBalance });
    }
    if (Number(p.currentBalance) < 0) report.issues.push({ type: 'negative_stock', product: p.name, company: String(p.company), currentBalance: p.currentBalance });
  }

  const partyGroups = await Transaction.aggregate([
    { $group: {
      _id: { partyType: '$partyType', partyId: '$partyId', company: '$company' },
      debit: { $sum: { $cond: [{ $eq: ['$type', 'debit'] }, '$amount', 0] } },
      credit: { $sum: { $cond: [{ $eq: ['$type', 'credit'] }, '$amount', 0] } },
      adjust: { $sum: { $cond: [{ $eq: ['$type', 'adjust'] }, '$amount', 0] } },
    } },
  ]);
  const partyMap = new Map(partyGroups.map((row) => [`${row._id.partyType}:${row._id.partyId}:${row._id.company}`, row]));
  for (const [partyType, Model] of [['client', Client], ['supplier', Supplier]]) {
    const parties = await Model.find().select('_id company name currentBalance').lean();
    for (const party of parties) {
      const sums = partyMap.get(`${partyType}:${party._id}:${party.company}`);
      if (sums) {
        const ledger = sums.debit - sums.credit + sums.adjust;
        if (close(party.currentBalance, ledger)) report.issues.push({ type: 'party_ledger_mismatch', partyType, party: party.name, company: String(party.company), storedBalance: party.currentBalance, ledgerBalance: ledger });
      } else if (Number(party.currentBalance || 0) !== 0) {
        report.issues.push({ type: 'party_ledger_missing', partyType, party: party.name, company: String(party.company), storedBalance: party.currentBalance });
      }
    }
  }

  const invoices = await Invoice.find().select('company serialNumber subtotal discount total paidAmount remainingAmount items isReturn').lean();
  for (const inv of invoices) {
    const subtotal = (inv.items || []).reduce((sum, item) => sum + Number(item.total || 0), 0);
    const total = Math.max(0, subtotal - Number(inv.discount || 0));
    const remaining = inv.isReturn ? 0 : Math.max(0, total - Number(inv.paidAmount || 0));
    if (close(inv.subtotal, subtotal) || close(inv.total, total) || close(inv.remainingAmount, remaining)) {
      report.issues.push({ type: 'invoice_total_mismatch', invoice: inv.serialNumber, company: String(inv.company), expected: { subtotal, total, remaining }, stored: { subtotal: inv.subtotal, total: inv.total, remaining: inv.remainingAmount } });
    }
  }

  console.log(JSON.stringify(report, null, 2));
  if (report.issues.length) process.exitCode = 2;
})().catch((e) => { console.error(e); process.exitCode = 1; }).finally(async () => { await mongoose.disconnect(); });
