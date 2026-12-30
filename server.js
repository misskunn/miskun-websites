"use strict";
require("dotenv").config();

const express = require("express");
const cors = require("cors");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const { MongoClient, ObjectId } = require("mongodb");
const path = require("path");

const app = express();
app.use(express.json({ limit: "2mb" }));

const DEFAULT_DEV_ORIGINS = [
  "http://localhost:8081", "http://localhost:8082",
  "http://localhost:8083", "http://localhost:8084",
  "http://localhost:8085", "http://localhost:8086",
  "http://localhost:8087"
];
const envOrigins = (process.env.ALLOWED_ORIGINS || "")
  .split(",").map(x => x.trim().replace(/\/+$/, "")).filter(Boolean);
const allowedOrigins = Array.from(new Set([...envOrigins, ...DEFAULT_DEV_ORIGINS]));

app.use(cors({
  origin(origin, cb) {
    if (!origin) return cb(null, true);
    const clean = origin.replace(/\/+$/, "");
    if (allowedOrigins.includes(clean)) return cb(null, true);
    return cb(new Error(`Origin not allowed by CORS: ${clean}`));
  },
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "Idempotency-Key"]
}));

const PROJECTS = ["drink", "restaurant", "lamp", "delivery", "creative", "gallery", "solar"];
let db;
let mongoClient;
const col = name => db.collection(name);
const projectFrom = req => req.params.project;
const validProject = p => PROJECTS.includes(p);
const fail = (res, status, message) => res.status(status).json({ success: false, message });

function auth(req, res, next) {
  const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!token) return fail(res, 401, "Authorization token required");
  try {
    const data = jwt.verify(token, process.env.JWT_SECRET);
    if (data.role !== "admin") return fail(res, 401, "Unauthorized");
    req.admin = data;
    next();
  } catch {
    return fail(res, 401, "Please sign in again");
  }
}

app.get("/", (_req, res) => res.json({ success: true, name: "MISKUN Shared API", projects: PROJECTS }));
app.get("/admin.html", (_req, res) => res.sendFile(path.join(__dirname, "admin.html")));
app.get("/api/health", (_req, res) => res.json({ success: true, database: db ? "connected" : "disconnected" }));

app.post("/api/admin/login", async (req, res, next) => {
  try {
    const { username, password } = req.body || {};
    if (!username || !password || username !== process.env.ADMIN_USERNAME) {
      return fail(res, 401, "Invalid username or password");
    }
    const hash = process.env.ADMIN_PASSWORD_HASH || "";
    if (!hash || !(await bcrypt.compare(password, hash))) {
      return fail(res, 401, "Invalid username or password");
    }
    const token = jwt.sign({ role: "admin" }, process.env.JWT_SECRET, { expiresIn: "4h" });
    res.json({ success: true, token });
  } catch (e) { next(e); }
});

// DRINK original catalog import. Imports only if the DRINK catalog is empty.
app.post("/api/admin/drink/products/bulk", auth, async (req, res, next) => {
  try {
    const products = req.body && req.body.products;
    if (!Array.isArray(products) || products.length !== 64) {
      return fail(res, 400, "Expected exactly 64 original DRINK products.");
    }
    const existing = await col("products").countDocuments({ project: "drink" });
    if (existing > 0) {
      return fail(res, 409, `DRINK already has ${existing} products. Import cancelled to prevent duplicates.`);
    }

    const now = new Date();
    const docs = products.map((p, i) => {
      if (!p || typeof p.name !== "string" || !p.name.trim()) {
        throw new Error(`Invalid product at position ${i + 1}`);
      }
      const price = Number(p.price);
      if (!Number.isFinite(price) || price < 0) {
        throw new Error(`Invalid price at position ${i + 1}`);
      }
      return {
        project: "drink",
        id: String(p.id || `drink-${i}`),
        name: p.name.trim(),
        description: String(p.description || "").trim(),
        category: String(p.category || "General").trim(),
        emoji: String(p.emoji || "🥤").trim(),
        price,
        stock: 0,
        image: "",
        img: String(p.img || ""),
        active: true,
        createdAt: now,
        updatedAt: now
      };
    });

    const inserted = await col("products").insertMany(docs, { ordered: true });
    res.status(201).json({
      success: true,
      count: inserted.insertedCount,
      message: "Original DRINK catalog imported. Set verified stock before accepting orders."
    });
  } catch (e) {
    if (/^Invalid (product|price)/.test(String(e.message || ""))) return fail(res, 400, e.message);
    next(e);
  }
});

// Public catalog
app.get("/api/:project/products", async (req, res, next) => {
  try {
    const p = projectFrom(req);
    if (!validProject(p)) return fail(res, 404, "Unknown project");
    const products = await col("products")
      .find({ project: p, active: { $ne: false } })
      .sort({ createdAt: -1 }).toArray();
    res.json({ success: true, count: products.length, products });
  } catch (e) { next(e); }
});

async function listAllProductsHandler(req, res, next) {
  try {
    const p = projectFrom(req);
    if (!validProject(p)) return fail(res, 404, "Unknown project");
    const products = await col("products").find({ project: p }).sort({ createdAt: -1 }).toArray();
    res.json({ success: true, count: products.length, products });
  } catch (e) { next(e); }
}

async function createProductHandler(req, res, next) {
  try {
    const p = projectFrom(req);
    if (!validProject(p)) return fail(res, 404, "Unknown project");
    const b = req.body || {};
    if (typeof b.name !== "string" || !b.name.trim()) return fail(res, 400, "Product name is required");
    const price = Number(b.price);
    const stock = Number(b.stock ?? 0);
    if (!Number.isFinite(price) || price < 0) return fail(res, 400, "Invalid price");
    if (!Number.isFinite(stock) || stock < 0) return fail(res, 400, "Invalid stock");
    const doc = {
      project: p, name: b.name.trim(),
      description: String(b.description || "").trim(),
      category: String(b.category || "General").trim(),
      emoji: String(b.emoji || "✦").trim(),
      price, stock: Math.floor(stock),
      image: String(b.image || "").trim(),
      active: b.active !== false,
      createdAt: new Date(), updatedAt: new Date()
    };
    const r = await col("products").insertOne(doc);
    res.status(201).json({ success: true, product: { _id: r.insertedId, ...doc } });
  } catch (e) { next(e); }
}

async function updateProductHandler(req, res, next) {
  try {
    const p = projectFrom(req);
    if (!validProject(p) || !ObjectId.isValid(req.params.id)) return fail(res, 400, "Invalid request");
    const b = req.body || {};
    const updates = {};
    for (const k of ["name", "description", "category", "image", "emoji"]) {
      if (b[k] !== undefined) updates[k] = String(b[k]).trim();
    }
    for (const k of ["price", "stock"]) {
      if (b[k] !== undefined) {
        const n = Number(b[k]);
        if (!Number.isFinite(n) || n < 0) return fail(res, 400, `Invalid ${k}`);
        updates[k] = k === "stock" ? Math.floor(n) : n;
      }
    }
    if (b.active !== undefined) updates.active = !!b.active;
    updates.updatedAt = new Date();
    const r = await col("products").updateOne(
      { _id: new ObjectId(req.params.id), project: p }, { $set: updates }
    );
    if (!r.matchedCount) return fail(res, 404, "Product not found in this project");
    res.json({ success: true });
  } catch (e) { next(e); }
}

async function deleteProductHandler(req, res, next) {
  try {
    const p = projectFrom(req);
    if (!validProject(p) || !ObjectId.isValid(req.params.id)) return fail(res, 400, "Invalid request");
    const r = await col("products").deleteOne({ _id: new ObjectId(req.params.id), project: p });
    if (!r.deletedCount) return fail(res, 404, "Product not found");
    res.json({ success: true });
  } catch (e) { next(e); }
}

app.get("/api/admin/:project/products", auth, listAllProductsHandler);
app.post("/api/admin/:project/products", auth, createProductHandler);
app.put("/api/admin/:project/products/:id", auth, updateProductHandler);
app.delete("/api/admin/:project/products/:id", auth, deleteProductHandler);
app.post("/api/:project/products", auth, createProductHandler);
app.put("/api/:project/products/:id", auth, updateProductHandler);
app.delete("/api/:project/products/:id", auth, deleteProductHandler);

const IDEMPOTENCY_KEY_RE = /^[A-Za-z0-9._:-]{8,128}$/;

function isUnsupportedTransactionError(err) {
  if (!err) return false;
  const msg = String(err.message || "").toLowerCase();
  if (Array.isArray(err.errorLabels) && err.errorLabels.includes("UnknownTransactionCommitResult")) return false;
  return err.code === 20 ||
    msg.includes("transaction numbers are only allowed on a replica set member or mongos") ||
    msg.includes("transactions are not supported") ||
    msg.includes("does not support transactions");
}

function isObjectIdHex(value) {
  return typeof value === "string" &&
    /^[0-9a-fA-F]{24}$/.test(value.trim()) && ObjectId.isValid(value.trim());
}

// Fix: legacy cart IDs like "drink-0" now fall back to exact name matching.
async function resolveProjectProduct(project, rawItem, session) {
  const opts = session ? { session } : {};
  const rawId = typeof (rawItem.productId || rawItem.id) === "string"
    ? String(rawItem.productId || rawItem.id).trim() : "";

  if (rawId && isObjectIdHex(rawId)) {
    const byId = await col("products").findOne(
      { _id: new ObjectId(rawId), project, active: { $ne: false } }, opts
    );
    if (byId) return byId;
  }

  if (typeof rawItem.name === "string" && rawItem.name.trim()) {
    const matches = await col("products")
      .find({ name: rawItem.name.trim(), project, active: { $ne: false } }, opts)
      .limit(2).toArray();
    if (matches.length === 1) return matches[0];
    if (matches.length > 1) return { ambiguous: true, name: rawItem.name.trim() };
  }
  return null;
}

async function rollbackStockReservations(reservations) {
  for (let i = reservations.length - 1; i >= 0; i--) {
    const r = reservations[i];
    try {
      await col("products").updateOne(
        { _id: r.productId, project: r.project },
        { $inc: { stock: r.quantity }, $set: { updatedAt: new Date() } }
      );
    } catch (e) {
      console.error("Stock rollback failed for product", String(r.productId), e);
    }
  }
}

app.post("/api/:project/orders", async (req, res, next) => {
  const rawKey = req.headers["idempotency-key"] || (req.body && req.body.idempotencyKey);
  const idempotencyKey = typeof rawKey === "string" ? rawKey.trim() : "";

  try {
    const p = projectFrom(req);
    if (!validProject(p)) return fail(res, 404, "Unknown project");
    const b = req.body || {};
    if (!Array.isArray(b.items) || !b.items.length) return fail(res, 400, "Your cart is empty");
    if (typeof b.customerName !== "string" || !b.customerName.trim()) {
      return fail(res, 400, "Customer name is required");
    }
    if (idempotencyKey && !IDEMPOTENCY_KEY_RE.test(idempotencyKey)) {
      return fail(res, 400, "Invalid idempotency key format");
    }

    if (idempotencyKey) {
      const prior = await col("orders").findOne({ project: p, idempotencyKey });
      if (prior) return res.json({
        success: true, orderId: String(prior._id), order: prior, idempotentReplay: true
      });
      try {
        await col("idempotency_keys").insertOne({
          project: p, key: idempotencyKey, status: "in_progress", createdAt: new Date()
        });
      } catch (e) {
        if (e.code === 11000) return fail(res, 409, "An identical order is already being processed");
        throw e;
      }
    }

    const executeOrder = async session => {
      const opts = session ? { session } : {};
      const verifiedItems = [];
      const reservations = [];
      let total = 0;

      const reject = async (status, message) => {
        if (!session && reservations.length) await rollbackStockReservations(reservations);
        return { errorStatus: status, errorMessage: message };
      };

      try {
        for (const item of b.items) {
          const qty = Number(item.quantity);
          if (!Number.isInteger(qty) || qty <= 0) {
            return reject(400, `Invalid quantity for item "${String(item.name || "item")}": must be a positive integer`);
          }
          const product = await resolveProjectProduct(p, item, session);
          if (product && product.ambiguous) {
            return reject(409, `Ambiguous product name "${product.name}" in ${p}; please refresh and select from the catalog.`);
          }
          if (!product) {
            return reject(400, `Product "${String(item.name || item.productId || "item")}" was not found in the ${p} catalog. Please refresh and try again.`);
          }

          const tracked = product.stock !== undefined && product.stock !== null;
          if (tracked) {
            const stock = Number(product.stock);
            if (!Number.isFinite(stock) || stock < 0) return reject(409, `Invalid stock state for "${product.name}".`);
            if (stock < qty) return reject(400, `Insufficient stock for "${product.name}" (available: ${stock})`);
            const changed = await col("products").updateOne(
              { _id: product._id, project: p, stock: { $gte: qty } },
              { $inc: { stock: -qty }, $set: { updatedAt: new Date() } }, opts
            );
            if (!changed.matchedCount) return reject(409, `Could not reserve stock for "${product.name}". Please refresh and try again.`);
            reservations.push({ productId: product._id, project: p, quantity: qty });
          }

          const price = Math.max(0, Number(product.price) || 0);
          total += price * qty;
          verifiedItems.push({
            productId: String(product._id), isDemo: Boolean(item.isDemo),
            stockTracked: tracked, name: product.name, quantity: qty, price
          });
        }

        const order = {
          project: p, customerName: b.customerName.trim(),
          phone: String(b.phone || "").trim(), address: String(b.address || "").trim(),
          items: verifiedItems, total, priceSource: "mongodb_verified",
          status: "received", ...(idempotencyKey ? { idempotencyKey } : {}),
          createdAt: new Date()
        };
        const inserted = await col("orders").insertOne(order, opts);
        return { orderId: String(inserted.insertedId), order };
      } catch (e) {
        if (!session && reservations.length) await rollbackStockReservations(reservations);
        throw e;
      }
    };

    let result;
    if (mongoClient && typeof mongoClient.startSession === "function") {
      const session = mongoClient.startSession();
      let transactionUnsupported = false;
      try {
        await session.withTransaction(async () => {
          result = await executeOrder(session);
          if (result && result.errorStatus) throw Object.assign(new Error(result.errorMessage), {
            orderValidationStatus: result.errorStatus
          });
        });
      } catch (e) {
        if (e.orderValidationStatus) {
          result = { errorStatus: e.orderValidationStatus, errorMessage: e.message };
        } else if (isUnsupportedTransactionError(e)) {
          transactionUnsupported = true;
        } else {
          throw e;
        }
      } finally {
        await session.endSession();
      }
      if (transactionUnsupported) result = await executeOrder(null);
    } else {
      result = await executeOrder(null);
    }

    if (result && result.errorStatus) {
      if (idempotencyKey) await col("idempotency_keys").deleteOne({ project: p, key: idempotencyKey }).catch(() => {});
      return fail(res, result.errorStatus, result.errorMessage);
    }

    if (idempotencyKey) {
      await col("idempotency_keys").updateOne(
        { project: p, key: idempotencyKey },
        { $set: { status: "completed", orderId: result.orderId, completedAt: new Date() } }
      ).catch(() => {});
    }
    res.status(201).json({ success: true, orderId: result.orderId, order: result.order });
  } catch (e) { next(e); }
});

app.post("/api/:project/messages", async (req, res, next) => {
  try {
    const p = projectFrom(req);
    if (!validProject(p)) return fail(res, 404, "Unknown project");
    const b = req.body || {};
    if (!String(b.name || "").trim() || !String(b.message || "").trim()) {
      return fail(res, 400, "Name and message are required");
    }
    const r = await col("messages").insertOne({
      project: p, name: String(b.name).trim(),
      email: String(b.email || "").trim(), message: String(b.message).trim(),
      createdAt: new Date()
    });
    res.status(201).json({ success: true, id: String(r.insertedId) });
  } catch (e) { next(e); }
});

app.get("/api/admin/:project/orders", auth, async (req, res, next) => {
  try {
    const p = projectFrom(req);
    if (!validProject(p)) return fail(res, 404, "Unknown project");
    const orders = await col("orders").find({ project: p }).sort({ createdAt: -1 }).limit(500).toArray();
    res.json({ success: true, count: orders.length, orders });
  } catch (e) { next(e); }
});

app.get("/api/admin/:project/messages", auth, async (req, res, next) => {
  try {
    const p = projectFrom(req);
    if (!validProject(p)) return fail(res, 404, "Unknown project");
    const messages = await col("messages").find({ project: p }).sort({ createdAt: -1 }).limit(200).toArray();
    res.json({ success: true, messages });
  } catch (e) { next(e); }
});

app.use((_req, res) => fail(res, 404, "Route not found"));
app.use((err, _req, res, _next) => {
  console.error(err);
  if (err && String(err.message || "").startsWith("Origin not allowed")) {
    return res.status(403).json({ success: false, message: err.message });
  }
  res.status(500).json({ success: false, message: "Server error" });
});

(async () => {
  if (!process.env.MONGODB_URI || !process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error("Set MONGODB_URI and a JWT_SECRET of at least 32 characters");
  }
  if (!process.env.ADMIN_USERNAME || !process.env.ADMIN_PASSWORD_HASH) {
    throw new Error("Set ADMIN_USERNAME and ADMIN_PASSWORD_HASH before starting the API");
  }
  mongoClient = new MongoClient(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 15000 });
  await mongoClient.connect();
  db = mongoClient.db(process.env.DB_NAME || "miskun_shared");
  await db.command({ ping: 1 });
  const indexName = await col("idempotency_keys").createIndex(
    { project: 1, key: 1 }, { unique: true }
  );
  const indexes = await col("idempotency_keys").indexes();
  const hasUnique = indexes.some(i => i.unique && i.key && i.key.project === 1 && i.key.key === 1);
  if (!hasUnique) throw new Error(`Failed to verify unique idempotency index (created: ${indexName})`);
  const port = process.env.PORT || 5000;
  app.listen(port, () => console.log(`MISKUN Shared API listening on ${port}`));
})().catch(e => {
  console.error("Startup failed:", e.message);
  process.exit(1);
});
