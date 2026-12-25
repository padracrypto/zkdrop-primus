import { factoryAddress } from '@/lib/chain';

export default function Footer() {
  return (
    <footer className="footer">
      <div className="footer-inner">
        <nav aria-label="Project links">
          {factoryAddress && (
            <a href={`https://bscscan.com/address/${factoryAddress}`} target="_blank" rel="noreferrer">Factory on BscScan ↗</a>
          )}
          <a href="https://github.com/padracrypto/zkdrop-primus" target="_blank" rel="noreferrer">GitHub ↗</a>
        </nav>
        <p>Live X and Bybit gating is blocked by a Primus calibration error (00013).</p>
      </div>
    </footer>
  );
}
