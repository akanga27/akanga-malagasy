import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Pause, Play, RotateCcw } from 'lucide-react';
import { EDUCATION_INTRO, EDUCATION_SECTIONS } from '../data/educationContent';
import { AkangaHeaderLogo } from './AkangaHeaderLogo';

interface IntroScreenProps {
  onStartTrading: () => void;
}

export function IntroScreen({ onStartTrading }: IntroScreenProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const userPausedRef = useRef(false);
  const manualPauseUntilRef = useRef(0);
  const fractionalScrollRef = useRef(0);

  const [isPaused, setIsPaused] = useState(false);
  const [speed, setSpeed] = useState<1 | 2>(1);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      setIsPaused(true);
      userPausedRef.current = true;
    }

    const container = scrollRef.current;
    if (!container) return;

    fractionalScrollRef.current = container.scrollTop;

    let rafId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const dt = Math.min(64, now - lastTime);
      lastTime = now;

      const el = scrollRef.current;
      if (el) {
        const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
        if (maxScroll > 0) {
          setProgress(Math.min(100, Math.round((el.scrollTop / maxScroll) * 100)));
        }

        const isAutoAllowed =
          !userPausedRef.current && now >= manualPauseUntilRef.current;

        if (isAutoAllowed && maxScroll > 0) {
          const pixelsPerSecond = speed === 2 ? 62 : 34;
          const delta = (pixelsPerSecond * dt) / 1000;
          fractionalScrollRef.current = Math.min(
            maxScroll,
            Math.max(el.scrollTop, fractionalScrollRef.current) + delta
          );
          el.scrollTop = fractionalScrollRef.current;
        } else {
          fractionalScrollRef.current = el.scrollTop;
        }
      }

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [speed]);

  const handleManualInteract = () => {
    manualPauseUntilRef.current = performance.now() + 2600;
    if (scrollRef.current) {
      fractionalScrollRef.current = scrollRef.current.scrollTop;
    }
  };

  const togglePause = () => {
    setIsPaused((prev) => {
      const next = !prev;
      userPausedRef.current = next;
      if (!next) {
        manualPauseUntilRef.current = 0;
        if (scrollRef.current) {
          fractionalScrollRef.current = scrollRef.current.scrollTop;
        }
      }
      return next;
    });
  };

  const handleReplay = () => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: 0, behavior: 'smooth' });
    fractionalScrollRef.current = 0;
    manualPauseUntilRef.current = performance.now() + 700;
    if (userPausedRef.current) {
      userPausedRef.current = false;
      setIsPaused(false);
    }
  };

  const cycleSpeed = () => {
    setSpeed((prev) => (prev === 1 ? 2 : 1));
  };

  return (
    <div className="akanga-plumage-bg animate-screen-enter relative flex h-dvh flex-col overflow-hidden">
      {/* Compact Sticky Top Bar */}
      <header className="relative z-30 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-[#00E676]/20 bg-[#050A08]/92 px-4 backdrop-blur-md sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <AkangaHeaderLogo />
          <span className="hidden text-xs text-slate-400 sm:inline">
            · Fampianarana
          </span>
        </div>

        <button
          type="button"
          onClick={onStartTrading}
          className="flex min-h-[44px] shrink-0 cursor-pointer items-center gap-2 rounded-lg bg-[#00E676] px-5 py-2.5 text-sm font-extrabold tracking-wide whitespace-nowrap text-[#04120B] shadow-[0_0_20px_rgba(0,230,118,0.28)] transition-all duration-150 hover:bg-emerald-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00E676] active:scale-[0.98]"
        >
          <span>COMMENCER</span>
          <ArrowRight className="h-4 w-4" />
        </button>

        {/* Reading progress hairline */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-0 bottom-0 left-0 h-[2px] bg-white/5"
        >
          <div
            className="h-full bg-gradient-to-r from-[#00E676] to-emerald-300 transition-[width] duration-150"
            style={{ width: `${progress}%` }}
          />
        </div>
      </header>

      {/* Main scrolling credits body */}
      <div className="relative flex-1 overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 right-0 left-0 z-10 h-20 bg-gradient-to-b from-[#050A08] via-[#050A08]/75 to-transparent"
        />

        <div
          ref={scrollRef}
          onWheel={handleManualInteract}
          onTouchStart={handleManualInteract}
          onTouchMove={handleManualInteract}
          onPointerDown={handleManualInteract}
          className="credits-scroll h-full overflow-y-auto px-5 sm:px-8"
        >
          <article className="mx-auto max-w-2xl pb-[45vh]">
            <div aria-hidden="true" className="h-[26vh] sm:h-[30vh]" />

            <header className="mb-14 text-center">
              <p className="text-xs font-medium tracking-[0.22em] text-[#00E676] uppercase">
                {EDUCATION_INTRO.eyebrow}
              </p>
              <h1
                className="font-display mt-3 text-[clamp(2rem,5vw,3rem)] leading-tight font-extrabold tracking-tight text-slate-50"
                style={{ textWrap: 'balance' }}
              >
                {EDUCATION_INTRO.headline}
              </h1>
              <p className="mt-3 text-base font-medium text-emerald-300 sm:text-lg">
                {EDUCATION_INTRO.subheadline}
              </p>
              <div className="akanga-feather-rule mx-auto my-6 h-1 w-32 opacity-80" />
              <p className="mx-auto max-w-lg text-[15px] leading-relaxed text-slate-300 sm:text-base">
                {EDUCATION_INTRO.openingNote}
              </p>
            </header>

            <div className="space-y-16">
              {EDUCATION_SECTIONS.map((section) => (
                <section
                  key={section.number}
                  className="border-t border-[#00E676]/15 pt-10"
                >
                  <div className="mb-5">
                    <span className="font-mono text-sm font-bold text-[#00E676] tabular-nums">
                      {section.number}.
                    </span>
                    <h2
                      className="font-display mt-1 text-2xl leading-snug font-bold text-slate-50 sm:text-3xl"
                      style={{ textWrap: 'balance' }}
                    >
                      {section.title}
                    </h2>
                    <p className="mt-1 text-sm text-emerald-200/70">
                      {section.subtitle}
                    </p>
                  </div>

                  <div className="space-y-4 text-[15px] leading-[1.78] text-slate-200 sm:text-[16px]">
                    {section.paragraphs.map((paragraph, idx) => (
                      <p key={idx}>{paragraph}</p>
                    ))}
                  </div>

                  {section.bullets && section.bullets.length > 0 && (
                    <dl className="mt-6 space-y-3 border-t border-white/8 pt-5">
                      {section.bullets.map((item) => (
                        <div
                          key={item.label}
                          className="grid gap-1 sm:grid-cols-[210px_1fr] sm:gap-4"
                        >
                          <dt className="text-sm font-semibold text-[#00E676]">
                            {item.label}
                          </dt>
                          <dd className="text-sm leading-relaxed text-slate-300">
                            {item.detail}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  )}

                  {section.number === '06' && (
                    <div className="mt-7 rounded-xl border border-[#00E676]/30 bg-[#0A120F] p-5">
                      <p className="mb-3 text-xs font-medium tracking-wider text-emerald-200/75 uppercase">
                        Ohatra cycle triangulaire
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-2 text-center font-mono text-xs sm:text-sm">
                        <span className="font-semibold text-slate-100">Ar</span>
                        <span className="text-[#00E676]">→</span>
                        <span className="font-semibold text-red-400">
                          Buy Coin A (-)
                        </span>
                        <span className="text-[#00E676]">&lt;&gt;</span>
                        <span className="font-semibold text-[#00E676]">
                          Sell Coin B (+)
                        </span>
                        <span className="text-[#00E676]">=</span>
                        <span className="font-semibold text-emerald-300">
                          Back to Ar
                        </span>
                      </div>
                    </div>
                  )}

                  {section.callout && (
                    <div className="mt-6 rounded-xl border border-[#00E676]/30 bg-[#00E676]/[0.06] px-5 py-4">
                      <p className="text-sm font-semibold text-[#00E676]">
                        {section.callout.title}
                      </p>
                      <p className="mt-1 text-sm leading-relaxed text-slate-200">
                        {section.callout.text}
                      </p>
                    </div>
                  )}
                </section>
              ))}
            </div>

            <div className="mt-16 border-t border-[#00E676]/15 pt-12 text-center">
              <p className="text-sm text-slate-400">
                Mode Démo · Tsy misy vola tena izy ampiasaina
              </p>
              <button
                type="button"
                onClick={onStartTrading}
                className="mx-auto mt-6 flex min-h-[48px] cursor-pointer items-center justify-center gap-2.5 rounded-xl bg-[#00E676] px-8 py-3 text-sm font-extrabold tracking-wider text-[#04120B] shadow-[0_0_24px_rgba(0,230,118,0.28)] transition-all hover:bg-emerald-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00E676] active:scale-[0.98]"
              >
                <span>COMMENCER</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </article>
        </div>

        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-0 bottom-0 left-0 z-10 h-24 bg-gradient-to-t from-[#050A08] via-[#050A08]/85 to-transparent"
        />

        <div className="absolute right-0 bottom-4 left-0 z-20 flex items-center justify-center px-4">
          <div className="flex items-center gap-1 rounded-lg border border-[#00E676]/25 bg-[#0A120F]/92 p-1 backdrop-blur-md">
            <button
              type="button"
              onClick={togglePause}
              className="flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-md px-3.5 text-xs font-medium text-slate-200 transition-colors hover:bg-[#00E676]/10 focus-visible:outline-2 focus-visible:outline-[#00E676]"
              aria-label={isPaused ? 'Reprendre le défilement' : 'Mettre en pause le défilement'}
            >
              {isPaused ? (
                <>
                  <Play className="h-3.5 w-3.5 text-[#00E676]" />
                  <span>Lire</span>
                </>
              ) : (
                <>
                  <Pause className="h-3.5 w-3.5 text-[#00E676]" />
                  <span>Pause</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={cycleSpeed}
              className="min-h-[40px] min-w-[44px] cursor-pointer rounded-md px-2.5 font-mono text-xs font-semibold text-slate-300 transition-colors hover:bg-[#00E676]/10 hover:text-[#00E676] focus-visible:outline-2 focus-visible:outline-[#00E676] tabular-nums"
              aria-label="Changer la vitesse de défilement"
            >
              {speed}x
            </button>

            <button
              type="button"
              onClick={handleReplay}
              className="flex min-h-[40px] min-w-[40px] cursor-pointer items-center justify-center rounded-md text-slate-300 transition-colors hover:bg-[#00E676]/10 hover:text-[#00E676] focus-visible:outline-2 focus-visible:outline-[#00E676]"
              aria-label="Revenir au début du texte"
              title="Revenir au début"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
