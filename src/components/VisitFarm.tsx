import React from 'react';
import { Clock, MapPin, MessageCircle, Navigation } from 'lucide-react';
import { isFilled, siteConfig } from '../config/siteConfig';
import { useFirebase } from '../context/FirebaseContext';
import { useStore } from '../context/StoreContext';
import { useWhatsApp } from '../hooks/useWhatsApp';
import { SectionHeading } from './BrandOrnaments';

export const VisitFarm: React.FC = () => {
  const { liveSettings } = useFirebase();
  const { lang, t } = useStore();

  const { href, linkProps } = useWhatsApp(
    `Hi ${siteConfig.business.name}, I'd like to confirm visiting availability before coming to the farm in Nooluvally, Thrissur.`
  );

  const address = lang === 'ml'
    ? siteConfig.business.fullAddressMl
    : (liveSettings.fullAddress || siteConfig.business.fullAddress);
  const mapsUrl = liveSettings.mapsUrl || siteConfig.socials.googleMaps.url;
  const confirmedHours = isFilled(liveSettings.openingHours)
    ? liveSettings.openingHours.trim()
    : '';

  return (
    <section
      id="visit"
      className="section-pad bg-[#151516] border-t border-[#2A2A2E]"
    >
      <div className="site-container">
        <div className="rounded-2xl metal-card p-6 sm:p-8 lg:p-10 grid grid-cols-1 md:grid-cols-12 gap-7 md:gap-8 items-center">
          <div className="md:col-span-7 space-y-5">
            <SectionHeading eyebrow={t('visitEyebrow')} title={t('visitTitle')} />

            <div className="space-y-3.5 text-sm sm:text-base text-[#D7D7DC]">
              <div className="flex items-start gap-3">
                <MapPin className="w-5 h-5 text-[#FF5EBB] shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="font-bold text-[#F4F4F6]">{siteConfig.business.name}</p>
                  <p className="text-[#A6A6AE] mt-0.5 leading-relaxed">{address}</p>
                  <p className="font-accent text-xs font-semibold text-[#D7D7DC] mt-1.5 tabular-nums">
                    {lang === 'ml' ? 'വാട്സ്ആപ്പ്:' : 'WhatsApp:'} {siteConfig.business.phoneDisplay}
                  </p>
                </div>
              </div>

              {confirmedHours && (
                <div className="flex items-start gap-3">
                  <Clock className="w-5 h-5 text-[#7F98FF] shrink-0 mt-0.5" aria-hidden="true" />
                  <p className="text-sm text-[#D7D7DC] leading-relaxed">{confirmedHours}</p>
                </div>
              )}
            </div>
          </div>

          <div className="md:col-span-5 flex flex-col gap-3">
            <a
              href={mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full btn-pill btn-pill-hero btn-primary !whitespace-normal !px-4 !py-2.5 text-center leading-snug"
            >
              <Navigation className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t('openInMaps')}</span>
            </a>

            <a
              href={href}
              {...linkProps}
              className="w-full btn-pill btn-pill-hero btn-whatsapp !whitespace-normal !px-4 !py-2.5 text-center leading-snug"
            >
              <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {lang === 'ml' ? 'സന്ദർശനത്തിന് വാട്സ്ആപ്പ് ചെയ്യൂ' : 'WhatsApp before visiting'}
              </span>
            </a>
          </div>
        </div>
      </div>
    </section>
  );
};
