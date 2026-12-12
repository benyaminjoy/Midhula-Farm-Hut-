import assert from 'node:assert/strict';
import test from 'node:test';
import type { CartItem } from '../types';
import { countGraphemes, stripLoneSurrogates, truncateGraphemes } from './textSafe';
import { buildCartDraftPayload, buildWhatsAppUrl, MAX_WHATSAPP_CHARS } from './whatsappDraft';

test('F01: 79 ASCII characters + emoji never splits a surrogate pair or throws URIError', () => {
  const rawFish = `${'a'.repeat(79)}🐟`;
  const truncatedFish = truncateGraphemes(rawFish, 80);
  assert.equal(countGraphemes(truncatedFish), 80);
  assert.ok(truncatedFish.endsWith('🐟'), 'full emoji kept intact at limit');

  const rawFamily = `${'b'.repeat(79)}👨‍👩‍👧‍👦`;
  const truncatedFamily = truncateGraphemes(rawFamily, 80);
  assert.equal(countGraphemes(truncatedFamily), 80);
  assert.ok(truncatedFamily.endsWith('👨‍👩‍👧‍👦'), 'ZWJ emoji cluster kept intact');

  // Truncating at 79 drops the whole emoji rather than leaving a lone high surrogate
  const cutBeforeEmoji = truncateGraphemes(rawFish, 79);
  assert.equal(cutBeforeEmoji, 'a'.repeat(79));
  assert.doesNotThrow(() => encodeURIComponent(cutBeforeEmoji));

  // Direct lone surrogates are stripped before encoding
  const malformed = `Hello \uD83D world \uDC1F`;
  assert.doesNotThrow(() => buildWhatsAppUrl(malformed, '+91 8129120437'));
  assert.equal(stripLoneSurrogates(malformed), 'Hello  world ');
});

test('F01: Malayalam text, newlines, ampersands, and special URL characters encode cleanly', () => {
  const trickyName = 'മിഥുല & അക്വേറിയം 🐠\nതൃശ്ശൂർ? #1';
  const url = buildWhatsAppUrl(`Name: ${trickyName}\nQty: 2 & 3`, '+91 8129120437');
  assert.ok(url.startsWith('https://wa.me/918129120437?text='));
  const decoded = decodeURIComponent(url.split('?text=')[1]);
  assert.ok(decoded.includes('മിഥുല & അക്വേറിയം 🐠'));
  assert.ok(decoded.includes('\nQty: 2 & 3'));
});

test('F04: 40-item cart never crashes, marks oversized, preserves all 40 items in fullMessage, and notes truncation in WhatsApp text', () => {
  const items: CartItem[] = Array.from({ length: 40 }, (_, i) => ({
    productId: `prod-${i + 1}`,
    name: `Fancy Variety #${i + 1} Royal Blue & Koi 🐠`,
    category: 'betta',
    image: '',
    price: 250 + i * 10,
    quantity: (i % 4) + 1,
    note: i % 3 === 0 ? '1 ആൺ + 2 പെൺ & extra oxygen' : '',
  }));

  const payload = buildCartDraftPayload({
    items,
    subtotal: 24_500,
    customerName: `${'a'.repeat(79)}🐟`,
    cityPin: 'Thrissur, 680312',
    generalNote: 'Morning bus\nCall & confirm',
  });

  assert.equal(payload.oversized, true);
  assert.equal(payload.totalItemCount, 40);
  assert.ok(payload.includedItemCount > 0 && payload.includedItemCount < 40);

  // Full message must retain every single one of the 40 items
  for (let i = 1; i <= 40; i++) {
    assert.ok(payload.fullMessage.includes(`Fancy Variety #${i} `), `fullMessage must retain item #${i}`);
  }

  // Shortened WhatsApp message must stay within budget and clearly note full list
  assert.ok(countGraphemes(payload.whatsappMessage) <= MAX_WHATSAPP_CHARS);
  assert.ok(payload.whatsappMessage.includes('Complete enquiry has 40 varieties'));

  // URL generation must succeed without URIError
  const url = buildWhatsAppUrl(payload.whatsappMessage, '+91 8129120437');
  assert.ok(url.startsWith('https://wa.me/918129120437?text='));
  assert.doesNotThrow(() => decodeURIComponent(url.split('?text=')[1]));
});
