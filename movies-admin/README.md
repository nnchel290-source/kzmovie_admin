# Movies Admin — Панель управления фильмами

Административная панель для управления библиотекой фильмов.

## Стек
- **Backend:** Node.js + Express
- **База данных:** PostgreSQL
- **Frontend:** HTML5 + CSS3 + JavaScript (нативный, без фреймворков)
- **Загрузка файлов:** Multer

## Структура проекта
```
movies-admin/
├── backend/
│   ├── middleware/
│   │   └── auth.js          # Middleware авторизации
│   ├── routes/
│   │   ├── auth.js          # Логин / логаут / проверка сессии
│   │   ├── genres.js        # CRUD жанров
│   │   └── movies.js        # CRUD фильмов + загрузка файлов
│   ├── uploads/
│   │   ├── posters/         # Постеры фильмов
│   │   └── trailers/        # Трейлеры фильмов
│   ├── db.js                # Подключение к БД + инициализация таблиц
│   ├── server.js            # Точка входа Express
│   └── package.json
├── frontend/
│   ├── css/
│   │   └── main.css         # Все стили (без фреймворков)
│   ├── js/
│   │   └── app.js           # SPA логика
│   └── index.html           # Единственная HTML страница
├── init.sql                 # SQL-скрипт создания БД
└── README.md
```

## Быстрый запуск

### 1. Подготовьте PostgreSQL

```bash
psql -U postgres -c "CREATE DATABASE movies_admin;"
```

*(Таблицы создаются автоматически при первом запуске сервера)*

### 2. Настройте переменные окружения (опционально)

Создайте файл `backend/.env` или задайте переменные среды:

```
DB_HOST=localhost
DB_PORT=5432
DB_NAME=movies_admin
DB_USER=postgres
DB_PASSWORD=postgres
PORT=3000
```

### 3. Установите зависимости и запустите

```bash
cd backend
npm install
node server.js
```

### 4. Откройте приложение

Перейдите на `http://localhost:3000`

**Данные для входа по умолчанию:**
- Логин: `admin`
- Пароль: `admin123`

## API Endpoints

### Auth
| Метод | URL | Описание |
|-------|-----|----------|
| POST | /api/auth/login | Вход |
| POST | /api/auth/logout | Выход |
| GET | /api/auth/me | Проверка сессии |

### Genres
| Метод | URL | Описание |
|-------|-----|----------|
| GET | /api/genres | Список жанров |
| GET | /api/genres/:id | Один жанр |
| POST | /api/genres | Создать жанр |
| PUT | /api/genres/:id | Обновить жанр |
| DELETE | /api/genres/:id | Удалить жанр |

### Movies
| Метод | URL | Описание |
|-------|-----|----------|
| GET | /api/movies | Список фильмов (с фильтрами) |
| GET | /api/movies/:id | Один фильм |
| POST | /api/movies | Создать фильм (multipart/form-data) |
| PUT | /api/movies/:id | Обновить фильм (multipart/form-data) |
| DELETE | /api/movies/:id | Удалить фильм + медиафайлы |

**Фильтры для GET /api/movies:**
- `?search=название` — поиск по названию
- `?genre_id=1` — фильтр по жанру
- `?year_from=2000&year_to=2023` — фильтр по году

## Реализованный функционал

- ✅ Авторизация по логину/паролю (bcrypt)
- ✅ Сессии (express-session)
- ✅ Защита API — 401 для неавторизованных
- ✅ CRUD жанров
- ✅ Запрет удаления жанра с фильмами
- ✅ CRUD фильмов
- ✅ Загрузка постера (image/*) и трейлера (video/*)
- ✅ Удаление медиафайлов при удалении фильма
- ✅ Поиск по названию + фильтры
- ✅ SPA без перезагрузки страниц
- ✅ Просмотр трейлера прямо в интерфейсе (тег `<video>`)
- ✅ Валидация обязательных полей и года
- ✅ Все стили написаны вручную (CSS-фреймворки не использованы)
