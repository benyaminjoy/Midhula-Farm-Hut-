import React from 'react';
import { ArrowLeft, Lock, LogOut, ShieldAlert } from 'lucide-react';
import { siteConfig } from '../../config/siteConfig';
import { resolveResponsiveImage } from '../../utils/responsiveImage';

export const AdminLoadingGate: React.FC = () => (
  <div className="min-h-screen bg-[#0A1412] text-[#F4EFE6] flex flex-col items-center justify-center p-6">
    <div className="w-12 h-12 rounded-full border-2 border-[#1E3330] border-t-[#FFA41B] animate-spin mb-4" />
    <p className="label-text text-[#9DB0AA]">Checking admin session...</p>
  </div>
);

export const AdminSignedOutGate: React.FC<{
  authError: string | null;
  onSignIn: () => Promise<void>;
  onBackToStore: () => void;
}> = ({ authError, onSignIn, onBackToStore }) => (
  <div className="min-h-screen bg-[#0A1412] text-[#F4EFE6] flex flex-col items-center justify-center p-6">
    <div className="w-full max-w-md rounded-[16px] border border-[#1E3330] bg-[#121F1C] p-8 text-center shadow-2xl">
      <img
        {...resolveResponsiveImage(siteConfig.business.logoPath, 'thumbnail')}
        sizes="64px"
        alt={siteConfig.business.name}
        width={64}
        height={64}
        decoding="async"
        className="w-16 h-16 rounded-full mx-auto border border-[#FFA41B]/45 object-cover mb-4"
      />
      <p className="label-text text-[#FFA41B] mb-2">MIDHULA FARM HUT</p>
      <h1 className="display-md text-[#F4EFE6] m-0">FARM ADMIN</h1>
      <p className="text-[14px] text-[#9DB0AA] mt-3 mb-6">
        Sign in with your authorized Google account to manage live fish stock, prices, Instagram posts, and farm settings.
      </p>
      {authError && (
        <div className="mb-4 rounded-[10px] border border-[#E0247F]/60 bg-[#E0247F]/12 p-3 text-[12px] text-[#F4EFE6]">
          {authError}
        </div>
      )}
      <button type="button" onClick={() => void onSignIn()} className="btn-pill btn-pill-hero btn-primary w-full">
        <Lock size={16} aria-hidden="true" />
        <span>Sign in with Google</span>
      </button>
      <button
        type="button"
        onClick={onBackToStore}
        className="mt-3 inline-flex items-center justify-center min-h-[44px] px-4 gap-1.5 text-[13px] text-[#9DB0AA] hover:text-[#FFA41B] transition-colors"
      >
        <ArrowLeft size={14} />
        <span>Back to storefront</span>
      </button>
    </div>
  </div>
);

export const AdminUnauthorizedGate: React.FC<{
  email: string | null;
  uid: string;
  onSignOut: () => Promise<void>;
  onBackToStore: () => void;
}> = ({ email, uid, onSignOut, onBackToStore }) => (
  <div className="min-h-screen bg-[#0A1412] text-[#F4EFE6] flex flex-col items-center justify-center p-6">
    <div className="w-full max-w-md rounded-[16px] border border-[#E0247F]/45 bg-[#121F1C] p-8 text-center shadow-2xl">
      <div className="mx-auto mb-4 w-14 h-14 rounded-full bg-[#E0247F]/15 border border-[#E0247F]/40 text-[#E0247F] flex items-center justify-center">
        <ShieldAlert size={26} aria-hidden="true" />
      </div>
      <h1 className="display-md text-[#F4EFE6] m-0">ACCESS RESTRICTED</h1>
      <p className="text-[14px] text-[#9DB0AA] mt-3 mb-4">
        Signed in as <strong className="text-[#F4EFE6]">{email}</strong>, which is not authorized as a Midhula Farm Hut admin. Ask the farm owner to invite your email under Team Access.
      </p>
      <div className="rounded-[10px] border border-[#1E3330] bg-[#0A1412] p-3 text-[12px] text-[#9DB0AA] mb-6 break-all">
        Your UID: <span className="text-[#FFA41B] font-mono">{uid}</span>
      </div>
      <div className="flex flex-col sm:flex-row gap-3 justify-center">
        <button type="button" onClick={() => void onSignOut()} className="btn-pill btn-outline">
          <LogOut size={15} />
          <span>Switch Account</span>
        </button>
        <button type="button" onClick={onBackToStore} className="btn-pill btn-primary">
          <ArrowLeft size={15} />
          <span>Back to Storefront</span>
        </button>
      </div>
    </div>
  </div>
);
