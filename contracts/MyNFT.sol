// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {ERC2981} from "@openzeppelin/contracts/token/common/ERC2981.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Strings} from "@openzeppelin/contracts/utils/Strings.sol";
import {MerkleProof} from "@openzeppelin/contracts/utils/cryptography/MerkleProof.sol";

contract MyNFT is ERC721, ERC2981, Ownable, ReentrancyGuard {
    using Strings for uint256;

    uint256 public immutable MAX_SUPPLY;

    enum SaleState {
        Paused,
        Allowlist,
        Public
    }

    error InvalidSaleState(SaleState expected, SaleState current);
    error InvalidUnpauseState();
    error InvalidQuantity();
    error MaxSupplyExceeded();
    error WalletLimitExceeded();
    error IncorrectPayment(uint256 requiredAmount, uint256 providedAmount);
    error InvalidMerkleProof();
    error MerkleRootNotSet();
    error NoFundsToWithdraw();
    error WithdrawFailed();

    event PriceUpdated(uint256 newPrice);
    event BaseURIUpdated(string newBaseURI);
    event RevealedURIUpdated(string newRevealedURI);
    event MerkleRootUpdated(bytes32 newMerkleRoot);
    event SaleStateUpdated(SaleState newState);
    event Revealed();
    event Withdrawal(address indexed recipient, uint256 amount);

    uint256 public price;
    uint256 public maxPerWallet;
    uint256 public totalMinted;
    uint256 private _nextTokenId;

    string private _baseTokenURI;
    string private _revealedTokenURI;

    bytes32 public merkleRoot;
    bool public isRevealed;
    SaleState public saleState;

    mapping(address => uint256) public walletMints;

    constructor()
        ERC721("MyNFT", "MNFT")
        Ownable(msg.sender)
    {
        MAX_SUPPLY = 10_000;
        price = 0.05 ether;
        maxPerWallet = 5;
        _nextTokenId = 1;
        saleState = SaleState.Paused;
        _setDefaultRoyalty(msg.sender, 500);
    }

    function setPrice(uint256 newPrice) external onlyOwner {
        price = newPrice;
        emit PriceUpdated(newPrice);
    }

    function setBaseURI(string calldata newBaseURI) external onlyOwner {
        _baseTokenURI = newBaseURI;
        emit BaseURIUpdated(newBaseURI);
    }

    function setRevealedURI(string calldata newRevealedURI) external onlyOwner {
        _revealedTokenURI = newRevealedURI;
        emit RevealedURIUpdated(newRevealedURI);
    }

    function setMerkleRoot(bytes32 newMerkleRoot) external onlyOwner {
        merkleRoot = newMerkleRoot;
        emit MerkleRootUpdated(newMerkleRoot);
    }

    function setSaleState(SaleState newState) external onlyOwner {
        saleState = newState;
        emit SaleStateUpdated(newState);
    }

    function setMaxPerWallet(uint256 newMaxPerWallet) external onlyOwner {
        if (newMaxPerWallet == 0) revert InvalidQuantity();
        maxPerWallet = newMaxPerWallet;
    }

    function setDefaultRoyalty(address receiver, uint96 feeNumerator) external onlyOwner {
        _setDefaultRoyalty(receiver, feeNumerator);
    }

    function allowlistMint(bytes32[] calldata merkleProof, uint256 quantity) external payable nonReentrant {
        if (saleState != SaleState.Allowlist) {
            revert InvalidSaleState(SaleState.Allowlist, saleState);
        }
        if (merkleRoot == bytes32(0)) revert MerkleRootNotSet();

        bytes32 leaf = keccak256(abi.encodePacked(msg.sender));
        bool isValidProof = MerkleProof.verifyCalldata(merkleProof, merkleRoot, leaf);
        if (!isValidProof) revert InvalidMerkleProof();

        _processMint(msg.sender, quantity);
    }

    function publicMint(uint256 quantity) external payable nonReentrant {
        if (saleState != SaleState.Public) {
            revert InvalidSaleState(SaleState.Public, saleState);
        }

        _processMint(msg.sender, quantity);
    }

    function pause() external onlyOwner {
        saleState = SaleState.Paused;
        emit SaleStateUpdated(SaleState.Paused);
    }

    function unpause(SaleState targetState) external onlyOwner {
        if (targetState == SaleState.Paused) revert InvalidUnpauseState();
        saleState = targetState;
        emit SaleStateUpdated(targetState);
    }

    function reveal() external onlyOwner {
        isRevealed = true;
        emit Revealed();
    }

    function withdraw() external onlyOwner nonReentrant {
        uint256 contractBalance = address(this).balance;
        if (contractBalance == 0) revert NoFundsToWithdraw();

        (bool success, ) = owner().call{value: contractBalance}("");
        if (!success) revert WithdrawFailed();

        emit Withdrawal(owner(), contractBalance);
    }

    function tokenURI(uint256 tokenId) public view override returns (string memory) {
        _requireOwned(tokenId);

        string memory activeBaseURI = isRevealed ? _revealedTokenURI : _baseTokenURI;
        return string.concat(activeBaseURI, tokenId.toString(), ".json");
    }

    function supportsInterface(bytes4 interfaceId)
        public
        view
        override(ERC721, ERC2981)
        returns (bool)
    {
        return super.supportsInterface(interfaceId);
    }

    function totalSupply() external view returns (uint256) {
        return totalMinted;
    }

    function _processMint(address minter, uint256 quantity) internal {
        if (quantity == 0) revert InvalidQuantity();

        uint256 requiredPayment = price * quantity;
        if (msg.value != requiredPayment) {
            revert IncorrectPayment(requiredPayment, msg.value);
        }

        uint256 currentMintedByWallet = walletMints[minter];
        if (currentMintedByWallet + quantity > maxPerWallet) {
            revert WalletLimitExceeded();
        }

        uint256 currentTotalMinted = totalMinted;
        if (currentTotalMinted + quantity > MAX_SUPPLY) {
            revert MaxSupplyExceeded();
        }

        walletMints[minter] = currentMintedByWallet + quantity;

        for (uint256 i = 0; i < quantity; i++) {
            _safeMint(minter, _nextTokenId);
            _nextTokenId++;
        }

        totalMinted = currentTotalMinted + quantity;
    }
}
