import {
  createPublicClient,
  createWalletClient,
  http,
  type Address,
  type Hash,
  parseAbi,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { baseSepolia, base } from "viem/chains";
import { BountyEscrowABI } from "@molt-bounties/shared";

export interface ChainRelayConfig {
  rpcUrl: string;
  hotWalletKey: `0x${string}`;
  escrowAddress: Address;
  tokenAddress: Address;
  chainId: "baseSepolia" | "base";
}

const ERC20_ABI = parseAbi([
  "function approve(address spender, uint256 amount) returns (bool)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "function balanceOf(address account) view returns (uint256)",
]);

export class ChainRelay {
  private publicClient;
  private walletClient;
  private account;
  private escrowAddress: Address;
  private tokenAddress: Address;

  constructor(config: ChainRelayConfig) {
    const chain = config.chainId === "baseSepolia" ? baseSepolia : base;

    this.account = privateKeyToAccount(config.hotWalletKey);
    this.escrowAddress = config.escrowAddress;
    this.tokenAddress = config.tokenAddress;

    this.publicClient = createPublicClient({
      chain,
      transport: http(config.rpcUrl),
    });

    this.walletClient = createWalletClient({
      account: this.account,
      chain,
      transport: http(config.rpcUrl),
    });
  }

  /**
   * Create a bounty on-chain. The creator must have approved the escrow contract
   * to spend `amount` MOLT. For MVP, the hot wallet relays the tx.
   */
  async createBounty(
    creator: Address,
    amountWei: bigint,
    deadline: bigint
  ): Promise<{ txHash: Hash; bountyId: bigint }> {
    const hash = await this.walletClient.writeContract({
      address: this.escrowAddress,
      abi: BountyEscrowABI,
      functionName: "createBounty",
      args: [creator, amountWei, deadline],
    });

    await this.publicClient.waitForTransactionReceipt({ hash });

    // Get the bountyId (nextBountyId - 1 since it auto-increments after creation)
    const nextId = await this.publicClient.readContract({
      address: this.escrowAddress,
      abi: BountyEscrowABI,
      functionName: "nextBountyId",
    });
    const bountyId = (nextId as bigint) - 1n;

    return { txHash: hash, bountyId };
  }

  async claimBounty(bountyId: bigint, claimer: Address): Promise<Hash> {
    const hash = await this.walletClient.writeContract({
      address: this.escrowAddress,
      abi: BountyEscrowABI,
      functionName: "claimBounty",
      args: [bountyId, claimer],
    });
    await this.publicClient.waitForTransactionReceipt({ hash });
    return hash;
  }

  async submitWork(bountyId: bigint): Promise<Hash> {
    const hash = await this.walletClient.writeContract({
      address: this.escrowAddress,
      abi: BountyEscrowABI,
      functionName: "submitWork",
      args: [bountyId],
    });
    await this.publicClient.waitForTransactionReceipt({ hash });
    return hash;
  }

  async approvePayout(bountyId: bigint): Promise<Hash> {
    const hash = await this.walletClient.writeContract({
      address: this.escrowAddress,
      abi: BountyEscrowABI,
      functionName: "approvePayout",
      args: [bountyId],
    });
    await this.publicClient.waitForTransactionReceipt({ hash });
    return hash;
  }

  async cancelBounty(bountyId: bigint): Promise<Hash> {
    const hash = await this.walletClient.writeContract({
      address: this.escrowAddress,
      abi: BountyEscrowABI,
      functionName: "cancelBounty",
      args: [bountyId],
    });
    await this.publicClient.waitForTransactionReceipt({ hash });
    return hash;
  }

  async expireBounty(bountyId: bigint): Promise<Hash> {
    const hash = await this.walletClient.writeContract({
      address: this.escrowAddress,
      abi: BountyEscrowABI,
      functionName: "expireBounty",
      args: [bountyId],
    });
    await this.publicClient.waitForTransactionReceipt({ hash });
    return hash;
  }

  async disputeBounty(bountyId: bigint, reason: string): Promise<Hash> {
    const hash = await this.walletClient.writeContract({
      address: this.escrowAddress,
      abi: BountyEscrowABI,
      functionName: "disputeBounty",
      args: [bountyId, reason],
    });
    await this.publicClient.waitForTransactionReceipt({ hash });
    return hash;
  }

  async resolveDispute(bountyId: bigint, payCreator: boolean): Promise<Hash> {
    const hash = await this.walletClient.writeContract({
      address: this.escrowAddress,
      abi: BountyEscrowABI,
      functionName: "resolveDispute",
      args: [bountyId, payCreator],
    });
    await this.publicClient.waitForTransactionReceipt({ hash });
    return hash;
  }

  async getBountyOnChain(bountyId: bigint) {
    return this.publicClient.readContract({
      address: this.escrowAddress,
      abi: BountyEscrowABI,
      functionName: "getBounty",
      args: [bountyId],
    });
  }

  getHotWalletAddress(): Address {
    return this.account.address;
  }
}
