const assert = require('node:assert/strict');
const { test } = require('node:test');
const { seedProject, useTestBackend } = require('../../support/fixtures.cjs');

const fixture = useTestBackend({ signIn: false });

test('A customer invoice links to a sales order and survives deletion of the order', async () => {
  const { pool } = fixture;
  const projectId = await seedProject(pool, 'Customer billing');
  const { rows: [order] } = await pool.query(
    'INSERT INTO sales_orders (project_id, total_amount) VALUES ($1, 280.55) RETURNING id, status', [projectId],
  );
  assert.equal(order.status, 'draft');
  const { rows: [invoice] } = await pool.query(
    `INSERT INTO customer_invoices (project_id, sales_order_id, invoice_number, amount, status)
     VALUES ($1, $2, 'SCENARIO-INV-1', 280.55, 'sent') RETURNING id, sales_order_id`,
    [projectId, order.id],
  );
  assert.equal(invoice.sales_order_id, order.id);
  await pool.query('DELETE FROM sales_orders WHERE id = $1', [order.id]);
  const { rows } = await pool.query('SELECT sales_order_id, amount, status FROM customer_invoices WHERE id = $1', [invoice.id]);
  assert.deepEqual(rows, [{ sales_order_id: null, amount: '280.55', status: 'sent' }]);
});

test('Paying a vendor bill retains its linked purchase order and decimal amount', async () => {
  const { pool } = fixture;
  const projectId = await seedProject(pool, 'Vendor billing');
  const { rows: [order] } = await pool.query(
    "INSERT INTO purchase_orders (project_id, total_amount, status) VALUES ($1, 63.70, 'confirmed') RETURNING id",
    [projectId],
  );
  const { rows: [bill] } = await pool.query(
    `INSERT INTO vendor_bills (project_id, purchase_order_id, bill_number, amount, status)
     VALUES ($1, $2, 'SCENARIO-BILL-1', 63.70, 'received') RETURNING id`,
    [projectId, order.id],
  );
  const { rows } = await pool.query(
    "UPDATE vendor_bills SET status = 'paid' WHERE id = $1 RETURNING purchase_order_id, amount, status", [bill.id],
  );
  assert.deepEqual(rows, [{ purchase_order_id: order.id, amount: '63.70', status: 'paid' }]);
});
