"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getGoogleReviews = void 0;
const node_crypto_1 = __importDefault(require("node:crypto"));
const app_1 = require("firebase-admin/app");
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/v2/https");
(0, app_1.initializeApp)();
const DATABASE_ID = process.env.FIRESTORE_DATABASE_ID ||
    'ai-studio-midhulafarmhut-339a5757-1e6d-4fab-96ad-79c66fcfaa91';
const db = (0, firestore_1.getFirestore)(DATABASE_ID);
const rawAllowedOrigins = process.env.ALLOWED_ORIGINS || process.env.VITE_SITE_URL || '';
const ALLOWED_ORIGINS = new Set(rawAllowedOrigins
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean));
const RATE_LIMIT_TTL_MS = 24 * 60 * 60 * 1000; // 24-hour Firestore TTL expiry
const GOOGLE_CACHE_TTL_MS = 30 * 60 * 1000; // 30-minute short cache per Places policy
const REFRESH_LOCK_LEASE_MS = 20 * 1000; // 20-second single-flight refresh lock
const REVIEWS_RATE_WINDOW_MS = 60 * 1000;
const REVIEWS_MAX_PER_MIN = 30;
const GOOGLE_MAPS_FALLBACK_URI = 'https://www.google.com/maps/search/?api=1&query=10.3974253,76.3461262';
function clampText(value, maxLen) {
    if (typeof value !== 'string')
        return '';
    return value.trim().slice(0, maxLen);
}
function getClientHash(ip) {
    const salt = process.env.RATE_LIMIT_SALT || 'midhula-farm-hut-reviews-v1';
    return node_crypto_1.default.createHash('sha256').update(`${salt}:${ip}`).digest('hex').slice(0, 40);
}
/**
 * Enforces the configured origin allow-list.
 * When ALLOWED_ORIGINS is configured, requests without an allowed Origin header
 * are explicitly rejected with HTTP 403 rather than silently processed.
 */
function enforceOriginAllowList(req, res, allowedMethods, allowedHeaders) {
    const rawOrigin = typeof req.headers.origin === 'string' ? req.headers.origin : '';
    const origin = rawOrigin.replace(/\/+$/, '');
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', allowedMethods);
    res.setHeader('Access-Control-Allow-Headers', allowedHeaders);
    if (ALLOWED_ORIGINS.size > 0) {
        if (!origin || !ALLOWED_ORIGINS.has(origin)) {
            res.status(403).json({ error: 'Origin not allowed' });
            return false;
        }
        res.setHeader('Access-Control-Allow-Origin', origin);
    }
    else if (origin) {
        res.setHeader('Access-Control-Allow-Origin', origin);
    }
    return true;
}
function formatExactDate(iso) {
    if (!iso)
        return '';
    const date = new Date(iso);
    if (Number.isNaN(date.getTime()))
        return '';
    return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}
/**
 * Fetches Places API (New) reviews using a server-restricted GOOGLE_PLACES_API_KEY
 * (restrict key in Google Cloud Console by Places API (New) and server IP / Cloud Run).
 * Stores only policy-compliant fields: place_id, short-cached reviews with author & Google attribution.
 */
async function fetchFreshGooglePlaceData(placeId, apiKey) {
    const fieldMask = 'rating,userRatingCount,googleMapsUri,reviews';
    const res = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`, {
        headers: { 'X-Goog-Api-Key': apiKey, 'X-Goog-FieldMask': fieldMask },
    });
    if (!res.ok)
        throw new Error(`Places API status ${res.status}`);
    const data = (await res.json());
    const reviews = (data.reviews || [])
        .filter((r) => typeof r.rating === 'number' && r.rating >= 1)
        .slice(0, 6)
        .map((r) => ({
        authorName: clampText(r.authorAttribution?.displayName, 80) || 'Google Customer',
        rating: Math.max(1, Math.min(5, Math.round(r.rating || 5))),
        text: clampText(r.text?.text, 600),
        publishTime: clampText(r.publishTime, 40),
        dateFormatted: formatExactDate(r.publishTime),
        relativeTime: clampText(r.relativePublishTimeDescription, 60),
        authorUri: clampText(r.authorAttribution?.uri, 300),
    }));
    return {
        configured: true,
        placeId,
        attribution: 'Reviews powered by Google',
        rating: typeof data.rating === 'number' ? Number(data.rating.toFixed(1)) : null,
        userRatingCount: typeof data.userRatingCount === 'number' ? Math.max(0, Math.round(data.userRatingCount)) : reviews.length,
        googleMapsUri: clampText(data.googleMapsUri, 300) || GOOGLE_MAPS_FALLBACK_URI,
        lastUpdated: new Date().toISOString(),
        reviews,
    };
}
async function acquireRefreshLock(nowMs) {
    const lockRef = db.collection('googlePlaceCache').doc('lock');
    return db.runTransaction(async (tx) => {
        const snap = await tx.get(lockRef);
        const leaseUntilMs = typeof snap.data()?.leaseUntilMs === 'number' ? snap.data().leaseUntilMs : 0;
        if (leaseUntilMs > nowMs) {
            return false;
        }
        tx.set(lockRef, {
            leaseUntilMs: nowMs + REFRESH_LOCK_LEASE_MS,
            updatedAt: firestore_1.Timestamp.fromMillis(nowMs),
            expiresAt: firestore_1.Timestamp.fromMillis(nowMs + RATE_LIMIT_TTL_MS),
        });
        return true;
    });
}
async function releaseRefreshLock() {
    try {
        await db.collection('googlePlaceCache').doc('lock').delete();
    }
    catch {
        // Ignore lock cleanup failure; lease auto-expires in 20s
    }
}
/**
 * Places API (New) proxy:
 * 1. Enforces ALLOWED_ORIGINS (403 on disallowed origin).
 * 2. Checks the 30-minute Firestore cache BEFORE running any per-IP rate-limit transaction.
 * 3. Uses a shared Firestore refresh lock so concurrent cache misses trigger only ONE Places API call.
 */
exports.getGoogleReviews = (0, https_1.onRequest)({
    region: 'asia-south1',
    timeoutSeconds: 15,
    memory: '256MiB',
    maxInstances: 10,
}, async (req, res) => {
    if (!enforceOriginAllowList(req, res, 'GET, OPTIONS', 'Content-Type')) {
        return;
    }
    res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=1800');
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    if (req.method !== 'GET') {
        res.status(405).json({ error: 'Method not allowed' });
        return;
    }
    const apiKey = (process.env.GOOGLE_PLACES_API_KEY || '').trim();
    const placeId = (process.env.GOOGLE_PLACE_ID || '').trim();
    if (!apiKey || !placeId) {
        res.status(200).json({
            configured: false,
            placeId: '',
            attribution: 'Reviews powered by Google',
            rating: null,
            userRatingCount: 0,
            googleMapsUri: GOOGLE_MAPS_FALLBACK_URI,
            lastUpdated: new Date().toISOString(),
            reviews: [],
        });
        return;
    }
    const nowMs = Date.now();
    const cacheRef = db.collection('googlePlaceCache').doc('main');
    try {
        // Step 1: Check short-lived cache BEFORE any rate-limit transaction
        const cachedSnap = await cacheRef.get();
        const cached = cachedSnap.data();
        if (cached &&
            cached.placeId === placeId &&
            typeof cached.fetchedAtMs === 'number' &&
            nowMs - cached.fetchedAtMs < GOOGLE_CACHE_TTL_MS &&
            cached.payload) {
            res.status(200).json(cached.payload);
            return;
        }
        // Step 2: Cache miss -> rate-limit per IP before calling Places API
        const clientIp = (req.ip || req.socket?.remoteAddress || 'unknown').trim();
        const limitRef = db.collection('rateLimits').doc(`rev-${getClientHash(clientIp)}`);
        let limited = false;
        await db.runTransaction(async (tx) => {
            const snap = await tx.get(limitRef);
            const list = Array.isArray(snap.data()?.timestamps)
                ? snap.data().timestamps.filter((t) => typeof t === 'number' && nowMs - t < REVIEWS_RATE_WINDOW_MS)
                : [];
            if (list.length >= REVIEWS_MAX_PER_MIN) {
                limited = true;
                return;
            }
            tx.set(limitRef, {
                timestamps: [...list, nowMs],
                updatedAt: firestore_1.Timestamp.fromMillis(nowMs),
                expiresAt: firestore_1.Timestamp.fromMillis(nowMs + RATE_LIMIT_TTL_MS),
            }, { merge: true });
        });
        if (limited) {
            res.status(429).json({ error: 'Rate limit exceeded' });
            return;
        }
        // Step 3: Acquire single-flight refresh lock so concurrent cache misses make one Places call
        const gotLock = await acquireRefreshLock(nowMs);
        if (!gotLock) {
            await new Promise((r) => setTimeout(r, 900));
            const retrySnap = await cacheRef.get();
            const retryCached = retrySnap.data();
            if (retryCached?.payload) {
                res.status(200).json(retryCached.payload);
                return;
            }
            res.status(200).json({
                configured: false,
                placeId,
                attribution: 'Reviews powered by Google',
                rating: null,
                userRatingCount: 0,
                googleMapsUri: GOOGLE_MAPS_FALLBACK_URI,
                lastUpdated: new Date().toISOString(),
                reviews: [],
            });
            return;
        }
        try {
            const payload = await fetchFreshGooglePlaceData(placeId, apiKey);
            await cacheRef.set({
                placeId,
                fetchedAtMs: nowMs,
                expiresAt: firestore_1.Timestamp.fromMillis(nowMs + GOOGLE_CACHE_TTL_MS),
                updatedAt: firestore_1.FieldValue.serverTimestamp(),
                payload,
            });
            res.status(200).json(payload);
        }
        finally {
            await releaseRefreshLock();
        }
    }
    catch (err) {
        console.error('getGoogleReviews error:', err);
        res.status(200).json({
            configured: false,
            placeId,
            attribution: 'Reviews powered by Google',
            rating: null,
            userRatingCount: 0,
            googleMapsUri: GOOGLE_MAPS_FALLBACK_URI,
            lastUpdated: new Date().toISOString(),
            reviews: [],
        });
    }
});
//# sourceMappingURL=index.js.map