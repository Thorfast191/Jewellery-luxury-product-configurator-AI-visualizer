import { composite as stubComposite } from './providers/stub.mjs';

const PROVIDERS = {
  stub: stubComposite
  // Add real providers here as they're built, e.g.:
  // fal: (await import('./providers/fal.mjs')).composite,
};

/**
 * Single seam between the HTTP layer and whatever actually generates the
 * try-on image. Selected by FACET_TRYON_PROVIDER so swapping vendors is a
 * one-line env change, not a code change in server/index.mjs.
 */
export function compositeTryOn(request) {
  const providerName = process.env.FACET_TRYON_PROVIDER || 'stub';
  const provider = PROVIDERS[providerName];
  if (!provider) {
    throw new Error(`Unknown FACET_TRYON_PROVIDER "${providerName}"`);
  }
  return provider(request);
}
