extern crate std;
use super::*;
use soroban_sdk::{
    contract, contractimpl, contracttype,
    testutils::{Address as _, Events as _, MockAuth, MockAuthInvoke},
    token::{StellarAssetClient, TokenClient},
    Address, Bytes, BytesN, Env, Event, IntoVal,
};

#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct Call {
    amount: i128,
    domain: u32,
    recipient: BytesN<32>,
    destination_caller: BytesN<32>,
    max_fee: i128,
    finality: u32,
    hook: Bytes,
}

/// Stands in for Circle. `keep` leaves that much USDC behind, to test the balance check.
#[contract]
pub struct FakeMessenger;

#[contractimpl]
impl FakeMessenger {
    pub fn leave(env: Env, keep: i128) {
        env.storage().instance().set(&1u32, &keep);
    }
    #[allow(clippy::too_many_arguments)]
    pub fn deposit_for_burn_with_hook(
        env: Env,
        caller: Address,
        amount: i128,
        destination_domain: u32,
        mint_recipient: BytesN<32>,
        burn_token: Address,
        destination_caller: BytesN<32>,
        max_fee: i128,
        min_finality_threshold: u32,
        hook_data: Bytes,
    ) {
        caller.require_auth();
        let me = env.current_contract_address();
        let keep: i128 = env.storage().instance().get(&1u32).unwrap_or(0);
        TokenClient::new(&env, &burn_token).transfer_from(&me, &caller, &me, &(amount - keep));
        env.storage().instance().set(
            &0u32,
            &Call {
                amount,
                domain: destination_domain,
                recipient: mint_recipient,
                destination_caller,
                max_fee,
                finality: min_finality_threshold,
                hook: hook_data,
            },
        );
    }
    pub fn last(env: Env) -> Option<Call> {
        env.storage().instance().get(&0u32)
    }
}

struct World {
    env: Env,
    id: Address,
    from: Address,
    usdc: Address,
    messenger: Address,
}

const USD: i128 = 10_000_000;

impl World {
    fn new() -> Self {
        let env = Env::default();
        let usdc = env
            .register_stellar_asset_contract_v2(Address::generate(&env))
            .address();
        let messenger = env.register(FakeMessenger, ());
        let id = env.register(Snipbond, (usdc.clone(), messenger.clone()));
        let from = Address::generate(&env);
        StellarAssetClient::new(&env, &usdc)
            .mock_all_auths()
            .mint(&from, &(100 * USD));
        World {
            env,
            id,
            from,
            usdc,
            messenger,
        }
    }
    fn client(&self) -> SnipbondClient<'_> {
        SnipbondClient::new(&self.env, &self.id)
    }
    fn balance(&self, who: &Address) -> i128 {
        TokenClient::new(&self.env, &self.usdc).balance(who)
    }
    fn b32(&self, x: u8) -> BytesN<32> {
        BytesN::from_array(&self.env, &[x; 32])
    }
    fn last(&self) -> Option<Call> {
        FakeMessengerClient::new(&self.env, &self.messenger).last()
    }
    fn attempt(
        &self,
        amount: i128,
        fee: i128,
        domain: u32,
        owner: Option<u8>,
    ) -> Result<(), Error> {
        match self.client().mock_all_auths().try_send(
            &self.from,
            &amount,
            &fee,
            &domain,
            &self.b32(7),
            &owner.map(|o| self.b32(o)),
        ) {
            Ok(_) => Ok(()),
            Err(e) => Err(e.unwrap()),
        }
    }
}

#[test]
fn sends_exact_amount_and_keeps_nothing() {
    let w = World::new();
    // A stray balance must stay where it is, not leak into someone's payment.
    StellarAssetClient::new(&w.env, &w.usdc)
        .mock_all_auths()
        .mint(&w.id, &3);
    w.client()
        .mock_all_auths()
        .send(&w.from, &(5 * USD), &600_000, &6, &w.b32(7), &None);
    let sent = Sent {
        from: w.from.clone(),
        domain: 6,
        recipient: w.b32(7),
        amount: 5 * USD,
        max_fee: 600_000,
    };
    assert_eq!(
        w.env.events().all().filter_by_contract(&w.id),
        std::vec![sent.to_xdr(&w.env, &w.id)]
    );
    assert_eq!(w.balance(&w.id), 3);
    assert_eq!(w.balance(&w.from), 95 * USD);
    assert_eq!(w.balance(&w.messenger), 5 * USD);
    let allowance = TokenClient::new(&w.env, &w.usdc).allowance(&w.id, &w.messenger);
    assert_eq!(allowance, 0);
    assert_eq!(
        w.last().unwrap(),
        Call {
            amount: 5 * USD,
            domain: 6,
            recipient: w.b32(7),
            destination_caller: w.b32(0),
            max_fee: 600_000,
            finality: 2000,
            hook: Bytes::from_array(&w.env, &FORWARD),
        }
    );
}

#[test]
fn hook_data_matches_circle_format() {
    let w = World::new();
    assert_eq!(&FORWARD[..12], b"cctp-forward");
    assert!(FORWARD[12..].iter().all(|b| *b == 0));
    w.attempt(USD, 0, 5, Some(9)).unwrap();
    let hook = w.last().unwrap().hook;
    assert_eq!(hook.len(), 65);
    assert_eq!(
        hook.slice(0..12),
        Bytes::from_slice(&w.env, b"cctp-forward")
    );
    assert_eq!(
        hook.slice(24..32),
        Bytes::from_slice(&w.env, &[0, 0, 0, 0, 0, 0, 0, 33])
    );
    assert_eq!(hook.get(32), Some(1));
    assert_eq!(hook.slice(33..65), Bytes::from_slice(&w.env, &[9; 32]));
}

#[test]
fn every_supported_network_works() {
    for domain in [0, 1, 3, 6, 7] {
        World::new().attempt(USD, 0, domain, None).unwrap();
    }
    World::new().attempt(USD, 0, 5, Some(1)).unwrap();
}

#[test]
fn unknown_networks_are_refused() {
    let w = World::new();
    for domain in [2, 4, 8, 27, u32::MAX] {
        assert_eq!(w.attempt(USD, 0, domain, None), Err(Error::BadDomain));
    }
    assert_eq!(w.balance(&w.from), 100 * USD);
}

#[test]
fn bad_amounts_are_refused() {
    let w = World::new();
    for amount in [0, -1, -USD, 5, USD + 1] {
        assert_eq!(w.attempt(amount, 0, 6, None), Err(Error::BadAmount));
    }
}

#[test]
fn bad_fees_are_refused() {
    let w = World::new();
    for fee in [-10, 1, USD, 2 * USD] {
        assert_eq!(w.attempt(USD, fee, 6, None), Err(Error::BadFee));
    }
}

#[test]
fn owner_is_only_for_solana() {
    let w = World::new();
    assert_eq!(w.attempt(USD, 0, 5, None), Err(Error::BadOwner));
    assert_eq!(w.attempt(USD, 0, 6, Some(1)), Err(Error::BadOwner));
}

#[test]
fn needs_the_payers_signature() {
    let w = World::new();
    let r = w.client().try_send(&w.from, &USD, &0, &6, &w.b32(7), &None);
    assert!(r.is_err());

    // Someone else signing does not help.
    let thief = Address::generate(&w.env);
    let owner: Option<BytesN<32>> = None;
    let r = w
        .client()
        .mock_auths(&[MockAuth {
            address: &thief,
            invoke: &MockAuthInvoke {
                contract: &w.id,
                fn_name: "send",
                args: (w.from.clone(), USD, 0i128, 6u32, w.b32(7), owner).into_val(&w.env),
                sub_invokes: &[],
            },
        }])
        .try_send(&w.from, &USD, &0, &6, &w.b32(7), &None);
    assert!(r.is_err());
    assert_eq!(w.balance(&w.from), 100 * USD);
}

#[test]
fn stops_if_money_would_stay_in_the_contract() {
    let w = World::new();
    FakeMessengerClient::new(&w.env, &w.messenger).leave(&1);
    assert_eq!(w.attempt(USD, 0, 6, None), Err(Error::BalanceChanged));
    assert_eq!(w.balance(&w.from), 100 * USD);
    assert_eq!(w.balance(&w.id), 0);
}

#[test]
fn not_enough_usdc_fails_whole_call() {
    let w = World::new();
    let r = w
        .client()
        .mock_all_auths()
        .try_send(&w.from, &(101 * USD), &0, &6, &w.b32(7), &None);
    assert!(r.is_err());
    assert_eq!(w.balance(&w.from), 100 * USD);
}

#[test]
fn config_is_what_was_deployed() {
    let w = World::new();
    assert_eq!(w.client().config(), (w.usdc.clone(), w.messenger.clone()));
}
