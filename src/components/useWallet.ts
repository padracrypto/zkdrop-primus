'use client';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { getAddress, type Address } from 'viem';
import { connectWallet, getProvider, isConnecting, isDisconnected, subscribeConnecting } from '@/lib/chain';

export const useIsConnecting = () => useSyncExternalStore(subscribeConnecting, isConnecting, () => false);

/** Reads wallet state without prompting; only connect() opens the wallet. */
export function useWallet() {
  const [account, setAccount] = useState<Address | null>(null);
  const [chainId, setChainId] = useState<number | null>(null);
  const connecting = useIsConnecting();

  const sync = useCallback(async () => {
    const provider = getProvider();
    if (!provider) return;
    try {
      const [accounts, chain] = await Promise.all([
        provider.request({ method: 'eth_accounts' }),
        provider.request({ method: 'eth_chainId' }),
      ]);
      setAccount(accounts[0] && !isDisconnected() ? getAddress(accounts[0]) : null);
      setChainId(Number(chain));
    } catch {
      setAccount(null);
      setChainId(null);
    }
  }, []);

  useEffect(() => {
    const provider = getProvider();
    sync();
    provider?.on?.('accountsChanged', sync);
    provider?.on?.('chainChanged', sync);
    return () => {
      provider?.removeListener?.('accountsChanged', sync);
      provider?.removeListener?.('chainChanged', sync);
    };
  }, [sync]);

  // Resync after a connect or disconnect, including connections started by a page action.
  useEffect(() => subscribeConnecting(sync), [sync]);

  return { account, chainId, connecting, connect: connectWallet };
}
