-- Movies Admin: Database initialization script
-- Run: psql -U postgres -d movies_admin -f init.sql

CREATE DATABASE movies_admin;
\c movies_admin;

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  username VARCHAR(100) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL
);

CREATE TABLE IF NOT EXISTS genres (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) UNIQUE NOT NULL,
  description TEXT
);

CREATE TABLE IF NOT EXISTS movies (
  id SERIAL PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  description TEXT,
  release_year INTEGER,
  genre_id INTEGER REFERENCES genres(id) ON DELETE SET NULL,
  poster_path VARCHAR(500),
  trailer_path VARCHAR(500)
);

-- Default admin user (password: admin123)
-- The app auto-creates this on first run via db.js
-- INSERT INTO users (username, password_hash) VALUES ('admin', '<bcrypt_hash>');
