// One-off Liquid syntax/logic check using liquidjs (a non-Shopify Liquid
// engine) with minimal stubs for Shopify-only filters/tags. This can't fully
// substitute for Shopify CLI theme dev, but it catches template syntax
// errors and lets us confirm the default-combination/price/purchasability
// resolution logic actually produces the right values. Not part of the
// shipped extension; dev-only, run manually.
import { Liquid } from 'liquidjs';
import { readFileSync } from 'node:fs';

const engine = new Liquid();

engine.registerFilter('money', (cents) => `$${(cents / 100).toFixed(2)}`);
engine.registerFilter('image_url', (url) => url || '');
engine.registerFilter('stylesheet_tag', (url) => `<link rel="stylesheet" href="${url}">`);
engine.registerFilter('asset_url', (path) => `/assets/${path}`);
engine.registerFilter('json', (value) => JSON.stringify(value));
engine.registerFilter('t', () => undefined); // no translation catalog in this harness; `| default: '...'` supplies the copy

// Shopify strips {% schema %}...{% endschema %} before Liquid ever parses
// the file (it's metadata, not a real tag) — replicate that here.
const template = readFileSync('extensions/facet-configurator/blocks/configurator.liquid', 'utf8')
  .replace(/{%-?\s*schema\s*-?%}[\s\S]*?{%-?\s*endschema\s*-?%}/, '');
const facetConfig = JSON.parse(readFileSync('metafields/examples/solitaire-ring.json', 'utf8'));

const reordered = { ...facetConfig, combinations: [...facetConfig.combinations].reverse() };
const unavailableDefault = {
  ...facetConfig,
  options: facetConfig.options.map((o) => o.key === 'metal'
    ? { ...o, values: o.values.map((v) => ({ ...v, default: v.value === 'platinum' })) }
    : o),
  combinations: facetConfig.combinations // platinum/1.0/round exists with variant_id + price_override
};

const scenarios = {
  'default (white_gold/0.5/round)': facetConfig,
  'reversed combinations array (regression check for the combinations.first bug)': reordered,
  'no combinations at all (enabled but empty)': { ...facetConfig, combinations: [] },
  'default value has a price_override combo (platinum default)': unavailableDefault
};

for (const [name, config] of Object.entries(scenarios)) {
  console.log(`\n=== Scenario: ${name} ===`);
  try {
    const html = await engine.parseAndRender(template, {
      product: {
        id: 999,
        title: 'Solitaire Ring',
        featured_image: '/fallback.jpg',
        metafields: { facet: { configurator: { value: config }, tryon: { value: { enabled: true, photo_type: 'hand', compositing_endpoint: '/apps/facet/tryon' } } } }
      },
      routes: { cart_add_url: '/cart/add' },
      block: { id: 'block123', shopify_attributes: '' }
    });
    const priceMatch = html.match(/facet-configurator__price[^>]*>\s*([^<]+)/);
    const imgMatch = html.match(/src="([^"]+\.(?:jpg|svg))"/);
    const disabledOnAddToCart = /data-facet-add-to-cart[^>]*disabled/.test(html);
    const hiddenOnEnquire = /data-facet-enquire-link[^>]*hidden/.test(html);
    console.log('rendered length:', html.length);
    console.log('price shown:', priceMatch && priceMatch[1].trim());
    console.log('initial image src:', imgMatch && imgMatch[1]);
    console.log('add-to-cart disabled:', disabledOnAddToCart);
    console.log('enquire link hidden:', hiddenOnEnquire);
  } catch (err) {
    console.error('RENDER ERROR:', err.message);
  }
}
