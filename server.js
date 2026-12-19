
"use strict";

require("dotenv").config();

const express = require("express");
const cors = require("cors");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const { MongoClient, ObjectId } = require("mongodb");
const path = require("path");

const app = express();

app.use(express.json({ limit: "1mb" }));

// --------------------------------------------------
// CONFIGURATION
// --------------------------------------------------

const PROJECTS = [
  "drink",
  "restaurant",
  "lamp",
  "delivery",
  "creative",
  "gallery",
  "solar"
];

const DEFAULT_DEV_ORIGINS = [
  "http://localhost:8081",
  "http://localhost:8082",
  "http://localhost:8083",
  "http://localhost:8084",
  "http://localhost:8085",
  "http://localhost:8086",
  "http://localhost:8087"
];

const envOrigins = (process.env.ALLOWED_ORIGINS || "")
  .split(",")
  .map(x => x.trim().replace(/\/+$/, ""))
  .filter(Boolean);

const allowedOrigins = [
  ...new Set([...envOrigins, ...DEFAULT_DEV_ORIGINS])
];

app.use(cors({
  origin(origin, callback) {
    if (!origin) return callback(null, true);

    const cleanOrigin = origin.replace(/\/+$/, "");

    if (allowedOrigins.includes(cleanOrigin)) {
      return callback(null, true);
    }

    return callback(
      new Error(`Origin not allowed by CORS: ${cleanOrigin}`)
    );
  },
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: [
    "Content-Type",
    "Authorization",
    "Idempotency-Key"
  ]
}));

let db;
let mongoClient;

const col = name => db.collection(name);

const projectFrom = req => req.params.project;

function validProject(project) {
  return PROJECTS.includes(project);
}

function fail(res, status, message) {
  return res.status(status).json({
    success: false,
    message
  });
}

// --------------------------------------------------
// AUTHENTICATION
// --------------------------------------------------

function auth(req, res, next) {
  const token = (req.headers.authorization || "")
    .replace(/^Bearer\s+/i, "");

  if (!token) {
    return fail(res, 401, "Authorization token required");
  }

  try {
    const data = jwt.verify(token, process.env.JWT_SECRET);

    if (data.role !== "admin") {
      return fail(res, 401, "Unauthorized");
    }

    req.admin = data;
    next();
  } catch {
    return fail(res, 401, "Please sign in again");
  }
}

app.get("/", (_req, res) => {
  res.json({
    success: true,
    name: "MISKUN Shared API",
    projects: PROJECTS
  });
});

app.get("/admin.html", (_req, res) => {
  res.sendFile(path.join(__dirname, "admin.html"));
});

app.get("/api/health", (_req, res) => {
  res.json({
    success: true,
    database: db ? "connected" : "disconnected"
  });
});

// --------------------------------------------------
// ADMIN LOGIN
// --------------------------------------------------

app.post("/api/admin/login", async (req, res, next) => {
  try {
    const { username, password } = req.body || {};

    if (
      typeof username !== "string" ||
      typeof password !== "string" ||
      username !== process.env.ADMIN_USERNAME
    ) {
      return fail(res, 401, "Invalid username or password");
    }

    const hash = process.env.ADMIN_PASSWORD_HASH || "";

    if (!hash || !(await bcrypt.compare(password, hash))) {
      return fail(res, 401, "Invalid username or password");
    }

    const token = jwt.sign(
      { role: "admin" },
      process.env.JWT_SECRET,
      { expiresIn: "4h" }
    );

    res.json({
      success: true,
      token
    });
  } catch (error) {
    next(error);
  }
});

// --------------------------------------------------
// PUBLIC PRODUCTS
// --------------------------------------------------

app.get("/api/:project/products", async (req, res, next) => {
  try {
    const project = projectFrom(req);

    if (!validProject(project)) {
      return fail(res, 404, "Unknown project");
    }

    const products = await col("products")
      .find({
        project,
        active: { $ne: false }
      })
      .sort({ createdAt: -1 })
      .toArray();

    res.json({
      success: true,
      count: products.length,
      products
    });
  } catch (error) {
    next(error);
  }
});

// --------------------------------------------------
// ADMIN PRODUCT CRUD
// --------------------------------------------------

async function listAllProductsHandler(req, res, next) {
  try {
    const project = projectFrom(req);

    if (!validProject(project)) {
      return fail(res, 404, "Unknown project");
    }

    const products = await col("products")
      .find({ project })
      .sort({ createdAt: -1 })
      .toArray();

    res.json({
      success: true,
      count: products.length,
      products
    });
  } catch (error) {
    next(error);
  }
}

async function createProductHandler(req, res, next) {
  try {
    const project = projectFrom(req);

    if (!validProject(project)) {
      return fail(res, 404, "Unknown project");
    }

    const body = req.body || {};

    if (
      typeof body.name !== "string" ||
      !body.name.trim()
    ) {
      return fail(res, 400, "Product name is required");
    }

    const price = Number(body.price);
    const stock = Number(body.stock ?? 0);

    if (!Number.isFinite(price) || price < 0) {
      return fail(res, 400, "Invalid price");
    }

    if (!Number.isFinite(stock) || stock < 0) {
      return fail(res, 400, "Invalid stock");
    }

    const doc = {
      project,
      name: body.name.trim(),
      description: String(body.description || "").trim(),
      category: String(body.category || "General").trim(),
      emoji: String(body.emoji || "✦").trim(),
      price,
      stock: Math.floor(stock),
      image: String(body.image || "").trim(),
      active: body.active !== false,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    const result = await col("products").insertOne(doc);

    res.status(201).json({
      success: true,
      product: {
        _id: result.insertedId,
        ...doc
      }
    });
  } catch (error) {
    next(error);
  }
}

async function updateProductHandler(req, res, next) {
  try {
    const project = projectFrom(req);
    const id = req.params.id;

    if (!validProject(project) || !ObjectId.isValid(id)) {
      return fail(res, 400, "Invalid request");
    }

    const body = req.body || {};
    const updates = {};

    for (const key of [
      "name",
      "description",
      "category",
      "image",
      "emoji"
    ]) {
      if (body[key] !== undefined) {
        updates[key] = String(body[key]).trim();
      }
    }

    if (
      updates.name !== undefined &&
      !updates.name
    ) {
      return fail(res, 400, "Product name cannot be empty");
    }

    for (const key of ["price", "stock"]) {
      if (body[key] !== undefined) {
        const number = Number(body[key]);

        if (!Number.isFinite(number) || number < 0) {
          return fail(res, 400, `Invalid ${key}`);
        }

        updates[key] = key === "stock"
          ? Math.floor(number)
          : number;
      }
    }

    if (body.active !== undefined) {
      updates.active = Boolean(body.active);
    }

    updates.updatedAt = new Date();

    const result = await col("products").updateOne(
      {
        _id: new ObjectId(id),
        project
      },
      { $set: updates }
    );

    if (!result.matchedCount) {
      return fail(res, 404, "Product not found");
    }

    res.json({ success: true });
  } catch (error) {
    next(error);
  }
}

async function deleteProductHandler(req, res, next) {
  try {
    const project = projectFrom(req);
    const id = req.params.id;

    if (!validProject(project) || !ObjectId.isValid(id)) {
      return fail(res, 400, "Invalid request");
    }

    const result = await col("products").deleteOne({
      _id: new ObjectId(id),
      project
    });

    if (!result.deletedCount) {
      return fail(res, 404, "Product not found");
    }

    res.json({ success: true });
  } catch (error) {
    next(error);
  }
}

app.get(
  "/api/admin/:project/products",
  auth,
  listAllProductsHandler
);

app.post(
  "/api/admin/:project/products",
  auth,
  createProductHandler
);

app.put(
  "/api/admin/:project/products/:id",
  auth,
  updateProductHandler
);

app.delete(
  "/api/admin/:project/products/:id",
  auth,
  deleteProductHandler
);

app.post(
  "/api/:project/products",
  auth,
  createProductHandler
);

app.put(
  "/api/:project/products/:id",
  auth,
  updateProductHandler
);

app.delete(
  "/api/:project/products/:id",
  auth,
  deleteProductHandler
);

// --------------------------------------------------
// ORDER HELPERS
// --------------------------------------------------

const IDEMPOTENCY_KEY_RE =
  /^[A-Za-z0-9._:-]{8,128}$/;

class OrderValidationError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function isUnsupportedTransactionError(error) {
  if (!error) return false;

  const message = String(error.message || "").toLowerCase();
  const code = error.code;
  const labels = error.errorLabels || [];

  if (
    Array.isArray(labels) &&
    labels.includes("UnknownTransactionCommitResult")
  ) {
    return false;
  }

  return (
    code === 20 ||
    message.includes(
      "transaction numbers are only allowed on a replica set member or mongos"
    ) ||
    message.includes("transactions are not supported") ||
    message.includes("does not support transactions")
  );
}

function isObjectIdHex(value) {
  return (
    typeof value === "string" &&
    /^[0-9a-fA-F]{24}$/.test(value.trim()) &&
    ObjectId.isValid(value.trim())
  );
}

async function rollbackStockReservations(reservations) {
  for (let i = reservations.length - 1; i >= 0; i--) {
    const item = reservations[i];

    try {
      await col("products").updateOne(
        {
          _id: item.productId,
          project: item.project
        },
        {
          $inc: { stock: item.quantity },
          $set: { updatedAt: new Date() }
        }
      );
    } catch (error) {
      console.error(
        "Stock rollback failed:",
        String(item.productId),
        error
      );
    }
  }
}

async function resolveProjectProduct(project, rawItem, session) {
  const options = session ? { session } : {};

  const rawId =
    typeof (rawItem.productId || rawItem.id) === "string"
      ? String(rawItem.productId || rawItem.id).trim()
      : "";

  if (rawId && isObjectIdHex(rawId)) {
    return col("products").findOne(
      {
        _id: new ObjectId(rawId),
        project,
        active: { $ne: false }
      },
      options
    );
  }

  if (
    typeof rawItem.name === "string" &&
    rawItem.name.trim()
  ) {
    const matches = await col("products")
      .find(
        {
          name: rawItem.name.trim(),
          project,
          active: { $ne: false }
        },
        options
      )
      .limit(2)
      .toArray();

    if (matches.length === 1) {
      return matches[0];
    }

    if (matches.length > 1) {
      return {
        ambiguous: true,
        name: rawItem.name.trim()
      };
    }
  }

  return null;
}

// --------------------------------------------------
// CREATE ORDER
// --------------------------------------------------

app.post("/api/:project/orders", async (req, res, next) => {
  const rawKey =
    req.headers["idempotency-key"] ||
    (req.body && req.body.idempotencyKey);

  const idempotencyKey =
    typeof rawKey === "string" ? rawKey.trim() : "";

  let project;

  try {
    project = projectFrom(req);

    if (!validProject(project)) {
      return fail(res, 404, "Unknown project");
    }

    const body = req.body || {};

    if (
      !Array.isArray(body.items) ||
      !body.items.length ||
      body.items.some(
        item => !item || typeof item !== "object" || Array.isArray(item)
      )
    ) {
      return fail(res, 400, "Your cart is empty or invalid");
    }

    if (
      typeof body.customerName !== "string" ||
      !body.customerName.trim()
    ) {
      return fail(res, 400, "Customer name is required");
    }

    if (
      idempotencyKey &&
      !IDEMPOTENCY_KEY_RE.test(idempotencyKey)
    ) {
      return fail(res, 400, "Invalid idempotency key format");
    }

    // Check for an existing completed order.
    if (idempotencyKey) {
      const existing = await col("orders").findOne({
        project,
        idempotencyKey
      });

      if (existing) {
        return res.status(200).json({
          success: true,
          orderId: String(existing._id),
          order: existing,
          idempotentReplay: true
        });
      }

      try {
        await col("idempotency_keys").insertOne({
          project,
          key: idempotencyKey,
          status: "in_progress",
          createdAt: new Date()
        });
      } catch (error) {
        if (error.code === 11000) {
          const completed = await col("orders").findOne({
            project,
            idempotencyKey
          });

          if (completed) {
            return res.status(200).json({
              success: true,
              orderId: String(completed._id),
              order: completed,
              idempotentReplay: true
            });
          }

          return fail(
            res,
            409,
            "An identical order is already being processed"
          );
        }

        throw error;
      }
    }

    // This function throws on validation errors.
    // Transactions automatically abort when it throws.
    async function executeOrder(session) {
      const options = session ? { session } : {};
      const reservations = [];
      const verifiedItems = [];
      let total = 0;

      try {
        for (const rawItem of body.items) {
          const quantity = Number(rawItem.quantity);

          if (
            !Number.isInteger(quantity) ||
            quantity <= 0
          ) {
            throw new OrderValidationError(
              400,
              "Every item must have a positive integer quantity"
            );
          }

          const product = await resolveProjectProduct(
            project,
            rawItem,
            session
          );

          if (product && product.ambiguous) {
            throw new OrderValidationError(
              409,
              `Product name "${product.name}" is not unique`
            );
          }

          if (!product) {
            throw new OrderValidationError(
              400,
              `Product "${String(rawItem.name || rawItem.productId || rawItem.id || "item")}" was not found in the catalog`
            );
          }

          const tracksStock =
            product.stock !== undefined &&
            product.stock !== null;

          if (tracksStock) {
            const stock = Number(product.stock);

            if (!Number.isFinite(stock) || stock < 0) {
              throw new OrderValidationError(
                409,
                `Invalid stock for "${product.name}"`
              );
            }

            const update = await col("products").updateOne(
              {
                _id: product._id,
                project,
                stock: { $gte: quantity }
              },
              {
                $inc: { stock: -quantity },
                $set: { updatedAt: new Date() }
              },
              options
            );

            if (!update.matchedCount) {
              throw new OrderValidationError(
                409,
                `Insufficient stock for "${product.name}"`
              );
            }

            reservations.push({
              productId: product._id,
              project,
              quantity
            });
          }

          const unitPrice = Number(product.price);

          if (!Number.isFinite(unitPrice) || unitPrice < 0) {
            throw new OrderValidationError(
              409,
              `Invalid price for "${product.name}"`
            );
          }

          total += unitPrice * quantity;

          verifiedItems.push({
            productId: String(product._id),
            name: product.name,
            quantity,
            price: unitPrice,
            stockTracked: tracksStock
          });
        }

        const order = {
          project,
          customerName: body.customerName.trim(),
          phone: String(body.phone || "").trim(),
          address: String(body.address || "").trim(),
          items: verifiedItems,
          total,
          priceSource: "mongodb_verified",
          status: "received",
          ...(idempotencyKey ? { idempotencyKey } : {}),
          createdAt: new Date()
        };

        const inserted = await col("orders").insertOne(
          order,
          options
        );

        return {
          orderId: String(inserted.insertedId),
          order: {
            _id: inserted.insertedId,
            ...order
          }
        };
      } catch (error) {
        // Non-transaction fallback needs manual stock rollback.
        if (!session && reservations.length) {
          await rollbackStockReservations(reservations);
        }

        throw error;
      }
    }

    let result;

    if (
      mongoClient &&
      typeof mongoClient.startSession === "function"
    ) {
      const session = mongoClient.startSession();

      try {
        try {
          await session.withTransaction(async () => {
            result = await executeOrder(session);
          });
        } catch (error) {
          if (error instanceof OrderValidationError) {
            throw error;
          }

          if (!isUnsupportedTransactionError(error)) {
            throw error;
          }

          // Fallback only when MongoDB explicitly does not support transactions.
          result = await executeOrder(null);
        }
      } finally {
        await session.endSession();
      }
    } else {
      result = await executeOrder(null);
    }

    if (idempotencyKey) {
      await col("idempotency_keys").updateOne(
        {
          project,
          key: idempotencyKey
        },
        {
          $set: {
            status: "completed",
            orderId: result.orderId,
            completedAt: new Date()
          }
        }
      );
    }

    return res.status(201).json({
      success: true,
      orderId: result.orderId,
      order: result.order
    });

  } catch (error) {
    if (error instanceof OrderValidationError) {
      if (idempotencyKey && project) {
        await col("idempotency_keys").deleteOne({
          project,
          key: idempotencyKey
        }).catch(() => {});
      }

      return fail(res, error.status, error.message);
    }

    // Keep the idempotency key after uncertain database errors
    // to prevent duplicate orders on client retries.
    next(error);
  }
});

// --------------------------------------------------
// CUSTOMER MESSAGES
// --------------------------------------------------

app.post("/api/:project/messages", async (req, res, next) => {
  try {
    const project = projectFrom(req);

    if (!validProject(project)) {
      return fail(res, 404, "Unknown project");
    }

    const body = req.body || {};

    if (
      !String(body.name || "").trim() ||
      !String(body.message || "").trim()
    ) {
      return fail(res, 400, "Name and message are required");
    }

    const result = await col("messages").insertOne({
      project,
      name: String(body.name).trim(),
      email: String(body.email || "").trim(),
      message: String(body.message).trim(),
      createdAt: new Date()
    });

    res.status(201).json({
      success: true,
      id: String(result.insertedId)
    });
  } catch (error) {
    next(error);
  }
});

// --------------------------------------------------
// ADMIN ORDERS
// --------------------------------------------------

app.get(
  "/api/admin/:project/orders",
  auth,
  async (req, res, next) => {
    try {
      const project = projectFrom(req);

      if (!validProject(project)) {
        return fail(res, 404, "Unknown project");
      }

      const orders = await col("orders")
        .find({ project })
        .sort({ createdAt: -1 })
        .limit(500)
        .toArray();

      res.json({
        success: true,
        count: orders.length,
        orders
      });
    } catch (error) {
      next(error);
    }
  }
);

// --------------------------------------------------
// ADMIN MESSAGES
// --------------------------------------------------

app.get(
  "/api/admin/:project/messages",
  auth,
  async (req, res, next) => {
    try {
      const project = projectFrom(req);

      if (!validProject(project)) {
        return fail(res, 404, "Unknown project");
      }

      const messages = await col("messages")
        .find({ project })
        .sort({ createdAt: -1 })
        .limit(200)
        .toArray();

      res.json({
        success: true,
        count: messages.length,
        messages
      });
    } catch (error) {
      next(error);
    }
  }
);

// --------------------------------------------------
// ERROR HANDLING
// --------------------------------------------------

app.use((_req, res) => {
  fail(res, 404, "Route not found");
});

app.use((error, _req, res, _next) => {
  console.error("API error:", error);

  if (
    error &&
    String(error.message || "").startsWith(
      "Origin not allowed"
    )
  ) {
    return res.status(403).json({
      success: false,
      message: error.message
    });
  }

  res.status(500).json({
    success: false,
    message: "Server error"
  });
});

// --------------------------------------------------
// DATABASE CONNECTION AND STARTUP
// --------------------------------------------------

(async () => {
  if (
    !process.env.MONGODB_URI ||
    !process.env.JWT_SECRET ||
    process.env.JWT_SECRET.length < 32
  ) {
    throw new Error(
      "Set MONGODB_URI and a JWT_SECRET of at least 32 characters"
    );
  }

  if (
    !process.env.ADMIN_USERNAME ||
    !process.env.ADMIN_PASSWORD_HASH
  ) {
    throw new Error(
      "Set ADMIN_USERNAME and ADMIN_PASSWORD_HASH before starting the API"
    );
  }

  const client = new MongoClient(
    process.env.MONGODB_URI,
    { serverSelectionTimeoutMS: 15000 }
  );

  mongoClient = client;

  await client.connect();

  db = client.db(
    process.env.DB_NAME || "miskun_shared"
  );

  await db.command({ ping: 1 });

  await col("idempotency_keys").createIndex(
    {
      project: 1,
      key: 1
    },
    {
      unique: true
    }
  );

  console.log("MongoDB connected:", db.databaseName);

  const port = process.env.PORT || 5000;

  app.listen(port, () => {
    console.log(
      `MISKUN Shared API listening on ${port}`
    );
  });
})().catch(error => {
  console.error("Startup failed:", error.message);
  process.exit(1);
});
