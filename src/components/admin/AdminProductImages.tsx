import React, { useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ImagePlus, Plus, Trash2, Upload } from 'lucide-react';
import type { CategoryId } from '../../config/siteConfig';
import { sanitizeSlug } from '../../utils/catalogData';
import { ProductImage } from '../ProductImage';

const PRESET_FARM_IMAGES = [
  { label: 'Royal Blue Betta', path: '/assets/images/hero_royal_blue_betta_1795258535903-800.webp' },
  { label: 'Koi Galaxy Betta', path: '/assets/images/farm_koi_betta_1795258537019-800.webp' },
  { label: 'Veil Tail Betta', path: '/assets/images/prod_veil_tail_betta_1795256251047-800.webp' },
  { label: 'Blue Moscow Guppy', path: '/assets/images/prod_blue_moscow_guppy_1795256712556-800.webp' },
  { label: 'Red Cobra Guppy', path: '/assets/images/prod_red_cobra_guppy_1795256269500-800.webp' },
  { label: 'Dumbo Ear Guppy', path: '/assets/images/farm_dumbo_guppy_1795258535786-800.webp' },
  { label: 'Sunburst Platy', path: '/assets/images/cat_platy_1795256271506-800.webp' },
  { label: 'Red Cherry Shrimp', path: '/assets/images/prod_red_cherry_shrimp_1795256252878-800.webp' },
  { label: 'Blue Dream Shrimp', path: '/assets/images/prod_blue_dream_shrimp_1795256273178-800.webp' },
  { label: 'Electric Blue Crayfish', path: '/assets/images/cat_crayfish_1795256815357-800.webp' },
  { label: 'Ornamental Cichlid', path: '/assets/images/cat_cichlid_1795256251300-800.webp' },
  { label: 'Aquarium Supplies', path: '/assets/images/cat_supplies_1795256251503-800.webp' },
];

export interface AdminProductImagesProps {
  images: string[];
  productName: string;
  productSlug: string;
  productId: string;
  category: CategoryId;
  uploadProgress: number | null;
  onImagesChange: React.Dispatch<React.SetStateAction<string[]>>;
  onUploadProgress: (pct: number | null) => void;
  onError: (msg: string | null) => void;
  onUploadImage: (slug: string, file: File, onProgress?: (pct: number) => void) => Promise<string>;
}

const ImageThumbnailGrid: React.FC<{
  images: string[]; productName: string; category: CategoryId;
  onMove: (idx: number, dir: -1 | 1) => void; onRemove: (idx: number) => void;
}> = ({ images, productName, category, onMove, onRemove }) => {
  if (images.length === 0) return null;
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
      {images.map((imgUrl, idx) => (
        <div key={`${imgUrl}-${idx}`} className="relative aspect-square rounded-[8px] overflow-hidden border border-[#1E3330] group bg-[#0A1412]">
          <ProductImage src={imgUrl} alt={`${productName || 'Product'} photo ${idx + 1}`} category={category} width={180} height={180} className="w-full h-full" />
          {idx === 0 && (
            <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-[#0A1412]/90 border border-[#FFA41B]/50 text-[9px] font-semibold uppercase text-[#FFA41B]">Main</span>
          )}
          <div className="absolute top-1 right-1 flex items-center gap-1">
            {idx > 0 && (
              <button type="button" onClick={() => onMove(idx, -1)} aria-label={`Move photo ${idx + 1} left`} className="min-w-[44px] min-h-[44px] rounded-full bg-[#0A1412]/90 text-[#F4EFE6] flex items-center justify-center hover:text-[#FFA41B]">
                <ArrowLeft size={14} />
              </button>
            )}
            {idx < images.length - 1 && (
              <button type="button" onClick={() => onMove(idx, 1)} aria-label={`Move photo ${idx + 1} right`} className="min-w-[44px] min-h-[44px] rounded-full bg-[#0A1412]/90 text-[#F4EFE6] flex items-center justify-center hover:text-[#FFA41B]">
                <ArrowRight size={14} />
              </button>
            )}
            <button type="button" onClick={() => onRemove(idx)} aria-label={`Remove photo ${idx + 1}`} className="min-w-[44px] min-h-[44px] rounded-full bg-[#0A1412]/90 text-[#E0247F] flex items-center justify-center hover:bg-[#E0247F] hover:text-[#F4EFE6]">
              <Trash2 size={14} />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
};

const ImageUploadDropZone: React.FC<{
  fileInputRef: React.RefObject<HTMLInputElement | null>; dragging: boolean;
  uploadProgress: number | null; disabled: boolean;
  onDrag: (active: boolean) => void; onFiles: (files: FileList | null) => void;
}> = ({ fileInputRef, dragging, uploadProgress, disabled, onDrag, onFiles }) => (
  <div
    onDragOver={(e) => { e.preventDefault(); onDrag(true); }}
    onDragLeave={() => onDrag(false)}
    onDrop={(e) => { e.preventDefault(); onDrag(false); onFiles(e.dataTransfer.files); }}
    className={`rounded-[10px] border border-dashed p-4 text-center transition-colors ${dragging ? 'border-[#FFA41B] bg-[#FFA41B]/10' : 'border-[#1E3330] bg-[#0A1412]/70 hover:border-[#FFA41B]/60'}`}
  >
    <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(e) => onFiles(e.target.files)} className="hidden" />
    <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
      <button type="button" disabled={disabled} onClick={() => fileInputRef.current?.click()} className="btn-pill btn-outline !min-h-[44px] !px-4 !text-[12px] disabled:opacity-50">
        <Upload size={14} /><span>{uploadProgress !== null ? `Uploading ${uploadProgress}%...` : 'Upload Fish Photo'}</span>
      </button>
      <span className="text-[12px] text-[#9DB0AA]">or drag &amp; drop JPG / PNG / WebP here (max 8 MB)</span>
    </div>
    {uploadProgress !== null && (
      <div className="mt-3 w-full max-w-xs mx-auto h-1.5 rounded-full bg-[#1E3330] overflow-hidden">
        <div className="h-full bg-[#FFA41B] transition-all duration-150" style={{ width: `${uploadProgress}%` }} />
      </div>
    )}
  </div>
);

export const AdminProductImages: React.FC<AdminProductImagesProps> = (props) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [newUrl, setNewUrl] = useState('');
  const [dragging, setDragging] = useState(false);

  const addImage = (url: string) => {
    const clean = url.trim();
    if (!clean) return;
    if (props.images.length >= 6) return props.onError('Maximum 6 photos per variety.');
    if (!props.images.includes(clean)) props.onImagesChange((p) => [...p, clean]);
    setNewUrl('');
    props.onError(null);
  };

  const moveImage = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= props.images.length) return;
    props.onImagesChange((prev) => {
      const copy = [...prev];
      [copy[idx], copy[nextIdx]] = [copy[nextIdx], copy[idx]];
      return copy;
    });
  };

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    props.onError(null);
    const remaining = 6 - props.images.length;
    if (remaining <= 0) return props.onError('Maximum 6 photos per variety. Remove a photo first to upload a new one.');
    const slug = sanitizeSlug(props.productSlug || props.productName || props.productId || 'variety');
    for (const file of Array.from(files).slice(0, remaining)) {
      try {
        props.onUploadProgress(0);
        const url = await props.onUploadImage(slug, file, props.onUploadProgress);
        props.onImagesChange((p) => (p.length < 6 ? [...p, url] : p));
      } catch (err) {
        props.onError(err instanceof Error ? err.message : 'Failed to upload image.');
        break;
      } finally { props.onUploadProgress(null); }
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div className="rounded-[12px] border border-[#1E3330] bg-[#121F1C]/65 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="label-text !text-[11px] text-[#FFA41B] flex items-center gap-1.5">
          <ImagePlus size={14} aria-hidden="true" />Product Photos ({props.images.length}/6)
        </span>
        <span className="text-[11px] text-[#9DB0AA]">First photo is the main store thumbnail · Auto-resized to WebP/JPEG</span>
      </div>
      <ImageUploadDropZone fileInputRef={fileInputRef} dragging={dragging} uploadProgress={props.uploadProgress} disabled={props.uploadProgress !== null || props.images.length >= 6} onDrag={setDragging} onFiles={(f) => void handleFiles(f)} />
      <ImageThumbnailGrid images={props.images} productName={props.productName} category={props.category} onMove={moveImage} onRemove={(i) => props.onImagesChange((p) => p.filter((_, idx) => idx !== i))} />
      <div className="flex flex-col sm:flex-row gap-2">
        <input type="text" maxLength={500} value={newUrl} onChange={(e) => setNewUrl(e.target.value)} placeholder="Or paste image URL (https://...) or /assets/images/..." className="flex-1 min-h-[44px] px-3 rounded-[8px] border border-[#1E3330] bg-[#0A1412] text-[13px] text-[#F4EFE6] placeholder:text-[#9DB0AA]/65 focus:outline-none focus:border-[#FFA41B]" />
        <button type="button" onClick={() => addImage(newUrl)} className="btn-pill btn-outline !min-h-[44px] !px-4 !text-[12px]"><Plus size={14} /><span>Add URL</span></button>
      </div>
      <div className="flex flex-wrap gap-1.5 pt-1">
        {PRESET_FARM_IMAGES.map((preset) => (
          <button key={preset.path} type="button" onClick={() => addImage(preset.path)} className="min-h-[44px] px-3 rounded-full border border-[#1E3330] bg-[#0A1412] text-[11px] text-[#9DB0AA] hover:border-[#FFA41B] hover:text-[#FFA41B] transition-colors">
            + {preset.label}
          </button>
        ))}
      </div>
    </div>
  );
};
