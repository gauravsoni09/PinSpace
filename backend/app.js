const express = require("express");
const cors = require("cors");

const authRoutes = require("./routes/authRoutes");
const pinRoutes = require("./routes/pinRoutes");
const notificationRoutes = require("./routes/notificationRoutes");

const app = express();

// Middleware (10MB limit for Base64 image uploads)
app.use(cors());
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ limit: "10mb", extended: true }));

// Routes
app.use("/api/auth", authRoutes);
app.use("/api/pins", pinRoutes);
app.use("/api/notifications", notificationRoutes);

// Health Check Route
app.get("/", (req, res) => {
  res.send("PinSpace API is running...");
});

module.exports = app;