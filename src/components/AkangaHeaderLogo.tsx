import { useState } from 'react';
import wildAkangaAvatar from '../assets/images/wild_akanga_avatar_1797761474457.jpg';

interface AkangaHeaderLogoProps {
  className?: string;
}

/**
 * Header brand lockup featuring a natural photograph avatar of a wild helmeted
 * guinea fowl (akanga) with spotted black-and-white feathers right next to "AKANGA".
 */
export function AkangaHeaderLogo({ className = '' }: AkangaHeaderLogoProps) {
  const [imgError, setImgError] = useState(false);

  return (
    <div className={`flex items-center gap-2 shrink-0 ${className}`}>
      <div className="relative h-7 w-7 shrink-0 overflow-hidden rounded-full bg-[#09120E] ring-1 ring-[#00E676]/55 shadow-[0_0_12px_rgba(0,230,118,0.2)] sm:h-8 sm:w-8">
        {imgError ? (
          <svg
            viewBox="0 0 32 32"
            className="h-full w-full p-1"
            fill="none"
            aria-hidden="true"
          >
            <circle cx="16" cy="18" r="8" fill="#1E293B" stroke="#00E676" strokeWidth="1" />
            <circle cx="19" cy="10" r="3.5" fill="#1E293B" />
            <circle cx="14" cy="17" r="0.9" fill="#F8FAFC" />
            <circle cx="17" cy="19" r="0.9" fill="#F8FAFC" />
            <circle cx="13" cy="20" r="0.9" fill="#F8FAFC" />
            <circle cx="19" cy="16" r="0.8" fill="#F8FAFC" />
          </svg>
        ) : (
          <img
            src={wildAkangaAvatar}
            alt="Akanga sauvage au plumage noir tacheté de blanc"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-full w-full scale-[1.18] object-cover object-[56%_36%]"
          />
        )}
      </div>

      <span className="font-display text-base font-extrabold tracking-tight whitespace-nowrap text-slate-50 sm:text-lg">
        AK<span className="text-[#00E676]">A</span>NGA
      </span>
    </div>
  );
}
