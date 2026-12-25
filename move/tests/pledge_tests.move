#[test_only]
#[allow(deprecated_usage)]
module kanji::pledge_tests;

use kanji::pledge::{
    Self,
    AdminCap,
    Badge,
    Config,
    Pledge,
    ReviewerCap,
    VerifierCap,
};
use std::string;
use sui::clock::{Self, Clock};
use sui::coin::{Self, Coin};
use sui::test_scenario::{Self, Scenario};

public struct TEST_COIN has drop {}

const ADMIN: address = @0xA;
const READER: address = @0xB;
const CHARITY: address = @0xD;
const STRANGER: address = @0xE;
const START_MS: u64 = 1_000_000;
const DAY_MS: u64 = 86_400_000;
const GRACE_MS: u64 = 172_800_000; // 48h

/// init + point charity at CHARITY, verifier at ADMIN (cap holder).
fun setup(): (Scenario, Clock) {
    let mut scenario = test_scenario::begin(ADMIN);
    let mut clock = clock::create_for_testing(scenario.ctx());
    clock::set_for_testing(&mut clock, START_MS);
    pledge::init_for_testing(scenario.ctx());
    test_scenario::next_tx(&mut scenario, ADMIN);
    {
        let cap = test_scenario::take_from_sender<AdminCap>(&scenario);
        let mut config = test_scenario::take_shared<Config>(&scenario);
        pledge::set_charity(&cap, &mut config, CHARITY, scenario.ctx());
        assert!(pledge::config_charity(&config) == CHARITY, 100);
        test_scenario::return_shared(config);
        test_scenario::return_to_sender(&scenario, cap);
    };
    (scenario, clock)
}

fun create(scenario: &mut Scenario, clock: &Clock, amount: u64, milestones: u64, deadline: u64) {
    test_scenario::next_tx(scenario, READER);
    let config = test_scenario::take_shared<Config>(scenario);
    let coin = coin::mint_for_testing<TEST_COIN>(amount, scenario.ctx());
    pledge::create_pledge<TEST_COIN>(
        &config,
        coin,
        string::utf8(b"pride-and-prejudice"),
        milestones,
        deadline,
        clock,
        scenario.ctx(),
    );
    test_scenario::return_shared(config);
}

fun pass(scenario: &mut Scenario, clock: &Clock, index: u64) {
    test_scenario::next_tx(scenario, ADMIN);
    let cap = test_scenario::take_from_sender<VerifierCap>(scenario);
    let mut pledge = test_scenario::take_shared<Pledge<TEST_COIN>>(scenario);
    pledge::record_pass<TEST_COIN>(&cap, &mut pledge, index, b"hash", clock, scenario.ctx());
    test_scenario::return_shared(pledge);
    test_scenario::return_to_sender(scenario, cap);
}

fun reader_balance(scenario: &mut Scenario): u64 {
    // Sum TEST_COIN coins owned by READER (pass payouts / refunds).
    test_scenario::next_tx(scenario, READER);
    let mut total = 0;
    let ids = test_scenario::ids_for_sender<Coin<TEST_COIN>>(scenario);
    let mut i = 0;
    while (i < vector::length(&ids)) {
        let c = test_scenario::take_from_sender_by_id<Coin<TEST_COIN>>(
            scenario,
            *vector::borrow(&ids, i),
        );
        total = total + coin::value(&c);
        test_scenario::return_to_sender(scenario, c);
        i = i + 1;
    };
    total
}

#[test]
fun equal_split_remainder_to_last() {
    let (mut scenario, clock) = setup();
    create(&mut scenario, &clock, 100, 3, START_MS + DAY_MS);
    test_scenario::next_tx(&mut scenario, READER);
    let pledge = test_scenario::take_shared<Pledge<TEST_COIN>>(&scenario);
    assert!(pledge::pledge_milestone_amounts(&pledge) == vector[33, 33, 34], 1);
    assert!(pledge::pledge_balance_value(&pledge) == 100, 2);
    assert!(pledge::pledge_status(&pledge) == 0, 3);
    test_scenario::return_shared(pledge);
    clock::destroy_for_testing(clock);
    test_scenario::end(scenario);
}

#[test]
fun pass_pays_share_to_reader() {
    let (mut scenario, clock) = setup();
    create(&mut scenario, &clock, 90, 3, START_MS + DAY_MS);
    pass(&mut scenario, &clock, 0);
    assert!(reader_balance(&mut scenario) == 30, 1);
    test_scenario::next_tx(&mut scenario, READER);
    let pledge = test_scenario::take_shared<Pledge<TEST_COIN>>(&scenario);
    assert!(pledge::pledge_balance_value(&pledge) == 60, 2);
    assert!(pledge::pledge_passed(&pledge) == vector[true, false, false], 3);
    test_scenario::return_shared(pledge);
    clock::destroy_for_testing(clock);
    test_scenario::end(scenario);
}

#[test, expected_failure(abort_code = 5, location = kanji::pledge)] // EDoublePass
fun double_pass_aborts() {
    let (mut scenario, clock) = setup();
    create(&mut scenario, &clock, 90, 3, START_MS + DAY_MS);
    pass(&mut scenario, &clock, 1);
    pass(&mut scenario, &clock, 1);
    clock::destroy_for_testing(clock);
    test_scenario::end(scenario);
}

#[test, expected_failure(abort_code = 8, location = kanji::pledge)] // ENotReader
fun cancel_by_non_reader_aborts() {
    let (mut scenario, clock) = setup();
    create(&mut scenario, &clock, 90, 3, START_MS + DAY_MS);
    test_scenario::next_tx(&mut scenario, STRANGER);
    let mut pledge = test_scenario::take_shared<Pledge<TEST_COIN>>(&scenario);
    pledge::cancel<TEST_COIN>(&mut pledge, &clock, scenario.ctx());
    test_scenario::return_shared(pledge);
    clock::destroy_for_testing(clock);
    test_scenario::end(scenario);
}

#[test, expected_failure(abort_code = 8, location = kanji::pledge)] // ENotReader
fun mint_badge_by_non_reader_aborts() {
    let (mut scenario, clock) = setup();
    create(&mut scenario, &clock, 90, 1, START_MS + DAY_MS);
    pass(&mut scenario, &clock, 0);
    test_scenario::next_tx(&mut scenario, STRANGER);
    let mut pledge = test_scenario::take_shared<Pledge<TEST_COIN>>(&scenario);
    pledge::mint_badge<TEST_COIN>(&mut pledge, scenario.ctx());
    test_scenario::return_shared(pledge);
    clock::destroy_for_testing(clock);
    test_scenario::end(scenario);
}

#[test, expected_failure(abort_code = 14, location = kanji::pledge)] // ENotAllPassed
fun mint_badge_before_all_passed_aborts() {
    let (mut scenario, clock) = setup();
    create(&mut scenario, &clock, 90, 2, START_MS + DAY_MS);
    pass(&mut scenario, &clock, 0);
    test_scenario::next_tx(&mut scenario, READER);
    let mut pledge = test_scenario::take_shared<Pledge<TEST_COIN>>(&scenario);
    pledge::mint_badge<TEST_COIN>(&mut pledge, scenario.ctx());
    test_scenario::return_shared(pledge);
    clock::destroy_for_testing(clock);
    test_scenario::end(scenario);
}

#[test, expected_failure(abort_code = 12, location = kanji::pledge)] // ESettleTooEarly
fun early_settle_aborts() {
    let (mut scenario, clock) = setup();
    create(&mut scenario, &clock, 90, 3, START_MS + DAY_MS);
    test_scenario::next_tx(&mut scenario, STRANGER);
    let config = test_scenario::take_shared<Config>(&scenario);
    let mut pledge = test_scenario::take_shared<Pledge<TEST_COIN>>(&scenario);
    pledge::settle<TEST_COIN>(&config, &mut pledge, &clock, scenario.ctx());
    test_scenario::return_shared(pledge);
    test_scenario::return_shared(config);
    clock::destroy_for_testing(clock);
    test_scenario::end(scenario);
}

#[test]
fun settle_after_grace_pays_charity_only_unpassed() {
    let (mut scenario, mut clock) = setup();
    create(&mut scenario, &clock, 100, 3, START_MS + 1000);
    pass(&mut scenario, &clock, 0); // reader earns 33
    clock::set_for_testing(&mut clock, START_MS + 1000 + GRACE_MS + 1);
    test_scenario::next_tx(&mut scenario, STRANGER); // anyone may settle
    {
        let config = test_scenario::take_shared<Config>(&scenario);
        let mut pledge = test_scenario::take_shared<Pledge<TEST_COIN>>(&scenario);
        pledge::settle<TEST_COIN>(&config, &mut pledge, &clock, scenario.ctx());
        assert!(pledge::pledge_status(&pledge) == 1, 1);
        assert!(pledge::pledge_balance_value(&pledge) == 0, 2);
        test_scenario::return_shared(pledge);
        test_scenario::return_shared(config);
    };
    // Charity received exactly the unpassed 33 + 34 = 67.
    test_scenario::next_tx(&mut scenario, CHARITY);
    let c = test_scenario::take_from_sender<Coin<TEST_COIN>>(&scenario);
    assert!(coin::value(&c) == 67, 3);
    test_scenario::return_to_sender(&scenario, c);
    assert!(reader_balance(&mut scenario) == 33, 4);
    clock::destroy_for_testing(clock);
    test_scenario::end(scenario);
}

#[test, expected_failure(abort_code = 13, location = kanji::pledge)] // ENoRemainder (fully passed)
fun settle_fully_passed_aborts() {
    let (mut scenario, mut clock) = setup();
    create(&mut scenario, &clock, 30, 1, START_MS + 1000);
    pass(&mut scenario, &clock, 0);
    clock::set_for_testing(&mut clock, START_MS + 1000 + GRACE_MS + 1);
    test_scenario::next_tx(&mut scenario, STRANGER);
    let config = test_scenario::take_shared<Config>(&scenario);
    let mut pledge = test_scenario::take_shared<Pledge<TEST_COIN>>(&scenario);
    pledge::settle<TEST_COIN>(&config, &mut pledge, &clock, scenario.ctx());
    test_scenario::return_shared(pledge);
    test_scenario::return_shared(config);
    clock::destroy_for_testing(clock);
    test_scenario::end(scenario);
}

#[test]
fun cancel_in_window_full_refund() {
    let (mut scenario, mut clock) = setup();
    create(&mut scenario, &clock, 90, 3, START_MS + 7 * DAY_MS);
    clock::set_for_testing(&mut clock, START_MS + DAY_MS); // exactly 24h: allowed
    test_scenario::next_tx(&mut scenario, READER);
    {
        let mut pledge = test_scenario::take_shared<Pledge<TEST_COIN>>(&scenario);
        pledge::cancel<TEST_COIN>(&mut pledge, &clock, scenario.ctx());
        assert!(pledge::pledge_status(&pledge) == 2, 1);
        assert!(pledge::pledge_balance_value(&pledge) == 0, 2);
        test_scenario::return_shared(pledge);
    };
    assert!(reader_balance(&mut scenario) == 90, 3);
    clock::destroy_for_testing(clock);
    test_scenario::end(scenario);
}

#[test, expected_failure(abort_code = 10, location = kanji::pledge)] // EAlreadyPassedSome
fun cancel_after_pass_aborts() {
    let (mut scenario, clock) = setup();
    create(&mut scenario, &clock, 90, 3, START_MS + DAY_MS);
    pass(&mut scenario, &clock, 0);
    test_scenario::next_tx(&mut scenario, READER);
    let mut pledge = test_scenario::take_shared<Pledge<TEST_COIN>>(&scenario);
    pledge::cancel<TEST_COIN>(&mut pledge, &clock, scenario.ctx());
    test_scenario::return_shared(pledge);
    clock::destroy_for_testing(clock);
    test_scenario::end(scenario);
}

#[test, expected_failure(abort_code = 9, location = kanji::pledge)] // ECancelWindowClosed
fun cancel_after_24h_aborts() {
    let (mut scenario, mut clock) = setup();
    create(&mut scenario, &clock, 90, 3, START_MS + 7 * DAY_MS);
    clock::set_for_testing(&mut clock, START_MS + DAY_MS + 1);
    test_scenario::next_tx(&mut scenario, READER);
    let mut pledge = test_scenario::take_shared<Pledge<TEST_COIN>>(&scenario);
    pledge::cancel<TEST_COIN>(&mut pledge, &clock, scenario.ctx());
    test_scenario::return_shared(pledge);
    clock::destroy_for_testing(clock);
    test_scenario::end(scenario);
}

#[test, expected_failure(abort_code = 11, location = kanji::pledge)] // EDeadlineNotLater
fun extend_earlier_aborts() {
    let (mut scenario, clock) = setup();
    create(&mut scenario, &clock, 90, 3, START_MS + DAY_MS);
    test_scenario::next_tx(&mut scenario, ADMIN);
    let cap = test_scenario::take_from_sender<VerifierCap>(&scenario);
    let mut pledge = test_scenario::take_shared<Pledge<TEST_COIN>>(&scenario);
    pledge::extend_deadline<TEST_COIN>(&cap, &mut pledge, START_MS + DAY_MS, scenario.ctx());
    test_scenario::return_shared(pledge);
    test_scenario::return_to_sender(&scenario, cap);
    clock::destroy_for_testing(clock);
    test_scenario::end(scenario);
}

#[test]
fun extend_later_ok() {
    let (mut scenario, clock) = setup();
    create(&mut scenario, &clock, 90, 3, START_MS + DAY_MS);
    test_scenario::next_tx(&mut scenario, ADMIN);
    let cap = test_scenario::take_from_sender<VerifierCap>(&scenario);
    let mut pledge = test_scenario::take_shared<Pledge<TEST_COIN>>(&scenario);
    pledge::extend_deadline<TEST_COIN>(
        &cap,
        &mut pledge,
        START_MS + 2 * DAY_MS,
        scenario.ctx(),
    );
    assert!(pledge::pledge_final_deadline_ms(&pledge) == START_MS + 2 * DAY_MS, 1);
    test_scenario::return_shared(pledge);
    test_scenario::return_to_sender(&scenario, cap);
    clock::destroy_for_testing(clock);
    test_scenario::end(scenario);
}

#[test, expected_failure(abort_code = 1, location = kanji::pledge)] // EPaused
fun paused_create_aborts() {
    let (mut scenario, clock) = setup();
    test_scenario::next_tx(&mut scenario, ADMIN);
    {
        let cap = test_scenario::take_from_sender<AdminCap>(&scenario);
        let mut config = test_scenario::take_shared<Config>(&scenario);
        pledge::set_paused(&cap, &mut config, true, scenario.ctx());
        test_scenario::return_shared(config);
        test_scenario::return_to_sender(&scenario, cap);
    };
    create(&mut scenario, &clock, 90, 3, START_MS + DAY_MS);
    clock::destroy_for_testing(clock);
    test_scenario::end(scenario);
}

#[test]
fun badge_mint_once_and_owned_by_reader() {
    let (mut scenario, clock) = setup();
    create(&mut scenario, &clock, 60, 2, START_MS + DAY_MS);
    pass(&mut scenario, &clock, 0);
    pass(&mut scenario, &clock, 1);
    test_scenario::next_tx(&mut scenario, READER);
    {
        let mut pledge = test_scenario::take_shared<Pledge<TEST_COIN>>(&scenario);
        pledge::mint_badge<TEST_COIN>(&mut pledge, scenario.ctx());
        assert!(pledge::pledge_badge_minted(&pledge), 1);
        test_scenario::return_shared(pledge);
    };
    test_scenario::next_tx(&mut scenario, READER);
    let badge = test_scenario::take_from_sender<Badge>(&scenario);
    test_scenario::return_to_sender(&scenario, badge);
    clock::destroy_for_testing(clock);
    test_scenario::end(scenario);
}

#[test, expected_failure(abort_code = 15, location = kanji::pledge)] // EBadgeAlreadyMinted
fun badge_second_mint_aborts() {
    let (mut scenario, clock) = setup();
    create(&mut scenario, &clock, 30, 1, START_MS + DAY_MS);
    pass(&mut scenario, &clock, 0);
    test_scenario::next_tx(&mut scenario, READER);
    {
        let mut pledge = test_scenario::take_shared<Pledge<TEST_COIN>>(&scenario);
        pledge::mint_badge<TEST_COIN>(&mut pledge, scenario.ctx());
        test_scenario::return_shared(pledge);
    };
    test_scenario::next_tx(&mut scenario, READER);
    let mut pledge = test_scenario::take_shared<Pledge<TEST_COIN>>(&scenario);
    pledge::mint_badge<TEST_COIN>(&mut pledge, scenario.ctx());
    test_scenario::return_shared(pledge);
    clock::destroy_for_testing(clock);
    test_scenario::end(scenario);
}

#[test, expected_failure(abort_code = 6, location = kanji::pledge)] // ENotActive (pass after cancel)
fun pass_after_cancel_aborts() {
    let (mut scenario, clock) = setup();
    create(&mut scenario, &clock, 90, 3, START_MS + DAY_MS);
    test_scenario::next_tx(&mut scenario, READER);
    {
        let mut pledge = test_scenario::take_shared<Pledge<TEST_COIN>>(&scenario);
        pledge::cancel<TEST_COIN>(&mut pledge, &clock, scenario.ctx());
        test_scenario::return_shared(pledge);
    };
    pass(&mut scenario, &clock, 0);
    clock::destroy_for_testing(clock);
    test_scenario::end(scenario);
}

fun dispute(scenario: &mut Scenario, clock: &Clock, index: u64) {
    test_scenario::next_tx(scenario, READER);
    let mut pledge = test_scenario::take_shared<Pledge<TEST_COIN>>(scenario);
    pledge::open_dispute<TEST_COIN>(&mut pledge, index, clock, scenario.ctx());
    test_scenario::return_shared(pledge);
}

fun resolve(scenario: &mut Scenario, index: u64, upheld: bool) {
    test_scenario::next_tx(scenario, ADMIN);
    let cap = test_scenario::take_from_sender<ReviewerCap>(scenario);
    let mut pledge = test_scenario::take_shared<Pledge<TEST_COIN>>(scenario);
    pledge::resolve_dispute<TEST_COIN>(&cap, &mut pledge, index, upheld, scenario.ctx());
    test_scenario::return_shared(pledge);
    test_scenario::return_to_sender(scenario, cap);
}

fun try_settle(scenario: &mut Scenario, clock: &Clock) {
    test_scenario::next_tx(scenario, STRANGER);
    let config = test_scenario::take_shared<Config>(scenario);
    let mut pledge = test_scenario::take_shared<Pledge<TEST_COIN>>(scenario);
    pledge::settle<TEST_COIN>(&config, &mut pledge, clock, scenario.ctx());
    test_scenario::return_shared(pledge);
    test_scenario::return_shared(config);
}

#[test, expected_failure(abort_code = 12, location = kanji::pledge)] // ESettleTooEarly in grace
fun settle_in_grace_aborts() {
    let (mut scenario, mut clock) = setup();
    create(&mut scenario, &clock, 90, 3, START_MS + 1000);
    // Past the final deadline but inside the 48h grace period.
    clock::set_for_testing(&mut clock, START_MS + 1000 + GRACE_MS - 1);
    try_settle(&mut scenario, &clock);
    clock::destroy_for_testing(clock);
    test_scenario::end(scenario);
}

#[test]
fun pass_during_grace_pays() {
    let (mut scenario, mut clock) = setup();
    create(&mut scenario, &clock, 90, 3, START_MS + 1000);
    clock::set_for_testing(&mut clock, START_MS + 1000 + DAY_MS); // in grace
    pass(&mut scenario, &clock, 0);
    assert!(reader_balance(&mut scenario) == 30, 1);
    clock::destroy_for_testing(clock);
    test_scenario::end(scenario);
}

#[test, expected_failure(abort_code = 21, location = kanji::pledge)] // EDisputeHold
fun open_dispute_holds_settle_after_grace() {
    let (mut scenario, mut clock) = setup();
    create(&mut scenario, &clock, 90, 3, START_MS + 1000);
    clock::set_for_testing(&mut clock, START_MS + 1000 + DAY_MS); // in grace
    dispute(&mut scenario, &clock, 1);
    clock::set_for_testing(&mut clock, START_MS + 1000 + GRACE_MS + 1);
    try_settle(&mut scenario, &clock);
    clock::destroy_for_testing(clock);
    test_scenario::end(scenario);
}

#[test]
fun resolve_reject_then_settle() {
    let (mut scenario, mut clock) = setup();
    create(&mut scenario, &clock, 90, 3, START_MS + 1000);
    pass(&mut scenario, &clock, 0); // reader earns 30
    clock::set_for_testing(&mut clock, START_MS + 1000 + DAY_MS);
    dispute(&mut scenario, &clock, 1);
    clock::set_for_testing(&mut clock, START_MS + 1000 + GRACE_MS + 1);
    resolve(&mut scenario, 1, false);
    try_settle(&mut scenario, &clock);
    test_scenario::next_tx(&mut scenario, CHARITY);
    let c = test_scenario::take_from_sender<Coin<TEST_COIN>>(&scenario);
    assert!(coin::value(&c) == 60, 1);
    test_scenario::return_to_sender(&scenario, c);
    clock::destroy_for_testing(clock);
    test_scenario::end(scenario);
}

#[test]
fun resolve_uphold_pays_reader() {
    let (mut scenario, mut clock) = setup();
    create(&mut scenario, &clock, 90, 3, START_MS + 1000);
    clock::set_for_testing(&mut clock, START_MS + 1000 + DAY_MS);
    dispute(&mut scenario, &clock, 0);
    resolve(&mut scenario, 0, true);
    assert!(reader_balance(&mut scenario) == 30, 1);
    test_scenario::next_tx(&mut scenario, READER);
    let pledge = test_scenario::take_shared<Pledge<TEST_COIN>>(&scenario);
    assert!(pledge::pledge_passed(&pledge) == vector[true, false, false], 2);
    assert!(pledge::pledge_disputed(&pledge) == vector[false, false, false], 3);
    test_scenario::return_shared(pledge);
    clock::destroy_for_testing(clock);
    test_scenario::end(scenario);
}

#[test, expected_failure(abort_code = 8, location = kanji::pledge)] // ENotReader
fun dispute_by_non_reader_aborts() {
    let (mut scenario, clock) = setup();
    create(&mut scenario, &clock, 90, 3, START_MS + DAY_MS);
    test_scenario::next_tx(&mut scenario, STRANGER);
    let mut pledge = test_scenario::take_shared<Pledge<TEST_COIN>>(&scenario);
    pledge::open_dispute<TEST_COIN>(&mut pledge, 0, &clock, scenario.ctx());
    test_scenario::return_shared(pledge);
    clock::destroy_for_testing(clock);
    test_scenario::end(scenario);
}

#[test, expected_failure(abort_code = 19, location = kanji::pledge)] // EDisputeAlreadyOpen
fun double_dispute_aborts() {
    let (mut scenario, clock) = setup();
    create(&mut scenario, &clock, 90, 3, START_MS + DAY_MS);
    dispute(&mut scenario, &clock, 0);
    dispute(&mut scenario, &clock, 0);
    clock::destroy_for_testing(clock);
    test_scenario::end(scenario);
}

#[test, expected_failure(abort_code = 22, location = kanji::pledge)] // EDisputeWindowClosed
fun dispute_after_grace_aborts() {
    let (mut scenario, mut clock) = setup();
    create(&mut scenario, &clock, 90, 3, START_MS + 1000);
    clock::set_for_testing(&mut clock, START_MS + 1000 + GRACE_MS + 1);
    dispute(&mut scenario, &clock, 0);
    clock::destroy_for_testing(clock);
    test_scenario::end(scenario);
}

#[test]
fun pass_during_open_dispute_after_grace_pays() {
    let (mut scenario, mut clock) = setup();
    create(&mut scenario, &clock, 90, 3, START_MS + 1000);
    clock::set_for_testing(&mut clock, START_MS + 1000 + DAY_MS);
    dispute(&mut scenario, &clock, 0);
    // Grace ends while the dispute is open; the earned pass still lands
    // and clears the hold.
    clock::set_for_testing(&mut clock, START_MS + 1000 + GRACE_MS + DAY_MS);
    pass(&mut scenario, &clock, 0);
    assert!(reader_balance(&mut scenario) == 30, 1);
    test_scenario::next_tx(&mut scenario, READER);
    let pledge = test_scenario::take_shared<Pledge<TEST_COIN>>(&scenario);
    assert!(pledge::pledge_disputed(&pledge) == vector[false, false, false], 2);
    test_scenario::return_shared(pledge);
    clock::destroy_for_testing(clock);
    test_scenario::end(scenario);
}
