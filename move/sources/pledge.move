/// Kanji reading pledges.
///
/// A reader locks a coin (in production flow: DBUSDC obtained from a
/// DeepBook SUI -> DBUSDC swap in the same PTB) into a shared `Pledge<T>`.
/// The amount is split equally across milestones, remainder to the last.
/// The server holding `VerifierCap` records a pass after a successful AI
/// check-in, which pays that milestone's share back to the reader at once.
/// After the final deadline a 48-hour grace period runs. During grace
/// the reader may dispute a milestone result, which holds settlement
/// on-chain until a reviewer resolves it. Only after grace, with no
/// open dispute, may anyone settle: whatever remains (exactly the
/// unpassed shares) goes to the charity address in `Config`.
/// Testnet only. No real money.
module kanji::pledge;

use std::string::String;
use sui::balance::{Self, Balance};
use sui::clock::{Self, Clock};
use sui::coin::{Self, Coin};
use sui::event;

// === Status codes ===
const STATUS_ACTIVE: u8 = 0;
const STATUS_SETTLED: u8 = 1;
const STATUS_CANCELLED: u8 = 2;

// === Errors ===
const EPaused: u64 = 1;
const EZeroAmount: u64 = 2;
const ENoMilestones: u64 = 3;
const EDeadlineNotFuture: u64 = 4;
const EDoublePass: u64 = 5;
const ENotActive: u64 = 6;
const EBadMilestoneIndex: u64 = 7;
const ENotReader: u64 = 8;
const ECancelWindowClosed: u64 = 9;
const EAlreadyPassedSome: u64 = 10;
const EDeadlineNotLater: u64 = 11;
const ESettleTooEarly: u64 = 12;
const ENoRemainder: u64 = 13;
const ENotAllPassed: u64 = 14;
const EBadgeAlreadyMinted: u64 = 15;
const EDeadlinePassed: u64 = 16;
const ESealNotAuthorized: u64 = 17;
const ESealBadIdentity: u64 = 18;
const EDisputeAlreadyOpen: u64 = 19;
const ENoOpenDispute: u64 = 20;
const EDisputeHold: u64 = 21;
const EDisputeWindowClosed: u64 = 22;
const EMilestoneAlreadyPassed: u64 = 23;

const CANCEL_WINDOW_MS: u64 = 86_400_000; // 24h
/// Fair-payout grace: settlement cannot run until 48 hours after the
/// final deadline, and an open dispute holds it beyond that.
const GRACE_MS: u64 = 172_800_000; // 48h

// === Objects ===

/// Shared configuration. `charity` starts as the deployer (a placeholder)
/// and must be set to the real charity address via `set_charity` before
/// any real use. `verifier` is the server address allowed (besides the
/// reader) to decrypt Seal transcripts for a pledge.
public struct Config has key {
    id: UID,
    charity: address,
    verifier: address,
    reviewer: address,
    admin: address,
    paused: bool,
}

/// Held by the server. Possession is the authority to record passes and
/// extend deadlines; there is no other caller check to bypass.
public struct VerifierCap has key, store {
    id: UID,
}

/// Held by the operator. Authority for charity / pause / verifier changes.
public struct AdminCap has key, store {
    id: UID,
}

/// Held by the human reviewer (server operator on testnet). Authority
/// to resolve a reader dispute: uphold pays the milestone share,
/// reject clears the settlement hold without paying.
public struct ReviewerCap has key, store {
    id: UID,
}

public struct Pledge<phantom T> has key {
    id: UID,
    reader: address,
    book_id: String,
    balance: Balance<T>,
    total_amount: u64,
    milestone_amounts: vector<u64>,
    passed: vector<bool>,
    disputed: vector<bool>,
    transcript_hashes: vector<vector<u8>>,
    created_ms: u64,
    final_deadline_ms: u64,
    status: u8,
    badge_minted: bool,
}

/// Completion badge. `key` only, no `store`: it cannot be transferred
/// through a PTB TransferObjects command, so it stays with the reader.
public struct Badge has key {
    id: UID,
    pledge_id: ID,
    reader: address,
    book_id: String,
    milestones: u64,
}

// === Events ===

public struct PledgeCreated has copy, drop {
    pledge_id: ID,
    reader: address,
    book_id: String,
    total_amount: u64,
    milestones: u64,
    final_deadline_ms: u64,
}

public struct MilestonePassed has copy, drop {
    pledge_id: ID,
    reader: address,
    milestone_index: u64,
    amount_paid: u64,
    transcript_hash: vector<u8>,
}

public struct PledgeCancelled has copy, drop {
    pledge_id: ID,
    reader: address,
    amount_refunded: u64,
}

public struct DeadlineExtended has copy, drop {
    pledge_id: ID,
    old_deadline_ms: u64,
    new_deadline_ms: u64,
}

public struct PledgeSettled has copy, drop {
    pledge_id: ID,
    reader: address,
    charity: address,
    amount_to_charity: u64,
}

public struct BadgeMinted has copy, drop {
    badge_id: ID,
    pledge_id: ID,
    reader: address,
    book_id: String,
}

public struct DisputeOpened has copy, drop {
    pledge_id: ID,
    reader: address,
    milestone_index: u64,
}

public struct DisputeResolved has copy, drop {
    pledge_id: ID,
    reader: address,
    milestone_index: u64,
    upheld: bool,
    amount_paid: u64,
}

public struct CharitySet has copy, drop {
    old_charity: address,
    new_charity: address,
}

public struct VerifierSet has copy, drop {
    old_verifier: address,
    new_verifier: address,
}

public struct PausedSet has copy, drop {
    paused: bool,
}

// === Init ===

fun init(ctx: &mut TxContext) {
    let sender = tx_context::sender(ctx);
    let config = Config {
        id: object::new(ctx),
        // Placeholder until set_charity points at the real charity.
        charity: sender,
        verifier: sender,
        reviewer: sender,
        admin: sender,
        paused: false,
    };
    transfer::share_object(config);
    transfer::public_transfer(VerifierCap { id: object::new(ctx) }, sender);
    transfer::public_transfer(AdminCap { id: object::new(ctx) }, sender);
    transfer::public_transfer(ReviewerCap { id: object::new(ctx) }, sender);
}

#[test_only]
public fun init_for_testing(ctx: &mut TxContext) {
    init(ctx)
}

// === Core ===

/// Lock `coin` into a new shared pledge. Equal split across
/// `milestone_count`, remainder added to the last milestone.
/// Caller (web half) performs the DeepBook swap earlier in the same PTB
/// and passes the resulting DBUSDC coin here.
public fun create_pledge<T>(
    config: &Config,
    coin: Coin<T>,
    book_id: String,
    milestone_count: u64,
    final_deadline_ms: u64,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    assert!(!config.paused, EPaused);
    let total = coin::value(&coin);
    assert!(total > 0, EZeroAmount);
    assert!(milestone_count >= 1, ENoMilestones);
    let now = clock::timestamp_ms(clock);
    assert!(final_deadline_ms > now, EDeadlineNotFuture);

    let share = total / milestone_count;
    let remainder = total % milestone_count;
    let mut milestone_amounts = vector[];
    let mut passed = vector[];
    let mut disputed = vector[];
    let mut transcript_hashes = vector[];
    let mut i = 0;
    while (i < milestone_count) {
        let amt = if (i == milestone_count - 1) { share + remainder } else { share };
        vector::push_back(&mut milestone_amounts, amt);
        vector::push_back(&mut passed, false);
        vector::push_back(&mut disputed, false);
        vector::push_back(&mut transcript_hashes, vector[]);
        i = i + 1;
    };

    let reader = tx_context::sender(ctx);
    let pledge = Pledge<T> {
        id: object::new(ctx),
        reader,
        book_id,
        balance: coin::into_balance(coin),
        total_amount: total,
        milestone_amounts,
        passed,
        disputed,
        transcript_hashes,
        created_ms: now,
        final_deadline_ms,
        status: STATUS_ACTIVE,
        badge_minted: false,
    };
    event::emit(PledgeCreated {
        pledge_id: object::id(&pledge),
        reader,
        book_id: pledge.book_id,
        total_amount: total,
        milestones: milestone_count,
        final_deadline_ms,
    });
    transfer::share_object(pledge);
}

/// Server records a passed AI check-in. Pays that milestone's share to
/// the reader immediately. Each milestone can pass exactly once. A pass
/// may land up to the end of the 48-hour grace period, and while a
/// dispute on that milestone is open it may land at any time before
/// settlement, so an earned share is never lost to a slow payout.
public fun record_pass<T>(
    _cap: &VerifierCap,
    pledge: &mut Pledge<T>,
    milestone_index: u64,
    transcript_hash: vector<u8>,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    assert!(pledge.status == STATUS_ACTIVE, ENotActive);
    let n = vector::length(&pledge.passed);
    assert!(milestone_index < n, EBadMilestoneIndex);
    let dispute_open = *vector::borrow(&pledge.disputed, milestone_index);
    assert!(
        dispute_open
            || clock::timestamp_ms(clock) <= pledge.final_deadline_ms + GRACE_MS,
        EDeadlinePassed,
    );
    assert!(!*vector::borrow(&pledge.passed, milestone_index), EDoublePass);

    *vector::borrow_mut(&mut pledge.passed, milestone_index) = true;
    *vector::borrow_mut(&mut pledge.disputed, milestone_index) = false;
    *vector::borrow_mut(&mut pledge.transcript_hashes, milestone_index) = transcript_hash;

    let amount = *vector::borrow(&pledge.milestone_amounts, milestone_index);
    if (amount > 0) {
        let paid = coin::from_balance(balance::split(&mut pledge.balance, amount), ctx);
        transfer::public_transfer(paid, pledge.reader);
    };
    event::emit(MilestonePassed {
        pledge_id: object::id(pledge),
        reader: pledge.reader,
        milestone_index,
        amount_paid: amount,
        transcript_hash,
    });
}

/// Reader cancels within 24h of creation, only if nothing has passed.
/// Full refund.
public fun cancel<T>(pledge: &mut Pledge<T>, clock: &Clock, ctx: &mut TxContext) {
    assert!(tx_context::sender(ctx) == pledge.reader, ENotReader);
    assert!(pledge.status == STATUS_ACTIVE, ENotActive);
    assert!(
        clock::timestamp_ms(clock) <= pledge.created_ms + CANCEL_WINDOW_MS,
        ECancelWindowClosed,
    );
    let mut i = 0;
    while (i < vector::length(&pledge.passed)) {
        assert!(!*vector::borrow(&pledge.passed, i), EAlreadyPassedSome);
        assert!(!*vector::borrow(&pledge.disputed, i), EDisputeHold);
        i = i + 1;
    };
    pledge.status = STATUS_CANCELLED;
    let amount = balance::value(&pledge.balance);
    if (amount > 0) {
        let refund = coin::from_balance(balance::split(&mut pledge.balance, amount), ctx);
        transfer::public_transfer(refund, pledge.reader);
    };
    event::emit(PledgeCancelled {
        pledge_id: object::id(pledge),
        reader: pledge.reader,
        amount_refunded: amount,
    });
}

/// Server extends the final deadline (e.g. after an outage). Later only.
public fun extend_deadline<T>(
    _cap: &VerifierCap,
    pledge: &mut Pledge<T>,
    new_deadline_ms: u64,
    _ctx: &mut TxContext,
) {
    assert!(pledge.status == STATUS_ACTIVE, ENotActive);
    assert!(new_deadline_ms > pledge.final_deadline_ms, EDeadlineNotLater);
    let old = pledge.final_deadline_ms;
    pledge.final_deadline_ms = new_deadline_ms;
    event::emit(DeadlineExtended {
        pledge_id: object::id(pledge),
        old_deadline_ms: old,
        new_deadline_ms,
    });
}

/// Anyone may settle after the final deadline plus the 48-hour grace
/// period, and only with no open dispute. The remaining balance is
/// exactly the unpassed shares and goes to the configured charity.
/// Aborts if fully passed (zero remainder): nothing to settle.
public fun settle<T>(
    config: &Config,
    pledge: &mut Pledge<T>,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    assert!(pledge.status == STATUS_ACTIVE, ENotActive);
    assert!(
        clock::timestamp_ms(clock) > pledge.final_deadline_ms + GRACE_MS,
        ESettleTooEarly,
    );
    let mut i = 0;
    while (i < vector::length(&pledge.disputed)) {
        assert!(!*vector::borrow(&pledge.disputed, i), EDisputeHold);
        i = i + 1;
    };
    let amount = balance::value(&pledge.balance);
    assert!(amount > 0, ENoRemainder);
    pledge.status = STATUS_SETTLED;
    let to_charity = coin::from_balance(balance::split(&mut pledge.balance, amount), ctx);
    transfer::public_transfer(to_charity, config.charity);
    event::emit(PledgeSettled {
        pledge_id: object::id(pledge),
        reader: pledge.reader,
        charity: config.charity,
        amount_to_charity: amount,
    });
}

/// Reader disputes a milestone result. Opens an on-chain hold that
/// blocks settlement until a reviewer resolves it. The dispute window
/// runs until the end of the 48-hour grace period; a dispute opened in
/// time holds settlement beyond grace until resolved. One open dispute
/// per milestone, reader only, and not for a milestone already paid.
public fun open_dispute<T>(
    pledge: &mut Pledge<T>,
    milestone_index: u64,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    assert!(tx_context::sender(ctx) == pledge.reader, ENotReader);
    assert!(pledge.status == STATUS_ACTIVE, ENotActive);
    assert!(
        clock::timestamp_ms(clock) <= pledge.final_deadline_ms + GRACE_MS,
        EDisputeWindowClosed,
    );
    let n = vector::length(&pledge.passed);
    assert!(milestone_index < n, EBadMilestoneIndex);
    assert!(!*vector::borrow(&pledge.passed, milestone_index), EMilestoneAlreadyPassed);
    assert!(!*vector::borrow(&pledge.disputed, milestone_index), EDisputeAlreadyOpen);
    *vector::borrow_mut(&mut pledge.disputed, milestone_index) = true;
    event::emit(DisputeOpened {
        pledge_id: object::id(pledge),
        reader: pledge.reader,
        milestone_index,
    });
}

/// Reviewer resolves an open dispute. Uphold pays the milestone share
/// to the reader and marks it passed; reject clears the hold without
/// paying, so settlement may proceed once grace has also ended.
public fun resolve_dispute<T>(
    _cap: &ReviewerCap,
    pledge: &mut Pledge<T>,
    milestone_index: u64,
    upheld: bool,
    ctx: &mut TxContext,
) {
    assert!(pledge.status == STATUS_ACTIVE, ENotActive);
    let n = vector::length(&pledge.passed);
    assert!(milestone_index < n, EBadMilestoneIndex);
    assert!(*vector::borrow(&pledge.disputed, milestone_index), ENoOpenDispute);
    *vector::borrow_mut(&mut pledge.disputed, milestone_index) = false;
    let mut amount_paid = 0;
    if (upheld) {
        assert!(!*vector::borrow(&pledge.passed, milestone_index), EDoublePass);
        *vector::borrow_mut(&mut pledge.passed, milestone_index) = true;
        amount_paid = *vector::borrow(&pledge.milestone_amounts, milestone_index);
        if (amount_paid > 0) {
            let paid = coin::from_balance(
                balance::split(&mut pledge.balance, amount_paid),
                ctx,
            );
            transfer::public_transfer(paid, pledge.reader);
        };
    };
    event::emit(DisputeResolved {
        pledge_id: object::id(pledge),
        reader: pledge.reader,
        milestone_index,
        upheld,
        amount_paid,
    });
}

/// Reader mints the non-transferable completion badge once every
/// milestone has passed. Exactly once per pledge.
public fun mint_badge<T>(pledge: &mut Pledge<T>, ctx: &mut TxContext) {
    assert!(tx_context::sender(ctx) == pledge.reader, ENotReader);
    assert!(pledge.status == STATUS_ACTIVE, ENotActive);
    assert!(!pledge.badge_minted, EBadgeAlreadyMinted);
    let n = vector::length(&pledge.passed);
    let mut i = 0;
    while (i < n) {
        assert!(*vector::borrow(&pledge.passed, i), ENotAllPassed);
        i = i + 1;
    };
    pledge.badge_minted = true;
    let badge = Badge {
        id: object::new(ctx),
        pledge_id: object::id(pledge),
        reader: pledge.reader,
        book_id: pledge.book_id,
        milestones: n,
    };
    event::emit(BadgeMinted {
        badge_id: object::id(&badge),
        pledge_id: object::id(pledge),
        reader: pledge.reader,
        book_id: pledge.book_id,
    });
    // Internal transfer: Badge has no `store`, so no PTB can move it on.
    transfer::transfer(badge, pledge.reader);
}

// === Seal policy ===

/// Seal access policy for AI check-in transcripts.
///
/// Identity format (exact, for the web half): the Seal `id` passed to
/// `sealClient.encrypt({ packageId, id, ... })` is the 32 raw bytes of
/// the pledge object ID (hex string without `0x`, i.e.
/// `pledgeId.slice(2)`). Seal internally prefixes the package ID.
/// This function receives that same 32-byte `id` and approves only if
/// it equals this pledge's object ID bytes AND the transaction sender
/// is the pledge reader or the verifier address stored in Config.
/// Key servers dry-run a PTB calling this function; abort = no key share.
entry fun seal_approve_transcript<T>(
    id: vector<u8>,
    config: &Config,
    pledge: &Pledge<T>,
    ctx: &TxContext,
) {
    assert!(id == object::id_to_bytes(&object::id(pledge)), ESealBadIdentity);
    let sender = tx_context::sender(ctx);
    assert!(sender == pledge.reader || sender == config.verifier, ESealNotAuthorized);
}

/// Seal access policy for private reading-journal notes.
///
/// Identity format: the Seal `id` is the 32 raw bytes of the reader
/// address (hex without `0x`). Approves only when the id equals the
/// claimed reader address AND the sender is that reader or the verifier
/// address in Config (the server decrypts only after its own owner
/// session check, the same operator trust as transcripts). Any other
/// signer is denied by the key servers.
entry fun seal_approve_journal(
    id: vector<u8>,
    config: &Config,
    reader: address,
    ctx: &TxContext,
) {
    assert!(id == sui::address::to_bytes(reader), ESealBadIdentity);
    let sender = tx_context::sender(ctx);
    assert!(sender == reader || sender == config.verifier, ESealNotAuthorized);
}

// === Admin ===

public fun set_charity(
    _cap: &AdminCap,
    config: &mut Config,
    new_charity: address,
    _ctx: &mut TxContext,
) {
    let old = config.charity;
    config.charity = new_charity;
    event::emit(CharitySet { old_charity: old, new_charity });
}

public fun set_verifier(
    _cap: &AdminCap,
    config: &mut Config,
    new_verifier: address,
    _ctx: &mut TxContext,
) {
    let old = config.verifier;
    config.verifier = new_verifier;
    event::emit(VerifierSet { old_verifier: old, new_verifier });
}

public fun set_paused(
    _cap: &AdminCap,
    config: &mut Config,
    paused: bool,
    _ctx: &mut TxContext,
) {
    config.paused = paused;
    event::emit(PausedSet { paused });
}

// === Read helpers (for web half / tests) ===

public fun config_charity(config: &Config): address { config.charity }
public fun config_verifier(config: &Config): address { config.verifier }
public fun config_reviewer(config: &Config): address { config.reviewer }
public fun grace_ms(): u64 { GRACE_MS }
public fun config_paused(config: &Config): bool { config.paused }
public fun pledge_reader<T>(pledge: &Pledge<T>): address { pledge.reader }
public fun pledge_status<T>(pledge: &Pledge<T>): u8 { pledge.status }
public fun pledge_balance_value<T>(pledge: &Pledge<T>): u64 { balance::value(&pledge.balance) }
public fun pledge_total_amount<T>(pledge: &Pledge<T>): u64 { pledge.total_amount }
public fun pledge_milestone_amounts<T>(pledge: &Pledge<T>): vector<u64> {
    pledge.milestone_amounts
}
public fun pledge_passed<T>(pledge: &Pledge<T>): vector<bool> { pledge.passed }
public fun pledge_disputed<T>(pledge: &Pledge<T>): vector<bool> { pledge.disputed }
public fun pledge_grace_ends_ms<T>(pledge: &Pledge<T>): u64 {
    pledge.final_deadline_ms + GRACE_MS
}
public fun pledge_final_deadline_ms<T>(pledge: &Pledge<T>): u64 { pledge.final_deadline_ms }
public fun pledge_badge_minted<T>(pledge: &Pledge<T>): bool { pledge.badge_minted }
public fun badge_pledge_id(badge: &Badge): ID { badge.pledge_id }
