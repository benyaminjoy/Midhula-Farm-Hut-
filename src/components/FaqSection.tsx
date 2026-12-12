import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { siteConfig } from '../config/siteConfig';
import { useStore } from '../context/StoreContext';
import { SectionHeading } from './BrandOrnaments';

export const FaqSection: React.FC = () => {
  const { lang, t } = useStore();
  // Collapsed by default to keep mobile page compact
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <section
      id="faq"
      className="section-pad bg-[#151516]"
    >
      <div className="max-w-4xl mx-auto px-4 md:px-7">
        <SectionHeading
          title={t('faqTitle')}
          className="heading-gap"
        />

        <div className="divide-y divide-[#2A2A2E] border-y border-[#3A3A3F]">
          {siteConfig.faqs.map((faq) => {
            const isOpen = openId === faq.id;
            const panelId = `faq-panel-${faq.id}`;
            return (
              <div key={faq.id} className="bg-transparent">
                <h3>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => setOpenId(isOpen ? null : faq.id)}
                    className="w-full py-4 sm:py-5 text-left flex items-center justify-between gap-4 text-[15px] sm:text-base font-bold text-[#F4F4F6] hover:text-[#FF5EBB] transition-colors min-h-[54px] cursor-pointer"
                  >
                    <span>{lang === 'ml' ? faq.questionMl : faq.question}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#FF5EBB] shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                </h3>
                {isOpen && (
                  <div id={panelId} className="pb-5 pr-8 text-sm sm:text-[15px] text-[#A6A6AE] leading-relaxed">
                    {lang === 'ml' ? faq.answerMl : faq.answer}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
