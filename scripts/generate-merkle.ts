import fs from "node:fs";
import path from "node:path";
import { ethers } from "ethers";
import { MerkleTree } from "merkletreejs";
import keccak256 from "keccak256";

function main() {
  const allowlistPath = path.join(process.cwd(), "allowlist.json");
  if (!fs.existsSync(allowlistPath)) {
    throw new Error(`allowlist.json not found at ${allowlistPath}`);
  }

  const raw = fs.readFileSync(allowlistPath, "utf8");
  const addresses = JSON.parse(raw) as string[];

  if (!Array.isArray(addresses) || addresses.length === 0) {
    throw new Error("allowlist.json must contain a non-empty array of addresses");
  }

  const normalizedAddresses = Array.from(new Set(addresses.map((address) => ethers.getAddress(address))));

  const leaves = normalizedAddresses.map((address) => {
    const leafHex = ethers.keccak256(ethers.solidityPacked(["address"], [address]));
    return Buffer.from(leafHex.slice(2), "hex");
  });

  const tree = new MerkleTree(leaves, keccak256, { sortLeaves: true, sortPairs: true });
  const merkleRoot = tree.getHexRoot();

  const proofs: Record<string, string[]> = {};
  for (const address of normalizedAddresses) {
    const leafHex = ethers.keccak256(ethers.solidityPacked(["address"], [address]));
    const leaf = Buffer.from(leafHex.slice(2), "hex");
    proofs[address] = tree.getHexProof(leaf);
  }

  const outputPath = path.join(process.cwd(), "merkle-data.json");
  fs.writeFileSync(
    outputPath,
    JSON.stringify(
      {
        merkleRoot,
        addresses: normalizedAddresses,
        proofs,
      },
      null,
      2
    )
  );

  console.log(`Merkle Root: ${merkleRoot}`);
  console.log(`Merkle data written to: ${outputPath}`);
}

main();
