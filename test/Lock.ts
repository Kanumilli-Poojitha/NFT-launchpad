import { loadFixture } from "@nomicfoundation/hardhat-toolbox/network-helpers";
import { expect } from "chai";
import hre from "hardhat";
import { MerkleTree } from "merkletreejs";
import keccak256 from "keccak256";

function addressLeaf(address: string): Buffer {
  const leafHex = hre.ethers.keccak256(hre.ethers.solidityPacked(["address"], [address]));
  return Buffer.from(leafHex.slice(2), "hex");
}

function buildMerkleTree(addresses: string[]): MerkleTree {
  const leaves = addresses.map(addressLeaf);
  return new MerkleTree(leaves, keccak256, { sortLeaves: true, sortPairs: true });
}

describe("MyNFT", function () {
  async function deployMyNFTFixture() {
    const [owner, allowlisted1, allowlisted2, nonAllowlisted, user] = await hre.ethers.getSigners();

    const myNFTFactory = await hre.ethers.getContractFactory("MyNFT");
    const myNFT = await myNFTFactory.deploy();

    const allowlistAddresses = [allowlisted1.address, allowlisted2.address];
    const merkleTree = buildMerkleTree(allowlistAddresses);
    const merkleRoot = merkleTree.getHexRoot();

    return {
      myNFT,
      owner,
      allowlisted1,
      allowlisted2,
      nonAllowlisted,
      user,
      merkleTree,
      merkleRoot,
    };
  }

  describe("Deployment and interfaces", function () {
    it("sets constructor defaults and max supply", async function () {
      const { myNFT, owner } = await loadFixture(deployMyNFTFixture);

      expect(await myNFT.name()).to.equal("MyNFT");
      expect(await myNFT.symbol()).to.equal("MNFT");
      expect(await myNFT.MAX_SUPPLY()).to.equal(10_000);
      expect(await myNFT.price()).to.equal(hre.ethers.parseEther("0.05"));
      expect(await myNFT.maxPerWallet()).to.equal(5);
      expect(await myNFT.saleState()).to.equal(0);
      expect(await myNFT.owner()).to.equal(owner.address);
    });

    it("supports ERC721 and ERC2981 interfaces", async function () {
      const { myNFT } = await loadFixture(deployMyNFTFixture);

      expect(await myNFT.supportsInterface("0x80ac58cd")).to.equal(true);
      expect(await myNFT.supportsInterface("0x2a55205a")).to.equal(true);
    });
  });

  describe("Owner-only configuration", function () {
    it("reverts non-owner calls for admin setters", async function () {
      const { myNFT, nonAllowlisted } = await loadFixture(deployMyNFTFixture);

      await expect(myNFT.connect(nonAllowlisted).setPrice(123n))
        .to.be.revertedWithCustomError(myNFT, "OwnableUnauthorizedAccount")
        .withArgs(nonAllowlisted.address);

      await expect(myNFT.connect(nonAllowlisted).setBaseURI("ipfs://hidden/"))
        .to.be.revertedWithCustomError(myNFT, "OwnableUnauthorizedAccount")
        .withArgs(nonAllowlisted.address);

      await expect(myNFT.connect(nonAllowlisted).setRevealedURI("ipfs://revealed/"))
        .to.be.revertedWithCustomError(myNFT, "OwnableUnauthorizedAccount")
        .withArgs(nonAllowlisted.address);

      await expect(myNFT.connect(nonAllowlisted).setMerkleRoot(hre.ethers.ZeroHash))
        .to.be.revertedWithCustomError(myNFT, "OwnableUnauthorizedAccount")
        .withArgs(nonAllowlisted.address);

      await expect(myNFT.connect(nonAllowlisted).setSaleState(1))
        .to.be.revertedWithCustomError(myNFT, "OwnableUnauthorizedAccount")
        .withArgs(nonAllowlisted.address);
    });

    it("updates configurable state from owner", async function () {
      const { myNFT, merkleRoot } = await loadFixture(deployMyNFTFixture);

      await myNFT.setPrice(hre.ethers.parseEther("0.1"));
      await myNFT.setBaseURI("ipfs://hidden/");
      await myNFT.setRevealedURI("ipfs://revealed/");
      await myNFT.setMerkleRoot(merkleRoot);
      await myNFT.setSaleState(2);

      expect(await myNFT.price()).to.equal(hre.ethers.parseEther("0.1"));
      expect(await myNFT.merkleRoot()).to.equal(merkleRoot);
      expect(await myNFT.saleState()).to.equal(2);
    });
  });

  describe("Allowlist mint", function () {
    it("mints for allowlisted address with valid proof", async function () {
      const { myNFT, allowlisted1, merkleTree, merkleRoot } = await loadFixture(deployMyNFTFixture);

      await myNFT.setMerkleRoot(merkleRoot);
      await myNFT.setSaleState(1);

      const proof = merkleTree.getHexProof(addressLeaf(allowlisted1.address));
      const quantity = 2n;
      const value = (await myNFT.price()) * quantity;

      await expect(myNFT.connect(allowlisted1).allowlistMint(proof, quantity, { value })).not.to.be.reverted;

      expect(await myNFT.totalMinted()).to.equal(2);
      expect(await myNFT.walletMints(allowlisted1.address)).to.equal(2);
      expect(await myNFT.ownerOf(1)).to.equal(allowlisted1.address);
      expect(await myNFT.ownerOf(2)).to.equal(allowlisted1.address);
    });

    it("reverts with invalid proof", async function () {
      const { myNFT, allowlisted1, merkleRoot } = await loadFixture(deployMyNFTFixture);

      await myNFT.setMerkleRoot(merkleRoot);
      await myNFT.setSaleState(1);

      const value = await myNFT.price();
      await expect(myNFT.connect(allowlisted1).allowlistMint([], 1, { value }))
        .to.be.revertedWithCustomError(myNFT, "InvalidMerkleProof");
    });

    it("reverts for non-allowlisted address", async function () {
      const { myNFT, nonAllowlisted, merkleRoot } = await loadFixture(deployMyNFTFixture);

      await myNFT.setMerkleRoot(merkleRoot);
      await myNFT.setSaleState(1);

      const value = await myNFT.price();
      await expect(myNFT.connect(nonAllowlisted).allowlistMint([], 1, { value }))
        .to.be.revertedWithCustomError(myNFT, "InvalidMerkleProof");
    });

    it("reverts when merkle root is not set", async function () {
      const { myNFT, allowlisted1 } = await loadFixture(deployMyNFTFixture);

      await myNFT.setSaleState(1);
      const value = await myNFT.price();
      await expect(myNFT.connect(allowlisted1).allowlistMint([], 1, { value }))
        .to.be.revertedWithCustomError(myNFT, "MerkleRootNotSet");
    });

    it("reverts outside allowlist phase", async function () {
      const { myNFT, allowlisted1, merkleTree, merkleRoot } = await loadFixture(deployMyNFTFixture);

      await myNFT.setMerkleRoot(merkleRoot);
      const proof = merkleTree.getHexProof(addressLeaf(allowlisted1.address));
      const value = await myNFT.price();

      await expect(myNFT.connect(allowlisted1).allowlistMint(proof, 1, { value }))
        .to.be.revertedWithCustomError(myNFT, "InvalidSaleState");

      await myNFT.setSaleState(2);
      await expect(myNFT.connect(allowlisted1).allowlistMint(proof, 1, { value }))
        .to.be.revertedWithCustomError(myNFT, "InvalidSaleState");
    });

    it("reverts when wallet limit is exceeded", async function () {
      const { myNFT, allowlisted1, merkleTree, merkleRoot } = await loadFixture(deployMyNFTFixture);

      await myNFT.setMerkleRoot(merkleRoot);
      await myNFT.setSaleState(1);
      await myNFT.setMaxPerWallet(1);

      const proof = merkleTree.getHexProof(addressLeaf(allowlisted1.address));
      const unitPrice = await myNFT.price();

      await myNFT.connect(allowlisted1).allowlistMint(proof, 1, { value: unitPrice });

      await expect(myNFT.connect(allowlisted1).allowlistMint(proof, 1, { value: unitPrice }))
        .to.be.revertedWithCustomError(myNFT, "WalletLimitExceeded");
    });

    it("reverts when payment is incorrect", async function () {
      const { myNFT, allowlisted1, merkleTree, merkleRoot } = await loadFixture(deployMyNFTFixture);

      await myNFT.setMerkleRoot(merkleRoot);
      await myNFT.setSaleState(1);

      const proof = merkleTree.getHexProof(addressLeaf(allowlisted1.address));
      const value = (await myNFT.price()) - 1n;

      await expect(myNFT.connect(allowlisted1).allowlistMint(proof, 1, { value }))
        .to.be.revertedWithCustomError(myNFT, "IncorrectPayment");
    });
  });

  describe("Public mint", function () {
    it("mints in public sale", async function () {
      const { myNFT, user } = await loadFixture(deployMyNFTFixture);

      await myNFT.setSaleState(2);

      const quantity = 3n;
      const value = (await myNFT.price()) * quantity;
      await myNFT.connect(user).publicMint(quantity, { value });

      expect(await myNFT.totalMinted()).to.equal(3);
      expect(await myNFT.walletMints(user.address)).to.equal(3);
      expect(await myNFT.ownerOf(3)).to.equal(user.address);
    });

    it("reverts outside public phase", async function () {
      const { myNFT, user } = await loadFixture(deployMyNFTFixture);

      const value = await myNFT.price();
      await expect(myNFT.connect(user).publicMint(1, { value }))
        .to.be.revertedWithCustomError(myNFT, "InvalidSaleState");

      await myNFT.setSaleState(1);
      await expect(myNFT.connect(user).publicMint(1, { value }))
        .to.be.revertedWithCustomError(myNFT, "InvalidSaleState");
    });

    it("reverts when per-wallet limit is exceeded", async function () {
      const { myNFT, user } = await loadFixture(deployMyNFTFixture);

      await myNFT.setSaleState(2);
      await myNFT.setMaxPerWallet(2);

      const unitPrice = await myNFT.price();
      await myNFT.connect(user).publicMint(2, { value: unitPrice * 2n });

      await expect(myNFT.connect(user).publicMint(1, { value: unitPrice }))
        .to.be.revertedWithCustomError(myNFT, "WalletLimitExceeded");
    });

    it("reverts when max supply would be exceeded", async function () {
      const { myNFT, user } = await loadFixture(deployMyNFTFixture);

      await myNFT.setSaleState(2);
      await myNFT.setMaxPerWallet(20_000);

      const quantity = 10_001n;
      const value = (await myNFT.price()) * quantity;

      await expect(myNFT.connect(user).publicMint(quantity, { value }))
        .to.be.revertedWithCustomError(myNFT, "MaxSupplyExceeded");
    });
  });

  describe("Reveal mechanism", function () {
    it("switches tokenURI from base URI to revealed URI", async function () {
      const { myNFT, user } = await loadFixture(deployMyNFTFixture);

      await myNFT.setBaseURI("ipfs://UNREVEALED_CID/");
      await myNFT.setRevealedURI("ipfs://REVEALED_CID/");
      await myNFT.setSaleState(2);

      const value = await myNFT.price();
      await myNFT.connect(user).publicMint(1, { value });

      expect(await myNFT.tokenURI(1)).to.equal("ipfs://UNREVEALED_CID/1.json");

      await myNFT.reveal();

      expect(await myNFT.tokenURI(1)).to.equal("ipfs://REVEALED_CID/1.json");
    });

    it("reverts reveal for non-owner", async function () {
      const { myNFT, user } = await loadFixture(deployMyNFTFixture);

      await expect(myNFT.connect(user).reveal())
        .to.be.revertedWithCustomError(myNFT, "OwnableUnauthorizedAccount")
        .withArgs(user.address);
    });
  });

  describe("Pause, unpause, and withdraw", function () {
    it("pauses and unpauses minting", async function () {
      const { myNFT, user, allowlisted1, merkleTree, merkleRoot } = await loadFixture(deployMyNFTFixture);

      await myNFT.setSaleState(2);
      await myNFT.pause();

      const value = await myNFT.price();
      await expect(myNFT.connect(user).publicMint(1, { value }))
        .to.be.revertedWithCustomError(myNFT, "InvalidSaleState");

      await myNFT.setMerkleRoot(merkleRoot);
      const proof = merkleTree.getHexProof(addressLeaf(allowlisted1.address));
      await expect(myNFT.connect(allowlisted1).allowlistMint(proof, 1, { value }))
        .to.be.revertedWithCustomError(myNFT, "InvalidSaleState");

      await myNFT.unpause(2);
      await expect(myNFT.connect(user).publicMint(1, { value })).not.to.be.reverted;
    });

    it("withdraws collected funds to owner", async function () {
      const { myNFT, owner, user } = await loadFixture(deployMyNFTFixture);

      await myNFT.setSaleState(2);
      const value = (await myNFT.price()) * 2n;
      await myNFT.connect(user).publicMint(2, { value });

      const contractBalanceBefore = await hre.ethers.provider.getBalance(myNFT.target);
      expect(contractBalanceBefore).to.equal(value);

      const ownerBalanceBefore = await hre.ethers.provider.getBalance(owner.address);
      await myNFT.withdraw();

      const ownerBalanceAfter = await hre.ethers.provider.getBalance(owner.address);
      const contractBalanceAfter = await hre.ethers.provider.getBalance(myNFT.target);

      expect(contractBalanceAfter).to.equal(0);
      expect(ownerBalanceAfter).to.be.greaterThan(ownerBalanceBefore);
    });

    it("reverts withdraw for non-owner", async function () {
      const { myNFT, user } = await loadFixture(deployMyNFTFixture);

      await expect(myNFT.connect(user).withdraw())
        .to.be.revertedWithCustomError(myNFT, "OwnableUnauthorizedAccount")
        .withArgs(user.address);
    });
  });

  it("rejects unpause to paused state", async function () {
    const { myNFT } = await loadFixture(deployMyNFTFixture);

    await expect(myNFT.unpause(0)).to.be.revertedWithCustomError(myNFT, "InvalidUnpauseState");
  });
});
