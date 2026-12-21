import { useState } from 'react';

export type BrandLogoVariant = 'light' | 'dark' | 'monochrome';

const LOGO_ASSETS: Record<BrandLogoVariant, string> = {
  // Medium silver-grey wings + dark charcoal spine dots (ideal on white/light surfaces)
  light: '/assets/aistudio/LOGO2_b474f345.png',
  // Light silver wings + crisp white spine dots (ideal on dark #18181B surfaces)
  dark: '/assets/aistudio/LOGO_1_c5387324.png',
  // All-charcoal monochrome ink emblem (ideal for formal seals & subtle light-surface watermarks)
  monochrome: '/assets/aistudio/LOGO_564ca676.png',
};

interface BrandLogoProps {
  variant?: BrandLogoVariant;
  size?: 'xs' | 'btn' | 'sm' | 'md' | 'lg' | 'xl';
  showWordmark?: boolean;
  label?: string;
  className?: string;
}

const SIZE_MAP = {
  xs: 'w-5 h-5',
  btn: 'w-[22px] h-[22px]',
  sm: 'w-7 h-7',
  md: 'w-9 h-9',
  lg: 'w-12 h-12',
  xl: 'w-28 h-28',
};

function BrandLogoFallbackSvg({
  variant,
  className,
}: {
  variant: BrandLogoVariant;
  className: string;
}) {
  const wingFill =
    variant === 'dark' ? '#A1A1AA' : variant === 'monochrome' ? '#27272A' : '#9E9E9E';
  const dotFill = variant === 'dark' ? '#FFFFFF' : '#18181B';
  return (
    <svg viewBox="0 0 64 64" className={`${className} shrink-0`} aria-hidden="true">
      <path d="M12 10C4 22 4 42 18 54C24 40 24 22 12 10Z" fill={wingFill} />
      <path d="M52 10C60 22 60 42 46 54C40 40 40 22 52 10Z" fill={wingFill} />
      <circle cx="32" cy="14" r="6" fill={dotFill} />
      <circle cx="32" cy="29" r="5" fill={dotFill} />
      <circle cx="32" cy="42" r="4" fill={dotFill} />
      <circle cx="32" cy="52" r="3" fill={dotFill} />
    </svg>
  );
}

export function BrandLogo({
  variant = 'light',
  size = 'md',
  showWordmark = true,
  label = 'Franco R López',
  className = '',
}: BrandLogoProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const src = LOGO_ASSETS[variant];

  return (
    <span className={`inline-flex items-center gap-2.5 shrink-0 ${className}`}>
      {!imgFailed ? (
        <img
          src={src}
          alt={showWordmark ? '' : `Logo ${label}`}
          aria-hidden={showWordmark ? true : undefined}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className={`${SIZE_MAP[size]} object-contain shrink-0 select-none`}
        />
      ) : (
        <BrandLogoFallbackSvg variant={variant} className={SIZE_MAP[size]} />
      )}
      {showWordmark && (
        <span
          className={`font-display font-semibold tracking-tight whitespace-nowrap shrink-0 ${
            size === 'lg' ? 'text-xl' : size === 'sm' || size === 'xs' || size === 'btn' ? 'text-sm' : 'text-base'
          } ${variant === 'dark' ? 'text-white' : 'text-[#18181B]'}`}
        >
          {label}
        </span>
      )}
    </span>
  );
}

interface BrandWatermarkProps {
  variant?: BrandLogoVariant;
  className?: string;
}

export function BrandWatermark({
  variant = 'monochrome',
  className = '',
}: BrandWatermarkProps) {
  const [imgFailed, setImgFailed] = useState(false);

  if (imgFailed) {
    return (
      <BrandLogoFallbackSvg
        variant={variant}
        className={`pointer-events-none select-none ${className}`}
      />
    );
  }

  return (
    <img
      src={LOGO_ASSETS[variant]}
      alt=""
      aria-hidden="true"
      referrerPolicy="no-referrer"
      onError={() => setImgFailed(true)}
      className={`object-contain pointer-events-none select-none ${className}`}
    />
  );
}
