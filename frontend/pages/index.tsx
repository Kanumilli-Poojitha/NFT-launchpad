import { BrowserProvider, Contract, formatEther, parseEther } from "ethers";
import { useCallback, useEffect, useMemo, useState } from "react";
import { contractAbi, contractAddress, getReadProvider, saleStateLabels } from "../lib/contract";
import { getMerkleProofForAddress, isAllowlisted } from "../lib/allowlist";

type SaleState = 0 | 1 | 2;

type TxStatus = {
  type: "idle" | "pending" | "success" | "error";
  message: string;
};

type NFTState = {
  mintCount: number;
  totalSupply: number;
  saleState: SaleState;
  priceWei: bigint;
};

declare global {
  interface Window {
    ethereum?: {
      request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
      on?: (event: string, handler: (...args: unknown[]) => void) => void;
      removeListener?: (event: string, handler: (...args: unknown[]) => void) => void;
    };
  }
}

const initialState: NFTState = {
  mintCount: 0,
  totalSupply: 10000,
  saleState: 0,
  priceWei: 0n,
};

export default function HomePage() {
  const [account, setAccount] = useState<string>("");
  const [quantity, setQuantity] = useState<number>(1);
  const [txStatus, setTxStatus] = useState<TxStatus>({ type: "idle", message: "" });
  const [nftState, setNftState] = useState<NFTState>(initialState);
  const [refreshKey, setRefreshKey] = useState(0);

  const canMint = useMemo(() => {
    const connected = Boolean(account);
    const isPaused = nftState.saleState === 0;
    const isSoldOut = nftState.mintCount >= nftState.totalSupply;
    return connected && !isPaused && !isSoldOut;
  }, [account, nftState.mintCount, nftState.saleState, nftState.totalSupply]);

  const getReadContract = useCallback(() => {
    if (!contractAddress) {
      throw new Error("Missing contract address. Set NEXT_PUBLIC_CONTRACT_ADDRESS.");
    }

    const provider = getReadProvider();
    return new Contract(contractAddress, contractAbi, provider);
  }, []);

  const refreshOnChainData = useCallback(async () => {
    try {
      const contract = getReadContract();

      const [mintCount, maxSupply, saleState, priceWei] = await Promise.all([
        contract.totalSupply(),
        contract.MAX_SUPPLY(),
        contract.saleState(),
        contract.price(),
      ]);

      setNftState({
        mintCount: Number(mintCount),
        totalSupply: Number(maxSupply),
        saleState: Number(saleState) as SaleState,
        priceWei: BigInt(priceWei),
      });
    } catch (error) {
      setTxStatus({
        type: "error",
        message: error instanceof Error ? error.message : "Failed to fetch on-chain data",
      });
    }
  }, [getReadContract]);

  useEffect(() => {
    void refreshOnChainData();
    const interval = setInterval(() => {
      void refreshOnChainData();
    }, 10000);

    return () => clearInterval(interval);
  }, [refreshOnChainData, refreshKey]);

  const connectWallet = useCallback(async () => {
    try {
      if (!window.ethereum) {
        throw new Error("No wallet found. Please install MetaMask.");
      }

      const accounts = (await window.ethereum.request({
        method: "eth_requestAccounts",
      })) as string[];

      if (!accounts || accounts.length === 0) {
        throw new Error("Wallet connection request did not return an account.");
      }

      setAccount(accounts[0]);
      setTxStatus({ type: "idle", message: "Wallet connected" });
    } catch (error) {
      setTxStatus({
        type: "error",
        message: error instanceof Error ? error.message : "Wallet connection failed",
      });
    }
  }, []);

  const mint = useCallback(async () => {
    if (!window.ethereum) {
      setTxStatus({ type: "error", message: "No wallet provider found." });
      return;
    }

    if (!contractAddress) {
      setTxStatus({ type: "error", message: "NEXT_PUBLIC_CONTRACT_ADDRESS is not configured." });
      return;
    }

    if (!account) {
      setTxStatus({ type: "error", message: "Connect your wallet first." });
      return;
    }

    try {
      const safeQuantity = Number.isFinite(quantity) ? Math.max(1, Math.floor(quantity)) : 1;
      const browserProvider = new BrowserProvider(window.ethereum);
      const signer = await browserProvider.getSigner();
      const contract = new Contract(contractAddress, contractAbi, signer);

      const totalValue = nftState.priceWei * BigInt(safeQuantity);

      setTxStatus({ type: "pending", message: "Transaction pending. Please confirm in wallet..." });

      if (nftState.saleState === 1) {
        if (!isAllowlisted(account)) {
          throw new Error("Connected wallet is not allowlisted.");
        }

        const proof = getMerkleProofForAddress(account);
        const tx = await contract.allowlistMint(proof, safeQuantity, {
          value: totalValue,
        });

        await tx.wait();
      } else {
        const tx = await contract.publicMint(safeQuantity, {
          value: totalValue,
        });

        await tx.wait();
      }

      setTxStatus({ type: "success", message: "Mint successful." });
      setRefreshKey((prev) => prev + 1);
      await refreshOnChainData();
    } catch (error) {
      setTxStatus({
        type: "error",
        message: error instanceof Error ? error.message : "Mint failed",
      });
    }
  }, [account, nftState.priceWei, nftState.saleState, quantity, refreshOnChainData]);

  return (
    <main>
      <h1>Generative NFT Launchpad</h1>

      <section>
        <h2>Wallet</h2>
        {!account ? (
          <button data-testid="connect-wallet-button" onClick={connectWallet}>
            Connect Wallet
          </button>
        ) : (
          <>
            <button data-testid="connect-wallet-button" disabled>
              Wallet Connected
            </button>
            <p data-testid="connected-address">{account}</p>
          </>
        )}
      </section>

      <section>
        <h2>Collection Status</h2>
        <p>
          Minted: <span data-testid="mint-count">{nftState.mintCount}</span>
        </p>
        <p>
          Total Supply: <span data-testid="total-supply">{nftState.totalSupply}</span>
        </p>
        <p>
          Sale Status: <span data-testid="sale-status">{saleStateLabels[nftState.saleState]}</span>
        </p>
        <p>Mint Price: {formatEther(nftState.priceWei || parseEther("0"))} ETH</p>
      </section>

      <section>
        <h2>Mint</h2>
        <label htmlFor="quantity">Quantity</label>
        <input
          id="quantity"
          data-testid="quantity-input"
          type="number"
          min={1}
          max={20}
          step={1}
          value={quantity}
          onChange={(event) => setQuantity(Number(event.target.value))}
        />

        <div style={{ marginTop: "0.75rem" }}>
          <button data-testid="mint-button" disabled={!canMint} onClick={mint}>
            Mint NFT
          </button>
        </div>
      </section>

      <section>
        <h2>Transaction</h2>
        <p>{txStatus.message || "No transaction submitted yet."}</p>
      </section>
    </main>
  );
}
