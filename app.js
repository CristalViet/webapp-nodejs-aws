require('dotenv').config();
const express = require('express');
const expressLayouts = require('express-ejs-layouts');
const bodyParser = require('body-parser');
const mysql = require('mysql2/promise');
const multer = require('multer');
const path = require('path');
const os = require('os');
const fs = require('fs');

// Validate required environment variables early
const requiredEnv = ['DB_HOST', 'DB_USER', 'DB_PASS', 'DB_NAME'];
const missing = requiredEnv.filter((k) => !process.env[k] || String(process.env[k]).trim() === '');
if (missing.length > 0) {
  console.error('Missing required environment variables:', missing.join(', '));
  console.error('Create an .env file with DB credentials before starting the app.');
  process.exit(1);
}

const DB_PORT = Number(process.env.DB_PORT || 3306);

const app = express();
app.set('view engine', 'ejs');
app.use(expressLayouts);
app.set('layout', 'layout');
app.use(bodyParser.urlencoded({ extended: true }));

// --- Multer configuration: Memory storage for RDS BLOB ---
// Store files in memory to upload directly to database
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 } // 5MB limit
});

// Serve static files
app.use('/public', express.static(path.join(__dirname, 'public')));

// --- DB pool ---
console.log(`Connecting to MySQL host=${process.env.DB_HOST} port=${DB_PORT} db=${process.env.DB_NAME} user=${process.env.DB_USER}`);
const pool = mysql.createPool({
  host: process.env.DB_HOST,
  port: DB_PORT,
  user: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  connectTimeout: 10000
});

// Serve image from database
app.get('/image/:id', async (req, res) => {
  try {
    const postId = parseInt(req.params.id);
    const [rows] = await pool.query('SELECT image_blob, image_mimetype FROM posts WHERE id = ?', [postId]);
    
    if (rows.length === 0 || !rows[0].image_blob) {
      return res.status(404).send('Image not found');
    }
    
    const imageBuffer = rows[0].image_blob;
    const mimetype = rows[0].image_mimetype || 'image/jpeg';
    
    res.contentType(mimetype);
    res.send(imageBuffer);
  } catch (err) {
    console.error('Image serve error', err);
    res.status(500).send('Error serving image');
  }
});

// Home: list posts
app.get('/', async (req, res) => {
  try {
    // Only select non-BLOB fields for list view
    const [rows] = await pool.query('SELECT id, title, content, created_at, (image_blob IS NOT NULL) as has_image FROM posts ORDER BY created_at DESC LIMIT 200');
    
    // Map posts to include image URL
    const posts = rows.map(post => ({
      ...post,
      image_path: post.has_image ? `/image/${post.id}` : null
    }));
    
    res.render('index', { posts, server: os.hostname() });
  } catch (err) {
    console.error('DB read error', err);
    res.status(500).send('Error reading posts from DB');
  }
});

// Upload (form): accepts title, content, image
app.post('/upload', upload.single('image'), async (req, res) => {
  const title = (req.body.title || '').trim();
  const content = (req.body.content || '').trim();
  const file = req.file;

  if (!title || !content) {
    return res.redirect('/');
  }

  try {
    // If file exists, save BLOB to database
    if (file) {
      await pool.query(
        'INSERT INTO posts (title, content, image_blob, image_mimetype) VALUES (?, ?, ?, ?)',
        [title, content, file.buffer, file.mimetype || 'image/jpeg']
      );
      console.log(`Uploaded image to RDS for post: ${title}`);
    } else {
      await pool.query(
        'INSERT INTO posts (title, content) VALUES (?, ?)',
        [title, content]
      );
    }
    
    res.redirect('/');
  } catch (err) {
    console.error('DB insert error', err);
    res.status(500).send('Error saving post');
  }
});

// View post detail
app.get('/post/:id', async (req, res) => {
  try {
    const postId = parseInt(req.params.id);
    console.log(`[DEBUG] Accessing post ID: ${postId}`);
    
    const [rows] = await pool.query(
      'SELECT id, title, content, created_at, (image_blob IS NOT NULL) as has_image FROM posts WHERE id = ?',
      [postId]
    );
    
    if (rows.length === 0) {
      console.log(`[DEBUG] Post ${postId} not found`);
      return res.status(404).send('Post not found');
    }
    
    const post = {
      ...rows[0],
      image_path: rows[0].has_image ? `/image/${postId}` : null
    };
    
    console.log(`[DEBUG] Rendering detail for post: ${post.title}`);
    res.render('detail', { post, server: os.hostname() });
  } catch (err) {
    console.error('DB read error', err);
    res.status(500).send(`Error reading post from DB: ${err.message}`);
  }
});

// Edit post form
app.get('/post/:id/edit', async (req, res) => {
  try {
    const postId = parseInt(req.params.id);
    const [rows] = await pool.query(
      'SELECT id, title, content, created_at, (image_blob IS NOT NULL) as has_image FROM posts WHERE id = ?',
      [postId]
    );
    
    if (rows.length === 0) {
      return res.status(404).send('Post not found');
    }
    
    const post = {
      ...rows[0],
      image_path: rows[0].has_image ? `/image/${postId}` : null
    };
    
    res.render('edit', { post, server: os.hostname() });
  } catch (err) {
    console.error('DB read error', err);
    res.status(500).send('Error reading post from DB');
  }
});

// Update post
app.post('/post/:id/update', upload.single('image'), async (req, res) => {
  try {
    const postId = parseInt(req.params.id);
    const title = (req.body.title || '').trim();
    const content = (req.body.content || '').trim();
    const file = req.file;
    const deleteImage = req.body.delete_image === 'true';

    if (!title || !content) {
      return res.redirect(`/post/${postId}/edit`);
    }

    // Get current post
    const [currentRows] = await pool.query('SELECT id FROM posts WHERE id = ?', [postId]);
    if (currentRows.length === 0) {
      return res.status(404).send('Post not found');
    }

    // Handle image deletion
    if (deleteImage) {
      await pool.query('UPDATE posts SET image_blob = NULL, image_mimetype = NULL WHERE id = ?', [postId]);
      console.log(`Deleted image for post ${postId}`);
    }

    // Handle new image upload
    if (file) {
      await pool.query(
        'UPDATE posts SET title = ?, content = ?, image_blob = ?, image_mimetype = ? WHERE id = ?',
        [title, content, file.buffer, file.mimetype || 'image/jpeg', postId]
      );
      console.log(`Updated post ${postId} with new image`);
    } else {
      // Update without changing image
      await pool.query('UPDATE posts SET title = ?, content = ? WHERE id = ?', [title, content, postId]);
    }
    
    res.redirect(`/post/${postId}`);
  } catch (err) {
    console.error('DB update error', err);
    res.status(500).send('Error updating post');
  }
});

// Delete post
app.post('/post/:id/delete', async (req, res) => {
  try {
    const postId = parseInt(req.params.id);
    
    // Delete post (image will be deleted automatically with CASCADE or as part of row deletion)
    await pool.query('DELETE FROM posts WHERE id = ?', [postId]);
    console.log(`Deleted post ${postId}`);
    res.redirect('/');
  } catch (err) {
    console.error('DB delete error', err);
    res.status(500).send('Error deleting post');
  }
});

// Basic health check for ALB
app.get('/health', (req, res) => {
  res.status(200).send('OK');
});

// DB test endpoint for troubleshooting
app.get('/dbtest', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT 1 as ok');
    res.json({ ok: rows[0].ok, server: os.hostname() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Start
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Travel Guestbook listening on port ${PORT} (server ${os.hostname()})`);
  console.log(`Routes available:`);
  console.log(`  GET  / - Home page`);
  console.log(`  GET  /post/:id - View post detail`);
  console.log(`  GET  /post/:id/edit - Edit post form`);
  console.log(`  POST /post/:id/update - Update post`);
  console.log(`  POST /post/:id/delete - Delete post`);
  console.log(`  POST /upload - Create new post`);
});
