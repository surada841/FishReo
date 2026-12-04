import { describe, expect, it } from "vitest";
import {
  addDemoTransactionBuyerInDb,
  cancelDemoAuctionInDb,
  confirmDemoAuctionInDb,
  createDemoAuctionInDb,
  createDemoTransactionInDb,
  decideDemoAuctionWeightInDb,
  deleteDemoFishermanInDb,
  getBuyerDirectory,
  getTransactionBuyerSummaries,
  getTransactionSummaries,
  placeDemoBidInDb,
  publishDemoAuctionInDb,
  recordDemoAuctionPaymentInDb,
  recordDemoPaymentInDb,
  registerDemoAccountInDb,
  submitDemoAuctionWeightInDb,
  updateDemoProfileInDb,
  upsertDemoFishermanInDb,
} from "@/lib/fishreo-demo-engine";
import { getAuctionPricingSummary } from "@/lib/fishreo-types";
import { createSeededDemoDatabase } from "@/lib/fishreo-sample-data";

describe("FishReo Demo Engine & Business Rules", () => {
  it("seeds boat and buyer role presets with interconnected sample data", () => {
    const db = createSeededDemoDatabase();
    const boats = db.profiles.filter((p) => p.role === "boat");
    const buyers = db.profiles.filter((p) => p.role === "buyer");

    expect(boats.length).toBeGreaterThanOrEqual(2);
    expect(buyers.length).toBeGreaterThanOrEqual(2);
    expect(db.auctions.length).toBeGreaterThanOrEqual(6);
    expect(db.direct_transactions.length).toBeGreaterThanOrEqual(3);
    expect(db.payments.length).toBeGreaterThanOrEqual(4);
    expect(db.fishermen.length).toBeGreaterThanOrEqual(7);
    expect(getBuyerDirectory(db).length).toBe(buyers.length);
  });

  it("enforces role and increment rules for auction creation and bidding", () => {
    const db = createSeededDemoDatabase();
    const boat = db.profiles.find((p) => p.user_id === "demo-boat-seahawk")!;
    const buyer = db.profiles.find((p) => p.user_id === "demo-buyer-bluefin")!;

    // Buyers cannot create auctions
    expect(() =>
      createDemoAuctionInDb(db, buyer, {
        fish_name: "Blue Marlin",
        estimated_quantity_kg: 100,
        starting_price: 50000,
        minimum_bid_increment: 1000,
        ends_at: new Date(Date.now() + 3_600_000).toISOString(),
        publish: true,
      }),
    ).toThrow(/Only boat accounts/);

    // Boat creates an auction
    const { db: db2, auctionId } = createDemoAuctionInDb(db, boat, {
      auction_name: "Test Lot",
      fish_name: "Cobia",
      estimated_quantity_kg: 120,
      starting_price: 40000,
      minimum_bid_increment: 2000,
      ends_at: new Date(Date.now() + 3_600_000).toISOString(),
      publish: false,
    });
    expect(db2.auctions.find((a) => a.id === auctionId)?.status).toBe("draft");

    // Publish draft
    const db3 = publishDemoAuctionInDb(db2, boat, auctionId);
    expect(db3.auctions.find((a) => a.id === auctionId)?.status).toBe("active");

    // Boat cannot bid on auction
    expect(() => placeDemoBidInDb(db3, boat, auctionId, 45000)).toThrow(/Only buyer accounts/);

    // Buyer bid below starting price fails
    expect(() => placeDemoBidInDb(db3, buyer, auctionId, 39000)).toThrow(/at least 40000/);

    // Valid opening bid succeeds
    const { db: db4 } = placeDemoBidInDb(db3, buyer, auctionId, 40000);

    // Subsequent bid below minimum increment fails
    const coastal = db4.profiles.find((p) => p.user_id === "demo-buyer-coastal")!;
    expect(() => placeDemoBidInDb(db4, coastal, auctionId, 41000)).toThrow(/at least 42000/);

    // Cannot cancel an auction once bids exist
    expect(() => cancelDemoAuctionInDb(db4, boat, auctionId)).toThrow(/cannot be cancelled/);
  });

  it("confirms ended auctions and computes winner from highest bid", () => {
    const db = createSeededDemoDatabase();
    const boat = db.profiles.find((p) => p.user_id === "demo-boat-seahawk")!;

    // Running auction cannot be confirmed early
    expect(() => confirmDemoAuctionInDb(db, boat, "auc-live-tuna")).toThrow(/still running/);

    // Ended auction confirms highest bidder
    const nextDb = confirmDemoAuctionInDb(db, boat, "auc-awaiting-pomfret");
    const confirmed = nextDb.auctions.find((a) => a.id === "auc-awaiting-pomfret")!;
    expect(confirmed.status).toBe("completed");
    expect(confirmed.winner_user_id).toBe("demo-buyer-coastal");
    expect(confirmed.winning_price).toBe(820);
    expect(confirmed.winning_rate_per_kg).toBe(820);
    expect(confirmed.weight_status).toBe("awaiting_buyer");
  });

  it("enforces buyer real-weight submission, boater approval before updating total price, and auction payment receipts", () => {
    const db = createSeededDemoDatabase();
    const boat = db.profiles.find((p) => p.user_id === "demo-boat-seahawk")!;
    const otherBoat = db.profiles.find((p) => p.role === "boat" && p.user_id !== boat.user_id)!;
    const winnerBuyer = db.profiles.find((p) => p.user_id === "demo-buyer-coastal")!;
    const otherBuyer = db.profiles.find((p) => p.user_id === "demo-buyer-bluefin")!;

    // Non-winner and boat owner cannot submit real weight
    expect(() => submitDemoAuctionWeightInDb(db, otherBuyer, "auc-completed-snapper", 275)).toThrow(
      /Only the winning buyer/,
    );
    expect(() => submitDemoAuctionWeightInDb(db, boat, "auc-completed-snapper", 275)).toThrow(
      /Only the winning buyer/,
    );

    // Winning buyer submits weighed kg (proposed), actual_weight_kg must stay unset until boater accepts
    const dbProposed = submitDemoAuctionWeightInDb(
      db,
      winnerBuyer,
      "auc-completed-snapper",
      278.5,
      "Harbour electronic scale reading",
    );
    const pendingLot = dbProposed.auctions.find((a) => a.id === "auc-completed-snapper")!;
    expect(pendingLot.weight_status).toBe("pending_boat_approval");
    expect(pendingLot.proposed_weight_kg).toBe(278.5);
    expect(pendingLot.actual_weight_kg ?? null).toBeNull();
    expect(pendingLot.final_total_price ?? null).toBeNull();

    const pendingPricing = getAuctionPricingSummary(pendingLot, dbProposed.auction_bids);
    expect(pendingPricing.isFinalized).toBe(false);
    expect(pendingPricing.ratePerKg).toBe(340);
    expect(pendingPricing.effectiveKg).toBe(260);
    expect(pendingPricing.proposedTotal).toBe(94690);

    // Non-initiating boat cannot accept/reject weighment
    expect(() =>
      decideDemoAuctionWeightInDb(dbProposed, otherBoat, "auc-completed-snapper", "accept"),
    ).toThrow(/Auction lot not found for your vessel/);

    // Initiating boat rejects -> status returns to awaiting_buyer and real weight stays null
    const dbRejected = decideDemoAuctionWeightInDb(
      dbProposed,
      boat,
      "auc-completed-snapper",
      "reject",
      "Please re-weigh with ice drained",
    );
    const rejectedLot = dbRejected.auctions.find((a) => a.id === "auc-completed-snapper")!;
    expect(rejectedLot.weight_status).toBe("awaiting_buyer");
    expect(rejectedLot.actual_weight_kg).toBeNull();
    expect(rejectedLot.final_total_price).toBeNull();

    // Buyer re-submits 275 kg -> Boat accepts -> real weight and total price update for both sides
    const dbReweighed = submitDemoAuctionWeightInDb(
      dbRejected,
      winnerBuyer,
      "auc-completed-snapper",
      275,
    );
    const dbAccepted = decideDemoAuctionWeightInDb(
      dbReweighed,
      boat,
      "auc-completed-snapper",
      "accept",
    );
    const acceptedLot = dbAccepted.auctions.find((a) => a.id === "auc-completed-snapper")!;
    expect(acceptedLot.weight_status).toBe("accepted");
    expect(acceptedLot.actual_weight_kg).toBe(275);
    expect(acceptedLot.final_total_price).toBe(93500);

    const acceptedPricing = getAuctionPricingSummary(acceptedLot, dbAccepted.auction_bids);
    expect(acceptedPricing.isFinalized).toBe(true);
    expect(acceptedPricing.finalTotal).toBe(93500);

    // Record partial & final auction payments against calculated 93,500
    expect(() =>
      recordDemoAuctionPaymentInDb(dbAccepted, boat, {
        auction_id: "auc-completed-snapper",
        amount: 94000,
        payment_mode: "upi",
      }),
    ).toThrow(/exceeds auction balance due/);

    const { db: dbPartial } = recordDemoAuctionPaymentInDb(dbAccepted, boat, {
      auction_id: "auc-completed-snapper",
      amount: 50000,
      payment_mode: "upi",
      reference_number: "UTR-SNP-01",
    });
    const { db: dbFull } = recordDemoAuctionPaymentInDb(dbPartial, boat, {
      auction_id: "auc-completed-snapper",
      amount: 43500,
      payment_mode: "bank_transfer",
    });
    const totalPaid = (dbFull.auction_payments ?? [])
      .filter((p) => p.auction_id === "auc-completed-snapper")
      .reduce((s, p) => s + p.amount, 0);
    expect(totalPaid).toBe(93500);
  });

  it("validates direct transactions and partial-to-full payment settlements", () => {
    const db = createSeededDemoDatabase();
    const boat = db.profiles.find((p) => p.user_id === "demo-boat-seahawk")!;

    // Exceeding available catch weight throws
    expect(() =>
      createDemoTransactionInDb(db, boat, {
        transaction_name: "Overallocated Lot",
        fish_name: "Mackerel",
        total_kg: 100,
        base_price_per_kg: 200,
        buyer_allocations: [
          { buyer_user_id: "demo-buyer-coastal", purchased_kg: 120, price_per_kg: 200 },
        ],
        fishermen: [],
      }),
    ).toThrow(/exceed the available catch/);

    // Create valid direct sale with 1 registered buyer + 1 fisherman
    const { db: db2, transactionId } = createDemoTransactionInDb(db, boat, {
      transaction_name: "Evening Dock Split",
      fish_name: "Pearl Spot",
      total_kg: 100,
      base_price_per_kg: 300,
      buyer_allocations: [
        { buyer_user_id: "demo-buyer-coastal", purchased_kg: 80, price_per_kg: 300 },
      ],
      fishermen: [{ name: "Rajan", mobile: "+91 90000 11111", kg_contributed: 80 }],
    });

    const summary = getTransactionSummaries(db2, boat.user_id).find(
      (s) => s.transaction_id === transactionId,
    )!;
    expect(summary.total_amount).toBe(24000);
    expect(summary.remaining_kg).toBe(20);
    expect(summary.payment_status).toBe("not_paid");

    const buyerRow = getTransactionBuyerSummaries(db2, boat.user_id).find(
      (b) => b.transaction_id === transactionId,
    )!;

    // Overpayment rejected
    expect(() =>
      recordDemoPaymentInDb(db2, boat, {
        transaction_buyer_id: buyerRow.transaction_buyer_id,
        amount: 25000,
        payment_mode: "upi",
      }),
    ).toThrow(/exceeds the outstanding balance/);

    // Partial payment
    const { db: db3 } = recordDemoPaymentInDb(db2, boat, {
      transaction_buyer_id: buyerRow.transaction_buyer_id,
      amount: 10000,
      payment_mode: "upi",
      reference_number: "UTR123",
    });
    expect(
      getTransactionBuyerSummaries(db3, boat.user_id).find(
        (b) => b.transaction_buyer_id === buyerRow.transaction_buyer_id,
      )?.payment_status,
    ).toBe("partially_paid");

    // Final payment
    const { db: db4 } = recordDemoPaymentInDb(db3, boat, {
      transaction_buyer_id: buyerRow.transaction_buyer_id,
      amount: 14000,
      payment_mode: "cash",
    });
    expect(
      getTransactionBuyerSummaries(db4, boat.user_id).find(
        (b) => b.transaction_buyer_id === buyerRow.transaction_buyer_id,
      )?.payment_status,
    ).toBe("fully_paid");
  });

  it("handles fisherman CRUD, new demo registration, and profile validation", () => {
    const db = createSeededDemoDatabase();
    const { db: db2, profile: newBoat } = registerDemoAccountInDb(db, {
      role: "boat",
      email: "newboat@fishreo.demo",
      password: "password123",
      mobile: "+91 91234 56789",
      boat_name: "MV Silver Wave",
      boat_license_number: "KL-01-FV-9988",
      owner_name: "Kiran Das",
    });

    const db3 = upsertDemoFishermanInDb(db2, newBoat, {
      name: "Babu Rao",
      mobile: "+91 98111 22334",
      kg_contributed: 55,
    });
    const added = db3.fishermen.find((f) => f.owner_user_id === newBoat.user_id)!;
    expect(added.name).toBe("Babu Rao");

    const db4 = deleteDemoFishermanInDb(db3, newBoat, added.id);
    expect(db4.fishermen.some((f) => f.id === added.id)).toBe(false);

    const { profile: updated } = updateDemoProfileInDb(db4, newBoat, {
      display_name: "Kiran Das",
      mobile: "+91 91234 56789",
      address: "Vizhinjam Harbour",
      boat_name: "MV Silver Wave II",
      boat_license_number: "KL-01-FV-9988",
      owner_name: "Kiran Das",
    });
    expect(updated.boat_name).toBe("MV Silver Wave II");
    expect(updated.address).toBe("Vizhinjam Harbour");
  });

  it("adds a new walk-in or registered buyer to an existing direct sale and expands lot weight when permitted", () => {
    const db = createSeededDemoDatabase();
    const boat = db.profiles.find((p) => p.user_id === "demo-boat-seahawk")!;

    // Reject exceeding remaining kg when expand_lot_if_needed is false
    expect(() =>
      addDemoTransactionBuyerInDb(db, boat, {
        transaction_id: "txn-seahawk-sardine",
        buyer_user_id: null,
        buyer_company_name: "Kochi Fish Mart",
        buyer_name: "Arjun Nair",
        mobile: "+91 98470 77889",
        purchased_kg: 50,
        price_per_kg: 135,
        expand_lot_if_needed: false,
      }),
    ).toThrow(/exceeds remaining catch/);

    // Expand lot total catch from 600 kg -> 650 kg when approved
    const { db: db2 } = addDemoTransactionBuyerInDb(db, boat, {
      transaction_id: "txn-seahawk-sardine",
      buyer_user_id: null,
      buyer_company_name: "Kochi Fish Mart",
      buyer_name: "Arjun Nair",
      mobile: "+91 98470 77889",
      purchased_kg: 50,
      price_per_kg: 135,
      expand_lot_if_needed: true,
    });

    const summary = getTransactionSummaries(db2, boat.user_id).find(
      (s) => s.transaction_id === "txn-seahawk-sardine",
    )!;
    expect(summary.total_kg).toBe(650);
    expect(summary.sold_kg).toBe(650);
    expect(summary.total_amount).toBe(83000);
    const addedBuyer = getTransactionBuyerSummaries(db2, boat.user_id).find(
      (b) =>
        b.transaction_id === "txn-seahawk-sardine" && b.buyer_company_name === "Kochi Fish Mart",
    );
    expect(addedBuyer).toBeDefined();
    expect(addedBuyer?.purchased_kg).toBe(50);
  });
});
