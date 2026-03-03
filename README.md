# Generative NFT Collection Launchpad (Merkle Allowlist)

A production-style NFT launchpad built with Hardhat + Solidity + Next.js. The project includes:
- ERC-721 NFT contract with ERC-2981 royalties
- Phased minting (Paused, Allowlist, Public)
- Merkle tree allowlist verification
- Reveal mechanism for metadata
- Off-chain scripts (deployment, Merkle generation, IPFS upload)
- Full test suite for contract behavior
- Docker + Docker Compose for local orchestration

## Tech Stack

- Solidity `0.8.26`
- Hardhat (TypeScript)
- OpenZeppelin (`ERC721`, `ERC2981`, `Ownable`, `ReentrancyGuard`, `MerkleProof`)
- Ethers.js v6
- MerkleTreeJS
- Next.js (frontend DApp)
- Docker + Docker Compose

## Project Structure

- [contracts/MyNFT.sol](contracts/MyNFT.sol) — NFT smart contract
- [scripts/deploy.ts](scripts/deploy.ts) — deploys contract and exports frontend ABI/address
- [scripts/generate-merkle.ts](scripts/generate-merkle.ts) — builds Merkle root/proofs from allowlist
- [scripts/upload-ipfs.ts](scripts/upload-ipfs.ts) — uploads metadata/assets folder to Pinata
- [test/Lock.ts](test/Lock.ts) — comprehensive smart contract tests for `MyNFT`
- [frontend](frontend) — Next.js DApp (wallet connect + minting UI)
- [Dockerfile](Dockerfile) — multi-stage build (`contracts`, `frontend`)
- [docker-compose.yml](docker-compose.yml) — orchestrates `hardhat-node` + `frontend`
- [.env.example](.env.example) — environment variable template

## Smart Contract Features

`MyNFT` implements all required launchpad mechanics:

- ERC-721 token standard
- ERC-2981 default royalties
- `MAX_SUPPLY = 10000`
- Owner-only configuration:
	- `setPrice(uint256)`
	- `setBaseURI(string)`
	- `setRevealedURI(string)`
	- `setMerkleRoot(bytes32)`
	- `setSaleState(SaleState)`
- Sale phases via enum:
	- `Paused`
	- `Allowlist`
	- `Public`
- Minting functions:
	- `allowlistMint(bytes32[] proof, uint256 quantity)`
	- `publicMint(uint256 quantity)`
- Per-wallet mint limit enforcement
- Reveal mechanism:
	- `isRevealed`
	- `reveal()`
	- dynamic `tokenURI`
- Pause controls:
	- `pause()`
	- `unpause(SaleState targetState)`
- Owner withdrawal:
	- `withdraw()`
- Custom errors for gas-efficient reverts
- Security practices:
	- checks-effects-interactions in mint/withdraw flow
	- `nonReentrant` on mint and withdraw

## Frontend Features

The DApp is in [frontend/pages/index.tsx](frontend/pages/index.tsx) and includes all required selectors:

- Wallet connect: `data-testid="connect-wallet-button"`
- Connected address display: `data-testid="connected-address"`
- Quantity input: `data-testid="quantity-input"`
- Mint trigger: `data-testid="mint-button"`
- Minted count: `data-testid="mint-count"`
- Max supply: `data-testid="total-supply"`
- Sale status: `data-testid="sale-status"`

Behavior:
- Connects wallet via injected provider (MetaMask)
- Fetches on-chain data (`totalSupply`, `MAX_SUPPLY`, `saleState`, `price`)
- Generates Merkle proof in-browser using local allowlist JSON
- Calls `allowlistMint` during allowlist phase and `publicMint` during public phase
- Shows transaction status feedback (pending/success/error)

## Prerequisites

- Node.js `>= 20` (recommended for Hardhat compatibility)
- npm
- Docker Desktop (for containerized flow)
- MetaMask (for frontend wallet interaction)

## Environment Setup

1. Copy environment template:

```bash
cp .env.example .env
```

2. Fill values in `.env` (do not commit secrets).

## Local Development (Without Docker)

Install root dependencies:

```bash
npm install
```

Install frontend dependencies:

```bash
cd frontend
npm install
cd ..
```

### 1) Compile contracts

```bash
npm run compile
```

### 2) Run tests

```bash
npm test
```

### 3) Start local Hardhat node

```bash
npm run node
```

### 4) Deploy to localhost (new terminal)

```bash
npm run deploy:localhost
```

This prints the deployed address and writes frontend ABI/address to:
- [frontend/contracts/MyNFT.json](frontend/contracts/MyNFT.json)

### 5) Start frontend (new terminal)

```bash
cd frontend
npm run dev
```

Open:
- `http://localhost:3000`

## Dockerized Workflow

Bring up services:

```bash
docker-compose up --build
```

Services:
- Hardhat node: `http://localhost:8545`
- Frontend: `http://localhost:3000`

The compose file includes:
- `hardhat-node` healthcheck
- `frontend` `depends_on` with `condition: service_healthy`
- required port mappings (`8545`, `3000`)

### Important note for contract address

Set `NEXT_PUBLIC_CONTRACT_ADDRESS` to the address from your latest deployment. If you restart a fresh local chain, redeploy and update this value.

## Scripts

Root scripts:

- `npm run compile` — compile contracts
- `npm test` — run test suite
- `npm run node` — start local Hardhat network
- `npm run deploy:localhost` — deploy to local node
- `npm run deploy:sepolia` — deploy to Sepolia
- `npm run generate:merkle` — generate Merkle root/proofs from [allowlist.json](allowlist.json)
- `npm run upload:ipfs -- <folder>` — upload folder to Pinata via script

## Merkle Flow

1. Put allowlisted addresses in [allowlist.json](allowlist.json)
2. Generate root/proofs:

```bash
npm run generate:merkle
```

3. Use printed root in contract:
	 - call `setMerkleRoot(bytes32 root)`
4. Frontend generates proofs from [frontend/data/allowlist.json](frontend/data/allowlist.json)

## Metadata / Reveal Flow

1. Set unrevealed URI:
	 - `setBaseURI("ipfs://UNREVEALED_CID/")`
2. Mint tokens
3. Set revealed URI:
	 - `setRevealedURI("ipfs://REVEALED_CID/")`
4. Call `reveal()`
5. `tokenURI(tokenId)` now resolves to revealed URI

## Deployment to Sepolia

1. Configure `.env`:
	 - `SEPOLIA_RPC_URL`
	 - `PRIVATE_KEY`
2. Deploy:

```bash
npm run deploy:sepolia
```

3. Update frontend env:
	 - `NEXT_PUBLIC_CONTRACT_ADDRESS=<deployed_address>`

## Verification Checklist

- `npx hardhat compile` passes
- `npx hardhat run scripts/deploy.ts --network localhost` deploys successfully
- `supportsInterface(0x80ac58cd)` returns true
- `supportsInterface(0x2a55205a)` returns true
- All contract tests pass with `npm test`
- Frontend displays required data and enables minting flow
- Docker services start with `docker-compose up --build`

## Security Notes

- Uses owner-restricted admin actions
- Uses Merkle proof verification for allowlist
- Uses `nonReentrant` on payable state-changing flows
- Uses custom errors for gas-efficient failure paths
- Never commit real secrets; use `.env` locally only
