# ai.sparkbetatech.com

One fast static page. The design lives in `src/page.html`.

- Build: `node build.js` (writes `site/`)
- Live files: `site/`
- The form posts to `/api/lead`, which the web server passes to the sparkbetatech.com app. Enquiries show in the admin panel under Enquiries, with the page name `ai.sparkbetatech.com`.
- Web server settings: `deploy/nginx.conf`
