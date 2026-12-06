# CinemaGuesser

CinemaGuesser is a browser game about placing a movie frame at the right point on the film timeline. The solo game has five rounds, a timeline accurate to the second, and a final breakdown of all five answers. Play Classic for a mixed selection, or choose a decade when the PostgreSQL catalog has at least five distinct films from it.

The interface uses the same graphite Nordic Cinema palette from menu to final score. Ambilight samples six regions of the displayed image once per load and fades between palettes. Choose standard, low or off in Settings. If pixels cannot be read, the effect falls back to a neutral glow. The final screen uses the frame from the closest guess for its background. Menu art uses smaller WebP copies of the repository's existing film stills; the design references aren't loaded by the app.

The interface uses local Manrope, Inter and IBM Plex Mono with Cyrillic support. See [font files and licenses](app/fonts/README.md).

## Run locally

Requirements: Node.js, npm, a PostgreSQL database with the CinemaGuesser schemas and `app.v_frames_ready` view, and the local WebP frame assets referenced by the database.

Install dependencies and start Next.js from the repository root:

```powershell
npm install
npm.cmd run dev
```

Use `npm.cmd` in PowerShell if the execution policy blocks `npm.ps1`. Open [http://localhost:3000](http://localhost:3000) after the server starts.

The app reads `DATABASE_URL` for PostgreSQL and `FRAMES_WEBP_DIR` for the local WebP asset directory. Configure these in the root `.env` file for your environment. Do not commit credentials. Database setup and the frame data pipeline are documented in [`docs/db_pipeline.md`](docs/db_pipeline.md), [`supabase/README.md`](supabase/README.md), and [`scripts/README.md`](scripts/README.md).

## Game flow

1. `POST /api/session` creates a game and returns a token stored in the browser tab. `POST /api/round` selects a random ready frame not yet used in that game. The response includes public movie details but not the correct timestamp.
2. The player chooses a timestamp between zero and the movie runtime.
3. `POST /api/guess` reads the correct timestamp from PostgreSQL and returns the result and score.
4. `GET /api/frame-image/[framePublicKey]` resolves the image through the database and serves it only from the configured WebP directory.
5. After five rounds, the browser shows the total, average absolute error, closest round and all five answers. After a refresh, the menu offers to continue the saved party or start a new one. A new party opens with a different film from the last opening on that browser when the catalog allows. Classic prioritizes films not yet seen in the party and uses another frame when it runs out of distinct titles.

The database connection is pooled in [`src/lib/db.ts`](src/lib/db.ts). The game-facing view is [`app.v_frames_ready`](db/create_app.v_frames_ready.sql). The application currently uses PostgreSQL; the older TypeScript movie and frame arrays are retained in the repository but are not used by the game API.

## Scoring

The server normalizes the guessed and actual timestamps by the movie runtime and passes their positions to [`lib/scoring.ts`](lib/scoring.ts). A perfect answer earns up to 1,000 points; the score decreases with distance from the correct position.

## Current limits

- There are no accounts, player-accessible game history, or leaderboard. Closed tabs do not reliably notify the server, and abandoned records are not automatically cleaned up.
- The database and WebP image files are environment dependencies; the WebP collection is stored locally outside Git, not in a hosted object store.
- Scoring has unit tests (`npm.cmd run test:unit`). There is no production deployment workflow.
- Rights to use the movie frames have not been established. The prototype content is not cleared for public distribution.

See [`docs/project_status.md`](docs/project_status.md) for the implementation status and [`docs/slice.md`](docs/slice.md) for remaining work relative to the research plan.
