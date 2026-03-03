import fs from "node:fs";
import path from "node:path";
import axios from "axios";
import FormData from "form-data";
import * as dotenv from "dotenv";

dotenv.config();

type FileEntry = {
  absolutePath: string;
  relativePath: string;
};

function walkFiles(dirPath: string, basePath = dirPath): FileEntry[] {
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  const files: FileEntry[] = [];

  for (const entry of entries) {
    const absolutePath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      files.push(...walkFiles(absolutePath, basePath));
      continue;
    }

    files.push({
      absolutePath,
      relativePath: path.relative(basePath, absolutePath).replace(/\\\\/g, "/"),
    });
  }

  return files;
}

async function uploadDirectoryToPinata(directoryPath: string) {
  const apiKey = process.env.PINATA_API_KEY;
  const secretApiKey = process.env.PINATA_SECRET_API_KEY;

  if (!apiKey || !secretApiKey) {
    throw new Error("PINATA_API_KEY and PINATA_SECRET_API_KEY are required in environment variables");
  }

  const files = walkFiles(directoryPath);
  if (files.length === 0) {
    throw new Error(`No files found in directory: ${directoryPath}`);
  }

  const formData = new FormData();

  for (const file of files) {
    formData.append("file", fs.createReadStream(file.absolutePath), {
      filepath: file.relativePath,
    });
  }

  formData.append(
    "pinataMetadata",
    JSON.stringify({
      name: `nft-assets-${Date.now()}`,
    })
  );

  formData.append(
    "pinataOptions",
    JSON.stringify({
      cidVersion: 1,
      wrapWithDirectory: true,
    })
  );

  const response = await axios.post("https://api.pinata.cloud/pinning/pinFileToIPFS", formData, {
    maxBodyLength: Infinity,
    headers: {
      ...formData.getHeaders(),
      pinata_api_key: apiKey,
      pinata_secret_api_key: secretApiKey,
    },
  });

  return response.data;
}

async function main() {
  const targetDir = process.argv[2];
  if (!targetDir) {
    throw new Error("Usage: npx hardhat run scripts/upload-ipfs.ts -- <path-to-assets-or-metadata-folder>");
  }

  const directoryPath = path.resolve(process.cwd(), targetDir);
  if (!fs.existsSync(directoryPath) || !fs.statSync(directoryPath).isDirectory()) {
    throw new Error(`Directory does not exist: ${directoryPath}`);
  }

  const result = await uploadDirectoryToPinata(directoryPath);

  console.log("Upload successful.");
  console.log(`Folder CID: ${result.IpfsHash}`);
  console.log(`Pinned at: ipfs://${result.IpfsHash}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
