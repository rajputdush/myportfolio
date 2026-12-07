# Dushyant Kumar portfolio

Deploy the entire extracted folder as one project. The frontend and admin share one API and one hostname. Keep the repository private if you want to restrict access to the résumé and contact information in the source.

## Deploy on Vercel

1. Push the extracted files to a GitHub repository. Include package.json, vercel.json and the api, admin, frontend and server folders at the root.
2. Create a new empty PostgreSQL database for the portfolio. Copy its pooled connection URL with TLS enabled. The database user needs permission to create tables on first connection. Use a dedicated database separate from LUXE.
3. Import the repository in Vercel. Choose Other as the framework and the repository root as the root directory. The included vercel.json supplies the build settings. Use Node 24.
4. In the project environment settings add DATABASE_URL and ADMIN_PASSWORD. Generate a unique random password with openssl rand -hex 32. Use the generated value directly. Keep it out of Git. Apply settings to each deployment environment you use.
5. Deploy. Visit /admin over HTTPS. Your browser prompts for username admin and your ADMIN_PASSWORD. Basic authentication replaces the previous hosted sign-in. Close the private browser session after use on shared devices. Rotate the password and redeploy to revoke access.
6. Check the homepage, /projects/, /resume and /admin. Send one test message and check it in Inbox. Changes from the editor take effect on refresh.

Without database settings the portfolio can display its bundled content. The dashboard and message storage require the database. The server creates tables automatically using server/schema.sql. Private messages and uploads from the original host are excluded. This export includes the portfolio content, original DOCX résumé and current project edits. Use the dashboard to upload an updated résumé.

## Optional services

Set TURNSTILE_SITE_KEY and TURNSTILE_SECRET_KEY together after adding the deployed hostname to your Cloudflare Turnstile widget. RESEND_API_KEY and MAIL_FROM enable message alerts. Use a sender authorized by Resend. The notification recipient is the owner address in server/app.js. Redeploy after changing variables.

Visitors can attach up to five files totaling 4 MB. Résumé uploads are limited to 4 MB. This version stores uploads in PostgreSQL. Monitor database usage. WhatsApp attachments use a private owner link.

## Local preview

Install Node 24 and run npm ci, npm run build and npm start. Open http://127.0.0.1:3000. For local admin testing copy .env.example to .env, fill the values, and run node --env-file=.env local.mjs instead of npm start. Use a test database.

## Source

- frontend/ contains the website, project data, terminal, contact form and résumé.
- admin/ contains the dashboard HTML, CSS and JavaScript.
- server/ contains the request handlers, PostgreSQL adapter, schema, and initial profile.
- api/portfolio.js is the Vercel function. Only public/ is a static output directory. Keep the admin files behind the function.
