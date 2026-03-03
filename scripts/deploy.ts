import { ethers } from "hardhat";
import fs from "node:fs";
import path from "node:path";

async function main() {
  const [deployer] = await ethers.getSigners();

  console.log(`Deploying MyNFT with: ${deployer.address}`);

  const factory = await ethers.getContractFactory("MyNFT");
  const contract = await factory.deploy();
  await contract.waitForDeployment();

  const contractAddress = await contract.getAddress();
  console.log(`MyNFT deployed to: ${contractAddress}`);

  const erc721InterfaceId = "0x80ac58cd";
  const erc2981InterfaceId = "0x2a55205a";

  const supports721 = await contract.supportsInterface(erc721InterfaceId);
  const supports2981 = await contract.supportsInterface(erc2981InterfaceId);

  console.log(`Supports ERC721 (${erc721InterfaceId}): ${supports721}`);
  console.log(`Supports ERC2981 (${erc2981InterfaceId}): ${supports2981}`);

  const artifactPath = path.join(__dirname, "..", "artifacts", "contracts", "MyNFT.sol", "MyNFT.json");
  const artifact = JSON.parse(fs.readFileSync(artifactPath, "utf8"));

  const frontendContractsDir = path.join(__dirname, "..", "frontend", "contracts");
  fs.mkdirSync(frontendContractsDir, { recursive: true });

  const frontendAbiPath = path.join(frontendContractsDir, "MyNFT.json");
  fs.writeFileSync(
    frontendAbiPath,
    JSON.stringify(
      {
        address: contractAddress,
        abi: artifact.abi,
      },
      null,
      2
    )
  );

  console.log(`Frontend ABI written to: ${frontendAbiPath}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
