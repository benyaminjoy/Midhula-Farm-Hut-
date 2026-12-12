# How to Prepare Betta Photos (`public/assets/betta/`)

Replace the studio placeholder layers in `public/assets/betta/male/` with photos of your own Midhula Farm Hut royal-blue halfmoon male betta.

## 1. Photography Setup
- Use a small clean photo tank with a plain matte black or matte dark-grey backdrop, soft diffused overhead lighting, and no flash reflection on the glass.
- Shoot side-profile photos at eye level with the fish swimming **facing RIGHT** (head on the right, tail on the left). If a great shot faces left, flip it horizontally before cutting.
- Capture the male betta with fins spread (a brief mirror flare works well).

## 2. Background Removal & Slicing
- Remove the background cleanly with soft natural edges (1–2 px feather, zero white or black halo).
- Export the fish as **transparent WebP (lossy quality 85 with alpha)** split into these exact layers:

| File | What to include | Overlap tip |
| :--- | :--- | :--- |
| `body.webp` | Head + torso only (no outer fins). Long side ~1600 px | Softly feather where fins attach |
| `caudal.webp` | Full spread tail fin, attached at its right root edge | Keep 8–12 px overlap into the tail peduncle |
| `dorsal.webp` | Top fin along the back | Keep 8–12 px overlap into the upper back |
| `anal.webp` | Bottom long fin | Keep 8–12 px overlap into the belly edge |
| `pelvic.webp` | Single ventral fin under the chest (mirrored in code for the far fin) | Keep root at top edge |
| `pectoral.webp` | Translucent side fin near the gill | Soft feathered circular/fan edge |
| `eye.webp` | Optional close-up of the eye with specular highlight | Soft circular feather |

Also update `public/assets/betta-still-1200.webp` and `public/assets/betta-still-600.webp` (single male still image) for reduced-motion and fallback displays.

## 3. Resolution Sub-Folders
Provide all three tiers so mobile and slow connections load instantly and desktop stays crisp:
- **High** (`male/*.webp`): `body.webp` long side `1600 px`, fins proportional.
- **Medium** (`male/1024/*.webp`): `body.webp` long side `1024 px`, fins proportional.
- **Low** (`male/512/*.webp`): `body.webp` long side `512 px`, fins max `256 px`.
