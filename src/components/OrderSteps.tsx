import React, { useState } from 'react';
import {
  ChevronDown,
  Droplets,
  Eye,
  Fish,
  MessageCircle,
  PackageCheck,
  ShieldCheck,
  Sprout,
} from 'lucide-react';
import { getShippingStepCopy, isFilled, siteConfig } from '../config/siteConfig';
import { useFirebase } from '../context/FirebaseContext';
import { useStore } from '../context/StoreContext';
import { useWhatsApp } from '../hooks/useWhatsApp';
import { LogoLeafBullet, SectionHeading } from './BrandOrnaments';

const STEP_ICONS = {
  fish: Fish,
  whatsapp: MessageCircle,
  box: PackageCheck,
};

const WHY_ICONS = {
  sprout: Sprout,
  message: MessageCircle,
  droplets: Droplets,
  eye: Eye,
};

const StepCardsRow: React.FC<{ customShippingText: string; lang: 'en' | 'ml' }> = ({
  customShippingText,
  lang,
}) => (
  <div className="flex overflow-x-auto snap-x snap-mandatory gap-3.5 pb-2 -mx-4 px-4 md:mx-0 md:px-0 md:pb-0 no-scrollbar md:grid md:grid-cols-3 md:gap-5">
    {siteConfig.orderSteps.map((step, idx) => {
      const Icon = STEP_ICONS[step.icon];
      const description =
        step.id === 'dispatch'
          ? customShippingText
          : lang === 'ml'
            ? step.descriptionMl
            : step.description;

      return (
        <div
          key={step.id}
          className="shrink-0 w-[82vw] max-w-[310px] snap-start md:w-auto md:max-w-none p-5 rounded-xl metal-card flex flex-col justify-between gap-4"
        >
          <div className="flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 font-accent text-xs uppercase tracking-[0.12em] text-[#2FD14F] tabular-nums">
              <LogoLeafBullet className="w-4 h-4" />
              <span>0{idx + 1}</span>
            </span>
            <div className="logo-corner-badge text-[#F4F4F6]">
              <Icon className="w-5 h-5 text-[#FF5EBB]" aria-hidden="true" />
            </div>
          </div>

          <div>
            <h3 className="text-base sm:text-lg font-bold text-[#F4F4F6]">
              {lang === 'ml' ? step.titleMl : step.title}
            </h3>
            <p className="mt-1.5 text-sm text-[#A6A6AE] leading-relaxed">
              {description}
            </p>
          </div>
        </div>
      );
    })}
  </div>
);

const WhyMidhulaGrid: React.FC<{ lang: 'en' | 'ml' }> = ({ lang }) => (
  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
    {siteConfig.whyMidhula.map((item) => {
      const Icon = WHY_ICONS[item.icon];
      return (
        <div key={item.id} className="p-4 sm:p-5 rounded-xl bg-[#0C0C0D] border border-[#2A2A2E] flex items-start gap-3.5">
          <span className="w-10 h-10 rounded-lg bg-[#1E1E20] border border-[#3A3A3F] inline-flex items-center justify-center shrink-0">
            <Icon className="w-4 h-4 text-[#2FD14F]" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-[#F4F4F6]">{lang === 'ml' ? item.titleMl : item.title}</h3>
            <p className="mt-1 text-xs sm:text-[13px] text-[#A6A6AE] leading-relaxed">{lang === 'ml' ? item.descriptionMl : item.description}</p>
          </div>
        </div>
      );
    })}
  </div>
);

const ShippingTermsAccordion: React.FC<{ open: boolean; onToggle: () => void; heading: string; lang: 'en' | 'ml' }> = ({
  open, onToggle, heading, lang,
}) => (
  <div className="rounded-xl metal-card overflow-hidden">
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      className="w-full min-h-[54px] px-5 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-[#29292C]/40 transition-colors"
    >
      <span className="flex items-center gap-2.5 min-w-0">
        <ShieldCheck className="w-5 h-5 text-[#2FD14F] shrink-0" aria-hidden="true" />
        <span className="text-sm sm:text-base font-bold text-[#F4F4F6] truncate">{heading}</span>
      </span>
      <ChevronDown className={`w-5 h-5 text-[#FF5EBB] shrink-0 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
    </button>
    {open && (
      <div className="border-t border-[#2A2A2E] p-5 sm:p-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {siteConfig.shippingAndTerms.map((item) => (
            <div key={item.id} className="space-y-1.5">
              <h4 className="text-sm font-bold text-[#F4F4F6]">{lang === 'ml' ? item.titleMl : item.title}</h4>
              <p className="text-xs sm:text-[13.5px] text-[#A6A6AE] leading-relaxed">{lang === 'ml' ? item.descriptionMl : item.description}</p>
            </div>
          ))}
        </div>
      </div>
    )}
  </div>
);

export const OrderSteps: React.FC = () => {
  const { liveSettings } = useFirebase();
  const { lang, t } = useStore();
  const { href, linkProps } = useWhatsApp(siteConfig.whatsapp.defaultMessage);
  const [termsOpen, setTermsOpen] = useState(false);

  const customShippingText =
    lang === 'en' && isFilled(liveSettings.shippingDetails) ? liveSettings.shippingDetails : getShippingStepCopy(lang);

  return (
    <section id="how" className="section-pad bg-[#151516]">
      <div className="site-container space-y-7 lg:space-y-9">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-5">
          <SectionHeading title={t('howTitle')} />
          <a href={href} {...linkProps} className="btn-pill btn-whatsapp self-start md:self-auto">
            <MessageCircle className="w-4 h-4" aria-hidden="true" />
            <span>{t('orderWhatsApp')}</span>
          </a>
        </div>
        <StepCardsRow customShippingText={customShippingText} lang={lang} />
        <WhyMidhulaGrid lang={lang} />
        <ShippingTermsAccordion open={termsOpen} onToggle={() => setTermsOpen((p) => !p)} heading={t('termsHeading')} lang={lang} />
      </div>
    </section>
  );
};
