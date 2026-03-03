import { getAddress, keccak256, solidityPacked } from "ethers";
import { MerkleTree } from "merkletreejs";
import keccak from "keccak256";
import allowlist from "../data/allowlist.json";

const normalizedAllowlist = allowlist.map((address) => getAddress(address));
const allowlistSet = new Set(normalizedAllowlist);

const leaves = normalizedAllowlist.map((address) => {
  const leafHex = keccak256(solidityPacked(["address"], [address]));
  return Buffer.from(leafHex.slice(2), "hex");
});

const merkleTree = new MerkleTree(leaves, keccak, {
  sortLeaves: true,
  sortPairs: true,
});

export function isAllowlisted(address: string): boolean {
  return allowlistSet.has(getAddress(address));
}

export function getMerkleProofForAddress(address: string): string[] {
  const normalizedAddress = getAddress(address);
  const leafHex = keccak256(solidityPacked(["address"], [normalizedAddress]));
  const leaf = Buffer.from(leafHex.slice(2), "hex");
  return merkleTree.getHexProof(leaf);
}
