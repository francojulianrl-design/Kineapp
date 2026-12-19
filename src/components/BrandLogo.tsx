import { useState } from 'react';

interface BrandLogoProps {
  variant?: 'light' | 'dark';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showWordmark?: boolean;
  className?: string;
}

const SIZE_MAP = {
  sm: 'w-7 h-7',
  md: 'w-9 h-9',
  lg: 'w-12 h-12',
  xl: 'w-24 h-24',
};

export function BrandLogo({
  variant = 'light',
  size = 'md',
  showWordmark = true,
  className = '',
}: BrandLogoProps) {
  const [imgFailed, setImgFailed] = useState(false);

  // LOGO2 has medium grey wings + dark charcoal spine dots (ideal on light surfaces)
  // LOGO_1 has light silver wings + white spine dots (ideal on dark surfaces)
  const src =
    variant === 'dark'
      ? '/assets/aistudio/LOGO_1_c5387324.png'
      : '/assets/aistudio/LOGO2_b474f345.png';

  return (
    <div className={`inline-flex items-center gap-2.5 shrink-0 ${className}`}>
      {!imgFailed ? (
        <img
          src={src}
          alt="Logo Franco R López"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className={`${SIZE_MAP[size]} object-contain shrink-0 select-none`}
        />
      ) : (
        <svg
          viewBox="0 0 64 64"
          className={`${SIZE_MAP[size]} shrink-0`}
          aria-hidden="true"
        >
          <path
            d="M12 10C4 22 4 42 18 54C24 40 24 22 12 10Z"
            fill={variant === 'dark' ? '#A1A1AA' : '#9E9E9E'}
          />
          <path
            d="M52 10C60 22 60 42 46 54C40 40 40 22 52 10Z"
            fill={variant === 'dark' ? '#A1A1AA' : '#9E9E9E'}
          />
          <circle cx="32" cy="14" r="6" fill={variant === 'dark' ? '#FFFFFF' : '#2B2B2B'} />
          <circle cx="32" cy="29" r="5" fill={variant === 'dark' ? '#FFFFFF' : '#2B2B2B'} />
          <circle cx="32" cy="42" r="4" fill={variant === 'dark' ? '#FFFFFF' : '#2B2B2B'} />
          <circle cx="32" cy="52" r="3" fill={variant === 'dark' ? '#FFFFFF' : '#2B2B2B'} />
        </svg>
      )}
      {showWordmark && (
        <span
          className={`font-display font-semibold tracking-tight whitespace-nowrap shrink-0 ${
            size === 'lg' ? 'text-xl' : size === 'sm' ? 'text-sm' : 'text-base'
          } ${variant === 'dark' ? 'text-white' : 'text-[#18181B]'}`}
        >
          Franco R López
        </span>
      )}
    </div>
  );
}
