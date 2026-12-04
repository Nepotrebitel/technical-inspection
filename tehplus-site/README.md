# ООО «ТЕХПЛЮС» — Официальный пункт технического осмотра (Ростов-на-Дону)

Веб-приложение и система онлайн-записи на технический осмотр для аккредитованного оператора ТО **ООО «ТЕХПЛЮС»** (аттестат РСА № 16412, г. Ростов-на-Дону, ул. Доватора, зд. 271, стр. 1).

- **Боевой домен:** https://tehosmotr-dovatora.ru
- **Панель администратора:** https://tehosmotr-dovatora.ru/admin

---

## Технологический стек

- **Frontend:** Next.js (App Router, TypeScript, Tailwind CSS)
- **Backend:** FastAPI (Python, SQLAlchemy Async)
- **База данных:** SQLite (`/var/www/tehplus/tehplus-backend/tehplus_rf.db`)
- **Веб-сервер и SSL:** Nginx + Let's Encrypt (Certbot)
- **Процессы:** `systemd` (`tehplus-frontend`, `tehplus-backend`)

---

## Структура проекта на сервере

```text
/var/www/tehplus/
├── app/                      # Страницы Next.js (главная, ОСАГО, дубликаты номеров, переоборудование, админка)
├── components/               # UI-компоненты и аналитика (SiteAnalytics.tsx)
├── public/                   # Статика, robots.txt, sitemap.xml, llms.txt
├── .env.production           # Переменные окружения фронтенда (не хранится в Git)
└── tehplus-backend/          # Бэкенд FastAPI
    ├── app/routers/          # Роутеры API (bookings.py, admin.py, analytics.py)
    ├── main.py               # Точка входа FastAPI
    ├── tehplus_rf.db         # База данных SQLite (не хранится в Git)
    └── .env                  # Секреты бэкенда: SMTP, ключ админки, лимиты слотов (не хранится в Git)