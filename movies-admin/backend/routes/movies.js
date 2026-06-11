const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { pool } = require('../db');
const { requireAuth } = require('../middleware/auth');
const router = express.Router();

// Multer storage config
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    if (file.fieldname === 'poster') {
      cb(null, path.join(__dirname, '../uploads/posters'));
    } else if (file.fieldname === 'trailer') {
      cb(null, path.join(__dirname, '../uploads/trailers'));
    } else {
      cb(new Error('Unknown file field'), null);
    }
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    const unique = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, unique + ext);
  }
});

const upload = multer({
  storage,
  fileFilter: (req, file, cb) => {
    if (file.fieldname === 'poster') {
      if (!file.mimetype.startsWith('image/')) {
        return cb(new Error('Poster must be an image'));
      }
    }
    if (file.fieldname === 'trailer') {
      if (!file.mimetype.startsWith('video/')) {
        return cb(new Error('Trailer must be a video'));
      }
    }
    cb(null, true);
  }
});

function deleteFile(filePath) {
  if (!filePath) return;
  const fullPath = path.join(__dirname, '..', filePath.replace(/^\//, ''));
  if (fs.existsSync(fullPath)) {
    fs.unlinkSync(fullPath);
  }
}

// GET /api/movies
router.get('/', requireAuth, async (req, res) => {
  try {
    let query = `
      SELECT m.*, g.name as genre_name
      FROM movies m
      LEFT JOIN genres g ON m.genre_id = g.id
      WHERE 1=1
    `;
    const params = [];
    let i = 1;

    if (req.query.search) {
      query += ` AND m.title ILIKE $${i++}`;
      params.push(`%${req.query.search}%`);
    }
    if (req.query.genre_id) {
      query += ` AND m.genre_id = $${i++}`;
      params.push(req.query.genre_id);
    }
    if (req.query.year_from) {
      query += ` AND m.release_year >= $${i++}`;
      params.push(parseInt(req.query.year_from));
    }
    if (req.query.year_to) {
      query += ` AND m.release_year <= $${i++}`;
      params.push(parseInt(req.query.year_to));
    }

    query += ' ORDER BY m.id DESC';

    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/movies/:id
router.get('/:id', requireAuth, async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT m.*, g.name as genre_name
      FROM movies m
      LEFT JOIN genres g ON m.genre_id = g.id
      WHERE m.id = $1
    `, [req.params.id]);
    if (!result.rows[0]) return res.status(404).json({ error: 'Movie not found' });
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/movies
router.post('/', requireAuth, upload.fields([
  { name: 'poster', maxCount: 1 },
  { name: 'trailer', maxCount: 1 }
]), async (req, res) => {
  const { title, description, release_year, genre_id } = req.body;
  if (!title) return res.status(400).json({ error: 'Title is required' });
  if (release_year && isNaN(parseInt(release_year))) {
    return res.status(400).json({ error: 'Release year must be a number' });
  }

  const poster_path = req.files?.poster ? `/uploads/posters/${req.files.poster[0].filename}` : null;
  const trailer_path = req.files?.trailer ? `/uploads/trailers/${req.files.trailer[0].filename}` : null;

  try {
    const result = await pool.query(
      `INSERT INTO movies (title, description, release_year, genre_id, poster_path, trailer_path)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [title, description || null, release_year ? parseInt(release_year) : null,
       genre_id || null, poster_path, trailer_path]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    // Clean up uploaded files on error
    if (poster_path) deleteFile(poster_path);
    if (trailer_path) deleteFile(trailer_path);
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/movies/:id
router.put('/:id', requireAuth, upload.fields([
  { name: 'poster', maxCount: 1 },
  { name: 'trailer', maxCount: 1 }
]), async (req, res) => {
  const { title, description, release_year, genre_id } = req.body;
  if (!title) return res.status(400).json({ error: 'Title is required' });
  if (release_year && isNaN(parseInt(release_year))) {
    return res.status(400).json({ error: 'Release year must be a number' });
  }

  try {
    const existing = await pool.query('SELECT * FROM movies WHERE id = $1', [req.params.id]);
    if (!existing.rows[0]) return res.status(404).json({ error: 'Movie not found' });

    const movie = existing.rows[0];
    let poster_path = movie.poster_path;
    let trailer_path = movie.trailer_path;

    if (req.files?.poster) {
      deleteFile(movie.poster_path);
      poster_path = `/uploads/posters/${req.files.poster[0].filename}`;
    }
    if (req.files?.trailer) {
      deleteFile(movie.trailer_path);
      trailer_path = `/uploads/trailers/${req.files.trailer[0].filename}`;
    }

    const result = await pool.query(
      `UPDATE movies SET title=$1, description=$2, release_year=$3, genre_id=$4, poster_path=$5, trailer_path=$6
       WHERE id=$7 RETURNING *`,
      [title, description || null, release_year ? parseInt(release_year) : null,
       genre_id || null, poster_path, trailer_path, req.params.id]
    );
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/movies/:id
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const existing = await pool.query('SELECT * FROM movies WHERE id = $1', [req.params.id]);
    if (!existing.rows[0]) return res.status(404).json({ error: 'Movie not found' });

    const movie = existing.rows[0];
    deleteFile(movie.poster_path);
    deleteFile(movie.trailer_path);

    await pool.query('DELETE FROM movies WHERE id = $1', [req.params.id]);
    res.json({ message: 'Movie deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
