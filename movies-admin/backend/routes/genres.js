const express = require('express');
const { pool } = require('../db');
const { requireAuth } = require('../middleware/auth');
const router = express.Router();

// GET /api/genres
router.get('/', requireAuth, async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM genres ORDER BY id');
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/genres/:id
router.get('/:id', requireAuth, async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM genres WHERE id = $1', [req.params.id]);
    if (!result.rows[0]) return res.status(404).json({ error: 'Genre not found' });
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/genres
router.post('/', requireAuth, async (req, res) => {
  const { name, description } = req.body;
  if (!name) return res.status(400).json({ error: 'Name is required' });
  try {
    const result = await pool.query(
      'INSERT INTO genres (name, description) VALUES ($1, $2) RETURNING *',
      [name, description || null]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    if (err.code === '23505') return res.status(400).json({ error: 'Genre name already exists' });
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/genres/:id
router.put('/:id', requireAuth, async (req, res) => {
  const { name, description } = req.body;
  if (!name) return res.status(400).json({ error: 'Name is required' });
  try {
    const result = await pool.query(
      'UPDATE genres SET name = $1, description = $2 WHERE id = $3 RETURNING *',
      [name, description || null, req.params.id]
    );
    if (!result.rows[0]) return res.status(404).json({ error: 'Genre not found' });
    res.json(result.rows[0]);
  } catch (err) {
    if (err.code === '23505') return res.status(400).json({ error: 'Genre name already exists' });
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/genres/:id
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    // Check if any movies use this genre
    const check = await pool.query('SELECT COUNT(*) FROM movies WHERE genre_id = $1', [req.params.id]);
    if (parseInt(check.rows[0].count) > 0) {
      return res.status(400).json({ error: 'Cannot delete genre: it has movies attached to it' });
    }
    const result = await pool.query('DELETE FROM genres WHERE id = $1 RETURNING *', [req.params.id]);
    if (!result.rows[0]) return res.status(404).json({ error: 'Genre not found' });
    res.json({ message: 'Genre deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
