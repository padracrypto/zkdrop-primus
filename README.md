# zkdrop-primus

Gated NFT launchpad on BNB Smart Chain (chainId 56) using Primus Labs zkTLS. MVP, **not audited**.

## Live deployment

- App: https://zkdrop-brown.vercel.app
- Demo drop: https://zkdrop-brown.vercel.app/drop/0 (`padra`, `FALLBACK DEMO`), contract `0xd06cECcAB75C10B5a24985B7174fd8Cf4F970cC8`
- `LaunchpadFactory` on BSC mainnet (chain 56): `0x64F04594380e4A4EC7BD954EaED7e5F3cD542F23`, verified on BscScan
- Factory deploy tx: `0x91df36c05192347806dd4c718f11e7d3b23d0df09517e494db2acf8e8de0fe68`

## Status

| Task | State |
| --- | --- |
| X account ownership | Blocked: not calibrated, so drops cannot be created |
| Bybit spot volume | Blocked: not calibrated, so drops cannot be created |
| Google Account Ownership | Calibrated (Account Ownership template `77a68f69-69bc-4247-a44e-b503c6379769`); rule configured in catalog, older demo-only drops remain `FALLBACK DEMO` |
| Demo (no gate) | Simulated claim only; can never mint on-chain |

Live X and Bybit gating is blocked by an external Primus calibration error (`00013`). The UI labels demo drops `OPEN DEMO`, Google drops created while it was demo-only `FALLBACK DEMO`, and drops that do not match a calibrated rule `UNVERIFIED`.

## Artwork

The contracts store no image and set no `tokenURI`, so artwork is hosted by the app: it shows in zkDrop, not in wallets or marketplaces. Only the drop's creator can set it, by signing a message the server checks against the factory.

- Vercel: create a **public** Blob store and connect it to the project (sets `BLOB_READ_WRITE_TOKEN`), then redeploy. Without it, uploads stay in the creator's browser only.
- Local or self-hosted: images are saved to `./.data/art`.
- Creators can add or replace artwork later under **Manage artwork** on the drop page.

## Public listing and creator pages

- The Drops feed shows public drops, most claimed first (ties: newest). `/creator/<address>` and `/my-drops` show all of an address's drops.
- Hiding a drop needs a signature from its creator. It is a display preference, not privacy: the drop stays on-chain, opens by direct link and appears on the creator page.
- Preferences live in the artwork store (Vercel Blob, or `./.data/unlisted`). A drop with no record is public, so without storage every drop is listed.
- The browser reads every factory drop to sort them. That suits a small factory; thousands of drops would need an indexer.

## Run locally

```bash
npm install
cp .env.example .env.local   # fill in Primus credentials
npm run dev
```

Proofs require the Primus browser extension.

## Contracts

```bash
cd contracts
git clone --depth 1 --branch v1.9.7 https://github.com/foundry-rs/forge-std lib/forge-std
git clone --depth 1 --branch v5.1.0 https://github.com/OpenZeppelin/openzeppelin-contracts lib/openzeppelin-contracts
forge test
```

The tests use a mock verifier that mirrors the upstream signature check. They do not exercise the deployed Primus contract or a real proof.

## Calibration (required once per live task)

The on-chain rule pins the exact request URL, method, body, response paths and conditions of a proof. These cannot be read from a template ID, so copy them from a real proof.

1. Start the app with Primus credentials set and open `/create`.
2. Expand **Calibrate tasks (developers)**, open **Calibration (developer)** under the task, and run a proof.
3. X: in `src/config/taskCatalog.ts`, set `rule: ownershipRule({ ... })` with the printed JSON, after deleting its `data` line.
4. Google: set `rule: googleRule({ ... })` the same way, after deleting its `data` line.
5. Bybit: use the printed `keyName` to run again with a condition and a distinctive threshold you pass, such as `1.2345`. Set `rule: thresholdRule({ ... }, { conditionField: '<keyName>', threshold: '1.2345' })`.
6. Bybit: run once with a threshold you **fail**, and confirm that `data` differs from the passing run. If it is identical, do not ship the task.

The helpers stop the build if the response path or timestamp format is not what the app expects.

Also confirm:

- `timestamp` is in milliseconds (13 digits). The contract assumes this and rejects every mint otherwise.
- The URL and body contain nothing that changes between users or requests (timestamps, signatures). If they do, exact matching cannot work.
- For X and Google, `data` contains only the account identifier. It is used to allow one mint per account, so changing fields would weaken that.

## Deploy

### Before mainnet

- [ ] Compare `contracts/src/IPrimusVerifier.sol` with [IPrimusZKTLS.sol](https://github.com/primus-labs/zktls-contracts/blob/main/src/IPrimusZKTLS.sol).
- [ ] Confirm the BNB Chain verifier address in the [Primus on-chain docs](https://docs.primuslabs.xyz/enterprise/onchain-interaction/overview/) and on BscScan. No address is hardcoded here.
- [ ] Complete calibration and make one real mint on BSC testnet with `PRIMUS_VERIFIER_BNB_TESTNET` set (the app is wired to mainnet, so change the chain in `src/lib/chain.ts` for this).
- [ ] Get the contracts reviewed.

### Factory

```bash
cd contracts
export PRIMUS_VERIFIER_BNB_MAINNET=0x...   # the address you confirmed
forge script script/Deploy.s.sol --rpc-url https://bsc-dataseed.bnbchain.org --account <keystore> --broadcast
```

### Vercel

Import the repo (framework: Next.js, root directory: repo root) and set the variables from `.env.example`, except the `PRIMUS_VERIFIER_*` ones. `NEXT_PUBLIC_*` values are baked in at build time, so redeploy after changing them.

## What the contract enforces

The Primus verifier only checks the attestor's signature. `GatedDrop` additionally requires:

- the proof was issued to the minting wallet;
- it is at most 10 minutes old;
- URL, method, body, response paths, conditions (and for thresholds, the passing result) match the drop's `ruleHash`;
- one mint per wallet, no attestation reuse, and for ownership tasks one mint per proven account.

## Known limits

- **Threshold drops are per wallet, not per exchange account.** One qualifying Bybit account can prove for many wallets, one mint each.
- The attestation does not include the template ID, so any proof matching the rule is accepted, whichever template produced it.
- `/api/primus/sign` has no authentication. It allows 10 requests per minute per IP, counted separately by each server instance, so it slows abuse of your Primus quota but does not cap it.
- The verifier is owned by Primus: its attestor set and any upgrades are a trust assumption, and each factory's verifier address is fixed.
- Drop creation is permissionless, so drop names are untrusted.
- Identity and attestation data passed to `mint` is public on-chain (for example the X screen name).
- `npm audit` reports advisories, several in the Primus SDK's dependencies. Review before launch.
