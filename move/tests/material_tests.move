#[test_only]
#[allow(deprecated_usage)]
module kanji::material_tests;

use kanji::material::{Self, MaterialAccess};
use kanji::pledge::{Self, Config};
use sui::test_scenario::{Self, Scenario};

// pledge::init_for_testing makes the sender charity, verifier, reviewer
// and admin, so OPERATOR (the Config verifier) is the setup sender.
const OPERATOR: address = @0xA;
const OWNER: address = @0xB;
const MEMBER: address = @0xC;
const STRANGER: address = @0xE;

fun setup(): Scenario {
    let mut scenario = test_scenario::begin(OPERATOR);
    pledge::init_for_testing(scenario.ctx());
    scenario
}

/// Operator creates the material for OWNER, as the server does after
/// its API session check.
fun create(scenario: &mut Scenario) {
    test_scenario::next_tx(scenario, OPERATOR);
    let material_id = material::create_material(OWNER, b"content-hash", scenario.ctx());
    assert!(material_id != object::id_from_address(@0x0), 100);
}

fun add_member_as_owner(scenario: &mut Scenario, member: address) {
    test_scenario::next_tx(scenario, OWNER);
    let mut material = test_scenario::take_shared<MaterialAccess>(scenario);
    material::add_member(&mut material, member, scenario.ctx());
    test_scenario::return_shared(material);
}

/// Dry-run the Seal policy as `sender` with the correct identity (the
/// material object ID bytes), like a key server would.
fun approve_as(scenario: &mut Scenario, sender: address) {
    test_scenario::next_tx(scenario, sender);
    let config = test_scenario::take_shared<Config>(scenario);
    let material = test_scenario::take_shared<MaterialAccess>(scenario);
    let id = object::id_to_bytes(&object::id(&material));
    material::seal_approve_material_for_testing(id, &config, &material, scenario.ctx());
    test_scenario::return_shared(material);
    test_scenario::return_shared(config);
}

#[test]
fun create_shares_with_owner_as_only_member() {
    let mut scenario = setup();
    create(&mut scenario);
    test_scenario::next_tx(&mut scenario, STRANGER);
    let material = test_scenario::take_shared<MaterialAccess>(&scenario);
    assert!(material::owner(&material) == OWNER, 1);
    assert!(material::members(&material) == vector[OWNER], 2);
    assert!(material::is_member(&material, OWNER), 3);
    assert!(!material::is_member(&material, MEMBER), 4);
    assert!(!material::is_removed(&material), 5);
    assert!(!material::is_reported(&material), 6);
    assert!(material::report_count(&material) == 0, 7);
    assert!(material::content_hash(&material) == b"content-hash", 8);
    test_scenario::return_shared(material);
    test_scenario::end(scenario);
}

#[test]
fun owner_seal_approve_ok() {
    let mut scenario = setup();
    create(&mut scenario);
    approve_as(&mut scenario, OWNER);
    test_scenario::end(scenario);
}

#[test]
fun member_seal_approve_ok_and_duplicate_add_is_noop() {
    let mut scenario = setup();
    create(&mut scenario);
    add_member_as_owner(&mut scenario, MEMBER);
    add_member_as_owner(&mut scenario, MEMBER); // duplicate: no-op
    test_scenario::next_tx(&mut scenario, OWNER);
    {
        let material = test_scenario::take_shared<MaterialAccess>(&scenario);
        assert!(material::members(&material) == vector[OWNER, MEMBER], 1);
        test_scenario::return_shared(material);
    };
    approve_as(&mut scenario, MEMBER);
    test_scenario::end(scenario);
}

#[test]
fun operator_verifier_seal_approve_ok() {
    let mut scenario = setup();
    create(&mut scenario);
    // The server verifier decrypts after its API session check.
    approve_as(&mut scenario, OPERATOR);
    test_scenario::end(scenario);
}

#[test, expected_failure(abort_code = 6, location = kanji::material)] // ESealNotAuthorized
fun non_member_seal_denied() {
    let mut scenario = setup();
    create(&mut scenario);
    approve_as(&mut scenario, STRANGER);
    test_scenario::end(scenario);
}

#[test, expected_failure(abort_code = 5, location = kanji::material)] // ESealBadIdentity
fun wrong_identity_seal_denied() {
    let mut scenario = setup();
    create(&mut scenario);
    test_scenario::next_tx(&mut scenario, OWNER);
    let config = test_scenario::take_shared<Config>(&scenario);
    let material = test_scenario::take_shared<MaterialAccess>(&scenario);
    material::seal_approve_material_for_testing(
        b"not-the-material-id",
        &config,
        &material,
        scenario.ctx(),
    );
    test_scenario::return_shared(material);
    test_scenario::return_shared(config);
    test_scenario::end(scenario);
}

#[test, expected_failure(abort_code = 6, location = kanji::material)] // ESealNotAuthorized
fun removed_member_seal_denied() {
    let mut scenario = setup();
    create(&mut scenario);
    add_member_as_owner(&mut scenario, MEMBER);
    test_scenario::next_tx(&mut scenario, OWNER);
    {
        let mut material = test_scenario::take_shared<MaterialAccess>(&scenario);
        material::remove_member(&mut material, MEMBER, scenario.ctx());
        assert!(!material::is_member(&material, MEMBER), 1);
        test_scenario::return_shared(material);
    };
    approve_as(&mut scenario, MEMBER);
    test_scenario::end(scenario);
}

#[test, expected_failure(abort_code = 7, location = kanji::material)] // EMaterialRemoved
fun removed_material_denied_even_owner() {
    let mut scenario = setup();
    create(&mut scenario);
    test_scenario::next_tx(&mut scenario, OWNER);
    {
        let mut material = test_scenario::take_shared<MaterialAccess>(&scenario);
        material::remove_material(&mut material, scenario.ctx());
        assert!(material::is_removed(&material), 1);
        test_scenario::return_shared(material);
    };
    approve_as(&mut scenario, OWNER);
    test_scenario::end(scenario);
}

#[test]
fun report_alone_still_approves() {
    let mut scenario = setup();
    create(&mut scenario);
    test_scenario::next_tx(&mut scenario, STRANGER);
    {
        let mut material = test_scenario::take_shared<MaterialAccess>(&scenario);
        material::report_material(&mut material, scenario.ctx());
        material::report_material(&mut material, scenario.ctx());
        assert!(material::is_reported(&material), 1);
        assert!(material::report_count(&material) == 2, 2);
        assert!(!material::is_removed(&material), 3);
        test_scenario::return_shared(material);
    };
    // A report is a moderation signal only: decryption still approves.
    approve_as(&mut scenario, OWNER);
    test_scenario::end(scenario);
}

#[test]
fun operator_add_and_remove_member() {
    let mut scenario = setup();
    create(&mut scenario);
    test_scenario::next_tx(&mut scenario, OPERATOR);
    {
        let config = test_scenario::take_shared<Config>(&scenario);
        let mut material = test_scenario::take_shared<MaterialAccess>(&scenario);
        material::add_member_operator(&config, &mut material, MEMBER, scenario.ctx());
        assert!(material::is_member(&material, MEMBER), 1);
        test_scenario::return_shared(material);
        test_scenario::return_shared(config);
    };
    approve_as(&mut scenario, MEMBER);
    test_scenario::next_tx(&mut scenario, OPERATOR);
    {
        let config = test_scenario::take_shared<Config>(&scenario);
        let mut material = test_scenario::take_shared<MaterialAccess>(&scenario);
        material::remove_member_operator(&config, &mut material, MEMBER, scenario.ctx());
        assert!(!material::is_member(&material, MEMBER), 2);
        assert!(material::members(&material) == vector[OWNER], 3);
        test_scenario::return_shared(material);
        test_scenario::return_shared(config);
    };
    test_scenario::end(scenario);
}

#[test]
fun operator_remove_and_restore_clears_report() {
    let mut scenario = setup();
    create(&mut scenario);
    test_scenario::next_tx(&mut scenario, STRANGER);
    {
        let mut material = test_scenario::take_shared<MaterialAccess>(&scenario);
        material::report_material(&mut material, scenario.ctx());
        test_scenario::return_shared(material);
    };
    test_scenario::next_tx(&mut scenario, OPERATOR);
    {
        let config = test_scenario::take_shared<Config>(&scenario);
        let mut material = test_scenario::take_shared<MaterialAccess>(&scenario);
        material::remove_material_operator(&config, &mut material, scenario.ctx());
        assert!(material::is_removed(&material), 1);
        test_scenario::return_shared(material);
        test_scenario::return_shared(config);
    };
    // False report: operator restores, clearing removed and reported.
    test_scenario::next_tx(&mut scenario, OPERATOR);
    {
        let config = test_scenario::take_shared<Config>(&scenario);
        let mut material = test_scenario::take_shared<MaterialAccess>(&scenario);
        material::restore_material_operator(&config, &mut material, scenario.ctx());
        assert!(!material::is_removed(&material), 2);
        assert!(!material::is_reported(&material), 3);
        assert!(material::report_count(&material) == 0, 4);
        test_scenario::return_shared(material);
        test_scenario::return_shared(config);
    };
    approve_as(&mut scenario, OWNER);
    test_scenario::end(scenario);
}

#[test, expected_failure(abort_code = 1, location = kanji::material)] // ENotOwner
fun non_owner_add_member_fails() {
    let mut scenario = setup();
    create(&mut scenario);
    test_scenario::next_tx(&mut scenario, STRANGER);
    let mut material = test_scenario::take_shared<MaterialAccess>(&scenario);
    material::add_member(&mut material, MEMBER, scenario.ctx());
    test_scenario::return_shared(material);
    test_scenario::end(scenario);
}

#[test, expected_failure(abort_code = 2, location = kanji::material)] // ENotOwnerOrOperator
fun non_operator_operator_add_fails() {
    let mut scenario = setup();
    create(&mut scenario);
    test_scenario::next_tx(&mut scenario, STRANGER);
    let config = test_scenario::take_shared<Config>(&scenario);
    let mut material = test_scenario::take_shared<MaterialAccess>(&scenario);
    material::add_member_operator(&config, &mut material, MEMBER, scenario.ctx());
    test_scenario::return_shared(material);
    test_scenario::return_shared(config);
    test_scenario::end(scenario);
}

#[test, expected_failure(abort_code = 9, location = kanji::material)] // ENotOperator
fun owner_cannot_restore_operator_removal() {
    let mut scenario = setup();
    create(&mut scenario);
    test_scenario::next_tx(&mut scenario, OPERATOR);
    {
        let config = test_scenario::take_shared<Config>(&scenario);
        let mut material = test_scenario::take_shared<MaterialAccess>(&scenario);
        material::remove_material_operator(&config, &mut material, scenario.ctx());
        test_scenario::return_shared(material);
        test_scenario::return_shared(config);
    };
    test_scenario::next_tx(&mut scenario, OWNER);
    let config = test_scenario::take_shared<Config>(&scenario);
    let mut material = test_scenario::take_shared<MaterialAccess>(&scenario);
    material::restore_material_operator(&config, &mut material, scenario.ctx());
    test_scenario::return_shared(material);
    test_scenario::return_shared(config);
    test_scenario::end(scenario);
}

#[test, expected_failure(abort_code = 3, location = kanji::material)] // ECannotRemoveOwner
fun owner_cannot_be_removed() {
    let mut scenario = setup();
    create(&mut scenario);
    test_scenario::next_tx(&mut scenario, OPERATOR);
    let config = test_scenario::take_shared<Config>(&scenario);
    let mut material = test_scenario::take_shared<MaterialAccess>(&scenario);
    material::remove_member_operator(&config, &mut material, OWNER, scenario.ctx());
    test_scenario::return_shared(material);
    test_scenario::return_shared(config);
    test_scenario::end(scenario);
}

#[test, expected_failure(abort_code = 4, location = kanji::material)] // ETooManyMembers
fun member_cap_enforced() {
    let mut scenario = setup();
    create(&mut scenario);
    test_scenario::next_tx(&mut scenario, OWNER);
    let mut material = test_scenario::take_shared<MaterialAccess>(&scenario);
    // Owner plus 63 more fills the cap of 64.
    let mut i: u64 = 0;
    while (i < 63) {
        material::add_member(
            &mut material,
            sui::address::from_u256(0x100 + (i as u256)),
            scenario.ctx(),
        );
        i = i + 1;
    };
    assert!(vector::length(&material::members(&material)) == 64, 1);
    // Re-adding an existing member at the cap is still a no-op.
    material::add_member(&mut material, OWNER, scenario.ctx());
    material::add_member(&mut material, MEMBER, scenario.ctx()); // aborts
    test_scenario::return_shared(material);
    test_scenario::end(scenario);
}
