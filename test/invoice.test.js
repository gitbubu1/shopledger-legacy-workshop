var test = require('node:test');
var assert = require('node:assert/strict');
var invoice = require('../lib/invoice');
var pricing = require('../lib/pricing');
var reports = require('../lib/reports');

var items = [
  { id: 1, name: 'Rice', sku: 'RICE', hsn: '1006', price: 640, qty: 1 },
  { id: 2, name: 'Tea', sku: 'TEA', hsn: '0902', price: 140, qty: 2 }
];

test('invoice shows the billed total and GST for a discounted mixed-slab order', function () {
  var billed = pricing.computeTotals(items, 'SAVE10');
  var figures = invoice.computeInvoiceFigures({ items: items, coupon: 'SAVE10', subtotal: billed.subtotal, discount: billed.discount, tax: billed.tax, total: billed.total });
  assert.deepEqual([figures.subtotal, figures.discount, figures.tax, figures.cgst, figures.sgst, figures.total], [920, 92, 74.16, 37.08, 37.08, 902.16]);
  assert.deepEqual(figures.rows.map(function (row) { return [row.gstPercent, row.lineTax]; }), [[5, 28.8], [18, 45.36]]);
});

test('invoice uses HSN slabs used in customer billing', function () {
  var figures = invoice.computeInvoiceFigures({ items: items });
  assert.deepEqual([figures.subtotal, figures.tax, figures.cgst, figures.sgst, figures.total], [920, 82.4, 41.2, 41.2, 1002.4]);
  assert.deepEqual(figures.rows.map(function (row) { return [row.gstPercent, row.lineTax]; }), [[5, 32], [18, 50.4]]);
});

test('invoice applies the capped coupon before tax', function () {
  var bulk = [{ id: 1, name: 'Rice', hsn: '1006', price: 2240, qty: 1 }];
  var figures = invoice.computeInvoiceFigures({ items: bulk, coupon: 'SAVE10' });
  assert.deepEqual([figures.discount, figures.tax, figures.total], [150, 104.5, 2194.5]);
});

test('invoice does not apply inactive or below-minimum coupons', function () {
  var small = [{ name: 'Item', price: 100, qty: 1 }];
  assert.equal(invoice.computeInvoiceFigures({ items: small, coupon: 'DIWALI20' }).discount, 0);
  assert.equal(invoice.computeInvoiceFigures({ items: small, coupon: 'FLAT50' }).discount, 0);
});

test('invoice uses fractional and zero GST rates as billing does', function () {
  var lines = [{ name: 'Fraction', price: 100, qty: 1, gstRate: 0.05 }, { name: 'Zero', price: 100, qty: 1, gstRate: 0 }];
  var figures = invoice.computeInvoiceFigures({ items: lines });
  assert.equal(figures.tax, 5);
  assert.deepEqual(figures.rows.map(function (row) { return row.lineTax; }), [5, 0]);
});

test('invoice uses billing line-tax rounding and splits odd paise', function () {
  var lines = [{ name: 'A', price: 0.03, qty: 1 }, { name: 'B', price: 0.03, qty: 1 }];
  var figures = invoice.computeInvoiceFigures({ items: lines });
  assert.deepEqual(figures.rows.map(function (row) { return row.lineTax; }), [0.01, 0.01]);
  assert.deepEqual([figures.tax, figures.cgst, figures.sgst, figures.total], [0.02, 0.01, 0.01, 0.08]);
  var odd = invoice.computeInvoiceFigures({ items: [], tax: 0.01, total: 0.01 });
  assert.deepEqual([odd.cgst, odd.sgst], [0.01, 0]);
});

test('rendered invoice displays recorded total and separate GST components', function () {
  var html = invoice.render({ id: 7, date: '01/01/2022', items: items, subtotal: 920, discount: 0, tax: 82.4, total: 1002.4 });
  assert.match(html, /Invoice Total<\/td><td class="r">₹1002\.40/);
  assert.match(html, /CGST<\/td><td class="r">₹41\.20/);
  assert.match(html, /SGST<\/td><td class="r">₹41\.20/);
  assert.doesNotMatch(html, /Accountant Reconciliation Notice/);
});

test('invoice preserves recorded figures when present, including zero values', function () {
  var figures = invoice.computeInvoiceFigures({ items: items, subtotal: 0, discount: 0, tax: 0, total: 0 });
  assert.deepEqual([figures.subtotal, figures.discount, figures.tax, figures.total], [0, 0, 0, 0]);
});

test('reconciliation uses recorded invoice totals and skips cancelled orders', function () {
  var billed = pricing.computeTotals(items, '');
  var order = { id: 7, date: '01/01/2022', items: items, subtotal: billed.subtotal, discount: billed.discount, tax: billed.tax, total: billed.total };
  var result = reports.getGstReconciliation({ orders: [order, { id: 8, status: 'cancelled' }] });
  assert.deepEqual([result.totalChecked, result.mismatchCount, result.totalDelta], [1, 0, 0]);
  assert.deepEqual([result.rows[0].ledgerTax, result.rows[0].invoiceTax, result.rows[0].ledgerTotal, result.rows[0].invoiceTotal, result.rows[0].matched], [82.4, 82.4, 1002.4, 1002.4, true]);
});
