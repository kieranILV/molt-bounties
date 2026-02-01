import { ethers } from "hardhat";

async function main() {
  const tokenAddress = process.env.MOLT_TOKEN_ADDRESS;
  const platformWallet = process.env.PLATFORM_WALLET;
  const feeBps = Number(process.env.PLATFORM_FEE_BPS || "500");

  if (!tokenAddress || !platformWallet) {
    throw new Error("Set MOLT_TOKEN_ADDRESS and PLATFORM_WALLET in .env");
  }

  console.log("Deploying BountyEscrow...");
  console.log("  Token:", tokenAddress);
  console.log("  Platform wallet:", platformWallet);
  console.log("  Fee (bps):", feeBps);

  const BountyEscrow = await ethers.getContractFactory("BountyEscrow");
  const escrow = await BountyEscrow.deploy(tokenAddress, platformWallet, feeBps);
  await escrow.waitForDeployment();

  const address = await escrow.getAddress();
  console.log("BountyEscrow deployed to:", address);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
