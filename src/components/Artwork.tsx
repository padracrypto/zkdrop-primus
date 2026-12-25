'use client';
import { useState } from 'react';
import { readLocalArt } from '@/lib/artClient';

/** Published art, else this browser's saved copy, else a placeholder derived from the address. */
export default function Artwork({ address, name, version = 0 }: { address?: string; name: string; version?: number }) {
  const src = address ? `/api/art/${address.toLowerCase()}?v=${version}` : null;
  const [failed, setFailed] = useState<string | null>(null);

  if (src && failed !== src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <div className="art"><img src={src} alt={`${name} artwork`} onError={() => setFailed(src)} /></div>;
  }
  const local = address ? readLocalArt(address) : null;
  if (local) {
    return (
      <div className="art">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={local} alt={`${name} artwork`} />
        <span className="art-note">Only visible in this browser</span>
      </div>
    );
  }
  const hue = address ? parseInt(address.slice(2, 6), 16) % 360 : 45;
  return (
    <div
      className="art art-empty"
      role="img"
      aria-label={`${name}: no artwork`}
      style={{ background: `linear-gradient(140deg, hsl(${hue} 45% 24%), hsl(${(hue + 70) % 360} 40% 11%))` }}
    >
      <span aria-hidden>{name.trim().slice(0, 2).toUpperCase() || 'zk'}</span>
    </div>
  );
}
