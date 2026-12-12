import { useCallback } from 'react';
import { siteConfig } from '../config/siteConfig';
import { useFirebase } from '../context/FirebaseContext';
import {
  buildCartDraftPayload,
  buildWhatsAppUrl,
  formatCartItemLine,
  MAX_WHATSAPP_CHARS,
  sanitizeWhatsAppText,
  type CartDraftPayload,
} from '../utils/whatsappDraft';

export {
  buildCartDraftPayload,
  buildWhatsAppUrl,
  formatCartItemLine,
  MAX_WHATSAPP_CHARS,
  sanitizeWhatsAppText,
};
export type { CartDraftPayload };

export function useWhatsApp(defaultMessage?: string) {
  const { liveSettings } = useFirebase();
  const activeNumber = liveSettings.whatsappNumber || siteConfig.whatsapp.displayNumber;

  const getLink = useCallback(
    (overrideMessage?: string) => buildWhatsAppUrl(overrideMessage ?? defaultMessage, activeNumber),
    [defaultMessage, activeNumber],
  );

  return {
    href: buildWhatsAppUrl(defaultMessage, activeNumber),
    getLink,
    linkProps: {
      target: '_blank' as const,
      rel: 'noopener noreferrer',
    },
  };
}
