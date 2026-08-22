// One-time setup: registers the facet.configurator and facet.tryon metafield
// definitions on Product via the Admin GraphQL API, so they show up as a
// structured JSON editor in the Shopify admin instead of a raw metafield box.
//
// Usage:
//   SHOPIFY_STORE_DOMAIN=your-store.myshopify.com \
//   SHOPIFY_ADMIN_API_TOKEN=shpat_xxx \
//   node scripts/create-metafield-definitions.mjs

const STORE_DOMAIN = process.env.SHOPIFY_STORE_DOMAIN;
const ADMIN_TOKEN = process.env.SHOPIFY_ADMIN_API_TOKEN;
const API_VERSION = '2025-01';

if (!STORE_DOMAIN || !ADMIN_TOKEN) {
  console.error('Set SHOPIFY_STORE_DOMAIN and SHOPIFY_ADMIN_API_TOKEN before running this script.');
  process.exit(1);
}

const DEFINITIONS = [
  {
    name: 'Facet Configurator',
    namespace: 'facet',
    key: 'configurator',
    description: 'Option -> image/price mapping for the Facet product configurator. See metafields/facet.configurator.schema.json.',
    type: 'json',
    ownerType: 'PRODUCT'
  },
  {
    name: 'Facet Try-On',
    namespace: 'facet',
    key: 'tryon',
    description: 'AI try-on visualizer settings for this product. See metafields/facet.tryon.schema.json.',
    type: 'json',
    ownerType: 'PRODUCT'
  }
];

const MUTATION = `
  mutation CreateMetafieldDefinition($definition: MetafieldDefinitionInput!) {
    metafieldDefinitionCreate(definition: $definition) {
      createdDefinition { id name namespace key }
      userErrors { field message code }
    }
  }
`;

async function createDefinition(definition) {
  const response = await fetch(`https://${STORE_DOMAIN}/admin/api/${API_VERSION}/graphql.json`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Shopify-Access-Token': ADMIN_TOKEN
    },
    body: JSON.stringify({ query: MUTATION, variables: { definition } })
  });

  const body = await response.json();
  const result = body.data && body.data.metafieldDefinitionCreate;
  const errors = (result && result.userErrors) || [];

  // TAKEN_ALREADY means the definition already exists — safe to re-run this
  // script after adding a new definition to the DEFINITIONS array above.
  const realErrors = errors.filter((e) => e.code !== 'TAKEN');
  if (realErrors.length) {
    console.error(`Failed: ${definition.namespace}.${definition.key}`, realErrors);
    return false;
  }
  if (errors.length && !realErrors.length) {
    console.log(`Already exists: ${definition.namespace}.${definition.key}`);
    return true;
  }
  console.log(`Created: ${definition.namespace}.${definition.key}`);
  return true;
}

for (const definition of DEFINITIONS) {
  await createDefinition(definition);
}
