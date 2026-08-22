/**
 * Placeholder Module 2 provider — echoes the customer's uploaded photo back
 * unmodified. This lets the whole request/response contract (signature
 * verification, upload size limits, rate limiting, frontend modal, error
 * states) be built and tested end-to-end before a real vendor is chosen.
 *
 * Swap in a real provider by implementing the same `composite(request)`
 * signature in a sibling file and pointing FACET_TRYON_PROVIDER at it (see
 * ../index.mjs) — e.g. an inpainting/image-edit call to Replicate, fal.ai,
 * or OpenAI's image edit endpoint, sending `request.photoDataUrl` plus a
 * mask/prompt derived from `request.photoType` and the configured piece.
 */
export async function composite(request) {
  return {
    dataUrl: request.photoDataUrl,
    provider: 'stub'
  };
}
