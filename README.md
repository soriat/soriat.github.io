# tsoria.com

Personal homepage and side projects, deployed together on Cloudflare Workers with static assets.

## Development

Use Node.js 24 and npm. Run `npm ci`, then `npm run dev`. Restart the dev server after editing files under a project's web directory to refresh its static copy. Run `npm run check` for TypeScript, the offline tests and the production build.

- Edit `index.html` and `homepage/style.css` for the résumé and project links.
- Put each project in `projects/<slug>/` with its public files in `web/`, server code in `api/`, and tests in `tests/`.
- Vite copies each web directory to `/<slug>/`. Use relative paths. Register server endpoints in `src/worker.ts` under `/<slug>/api/`.
- Only the homepage, shared public files and project web directories ship as assets. Keep credentials in Cloudflare secrets.

## Deployment

The Worker is `tsoria-com`. The deployment branch is `master`. For automated deployments, connect this repository in Cloudflare Workers Builds. Set Node.js to 24, run `npm run check` as the build command and `npx cf deploy --prebuilt` for production. Enable previews for non-production branches. For manual recovery, run `npx cf auth login`, `npm run check`, then `npx cf deploy --prebuilt`. Roll back to a previous version under Deployments in Cloudflare.

The [Worker URL](https://tsoria-com.tsoria.workers.dev/) also serves the site independently of the custom domain. GitHub Pages retains a static fallback using CNAME, _config.yml and the small redirect in fandango/index.html. Cloudflare serves the complete project at the same path.

## SeatScout

The [seat finder](https://tsoria-com.tsoria.workers.dev/fandango/) lists movie and theater schedules and checks reserved seating. Each lookup uses one allowlisted upstream operation. The browser paces requests, reuses results for 90 seconds and ranks seats locally. Watch mode runs while the tab is open and the device stays awake. Browser power saving can delay notifications.

Checkout links open Fandango in the same browser profile. The site does not read Fandango credentials, reserve seats or complete purchases. Live access requires authorization from the data provider. The automated tests use synthetic data.

### Using SeatScout

- Share copies a link containing the current movie, theater selection, dates, showtimes, filters, sort order and any open seat group. Links open with live availability. An expired range advances to today. Links preserve notification preferences without subscribing another browser.
- The date grid supports a single date and an inclusive range. Start times follow the theater’s clock. Past shows disappear automatically.
- Theater search combines batches of 50 nearby listings with Fandango name search. Select a movie from the poster list to jump to its section.
- While watching, the optional adaptive schedule checks shows starting in the next hour every minute. The regular interval still covers other shows. Gold outlines mark newly open seats for two minutes. Blue wheelchair spaces and purple special seats are excluded from ordinary matches.
- Each card shows when its own preview was checked. Buy tickets refreshes a preview older than eight seconds on hover, focus or click. On click it waits up to 1.8 seconds for the check, then opens Fandango if the seats are still available or the recheck is inconclusive. If the preview reports the group has disappeared, it shows the updated map. Inventory can change during checkout.
