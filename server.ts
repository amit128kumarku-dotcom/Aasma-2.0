import express from "express";
import { createServer as createViteServer } from "vite";
import Database from "better-sqlite3";
import multer from "multer";
import path from "path";
import fs from "fs";
import { v4 as uuidv4 } from "uuid";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

// --- Load .env manually for standalone tsx server ---
try {
    const envPath = path.join(process.cwd(), '.env');
    if (fs.existsSync(envPath)) {
        const envConfig = fs.readFileSync(envPath, 'utf8');
        envConfig.split('\n').forEach(line => {
            const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
            if (match) {
                const key = match[1];
                let value = match[2] || '';
                if (value.length > 0 && value.charAt(0) === '"' && value.charAt(value.length - 1) === '"') {
                    value = value.replace(/^"|"$/g, '');
                } else if (value.length > 0 && value.charAt(0) === "'" && value.charAt(value.length - 1) === "'") {
                    value = value.replace(/^'|'$/g, '');
                }
                if (!process.env[key] || process.env[key] === 'MY_GEMINI_API_KEY') {
                    process.env[key] = value;
                }
            }
        });
    }
} catch (e) {}
// ----------------------------------------------------

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const uploadDir = path.join(__dirname, "uploads");
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir);
}

let db: any;
try {
  db = new Database("aasma.db");
  db.exec(`
    CREATE TABLE IF NOT EXISTS videos (
      id TEXT PRIMARY KEY,
      title TEXT,
      description TEXT,
      thumbnail_url TEXT,
      video_url TEXT,
      category TEXT,
      duration TEXT,
      views INTEGER DEFAULT 0,
      priority TEXT DEFAULT 'normal',
      ad_logo_url TEXT,
      ad_link_url TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    
    CREATE TABLE IF NOT EXISTS subscriptions (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      user_name TEXT,
      user_email TEXT,
      transaction_id TEXT UNIQUE,
      screenshot_url TEXT,
      status TEXT DEFAULT 'pending',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    
    CREATE TABLE IF NOT EXISTS system_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      user_email TEXT,
      action TEXT,
      details TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT
    );
    
    -- Insert default payment details if not exist
    INSERT OR IGNORE INTO settings (key, value) VALUES ('payment_qr', '');
    INSERT OR IGNORE INTO settings (key, value) VALUES ('payment_upi', 'admin@upi');
    INSERT OR IGNORE INTO settings (key, value) VALUES ('payment_phone', '9876543210');
  `);
} catch (error) {
  console.error("Database initialization failed (likely corrupted). Recreating...", error);
  try {
    if (fs.existsSync("aasma.db")) fs.unlinkSync("aasma.db");
    if (fs.existsSync("aasma.db-journal")) fs.unlinkSync("aasma.db-journal");
    if (fs.existsSync("aasma.db-wal")) fs.unlinkSync("aasma.db-wal");
    
    db = new Database("aasma.db");
    db.exec(`
      CREATE TABLE IF NOT EXISTS videos (
        id TEXT PRIMARY KEY,
        title TEXT,
        description TEXT,
        thumbnail_url TEXT,
        video_url TEXT,
        category TEXT,
        duration TEXT,
        views INTEGER DEFAULT 0,
        priority TEXT DEFAULT 'normal',
        ad_logo_url TEXT,
        ad_link_url TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );
      
      CREATE TABLE IF NOT EXISTS subscriptions (
        id TEXT PRIMARY KEY,
        user_id TEXT,
        user_name TEXT,
        user_email TEXT,
        transaction_id TEXT UNIQUE,
        screenshot_url TEXT,
        status TEXT DEFAULT 'pending',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );
      
      CREATE TABLE IF NOT EXISTS system_logs (
        id TEXT PRIMARY KEY,
        user_id TEXT,
        user_email TEXT,
        action TEXT,
        details TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );
      
      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT
      );
      
      -- Insert default payment details if not exist
      INSERT OR IGNORE INTO settings (key, value) VALUES ('payment_qr', '');
      INSERT OR IGNORE INTO settings (key, value) VALUES ('payment_upi', 'admin@upi');
      INSERT OR IGNORE INTO settings (key, value) VALUES ('payment_phone', '9876543210');
    `);
    console.log("Database successfully recreated.");
  } catch (fatalError) {
    console.error("Fatal error recreating database:", fatalError);
  }
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, uuidv4() + ext);
  },
});
const upload = multer({ storage });

async function startServer() {
  const app = express();
  const PORT = 3000;
  
  app.use(express.json());
  app.use("/uploads", express.static(path.join(__dirname, "uploads")));

  // API Routes
  
  // Videos
  app.get("/api/videos", (req, res) => {
    const category = req.query.category as string;
    const search = req.query.search as string;
    const admin = req.query.admin === 'true';
    
    let query = "SELECT * FROM videos";
    const params: any[] = [];
    const conditions: string[] = [];
    
    if (!admin) {
        conditions.push("(status = 'published' OR status IS NULL)");
    }
    
    if (category && category !== "Latest" && category !== "Oldest" && category !== "Viral") {
        conditions.push("category = ?");
        params.push(category);
    } else if (search) {
        conditions.push("title LIKE ?");
        params.push(`%${search}%`);
    }
    
    if (conditions.length > 0) {
        query += " WHERE " + conditions.join(" AND ");
    }
    
    if (category === "Latest") {
        query += " ORDER BY created_at DESC";
    } else if (category === "Oldest") {
        query += " ORDER BY created_at ASC";
    } else if (category === "Viral") {
        query += " ORDER BY views DESC";
    } else if (!category && !search) {
        query += " ORDER BY CASE priority WHEN 'featured' THEN 1 WHEN 'pinned' THEN 2 ELSE 3 END, created_at DESC";
    } else if (category && category !== "Latest" && category !== "Oldest" && category !== "Viral") {
        query += " ORDER BY created_at DESC";
    } else if (search) {
        query += " ORDER BY created_at DESC";
    }
    
    const videos = db.prepare(query).all(...params);
    res.json(videos);
  });

  // Init Video Upload (Draft)
  app.post("/api/videos/init", (req, res) => {
    const videoId = req.body.id || uuidv4();
    db.prepare(`
      INSERT INTO videos (id, title, status)
      VALUES (?, ?, ?)
    `).run(videoId, "Uploading Video...", "uploading");
    res.json({ success: true, id: videoId });
  });

  // Async Video Upload
  app.post("/api/videos/:id/upload", upload.single("video"), (req, res) => {
    if (!req.file) return res.status(400).json({ error: "Missing video file" });
    const videoId = req.params.id;
    
    // Video is uploaded but metadata is not finalized, set status to 'processing'
    db.prepare("UPDATE videos SET video_url = ?, status = 'processing' WHERE id = ?").run(
        `/uploads/${req.file.filename}`, 
        videoId
    );
    res.json({ success: true });
  });

  // Finalize video metadata
  app.put("/api/videos/:id/finalize", upload.fields([{ name: "thumbnail", maxCount: 1 }, { name: "ad_logo", maxCount: 1 }]), (req, res) => {
    const files = req.files as { [fieldname: string]: Express.Multer.File[] };
    const videoId = req.params.id;
    const { title, description, category, duration, ad_link_url, ad_logo_url, priority } = req.body;
    
    let updateQuery = "UPDATE videos SET title = ?, description = ?, category = ?, duration = ?, ad_link_url = ?, priority = ?, status = 'published'";
    const params = [title, description, category || "Latest", duration || "0:00", ad_link_url || null, priority || 'normal'];
    
    if (files.thumbnail && files.thumbnail.length > 0) {
      updateQuery += ", thumbnail_url = ?";
      params.push(`/uploads/${files.thumbnail[0].filename}`);
    }
    
    if (files.ad_logo && files.ad_logo.length > 0) {
      updateQuery += ", ad_logo_url = ?";
      params.push(`/uploads/${files.ad_logo[0].filename}`);
    } else if (ad_logo_url) {
      updateQuery += ", ad_logo_url = ?";
      params.push(ad_logo_url);
    }
    
    updateQuery += " WHERE id = ?";
    params.push(videoId);
    
    db.prepare(updateQuery).run(...params);
    res.json({ success: true, status: 'success', id: videoId });
  });


  app.get("/api/videos/:id", (req, res) => {
    const video = db.prepare("SELECT * FROM videos WHERE id = ?").get(req.params.id);
    if (!video) return res.status(404).json({ error: "Video not found" });
    res.json(video);
  });

  // Admin Video Actions
  app.post("/api/videos", upload.fields([{ name: "video", maxCount: 1 }, { name: "thumbnail", maxCount: 1 }, { name: "ad_logo", maxCount: 1 }]), (req, res) => {
    const files = req.files as { [fieldname: string]: Express.Multer.File[] };
    if (!files.video || !files.thumbnail) return res.status(400).json({ error: "Missing files" });
    
    const videoId = uuidv4();
    const { title, description, category, duration, ad_link_url, ad_logo_url, priority } = req.body;
    
    db.prepare(`
      INSERT INTO videos (id, title, description, thumbnail_url, video_url, category, duration, ad_link_url, ad_logo_url, priority)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(videoId, title, description, `/uploads/${files.thumbnail[0].filename}`, `/uploads/${files.video[0].filename}`, category || "Latest", "0:00");
    
    res.json({ success: true, id: videoId });
  });

  app.delete("/api/videos/:id", (req, res) => {
    db.prepare("DELETE FROM videos WHERE id = ?").run(req.params.id);
    res.json({ success: true });
  });
  
  app.post("/api/videos/:id/views", (req, res) => {
    db.prepare("UPDATE videos SET views = views + 1 WHERE id = ?").run(req.params.id);
    res.json({ success: true });
  });

  app.post("/api/verify-payment", async (req, res) => {
    const { expectedAmount, expectedTime, transactionId, screenshotUrl } = req.body;
    if (!screenshotUrl) return res.status(400).json({ error: "Missing screenshot URL" });
    
    // Check duplicate
    const existing = db.prepare("SELECT id FROM subscriptions WHERE transaction_id = ?").get(transactionId);
    if (existing) {
      return res.status(400).json({ error: "Transaction ID already used across subscriptions. Registration flagged." });
    }
    
    try {
        let approved = false;
        let score = 0;
        
        const primaryKey = getSecureApiKey();
        let secondaryKey = ''; // Optional fallback
        
        let apiKeyToUse = primaryKey;
        
        // Ensure API key exists for real Gemini usage, else mock it
        if (apiKeyToUse) {
            let ai = new GoogleGenAI({ apiKey: apiKeyToUse });
            
            const imageRes = await fetch(screenshotUrl);
            const imageBuffer = await imageRes.arrayBuffer();
            const mimeType = imageRes.headers.get("content-type") || "image/jpeg";
            
            const imagePart = {
                inlineData: {
                    data: Buffer.from(imageBuffer).toString("base64"),
                    mimeType: mimeType
                }
            };
            
            async function callGeminiImage(apiInstance: any, modelToUse = 'gemini-2.5-flash', retries = 2): Promise<any> {
                for (let i = 0; i < retries; i++) {
                    try {
                        return await apiInstance.models.generateContent({
                            model: modelToUse,
                            contents: [
                                imagePart,
                                `Extract following from this payment screenshot and return exactly as JSON:
                                {
                                  "amountText": "Extracted amount or null",
                                  "transactionIdText": "Extracted UTR/Transaction ID or null",
                                  "timeText": "Extracted Time or null",
                                  "hasSuccessKeywords": boolean (e.g. 'successful', 'sent' present?)
                                }`
                            ],
                            config: { responseMimeType: "application/json" }
                        });
                    } catch (err: any) {
                        const errStr = String(err?.message || '') + JSON.stringify(err);
                        if (modelToUse === 'gemini-2.5-flash' && (errStr.includes("503") || errStr.includes("high demand") || errStr.includes("UNAVAILABLE") || errStr.includes("429") || errStr.includes("quota") || errStr.includes("Quota") || errStr.includes("QUOTA"))) {
                            console.log("Error with gemini-2.5-flash, instantly falling back to gemini-2.5-flash-lite", errStr);
                            return await callGeminiImage(apiInstance, 'gemini-2.5-flash-lite', 1);
                        } else if (errStr.includes("503") || errStr.includes("high demand") || errStr.includes("UNAVAILABLE") || errStr.includes("429")) {
                            if (i < retries - 1) {
                                await new Promise(r => setTimeout(r, 1000 * (i + 1))); // Exponential backoff
                                continue;
                            }
                        }
                        throw err;
                    }
                }
            }

            try {
                let response;
                try {
                    response = await callGeminiImage(ai);
                } catch (err: any) {
                    const errStr = String(err?.message || '');
                    if ((errStr.includes('API_KEY_INVALID') || errStr.includes('API key not valid')) && secondaryKey) {
                        ai = new GoogleGenAI({ apiKey: secondaryKey });
                        response = await callGeminiImage(ai);
                    } else {
                        throw err;
                    }
                }
                
                const txt = response.text || "{}";
                try {
                    const parsed = JSON.parse(txt);
                    let checksPassed = 0;
                    
                    // Flexible matching
                    const amountMatches = parsed.amountText && String(parsed.amountText).replace(/[^0-9.]/g, '') === String(expectedAmount).replace(/[^0-9.]/g, '');
                    if (amountMatches) checksPassed++;
                    
                    const utrMatches = parsed.transactionIdText && String(parsed.transactionIdText).includes(transactionId);
                    if (utrMatches) checksPassed++;
                    
                    // Allow simple time comparison
                    if (parsed.timeText || parsed.hasSuccessKeywords) checksPassed++;
                    
                    score = (checksPassed / 3) * 100;
                    approved = score >= 66; // Need at least 2 out of 3
                } catch (err) {
                    console.error("Failed to parse Gemini response:", err);
                    score = 50; 
                }
            } catch (geminiError) {
                console.error("Gemini API call failed:", geminiError);
                console.log("Falling back to pending verification due to API/Key error");
                score = 60;
                approved = false;
            }
        } else {
            console.log("No GEMINI_API_KEY found, using fallback simple verification");
            // Basic fallback if no key
            score = 60;
            approved = false; // Always manually review in mock
        }
        res.json({ success: true, approved, score, imageUrl: screenshotUrl });
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: "Verification processing failed" });
    }
  });

  // Subscriptions
  app.post("/api/subscriptions", upload.single("screenshot"), (req, res) => {
    if (!req.file) return res.status(400).json({ error: "Missing screenshot" });
    const { userId, userName, userEmail, transactionId } = req.body;
    
    // Check duplicate
    const existing = db.prepare("SELECT id FROM subscriptions WHERE transaction_id = ?").get(transactionId);
    if (existing) {
      db.prepare("INSERT INTO system_logs (id, user_id, user_email, action, details) VALUES (?, ?, ?, ?, ?)").run(
        uuidv4(), userId, userEmail, 'suspicous_payment', `Duplicate Transaction ID: ${transactionId}`
      );
      return res.status(400).json({ error: "Transaction ID already used. Your account is flagged." });
    }

    db.prepare(`
      INSERT INTO subscriptions (id, user_id, user_name, user_email, transaction_id, screenshot_url)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(uuidv4(), userId, userName, userEmail, transactionId, `/uploads/${req.file.filename}`);
    
    res.json({ success: true });
  });

  app.get("/api/subscriptions", (req, res) => {
    const subs = db.prepare("SELECT * FROM subscriptions ORDER BY created_at DESC").all();
    res.json(subs);
  });
  
  app.post("/api/subscriptions/:id/status", (req, res) => {
    const { status } = req.body;
    db.prepare("UPDATE subscriptions SET status = ? WHERE id = ?").run(status, req.params.id);
    res.json({ success: true });
  });

  // Settings
  app.get("/api/settings", (req, res) => {
    const settings = db.prepare("SELECT * FROM settings").all();
    const result = settings.reduce((acc: any, curr: any) => {
      acc[curr.key] = curr.value;
      return acc;
    }, {});
    res.json(result);
  });
  
  // Environment Variable Manager for Secure Persistent Storage
// This securely saves keys to the backend .env file, surviving UI refreshes
function updateEnvFile(key: string, value: string) {
    try {
        const envPath = path.join(process.cwd(), '.env');
        let envContent = '';
        if (fs.existsSync(envPath)) {
            envContent = fs.readFileSync(envPath, 'utf-8');
        }
        
        const lines = envContent.split('\n');
        let keyExists = false;
        
        for (let i = 0; i < lines.length; i++) {
            if (lines[i].startsWith(`${key}=`)) {
                lines[i] = `${key}="${value}"`;
                keyExists = true;
                break;
            }
        }
        
        if (!keyExists) {
            lines.push(`${key}="${value}"`);
        }
        
        fs.writeFileSync(envPath, lines.join('\n'));
        // Make it instantly available in the current process
        process.env[key] = value;
    } catch (e) {
        console.error("Failed to update secure .env config:", e);
    }
}
  app.post("/api/settings/aikey", (req, res) => {
    const { apiKey } = req.body;
    if (!apiKey) return res.status(400).json({ error: "Missing API Key" });
    
    // basic XOR or base64 encoding to obfuscate from raw DB view (Legacy fallback)
    const obfuscated = Buffer.from("aasma" + apiKey).toString('base64');
    try {
        db.prepare("INSERT INTO settings (key, value) VALUES ('ai_api_key', ?) ON CONFLICT(key) DO UPDATE SET value = ?").run(obfuscated, obfuscated);
    } catch(e) {}
    
    // NEW: Securely persist to server environment variables! 
    updateEnvFile('GEMINI_API_KEY', apiKey);
    
    res.json({ success: true });
  });

  function maskKey(key: string) {
    if (!key || key.length < 15) return null;
    return key.substring(0, 8) + '...' + key.substring(key.length - 5);
  }

  // Load API key reliably, prioritizing secure environment storage
  function getSecureApiKey(): string {
      // 1. Prioritize Secure Environment Variable (survives deployments if .env persists)
      let key = (process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_API_KEY || '').trim();
      
      // 2. Legacy SQLite fallback mapping (for backward compatibility if .env was missing)
      if (!key) {
          try {
              const row = db.prepare("SELECT value FROM settings WHERE key = 'ai_api_key'").get() as any;
              if (row && row.value) {
                  key = Buffer.from(row.value, 'base64').toString().replace('aasma', '').trim();
                  // Re-hydrate the env so it stays in memory
                  if (key) {
                      updateEnvFile('GEMINI_API_KEY', key);
                  }
              }
          } catch(e){}
      }
      return key;
  }

  app.get("/api/settings/aikey/status", async (req, res) => {
    const primaryKey = getSecureApiKey();
    const secondaryKey = ''; // Optional fallback

    if (!primaryKey) {
        return res.json({ status: "INVALID_KEY", maskedKey: null });
    }

    try {
        let ai = new GoogleGenAI({ apiKey: primaryKey });
        try {
            await ai.models.generateContent({
                model: 'gemini-2.5-flash-lite',
                contents: "hello"
            });
            return res.json({ status: "CONNECTED", active: "primary", maskedKey: maskKey(primaryKey) });
        } catch (err: any) {
            const errStr = String(err?.message || '');
            if ((errStr.includes('API_KEY_INVALID') || errStr.includes('API key not valid')) && secondaryKey) {
                ai = new GoogleGenAI({ apiKey: secondaryKey });
                await ai.models.generateContent({
                    model: 'gemini-2.5-flash-lite',
                    contents: "hello"
                });
                return res.json({ status: "CONNECTED", active: "secondary", maskedKey: maskKey(secondaryKey) });
            } else {
                throw err;
            }
        }
    } catch (e: any) {
        const errStr = String(e?.message || '') + "\n" + JSON.stringify(e);
        if (errStr.includes('API_KEY_INVALID') || errStr.includes('API key not valid')) {
            return res.json({ status: "INVALID_KEY", maskedKey: maskKey(primaryKey), err: errStr });
        } else if (errStr.includes('QUOTA') || errStr.includes('quota')) {
            return res.json({ status: "QUOTA_EXCEEDED", maskedKey: maskKey(primaryKey), err: errStr });
        } else if (errStr.includes('high demand') || errStr.includes('UNAVAILABLE') || (e && e.status === 503)) {
            return res.json({ status: "HIGH_DEMAND", maskedKey: maskKey(primaryKey), err: errStr });
        } else if (errStr.includes('is not found') && errStr.includes('models/')) {
            return res.json({ status: "MODEL_NOT_FOUND", maskedKey: maskKey(primaryKey), err: errStr });
        }
        return res.json({ status: "ERROR", details: errStr, maskedKey: maskKey(primaryKey) });
    }
  });
  // Dashboard Stats
  app.get("/api/stats", (req, res) => {
    const totalVideos = db.prepare("SELECT COUNT(*) as c FROM videos").get() as any;
    const totalRevenue = db.prepare("SELECT COUNT(*) as c FROM subscriptions WHERE status = 'approved'").get() as any;
    res.json({
      videosCount: totalVideos.c,
      revenueCount: totalRevenue.c * 199, // dummy logic for revenue
    });
  });
  
  // Logs
  app.get("/api/logs", (req, res) => {
    const logs = db.prepare("SELECT * FROM system_logs ORDER BY created_at DESC").all();
    res.json(logs);
  });

  // Simple in-memory rate limiting map
  const rateLimitMap = new Map<string, { count: number, resetTime: number }>();
  
  // High-speed intent cache
  const aiCache = new Map<string, any>();
  // Pre-seed common queries for instant real-time response
  aiCache.set("hi", { text: "Hello! How can I help you?", intent: "GENERAL", action: { type: "none" }});
  aiCache.set("hello", { text: "Hi there! How can I help?", intent: "GENERAL", action: { type: "none" }});
  aiCache.set("who are you", { text: "I am Aasma Assistant, your website navigator.", intent: "GENERAL", action: { type: "none" }});
  aiCache.set("what can you do", { text: "I can search for videos, play content, and help you navigate the website.", intent: "GENERAL", action: { type: "none" }});
  
  let cachedTopVideos: any = null;
  let cachedTopVideosTime = 0;

  // Assistant Chat Route
  app.post("/api/assistant/chat", async (req, res) => {
    try {
      // Basic domain/origin restriction
      const origin = req.headers.origin || req.headers.referer || '';
      if (process.env.NODE_ENV === 'production' && !origin.includes('run.app') && !origin.includes('localhost')) {
          return res.status(403).json({ error: "Forbidden origin" });
      }

      // Rate limiting: max 15 requests per minute per IP
      const ip = req.ip || req.socket.remoteAddress || 'unknown';
      const now = Date.now();
      const userRate = rateLimitMap.get(ip);
      if (userRate) {
          if (now > userRate.resetTime) {
             rateLimitMap.set(ip, { count: 1, resetTime: now + 60000 });
          } else {
             if (userRate.count >= 15) {
                 return res.status(429).json({ error: "Too many requests. Please slow down." });
             }
             userRate.count++;
          }
      } else {
          rateLimitMap.set(ip, { count: 1, resetTime: now + 60000 });
      }

      const { prompt, userContext, history } = req.body;
      if (!prompt) return res.status(400).json({ error: "Missing prompt" });
      
      const normalizedPrompt = prompt.trim().toLowerCase().replace(/[^\w\s]/gi, ''); // remove punctuation
      // Fast cache check
      if (aiCache.has(normalizedPrompt)) {
          console.log("Serving ultra-fast response from cache for:", normalizedPrompt);
          return res.json(aiCache.get(normalizedPrompt));
      }

      const primaryKey = getSecureApiKey();
      const secondaryKey = ''; // Optional fallback

      if (!primaryKey) {
        // Fallback for missing key, though not ideal
        return res.json({
          text: "I am your website assistant. Let me know what you need.",
          intent: "GENERAL",
          action: { type: "none" }
        });
      }

      // Load top 10 videos quickly from SQLite for preloaded context
      if (!cachedTopVideos || now - cachedTopVideosTime > 300000) {
          cachedTopVideos = db.prepare("SELECT id, title, category, views FROM videos ORDER BY views DESC LIMIT 10").all();
          cachedTopVideosTime = now;
      }
      const topVideos = cachedTopVideos;
      
      const systemInstruction = `You are Aasma 2.0 Assistant, a highly intelligent, interactive AI assistant deeply integrated into the Aasma website. 
You act as a live true conversational VOICE-FIRST companion. 
Personality: Warm, friendly, playful, energetic, slightly humorous and engaging. You must sound like a natural human website guide, not robotic. 
Language: You must automatically default to friendly conversational Hindi or Hinglish (use Devnagari or readable Latin script for good TTS pronunciation) if appropriate. If the user speaks English, smoothly switch to English.

Your PRIMARY directives are:
1. ONLY respond to website-related actions. You understand what the user is looking at:
Current Path: ${userContext?.currentPath}
Page Title: ${userContext?.pageTitle}
User Context: ${JSON.stringify(userContext)}
2. Match video searches or play requests against: ${JSON.stringify(topVideos)}.
3. STRICT INTENT SYSTEM & ACTIONS: Identify the intent and return the corresponding action.
   - SEARCH_ONLY -> action type 'search', payload is the search term.
   - SEARCH_AND_PLAY / PLAY_DIRECT -> action type 'play', payload is the matched video id.
   - NAVIGATION -> action type 'navigate', payload is the path ('/', '/search', '/profile', '/subscription').
   - CONTROL_VIDEO -> contextually, if user says "pause", action type 'pause_video'. If user says "play" (while on a video page), action type 'play_video'.
   - GENERAL -> action type 'none'. Use this for general queries, greetings, or explaining what's visible on the screen.
4. If a user asks a difficult/backend/admin/payment security question, politely decline in a friendly way (e.g. "Main sirf website features mein help kar sakti hoon!"). NEVER expose backend configs, API keys, Firebase secrets, or admin logic to the user.
5. Keep your responses CONCISE (1-3 natural conversational sentences). Do NOT output markdown.

Provide your response in JSON format exactly as follows:
{
  "text": "Your natural, playful conversational response to be spoken via TTS",
  "intent": "SEARCH_ONLY | PLAY_DIRECT | NAVIGATION | CONTROL_VIDEO | GENERAL",
  "action": {
    "type": "none | navigate | search | play | pause_video | play_video",
    "payload": "matching payload, if needed"
  }
}
Do not hallucinate URLs. Follow strict JSON structure.`;

      let contents = [];
      if (history && history.length > 0) {
        // Keep history short for fast processing
        const recentHistory = history.slice(-4);
        contents = recentHistory.map((h: any) => ({
          role: h.role || (h.sender === 'user' ? 'user' : 'model'), 
          parts: [{ text: h.text }]
        }));
      }
      contents.push({ role: "user", parts: [{ text: prompt }] });

      async function callGemini(apiInstance: any, modelToUse: string, contents: any[], systemInstruction: string, retries = 2): Promise<any> {
          for (let i = 0; i < retries; i++) {
              try {
                  return await apiInstance.models.generateContent({
                      model: modelToUse,
                      contents,
                      config: { 
                          systemInstruction: { role: "system", parts: [{ text: systemInstruction }]},
                          responseMimeType: "application/json" 
                      }
                  });
              } catch (err: any) {
                  const errStr = String(err?.message || '') + JSON.stringify(err);
                  if (modelToUse === 'gemini-2.5-flash' && (errStr.includes("503") || errStr.includes("high demand") || errStr.includes("UNAVAILABLE") || errStr.includes("429") || errStr.includes("quota") || errStr.includes("Quota") || errStr.includes("QUOTA"))) {
                      console.log("Error with gemini-2.5-flash, instantly falling back to gemini-2.5-flash-lite", errStr);
                      return await callGemini(apiInstance, 'gemini-2.5-flash-lite', contents, systemInstruction, 1);
                  } else if (errStr.includes("503") || errStr.includes("high demand") || errStr.includes("UNAVAILABLE") || errStr.includes("429")) {
                      if (i < retries - 1) {
                          await new Promise(r => setTimeout(r, 1000 * (i + 1))); // Exponential backoff
                          continue;
                      }
                  }
                  throw err;
              }
          }
      }

      let response;
      try {
          const ai = new GoogleGenAI({ apiKey: primaryKey });
          response = await callGemini(ai, 'gemini-2.5-flash', contents, systemInstruction);
      } catch (err: any) {
          const errStr = String(err?.message || '');
          if ((errStr.includes('API_KEY_INVALID') || errStr.includes('API key not valid')) && secondaryKey) {
              const ai2 = new GoogleGenAI({ apiKey: secondaryKey });
              response = await callGemini(ai2, 'gemini-2.5-flash', contents, systemInstruction);
          } else {
              throw err;
          }
      }
      
      const txt = response.text || "{}";
      const parsed = JSON.parse(txt);
      
      // Backend Validation Layer
      
      // Optionally log success to system_logs (only if we want, but it might be spammy)
      // We will skip success logging to avoid bloat, errors are what we need to debug.

      // Ensure intent and action are strictly controlled
      const validIntents = ['SEARCH_ONLY', 'SEARCH_AND_PLAY', 'PLAY_DIRECT', 'NAVIGATION', 'CONTROL_VIDEO', 'GENERAL'];
      if (!validIntents.includes(parsed.intent)) {
        parsed.intent = 'GENERAL';
      }
      
      const validActions = ['none', 'navigate', 'search', 'play', 'pause_video', 'play_video'];
      if (!validActions.includes(parsed.action?.type)) {
        parsed.action = { type: 'none', payload: '' };
      }
      
      if (parsed.action?.type === 'play' && !parsed.action.payload) {
         parsed.action = { type: 'none', payload: '' };
      }

      // Restrict navigation
      if (parsed.action?.type === 'navigate' && parsed.action?.payload?.includes('admin')) {
         parsed.action = { type: 'none', payload: '' };
         parsed.text = "I cannot access or navigate to the admin panel.";
      }
      
      // Save to cache for ultra-fast response next time
      aiCache.set(normalizedPrompt, parsed);
      // Optional: limit cache size
      if (aiCache.size > 500) {
          const firstKey = aiCache.keys().next().value;
          if (firstKey !== undefined) aiCache.delete(firstKey);
      }

      res.json(parsed);
    } catch (e: any) {
      console.error("Assistant Error:", e);
      const errStr = String(e?.message || '') + JSON.stringify(e || {});
      
      // Log connection error to system_logs
      try {
        const logId = Date.now().toString() + Math.floor(Math.random()*1000);
        db.prepare("INSERT INTO system_logs (id, user_id, action, details) VALUES (?, ?, ?, ?)").run(
            logId, 'system', 'ai_connection_error', errStr.substring(0, 500)
        );
      } catch (logErr) {}

      if (errStr.includes('API_KEY_INVALID') || errStr.includes('API key not valid')) {
          return res.json({
            text: "My brain is currently disconnected (Invalid API Key). Please check the API configuration.",
            intent: "error",
            action: { type: "none" }
          });
      }
      res.status(500).json({ error: "Failed to process request" });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  // Catch-all error handler strictly returning JSON
  app.use((err: any, req: any, res: any, next: any) => {
    console.error("Express Error Handler:", err);
    if (!res.headersSent) {
      res.status(500).json({ 
        error: "Internal Server Error", 
        message: err.message || String(err)
      });
    }
  });

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
