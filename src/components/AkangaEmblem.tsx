import { useState } from 'react';
import akangaPairEmblem from '../assets/images/akanga_pair_emblem_1797747150633.jpg';

interface AkangaEmblemProps {
  className?: string;
}

/**
 * Displays the bespoke Akanga Roa (male and female Malagasy guinea fowl) emblem.
 * Falls back cleanly to a crafted inline SVG illustration if the image fails to load.
 */
export function AkangaEmblem({ className = '' }: AkangaEmblemProps) {
  const [imageError, setImageError] = useState(false);

  if (imageError) {
    return (
      <div
        className={`relative flex items-center justify-center rounded-full border border-amber-400/35 bg-[#070B10] ${className}`}
        role="img"
        aria-label="Illustration de deux pintades malgaches (akanga roa : mâle et femelle) face à face"
      >
        <svg
          viewBox="0 0 320 320"
          className="h-full w-full p-4"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <circle cx="160" cy="160" r="142" stroke="#E0AD42" strokeOpacity="0.65" strokeWidth="1.5" />
          <circle cx="160" cy="160" r="134" stroke="#E0AD42" strokeOpacity="0.22" strokeWidth="1" />
          {/* Male guinea fowl (left, taller with prominent gold casque) */}
          <g stroke="#E0AD42" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M126 112 C126 92 146 92 149 109 C139 104 131 106 126 112 Z" fill="#E0AD42" />
            <circle cx="137" cy="122" r="11" fill="#111A24" />
            <path d="M148 122 L160 125 L147 129 Z" fill="#E5E7EB" stroke="#E5E7EB" strokeWidth="0.8" />
            <circle cx="141" cy="120" r="1.7" fill="#F2C868" stroke="none" />
            <path
              d="M129 131 C116 144 128 164 114 176 C86 184 62 204 54 236 C78 232 108 228 134 214 C150 202 151 174 143 154 C140 144 142 136 143 131"
              fill="#111A24"
            />
            <path d="M112 222 L106 254 M120 220 L124 254 M96 255 L114 255 M116 255 L134 255" stroke="#9CA3AF" />
            <path d="M125 144 C131 154 133 166 128 176" stroke="#10B981" strokeOpacity="0.8" />
            <path d="M132 146 C137 156 138 168 134 178" stroke="#10B981" strokeOpacity="0.6" />
          </g>
          <g fill="#F8FAFC" fillOpacity="0.88">
            <circle cx="92" cy="198" r="1.8" />
            <circle cx="101" cy="195" r="1.8" />
            <circle cx="110" cy="192" r="1.8" />
            <circle cx="84" cy="206" r="1.8" />
            <circle cx="95" cy="204" r="2" fill="#E0AD42" />
            <circle cx="105" cy="201" r="1.8" />
            <circle cx="115" cy="199" r="2" fill="#E0AD42" />
            <circle cx="77" cy="215" r="1.6" />
            <circle cx="89" cy="213" r="1.8" />
            <circle cx="100" cy="211" r="1.8" />
            <circle cx="111" cy="209" r="1.6" />
          </g>

          {/* Female guinea fowl (right, slightly smaller and graceful) */}
          <g stroke="#E0AD42" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="192" cy="134" r="9.5" fill="#111A24" />
            <path d="M182 134 L172 137 L183 140 Z" fill="#E5E7EB" stroke="#E5E7EB" strokeWidth="0.8" />
            <circle cx="189" cy="132" r="1.5" fill="#F2C868" stroke="none" />
            <path
              d="M199 142 C210 155 201 171 214 182 C238 189 257 206 264 234 C242 231 216 227 194 214 C180 203 180 179 186 161 C189 152 187 146 186 142"
              fill="#111A24"
            />
            <path d="M212 222 L216 254 M204 220 L200 254 M192 255 L208 255 M210 255 L226 255" stroke="#9CA3AF" />
            <path d="M201 153 C196 162 195 172 199 181" stroke="#10B981" strokeOpacity="0.7" />
          </g>
          <g fill="#F8FAFC" fillOpacity="0.85">
            <circle cx="222" cy="198" r="1.6" />
            <circle cx="213" cy="196" r="1.6" />
            <circle cx="231" cy="204" r="1.6" />
            <circle cx="221" cy="204" r="1.9" fill="#E0AD42" />
            <circle cx="211" cy="203" r="1.6" />
            <circle cx="237" cy="212" r="1.6" />
            <circle cx="226" cy="211" r="1.6" />
            <circle cx="215" cy="210" r="1.6" />
          </g>
        </svg>
      </div>
    );
  }

  return (
    <div className={`relative flex items-center justify-center ${className}`}>
      {/* Soft ambient radial halo behind the circular emblem */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-4 rounded-full bg-[#00E676]/15 blur-3xl"
      />
      <div className="relative h-full w-full overflow-hidden rounded-full ring-1 ring-[#00E676]/40 shadow-[0_0_40px_rgba(0,230,118,0.14)]">
        <img
          src={akangaPairEmblem}
          alt="Akanga roa — Deux pintades malgaches (mâle et femelle) face à face"
          referrerPolicy="no-referrer"
          onError={() => setImageError(true)}
          className="h-full w-full scale-[1.06] object-cover mix-blend-lighten"
        />
        {/* Gentle edge feather vignette so image merges cleanly into obsidian canvas */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-full"
          style={{
            background:
              'radial-gradient(circle, transparent 62%, rgba(5, 10, 8, 0.72) 86%, #050a08 100%)',
          }}
        />
      </div>
    </div>
  );
}
