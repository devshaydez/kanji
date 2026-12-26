/// Kanji uploaded reading material access.
///
/// A reader uploads reading material (stored Seal-encrypted off-chain,
/// e.g. on Walrus). Each upload gets one shared `MaterialAccess` object
/// naming the owner and the members allowed to decrypt it. The Seal
/// identity for the encrypted material is this object's ID, so the key
/// servers only release key shares when `seal_approve_material` passes:
/// the material is not removed, and the sender is the owner, a member,
/// or the server verifier in `kanji::pledge::Config`.
///
/// Operator trust (same pattern as journal transcripts): creation is
/// permissionless with an explicit `owner`, because the server operator
/// creates the object for the reader after its API session check, and
/// the operator (the Config verifier address) can add/remove members,
/// remove material, and restore it. The operator executes those calls
/// only after its own API session/secret checks; on-chain, possession
/// of the verifier key is the authority. Anyone may report material,
/// but a report alone never blocks decryption: only removal does, so a
/// false report cannot lock a reader out of their own upload before a
/// human/operator reviews it. Testnet only. No real money.
module kanji::material;

use kanji::pledge::{Self, Config};
use sui::event;

/// Hard cap on members, owner included. Bounds the shared object size
/// and the linear membership scan in `seal_approve_material`.
const MAX_MEMBERS: u64 = 64;

// === Errors ===
const ENotOwner: u64 = 1;
const ENotOwnerOrOperator: u64 = 2;
const ECannotRemoveOwner: u64 = 3;
const ETooManyMembers: u64 = 4;
const ESealBadIdentity: u64 = 5;
const ESealNotAuthorized: u64 = 6;
const EMaterialRemoved: u64 = 7;
const EEmptyContentHash: u64 = 8;
const ENotOperator: u64 = 9;

// === Objects ===

/// Shared access list for one uploaded material. `members` always
/// contains `owner` (the owner cannot be removed). `removed` blocks
/// Seal decryption for everyone, owner included, until an operator
/// restores it. `reported`/`report_count` are a moderation signal only.
public struct MaterialAccess has key {
    id: UID,
    owner: address,
    members: vector<address>,
    removed: bool,
    reported: bool,
    report_count: u64,
    content_hash: vector<u8>,
}

// === Events ===

public struct MaterialCreated has copy, drop {
    material_id: ID,
    owner: address,
    creator: address,
    content_hash: vector<u8>,
}

public struct MemberAdded has copy, drop {
    material_id: ID,
    member: address,
    added_by: address,
}

public struct MemberRemoved has copy, drop {
    material_id: ID,
    member: address,
    removed_by: address,
}

public struct MaterialReported has copy, drop {
    material_id: ID,
    reporter: address,
    report_count: u64,
}

public struct MaterialRemoved has copy, drop {
    material_id: ID,
    removed_by: address,
}

public struct MaterialRestored has copy, drop {
    material_id: ID,
    restored_by: address,
}

// === Create ===

/// Create and share a `MaterialAccess` for `owner`, who starts as the
/// only member. Permissionless with an explicit owner: the server
/// operator calls this for the reader after its API session check (see
/// module docs for the operator trust this implies). Returns the new
/// object ID, which is also the Seal identity for the material and is
/// carried by the `MaterialCreated` event.
public fun create_material(
    owner: address,
    content_hash: vector<u8>,
    ctx: &mut TxContext,
): ID {
    assert!(!vector::is_empty(&content_hash), EEmptyContentHash);
    let material = MaterialAccess {
        id: object::new(ctx),
        owner,
        members: vector[owner],
        removed: false,
        reported: false,
        report_count: 0,
        content_hash,
    };
    let material_id = object::id(&material);
    event::emit(MaterialCreated {
        material_id,
        owner,
        creator: tx_context::sender(ctx),
        content_hash: material.content_hash,
    });
    transfer::share_object(material);
    material_id
}

// === Membership ===

fun assert_owner(material: &MaterialAccess, ctx: &TxContext) {
    assert!(tx_context::sender(ctx) == material.owner, ENotOwner);
}

/// Operator authority is the Config verifier address (the server key),
/// not the deployer AdminCap. The owner may also use the operator
/// variants; the plain variants below are owner-only.
fun assert_owner_or_operator(
    config: &Config,
    material: &MaterialAccess,
    ctx: &TxContext,
) {
    let sender = tx_context::sender(ctx);
    assert!(
        sender == material.owner || sender == pledge::config_verifier(config),
        ENotOwnerOrOperator,
    );
}

fun add_member_inner(material: &mut MaterialAccess, member: address, ctx: &TxContext) {
    // Idempotent: adding an existing member is a no-op (no event), so
    // operator retries after an API timeout are safe.
    if (is_member(material, member)) {
        return
    };
    assert!(vector::length(&material.members) < MAX_MEMBERS, ETooManyMembers);
    vector::push_back(&mut material.members, member);
    event::emit(MemberAdded {
        material_id: object::id(material),
        member,
        added_by: tx_context::sender(ctx),
    });
}

/// Owner adds a member who may decrypt the material.
public fun add_member(
    material: &mut MaterialAccess,
    member: address,
    ctx: &mut TxContext,
) {
    assert_owner(material, ctx);
    add_member_inner(material, member, ctx);
}

/// Operator (Config verifier) or owner adds a member. The operator
/// calls this only after its API session/secret checks.
public fun add_member_operator(
    config: &Config,
    material: &mut MaterialAccess,
    member: address,
    ctx: &mut TxContext,
) {
    assert_owner_or_operator(config, material, ctx);
    add_member_inner(material, member, ctx);
}

fun remove_member_inner(material: &mut MaterialAccess, member: address, ctx: &TxContext) {
    assert!(member != material.owner, ECannotRemoveOwner);
    // Idempotent: removing a non-member is a no-op (no event).
    let (found, index) = vector::index_of(&material.members, &member);
    if (!found) {
        return
    };
    // Swap-remove: member order is not preserved.
    vector::swap_remove(&mut material.members, index);
    event::emit(MemberRemoved {
        material_id: object::id(material),
        member,
        removed_by: tx_context::sender(ctx),
    });
}

/// Owner removes a member. The owner can never be removed.
public fun remove_member(
    material: &mut MaterialAccess,
    member: address,
    ctx: &mut TxContext,
) {
    assert_owner(material, ctx);
    remove_member_inner(material, member, ctx);
}

/// Operator (Config verifier) or owner removes a member. The operator
/// calls this only after its API session/secret checks. The owner can
/// never be removed, not even by the operator.
public fun remove_member_operator(
    config: &Config,
    material: &mut MaterialAccess,
    member: address,
    ctx: &mut TxContext,
) {
    assert_owner_or_operator(config, material, ctx);
    remove_member_inner(material, member, ctx);
}

// === Report / remove / restore ===

/// Anyone may report material. Reporting only raises the moderation
/// signal (`reported`, `report_count`); it does NOT block
/// `seal_approve_material`. Only removal does.
public fun report_material(material: &mut MaterialAccess, ctx: &mut TxContext) {
    material.reported = true;
    material.report_count = material.report_count + 1;
    event::emit(MaterialReported {
        material_id: object::id(material),
        reporter: tx_context::sender(ctx),
        report_count: material.report_count,
    });
}

fun remove_material_inner(material: &mut MaterialAccess, ctx: &TxContext) {
    // Idempotent: removing already-removed material is a no-op.
    if (material.removed) {
        return
    };
    material.removed = true;
    event::emit(MaterialRemoved {
        material_id: object::id(material),
        removed_by: tx_context::sender(ctx),
    });
}

/// Owner removes their material: Seal decryption is blocked for
/// everyone, owner included, until an operator restores it.
public fun remove_material(material: &mut MaterialAccess, ctx: &mut TxContext) {
    assert_owner(material, ctx);
    remove_material_inner(material, ctx);
}

/// Operator (Config verifier) or owner removes material, e.g. after a
/// report is upheld. The operator calls this only after its API
/// session/secret checks.
public fun remove_material_operator(
    config: &Config,
    material: &mut MaterialAccess,
    ctx: &mut TxContext,
) {
    assert_owner_or_operator(config, material, ctx);
    remove_material_inner(material, ctx);
}

/// Operator-only restore, e.g. after a false report: clears `removed`
/// and `reported` and resets `report_count` to zero (the report and
/// removal history stays in the emitted events). Deliberately not
/// owner-callable, so an owner cannot undo an operator removal.
/// Idempotent when the material is neither removed nor reported.
public fun restore_material_operator(
    config: &Config,
    material: &mut MaterialAccess,
    ctx: &mut TxContext,
) {
    assert!(
        tx_context::sender(ctx) == pledge::config_verifier(config),
        ENotOperator,
    );
    if (!material.removed && !material.reported) {
        return
    };
    material.removed = false;
    material.reported = false;
    material.report_count = 0;
    event::emit(MaterialRestored {
        material_id: object::id(material),
        restored_by: tx_context::sender(ctx),
    });
}

// === Seal policy ===

fun approve_material(
    id: vector<u8>,
    config: &Config,
    material: &MaterialAccess,
    ctx: &TxContext,
) {
    assert!(id == object::id_to_bytes(&object::id(material)), ESealBadIdentity);
    assert!(!material.removed, EMaterialRemoved);
    let sender = tx_context::sender(ctx);
    assert!(
        sender == material.owner
            || sender == pledge::config_verifier(config)
            || is_member(material, sender),
        ESealNotAuthorized,
    );
}

/// Seal access policy for uploaded reading material.
///
/// Identity format (exact, for the web half): the Seal `id` passed to
/// `sealClient.encrypt({ packageId, id, ... })` is the 32 raw bytes of
/// the `MaterialAccess` object ID (hex string without `0x`, i.e.
/// `materialId.slice(2)`). Seal internally prefixes the package ID.
/// This function receives that same 32-byte `id` and approves only if
/// it equals this material's object ID bytes, the material is not
/// removed, AND the transaction sender is the owner, a member, or the
/// verifier address stored in Config. The verifier path is how the
/// server decrypts: only after its own API session check confirms the
/// requesting reader is the owner or a member (same operator trust as
/// journal transcripts). A report alone never blocks approval; removal
/// blocks everyone. Key servers dry-run a PTB calling this function;
/// abort = no key share.
entry fun seal_approve_material(
    id: vector<u8>,
    config: &Config,
    material: &MaterialAccess,
    ctx: &TxContext,
) {
    approve_material(id, config, material, ctx)
}

#[test_only]
public fun seal_approve_material_for_testing(
    id: vector<u8>,
    config: &Config,
    material: &MaterialAccess,
    ctx: &TxContext,
) {
    approve_material(id, config, material, ctx)
}

// === Read helpers (for web half / tests) ===

public fun owner(material: &MaterialAccess): address { material.owner }
public fun members(material: &MaterialAccess): vector<address> { material.members }
public fun is_member(material: &MaterialAccess, who: address): bool {
    vector::contains(&material.members, &who)
}
public fun is_removed(material: &MaterialAccess): bool { material.removed }
public fun is_reported(material: &MaterialAccess): bool { material.reported }
public fun report_count(material: &MaterialAccess): u64 { material.report_count }
public fun content_hash(material: &MaterialAccess): vector<u8> { material.content_hash }
public fun max_members(): u64 { MAX_MEMBERS }
