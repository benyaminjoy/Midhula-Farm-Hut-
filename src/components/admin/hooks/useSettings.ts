import { useCallback, useMemo, useRef, useState, useEffect } from 'react';
import { handleFirestoreError, OperationType } from '../../../firebase';
import type { ActivityAction, LiveSiteSettings } from '../../../types';
import {
  clampString,
  DEFAULT_SITE_SETTINGS,
  parseSettingsDoc,
  SETTINGS_CACHE_KEY,
  writeJsonCache,
  readJsonCache,
} from '../../../utils/catalogData';
import { getAdminFirestoreKit } from './adminKit';

type ActivityLogger = (entry: {
  productId: string;
  productName: string;
  action: ActivityAction;
  details: string;
}) => Promise<void>;

export function useSettings(logActivity: ActivityLogger) {
  const initialCached = useMemo(() => {
    const cached = readJsonCache<Record<string, unknown>>(SETTINGS_CACHE_KEY);
    return cached && typeof cached === 'object' ? parseSettingsDoc(cached) : null;
  }, []);

  const [cloudSettings, setCloudSettings] = useState<LiveSiteSettings | null>(initialCached);
  const cloudSettingsRef = useRef<LiveSiteSettings | null>(initialCached);

  useEffect(() => {
    let cancelled = false;
    let unsub: (() => void) | null = null;

    void getAdminFirestoreKit()
      .then((kit) => {
        if (cancelled) return;
        unsub = kit.onSnapshot(
          kit.doc(kit.db, 'siteSettings', 'main'),
          (snap) => {
            if (snap.exists()) {
              const parsed = parseSettingsDoc(snap.data() as Record<string, unknown>);
              cloudSettingsRef.current = parsed;
              setCloudSettings(parsed);
              writeJsonCache(SETTINGS_CACHE_KEY, parsed);
            } else {
              cloudSettingsRef.current = null;
              setCloudSettings(null);
            }
          },
          () => {
            // Keep cached settings silently
          }
        );
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
      unsub?.();
    };
  }, []);

  const saveSiteSettings = useCallback(
    async (settings: LiveSiteSettings) => {
      const kit = await getAdminFirestoreKit();
      const payload = {
        catalogInitialized: Boolean(
          settings.catalogInitialized || cloudSettingsRef.current?.catalogInitialized
        ),
        fullAddress: clampString(settings.fullAddress, 300),
        openingHours: clampString(settings.openingHours, 160),
        aboutParagraph: clampString(settings.aboutParagraph, 1200),
        shippingDetails: clampString(settings.shippingDetails, 600),
        typicalReplyTime: clampString(settings.typicalReplyTime, 80),
        whatsappNumber: clampString(settings.whatsappNumber, 24),
        youtubeUrl: clampString(settings.youtubeUrl, 300),
        facebookUrl: clampString(settings.facebookUrl, 300),
        mapsUrl: clampString(settings.mapsUrl, 300),
        heroLine1: clampString(settings.heroLine1 || 'LIVE', 32),
        heroLine2: clampString(settings.heroLine2 || 'COLOUR', 32),
        heroLine3: clampString(settings.heroLine3 || 'FARM', 32),
        updatedAt: kit.serverTimestamp(),
      };
      try {
        await kit.setDoc(kit.doc(kit.db, 'siteSettings', 'main'), payload);
        void logActivity({
          productId: 'siteSettings',
          productName: 'Storefront Settings',
          action: 'settings_updated',
          details: 'Updated live business details, socials, and hero headline',
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'siteSettings/main');
      }
    },
    [logActivity]
  );

  return {
    liveSettings: cloudSettings ?? DEFAULT_SITE_SETTINGS,
    settingsFromCloud: Boolean(cloudSettings),
    catalogInitialized: Boolean(cloudSettings?.catalogInitialized),
    cloudSettingsRef,
    saveSiteSettings,
  };
}
