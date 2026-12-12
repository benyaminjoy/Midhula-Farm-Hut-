import React from 'react';
import { getAboutCopy, isFilled, siteConfig } from '../config/siteConfig';
import { OUR_FARM_PHOTOS } from '../content/instagram';
import { useFirebase } from '../context/FirebaseContext';
import { useStore } from '../context/StoreContext';
import { LogoLeafBullet, SectionHeading } from './BrandOrnaments';
import { GalleryPhoto } from './GalleryPhoto';

export const Story: React.FC = () => {
  const { liveSettings } = useFirebase();
  const { lang, t } = useStore();
  const isMl = lang === 'ml';

  const aboutParagraph =
    lang === 'en' && isFilled(liveSettings.aboutParagraph)
      ? liveSettings.aboutParagraph
      : getAboutCopy(lang);

  const facts = isMl ? siteConfig.story.factsMl : siteConfig.story.facts;

  return (
    <section id="story" className="section-pad bg-[#0C0C0D] border-t border-[#2A2A2E]">
      <div className="site-container space-y-8">
        <div className="max-w-4xl space-y-6">
          <SectionHeading
            eyebrow={t('galleryEyebrow')}
            title={t('galleryTitle')}
            showCurve
          />
          <p className="body-copy text-[#A6A6AE]">{aboutParagraph}</p>

          <ul className="pt-5 grid grid-cols-1 sm:grid-cols-3 gap-3.5 border-t border-[#2A2A2E]">
            {facts.map((fact) => (
              <li
                key={fact}
                className="flex items-center gap-2.5 text-sm font-medium text-[#F4F4F6]"
              >
                <LogoLeafBullet className="w-4 h-4 shrink-0" />
                <span>{fact}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-5">
          {OUR_FARM_PHOTOS.map((photo) => (
            <figure key={photo.id} className="rounded-xl overflow-hidden metal-card flex flex-col">
              <GalleryPhoto
                src={photo.src}
                alt={isMl ? photo.altMl : photo.alt}
                aspect="4:5"
                preset="gallery"
                imgClassName="transition-transform duration-500 hover:scale-[1.03]"
              />
              <figcaption className="p-3 text-xs text-[#D7D7DC] leading-snug">
                {isMl ? photo.captionMl : photo.caption}
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
};
