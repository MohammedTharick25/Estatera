const express = require("express");
const mongoose = require("mongoose");
require("dotenv").config();
const http = require("http");
const { Server } = require("socket.io");
const cors = require("cors");
const {
  sendDueDigests,
} = require("./src/modules/savedSearch/savedSearchAlert.service");
const { sendUpcomingReminders } = require("./src/modules/visit/visit.service");
const { authenticateToken } = require("./src/middleware/auth");
const { securityHeaders, limiters } = require("./src/middleware/security");

// Fail fast on missing secrets; warn loudly on weak ones.
const missingEnv = ["MONGO_URI", "JWT_SECRET"].filter((key) => !process.env[key]);
if (missingEnv.length) {
  console.error(`❌ Missing required environment variables: ${missingEnv.join(", ")}`);
  process.exit(1);
}
if (process.env.JWT_SECRET.length < 32) {
  console.error("⚠️  JWT_SECRET is shorter than 32 characters. Generate one with: node -e \"console.log(require('crypto').randomBytes(48).toString('hex'))\"");
}

const app = express();
const server = http.createServer(app);
app.disable("x-powered-by");
app.set("trust proxy", 1); // behind Render's proxy: req.ip must be the client, or every rate limit keys on the proxy

setInterval(() => sendUpcomingReminders(app).catch((err) => console.error("Visit reminder error:", err.message)), 60 * 60 * 1000);

const allowedOrigins = [
  "http://localhost:5173",
  "https://estatera-o1rf.onrender.com",
  process.env.FRONTEND_URL,
  ...(process.env.ALLOWED_ORIGINS || "").split(","),
].map((origin) => origin?.trim().replace(/\/+$/, "")).filter(Boolean);

const corsOptions = {
  origin: function (origin, callback) {
    // Allow requests with no origin (Postman, server-to-server, etc.)
    if (!origin) {
      return callback(null, true);
    }

    if (allowedOrigins.includes(origin)) {
      return callback(null, true);
    }

    console.warn("❌ CORS blocked origin:", origin);
    return callback(Object.assign(new Error("Not allowed by CORS"), { status: 403 }));
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
};

app.use(securityHeaders);
app.use(cors(corsOptions));
app.use(express.json({ limit: "100kb" }));
app.use("/api", limiters.global);

// Socket.IO
const io = new Server(server, {
  maxHttpBufferSize: 100 * 1024,
  cors: {
    origin: allowedOrigins,
    methods: ["GET", "POST"],
    credentials: true,
  },
});

// Store connected users (verified identities only)
const connectedUsers = {};

// The client can no longer tell us who it is. Identity and role come from the verified JWT + live session,
// so nobody can subscribe to another user's notifications or the "admins" room.
io.use(async (socket, next) => {
  const result = await authenticateToken(socket.handshake.auth?.token);
  if (result.error) return next(new Error("unauthorized"));
  socket.data.auth = result.auth;
  return next();
});

io.on("connection", (socket) => {
  const { id: userId, role } = socket.data.auth;
  connectedUsers[userId] = socket.id;
  socket.join(userId);
  if (role === "admin") socket.join("admins");

  socket.on("disconnect", () => {
    if (connectedUsers[userId] === socket.id) delete connectedUsers[userId];
  });
});

app.set("io", io);
app.set("connectedUsers", connectedUsers);

// Routes
app.use("/api/listings", require("./routes/listingRoutes"));
app.use("/api/auth", require("./routes/authRoutes"));
app.use("/api/inquiries", require("./src/modules/inquiry/inquiry.routes"));
app.use(
  "/api/saved-searches",
  require("./src/modules/savedSearch/savedSearch.routes"),
);
app.use(
  "/api/notifications",
  require("./src/modules/notification/notification.routes"),
);
app.use("/api/users", require("./routes/userRoutes"));
app.use("/api/visits", require("./routes/visitRoutes"));
app.use("/api/admin", require("./routes/adminRoutes"));

app.get("/health", (_req, res) => {
  res.status(200).send("Server is awake");
});

app.get("/ready", (_req, res) => {
  const databaseReady = mongoose.connection.readyState === 1;
  res.status(databaseReady ? 200 : 503).json({
    ready: databaseReady,
    database: databaseReady ? "connected" : "unavailable",
  });
});

app.use((req, res) => {
  res.status(404).json({ error: "Route not found." });
});

app.use((err, req, res, next) => {
  console.error("Unhandled request error:", {
    method: req.method,
    path: req.path,
    error: err.stack || err.message || err,
  });
  if (res.headersSent) return next(err);

  const status =
    err.name === "MulterError" || err.type === "entity.too.large"
      ? 400
      : Number.isInteger(err.status) && err.status >= 400 && err.status < 500
        ? err.status
        : 500;
  res.status(status).json({
    error:
      status >= 500
        ? "An unexpected server error occurred."
        : err.name === "MulterError"
          ? err.code === "LIMIT_FILE_SIZE" ? "That file is too large." : "Too many or unexpected files were uploaded."
          : err.status && err.message ? err.message : "The request could not be processed.",
  });
});

// Database
mongoose
  .connect(process.env.MONGO_URI)
  .then(() => console.log("✅ MongoDB Connected"))
  .catch((err) => console.error("❌ DB Connection Error:", err));

const PORT = process.env.PORT || 5000;

server.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
});

setInterval(
  () =>
    sendDueDigests().catch((err) =>
      console.error("Saved-search digest error:", err.message),
    ),
  60 * 60 * 1000,
);
