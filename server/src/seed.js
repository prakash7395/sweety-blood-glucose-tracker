require("dotenv").config();
const bcrypt = require("bcryptjs");
const pool = require("./db");

function dateDaysAgo(days) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

async function seed() {
  try {
    const passwordHash = await bcrypt.hash("SweetyDemo@123", 10);

    const userResult = await pool.query(
      `INSERT INTO users (name, email, password_hash)
       VALUES ($1, $2, $3)
       ON CONFLICT (email)
       DO UPDATE SET name = EXCLUDED.name,
                     password_hash = EXCLUDED.password_hash
       RETURNING id`,
      ["Sweety Demo", "demo@sweety.app", passwordHash]
    );

    const userId = userResult.rows[0].id;

    const samples = [
      [1, "Morning", "07:30", 108],
      [1, "After breakfast", "09:30", 142],
      [1, "After lunch", "13:45", 156],
      [1, "After dinner", "20:30", 138],
      [3, "Morning", "07:45", 112],
      [3, "After lunch", "14:00", 149],
      [8, "Morning", "08:00", 105],
      [15, "Morning", "07:50", 118],
      [32, "Morning", "07:40", 110],
      [32, "After dinner", "20:15", 145]
    ];

    for (const [daysAgo, slot, time, value] of samples) {
      await pool.query(
        `INSERT INTO readings
         (user_id, reading_date, reading_time, time_slot, value)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (user_id, reading_date, time_slot)
         DO UPDATE SET reading_time = EXCLUDED.reading_time,
                       value = EXCLUDED.value`,
        [userId, dateDaysAgo(daysAgo), time, slot, value]
      );
    }

    console.log("Demo data created successfully.");
    console.log("Email: demo@sweety.app");
    console.log("Password: SweetyDemo@123");
  } catch (error) {
    console.error("Seed failed:", error.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

seed();
