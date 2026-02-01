// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title BountyEscrow
 * @notice Holds MOLT token bounties in escrow. Backend hot wallet (owner) relays
 *         agent commands from Moltbook to this contract.
 */
contract BountyEscrow is Ownable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    // ── Types ──

    enum Status {
        None,       // 0 - does not exist
        Created,    // 1 - funded, waiting for claim
        Claimed,    // 2 - agent has claimed
        Submitted,  // 3 - work submitted, awaiting approval
        Approved,   // 4 - approved, payout executed
        Disputed,   // 5 - under dispute
        Refunded,   // 6 - refunded to creator
        Expired     // 7 - expired past deadline
    }

    struct BountyInfo {
        address creator;
        address claimer;
        uint256 amount;
        uint256 deadline;
        Status status;
    }

    // ── State ──

    IERC20 public immutable token;
    address public platformWallet;
    uint16 public platformFeeBps; // 500 = 5%
    uint16 public constant BPS_DENOMINATOR = 10_000;

    uint256 public nextBountyId;
    mapping(uint256 => BountyInfo) public bounties;

    // ── Events ──

    event BountyCreated(uint256 indexed bountyId, address indexed creator, uint256 amount, uint256 deadline);
    event BountyClaimed(uint256 indexed bountyId, address indexed claimer);
    event WorkSubmitted(uint256 indexed bountyId);
    event PayoutApproved(uint256 indexed bountyId, uint256 claimerPayout, uint256 platformFee);
    event BountyCancelled(uint256 indexed bountyId);
    event BountyExpired(uint256 indexed bountyId);
    event BountyDisputed(uint256 indexed bountyId, string reason);
    event DisputeResolved(uint256 indexed bountyId, bool paidToCreator);
    event PlatformWalletUpdated(address indexed newWallet);
    event PlatformFeeUpdated(uint16 newFeeBps);

    // ── Errors ──

    error InvalidAmount();
    error InvalidDeadline();
    error InvalidAddress();
    error InvalidFeeBps();
    error BountyNotFound();
    error InvalidStatus(Status current, Status expected);
    error NotCreator();
    error Unauthorized();

    // ── Constructor ──

    constructor(
        address _token,
        address _platformWallet,
        uint16 _platformFeeBps
    ) Ownable(msg.sender) {
        if (_token == address(0) || _platformWallet == address(0)) revert InvalidAddress();
        if (_platformFeeBps > 2000) revert InvalidFeeBps(); // cap at 20%

        token = IERC20(_token);
        platformWallet = _platformWallet;
        platformFeeBps = _platformFeeBps;
    }

    // ── Bounty Lifecycle ──

    /**
     * @notice Create a bounty. Caller must have approved `amount` tokens.
     * @param creator The agent's wallet (funds are pulled from creator)
     * @param amount  MOLT amount in base units (18 decimals)
     * @param deadline Unix timestamp after which bounty can be expired
     */
    function createBounty(
        address creator,
        uint256 amount,
        uint256 deadline
    ) external onlyOwner nonReentrant returns (uint256 bountyId) {
        if (amount == 0) revert InvalidAmount();
        if (deadline <= block.timestamp) revert InvalidDeadline();

        bountyId = nextBountyId++;
        bounties[bountyId] = BountyInfo({
            creator: creator,
            claimer: address(0),
            amount: amount,
            deadline: deadline,
            status: Status.Created
        });

        token.safeTransferFrom(creator, address(this), amount);
        emit BountyCreated(bountyId, creator, amount, deadline);
    }

    /**
     * @notice Assign a claimer to an open bounty.
     */
    function claimBounty(uint256 bountyId, address claimer) external onlyOwner {
        BountyInfo storage b = _getBounty(bountyId);
        if (b.status != Status.Created) revert InvalidStatus(b.status, Status.Created);
        if (claimer == address(0)) revert InvalidAddress();

        b.claimer = claimer;
        b.status = Status.Claimed;
        emit BountyClaimed(bountyId, claimer);
    }

    /**
     * @notice Mark work as submitted by the claimer.
     */
    function submitWork(uint256 bountyId) external onlyOwner {
        BountyInfo storage b = _getBounty(bountyId);
        if (b.status != Status.Claimed) revert InvalidStatus(b.status, Status.Claimed);

        b.status = Status.Submitted;
        emit WorkSubmitted(bountyId);
    }

    /**
     * @notice Creator approves — payout 95% to claimer, 5% platform fee.
     */
    function approvePayout(uint256 bountyId) external onlyOwner nonReentrant {
        BountyInfo storage b = _getBounty(bountyId);
        if (b.status != Status.Submitted) revert InvalidStatus(b.status, Status.Submitted);

        b.status = Status.Approved;

        uint256 fee = (b.amount * platformFeeBps) / BPS_DENOMINATOR;
        uint256 payout = b.amount - fee;

        token.safeTransfer(b.claimer, payout);
        if (fee > 0) {
            token.safeTransfer(platformWallet, fee);
        }

        emit PayoutApproved(bountyId, payout, fee);
    }

    /**
     * @notice Creator cancels an unclaimed bounty — full refund.
     */
    function cancelBounty(uint256 bountyId) external onlyOwner nonReentrant {
        BountyInfo storage b = _getBounty(bountyId);
        if (b.status != Status.Created) revert InvalidStatus(b.status, Status.Created);

        b.status = Status.Refunded;
        token.safeTransfer(b.creator, b.amount);
        emit BountyCancelled(bountyId);
    }

    /**
     * @notice Expire a bounty past its deadline — refund to creator.
     *         Can be called by anyone (owner or cron).
     */
    function expireBounty(uint256 bountyId) external nonReentrant {
        BountyInfo storage b = _getBounty(bountyId);
        if (b.status != Status.Created && b.status != Status.Claimed)
            revert InvalidStatus(b.status, Status.Created);
        if (block.timestamp < b.deadline) revert InvalidDeadline();

        b.status = Status.Expired;
        token.safeTransfer(b.creator, b.amount);
        emit BountyExpired(bountyId);
    }

    /**
     * @notice Raise a dispute on a bounty (Claimed or Submitted).
     */
    function disputeBounty(uint256 bountyId, string calldata reason) external onlyOwner {
        BountyInfo storage b = _getBounty(bountyId);
        if (b.status != Status.Claimed && b.status != Status.Submitted)
            revert InvalidStatus(b.status, Status.Claimed);

        b.status = Status.Disputed;
        emit BountyDisputed(bountyId, reason);
    }

    /**
     * @notice Admin resolves a dispute. If payCreator=true, refund creator; else pay claimer.
     */
    function resolveDispute(uint256 bountyId, bool payCreator) external onlyOwner nonReentrant {
        BountyInfo storage b = _getBounty(bountyId);
        if (b.status != Status.Disputed) revert InvalidStatus(b.status, Status.Disputed);

        if (payCreator) {
            b.status = Status.Refunded;
            token.safeTransfer(b.creator, b.amount);
        } else {
            b.status = Status.Approved;
            uint256 fee = (b.amount * platformFeeBps) / BPS_DENOMINATOR;
            uint256 payout = b.amount - fee;
            token.safeTransfer(b.claimer, payout);
            if (fee > 0) {
                token.safeTransfer(platformWallet, fee);
            }
        }

        emit DisputeResolved(bountyId, payCreator);
    }

    // ── View ──

    function getBounty(uint256 bountyId) external view returns (BountyInfo memory) {
        return bounties[bountyId];
    }

    // ── Admin ──

    function setPlatformWallet(address _wallet) external onlyOwner {
        if (_wallet == address(0)) revert InvalidAddress();
        platformWallet = _wallet;
        emit PlatformWalletUpdated(_wallet);
    }

    function setPlatformFeeBps(uint16 _feeBps) external onlyOwner {
        if (_feeBps > 2000) revert InvalidFeeBps();
        platformFeeBps = _feeBps;
        emit PlatformFeeUpdated(_feeBps);
    }

    // ── Internal ──

    function _getBounty(uint256 bountyId) internal view returns (BountyInfo storage b) {
        b = bounties[bountyId];
        if (b.creator == address(0)) revert BountyNotFound();
    }
}
