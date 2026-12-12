import React from 'react';
import { getAboutCopy, isFilled, siteConfig } from '../config/siteConfig';
import { OUR_FARM_PHOTOS, type FarmPhotoSlot } from '../content/instagram';
import { useFirebase } from '../context/FirebaseContext';
import { useStore } from '../context/StoreContext';
import { LogoLeafBullet, SectionHeading } from './BrandOrnaments';
import { GalleryPhoto } from './GalleryPhoto';

const LeadFarmCard: React.FC<{ photo: FarmPhotoSlot; isMl: boolean }> = ({ photo, isMl }) => (
  <figure className="lg:col-span-7 rounded-xl overflow-hidden metal-card flex flex-col h-full">
    <GalleryPhoto
      src={photo.src}
      alt={isMl ? photo.altMl : photo.alt}
      aspect="4:5"
      preset="hero"
      className="lg:aspect-auto lg:flex-1 lg:min-h-[420px] xl:min-h-[460px]"
      imgClassName="object-[52%_82%] transition-transform duration-500 hover:scale-[1.03]"
    />
    <figcaption className="px-4 py-3.5 sm:px-5 sm:py-4 bg-[#151516] border-t border-[#2A2A2E] flex flex-wrap items-baseline justify-between gap-2">
      <span className="text-sm sm:text-base font-semibold text-[#F4F4F6] leading-snug">
        {isMl ? photo.captionMl : photo.caption}
      </span>
      <span className="label-text text-[11px] text-[#A6A6AE]">
        {isMl ? 'ഞങ്ങളുടെ ബ്രീഡിംഗ് സ്റ്റോക്ക്' : 'Breeding line highlight'}
      </span>
    </figcaption>
  </figure>
);

const SupportingPhotoCard: React.FC<{ photo: FarmPhotoSlot; isMl: boolean }> = ({ photo, isMl }) => {
  const focusPos = photo.id === 'farm-dumbo-guppy' ? 'object-[55%_50%]' : 'object-center';
  return (
    <figure className="rounded-xl overflow-hidden metal-card flex flex-col">
      <GalleryPhoto
        src={photo.src}
        alt={isMl ? photo.altMl : photo.alt}
        aspect="4:5"
        preset="gallery"
        imgClassName={`${focusPos} transition-transform duration-500 hover:scale-[1.03]`}
      />
      <figcaption className="px-3.5 py-3 bg-[#151516] border-t border-[#2A2A2E] text-[13px] text-[#D7D7DC] leading-snug">
        {isMl ? photo.captionMl : photo.caption}
      </figcaption>
    </figure>
  );
};

const CollageSupportingCard: React.FC<{ photo: FarmPhotoSlot; isMl: boolean }> = ({ photo, isMl }) => (
  <figure className="rounded-xl overflow-hidden metal-card p-3 sm:p-3.5 flex items-center gap-3.5 bg-[#151516]">
    <GalleryPhoto
      src={photo.src}
      alt={isMl ? photo.altMl : photo.alt}
      aspect="1:1"
      preset="card"
      className="!w-20 sm:!w-24 shrink-0 rounded-lg border border-[#2A2A2E]"
      imgClassName="object-center transition-transform duration-500 hover:scale-[1.04]"
    />
    <figcaption className="min-w-0 space-y-1">
      <span className="block label-text text-[11px] text-[#FF5EBB]">
        {isMl ? 'ഫാം ശേഖരം' : 'More from our tanks'}
      </span>
      <span className="block text-sm font-semibold text-[#F4F4F6] leading-snug">
        {isMl ? photo.captionMl : photo.caption}
      </span>
      <span className="block text-xs text-[#A6A6AE] leading-snug">
        {isMl
          ? 'ഗപ്പി, ബെറ്റ, പ്ലാറ്റി, സിക്ലിഡ് എന്നിവയുടെ ഫാം ദൃശ്യങ്ങൾ'
          : 'Guppies, bettas, platies & cichlids raised in Nooluvally'}
      </span>
    </figcaption>
  </figure>
);

export const Story: React.FC = () => {
  const { liveSettings } = useFirebase();
  const { lang, t } = useStore();
  const isMl = lang === 'ml';

  const aboutParagraph =
    lang === 'en' && isFilled(liveSettings.aboutParagraph)
      ? liveSettings.aboutParagraph
      : getAboutCopy(lang);

  const facts = isMl ? siteConfig.story.factsMl : siteConfig.story.facts;
  const [leadPhoto, ...restPhotos] = OUR_FARM_PHOTOS;
  const closeupPhotos = restPhotos.filter((p) => p.id !== 'farm-showcase-collage');
  const collagePhoto = restPhotos.find((p) => p.id === 'farm-showcase-collage');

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

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-stretch">
          {leadPhoto && <LeadFarmCard photo={leadPhoto} isMl={isMl} />}
          <div className="lg:col-span-5 flex flex-col gap-4 sm:gap-5">
            <div className="grid grid-cols-2 gap-3.5 sm:gap-4 flex-1">
              {closeupPhotos.map((photo) => (
                <SupportingPhotoCard key={photo.id} photo={photo} isMl={isMl} />
              ))}
            </div>
            {collagePhoto && <CollageSupportingCard photo={collagePhoto} isMl={isMl} />}
          </div>
        </div>
      </div>
    </section>
  );
};
