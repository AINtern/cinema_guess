"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { DECADES, ROUNDS_PER_GAME, type Decade } from "@/lib/game-modes";
import { AmbientFrame } from "@/src/components/AmbientFrame";

const GAME_TOKEN_KEY = "cinemaguesser.gameToken";
const DECADE_KEY = "cinemaguesser.decade";
const LIGHT_KEY = "cinemaguesser.ambilight";
const OPENING_FRAME_KEY = "cinemaguesser.openingFrame";
const LIGHT_OPTIONS = { off: "Выкл.", low: "Слабый", standard: "Стандартный" } as const;
type Intensity = keyof typeof LIGHT_OPTIONS;

type GameScreen = "menu" | "game" | "results";

type PublicRound = {
  frameId: number;
  framePublicKey: string;
  imdbTconst: string | null;
  title: string;
  year: number;
  runtimeSeconds: number;
  frameImage: string;
  imageWidth: number;
  imageHeight: number;
};

type GuessResult = {
  actualTimestampSeconds: number;
  differenceSeconds: number;
  score: number;
};

type RoundSummary = GuessResult & {
  roundNumber: number;
  title: string | null;
  year: number | null;
  frameImage: string | null;
  guessedTimestampSeconds: number;
};

const scoreFormat = new Intl.NumberFormat("ru-RU");

function formatTime(totalSeconds: number) {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${hours}:${minutes.toString().padStart(2, "0")}:${seconds
      .toString()
      .padStart(2, "0")}`;
  }

  return `${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`;
}

function Settings({ intensity, onChange }: {
  intensity: Intensity;
  onChange: (value: Intensity) => void;
}) {
  return (
    <details className="settings">
      <summary className="button secondary icon-button" aria-label="Настройки" title="Настройки">
        <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M10 3h4l.6 2.4 1.5.9 2.4-.7 2 3.4-1.8 1.8v1.8l1.8 1.8-2 3.4-2.4-.7-1.5.9L14 21h-4l-.6-2.4-1.5-.9-2.4.7-2-3.4 1.8-1.8v-1.8L3.5 9.6l2-3.4 2.4.7 1.5-.9L10 3Z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      </summary>
      <fieldset className="settings-panel">
        <legend>Ambilight</legend>
        {(Object.keys(LIGHT_OPTIONS) as Intensity[]).map((value) => (
          <label key={value}>
            <input type="radio" name="ambilight" checked={intensity === value} onChange={() => onChange(value)} />
            {LIGHT_OPTIONS[value]}
          </label>
        ))}
      </fieldset>
    </details>
  );
}

function Brand() {
  return <span className="brand">CinemaGuesser</span>;
}

function Progress({ current, complete = false }: { current: number; complete?: boolean }) {
  return <div className="progress" aria-hidden="true">
    {Array.from({ length: ROUNDS_PER_GAME }, (_, index) => (
      <span className={complete || index + 1 < current ? "done" : index + 1 === current ? "current" : ""} key={index} />
    ))}
  </div>;
}

function ScoreAward({ score }: { score: number }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const start = performance.now();
    let handle = requestAnimationFrame(function tick(now) {
      const progress = Math.min(1, (now - start) / 570);
      setShown(Math.round(score * (1 - (1 - progress) ** 2)));
      if (progress < 1) handle = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(handle);
  }, [score]);
  return <p className="award"><span className="sr-only">+{scoreFormat.format(score)} очков</span>
    <span className="animated-score" aria-hidden="true">+{scoreFormat.format(shown)} <small>очков</small></span>
    <span className="static-score" aria-hidden="true">+{scoreFormat.format(score)} <small>очков</small></span>
  </p>;
}

// This component runs in the browser and only stores public round data.
export default function Home() {
  const [screen, setScreen] = useState<GameScreen>("menu");
  const [round, setRound] = useState<PublicRound | null>(null);
  const [roundNumber, setRoundNumber] = useState(1);
  const startingGame = useRef(false);
  const [guessedTimestampSeconds, setGuessedTimestampSeconds] = useState(0);
  const [guessResult, setGuessResult] = useState<GuessResult | null>(null);
  const [sessionScore, setSessionScore] = useState(0);
  const [history, setHistory] = useState<RoundSummary[]>([]);
  const [hasSavedGame, setHasSavedGame] = useState(false);
  const [decade, setDecade] = useState<Decade | null>(null);
  const [availableDecades, setAvailableDecades] = useState<number[] | null>(null);
  const [intensity, setIntensity] = useState<Intensity>("standard");
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isResultShown = guessResult !== null;
  const targetTimestampSeconds =
    guessResult?.actualTimestampSeconds ?? 0;
  const differenceSeconds = guessResult?.differenceSeconds ?? 0;

  function gameHeaders(token: string) {
    return { Authorization: `Bearer ${token}` };
  }

  function changeIntensity(value: Intensity) {
    setIntensity(value);
    localStorage.setItem(LIGHT_KEY, value);
  }

  async function restoreGame(token: string, selectedDecade: Decade | null, openFinal = false) {
    const response = await fetch("/api/session", { headers: gameHeaders(token), cache: "no-store" });
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      if (error.error === "FRAME_UNAVAILABLE") throw new Error("Игра или кадр недоступны. Начните новую игру.");
      if (response.status === 404 || response.status === 401) {
        sessionStorage.removeItem(GAME_TOKEN_KEY);
        setHasSavedGame(false);
        throw new Error("Игра или кадр недоступны. Начните новую игру.");
      }
      throw new Error("Не удалось восстановить игру. Попробуйте снова.");
    }
    const data: { totalScore: number; status: string; history: RoundSummary[]; round: (PublicRound & { roundNumber: number; result: GuessResult | null; guessedTimestampSeconds: number | null }) | null } = await response.json();
    setSessionScore(data.totalScore);
    setHistory(data.history);
    if (openFinal && data.status === "finished") {
      setScreen("results");
      return ROUNDS_PER_GAME;
    }
    if (data.round) {
      if (data.round.roundNumber === 1) localStorage.setItem(OPENING_FRAME_KEY, data.round.framePublicKey);
      setRound(data.round);
      setRoundNumber(data.round.roundNumber);
      setGuessResult(data.round.result);
      setGuessedTimestampSeconds(data.round.guessedTimestampSeconds ?? Math.round(data.round.runtimeSeconds / 2));
    } else {
      await createRound(token, selectedDecade);
    }
    return data.round?.roundNumber ?? 1;
  }

  async function createRound(token: string, selectedDecade: Decade | null) {
    const params = new URLSearchParams();
    if (selectedDecade !== null) params.set("decade", String(selectedDecade));
    const opening = localStorage.getItem(OPENING_FRAME_KEY);
    if (opening) params.set("previousOpening", opening);
    const response = await fetch(`/api/round?${params}`, { method: "POST", headers: gameHeaders(token) });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      if (data.error === "NOT_ENOUGH_FILMS") throw new Error("В этой подборке пока меньше пяти фильмов.");
      if (data.error === "NO_FRAMES_AVAILABLE") throw new Error("В подборке закончились доступные кадры.");
      throw new Error("Не удалось загрузить раунд. Попробуйте снова.");
    }
    const next: PublicRound & { roundNumber: number } = await response.json();
    if (next.roundNumber === 1) localStorage.setItem(OPENING_FRAME_KEY, next.framePublicKey);
    setRound(next);
    setRoundNumber(next.roundNumber);
    setGuessResult(null);
    setGuessedTimestampSeconds(Math.round(next.runtimeSeconds / 2));
  }

  async function loadGame() {
    const token = sessionStorage.getItem(GAME_TOKEN_KEY);
    if (!token) { setScreen("menu"); return; }
    const selectedDecade = DECADES.find((year) => String(year) === sessionStorage.getItem(DECADE_KEY)) ?? null;
    setDecade(selectedDecade);
    setScreen("game");
    setIsLoading(true);
    setErrorMessage(null);
    try { await restoreGame(token, selectedDecade, true); }
    catch (error) { setErrorMessage(error instanceof Error ? error.message : "Не удалось загрузить игру."); }
    finally { setIsLoading(false); }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const saved = localStorage.getItem(LIGHT_KEY);
      if (saved === "off" || saved === "low" || saved === "standard") setIntensity(saved);
      setHasSavedGame(Boolean(sessionStorage.getItem(GAME_TOKEN_KEY)));
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (screen !== "menu") return;
    const controller = new AbortController();
    fetch("/api/round", { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        if (response.ok) setAvailableDecades((await response.json()).decades);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [screen]);

  async function handleStartGame(selectedDecade: Decade | null) {
    if (startingGame.current) return;
    startingGame.current = true;
    setScreen("game");
    setRound(null);
    setGuessResult(null);
    setHistory([]);
    setDecade(selectedDecade);
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const previous = sessionStorage.getItem(GAME_TOKEN_KEY);
      if (previous) {
        const ended = await fetch("/api/session", { method: "PATCH", headers: gameHeaders(previous) });
        if (!ended.ok && ended.status !== 404) throw new Error("Не удалось завершить предыдущую игру.");
        sessionStorage.removeItem(GAME_TOKEN_KEY);
      }
      const response = await fetch("/api/session", { method: "POST" });
      if (!response.ok) throw new Error("Не удалось начать игру. Попробуйте снова.");
      const { token }: { token: string } = await response.json();
      sessionStorage.setItem(GAME_TOKEN_KEY, token);
      setHasSavedGame(true);
      sessionStorage.setItem(DECADE_KEY, selectedDecade === null ? "" : String(selectedDecade));
      setSessionScore(0);
      await createRound(token, selectedDecade);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Не удалось начать игру.");
    } finally { setIsLoading(false); startingGame.current = false; }
  }

  async function handleCheckGuess() {
    if (!round || isResultShown || isSubmitting) return;
    const token = sessionStorage.getItem(GAME_TOKEN_KEY);
    if (!token) { setErrorMessage("Игра или кадр недоступны. Начните новую игру."); return; }
    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      const response = await fetch("/api/guess", {
        method: "POST", headers: { ...gameHeaders(token), "Content-Type": "application/json" },
        body: JSON.stringify({ roundNumber, guessedTimestampSeconds }),
      });
      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(error.error === "FRAME_UNAVAILABLE" ? "Игра или кадр недоступны. Начни новую игру." : "Не удалось проверить ответ. Попробуй снова.");
      }
      await restoreGame(token, decade);
    } catch (error) { setErrorMessage(error instanceof TypeError ? "Не удалось проверить ответ. Попробуйте снова." : error instanceof Error ? error.message : "Не удалось проверить ответ."); }
    finally { setIsSubmitting(false); }
  }

  function handleAdjustGuess(seconds: number) {
    if (!round) {
      return;
    }

    setGuessedTimestampSeconds((currentTimestamp) =>
      Math.min(
        round.runtimeSeconds,
        Math.max(0, currentTimestamp + seconds),
      ),
    );
  }

  async function handleNextRound() {
    if (roundNumber === ROUNDS_PER_GAME) { setScreen("results"); return; }
    const token = sessionStorage.getItem(GAME_TOKEN_KEY);
    if (!token || isSubmitting) return;
    setIsSubmitting(true);
    setErrorMessage(null);
    try { await createRound(token, decade); }
    catch (error) {
      // The server may have created the round even if the response was lost.
      try {
        if (await restoreGame(token, decade) > roundNumber) return;
      }
      catch { /* The previous round remains available if recovery fails. */ }
      setErrorMessage(error instanceof Error ? error.message : "Не удалось загрузить раунд.");
    } finally { setIsSubmitting(false); }
  }

  async function handleReturnToMenu() {
    if (screen === "game" && round && !(roundNumber === ROUNDS_PER_GAME && guessResult) &&
      !window.confirm("Завершить текущую партию и выйти в меню?")) return;
    const token = sessionStorage.getItem(GAME_TOKEN_KEY);
    if (token) {
      try {
        const response = await fetch("/api/session", { method: "PATCH", headers: gameHeaders(token) });
        if (!response.ok && response.status !== 404) throw new Error();
      } catch { setErrorMessage("Не удалось завершить игру. Попробуйте снова."); return; }
      sessionStorage.removeItem(GAME_TOKEN_KEY);
      sessionStorage.removeItem(DECADE_KEY);
    }
    setRound(null);
    setHasSavedGame(false);
    setSessionScore(0);
    setErrorMessage(null);
    setScreen("menu");
  }


  const settings = <Settings intensity={intensity} onChange={changeIntensity} />;
  const modeName = decade === null ? "Классика" : `${decade}-е`;
  const error = errorMessage && <p className="game-error" role="alert">{errorMessage}</p>;

  if (screen === "menu") {
    return (
      <main className="cinema-shell lobby">
        <header className="lobby-header">
          <span className="studio-mark">KURAGE</span>
          {settings}
        </header>
        <div className="lobby-intro">
          <h1>CinemaGuesser</h1>
          <p>Угадай, на какой минуте фильма сделан кадр</p>
          <div className="format-selector" role="group" aria-label="Формат игры">
            <span className="active-format" aria-current="true">Соло</span>
            <span>Мультиплеер <small>Скоро</small></span>
          </div>
        </div>
        <section className="classic-hero" aria-labelledby="classic-title">
          <div className="classic-copy">
            <p className="eyebrow">Основной режим</p>
            <h2 id="classic-title">Классика</h2>
            <p className="classic-description">Разные фильмы, разные жанры. Найди момент для каждого кадра.</p>
            <p className="round-count">{ROUNDS_PER_GAME} раундов</p>
            <div className="classic-actions">
              <button type="button" className="button primary" onClick={() => handleStartGame(null)}>
                {hasSavedGame ? "Новая игра" : "Играть"}
              </button>
              {hasSavedGame && <button type="button" className="button secondary" onClick={loadGame}>Продолжить партию</button>}
            </div>
          </div>
        </section>
        <section className="collection-grid" aria-label="Другие подборки">
          <article className="collection week">
            <span className="collection-status">Скоро</span>
            <h2>Режим недели</h2>
            <p>Тематическая подборка</p>
          </article>
          {DECADES.map((year) => {
            const available = availableDecades?.includes(year);
            const art = { "--card-image": `url("/menu/${year}.webp")` } as CSSProperties;
            return available ? (
              <button type="button" className="collection decade" key={year} style={art} onClick={() => handleStartGame(year)}>
                <strong>{year}-е</strong>
                <span>{ROUNDS_PER_GAME} раундов <span aria-hidden="true">↗</span></span>
              </button>
            ) : (
              <article className="collection decade" key={year} style={art}>
                <h2>{year}-е</h2>
                <p>{availableDecades ? "Меньше 5 фильмов" : "Недоступно"}</p>
              </article>
            );
          })}
        </section>
      </main>
    );
  }

  if (screen === "results") {
    const total = history.reduce((sum, item) => sum + item.score, 0);
    const average = Math.round(history.reduce((sum, item) => sum + item.differenceSeconds, 0) / history.length);
    const best = history.reduce<RoundSummary | null>(
      (closest, item) => !closest || item.differenceSeconds < closest.differenceSeconds ? item : closest, null,
    );
    const finalArt = best?.frameImage ? { "--final-art": `url("${best.frameImage}")` } as CSSProperties : undefined;
    return (
      <main className="cinema-shell finale" data-intensity={intensity} style={finalArt}>
        <header className="screen-header">
          <Brand />
          <Progress current={ROUNDS_PER_GAME} complete />
          <span className="mode-pill">{modeName}</span>
        </header>
        <div className="finale-content">
          <section className="final-score" aria-labelledby="final-title">
            <p className="eyebrow">Игра завершена</p>
            <h1 id="final-title">Результаты партии</h1>
            <div className="total-score">
              <strong>{scoreFormat.format(total)}</strong>
              <span>Общий счёт</span>
            </div>
            {best && <dl className="final-stats">
              <div><dt>Средняя ошибка</dt><dd>{formatTime(average)}</dd></div>
              <div><dt>Лучший раунд · {best.roundNumber}</dt><dd>{formatTime(best.differenceSeconds)}</dd></div>
            </dl>}
          </section>
          <section className="recap" aria-labelledby="recap-title">
            <h2 id="recap-title">Раунды</h2>
            <table aria-labelledby="recap-title">
              <thead><tr><th scope="col">Фильм</th><th scope="col">Ответ</th><th scope="col">Верно</th><th scope="col">Ошибка</th><th scope="col">Очки</th></tr></thead>
              <tbody>
                {history.map((item) => (
                  <tr key={item.roundNumber}>
                    <th scope="row">
                      <span className="recap-movie">
                        <span className="recap-index" aria-label={`Раунд ${item.roundNumber}`}>{item.roundNumber}</span>
                        {item.frameImage && <Image src={item.frameImage} alt="" width={68} height={40} unoptimized />}
                        <span>{item.title ?? "Фильм недоступен"}{item.year && <small>{item.year}</small>}</span>
                      </span>
                    </th>
                    <td>{formatTime(item.guessedTimestampSeconds)}</td>
                    <td>{formatTime(item.actualTimestampSeconds)}</td>
                    <td>{formatTime(item.differenceSeconds)}</td>
                    <td className="recap-points">{scoreFormat.format(item.score)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
        {error}
        <div className="screen-actions">
          <button type="button" className="button primary" onClick={() => handleStartGame(decade)}>Играть снова</button>
          <button type="button" className="button secondary" onClick={handleReturnToMenu}>В главное меню</button>
        </div>
      </main>
    );
  }

  if (isLoading || !round) {
    return (
      <main className="cinema-shell game-placeholder">
        <Brand />
        {isLoading ? <p role="status">Загружаем раунд…</p> : (
          <>
            {error || <p role="status">Раунд недоступен.</p>}
            <div className="screen-actions">
              <button type="button" className="button primary" onClick={() => sessionStorage.getItem(GAME_TOKEN_KEY) ? loadGame() : handleStartGame(decade)}>Попробовать снова</button>
              <button type="button" className="button secondary" onClick={handleReturnToMenu}>В главное меню</button>
            </div>
          </>
        )}
      </main>
    );
  }

  const guessPosition = guessedTimestampSeconds / round.runtimeSeconds * 100;
  const targetPosition = targetTimestampSeconds / round.runtimeSeconds * 100;
  const timelineStyle = {
    "--guess": `${guessPosition}%`,
    "--target": `${targetPosition}%`,
    "--start": `${Math.min(guessPosition, targetPosition)}%`,
    "--distance": `${Math.abs(guessPosition - targetPosition)}%`,
    "--reveal-origin": guessPosition > targetPosition ? "right" : "left",
  } as CSSProperties;

  return (
    <main className="cinema-shell game">
      <header className="screen-header">
        <button type="button" className="brand-link" onClick={handleReturnToMenu} disabled={isSubmitting} aria-label="В главное меню">
          <span className="back-arrow" aria-hidden="true">←</span><Brand />
        </button>
        <span className="mode-pill">{modeName}</span>
        {settings}
      </header>
      <section className="round-content" aria-label="Игровой раунд">
        <div className="round-status">
          <p>Раунд <strong>{roundNumber} / {ROUNDS_PER_GAME}</strong></p>
          <Progress current={roundNumber} />
          <p>Общий счёт <strong className="running-score">{scoreFormat.format(sessionScore)}</strong></p>
        </div>
        <AmbientFrame src={round.frameImage} title={round.title} intensity={intensity} />
        <div className="movie-meta" key={round.framePublicKey}>
          <h1>{round.title} <span>({round.year})</span></h1>
          <p aria-label={`Хронометраж ${formatTime(round.runtimeSeconds)}`}>{formatTime(round.runtimeSeconds)}</p>
        </div>
        <section className="timeline" aria-label="Таймлайн фильма" style={timelineStyle}>
          <div className="timeline-values">
            <p className="time-readout guess-value">Твой ответ <strong>{formatTime(guessedTimestampSeconds)}</strong></p>
            {guessResult && <p className="time-readout actual-value">Верно <strong>{formatTime(targetTimestampSeconds)}</strong></p>}
          </div>
          <div className="timeline-controls">
            <button type="button" className="button secondary nudge" disabled={isResultShown || isSubmitting || guessedTimestampSeconds === 0} onClick={() => handleAdjustGuess(-1)} aria-label="На секунду назад">−1 с</button>
            <div className="scrubber" data-revealed={isResultShown}>
              <div className="scale" aria-hidden="true">
                <div className="scale-track" />
                <div className="scale-fill" />
                {guessResult && <span className="scale-marker actual-marker" />}
                <span className="scale-marker guess-marker" />
              </div>
              <input type="range" min={0} max={round.runtimeSeconds} step={1} value={guessedTimestampSeconds}
                disabled={isResultShown || isSubmitting}
                onChange={(event) => setGuessedTimestampSeconds(Number(event.target.value))}
                aria-label="Выбор момента на таймлайне фильма"
                aria-valuetext={formatTime(guessedTimestampSeconds)}
              />
              <div className="scale-ends" aria-hidden="true"><span>00:00</span><span>{formatTime(round.runtimeSeconds)}</span></div>
            </div>
            <button type="button" className="button secondary nudge" disabled={isResultShown || isSubmitting || guessedTimestampSeconds === round.runtimeSeconds} onClick={() => handleAdjustGuess(1)} aria-label="На секунду вперёд">+1 с</button>
          </div>
        </section>
        <div className="round-feedback" aria-live="polite">
          {guessResult ? (
            <>
              <p className="difference">Ошибка <strong>{formatTime(differenceSeconds)}</strong></p>
              <ScoreAward key={roundNumber} score={guessResult.score} />
            </>
          ) : <p className="round-hint">Укажи на шкале, когда в фильме появляется этот кадр</p>}
        </div>
        {error}
        <div className="screen-actions">
          {guessResult ? (
            <button type="button" className="button primary reveal-action" onClick={handleNextRound} disabled={isSubmitting}>
              {isSubmitting ? "Загружаем…" : roundNumber === ROUNDS_PER_GAME ? "Результаты партии" : "Следующий раунд"} <span aria-hidden="true">→</span>
            </button>
          ) : (
            <button type="button" className="button primary" onClick={handleCheckGuess} disabled={isSubmitting}>
              {isSubmitting ? "Проверяем…" : "Ответить"}
            </button>
          )}
        </div>
      </section>
    </main>
  );
}
