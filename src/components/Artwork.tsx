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
  return <Placeholder address={address} name={name} />;
}

/** Quarter circles and triangles on a 4×4 grid, chosen by the address so each drop looks distinct. */
function Placeholder({ address, name }: { address?: string; name: string }) {
  const seed = address?.slice(2).toLowerCase() || '5a3c9e17b4d2860f';
  const nibble = (i: number) => parseInt(seed[i % seed.length], 16) || 0;
  const hue = address ? parseInt(seed.slice(0, 4), 16) % 360 : 45;
  const shapes = ['M0 0H25A25 25 0 0 1 0 25Z', 'M0 0H25L0 25Z', 'M0 12.5a12.5 12.5 0 0 1 25 0Z'];
  return (
    <div className="art" role="img" aria-label={`${name}: no artwork`}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" aria-hidden>
        <rect width="100" height="100" fill={`hsl(${hue} 30% 12%)`} />
        {Array.from({ length: 16 }, (_, i) => {
          const n = nibble(i + 4);
          return (
            <path
              key={i}
              d={shapes[n % shapes.length]}
              transform={`translate(${(i % 4) * 25} ${Math.floor(i / 4) * 25}) rotate(${(nibble(i + 20) % 4) * 90} 12.5 12.5)`}
              fill={`hsl(${(hue + (n % 3) * 28) % 360} 45% 55%)`}
              opacity={0.1 + (n % 4) * 0.06}
            />
          );
        })}
      </svg>
    </div>
  );
}
