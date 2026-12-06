import { db } from "@/src/lib/db";
import { tokenHash } from "@/src/lib/game-token";
import { DECADES, ROUNDS_PER_GAME } from "@/lib/game-modes";

export async function GET() {
  try {
    const { rows } = await db.query<{ decade: number }>(`
      SELECT (year / 10) * 10 AS decade FROM app.v_frames_ready
      WHERE runtime_seconds > 0 AND year >= 1980 AND year < 2020
      GROUP BY 1 HAVING COUNT(DISTINCT (title, year)) >= $1
    `, [ROUNDS_PER_GAME]);
    return Response.json({ decades: rows.map((row) => row.decade) });
  } catch {
    return Response.json({ error: "MODES_UNAVAILABLE" }, { status: 503 });
  }
}

export async function POST(request: Request) {
  const hash = tokenHash(request);
  if (!hash) return Response.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const { searchParams } = new URL(request.url);
  const rawDecade = searchParams.get("decade");
  const decade = rawDecade === null ? null : DECADES.find((year) => String(year) === rawDecade);
  if (decade === undefined) return Response.json({ error: "INVALID_DECADE" }, { status: 400 });
  const previousOpening = searchParams.get("previousOpening");
  if (previousOpening !== null && !/^cg_[a-f0-9]{16}$/.test(previousOpening)) {
    return Response.json({ error: "INVALID_FRAME_KEY" }, { status: 400 });
  }
  const client = await db.connect();
  try {
    await client.query("BEGIN");
    const session = await client.query("SELECT id, status FROM app.game_sessions WHERE token_hash = $1 FOR UPDATE", [hash]);
    if (!session.rows[0] || session.rows[0].status !== "active") { await client.query("ROLLBACK"); return Response.json({ error: "GAME_NOT_ACTIVE" }, { status: 409 }); }
    const id = session.rows[0].id;
    const previous = await client.query("SELECT round_number, answered_at FROM app.session_rounds WHERE session_id = $1 ORDER BY round_number DESC LIMIT 1", [id]);
    if (previous.rows[0] && (!previous.rows[0].answered_at || previous.rows[0].round_number >= ROUNDS_PER_GAME)) { await client.query("ROLLBACK"); return Response.json({ error: "ROUND_NOT_AVAILABLE" }, { status: 409 }); }
    if (decade !== null && !previous.rows[0]) {
      const { rows } = await client.query(`SELECT COUNT(DISTINCT (title, year))::int AS films
        FROM app.v_frames_ready WHERE runtime_seconds > 0 AND year >= $1 AND year < $1 + 10`, [decade]);
      if (rows[0].films < ROUNDS_PER_GAME) {
        await client.query("ROLLBACK");
        return Response.json({ error: "NOT_ENOUGH_FILMS" }, { status: 409 });
      }
    }
    const frame = await client.query(`
      WITH played AS (
        SELECT r.frame_id, f.title, f.year FROM app.session_rounds r
        LEFT JOIN app.v_frames_ready f ON f.frame_id = r.frame_id
        WHERE r.session_id = $1
      ), opening AS (
        SELECT title, year FROM app.v_frames_ready WHERE frame_public_key = $3
      )
      SELECT f.frame_id, f.frame_public_key, f.imdb_tconst, f.title, f.year,
        f.runtime_seconds, f.image_width, f.image_height
      FROM app.v_frames_ready f
      WHERE f.runtime_seconds > 0
        AND ($2::int IS NULL OR (f.year >= $2 AND f.year < $2 + 10))
        AND NOT EXISTS (SELECT 1 FROM played p
          WHERE p.frame_id = f.frame_id OR ($2 IS NOT NULL AND (p.title, p.year) = (f.title, f.year)))
      ORDER BY
        EXISTS (SELECT 1 FROM played p WHERE (p.title, p.year) = (f.title, f.year)),
        EXISTS (SELECT 1 FROM opening o WHERE (o.title, o.year) = (f.title, f.year)),
        random()
      LIMIT 1`, [id, decade, previous.rows[0] ? null : previousOpening]);
    const f = frame.rows[0];
    if (!f) { await client.query("ROLLBACK"); return Response.json({ error: "NO_FRAMES_AVAILABLE" }, { status: 409 }); }
    const roundNumber = (previous.rows[0]?.round_number ?? 0) + 1;
    await client.query("INSERT INTO app.session_rounds (session_id, round_number, frame_id) VALUES ($1, $2, $3)", [id, roundNumber, f.frame_id]);
    await client.query("COMMIT");
    return Response.json({ roundNumber, frameId: Number(f.frame_id), framePublicKey: f.frame_public_key, imdbTconst: f.imdb_tconst, title: f.title, year: f.year, runtimeSeconds: f.runtime_seconds, frameImage: `/api/frame-image/${f.frame_public_key}`, imageWidth: f.image_width, imageHeight: f.image_height }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    await client.query("ROLLBACK"); console.error("Failed to create round:", error);
    return Response.json({ error: "ROUND_CREATE_FAILED" }, { status: 500 });
  } finally { client.release(); }
}

