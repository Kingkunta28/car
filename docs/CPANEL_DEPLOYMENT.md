# cPanel deployment with Neon PostgreSQL

This deployment keeps the existing Neon production branch and separates the
two web applications:

- `https://www.mambocarhire.com` serves the static Vite build.
- `https://api.mambocarhire.com` runs Django through Phusion Passenger.
- Neon continues to provide the direct migration URL and pooled application URL.

## Hosting prerequisites

The cPanel account must provide Application Manager or Setup Python App,
Passenger, Python 3.11, Terminal or SSH,
Cron Jobs, and SSL for both hostnames. Node.js is only needed on the development
machine because the built frontend is static.

## 1. Build and upload the frontend

Copy `frontend/.env.cpanel.example` to `frontend/.env.production`, verify the
two URLs, and build locally:

```powershell
cd frontend
npm ci
npm run build
```

Upload the *contents* of `frontend/dist/` to the document root for
`www.mambocarhire.com` (commonly `/home/CPANEL_USERNAME/public_html/`). The
build includes `public/.htaccess`, which provides React Router fallback and
security/cache headers. Do not upload `src/` or `node_modules/`.

## 2. Upload and register Django

Upload `backend/` outside the public document root, for example:

```text
/home/CPANEL_USERNAME/mambo/backend
```

In Application Manager or Setup Python App, register:

```text
Domain: api.mambocarhire.com
Application root: mambo/backend
Startup file: passenger_wsgi.py
Entry point: application
```

Activate the environment using the command cPanel displays, then install the
locked project requirements:

```bash
cd /home/CPANEL_USERNAME/mambo/backend
source /home/CPANEL_USERNAME/virtualenv/mambo/backend/3.11/bin/activate
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
```

The virtual-environment path is an example; use the exact path displayed by
cPanel.

## 3. Configure the application environment

Add the variables from `backend/.env.cpanel.example` in cPanel's environment
variable interface. Replace every placeholder and copy the existing Neon
direct and pooled URLs exactly. Do not put real values in Git or `public_html`.

If the Neon password contains reserved URL characters, retain the URL-encoded
connection string supplied by Neon rather than constructing it manually.

For uploads, choose one durable configuration:

1. Keep `USE_S3=True` and copy the existing Neon Object Storage `AWS_*`
   variables. This preserves existing object URLs and is preferred when the
   current production system already uses those buckets.
2. Use `USE_S3=False` and replace `CPANEL_USERNAME` in both media paths. Create
   those directories outside `public_html` and include them in cPanel backups.

## 4. Initialize and restart Django

With the cPanel Python environment active:

```bash
cd /home/CPANEL_USERNAME/mambo/backend
python manage.py check --deploy
python manage.py migrate --noinput
python manage.py collectstatic --noinput
mkdir -p tmp
touch tmp/restart.txt
```

The migration command must use `DATABASE_URL` (the direct Neon endpoint). Web
requests use `DATABASE_URL_POOLED`.

For a new administrator, temporarily add `DJANGO_SUPERUSER_EMAIL` and
`DJANGO_SUPERUSER_PASSWORD` to the cPanel environment, run:

```bash
python manage.py ensure_admin
```

Then remove `DJANGO_SUPERUSER_PASSWORD` and restart Passenger.

## 5. Add periodic jobs

When `CELERY_TASK_ALWAYS_EAGER=True`, notification tasks triggered by a request
run immediately. Add these cPanel Cron Jobs for periodic maintenance, replacing
the Python and project paths with the exact account paths:

```cron
*/5 * * * * /home/CPANEL_USERNAME/virtualenv/mambo/backend/3.11/bin/python /home/CPANEL_USERNAME/mambo/backend/manage.py process_notifications
*/10 * * * * /home/CPANEL_USERNAME/virtualenv/mambo/backend/3.11/bin/python /home/CPANEL_USERNAME/mambo/backend/manage.py release_holds
15 3 * * * /home/CPANEL_USERNAME/virtualenv/mambo/backend/3.11/bin/python /home/CPANEL_USERNAME/mambo/backend/manage.py purge_documents
```

A deployment with online payment reconciliation enabled needs a persistent
Redis and Celery worker/beat setup; ordinary shared cPanel cron is not an exact
replacement for that configuration.

## 6. DNS, SSL, and verification

Point the apex and `www` records to the cPanel server. Point `api` to the same
server, attach it to the Passenger application, and wait until AutoSSL covers
both frontend and API hostnames.

Verify in this order:

```text
https://api.mambocarhire.com/api/v1/health/
https://www.mambocarhire.com/
```

The health endpoint must return HTTP 200 with both `status` and `database` set
to `ok`. Then test admin login, quoting, booking submission, email delivery,
uploads, and a direct browser refresh on a nested frontend route.

## Updating later

For frontend changes, rebuild and replace the files in `public_html`. For
backend changes, upload the changed backend files, activate the environment,
install requirements, run migrations and collectstatic, then restart Passenger:

```bash
python -m pip install -r requirements.txt
python manage.py migrate --noinput
python manage.py collectstatic --noinput
touch tmp/restart.txt
```
