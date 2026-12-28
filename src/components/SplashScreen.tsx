import { ArrowRight } from 'lucide-react';
import { AkangaEmblem } from './AkangaEmblem';

interface SplashScreenProps {
  onStart: () => void;
}

export function SplashScreen({ onStart }: SplashScreenProps) {
  return (
    <main className="akanga-plumage-bg animate-screen-enter relative flex min-h-dvh flex-col items-center justify-between overflow-x-hidden px-6 py-10 sm:py-12">
      {/* Vivid Maintso Marevaka ambient atmosphere */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 42%, rgba(0, 230, 118, 0.12) 0%, rgba(16, 185, 129, 0.05) 36%, rgba(5, 10, 8, 0) 68%)',
        }}
      />

      {/* Top centered title */}
      <header className="relative z-10 flex w-full max-w-2xl flex-col items-center pt-2 text-center sm:pt-4">
        <p className="text-xs font-medium tracking-[0.26em] text-[#00E676]/90 uppercase">
          Simulateur · Arbitrage Triangulaire
        </p>
        <h1
          className="font-display mt-3 text-[clamp(2.25rem,6vw,4rem)] leading-[1.05] font-extrabold tracking-tight text-slate-50"
          style={{ textWrap: 'balance' }}
        >
          AKANGA{' '}
          <span className="bg-gradient-to-r from-[#00E676] via-emerald-300 to-green-400 bg-clip-text text-transparent">
            MALAGASY
          </span>
        </h1>
      </header>

      {/* Center illustration: Akanga roa (male and female) */}
      <section className="relative z-10 my-6 flex flex-1 flex-col items-center justify-center">
        <AkangaEmblem className="h-[264px] w-[264px] sm:h-[336px] sm:w-[336px] lg:h-[372px] lg:w-[372px]" />
        <p className="mt-4 text-xs tracking-wide text-emerald-200/70">
          Akanga roa · Fifandanjana &amp; Fahamalinana
        </p>
      </section>

      {/* Bottom prominent glowing START button */}
      <footer className="relative z-10 flex w-full max-w-sm flex-col items-center gap-4 pb-2 sm:pb-4">
        <button
          type="button"
          onClick={onStart}
          className="animate-green-glow group flex min-h-[54px] w-full max-w-[260px] cursor-pointer items-center justify-center gap-3 rounded-xl bg-gradient-to-r from-[#00E676] via-emerald-400 to-[#00E676] px-8 py-3.5 text-base font-extrabold tracking-[0.14em] text-[#04120B] transition-all duration-200 hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#00E676] active:scale-[0.98]"
        >
          <span>START</span>
          <ArrowRight className="h-5 w-5 transition-transform duration-200 group-hover:translate-x-1" />
        </button>

        <p className="text-center text-xs text-slate-400">
          Mode Démo · Fampianarana &amp; Simulation
        </p>
      </footer>
    </main>
  );
}
