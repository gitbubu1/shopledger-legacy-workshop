var test = require('node:test');
var assert = require('node:assert/strict');
var inventory = require('../lib/inventory');
var orders = require('../lib/orders');

test('stock check accepts the last sellable unit but rejects reserved stock', function () {
  var product = { id: 1, name: 'Rice', stock: 3, reserved: 2 };
  assert.equal(inventory.getSellableStock(product), 1);
  assert.deepEqual(inventory.check([product], [{ id: 1, qty: 1 }]), { ok: true });
  assert.deepEqual(inventory.check([product], [{ id: 1, qty: 2 }]), {
    ok: false,
    msg: 'Rice is out of stock (1 sellable available)'
  });
});

test('stock check accepts a quantity below sellable stock and sale deducts physical stock', function () {
  var product = { id: 1, name: 'Rice', stock: 4, reserved: 2 };
  var items = [{ id: 1, qty: 1 }];
  assert.deepEqual(inventory.check([product], items), { ok: true });
  inventory.reserve([product], items);
  assert.equal(product.stock, 3);
  assert.equal(product.reserved, 2);
  assert.equal(inventory.getSellableStock(product), 1);
});

test('cancelling a sale restores physical stock without changing reservations', function () {
  var product = { id: 1, name: 'Rice', stock: 6, reserved: 2 };
  var db = { products: [product], orders: [], nextOrderId: 1 };
  var items = [{ id: 1, qty: 2 }];
  inventory.reserve(db.products, items);
  var order = orders.add(db, { items: items, paymentMode: 'cash' });
  assert.equal(product.stock, 4);

  var result = orders.cancel(db, order.id, 'Customer cancelled');
  assert.equal(result.ok, true);
  assert.equal(result.order.status, 'cancelled');
  assert.equal(result.order.cancelReason, 'Customer cancelled');
  assert.equal(product.stock, 6);
  assert.equal(product.reserved, 2);
  assert.equal(inventory.getSellableStock(product), 4);
});
