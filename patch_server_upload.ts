import fs from 'fs';
import path from 'path';
import Database from 'better-sqlite3';

// Add 'status' column to videos if it doesn't exist
const db = new Database('aasma.db');
try {
  db.exec("ALTER TABLE videos ADD COLUMN status TEXT DEFAULT 'published'");
  console.log("Added status column");
} catch (e) {
  // column might exist
  console.log("Status column might already exist", e);
}

const file = path.join(process.cwd(), 'server.ts');
let content = fs.readFileSync(file, 'utf-8');

// We will replace the `/api/videos` GET handler to support ?admin=true filtering
const oldGetVideos = `app.get("/api/videos", (req, res) => {
    const category = req.query.category as string;
    const search = req.query.search as string;
    let query = "SELECT * FROM videos";
    const params = [];
    
    if (category) {
      if (category === "Latest") {
        query += " ORDER BY created_at DESC";
      } else if (category === "Oldest") {
        query += " ORDER BY created_at ASC";
      } else if (category === "Viral") {
        query += " ORDER BY views DESC";
      } else {
        query += " WHERE category = ? ORDER BY created_at DESC";
        params.push(category);
      }
    } else if (search) {
      query += " WHERE title LIKE ? ORDER BY created_at DESC";
      params.push(\`%\${search}%\`);
    } else {
      query += " ORDER BY CASE priority WHEN 'featured' THEN 1 WHEN 'pinned' THEN 2 ELSE 3 END, created_at DESC";
    }
    
    const videos = db.prepare(query).all(...params);
    res.json(videos);
  });`;

const newGetVideos = `app.get("/api/videos", (req, res) => {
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
        params.push(\`%\${search}%\`);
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
    db.prepare(\`
      INSERT INTO videos (id, title, status)
      VALUES (?, ?, ?)
    \`).run(videoId, "Uploading Video...", "uploading");
    res.json({ success: true, id: videoId });
  });

  // Async Video Upload
  app.post("/api/videos/:id/upload", upload.single("video"), (req, res) => {
    if (!req.file) return res.status(400).json({ error: "Missing video file" });
    const videoId = req.params.id;
    
    // Automatically publish the video file and move status to 'published'
    // Metadata can be completed later
    db.prepare("UPDATE videos SET video_url = ?, status = 'published' WHERE id = ?").run(
        \`/uploads/\${req.file.filename}\`, 
        videoId
    );
    res.json({ success: true });
  });

  // Finalize video metadata
  app.put("/api/videos/:id/finalize", upload.fields([{ name: "thumbnail", maxCount: 1 }, { name: "ad_logo", maxCount: 1 }]), (req, res) => {
    const files = req.files as { [fieldname: string]: Express.Multer.File[] };
    const videoId = req.params.id;
    const { title, description, category, duration, ad_link_url, ad_logo_url, priority } = req.body;
    
    let updateQuery = "UPDATE videos SET title = ?, description = ?, category = ?, duration = ?, ad_link_url = ?, priority = ?";
    const params = [title, description, category || "Latest", duration || "0:00", ad_link_url || null, priority || 'normal'];
    
    if (files.thumbnail && files.thumbnail.length > 0) {
      updateQuery += ", thumbnail_url = ?";
      params.push(\`/uploads/\${files.thumbnail[0].filename}\`);
    }
    
    if (files.ad_logo && files.ad_logo.length > 0) {
      updateQuery += ", ad_logo_url = ?";
      params.push(\`/uploads/\${files.ad_logo[0].filename}\`);
    } else if (ad_logo_url) {
      updateQuery += ", ad_logo_url = ?";
      params.push(ad_logo_url);
    }
    
    updateQuery += " WHERE id = ?";
    params.push(videoId);
    
    db.prepare(updateQuery).run(...params);
    res.json({ success: true, id: videoId });
  });
`;

content = content.replace(oldGetVideos, newGetVideos);
fs.writeFileSync(file, content, 'utf-8');
console.log('patched server routes for background uploads');
