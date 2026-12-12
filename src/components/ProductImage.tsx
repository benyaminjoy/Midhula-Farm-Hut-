import React, { useEffect, useState } from 'react';
import { Camera } from 'lucide-react';
import { getDisplayCategoryLabel, useStore } from '../context/StoreContext';
import { getYouTubeThumbnailFallback, ImagePreset, resolveResponsiveImage } from '../utils/responsiveImage';
import { getCategoryColor } from './BrandOrnaments';

interface ProductImageProps {
  src?: string;
  alt: string;
  category: string;
  label?: string;
  className?: string;
  imgClassName?: string;
  aspectClass?: string;
  priority?: boolean;
  preset?: ImagePreset;
  width?: number;
  height?: number;
}

const isPlaceholderAsset = (url?: string): boolean => {
  if (!url || !url.trim()) return true;
  const clean = url.trim().toLowerCase();
  return clean.includes('/assets/images/cat_');
};

const PhotoComingSoonTile: React.FC<{ alt: string; category: string; label?: string }> = ({ alt, category, label }) => {
  const { lang, t } = useStore();
  const catColor = getCategoryColor(category);
  return (
    <div
      className="relative w-full h-full flex flex-col items-center justify-center p-4 text-center bg-gradient-to-br from-[#1B1D24] via-[#131418] to-[#0C0C0D]"
      role="img"
      aria-label={alt}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-35"
        style={{ background: 'radial-gradient(circle at 50% 35%, rgba(214,31,147,0.18), transparent 62%)' }}
      />
      <span className={`relative z-10 font-accent text-[11px] uppercase tracking-[0.2em] font-semibold ${catColor.text}`}>
        {getDisplayCategoryLabel(category, lang)}
      </span>
      {label && (
        <span className="relative z-10 mt-1.5 text-sm sm:text-base font-bold text-[#F4F4F6] line-clamp-2 max-w-[90%]">
          {label}
        </span>
      )}
      <span className="relative z-10 mt-2.5 inline-flex items-center gap-1.5 rounded-full border border-[#2A2A2E] bg-[#0C0C0D]/75 px-3 py-1 text-[11px] font-medium text-[#D7D7DC]">
        <Camera className="w-3.5 h-3.5 text-[#FF5EBB] shrink-0" aria-hidden="true" />
        <span>{t('photoComingSoon')}</span>
      </span>
    </div>
  );
};

export const ProductImage: React.FC<ProductImageProps> = ({
  src,
  alt,
  category,
  label,
  className = '',
  imgClassName = '',
  aspectClass = 'aspect-[4/3]',
  priority = false,
  preset = 'card',
  width = 800,
  height = 600,
}) => {
  const blockedPlaceholder = isPlaceholderAsset(src);
  const resolved = resolveResponsiveImage(blockedPlaceholder ? '' : src, preset);
  const [activeSrc, setActiveSrc] = useState(resolved.src);
  const [failed, setFailed] = useState(blockedPlaceholder || !resolved.src);

  useEffect(() => {
    setActiveSrc(resolved.src);
    setFailed(blockedPlaceholder || !resolved.src);
  }, [blockedPlaceholder, resolved.src]);

  const handleImageError = () => {
    const ytFallback = getYouTubeThumbnailFallback(activeSrc);
    if (ytFallback && ytFallback !== activeSrc) {
      setActiveSrc(ytFallback);
      return;
    }
    setFailed(true);
  };

  const useResponsiveAttrs = activeSrc === resolved.src;

  return (
    <div className={`relative overflow-hidden bg-[#151516] ${aspectClass} ${className}`}>
      {!failed && activeSrc ? (
        <img
          src={activeSrc}
          srcSet={useResponsiveAttrs ? resolved.srcSet : undefined}
          sizes={useResponsiveAttrs ? resolved.sizes : undefined}
          alt={alt}
          width={width}
          height={height}
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          referrerPolicy="no-referrer"
          onError={handleImageError}
          className={`w-full h-full object-cover ${imgClassName}`}
        />
      ) : (
        <PhotoComingSoonTile alt={alt} category={category} label={label} />
      )}
    </div>
  );
};
