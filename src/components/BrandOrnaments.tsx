import React, { useId } from 'react';

export const CATEGORY_COLORS: Record<string, { dot: string; text: string; hex: string }> = {
  Guppy: { dot: 'bg-[#D61F93]', text: 'text-[#FF5EBB]', hex: '#FF5EBB' },
  Platy: { dot: 'bg-[#FFB020]', text: 'text-[#FFB020]', hex: '#FFB020' },
  Betta: { dot: 'bg-[#2447E6]', text: 'text-[#7F98FF]', hex: '#7F98FF' },
  Shrimp: { dot: 'bg-[#2FD14F]', text: 'text-[#2FD14F]', hex: '#2FD14F' },
  Crayfish: { dot: 'bg-[#D7D7DC]', text: 'text-[#D7D7DC]', hex: '#D7D7DC' },
  Cichlid: { dot: 'bg-[#FF8FCF]', text: 'text-[#FF8FCF]', hex: '#FF8FCF' },
  Supplies: { dot: 'bg-[#A6A6AE]', text: 'text-[#A6A6AE]', hex: '#A6A6AE' },
  Accessories: { dot: 'bg-[#A6A6AE]', text: 'text-[#A6A6AE]', hex: '#A6A6AE' },
};

export function getCategoryColor(category: string): { dot: string; text: string; hex: string } {
  if (CATEGORY_COLORS[category]) return CATEGORY_COLORS[category];
  const lower = category.toLowerCase();
  if (lower.includes('guppy')) return CATEGORY_COLORS.Guppy;
  if (lower.includes('platy')) return CATEGORY_COLORS.Platy;
  if (lower.includes('betta')) return CATEGORY_COLORS.Betta;
  if (lower.includes('shrimp')) return CATEGORY_COLORS.Shrimp;
  if (lower.includes('cray')) return CATEGORY_COLORS.Crayfish;
  if (lower.includes('cichlid') || lower.includes('ram')) return CATEGORY_COLORS.Cichlid;
  return CATEGORY_COLORS.Supplies;
}

/**
 * Rotating circular logo seal: static /assets/logo.png inside a slowly spinning
 * SVG circular textPath ring ("MIDHULA FARM HUT · FRESH FROM THRISSUR · ").
 * Pauses automatically under prefers-reduced-motion.
 */
interface LogoSealProps {
  size?: number;
  className?: string;
}

export const LogoSeal: React.FC<LogoSealProps> = ({ size = 120, className = '' }) => {
  const pathId = useId();
  const logoPx = Math.round(size * 0.54);

  return (
    <div
      className={`relative inline-flex items-center justify-center rounded-full bg-[#151516] border border-[#3A3A3F] shadow-[0_12px_30px_rgba(0,0,0,0.55)] select-none ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      {/* Slowly rotating silver text ring */}
      <svg
        viewBox="0 0 120 120"
        width={size}
        height={size}
        className="absolute inset-0 w-full h-full seal-ring-spin"
      >
        <defs>
          <path
            id={pathId}
            d="M 60, 60 m -46, 0 a 46,46 0 1,1 92,0 a 46,46 0 1,1 -92,0"
          />
        </defs>
        <circle
          cx="60"
          cy="60"
          r="56"
          fill="none"
          stroke="#3A3A3F"
          strokeWidth="0.75"
        />
        <text
          fill="#D7D7DC"
          fontSize="7.4"
          fontWeight="600"
          letterSpacing="2.3"
          style={{ fontFamily: 'var(--font-accent)' }}
        >
          <textPath href={`#${pathId}`} startOffset="0%">
            MIDHULA FARM HUT · FRESH FROM THRISSUR ·
          </textPath>
        </text>
      </svg>

      {/* Static center real farm badge */}
      <img
        src="/assets/logo-192.webp"
        srcSet="/assets/logo-96.webp 96w, /assets/logo-192.webp 192w"
        sizes={`${logoPx}px`}
        alt=""
        width={logoPx}
        height={logoPx}
        loading="lazy"
        decoding="async"
        style={{ width: logoPx, height: logoPx }}
        className="relative z-10 rounded-full object-cover border border-[#3A3A3F] shadow-[0_2px_10px_rgba(0,0,0,0.65)]"
      />
    </div>
  );
};

/**
 * Hand-drawn leaf-green bullet icon inspired by the green leaf in the MFH logo.
 */
export const LogoLeafBullet: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 20 20"
    fill="none"
    aria-hidden="true"
    className={`shrink-0 ${className}`}
  >
    <path
      d="M17.5 3.2C11.2 3.4 5.5 6.8 3.6 13.8C3.3 14.9 4.3 15.9 5.4 15.6C12.4 13.7 15.8 8.2 17.5 3.2Z"
      fill="#2FD14F"
      fillOpacity="0.22"
      stroke="#2FD14F"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M4.2 15.2C7.4 11.9 10.7 8.9 15.4 5.5"
      stroke="#2FD14F"
      strokeWidth="1.4"
      strokeLinecap="round"
    />
  </svg>
);

/**
 * Hand-drawn magenta curved underline stroke inspired by the sweeping magenta curve in the logo.
 */
export const MagentaCurveUnderline: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    viewBox="0 0 180 14"
    fill="none"
    preserveAspectRatio="none"
    aria-hidden="true"
    className={`block w-full h-[8px] sm:h-[10px] mt-1 ${className}`}
  >
    <path
      d="M3 10.5C46 2.5 118 1.5 177 8.5"
      stroke="#D61F93"
      strokeWidth="3.2"
      strokeLinecap="round"
    />
  </svg>
);

/**
 * Splits a section heading so ONE word carries the magenta highlight + optional curved underline,
 * while the rest renders in uppercase chrome-gradient Syncopate.
 */
interface SectionHeadingProps {
  eyebrow?: string;
  title: string;
  highlightIndex?: number;
  subtitle?: string;
  id?: string;
  showCurve?: boolean;
  className?: string;
}

export const SectionHeading: React.FC<SectionHeadingProps> = ({
  eyebrow,
  title,
  highlightIndex,
  subtitle,
  id,
  showCurve = false,
  className = '',
}) => {
  const words = title.trim().split(/\s+/);
  const resolvedIndex =
    typeof highlightIndex === 'number'
      ? Math.max(0, Math.min(words.length - 1, highlightIndex))
      : words.length > 1
        ? words.length - 1
        : 0;

  return (
    <div className={className}>
      {eyebrow && (
        <p className="label-text text-[#FF5EBB] mb-2.5">{eyebrow}</p>
      )}

      <h2 id={id} className="display-lg">
        {words.map((word, idx) => {
          const isHighlight = idx === resolvedIndex && words.length > 1;
          return (
            <React.Fragment key={`${word}-${idx}`}>
              {idx > 0 ? ' ' : ''}
              {isHighlight ? (
                <span className="relative inline-block magenta-word">
                  {word}
                  {showCurve && (
                    <MagentaCurveUnderline className="absolute -bottom-1.5 left-0 right-0" />
                  )}
                </span>
              ) : (
                <span className="chrome-heading">{word}</span>
              )}
            </React.Fragment>
          );
        })}
      </h2>

      {subtitle && (
        <p className="body-copy text-[#A6A6AE] mt-3.5">{subtitle}</p>
      )}
    </div>
  );
};
