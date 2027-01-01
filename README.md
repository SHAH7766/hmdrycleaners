# HM Drycleaners homepage

Upload everything inside `site/` to the web host. No build step or database is needed.

- Text and layout: `site/index.html`
- Prices, client logos and services: the lists at the top of `site/js/app.js`
- The four prices shown on the big panels are also written in `site/index.html`
- Opening hours: `site/index.html` (the visible text) and `site/js/app.js` (open now, booking days)
- 3D clothes: `src/scene.js`. After editing, run `npm install` and `npm run build`

Vercel serves the `site/` folder as it is (see `vercel.json`), so run the build and commit `site/js/scene.js` after changing the 3D.
