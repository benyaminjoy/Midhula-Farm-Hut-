import React, { useEffect, useState } from 'react';
import { ArrowUpRight, Film } from 'lucide-react';
import { siteConfig } from '../config/siteConfig';
import { INSTAGRAM_POSTS, type InstagramShowcasePost } from '../content/instagram';
import { useFirebase } from '../context/FirebaseContext';
import { useStore } from '../context/StoreContext';
import { getLazyLiteDb, isLiteFirebaseConfigured } from '../firebaseLite';
import { sanitizeImageUrl } from '../utils/catalogData';
import { InstagramIcon } from './BrandIcons';
import { SectionHeading } from './BrandOrnaments';
import { GalleryPhoto } from './GalleryPhoto';

function isSafeInstagramUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && /(^|\.)instagram\.com$/i.test(parsed.hostname);
  } catch {
    return false;
  }
}

function parseCloudInstagramDoc(id: string, raw: Record<string, unknown>): InstagramShowcasePost | null {
  if (raw.visible !== true) return null;
  const imageUrl = sanitizeImageUrl(typeof raw.imageUrl === 'string' ? raw.imageUrl : '');
  const postUrl = typeof raw.postUrl === 'string' ? raw.postUrl.trim() : '';
  if (!imageUrl || !isSafeInstagramUrl(postUrl)) return null;
  const caption = typeof raw.caption === 'string' && raw.caption.trim() ? raw.caption.trim() : 'Midhula Farm Hut update';
  const captionMl = typeof raw.captionMl === 'string' && raw.captionMl.trim() ? raw.captionMl.trim() : caption;
  const isReel = postUrl.includes('/reel/');
  return {
    id,
    imageUrl,
    alt: caption,
    altMl: captionMl,
    caption,
    captionMl,
    postUrl,
    mediaType: isReel ? 'reel' : 'post',
    credit: '@midhula_farm_hut',
  };
}

function usePublishedInstagramPosts(): InstagramShowcasePost[] {
  const [cloudPosts, setCloudPosts] = useState<InstagramShowcasePost[]>([]);

  useEffect(() => {
    if (!isLiteFirebaseConfigured) return;
    let active = true;
    void (async () => {
      try {
        const [db, fs] = await Promise.all([getLazyLiteDb(), import('firebase/firestore/lite')]);
        const snap = await fs.getDocs(
          fs.query(fs.collection(db, 'instagramPosts'), fs.where('visible', '==', true), fs.limit(12)),
        );
        if (!active) return;
        const parsed = snap.docs
          .map((d) => parseCloudInstagramDoc(d.id, d.data() as Record<string, unknown>))
          .filter((item): item is InstagramShowcasePost => item !== null);
        setCloudPosts(parsed);
      } catch {
        // Silently stay with static posts when offline or rules/network unavailable
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  if (cloudPosts.length > 0) return cloudPosts;
  return INSTAGRAM_POSTS.filter((p) => Boolean(p.imageUrl) && isSafeInstagramUrl(p.postUrl));
}

export const InstagramSection: React.FC = () => {
  const { liveSettings } = useFirebase();
  const { lang } = useStore();
  const posts = usePublishedInstagramPosts();

  // C01: Hidden when the array is empty (no placeholders)
  if (posts.length === 0) return null;

  const isMl = lang === 'ml';
  const instagramUrl = liveSettings.instagramUrl || siteConfig.socials.instagram.url;

  return (
    <section id="instagram" className="section-pad bg-[#0C0C0D] border-t border-[#2A2A2E]">
      <div className="site-container">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 heading-gap">
          <SectionHeading
            eyebrow={isMl ? 'ഫാം അപ്ഡേറ്റുകൾ · @MIDHULA_FARM_HUT' : 'FARM UPDATES · @MIDHULA_FARM_HUT'}
            title={isMl ? 'ഇൻസ്റ്റാഗ്രാമിൽ നിന്ന്' : 'From @midhula_farm_hut'}
          />
          <a
            href={instagramUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-pill btn-outline self-start sm:self-auto shrink-0"
          >
            <InstagramIcon className="w-4 h-4 text-[#FF5EBB]" />
            <span>{isMl ? '@midhula_farm_hut പിന്തുടരുക' : 'Follow @midhula_farm_hut'}</span>
            <ArrowUpRight className="w-4 h-4 text-[#A6A6AE]" aria-hidden="true" />
          </a>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-5">
          {posts.map((post) => {
            const alt = isMl ? post.altMl : post.alt;
            const caption = isMl ? post.captionMl : post.caption;
            return (
              <article
                key={post.id}
                className="group rounded-xl overflow-hidden metal-card metal-card-interactive flex flex-col"
              >
                <a
                  href={post.postUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="relative block w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5EBB]"
                >
                  <GalleryPhoto
                    src={post.imageUrl}
                    alt={alt}
                    aspect="4:5"
                    imgClassName="transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                  {post.mediaType === 'reel' && (
                    <span className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 rounded-full bg-[#0C0C0D]/80 border border-white/15 px-2.5 py-1 text-[11px] font-semibold text-[#F4F4F6]">
                      <Film className="w-3 h-3 text-[#FF5EBB]" aria-hidden="true" />
                      <span>{isMl ? 'റീൽ' : 'Reel'}</span>
                    </span>
                  )}
                </a>
                <div className="p-3.5 flex-1 flex flex-col justify-between gap-2">
                  <p className="text-xs text-[#D7D7DC] leading-relaxed line-clamp-2">{caption}</p>
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#2A2A2E]/70">
                    <span className="font-accent text-[11px] text-[#A6A6AE]">{post.credit}</span>
                    <a
                      href={post.postUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[44px] -my-2 inline-flex items-center gap-1 font-accent text-xs font-semibold text-[#7F98FF] hover:text-[#F4F4F6]"
                    >
                      <span>{isMl ? 'പോസ്റ്റ് കാണുക' : 'View post'}</span>
                      <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
};
