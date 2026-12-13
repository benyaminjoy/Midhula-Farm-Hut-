import React from 'react';
import { Check } from 'lucide-react';
import { useStore } from '../context/StoreContext';

export const CartFeedbackLayer: React.FC = () => {
  const { toastMessage } = useStore();

  if (!toastMessage) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-[calc(var(--bottom-bar-h,0px)+env(safe-area-inset-bottom,0px)+16px)] md:bottom-6 left-1/2 -translate-x-1/2 z-[110] pointer-events-none px-4"
    >
      <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#D61F93]/65 bg-[#1E1E20] text-[#F4F4F6] text-xs sm:text-sm font-medium shadow-[0_12px_30px_rgba(0,0,0,0.6)]">
        <Check className="w-4 h-4 text-[#2FD14F] shrink-0" aria-hidden="true" />
        <span>{toastMessage}</span>
      </div>
    </div>
  );
};
