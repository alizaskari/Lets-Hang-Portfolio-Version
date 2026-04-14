import { exec } from "child_process";
import fs from "fs";

import { fileURLToPath } from "url";
import path from "path";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

import express from "express";
import pg from "pg"; 
import session from "express-session";
import passport from "passport";
import { Strategy as GoogleStrategy } from "passport-google-oauth20";
import dotenv from "dotenv";
dotenv.config();

const app = express();
app.use(express.json());

app.use(express.static("public"));


const { Pool } = pg;

//Dokku provides DATABASE_URL
const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  console.warn("DATABASE_URL is not set. /db-test will fail until it is.");
}

const pool = new Pool({
  connectionString,
  ssl: connectionString?.includes("localhost")
    ? false
    : { rejectUnauthorized: false },
});


// friend groups
async function ensureFriendGroupTables() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS friend_groups (
      id SERIAL PRIMARY KEY,
      name TEXT,
      owner_email TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS friend_group_members (
      id SERIAL PRIMARY KEY,
      group_id INTEGER NOT NULL REFERENCES friend_groups(id) ON DELETE CASCADE,
      email TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(group_id, email)
    );
  `);
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}



// --------------- oauth ------------------

const {
  GOOGLE_CLIENT_ID,
  GOOGLE_CLIENT_SECRET,
  SESSION_SECRET,
  APP_URL = "http://localhost:5050",
  NODE_ENV,
} = process.env;

const isProd = NODE_ENV === "production";

if (isProd) {
  app.set("trust proxy", 1);
}

app.use(
  session({
    secret: SESSION_SECRET || "dev-secret-change-me",
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: isProd, //requires HTTPS
      maxAge: 7 * 24 * 60 * 60 * 1000, //7 days for max age
    },
  })
);

app.use(passport.initialize());
app.use(passport.session());

//minimal user object in session
passport.serializeUser((user, done) => done(null, user));
passport.deserializeUser((obj, done) => done(null, obj));

const baseUrl = (APP_URL || "http://localhost:5050").replace(/\/+$/, "");

if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET) { //check for env vars
  console.warn(
    "Google OAuth env vars not set yet (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET). /auth/google will not work."
  );
} else {
  passport.use(
    new GoogleStrategy(
    {
      clientID: GOOGLE_CLIENT_ID,
      clientSecret: GOOGLE_CLIENT_SECRET,
      callbackURL: `${baseUrl}/auth/google/callback`,
    },
    async (accessToken, refreshToken, profile, done) => {
        const user = {
          id: profile.id,
          email: profile.emails?.[0]?.value || null,
          name: profile.displayName || null,
          photo: profile.photos?.[0]?.value || null,
          accessToken,
          refreshToken

        };

        return done(null, user); //return with user
      }
    )
  );
}




//start google login — added calendar scope
app.get(
  "/auth/google",
  passport.authenticate("google", {
    scope: ["profile", "email", "https://www.googleapis.com/auth/calendar"],
  })
);

//OAuth callback
app.get(
  "/auth/google/callback",
  passport.authenticate("google", {
    failureRedirect: "/login-failed",
    session: true,
  }),
  (req, res) => {
    res.redirect("/dashboard.html"); //redirect to dashboard after login
  }
);

//login failed
app.get("/login-failed", (req, res) => {
  res.status(401).send("Google login failed.");
});

//logout
app.post("/auth/logout", (req, res) => {
  req.logout(() => {
    req.session.destroy(() => {
      res.clearCookie("connect.sid");
      res.json({ ok: true });
    });
  });
});

//check for logged in user
app.get("/api/me", (req, res) => {
  if (!req.user) return res.status(401).json({ loggedIn: false });
  res.json({ loggedIn: true, user: req.user });
});


//ROUTES FOR CALENDAR:

// get upcoming events
app.get("/api/calendar/events", async (req, res) => {
  if (!req.user) return res.status(401).json({ error: "Not logged in" });

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  try {
    const url =
      `https://www.googleapis.com/calendar/v3/calendars/primary/events` +
      `?orderBy=startTime` +
      `&singleEvents=true` +
      `&timeMin=${encodeURIComponent(startOfToday.toISOString())}` +
      `&maxResults=50`;

    console.log("calendar events url:", url);
    console.log("calendar events startOfToday:", startOfToday.toISOString());

    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${req.user.accessToken}` },
    });

    const data = await response.json();

    console.log("google status:", response.status);
    console.log(
      "returned events:",
      (data.items || []).map(e => ({
        summary: e.summary,
        start: e.start?.dateTime || e.start?.date,
        end: e.end?.dateTime || e.end?.date,
      }))
    );

    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

//create a new event
app.post("/api/calendar/create", async (req, res) => {
  if (!req.user) return res.status(401).json({ error: "Not logged in" });

  const { title, start, end, guests, description } = req.body;

  const event = {
    summary: title,
    description: description || "",
    start: { dateTime: start, timeZone: "America/New_York" },
    end:   { dateTime: end,   timeZone: "America/New_York" },
    attendees: guests ? guests.map(email => ({ email })) : [],
  };

  try {
    const response = await fetch(
      "https://www.googleapis.com/calendar/v3/calendars/primary/events?sendUpdates=all",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${req.user.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(event),
      }
    );
    const data = await response.json();
    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

//update an existing event
app.put("/api/calendar/update/:eventId", async (req, res) => {
  if (!req.user) return res.status(401).json({ error: "Not logged in" });

  const { eventId } = req.params;
  const { title, start, end, description } = req.body;

  const patch = {
    summary: title,
    description: description || "",
    start: { dateTime: start, timeZone: "America/New_York" },
    end:   { dateTime: end,   timeZone: "America/New_York" },
  };

  try {
    const response = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/primary/events/${eventId}?sendUpdates=all`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${req.user.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(patch),
      }
    );
    const data = await response.json();
    if (!response.ok) return res.status(response.status).json(data);
    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

//delete an event
app.delete("/api/calendar/delete/:eventId", async (req, res) => {
  if (!req.user) return res.status(401).json({ error: "Not logged in" });

  const { eventId } = req.params;

  try {
    const response = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/primary/events/${eventId}?sendUpdates=all`,
      {
        method: "DELETE",
        headers: { Authorization: `Bearer ${req.user.accessToken}` },
      }
    );
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      return res.status(response.status).json(data);
    }
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});


//END STUFF FOR CALENDAR


// --------------- movie recommendations proxy ------------------
// proxies to the Python Flask server on port 5001

app.post("/api/movie-recs", async (req, res) => {
  if (!req.user) return res.status(401).json({ error: "Not logged in" });

  const { genre } = req.body;

  if (!genre) return res.status(400).json({ error: "genre is required" });

  try {
    const response = await fetch("http://localhost:5001/movie_recs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ genre }),
    });
    const data = await response.json();
    if (!response.ok) return res.status(response.status).json(data);
    res.json(data);
  } catch (err) {
    console.error("Movie recs proxy error:", err);
    res.status(500).json({ error: "Could not reach movie recommendation service." });
  }
});

app.post("/api/now_playing_movie_recs", async (req, res) => {
  if (!req.user) return res.status(401).json({ error: "Not logged in" });

  // const { genre } = req.body;

  // if (!genre) return res.status(400).json({ error: "genre is required" });

  try {
    const response = await fetch("http://localhost:5001/now_playing_movie_recs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    const data = await response.json();
    if (!response.ok) return res.status(response.status).json(data);
    res.json(data);
  } catch (err) {
    console.error("API Movie recs proxy error:", err);
    res.status(500).json({ error: "Could not reach API movie recommendation service." });
  }
});

// --------------- bash script runners ------------------

app.post("/api/start-mv", (req, res) => {
  if (fs.existsSync("/tmp/run_movie_rec_sys.pid")) {
    const pid = fs.readFileSync("/tmp/run_movie_rec_sys.pid", "utf8").trim();
    if (fs.existsSync(`/proc/${pid}`)) {
      return res.json({ status: "already running", pid });
    }
  }
  // This guarantees the bash scripts are found regardless of where Node is running from.
  const proc = exec(`bash ${path.join(__dirname, "run_movie_rec_sys.sh")}`);
  fs.writeFileSync("/tmp/run_movie_rec_sys.pid", String(proc.pid));
  res.json({ status: "started", pid: proc.pid });
});

app.post("/api/stop-mv", (req, res) => {
  if (!fs.existsSync("/tmp/run_movie_rec_sys.pid")) return res.json({ status: "not running" });
  const pid = fs.readFileSync("/tmp/run_movie_rec_sys.pid", "utf8").trim();
  exec(`kill -TERM -$(ps -o pgid= ${pid} | tr -d ' ') 2>/dev/null`);
  fs.unlinkSync("/tmp/run_movie_rec_sys.pid");
  res.json({ status: "stopped" });
});

app.post("/api/start-api-mv", (req, res) => {
  if (fs.existsSync("/tmp/run_api_movie_rec_sys.pid")) {
    const pid = fs.readFileSync("/tmp/run_api_movie_rec_sys.pid", "utf8").trim();
    if (fs.existsSync(`/proc/${pid}`)) {
      return res.json({ status: "already running", pid });
    }
  }
  const proc = exec(`bash ${path.join(__dirname, "run_api_movie_rec_sys.sh")}`);
  fs.writeFileSync("/tmp/run_api_movie_rec_sys.pid", String(proc.pid));
  res.json({ status: "started", pid: proc.pid });
});

app.post("/api/stop-api-mv", (req, res) => {
  if (!fs.existsSync("/tmp/run_api_movie_rec_sys.pid")) return res.json({ status: "not running" });
  const pid = fs.readFileSync("/tmp/run_api_movie_rec_sys.pid", "utf8").trim();
  exec(`kill -TERM -$(ps -o pgid= ${pid} | tr -d ' ') 2>/dev/null`);
  fs.unlinkSync("/tmp/run_api_movie_rec_sys.pid");
  res.json({ status: "stopped" });
});

app.post("/api/test-route", (req, res) => {
  res.json({ ok: true });
});

// --------------- end movie recommendations proxy ------------------


// ------------------- gcal test routes ------------------

app.get("/api/calendar/freebusy", async (req, res) => {
  if (!req.user?.accessToken) {
    return res.status(401).json({ error: "Not authenticated" });
  }

  const timeMin = new Date().toISOString();
  const timeMax = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(); //week in the future

  try {
    const response = await fetch(
      "https://www.googleapis.com/calendar/v3/freeBusy",
      {
        method: "POST", //use a post request to check freebusy
        headers: {
          Authorization: `Bearer ${req.user.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          timeMin,
          timeMax,
          timeZone: "America/New_York",
          items: [
            { id : "primary" } //user's main calendar
            //{ id: "abc123@lehigh.edu" } this allows us to get other lehigh students' calendar!
          ],
        }),
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json(data);
    }

    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch free/busy data" });
  }
});


// ------------------- end gcal test routes ------------------



// ------------------- friend groups ------------------

// create a new friend group
app.post("/api/friend-groups", async (req, res) => {
  if (!req.user) return res.status(401).json({ error: "Not logged in" });

  const ownerEmail = req.user.email?.trim().toLowerCase();
  const { name, emails } = req.body;

  if (!ownerEmail) {
    return res.status(400).json({ error: "User email not found in session." });
  }

  if (!Array.isArray(emails) || emails.length === 0) {
    return res.status(400).json({ error: "Please provide at least one email." });
  }

  const cleanedEmails = [...new Set(
    emails
      .map(e => String(e).trim().toLowerCase())
      .filter(Boolean)
  )];

  if (cleanedEmails.length === 0) {
    return res.status(400).json({ error: "Please provide at least one valid email." });
  }

  const invalidEmails = cleanedEmails.filter(email => !isValidEmail(email));
  if (invalidEmails.length > 0) {
    return res.status(400).json({
      error: `Invalid email(s): ${invalidEmails.join(", ")}`
    });
  }

  try {
    await ensureFriendGroupTables();

    const groupResult = await pool.query(
      `
      INSERT INTO friend_groups (name, owner_email)
      VALUES ($1, $2)
      RETURNING id, name, owner_email, created_at
      `,
      [name?.trim() || null, ownerEmail]
    );

    const group = groupResult.rows[0];

    for (const email of cleanedEmails) {
      await pool.query(
        `
        INSERT INTO friend_group_members (group_id, email)
        VALUES ($1, $2)
        ON CONFLICT (group_id, email) DO NOTHING
        `,
        [group.id, email]
      );
    }

    const membersResult = await pool.query(
      `
      SELECT email
      FROM friend_group_members
      WHERE group_id = $1
      ORDER BY email ASC
      `,
      [group.id]
    );

    res.json({
      ok: true,
      group: {
        ...group,
        emails: membersResult.rows.map(row => row.email),
      },
    });
  } catch (err) {
    console.error("POST /api/friend-groups error:", err);
    res.status(500).json({ error: err.message });
  }
});

// get all friend groups for current user
app.get("/api/friend-groups", async (req, res) => {
  if (!req.user) return res.status(401).json({ error: "Not logged in" });

  const ownerEmail = req.user.email?.trim().toLowerCase();

  if (!ownerEmail) {
    return res.status(400).json({ error: "User email not found in session." });
  }

  try {
    await ensureFriendGroupTables();

    const result = await pool.query(
      `
      SELECT
        fg.id,
        fg.name,
        fg.owner_email,
        fg.created_at,
        COALESCE(
          ARRAY_AGG(fgm.email ORDER BY fgm.email)
          FILTER (WHERE fgm.email IS NOT NULL),
          '{}'
        ) AS emails
      FROM friend_groups fg
      LEFT JOIN friend_group_members fgm
        ON fg.id = fgm.group_id
      WHERE LOWER(fg.owner_email) = LOWER($1)
      GROUP BY fg.id, fg.name, fg.owner_email, fg.created_at
      ORDER BY fg.created_at DESC
      `,
      [ownerEmail]
    );

    res.json({
      ok: true,
      groups: result.rows,
    });
  } catch (err) {
    console.error("GET /api/friend-groups error:", err);
    res.status(500).json({ error: err.message });
  }
});


app.post("/api/calendar/freebusy/group", async (req, res) => {
  if (!req.user?.accessToken) {
    return res.status(401).json({ error: "Not authenticated" });
  }

  const { emails } = req.body;

  if (!Array.isArray(emails) || emails.length === 0) {
    return res.status(400).json({ error: "Please provide at least one email." });
  }

  const cleanedEmails = [...new Set(
    emails.map(email => String(email).trim().toLowerCase()).filter(Boolean)
  )];

  const now = new Date();

  // Start with today at 6:00 AM local time
  const start = new Date(now);
  start.setHours(6, 0, 0, 0);

  // If it's already after 6 AM, use "now" instead
  if (now > start) {
    start.setTime(now.getTime());
  }

  // End at 11:00 PM local time, 7 days from today
  const end = new Date(now);
  end.setDate(end.getDate() + 7);
  end.setHours(23, 0, 0, 0);

  const timeMin = start.toISOString();
  const timeMax = end.toISOString();

  try {
    const response = await fetch(
      "https://www.googleapis.com/calendar/v3/freeBusy",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${req.user.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          timeMin,
          timeMax,
          timeZone: "America/New_York",
          items: [
            { id: "primary" },
            ...cleanedEmails.map(email => ({ id: email }))
          ],
        }),
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json(data);
    }

    res.json({
      ok: true,
      timeMin,
      timeMax,
      calendars: data.calendars || {},
      includedCalendars: ["primary", ...cleanedEmails],
    });
  } catch (err) {
    console.error("freebusy group error:", err);
    res.status(500).json({ error: "Failed to fetch free/busy data" });
  }
});

// ------------------- end friend groups ------------------




//health endpoint to test
app.get("/up", (req, res) => {
  res.json({ status: "up" });
});

//DB connectivity test + create table + insert sample row
app.get("/db-test", async (req, res) => {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS demo_items (
        id SERIAL PRIMARY KEY,
        name TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await ensureFriendGroupTables();

    const inserted = await pool.query(
      "INSERT INTO demo_items (name) VALUES ($1) RETURNING *",
      ["hello from dokku"]
    );

    const rows = await pool.query(
      "SELECT * FROM demo_items ORDER BY id DESC LIMIT 5"
    );

    res.json({
      ok: true,
      inserted: inserted.rows[0],
      latest: rows.rows,
      friendGroupsReady: true,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({
      ok: false,
      error: err.message,
    });
  }
});

//initialize friend groups
ensureFriendGroupTables().catch(err => {
  console.error("Failed to ensure friend group tables:", err);
});

//listen on process.env.PORT for Dokku
export { app };

if (process.env.NODE_ENV !== "test") {
  const port = process.env.PORT || 5050;
  app.listen(port, "0.0.0.0", () => {
    console.log(`Server listening on http://localhost:${port}/ `);
  });
}
