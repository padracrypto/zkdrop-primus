/** Public-feed preference, shared by the browser and the server. */
export const LISTING_SIGNATURE_TTL_MS = 10 * 60_000;

/** What the drop creator signs to show or hide one drop on the Drops feed. */
export const listingMessage = (drop: string, listed: boolean, issuedAt: number) =>
  `zkDrop listing\nChain: 56\nDrop: ${drop.toLowerCase()}\nListed on Drops: ${listed ? 'yes' : 'no'}\nIssued: ${issuedAt}`;
