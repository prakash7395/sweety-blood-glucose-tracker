require("dotenv").config();

const express = require("express");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const pool = require("./db");

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors({ origin: process.env.CLIENT_URL || "http://localhost:5173" }));
app.use(express.json());

const SLOTS = ["Morning", "After breakfast", "After lunch", "After dinner"];

function makeToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email },
    process.env.JWT_SECRET,
    { expiresIn: "7d" }
  );
}

function auth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;

  if (!token) return res.status(401).json({ error: "Please login first." });

  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ error: "Session expired. Please login again." });
  }
}

function validateReading(body) {
  const { reading_date, reading_time, time_slot, value } = body;

  if (!reading_date || !/^\d{4}-\d{2}-\d{2}$/.test(reading_date)) {
    return "Please select a valid date.";
  }

  const today = new Date();
  const todayString = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, "0"),
    String(today.getDate()).padStart(2, "0"),
  ].join("-");

  if (reading_date > todayString) return "Future dates are not allowed.";

  if (!reading_time || !/^([01]\d|2[0-3]):[0-5]\d$/.test(reading_time)) {
    return "Please enter a valid reading time.";
  }

  if (!SLOTS.includes(time_slot)) return "Please select a valid time slot.";

  const number = Number(value);
  if (!Number.isInteger(number) || number < 40 || number > 600) {
    return "Glucose value must be a whole number between 40 and 600 mg/dL.";
  }

  return null;
}

app.get("/api/health", async (req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ status: "ok", database: "connected" });
  } catch (error) {
    res.status(500).json({ status: "error", database: "disconnected" });
  }
});

// SIGNUP
app.post("/api/auth/signup", async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!name?.trim() || !email?.trim() || !password) {
      return res.status(400).json({ error: "Name, email and password are required." });
    }

    if (password.length < 6) {
      return res.status(400).json({ error: "Password must contain at least 6 characters." });
    }

    const existing = await pool.query(
      "SELECT id FROM users WHERE LOWER(email) = LOWER($1)",
      [email.trim()]
    );

    if (existing.rows.length) {
      return res.status(409).json({ error: "Email is already registered." });
    }

    const hash = await bcrypt.hash(password, 10);

    const result = await pool.query(
      `INSERT INTO users (name, email, password_hash)
       VALUES ($1, LOWER($2), $3)
       RETURNING id, name, email`,
      [name.trim(), email.trim(), hash]
    );

    const user = result.rows[0];

    res.status(201).json({
      token: makeToken(user),
      user,
    });
  } catch (error) {
    console.error("Signup error:", error);
    res.status(500).json({ error: "Could not create account." });
  }
});

// LOGIN
app.post("/api/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: "Email and password are required." });
    }

    const result = await pool.query(
      "SELECT id, name, email, password_hash FROM users WHERE LOWER(email) = LOWER($1)",
      [email.trim()]
    );

    const user = result.rows[0];

    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    delete user.password_hash;

    res.json({ token: makeToken(user), user });
  } catch (error) {
    console.error("Login error:", error);
    res.status(500).json({ error: "Could not login." });
  }
});

// GET READINGS
app.get("/api/readings", auth, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id,
              TO_CHAR(reading_date, 'YYYY-MM-DD') AS reading_date,
              TO_CHAR(reading_time, 'HH24:MI') AS reading_time,
              time_slot,
              value
       FROM readings
       WHERE user_id = $1
       ORDER BY reading_date DESC, reading_time DESC`,
      [req.user.id]
    );

    res.json(result.rows);
  } catch (error) {
    console.error("Get readings error:", error);
    res.status(500).json({ error: "Could not load readings." });
  }
});

// ADD READING
app.post("/api/readings", auth, async (req, res) => {
  const validationError = validateReading(req.body);
  if (validationError) return res.status(400).json({ error: validationError });

  try {
    const { reading_date, reading_time, time_slot, value } = req.body;

    const count = await pool.query(
      "SELECT COUNT(*)::int AS count FROM readings WHERE user_id = $1 AND reading_date = $2",
      [req.user.id, reading_date]
    );

    if (count.rows[0].count >= 4) {
      return res.status(400).json({ error: "Maximum 4 readings allowed per day." });
    }

    const result = await pool.query(
      `INSERT INTO readings (user_id, reading_date, reading_time, time_slot, value)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, TO_CHAR(reading_date, 'YYYY-MM-DD') AS reading_date,
                 TO_CHAR(reading_time, 'HH24:MI') AS reading_time, time_slot, value`,
      [req.user.id, reading_date, reading_time, time_slot, Number(value)]
    );

    res.status(201).json(result.rows[0]);
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({ error: "A reading for this slot already exists on this date." });
    }
    console.error("Add reading error:", error);
    res.status(500).json({ error: "Could not save reading." });
  }
});

// UPDATE READING
app.put("/api/readings/:id", auth, async (req, res) => {
  const validationError = validateReading(req.body);
  if (validationError) return res.status(400).json({ error: validationError });

  try {
    const { reading_date, reading_time, time_slot, value } = req.body;

    const result = await pool.query(
      `UPDATE readings
       SET reading_date = $1, reading_time = $2, time_slot = $3, value = $4
       WHERE id = $5 AND user_id = $6
       RETURNING id, TO_CHAR(reading_date, 'YYYY-MM-DD') AS reading_date,
                 TO_CHAR(reading_time, 'HH24:MI') AS reading_time, time_slot, value`,
      [reading_date, reading_time, time_slot, Number(value), req.params.id, req.user.id]
    );

    if (!result.rows.length) {
      return res.status(404).json({ error: "Reading not found." });
    }

    res.json(result.rows[0]);
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({ error: "A reading for this slot already exists on this date." });
    }
    console.error("Update reading error:", error);
    res.status(500).json({ error: "Could not update reading." });
  }
});

// DELETE READING
app.delete("/api/readings/:id", auth, async (req, res) => {
  try {
    const result = await pool.query(
      "DELETE FROM readings WHERE id = $1 AND user_id = $2 RETURNING id",
      [req.params.id, req.user.id]
    );

    if (!result.rows.length) {
      return res.status(404).json({ error: "Reading not found." });
    }

    res.json({ message: "Reading deleted successfully." });
  } catch (error) {
    console.error("Delete reading error:", error);
    res.status(500).json({ error: "Could not delete reading." });
  }
});

// REPORTS: daily, month-to-date, previous full month
app.get("/api/reports", auth, async (req, res) => {
  try {
    const type = req.query.type || "daily";
    const date = req.query.date;

    if (!["daily", "mtd", "monthly"].includes(type)) {
      return res.status(400).json({ error: "Invalid report type." });
    }

    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return res.status(400).json({ error: "A valid report date is required." });
    }

    let result;

    if (type === "daily") {
      result = await pool.query(
        `SELECT id, TO_CHAR(reading_date, 'YYYY-MM-DD') AS reading_date,
                TO_CHAR(reading_time, 'HH24:MI') AS reading_time, time_slot, value
         FROM readings
         WHERE user_id = $1 AND reading_date = $2
         ORDER BY reading_time`,
        [req.user.id, date]
      );
    } else if (type === "mtd") {
      result = await pool.query(
        `SELECT id, TO_CHAR(reading_date, 'YYYY-MM-DD') AS reading_date,
                TO_CHAR(reading_time, 'HH24:MI') AS reading_time, time_slot, value
         FROM readings
         WHERE user_id = $1
           AND reading_date >= DATE_TRUNC('month', $2::date)::date
           AND reading_date <= $2::date
         ORDER BY reading_date, reading_time`,
        [req.user.id, date]
      );
    } else {
      result = await pool.query(
        `SELECT id, TO_CHAR(reading_date, 'YYYY-MM-DD') AS reading_date,
                TO_CHAR(reading_time, 'HH24:MI') AS reading_time, time_slot, value
         FROM readings
         WHERE user_id = $1
           AND reading_date >= (DATE_TRUNC('month', $2::date) - INTERVAL '1 month')::date
           AND reading_date < DATE_TRUNC('month', $2::date)::date
         ORDER BY reading_date, reading_time`,
        [req.user.id, date]
      );
    }

    const readings = result.rows;
    const values = readings.map((r) => Number(r.value));

    res.json({
      type,
      count: values.length,
      highest: values.length ? Math.max(...values) : null,
      lowest: values.length ? Math.min(...values) : null,
      average: values.length
        ? Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(1))
        : null,
      readings,
    });
  } catch (error) {
    console.error("Report error:", error);
    res.status(500).json({ error: "Could not generate report." });
  }
});

app.listen(PORT, () => {
  console.log(`Sweety API running on http://localhost:${PORT}`);
});
