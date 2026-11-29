import Page from "@site-fragment/page";
import { prerender } from "react-dom/static";

/**
 * React outlines any Suspense boundary larger than its `progressiveChunkSize`
 * as a hidden segment that an inline script swaps in later, even when the
 * boundary had resolved before anything was flushed. A published fragment is
 * read without that script by a visitor without JavaScript, and a route whose
 * data sits behind such a boundary would show them only its skeleton, so every
 * resolved boundary is written inline instead.
 */
const inlineEveryBoundary = { progressiveChunkSize: Number.POSITIVE_INFINITY };

export async function renderFragment() {
  const { prelude } = await prerender(<Page />, inlineEveryBoundary);
  return new Response(prelude).text();
}
