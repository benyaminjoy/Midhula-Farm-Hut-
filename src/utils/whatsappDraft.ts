import { siteConfig } from '../config/siteConfig';
import type { CartItem } from '../types';
import { normalizeWhatsAppDigits } from './catalogData';
import {
  cleanPrintableText,
  countGraphemes,
  safeEncodeURIComponent,
  truncateGraphemes,
} from './textSafe';

export const MAX_WHATSAPP_CHARS = 1500;

export function sanitizeWhatsAppText(raw: string, maxChars = MAX_WHATSAPP_CHARS): string {
  const cleaned = cleanPrintableText(raw);
  if (countGraphemes(cleaned) <= maxChars) return cleaned;
  const budget = Math.max(1, maxChars - 3);
  return `${truncateGraphemes(cleaned, budget).trimEnd()}...`;
}

export function buildWhatsAppUrl(message?: string, rawPhoneNumber?: string): string {
  const intlNumber = normalizeWhatsAppDigits(rawPhoneNumber);
  const base = `https://wa.me/${intlNumber}`;
  const text = sanitizeWhatsAppText(message ?? siteConfig.whatsapp.defaultMessage);
  if (!text) return base;
  return `${base}?text=${safeEncodeURIComponent(text)}`;
}

export interface CartDraftPayload {
  fullMessage: string;
  whatsappMessage: string;
  oversized: boolean;
  includedItemCount: number;
  totalItemCount: number;
}

export function formatCartItemLine(item: CartItem, index: number): string {
  const cleanName = cleanPrintableText(item.name);
  const pricePart = typeof item.price === 'number' ? ` (₹${item.price} each)` : '';
  const cleanNote = cleanPrintableText(item.note);
  const notePart = cleanNote ? ` — Note: ${cleanNote}` : '';
  return `${index + 1}. ${cleanName} × ${item.quantity}${pricePart}${notePart}`;
}

export function buildCartDraftPayload(params: {
  items: CartItem[];
  subtotal: number | null;
  customerName: string;
  cityPin: string;
  generalNote: string;
}): CartDraftPayload {
  const { items, subtotal } = params;
  const header = `Hi ${siteConfig.business.name}, I'd like to enquire about the following varieties:`;
  const itemLines = items.map((item, idx) => formatCartItemLine(item, idx));
  const tailLines: string[] = [];

  if (subtotal !== null) {
    tailLines.push('', `Estimated item subtotal: ₹${subtotal.toLocaleString('en-IN')} (subject to live stock confirmation)`);
  }
  const cleanName = truncateGraphemes(cleanPrintableText(params.customerName), 80);
  const cleanCity = truncateGraphemes(cleanPrintableText(params.cityPin), 80);
  const cleanNote = truncateGraphemes(cleanPrintableText(params.generalNote), 300);
  if (cleanName) tailLines.push(`Name: ${cleanName}`);
  if (cleanCity) tailLines.push(`City / PIN code: ${cleanCity}`);
  if (cleanNote) tailLines.push(`Additional note: ${cleanNote}`);
  tailLines.push('', 'Please confirm current stock, final pricing, and delivery options.');

  const fullMessage = cleanPrintableText([header, '', ...itemLines, ...tailLines].join('\n'));
  if (countGraphemes(fullMessage) <= MAX_WHATSAPP_CHARS) {
    return {
      fullMessage,
      whatsappMessage: fullMessage,
      oversized: false,
      includedItemCount: items.length,
      totalItemCount: items.length,
    };
  }

  const totalLines = items.length;
  const shortFooter = [
    '',
    `[Note: Complete enquiry has ${totalLines} varieties. Full list copied via website — please let me paste/share remaining items.]`,
    ...tailLines,
  ].join('\n');

  const prefix = `${header}\n\n`;
  const fixedLen = countGraphemes(prefix) + countGraphemes(shortFooter) + 40;
  const remainingBudget = Math.max(80, MAX_WHATSAPP_CHARS - fixedLen);

  const kept: string[] = [];
  let used = 0;
  for (const line of itemLines) {
    const lineLen = countGraphemes(line) + 1;
    if (used + lineLen > remainingBudget) break;
    kept.push(line);
    used += lineLen;
  }
  const omitted = totalLines - kept.length;
  const omittedNote = omitted > 0 ? `... + ${omitted} more varieties (see full copied enquiry)` : '';
  const shortParts = [header, '', ...kept];
  if (omittedNote) shortParts.push(omittedNote);
  const whatsappMessage = sanitizeWhatsAppText(`${shortParts.join('\n')}${shortFooter}`, MAX_WHATSAPP_CHARS);

  return {
    fullMessage,
    whatsappMessage,
    oversized: true,
    includedItemCount: kept.length,
    totalItemCount: totalLines,
  };
}
