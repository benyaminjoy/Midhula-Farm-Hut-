import React, { useState } from 'react';
import { ArrowUpRight, Play } from 'lucide-react';
import { siteConfig } from '../config/siteConfig';
import { useFirebase } from '../context/FirebaseContext';
import { useStore } from '../context/StoreContext';
import { YoutubeIcon } from './BrandIcons';
import { GalleryPhoto } from './GalleryPhoto';
import { SectionHeading } from './BrandOrnaments';

const YouTubeVideoCard: React.FC<{
  video: (typeof siteConfig.youtubeVideos)[number];
  lang: 'en' | 'ml';
  isPlaying: boolean;
  channelUrl: string;
  onPlay: () => void;
}> = ({ video, lang, isPlaying, channelUrl, onPlay }) => {
  const videoUrl = video.videoId ? `https://www.youtube.com/watch?v=${video.videoId}` : channelUrl;
  const title = lang === 'ml' && video.titleMl ? video.titleMl : video.title;
  const caption = lang === 'ml' && video.captionMl ? video.captionMl : video.caption;
  const duration = lang === 'ml' && video.durationMl ? video.durationMl : video.duration;
  return (
    <article className="group shrink-0 w-[80vw] max-w-[310px] snap-start sm:w-auto sm:max-w-none rounded-xl overflow-hidden metal-card metal-card-interactive flex flex-col transform-gpu transition-all duration-300 ease-out hover:scale-[1.02] focus-within:scale-[1.02] hover:border-[#FF5EBB]/85 hover:shadow-[0_0_0_1px_rgba(255,94,187,0.55),0_18px_36px_rgba(0,0,0,0.6),0_0_28px_rgba(214,31,147,0.34)]">
      {isPlaying && video.videoId ? (
        <div className="aspect-video w-full bg-black">
          <iframe
            title={title}
            src={`https://www.youtube-nocookie.com/embed/${video.videoId}?autoplay=1&rel=0`}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            className="w-full h-full border-0"
          />
        </div>
      ) : video.videoId ? (
        <button type="button" onClick={onPlay} aria-label={lang === 'ml' ? `${title} പ്ലേ ചെയ്യുക` : `Play ${title}`} className="relative group block w-full text-left cursor-pointer">
          <GalleryPhoto src={video.thumbnail} alt={title} aspect="16:9" imgClassName="transition-transform duration-500 group-hover:scale-[1.03]" />
          <span className="absolute inset-0 flex items-center justify-center bg-[#0C0C0D]/35 group-hover:bg-[#0C0C0D]/20 transition-colors">
            <span className="w-12 h-12 rounded-full bg-[#D61F93] group-hover:bg-[#B8167C] text-white shadow-[0_6px_20px_rgba(214,31,147,0.45)] inline-flex items-center justify-center transition-transform group-hover:scale-105">
              <Play className="w-5 h-5 fill-current ml-0.5" />
            </span>
          </span>
        </button>
      ) : (
        <a href={videoUrl} target="_blank" rel="noopener noreferrer" aria-label={lang === 'ml' ? `${title} യൂട്യൂബിൽ കാണുക` : `Watch ${title} on YouTube`} className="relative group block w-full">
          <GalleryPhoto src={video.thumbnail} alt={title} aspect="16:9" imgClassName="transition-transform duration-500 group-hover:scale-[1.03]" />
          <span className="absolute inset-0 flex items-center justify-center bg-[#0C0C0D]/40">
            <span className="w-12 h-12 rounded-full bg-[#1E1E20]/90 border border-[#D61F93]/75 text-[#FF5EBB] inline-flex items-center justify-center">
              <Play className="w-5 h-5 fill-current ml-0.5" />
            </span>
          </span>
        </a>
      )}
      <div className="p-4 flex-1 flex flex-col justify-between gap-2">
        <div>
          <h3 className="text-base font-bold text-[#F4F4F6] leading-snug">{title}</h3>
          <p className="mt-1 text-xs text-[#A6A6AE] leading-relaxed">{caption}</p>
        </div>
        <a href={videoUrl} target="_blank" rel="noopener noreferrer" className="min-h-[44px] -mb-2 font-accent text-xs font-semibold text-[#7F98FF] hover:text-[#F4F4F6] inline-flex items-center gap-1">
          <span>{duration}</span>
          <ArrowUpRight className="w-3.5 h-3.5" />
        </a>
      </div>
    </article>
  );
};

export const YouTubeSection: React.FC = () => {
  const { liveSettings } = useFirebase();
  const { lang, t } = useStore();
  const [playingId, setPlayingId] = useState<string | null>(null);
  const channelUrl = liveSettings.youtubeUrl || siteConfig.socials.youtube.url;

  return (
    <section id="youtube" className="section-pad bg-[#0C0C0D]">
      <div className="site-container">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 heading-gap">
          <SectionHeading eyebrow={t('youtubeEyebrow')} title={t('youtubeTitle')} />
          <a href={channelUrl} target="_blank" rel="noopener noreferrer" className="btn-pill btn-outline self-start sm:self-auto shrink-0">
            <YoutubeIcon className="w-4 h-4 text-[#FF5EBB]" />
            <span>{t('visitYouTube')}</span>
            <ArrowUpRight className="w-4 h-4 text-[#A6A6AE]" aria-hidden="true" />
          </a>
        </div>
        <div className="flex overflow-x-auto snap-x snap-mandatory gap-3.5 py-2 -mx-4 px-4 sm:mx-0 sm:px-0 no-scrollbar sm:grid sm:grid-cols-2 lg:grid-cols-4 sm:gap-5">
          {siteConfig.youtubeVideos.map((video) => (
            <YouTubeVideoCard key={video.id} video={video} lang={lang} isPlaying={Boolean(video.videoId && playingId === video.id)} channelUrl={channelUrl} onPlay={() => setPlayingId(video.id)} />
          ))}
        </div>
      </div>
    </section>
  );
};
