import { JsonRpcProvider } from "ethers";
import myNFTArtifact from "../contracts/MyNFT.json";

export const saleStateLabels = ["Paused", "Allowlist", "Public"] as const;

export const contractAddress = process.env.NEXT_PUBLIC_CONTRACT_ADDRESS ?? "";

export const contractAbi = myNFTArtifact.abi;

export function getReadProvider() {
  const rpcUrl = process.env.NEXT_PUBLIC_RPC_URL || "http://127.0.0.1:8545";
  return new JsonRpcProvider(rpcUrl);
}
