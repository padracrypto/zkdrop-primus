'use client';
import { useCallback, useEffect, useState } from 'react';
import type { ArtStorage } from '@/lib/art';
import { errorMessage, factoryAddress } from '@/lib/chain';
import { byClaims, loadDrops, withSupply, type Row } from '@/lib/dropList';

type Listing = { storage: ArtStorage | null; unlisted: Set<string> | null };

async function loadListing(): Promise<Listing> {
  const res = await fetch('/api/listing', { cache: 'no-store' });
  if (!res.ok) throw new Error('Listing unavailable');
  const body: { storage: ArtStorage; unlisted: string[] | null } = await res.json();
  return { storage: body.storage, unlisted: body.unlisted && new Set(body.unlisted) };
}

/** All drops (or one creator's), sorted by claims, plus which ones are hidden from the feed. */
export function useDrops(creator?: string) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [listing, setListing] = useState<Listing>({ storage: null, unlisted: null });
  const [missing, setMissing] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!factoryAddress) return;
    let current = true;
    setRows(null);
    setError('');
    (async () => {
      const [drops, prefs] = await Promise.allSettled([
        loadDrops().then(async ({ drops, missing }) => {
          const mine = creator ? drops.filter((d) => d.creator.toLowerCase() === creator.toLowerCase()) : drops;
          return { rows: (await withSupply(mine)).sort(byClaims), missing };
        }),
        loadListing(),
      ]);
      if (!current) return;
      if (prefs.status === 'fulfilled') setListing(prefs.value);
      if (drops.status === 'rejected') return setError(errorMessage(drops.reason));
      setMissing(drops.value.missing);
      setRows(drops.value.rows);
    })();
    return () => {
      current = false;
    };
  }, [creator]);

  const isUnlisted = useCallback((drop: string) => listing.unlisted?.has(drop.toLowerCase()) ?? false, [listing]);

  const setListed = useCallback((drop: string, listed: boolean) => {
    setListing((prev) => {
      const unlisted = new Set(prev.unlisted);
      if (listed) unlisted.delete(drop.toLowerCase());
      else unlisted.add(drop.toLowerCase());
      return { ...prev, unlisted };
    });
  }, []);

  const listingFailed = rows !== null && listing.unlisted === null;

  return { rows, error, missing, listingFailed, storage: listing.storage, isUnlisted, setListed };
}
