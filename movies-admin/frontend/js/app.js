/* =============================================
   MOVIES ADMIN — Frontend SPA
   ============================================= */

const API = '/api';
let currentGenreId = null;
let currentMovieId = null;
let genres = [];

// ===== INIT =====
document.addEventListener('DOMContentLoaded', async () => {
  await checkAuth();

  // Sidebar nav
  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.addEventListener('click', () => {
      const section = btn.dataset.section;
      switchSection(section);
    });
  });

  // Logout
  document.getElementById('logout-btn').addEventListener('click', logout);

  // Login form
  document.getElementById('login-btn').addEventListener('click', doLogin);
  document.getElementById('login-password').addEventListener('keydown', e => {
    if (e.key === 'Enter') doLogin();
  });

  // Movie filters live search on Enter
  document.getElementById('search-movies').addEventListener('keydown', e => {
    if (e.key === 'Enter') applyMovieFilters();
  });
});

// ===== AUTH =====
async function checkAuth() {
  try {
    const res = await fetch(`${API}/auth/me`, { credentials: 'include' });
    const data = await res.json();
    if (data.loggedIn) {
      showApp(data.username);
    } else {
      showLogin();
    }
  } catch {
    showLogin();
  }
}

async function doLogin() {
  const username = document.getElementById('login-username').value.trim();
  const password = document.getElementById('login-password').value;
  const errEl = document.getElementById('login-error');
  const btn = document.getElementById('login-btn');

  if (!username || !password) {
    showFormError(errEl, 'Заполните все поля');
    return;
  }

  btn.disabled = true;
  btn.textContent = 'Входим…';
  errEl.classList.add('hidden');

  try {
    const res = await fetch(`${API}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ username, password })
    });
    const data = await res.json();
    if (!res.ok) {
      showFormError(errEl, data.error || 'Ошибка входа');
    } else {
      showApp(data.username);
    }
  } catch {
    showFormError(errEl, 'Ошибка соединения с сервером');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Войти';
  }
}

async function logout() {
  await fetch(`${API}/auth/logout`, { method: 'POST', credentials: 'include' });
  showLogin();
}

function showLogin() {
  document.getElementById('login-page').classList.add('active');
  document.getElementById('app-page').classList.remove('active');
  document.getElementById('login-username').value = '';
  document.getElementById('login-password').value = '';
}

function showApp(username) {
  document.getElementById('login-page').classList.remove('active');
  document.getElementById('app-page').classList.add('active');
  document.getElementById('sidebar-username').textContent = username;
  switchSection('movies');
}

// ===== NAVIGATION =====
function switchSection(name) {
  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.section === name);
  });
  document.querySelectorAll('.content-section').forEach(sec => {
    sec.classList.toggle('active', sec.id === `section-${name}`);
  });
  if (name === 'genres') loadGenres();
  if (name === 'movies') { loadGenresForFilter(); loadMovies(); }
}

// ===== GENRES =====
async function loadGenres() {
  const tbody = document.getElementById('genres-tbody');
  tbody.innerHTML = '<tr><td colspan="4" class="table-loading">Загрузка…</td></tr>';
  try {
    const res = await fetch(`${API}/genres`, { credentials: 'include' });
    if (res.status === 401) { showLogin(); return; }
    genres = await res.json();
    renderGenresTable(genres);
  } catch {
    tbody.innerHTML = '<tr><td colspan="4" class="table-empty">Ошибка загрузки</td></tr>';
  }
}

function renderGenresTable(data) {
  const tbody = document.getElementById('genres-tbody');
  if (!data.length) {
    tbody.innerHTML = '<tr><td colspan="4" class="table-empty">Нет жанров. Добавьте первый!</td></tr>';
    return;
  }
  tbody.innerHTML = data.map(g => `
    <tr>
      <td><span class="badge">${g.id}</span></td>
      <td><strong>${escHtml(g.name)}</strong></td>
      <td style="color:var(--text-secondary)">${escHtml(g.description || '—')}</td>
      <td>
        <div class="actions">
          <button class="btn btn-secondary btn-sm" onclick="openGenreModal(${g.id})">Изменить</button>
          <button class="btn btn-danger btn-sm" onclick="deleteGenre(${g.id}, '${escHtml(g.name)}')">Удалить</button>
        </div>
      </td>
    </tr>
  `).join('');
}

function openGenreModal(id = null) {
  currentGenreId = id;
  document.getElementById('genre-modal-title').textContent = id ? 'Редактировать жанр' : 'Добавить жанр';
  document.getElementById('genre-modal-error').classList.add('hidden');

  if (id) {
    const genre = genres.find(g => g.id === id);
    if (genre) {
      document.getElementById('genre-name').value = genre.name;
      document.getElementById('genre-desc').value = genre.description || '';
    }
  } else {
    document.getElementById('genre-name').value = '';
    document.getElementById('genre-desc').value = '';
  }
  document.getElementById('genre-modal').classList.remove('hidden');
}

function closeGenreModal(e) {
  if (e && e.target !== document.getElementById('genre-modal')) return;
  document.getElementById('genre-modal').classList.add('hidden');
}

async function saveGenre() {
  const name = document.getElementById('genre-name').value.trim();
  const description = document.getElementById('genre-desc').value.trim();
  const errEl = document.getElementById('genre-modal-error');

  if (!name) { showFormError(errEl, 'Название обязательно'); return; }

  const method = currentGenreId ? 'PUT' : 'POST';
  const url = currentGenreId ? `${API}/genres/${currentGenreId}` : `${API}/genres`;

  try {
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ name, description })
    });
    const data = await res.json();
    if (!res.ok) { showFormError(errEl, data.error); return; }
    document.getElementById('genre-modal').classList.add('hidden');
    showToast(currentGenreId ? 'Жанр обновлён' : 'Жанр добавлен', 'success');
    loadGenres();
    loadGenresForFilter();
  } catch {
    showFormError(errEl, 'Ошибка сохранения');
  }
}

async function deleteGenre(id, name) {
  if (!confirm(`Удалить жанр «${name}»?`)) return;
  try {
    const res = await fetch(`${API}/genres/${id}`, { method: 'DELETE', credentials: 'include' });
    const data = await res.json();
    if (!res.ok) { showToast(data.error, 'error'); return; }
    showToast('Жанр удалён', 'success');
    loadGenres();
    loadGenresForFilter();
  } catch {
    showToast('Ошибка удаления', 'error');
  }
}

// ===== MOVIES =====
async function loadGenresForFilter() {
  try {
    const res = await fetch(`${API}/genres`, { credentials: 'include' });
    if (!res.ok) return;
    genres = await res.json();

    // Update filter dropdown
    const sel = document.getElementById('filter-genre');
    const cur = sel.value;
    sel.innerHTML = '<option value="">Все жанры</option>' +
      genres.map(g => `<option value="${g.id}">${escHtml(g.name)}</option>`).join('');
    sel.value = cur;

    // Update movie form select
    const mSel = document.getElementById('movie-genre');
    const mCur = mSel.value;
    mSel.innerHTML = '<option value="">— Выберите жанр —</option>' +
      genres.map(g => `<option value="${g.id}">${escHtml(g.name)}</option>`).join('');
    mSel.value = mCur;
  } catch {}
}

function getMovieFilters() {
  return {
    search: document.getElementById('search-movies').value.trim(),
    genre_id: document.getElementById('filter-genre').value,
    year_from: document.getElementById('filter-year-from').value,
    year_to: document.getElementById('filter-year-to').value
  };
}

async function loadMovies(filters = {}) {
  const tbody = document.getElementById('movies-tbody');
  tbody.innerHTML = '<tr><td colspan="6" class="table-loading">Загрузка…</td></tr>';

  const params = new URLSearchParams();
  if (filters.search)   params.set('search', filters.search);
  if (filters.genre_id) params.set('genre_id', filters.genre_id);
  if (filters.year_from) params.set('year_from', filters.year_from);
  if (filters.year_to)  params.set('year_to', filters.year_to);

  try {
    const res = await fetch(`${API}/movies?${params}`, { credentials: 'include' });
    if (res.status === 401) { showLogin(); return; }
    const movies = await res.json();
    renderMoviesTable(movies);
  } catch {
    tbody.innerHTML = '<tr><td colspan="6" class="table-empty">Ошибка загрузки</td></tr>';
  }
}

function renderMoviesTable(data) {
  const tbody = document.getElementById('movies-tbody');
  if (!data.length) {
    tbody.innerHTML = '<tr><td colspan="6" class="table-empty">Фильмы не найдены</td></tr>';
    return;
  }
  tbody.innerHTML = data.map(m => `
    <tr>
      <td>
        ${m.poster_path
          ? `<img src="${m.poster_path}" class="poster-thumb" alt="${escHtml(m.title)}" onerror="this.style.display='none'">`
          : `<div class="no-poster">🎬</div>`}
      </td>
      <td>
        <strong>${escHtml(m.title)}</strong>
        ${m.description ? `<br><span style="color:var(--text-muted);font-size:12px">${escHtml(m.description.substring(0,60))}${m.description.length>60?'…':''}</span>` : ''}
      </td>
      <td>${m.genre_name ? `<span class="badge badge-accent">${escHtml(m.genre_name)}</span>` : '<span class="badge">—</span>'}</td>
      <td>${m.release_year || '—'}</td>
      <td>
        ${m.trailer_path
          ? `<button class="btn-trailer" onclick="openTrailerViewer('${m.trailer_path}', '${escHtml(m.title)}')">▶ Смотреть</button>`
          : '<span style="color:var(--text-muted);font-size:12px">—</span>'}
      </td>
      <td>
        <div class="actions">
          <button class="btn btn-secondary btn-sm" onclick="openMovieModal(${m.id})">Изменить</button>
          <button class="btn btn-danger btn-sm" onclick="deleteMovie(${m.id}, '${escHtml(m.title)}')">Удалить</button>
        </div>
      </td>
    </tr>
  `).join('');
}

function applyMovieFilters() {
  const f = getMovieFilters();
  if (f.year_from && isNaN(parseInt(f.year_from))) {
    showToast('Год "от" должен быть числом', 'error'); return;
  }
  if (f.year_to && isNaN(parseInt(f.year_to))) {
    showToast('Год "до" должен быть числом', 'error'); return;
  }
  loadMovies(f);
}

function resetMovieFilters() {
  document.getElementById('search-movies').value = '';
  document.getElementById('filter-genre').value = '';
  document.getElementById('filter-year-from').value = '';
  document.getElementById('filter-year-to').value = '';
  loadMovies();
}

async function openMovieModal(id = null) {
  currentMovieId = id;
  document.getElementById('movie-modal-title').textContent = id ? 'Редактировать фильм' : 'Добавить фильм';
  document.getElementById('movie-modal-error').classList.add('hidden');

  // Reset form
  document.getElementById('movie-title').value = '';
  document.getElementById('movie-year').value = '';
  document.getElementById('movie-desc').value = '';
  document.getElementById('movie-genre').value = '';
  document.getElementById('movie-poster').value = '';
  document.getElementById('movie-trailer').value = '';
  document.getElementById('poster-preview').classList.add('hidden');
  document.getElementById('poster-hint').classList.remove('hidden');
  document.getElementById('trailer-preview').classList.add('hidden');
  document.getElementById('trailer-preview').src = '';
  document.getElementById('trailer-hint').classList.remove('hidden');
  document.getElementById('current-poster-note').classList.add('hidden');
  document.getElementById('current-trailer-note').classList.add('hidden');

  await loadGenresForFilter();

  if (id) {
    try {
      const res = await fetch(`${API}/movies/${id}`, { credentials: 'include' });
      const movie = await res.json();
      document.getElementById('movie-title').value = movie.title;
      document.getElementById('movie-year').value = movie.release_year || '';
      document.getElementById('movie-desc').value = movie.description || '';
      document.getElementById('movie-genre').value = movie.genre_id || '';

      if (movie.poster_path) {
        const note = document.getElementById('current-poster-note');
        note.textContent = `Текущий постер: ${movie.poster_path.split('/').pop()}`;
        note.classList.remove('hidden');
        const img = document.getElementById('poster-preview');
        img.src = movie.poster_path;
        img.classList.remove('hidden');
        document.getElementById('poster-hint').classList.add('hidden');
      }
      if (movie.trailer_path) {
        const note = document.getElementById('current-trailer-note');
        note.textContent = `Текущий трейлер: ${movie.trailer_path.split('/').pop()}`;
        note.classList.remove('hidden');
        const vid = document.getElementById('trailer-preview');
        vid.src = movie.trailer_path;
        vid.classList.remove('hidden');
        document.getElementById('trailer-hint').classList.add('hidden');
      }
    } catch {
      showToast('Не удалось загрузить данные фильма', 'error');
    }
  }

  document.getElementById('movie-modal').classList.remove('hidden');
}

function closeMovieModal(e) {
  if (e && e.target !== document.getElementById('movie-modal')) return;
  document.getElementById('movie-modal').classList.add('hidden');
}

function previewPoster(event) {
  const file = event.target.files[0];
  if (!file) return;
  const img = document.getElementById('poster-preview');
  img.src = URL.createObjectURL(file);
  img.classList.remove('hidden');
  document.getElementById('poster-hint').classList.add('hidden');
}

function previewTrailer(event) {
  const file = event.target.files[0];
  if (!file) return;
  const vid = document.getElementById('trailer-preview');
  vid.src = URL.createObjectURL(file);
  vid.classList.remove('hidden');
  document.getElementById('trailer-hint').classList.add('hidden');
}

async function saveMovie() {
  const title = document.getElementById('movie-title').value.trim();
  const year = document.getElementById('movie-year').value.trim();
  const desc = document.getElementById('movie-desc').value.trim();
  const genre_id = document.getElementById('movie-genre').value;
  const posterFile = document.getElementById('movie-poster').files[0];
  const trailerFile = document.getElementById('movie-trailer').files[0];
  const errEl = document.getElementById('movie-modal-error');

  if (!title) { showFormError(errEl, 'Название обязательно'); return; }
  if (year && isNaN(parseInt(year))) { showFormError(errEl, 'Год выпуска должен быть числом'); return; }
  if (year && (parseInt(year) < 1888 || parseInt(year) > 2099)) {
    showFormError(errEl, 'Некорректный год выпуска'); return;
  }

  const formData = new FormData();
  formData.append('title', title);
  if (year) formData.append('release_year', year);
  if (desc) formData.append('description', desc);
  if (genre_id) formData.append('genre_id', genre_id);
  if (posterFile) formData.append('poster', posterFile);
  if (trailerFile) formData.append('trailer', trailerFile);

  const method = currentMovieId ? 'PUT' : 'POST';
  const url = currentMovieId ? `${API}/movies/${currentMovieId}` : `${API}/movies`;

  try {
    const res = await fetch(url, {
      method,
      credentials: 'include',
      body: formData
    });
    const data = await res.json();
    if (!res.ok) { showFormError(errEl, data.error); return; }
    document.getElementById('movie-modal').classList.add('hidden');
    showToast(currentMovieId ? 'Фильм обновлён' : 'Фильм добавлен', 'success');
    loadMovies(getMovieFilters());
  } catch {
    showFormError(errEl, 'Ошибка сохранения');
  }
}

async function deleteMovie(id, title) {
  if (!confirm(`Удалить фильм «${title}»?\nМедиафайлы будут удалены с сервера.`)) return;
  try {
    const res = await fetch(`${API}/movies/${id}`, { method: 'DELETE', credentials: 'include' });
    const data = await res.json();
    if (!res.ok) { showToast(data.error, 'error'); return; }
    showToast('Фильм удалён', 'success');
    loadMovies(getMovieFilters());
  } catch {
    showToast('Ошибка удаления', 'error');
  }
}

// ===== TRAILER VIEWER =====
function openTrailerViewer(src, title) {
  // Open in a simple overlay with video
  const overlay = document.createElement('div');
  overlay.style.cssText = `
    position:fixed;inset:0;background:rgba(0,0,0,0.9);z-index:200;
    display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;
    padding:20px;
  `;
  overlay.innerHTML = `
    <div style="color:var(--text-secondary);font-size:13px;text-transform:uppercase;letter-spacing:.06em">${escHtml(title)}</div>
    <video src="${src}" controls autoplay style="max-width:100%;max-height:80vh;border-radius:8px;background:#000"></video>
    <button onclick="this.closest('.trailer-overlay').remove()" style="
      padding:8px 20px;background:var(--accent);border:none;border-radius:6px;
      color:white;cursor:pointer;font-size:14px;
    ">Закрыть</button>
  `;
  overlay.classList.add('trailer-overlay');
  overlay.addEventListener('click', e => { if (e.target === overlay) overlay.remove(); });
  document.body.appendChild(overlay);
}

// ===== UTILITIES =====
function escHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function showFormError(el, msg) {
  el.textContent = msg;
  el.classList.remove('hidden');
}

let toastTimer;
function showToast(msg, type = 'success') {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.className = `toast toast-${type}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 3000);
}
