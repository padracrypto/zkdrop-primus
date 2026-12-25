import { createPublicClient, createWalletClient, custom, http, isAddress, parseAbi, type Address, type EIP1193Provider } from 'viem';
import { bsc } from 'viem/chains';

export const publicClient = createPublicClient({
  chain: bsc,
  transport: http(process.env.NEXT_PUBLIC_BSC_RPC_URL || 'https://bsc-dataseed.bnbchain.org'),
});

const rawFactory = process.env.NEXT_PUBLIC_FACTORY_ADDRESS ?? '';
export const factoryAddress: Address | null = isAddress(rawFactory) ? rawFactory : null;

export const getProvider = () =>
  typeof window === 'undefined' ? undefined : (window as unknown as { ethereum?: EIP1193Provider }).ethereum;

const DISCONNECTED_KEY = 'zkdrop:disconnected';
let disconnected: boolean | null = null;

/** Wallets have no standard disconnect, so the app also remembers the choice itself. */
export function isDisconnected() {
  if (disconnected === null) {
    try {
      disconnected = localStorage.getItem(DISCONNECTED_KEY) === '1';
    } catch {
      disconnected = false;
    }
  }
  return disconnected;
}

function setDisconnected(value: boolean) {
  disconnected = value;
  try {
    if (value) localStorage.setItem(DISCONNECTED_KEY, '1');
    else localStorage.removeItem(DISCONNECTED_KEY);
  } catch {}
}

async function openWallet() {
  const provider = getProvider();
  if (!provider) throw new Error('No browser wallet found.');
  const wallet = createWalletClient({ chain: bsc, transport: custom(provider) });
  const [account] = await wallet.requestAddresses();
  setDisconnected(false);
  try {
    await wallet.switchChain({ id: bsc.id });
  } catch (e) {
    // A rejected or already-open request must not trigger a second prompt.
    const { code } = e as { code?: number };
    if (code === 4001 || code === -32002) throw e;
    await wallet.addChain({ chain: bsc });
    await wallet.switchChain({ id: bsc.id });
  }
  return { wallet, account };
}

let pending: ReturnType<typeof openWallet> | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

export const isConnecting = () => pending !== null;
export function subscribeConnecting(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Concurrent callers share one request, so the wallet is never prompted twice. */
export function connectWallet() {
  if (!pending) {
    pending = openWallet().finally(() => {
      pending = null;
      notify();
    });
    notify();
  }
  return pending;
}

export async function disconnectWallet() {
  setDisconnected(true);
  notify();
  try {
    // Not every wallet supports revoking; the flag above already hides the account here.
    await getProvider()?.request({ method: 'wallet_revokePermissions', params: [{ eth_accounts: {} }] });
  } catch {}
}

export function errorMessage(e: unknown): string {
  const x = e as { code?: number; shortMessage?: string; message?: string; details?: string };
  if (x.code === -32002 || /already (processing|pending)/i.test(`${x.message} ${x.details}`)) {
    return 'A wallet request is already open. Finish it in your wallet, then try again.';
  }
  return x.shortMessage ?? x.message ?? JSON.stringify(e);
}

export const factoryAbi = parseAbi([
  'struct DropInfo { address drop; address creator; string name; string taskId; string threshold; bytes32 ruleHash; uint256 maxSupply; uint256 mintPrice; }',
  'function createDrop(string name, string symbol, string taskId, string threshold, uint256 maxSupply, uint256 mintPrice, bytes32 ruleHash, bool bindData) returns (uint256 id, address drop)',
  'function dropCount() view returns (uint256)',
  'function getDrop(uint256 id) view returns (DropInfo)',
  'event DropCreated(uint256 indexed id, address indexed drop, address indexed creator, bytes32 ruleHash)',
]);

/** A just-mined drop can lag on a load-balanced RPC, so retry briefly. */
export async function readNewDrop(id: bigint) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await publicClient.readContract({ address: factoryAddress!, abi: factoryAbi, functionName: 'getDrop', args: [id] });
    } catch (e) {
      if (attempt === 3) throw e;
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
}

export const dropAbi = parseAbi([
  'struct AttNetworkRequest { string url; string header; string method; string body; }',
  'struct AttNetworkResponseResolve { string keyName; string parseType; string parsePath; }',
  'struct Attestor { address attestorAddr; string url; }',
  'struct Attestation { address recipient; AttNetworkRequest request; AttNetworkResponseResolve[] reponseResolve; string data; string attConditions; uint64 timestamp; string additionParams; Attestor[] attestors; bytes[] signatures; }',
  'function mint(Attestation a) payable returns (uint256)',
  'function totalSupply() view returns (uint256)',
  'error SoldOut()',
  'error WrongPrice()',
  'error AlreadyMinted()',
  'error NotRecipient()',
  'error StaleAttestation()',
  'error RuleMismatch()',
  'error AttestationUsed()',
  'error IdentityUsed()',
]);
