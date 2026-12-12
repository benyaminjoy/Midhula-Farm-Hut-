import React, { useEffect, useState } from 'react';
import { ArrowUpRight, Star } from 'lucide-react';
import { siteConfig } from '../config/siteConfig';
import { useStore } from '../context/StoreContext';
import { SectionHeading } from './BrandOrnaments';

interface GoogleReviewItem {
  authorName: string;
  rating: number;
  text: string;
  relativeTimeDescription: string;
  authorUrl?: string;
}

interface GoogleReviewsPayload {
  rating: number | null;
  totalRatings: number | null;
  mapsUrl: string;
  reviews: GoogleReviewItem[];
}

const REVIEWS_ENDPOINT_URL =
  ((import.meta as { env?: Record<string, unknown> }).env?.VITE_GOOGLE_REVIEWS_ENDPOINT_URL as string | undefined)?.trim() || '';

function isSafeHttpsUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  try {
    const u = new URL(raw.trim());
    return u.protocol === 'https:' ? u.toString() : '';
  } catch {
    return '';
  }
}

function normalizeReviewsPayload(raw: unknown, fallbackMapsUrl: string): GoogleReviewsPayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const list = Array.isArray(obj.reviews) ? obj.reviews : [];
  const reviews: GoogleReviewItem[] = list
    .map((entry): GoogleReviewItem | null => {
      if (!entry || typeof entry !== 'object') return null;
      const r = entry as Record<string, unknown>;
      const authorName = typeof r.authorName === 'string' ? r.authorName.trim() : '';
      const text = typeof r.text === 'string' ? r.text.trim() : '';
      const rating = typeof r.rating === 'number' && Number.isFinite(r.rating) ? Math.max(1, Math.min(5, Math.round(r.rating))) : 0;
      const relativeTimeDescription =
        typeof r.relativeTimeDescription === 'string' ? r.relativeTimeDescription.trim() : '';
      if (!authorName || !rating) return null;
      return {
        authorName,
        rating,
        text,
        relativeTimeDescription,
        authorUrl: isSafeHttpsUrl(r.authorUrl) || undefined,
      };
    })
    .filter((item): item is GoogleReviewItem => item !== null)
    .slice(0, 6);

  if (reviews.length === 0) return null;
  return {
    rating: typeof obj.rating === 'number' && Number.isFinite(obj.rating) ? obj.rating : null,
    totalRatings: typeof obj.totalRatings === 'number' && Number.isFinite(obj.totalRatings) ? obj.totalRatings : null,
    mapsUrl: isSafeHttpsUrl(obj.mapsUrl) || fallbackMapsUrl,
    reviews,
  };
}

function useGoogleReviews(fallbackMapsUrl: string) {
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'empty'>(() =>
    REVIEWS_ENDPOINT_URL ? 'loading' : 'empty',
  );
  const [data, setData] = useState<GoogleReviewsPayload | null>(null);

  useEffect(() => {
    if (!REVIEWS_ENDPOINT_URL) {
      setStatus('empty');
      return;
    }
    const controller = new AbortController();
    void (async () => {
      try {
        const res = await fetch(REVIEWS_ENDPOINT_URL, {
          method: 'GET',
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        });
        if (!res.ok) {
          setStatus('empty');
          return;
        }
        const json: unknown = await res.json();
        const normalized = normalizeReviewsPayload(json, fallbackMapsUrl);
        if (!normalized) {
          setStatus('empty');
          return;
        }
        setData(normalized);
        setStatus('ready');
      } catch {
        if (!controller.signal.aborted) setStatus('empty');
      }
    })();
    return () => controller.abort();
  }, [fallbackMapsUrl]);

  return { status, data };
}

const StarRating: React.FC<{ rating: number }> = ({ rating }) => (
  <span className="inline-flex items-center gap-0.5" aria-label={`${rating} out of 5 stars`}>
    {[1, 2, 3, 4, 5].map((n) => (
      <Star
        key={n}
        className={`w-3.5 h-3.5 ${n <= rating ? 'text-[#F5B942] fill-[#F5B942]' : 'text-[#3F3F46]'}`}
        aria-hidden="true"
      />
    ))}
  </span>
);

const ReviewCard: React.FC<{ review: GoogleReviewItem }> = ({ review }) => (
  <article className="rounded-xl metal-card p-5 flex flex-col justify-between gap-3">
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <StarRating rating={review.rating} />
        {review.relativeTimeDescription && (
          <span className="text-[11px] text-[#A6A6AE]">{review.relativeTimeDescription}</span>
        )}
      </div>
      {review.text && (
        <p className="text-sm text-[#D7D7DC] leading-relaxed line-clamp-4">{review.text}</p>
      )}
    </div>
    <div className="pt-2 border-t border-[#2A2A2E]/70 flex items-center justify-between gap-2 text-xs">
      {review.authorUrl ? (
        <a
          href={review.authorUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-[#F4F4F6] hover:text-[#FF5EBB] transition-colors"
        >
          {review.authorName}
        </a>
      ) : (
        <span className="font-semibold text-[#F4F4F6]">{review.authorName}</span>
      )}
      <span className="text-[11px] text-[#A6A6AE]">Google</span>
    </div>
  </article>
);

const ReviewsHeaderSummary: React.FC<{ data: GoogleReviewsPayload | null; isMl: boolean }> = ({ data, isMl }) => {
  if (!data?.rating) return null;
  return (
    <p className="mt-2 inline-flex items-center gap-2 text-sm text-[#D7D7DC]">
      <StarRating rating={Math.round(data.rating)} />
      <span className="font-semibold text-[#F4F4F6]">{data.rating.toFixed(1)}</span>
      {data.totalRatings ? (
        <span className="text-[#A6A6AE]">
          ({data.totalRatings} {isMl ? 'റിവ്യൂകൾ' : 'reviews'})
        </span>
      ) : null}
    </p>
  );
};

const ReviewsGridBody: React.FC<{
  status: 'idle' | 'loading' | 'ready' | 'empty';
  data: GoogleReviewsPayload | null;
  isMl: boolean;
}> = ({ status, data, isMl }) => {
  if (status === 'loading') {
    return (
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4" aria-busy="true" aria-label={isMl ? 'റിവ്യൂകൾ ലോഡ് ചെയ്യുന്നു' : 'Loading Google reviews'}>
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-36 rounded-xl bg-[#0C0C0D] border border-[#2A2A2E] animate-pulse" />
        ))}
      </div>
    );
  }
  if (!data) return null;
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      {data.reviews.map((review, idx) => (
        <ReviewCard key={`${review.authorName}-${idx}`} review={review} />
      ))}
    </div>
  );
};

export const GoogleReviewsSection: React.FC = () => {
  const { lang } = useStore();
  const fallbackMapsUrl = siteConfig.socials.googleMaps.url;
  const { status, data } = useGoogleReviews(fallbackMapsUrl);

  if (status === 'empty' || (status === 'ready' && !data)) return null;

  const isMl = lang === 'ml';

  return (
    <section id="reviews" className="section-pad bg-[#151516] border-t border-[#2A2A2E]">
      <div className="site-container">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 heading-gap">
          <div>
            <SectionHeading
              eyebrow={isMl ? 'ഗൂഗിൾ റിവ്യൂകൾ' : 'GOOGLE REVIEWS'}
              title={isMl ? 'ഉപഭോക്താക്കളുടെ അഭിപ്രായങ്ങൾ' : 'What Buyers Say'}
            />
            <ReviewsHeaderSummary data={data} isMl={isMl} />
          </div>
          <a
            href={data?.mapsUrl || fallbackMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-pill btn-outline self-start sm:self-auto shrink-0"
          >
            <span>{isMl ? 'എല്ലാ റിവ്യൂകളും ഗൂഗിളിൽ കാണുക' : 'View all reviews on Google'}</span>
            <ArrowUpRight className="w-4 h-4 text-[#A6A6AE]" aria-hidden="true" />
          </a>
        </div>

        <ReviewsGridBody status={status} data={data} isMl={isMl} />

        <p className="mt-5 text-[11px] text-[#A6A6AE]">
          {isMl ? 'റിവ്യൂകൾ നൽകുന്നത്: Google' : 'Reviews powered by Google'}
        </p>
      </div>
    </section>
  );
};
