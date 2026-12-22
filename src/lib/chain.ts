import { createPublicClient, createWalletClient, custom, http, isAddress, parseAbi, type Address, type EIP1193Provider } from 'viem';
import { bsc } from 'viem/chains';

export const publicClient = createPublicClient({
  chain: bsc,
  transport: http(process.env.NEXT_PUBLIC_BSC_RPC_URL || 'https://bsc-dataseed.bnbchain.org'),
});

const rawFactory = process.env.NEXT_PUBLIC_FACTORY_ADDRESS ?? '';
export const factoryAddress: Address | null = isAddress(rawFactory) ? rawFactory : null;

export async function connectWallet() {
  const provider = (window as unknown as { ethereum?: EIP1193Provider }).ethereum;
  if (!provider) throw new Error('No browser wallet found.');
  const wallet = createWalletClient({ chain: bsc, transport: custom(provider) });
  const [account] = await wallet.requestAddresses();
  try {
    await wallet.switchChain({ id: bsc.id });
  } catch {
    await wallet.addChain({ chain: bsc });
    await wallet.switchChain({ id: bsc.id });
  }
  return { wallet, account };
}

export const factoryAbi = parseAbi([
  'struct DropInfo { address drop; address creator; string name; string taskId; string threshold; bytes32 ruleHash; uint256 maxSupply; uint256 mintPrice; }',
  'function createDrop(string name, string symbol, string taskId, string threshold, uint256 maxSupply, uint256 mintPrice, bytes32 ruleHash, bool bindData) returns (uint256 id, address drop)',
  'function dropCount() view returns (uint256)',
  'function getDrop(uint256 id) view returns (DropInfo)',
  'event DropCreated(uint256 indexed id, address indexed drop, address indexed creator, bytes32 ruleHash)',
]);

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
