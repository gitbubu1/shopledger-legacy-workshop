var test = require('node:test');
var assert = require('node:assert/strict');
var orders = require('../lib/orders');
var ledger = require('../lib/ledger');

var history = { orders: [
  { id: 1, date: '28/12/2021' },
  { id: 2, date: '05/01/2022' },
  { id: 3, date: '02/02/2022' }
] };

function ids(filters) {
  return orders.list(history, filters).map(function (order) { return order.id; });
}

function meera() {
  return { nextSettlementId: 1, customers: [
    { id: 1, name: 'Meera Joshi', openingBalance: 0, totalBilled: 2432.01, totalSettled: 1200 }
  ] };
}

test('history sorts newest first across months and years', function () {
  assert.deepEqual(ids(), [3, 2, 1]);
});

test('history includes both boundaries of a cross-year range', function () {
  assert.deepEqual(ids({ from: '2021-12-28', to: '2022-01-05' }), [2, 1]);
  assert.deepEqual(ids({ from: '05/01/2022', to: '2022-01-05' }), [2]);
});

test('empty date bounds do not filter and inverted ranges return no orders', function () {
  assert.deepEqual(ids({ from: '', to: '' }), [3, 2, 1]);
  assert.deepEqual(ids({ from: '2022-01-05', to: '2021-12-28' }), []);
});

test('a ₹500 settlement updates Meera’s balance for string and number inputs', function () {
  ['500', 500].forEach(function (amount) {
    var result = ledger.recordSettlement(meera(), 1, amount);
    assert.equal(result.ok, true);
    assert.equal(result.settlement.amount, 500);
    assert.equal(result.customer.totalSettled, 1700);
    assert.equal(result.customer.balance, 732.01);
  });
});

test('settlement totals preserve paise across repeated payments', function () {
  var db = meera();
  ledger.recordSettlement(db, 1, '0.10');
  var result = ledger.recordSettlement(db, 1, 0.20);
  assert.equal(result.customer.totalSettled, 1200.30);
  assert.equal(result.customer.balance, 1231.71);
});
