export interface InstagramShowcasePost {
  id: string;
  imageUrl: string;
  alt: string;
  altMl: string;
  caption: string;
  captionMl: string;
  postUrl: string;
  mediaType: 'post' | 'reel';
  credit: string;
}

export interface FarmPhotoSlot {
  id: string;
  src: string;
  alt: string;
  altMl: string;
  caption: string;
  captionMl: string;
  replaceTarget: string;
}

/**
 * Subtle farm backdrop placed behind the Hero headline.
 */
export const HERO_FARM_PHOTO = {
  src: '/assets/instagram/hero-farm-1200.webp',
  alt: 'Midhula Farm Hut ornamental fish farm ponds and breeding room in Nooluvally, Thrissur',
  replaceTarget: 'public/assets/instagram/hero-farm-{400,800,1200}.webp',
} as const;

/**
 * Midhula Farm Hut photo gallery (4 verified farm photos, cropped 4:5 subject-centered).
 * Ordered with the Koi guppy breeding pair as the lead image and the showcase collage in a supporting role.
 * Each path resolves to 400w / 800w / 1200w WebP files under public/assets/instagram/.
 */
export const OUR_FARM_PHOTOS: FarmPhotoSlot[] = [
  {
    id: 'farm-koi-guppy-pair',
    src: '/assets/instagram/our-farm-03-800.webp',
    alt: 'Pair of bright red Koi guppies photographed on a green leaf at Midhula Farm Hut',
    altMl: 'Midhula Farm Hut-ലെ ചുവന്ന കോയി ഗപ്പി ജോഡി',
    caption: 'Bright red Koi guppy breeding pair',
    captionMl: 'ചുവന്ന കോയി ഗപ്പി ബ്രീഡിംഗ് ജോഡി',
    replaceTarget: 'public/assets/instagram/our-farm-03-{400,800,1200}.webp',
  },
  {
    id: 'farm-mosaic-guppies',
    src: '/assets/instagram/our-farm-01-800.webp',
    alt: 'Vibrant mosaic and cobra guppies raised at Midhula Farm Hut in Nooluvally, Thrissur',
    altMl: 'തൃശ്ശൂർ നൂലുവള്ളിയിലെ Midhula Farm Hut-ൽ വളർത്തിയ മോസൈക്, കോബ്ര ഗപ്പികൾ',
    caption: 'Mosaic & cobra guppies from our tanks',
    captionMl: 'ഞങ്ങളുടെ ടാങ്കുകളിൽ നിന്നുള്ള മോസൈക് & കോബ്ര ഗപ്പികൾ',
    replaceTarget: 'public/assets/instagram/our-farm-01-{400,800,1200}.webp',
  },
  {
    id: 'farm-dumbo-guppy',
    src: '/assets/instagram/our-farm-04-800.webp',
    alt: 'Close-up of a Dumbo Mosaic guppy showing iridescent blue body and patterned tail at Midhula Farm Hut',
    altMl: 'Midhula Farm Hut-ലെ ഡംബോ മോസൈക് ഗപ്പിയുടെ ക്ലോസ്-അപ്പ് ദൃശ്യം',
    caption: 'Dumbo Mosaic guppy close-up',
    captionMl: 'ഡംബോ മോസൈക് ഗപ്പി ക്ലോസ്-അപ്പ്',
    replaceTarget: 'public/assets/instagram/our-farm-04-{400,800,1200}.webp',
  },
  {
    id: 'farm-showcase-collage',
    src: '/assets/instagram/our-farm-02-800.webp',
    alt: 'Midhula Farm Hut ornamental and farm-raised fish showcase from Nooluvally, Thrissur',
    altMl: 'തൃശ്ശൂർ നൂലുവള്ളിയിലെ Midhula Farm Hut അലങ്കാര മത്സ്യ ശേഖരം',
    caption: 'Midhula Farm Hut ornamental showcase',
    captionMl: 'Midhula Farm Hut അലങ്കാര മത്സ്യ ശേഖരം',
    replaceTarget: 'public/assets/instagram/our-farm-02-{400,800,1200}.webp',
  },
];

/**
 * Verified @midhula_farm_hut Instagram posts & reels.
 * Kept empty until verified original post/reel URLs and images are supplied
 * (InstagramSection stays hidden with zero placeholders when empty).
 */
export const INSTAGRAM_POSTS: InstagramShowcasePost[] = [];
