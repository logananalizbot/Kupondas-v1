import logoCard from '../assets/logo.png';
import logoEmblem from '../assets/logo-emblem.png';

interface BrandLogoProps {
  size?: number;
  className?: string;
  variant?: 'card' | 'emblem';
}

export function BrandLogo({size = 36, className = '', variant = 'card'}: BrandLogoProps) {
  const imageSrc = variant === 'emblem' ? logoEmblem : logoCard;
  const radiusClass = size > 64 ? 'rounded-3xl' : 'rounded-lg';

  return (
    <img
      src={imageSrc}
      width={size}
      height={size}
      alt="Nihai Karar logosu"
      className={`object-contain select-none pointer-events-none ${
        variant === 'card' ? `${radiusClass} border border-white/5` : ''
      } ${className}`}
      style={{width: size, height: size}}
      loading="eager"
      decoding="async"
    />
  );
}

