import React, { useEffect, useState } from 'react';
import { getYouTubeThumbnailFallback, ImagePreset, resolveResponsiveImage } from '../utils/responsiveImage';

export interface GalleryPhotoProps {
  src: string;
  alt: string;
  aspect?: '1:1' | '4:5' | '3:4' | '16:9';
  width?: number;
  height?: number;
  className?: string;
  imgClassName?: string;
  priority?: boolean;
  preset?: ImagePreset;
}

const ASPECT_CLASS_MAP: Record<NonNullable<GalleryPhotoProps['aspect']>, string> = {
  '1:1': 'aspect-square',
  '4:5': 'aspect-[4/5]',
  '3:4': 'aspect-[3/4]',
  '16:9': 'aspect-video',
};

const DEFAULT_DIMS: Record<NonNullable<GalleryPhotoProps['aspect']>, { w: number; h: number }> = {
  '1:1': { w: 800, h: 800 },
  '4:5': { w: 800, h: 1000 },
  '3:4': { w: 900, h: 1200 },
  '16:9': { w: 1200, h: 675 },
};

export const GalleryPhoto: React.FC<GalleryPhotoProps> = ({
  src,
  alt,
  aspect = '4:5',
  width,
  height,
  className = '',
  imgClassName = '',
  priority = false,
  preset = 'gallery',
}) => {
  const resolved = resolveResponsiveImage(src, preset);
  const [activeSrc, setActiveSrc] = useState(resolved.src);
  const [failed, setFailed] = useState(!resolved.src);

  useEffect(() => {
    setActiveSrc(resolved.src);
    setFailed(!resolved.src);
  }, [resolved.src]);

  const handleImageError = () => {
    const ytFallback = getYouTubeThumbnailFallback(activeSrc);
    if (ytFallback && ytFallback !== activeSrc) {
      setActiveSrc(ytFallback);
      return;
    }
    setFailed(true);
  };

  const aspectClass = ASPECT_CLASS_MAP[aspect] ?? 'aspect-[4/5]';
  const fallbackDim = DEFAULT_DIMS[aspect] ?? DEFAULT_DIMS['4:5'];

  return (
    <div
      className={`relative w-full overflow-hidden bg-[#151516] ${aspectClass} ${className}`}
      style={{
        background: 'linear-gradient(145deg, #1E1E20 0%, #0C0C0D 100%)',
      }}
    >
      {!failed && activeSrc ? (
        <img
          src={activeSrc}
          srcSet={activeSrc === resolved.src ? resolved.srcSet : undefined}
          sizes={activeSrc === resolved.src ? resolved.sizes : undefined}
          alt={alt}
          width={width ?? fallbackDim.w}
          height={height ?? fallbackDim.h}
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          referrerPolicy="no-referrer"
          onError={handleImageError}
          className={`w-full h-full object-cover ${imgClassName}`}
        />
      ) : (
        <div
          className="w-full h-full flex flex-col items-center justify-center p-4 text-center bg-[#151516]"
          role="img"
          aria-label={alt}
        >
          <span className="font-accent text-[11px] uppercase tracking-[0.2em] font-semibold text-[#FF5EBB]">
            Midhula Farm Hut
          </span>
          <span className="mt-1.5 text-xs text-[#A6A6AE] line-clamp-2 max-w-[85%]">
            {alt}
          </span>
        </div>
      )}
    </div>
  );
};
