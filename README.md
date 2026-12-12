# Midhula Farm Hut

Single-page ornamental fish farm storefront, live WhatsApp enquiry cart, and Firebase-backed Farm Admin dashboard for **Midhula Farm Hut** (`Nooluvally, Mupliyam Chembuchira Road, Chembuchira, Thrissur-680684, Kerala` · GPS `10.3974253, 76.3461262`).

Website designed by **[VESSA Technologies](https://vessatech.in)**

## Canonical Local Workflow (npm)

Use **npm** (`Node >= 20.19.0`, `npm >= 10.0.0`) with `package-lock.json` across Windows, macOS, and Linux:

```bash
npm ci
npm run dev
```

Verify types, lint (0 warnings), unit tests, and production build:

```bash
npx tsc --noEmit
npm run lint
npm test
npm run build
npm run preview
```

- `npm run build` works with no environment variables set (using a safe default domain `https://midhulafarmhut.com`) and automatically runs `npm run verify:release` via `postbuild`.
- Run Firestore & Storage security rule tests:
  ```bash
  npm run test:rules
  ```

## Deploy

### 1. Vercel Frontend Deployment
1. Import the repository into Vercel (Framework Preset: **Vite**, Build Command: `npm run build`, Output Directory: `dist`).
2. Add the public client environment variables in **Vercel → Project Settings → Environment Variables** (see `.env.example`):
   - `VITE_SITE_URL="https://midhulafarmhut.com"`
   - `VITE_ENABLE_ADMIN="true"` (or `"false"` for a public-only build that omits `/admin` chunks)
   - `VITE_PRIMARY_ADMIN_EMAIL="benyaminjoy12@gmail.com"`
   - `VITE_RECAPTCHA_SITE_KEY` (once reCAPTCHA v3 is registered in Firebase App Check)
   - `VITE_GOOGLE_REVIEWS_ENDPOINT_URL` (optional Cloud Function v2 URL for `getGoogleReviews`)
   - `VITE_FIREBASE_*` overrides if deploying against a separate Firebase project.
3. Deploy. `vercel.json` automatically configures SPA rewrites, `/admin` `X-Robots-Tag: noindex, nofollow, noarchive`, immutable asset caching, HSTS, CSP, `X-Content-Type-Options`, `Referrer-Policy`, and `Permissions-Policy`.

### 2. Firebase Rules, Storage & Cloud Functions Deployment
1. Authenticate with Firebase CLI and select your project:
   ```bash
   firebase login
   firebase use <your-firebase-project-id>
   ```
2. Configure server-only secrets/environment variables for the `getGoogleReviews` Cloud Function (`functions/src/index.ts`):
   - `ALLOWED_ORIGINS="https://midhulafarmhut.com"`
   - `GOOGLE_PLACES_API_KEY` (server-only secret; never prefix with `VITE_`)
   - `GOOGLE_PLACE_ID`
3. Deploy Firestore rules, Storage rules, and Cloud Functions:
   ```bash
   firebase deploy --only firestore:rules,storage,functions
   ```

### 3. Google Cloud Console API Key Restrictions
1. **Browser Firebase API Key (`VITE_FIREBASE_API_KEY`)**:
   - Open **Google Cloud Console → APIs & Services → Credentials**.
   - Under **Application restrictions**, select **Websites** and add `https://midhulafarmhut.com/*` and `https://*.firebaseapp.com/*`.
   - Under **API restrictions**, restrict the key to: *Identity Toolkit API*, *Token Service API*, *Cloud Firestore API*, *Cloud Storage for Firebase API*, and *Firebase App Check API*.
2. **Server Places API Key (`GOOGLE_PLACES_API_KEY`)**:
   - Restrict to **Places API (New)** only and keep it strictly in Cloud Functions environment configuration.

### 4. Firebase App Check Rollout (Monitor First)
1. Create a reCAPTCHA v3 key for your production domain and register it in **Firebase Console → App Check → Apps**.
2. Set `VITE_RECAPTCHA_SITE_KEY` in Vercel and redeploy.
3. Monitor verified request metrics in **Firebase Console → App Check** before enabling enforcement on Cloud Firestore and Cloud Storage.

## Live Single Male Betta Hero (`src/components/betta/livePair/`)

The hero renders a single interactive WebGL Royal Sapphire Halfmoon Male Betta (`src/components/betta/livePair/`):

- **Single male actor & hydrodynamics**: Fixed `1/120 s` timestep (max 4 steps/frame), single `SPEED_FACTOR = 1.0` (~`0.35 BL/s` cruising, `<= 0.70 BL/s` burst), rigid-body thrust and anisotropic quadratic drag, 12-segment travelling spine wave with head recoil yaw, spring-damper cloth fins (tail, dorsal, anal, pelvic, pectoral sculling) with normal water drag and 8% stretch clamp, curl-noise water current, gill bubbles, surface breath ripple, wake-reactive floating motes, soft wall anticipation, 4-quadrant heatmap roaming with stuck detection, and cursor curiosity/startle waves.
- **Autonomous 17-action behavior engine**: Weighted random selection across 17 actions (`FLARE_DISPLAY`, `TAIL_FAN_SHOW`, `S_CURVE_DANCE`, `DART_AND_GLIDE`, `SLOW_PATROL`, `HOVER_IDLE`, `SURFACE_BREATH`, `EXPLORE_BOTTOM`, `YAWN_STRETCH`, `PLAYFUL_WIGGLE`, `REST_DRIFT`, `QUICK_TURN_GLIDE`, `FOLLOW_CURSOR`, `INSPECT_MOTE`, `SHAKE_SHUDDER`, `UPSIDE_DOWN_SWEEP`, `FIGURE_EIGHT_SWIM`) with no repeat in the last 3 actions, 3–9 s durations (min 2.5 s), 1 s blends, and a drifting `calm / curious / showy` mood every 20–40 s.
- **Fallback & flags**: `/public/assets/betta-still-600.webp` and `/public/assets/betta-still-1200.webp` render automatically for `prefers-reduced-motion`, Save-Data, or WebGL context loss. Supports `?debug=1` (dev HUD) and `?tier=low|medium|high` URL flags.

## WhatsApp-Only Contact Flow (Zero PII Storage)

- No payment or personal data is stored by the website.
- All cart, product, and wholesale enquiries open WhatsApp (`https://wa.me/918129120437`) directly with the visitor's typed details.
- Customer names, cities, and notes are never written to Firestore (`/enquiries/{enquiryId}` is locked with `allow read, write: if false;`) or `localStorage`.
