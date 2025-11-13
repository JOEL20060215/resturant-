require("dotenv").config();

const express = require("express");
const cors = require("cors");
const morgan = require("morgan");
const { nanoid } = require("nanoid");
const { db } = require("./database");

const app = express();
const PORT = process.env.PORT || 4000;

const allowedOrigins = process.env.ALLOWED_ORIGINS
  ? process.env.ALLOWED_ORIGINS.split(",").map((origin) => origin.trim())
  : null;

app.use(
  cors({
    origin: (origin, callback) => {
      if (!allowedOrigins || !origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error("Not allowed by CORS"));
      }
    },
    credentials: true,
  })
);

app.use(express.json({ limit: "1mb" }));
app.use(morgan("dev"));

const serializeInvoice = (row) => ({
  id: row.id,
  customerName: row.customerName,
  suiteNumber: row.suiteNumber,
  tableNumber: row.tableNumber,
  checkInDate: row.checkInDate,
  checkOutDate: row.checkOutDate,
  notes: row.notes,
  lineItems: JSON.parse(row.lineItems || "[]"),
  totals: JSON.parse(row.totals || "{}"),
  paymentStatus: row.paymentStatus || "pending",
  paymentMethod: row.paymentMethod || "",
  paidAt: row.paidAt || null,
  updatedAt: row.updatedAt,
});

app.get("/api/health", (req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

app.get("/api/menu", (req, res) => {
  const items = db
    .prepare("SELECT id, name, description, price, taxRate, image FROM menu_items ORDER BY name")
    .all()
    .map((item) => ({
      ...item,
      price: Number(item.price),
      taxRate: Number(item.taxRate),
    }));
  res.json(items);
});

app.get("/api/invoices", (req, res) => {
  const rows = db
    .prepare(
      `SELECT id, customerName, suiteNumber, tableNumber, updatedAt, totals, paymentStatus
         FROM invoices
         ORDER BY datetime(updatedAt) DESC LIMIT 100`
    )
    .all()
    .map((row) => ({
      ...row,
      totals: JSON.parse(row.totals || "{}"),
    }));
  res.json(rows);
});

app.get("/api/invoices/:id", (req, res) => {
  const row = db.prepare("SELECT * FROM invoices WHERE id = ?").get(req.params.id);
  if (!row) {
    return res.status(404).json({ error: "Invoice not found" });
  }
  res.json(serializeInvoice(row));
});

app.post("/api/invoices", (req, res) => {
  const id = nanoid(8);
  const payload = req.body;
  const updatedAt = new Date().toISOString();

  db.prepare(
    `INSERT INTO invoices
      (id, customerName, suiteNumber, tableNumber, checkInDate, checkOutDate, notes, lineItems, totals, paymentStatus, updatedAt)
      VALUES (@id, @customerName, @suiteNumber, @tableNumber, @checkInDate, @checkOutDate, @notes, @lineItems, @totals, @paymentStatus, @updatedAt)`
  ).run({
    id,
    customerName: payload.customerName || "",
    suiteNumber: payload.suiteNumber || "",
    tableNumber: payload.tableNumber || "",
    checkInDate: payload.checkInDate || "",
    checkOutDate: payload.checkOutDate || "",
    notes: payload.notes || "",
    lineItems: JSON.stringify(payload.lineItems || []),
    totals: JSON.stringify(payload.totals || {}),
    paymentStatus: payload.paymentStatus || "pending",
    updatedAt,
  });

  res.status(201).json({ id, updatedAt });
});

app.put("/api/invoices/:id", (req, res) => {
  const existing = db.prepare("SELECT id FROM invoices WHERE id = ?").get(req.params.id);
  if (!existing) {
    return res.status(404).json({ error: "Invoice not found" });
  }

  const updatedAt = new Date().toISOString();
  const payload = req.body;

  db.prepare(
    `UPDATE invoices
     SET customerName = @customerName,
         suiteNumber = @suiteNumber,
         tableNumber = @tableNumber,
         checkInDate = @checkInDate,
         checkOutDate = @checkOutDate,
         notes = @notes,
         lineItems = @lineItems,
         totals = @totals,
         paymentStatus = @paymentStatus,
         paymentMethod = @paymentMethod,
         paidAt = @paidAt,
         updatedAt = @updatedAt
     WHERE id = @id`
  ).run({
    id: req.params.id,
    customerName: payload.customerName || "",
    suiteNumber: payload.suiteNumber || "",
    tableNumber: payload.tableNumber || "",
    checkInDate: payload.checkInDate || "",
    checkOutDate: payload.checkOutDate || "",
    notes: payload.notes || "",
    lineItems: JSON.stringify(payload.lineItems || []),
    totals: JSON.stringify(payload.totals || {}),
    paymentStatus: payload.paymentStatus || "pending",
    paymentMethod: payload.paymentMethod || "",
    paidAt: payload.paidAt || null,
    updatedAt,
  });

  res.json({ id: req.params.id, updatedAt });
});

app.patch("/api/invoices/:id/payment", (req, res) => {
  const existing = db.prepare("SELECT id FROM invoices WHERE id = ?").get(req.params.id);
  if (!existing) {
    return res.status(404).json({ error: "Invoice not found" });
  }

  const { paymentStatus, paymentMethod } = req.body;
  const paidAt = paymentStatus === "paid" ? new Date().toISOString() : null;
  const updatedAt = new Date().toISOString();

  db.prepare(
    `UPDATE invoices
     SET paymentStatus = @paymentStatus,
         paymentMethod = @paymentMethod,
         paidAt = @paidAt,
         updatedAt = @updatedAt
     WHERE id = @id`
  ).run({
    id: req.params.id,
    paymentStatus: paymentStatus || "pending",
    paymentMethod: paymentMethod || "",
    paidAt,
    updatedAt,
  });

  res.json({ id: req.params.id, paymentStatus, paidAt, updatedAt });
});

app.delete("/api/invoices/:id", (req, res) => {
  const result = db.prepare("DELETE FROM invoices WHERE id = ?").run(req.params.id);
  if (result.changes === 0) {
    return res.status(404).json({ error: "Invoice not found" });
  }
  res.status(204).send();
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: "Internal server error" });
});

app.listen(PORT, () => {
  console.log(`Joel Restaurant API listening on port ${PORT}`);
});

