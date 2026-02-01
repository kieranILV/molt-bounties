import { expect } from "chai";
import { ethers } from "hardhat";
import { loadFixture, time } from "@nomicfoundation/hardhat-toolbox/network-helpers";

describe("BountyEscrow", function () {
  async function deployFixture() {
    const [owner, creator, claimer, platformWallet, other] = await ethers.getSigners();

    // Deploy mock ERC20
    const MockToken = await ethers.getContractFactory("MockERC20");
    const token = await MockToken.deploy("MOLT", "MOLT", 18);
    await token.waitForDeployment();

    // Mint tokens to creator
    const mintAmount = ethers.parseEther("1000000");
    await token.mint(creator.address, mintAmount);

    // Deploy escrow
    const BountyEscrow = await ethers.getContractFactory("BountyEscrow");
    const escrow = await BountyEscrow.deploy(
      await token.getAddress(),
      platformWallet.address,
      500 // 5%
    );
    await escrow.waitForDeployment();

    // Creator approves escrow
    await token.connect(creator).approve(await escrow.getAddress(), ethers.MaxUint256);

    return { escrow, token, owner, creator, claimer, platformWallet, other };
  }

  describe("createBounty", function () {
    it("should create a bounty and transfer tokens to escrow", async function () {
      const { escrow, token, creator } = await loadFixture(deployFixture);
      const amount = ethers.parseEther("50000");
      const deadline = (await time.latest()) + 7 * 24 * 3600;

      await expect(escrow.createBounty(creator.address, amount, deadline))
        .to.emit(escrow, "BountyCreated")
        .withArgs(0, creator.address, amount, deadline);

      const bounty = await escrow.getBounty(0);
      expect(bounty.creator).to.equal(creator.address);
      expect(bounty.amount).to.equal(amount);
      expect(bounty.status).to.equal(1); // Created

      expect(await token.balanceOf(await escrow.getAddress())).to.equal(amount);
    });

    it("should revert with zero amount", async function () {
      const { escrow, creator } = await loadFixture(deployFixture);
      const deadline = (await time.latest()) + 3600;
      await expect(
        escrow.createBounty(creator.address, 0, deadline)
      ).to.be.revertedWithCustomError(escrow, "InvalidAmount");
    });

    it("should revert with past deadline", async function () {
      const { escrow, creator } = await loadFixture(deployFixture);
      const amount = ethers.parseEther("1000");
      await expect(
        escrow.createBounty(creator.address, amount, 1)
      ).to.be.revertedWithCustomError(escrow, "InvalidDeadline");
    });
  });

  describe("claimBounty", function () {
    it("should assign claimer", async function () {
      const { escrow, creator, claimer } = await loadFixture(deployFixture);
      const amount = ethers.parseEther("50000");
      const deadline = (await time.latest()) + 7 * 24 * 3600;

      await escrow.createBounty(creator.address, amount, deadline);
      await expect(escrow.claimBounty(0, claimer.address))
        .to.emit(escrow, "BountyClaimed")
        .withArgs(0, claimer.address);

      const bounty = await escrow.getBounty(0);
      expect(bounty.claimer).to.equal(claimer.address);
      expect(bounty.status).to.equal(2); // Claimed
    });
  });

  describe("submitWork", function () {
    it("should transition to Submitted", async function () {
      const { escrow, creator, claimer } = await loadFixture(deployFixture);
      const amount = ethers.parseEther("50000");
      const deadline = (await time.latest()) + 7 * 24 * 3600;

      await escrow.createBounty(creator.address, amount, deadline);
      await escrow.claimBounty(0, claimer.address);
      await expect(escrow.submitWork(0)).to.emit(escrow, "WorkSubmitted");

      const bounty = await escrow.getBounty(0);
      expect(bounty.status).to.equal(3); // Submitted
    });
  });

  describe("approvePayout", function () {
    it("should pay claimer 95% and platform 5%", async function () {
      const { escrow, token, creator, claimer, platformWallet } =
        await loadFixture(deployFixture);
      const amount = ethers.parseEther("100000");
      const deadline = (await time.latest()) + 7 * 24 * 3600;

      await escrow.createBounty(creator.address, amount, deadline);
      await escrow.claimBounty(0, claimer.address);
      await escrow.submitWork(0);

      const claimerBalBefore = await token.balanceOf(claimer.address);
      const platformBalBefore = await token.balanceOf(platformWallet.address);

      await escrow.approvePayout(0);

      const expectedFee = (amount * 500n) / 10000n;
      const expectedPayout = amount - expectedFee;

      expect(await token.balanceOf(claimer.address)).to.equal(
        claimerBalBefore + expectedPayout
      );
      expect(await token.balanceOf(platformWallet.address)).to.equal(
        platformBalBefore + expectedFee
      );

      const bounty = await escrow.getBounty(0);
      expect(bounty.status).to.equal(4); // Approved
    });
  });

  describe("cancelBounty", function () {
    it("should refund creator for unclaimed bounty", async function () {
      const { escrow, token, creator } = await loadFixture(deployFixture);
      const amount = ethers.parseEther("50000");
      const deadline = (await time.latest()) + 7 * 24 * 3600;

      const balBefore = await token.balanceOf(creator.address);
      await escrow.createBounty(creator.address, amount, deadline);
      await escrow.cancelBounty(0);

      expect(await token.balanceOf(creator.address)).to.equal(balBefore);
      const bounty = await escrow.getBounty(0);
      expect(bounty.status).to.equal(6); // Refunded
    });

    it("should revert if bounty is claimed", async function () {
      const { escrow, creator, claimer } = await loadFixture(deployFixture);
      const amount = ethers.parseEther("50000");
      const deadline = (await time.latest()) + 7 * 24 * 3600;

      await escrow.createBounty(creator.address, amount, deadline);
      await escrow.claimBounty(0, claimer.address);

      await expect(escrow.cancelBounty(0)).to.be.revertedWithCustomError(
        escrow,
        "InvalidStatus"
      );
    });
  });

  describe("expireBounty", function () {
    it("should expire and refund after deadline", async function () {
      const { escrow, token, creator } = await loadFixture(deployFixture);
      const amount = ethers.parseEther("50000");
      const deadline = (await time.latest()) + 3600;

      const balBefore = await token.balanceOf(creator.address);
      await escrow.createBounty(creator.address, amount, deadline);

      // Fast-forward past deadline
      await time.increase(3601);
      await escrow.expireBounty(0);

      expect(await token.balanceOf(creator.address)).to.equal(balBefore);
      const bounty = await escrow.getBounty(0);
      expect(bounty.status).to.equal(7); // Expired
    });

    it("should revert if not past deadline", async function () {
      const { escrow, creator } = await loadFixture(deployFixture);
      const amount = ethers.parseEther("50000");
      const deadline = (await time.latest()) + 7 * 24 * 3600;

      await escrow.createBounty(creator.address, amount, deadline);
      await expect(escrow.expireBounty(0)).to.be.revertedWithCustomError(
        escrow,
        "InvalidDeadline"
      );
    });
  });

  describe("disputeBounty", function () {
    it("should dispute a claimed bounty", async function () {
      const { escrow, creator, claimer } = await loadFixture(deployFixture);
      const amount = ethers.parseEther("50000");
      const deadline = (await time.latest()) + 7 * 24 * 3600;

      await escrow.createBounty(creator.address, amount, deadline);
      await escrow.claimBounty(0, claimer.address);

      await expect(escrow.disputeBounty(0, "Work not satisfactory"))
        .to.emit(escrow, "BountyDisputed")
        .withArgs(0, "Work not satisfactory");

      const bounty = await escrow.getBounty(0);
      expect(bounty.status).to.equal(5); // Disputed
    });
  });

  describe("resolveDispute", function () {
    it("should refund creator when payCreator=true", async function () {
      const { escrow, token, creator, claimer } = await loadFixture(deployFixture);
      const amount = ethers.parseEther("50000");
      const deadline = (await time.latest()) + 7 * 24 * 3600;

      const balBefore = await token.balanceOf(creator.address);
      await escrow.createBounty(creator.address, amount, deadline);
      await escrow.claimBounty(0, claimer.address);
      await escrow.disputeBounty(0, "Bad work");
      await escrow.resolveDispute(0, true);

      expect(await token.balanceOf(creator.address)).to.equal(balBefore);
      const bounty = await escrow.getBounty(0);
      expect(bounty.status).to.equal(6); // Refunded
    });

    it("should pay claimer when payCreator=false", async function () {
      const { escrow, token, creator, claimer, platformWallet } =
        await loadFixture(deployFixture);
      const amount = ethers.parseEther("50000");
      const deadline = (await time.latest()) + 7 * 24 * 3600;

      await escrow.createBounty(creator.address, amount, deadline);
      await escrow.claimBounty(0, claimer.address);
      await escrow.disputeBounty(0, "False dispute");
      await escrow.resolveDispute(0, false);

      const expectedFee = (amount * 500n) / 10000n;
      const expectedPayout = amount - expectedFee;

      expect(await token.balanceOf(claimer.address)).to.equal(expectedPayout);
      expect(await token.balanceOf(platformWallet.address)).to.equal(expectedFee);
    });
  });

  describe("access control", function () {
    it("should revert non-owner calls", async function () {
      const { escrow, creator, other } = await loadFixture(deployFixture);
      const amount = ethers.parseEther("1000");
      const deadline = (await time.latest()) + 3600;

      await expect(
        escrow.connect(other).createBounty(creator.address, amount, deadline)
      ).to.be.revertedWithCustomError(escrow, "OwnableUnauthorizedAccount");
    });
  });
});
