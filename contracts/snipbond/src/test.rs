extern crate std;
use super::*;
use soroban_sdk::{
    contract, contractimpl, contracttype,
    testutils::{Address as _, Events as _, MockAuth, MockAuthInvoke},
    token::{StellarAssetClient, TokenClient},
    vec, Address, Bytes, BytesN, Env, Event, IntoVal, Vec,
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

/// Stands in for Soroswap, router and pool in one. A token is worth two dollars, until `price`
/// says how many tokens a hundred dollars cost. `short` pays out that much too little.
#[contract]
pub struct FakeRouter;

#[contractimpl]
impl FakeRouter {
    pub fn short(env: Env, by: i128) {
        env.storage().instance().set(&0u32, &by);
    }
    pub fn price(env: Env, per_hundred: i128) {
        env.storage().instance().set(&1u32, &per_hundred);
    }
    pub fn router_get_amounts_in(env: Env, amount_out: i128, _path: Vec<Address>) -> Vec<i128> {
        let price: i128 = env.storage().instance().get(&1u32).unwrap_or(50);
        vec![&env, amount_out * price / 100, amount_out]
    }
    pub fn router_pair_for(env: Env, _token_a: Address, _token_b: Address) -> Address {
        env.current_contract_address()
    }
    pub fn swap_tokens_for_exact_tokens(
        env: Env,
        amount_out: i128,
        amount_in_max: i128,
        path: Vec<Address>,
        to: Address,
        deadline: u64,
    ) -> Vec<i128> {
        to.require_auth();
        assert_eq!(deadline, u64::MAX);
        let amounts = Self::router_get_amounts_in(env.clone(), amount_out, path.clone());
        let cost = amounts.get(0).unwrap();
        assert!(cost <= amount_in_max);
        let me = env.current_contract_address();
        let by: i128 = env.storage().instance().get(&0u32).unwrap_or(0);
        TokenClient::new(&env, &path.get(0).unwrap()).transfer(&to, &me, &cost);
        TokenClient::new(&env, &path.get(1).unwrap()).transfer(&me, &to, &(amount_out - by));
        amounts
    }
}

struct World {
    env: Env,
    id: Address,
    from: Address,
    usdc: Address,
    messenger: Address,
    router: Address,
    bond: Address,
}

const USD: i128 = 10_000_000;

impl World {
    fn new() -> Self {
        let env = Env::default();
        let usdc = env
            .register_stellar_asset_contract_v2(Address::generate(&env))
            .address();
        let messenger = env.register(FakeMessenger, ());
        let router = env.register(FakeRouter, ());
        let id = env.register(Snipbond, (usdc.clone(), messenger.clone(), router.clone()));
        let from = Address::generate(&env);
        let bond = env
            .register_stellar_asset_contract_v2(Address::generate(&env))
            .address();
        StellarAssetClient::new(&env, &bond)
            .mock_all_auths()
            .mint(&from, &(10 * USD));
        StellarAssetClient::new(&env, &usdc)
            .mock_all_auths()
            .mint(&router, &(1000 * USD));
        StellarAssetClient::new(&env, &usdc)
            .mock_all_auths()
            .mint(&from, &(100 * USD));
        World {
            env,
            id,
            from,
            usdc,
            messenger,
            router,
            bond,
        }
    }
    fn client(&self) -> SnipbondClient<'_> {
        SnipbondClient::new(&self.env, &self.id)
    }
    fn balance(&self, who: &Address) -> i128 {
        TokenClient::new(&self.env, &self.usdc).balance(who)
    }
    fn bonds(&self, who: &Address) -> i128 {
        TokenClient::new(&self.env, &self.bond).balance(who)
    }
    fn sale(&self, usdc: i128, max_in: i128) -> Sale {
        Sale {
            token: self.bond.clone(),
            usdc,
            max_in,
        }
    }
    /// Sells and sends `amount` to Base, with a fee of 6 cents.
    fn sell(&self, sales: &[Sale], amount: i128) -> Result<Vec<i128>, Option<Error>> {
        match self.client().mock_all_auths().try_sell_and_send(
            &self.from,
            &Vec::from_slice(&self.env, sales),
            &amount,
            &600_000,
            &6,
            &self.b32(7),
            &None,
        ) {
            Ok(sold) => Ok(sold.unwrap()),
            Err(e) => Err(e.ok()),
        }
    }
    fn untouched(&self) {
        assert_eq!(self.balance(&self.from), 100 * USD);
        assert_eq!(self.bonds(&self.from), 10 * USD);
        assert_eq!(self.last(), None);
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
    assert_eq!(
        w.client().config(),
        (w.usdc.clone(), w.messenger.clone(), w.router.clone())
    );
}

#[test]
fn sells_and_sends_in_one_call() {
    let w = World::new();
    let sold = w
        .sell(&[w.sale(4 * USD, 2 * USD), w.sale(2 * USD, USD)], 6 * USD)
        .unwrap();
    let events = w.env.events().all().filter_by_contract(&w.id);
    assert_eq!(sold, vec![&w.env, 2 * USD, USD]);
    let one = |amount, usdc| Sold {
        from: w.from.clone(),
        token: w.bond.clone(),
        amount,
        usdc,
    };
    let sent = Sent {
        from: w.from.clone(),
        domain: 6,
        recipient: w.b32(7),
        amount: 6 * USD,
        max_fee: 600_000,
    };
    assert_eq!(
        events,
        std::vec![
            one(2 * USD, 4 * USD).to_xdr(&w.env, &w.id),
            one(USD, 2 * USD).to_xdr(&w.env, &w.id),
            sent.to_xdr(&w.env, &w.id),
        ]
    );
    // Only the bonds moved. The dollars went straight through.
    assert_eq!(w.bonds(&w.from), 7 * USD);
    assert_eq!(w.balance(&w.from), 100 * USD);
    assert_eq!((w.balance(&w.id), w.bonds(&w.id)), (0, 0));
    assert_eq!(w.balance(&w.messenger), 6 * USD);
    assert_eq!(w.last().unwrap().amount, 6 * USD);
}

#[test]
fn dollars_already_there_can_cover_the_rest() {
    let w = World::new();
    w.sell(&[w.sale(4 * USD, 2 * USD)], 5 * USD).unwrap();
    assert_eq!(w.balance(&w.from), 99 * USD);
    assert_eq!(w.bonds(&w.from), 8 * USD);
}

#[test]
fn bad_sales_are_refused() {
    let w = World::new();
    let bad = Err(Some(Error::BadSales));
    assert_eq!(w.sell(&[], USD), bad);
    assert_eq!(w.sell(&[w.sale(0, USD)], USD), bad);
    assert_eq!(w.sell(&[w.sale(-USD, USD)], USD), bad);
    assert_eq!(w.sell(&[w.sale(USD, 0)], USD), bad);
    assert_eq!(w.sell(&[w.sale(2 * USD, USD)], USD), bad);
    assert_eq!(w.sell(&[w.sale(USD, USD), w.sale(1, USD)], USD), bad);
    assert_eq!(w.sell(&[w.sale(i128::MAX, USD)], USD), bad);
    assert_eq!(w.sell(&[w.sale(USD, USD)], 5), Err(Some(Error::BadAmount)));
    w.untouched();
}

#[test]
fn a_price_above_the_limit_cancels_everything() {
    let w = World::new();
    let first = w.sale(2 * USD, USD);
    let r = w.sell(&[first, w.sale(2 * USD, USD - 1)], 4 * USD);
    assert_eq!(r, Err(Some(Error::PriceMoved)));
    w.untouched();
}

#[test]
fn a_failed_transfer_gives_the_bonds_back() {
    let w = World::new();
    FakeMessengerClient::new(&w.env, &w.messenger).leave(&1);
    let r = w.sell(&[w.sale(2 * USD, USD)], 2 * USD);
    assert_eq!(r, Err(Some(Error::BalanceChanged)));
    w.untouched();
}

#[test]
fn a_router_that_pays_too_little_cannot_take_more() {
    let w = World::new();
    // The contract has no dollars of its own to fill the gap, so nothing happens.
    FakeRouterClient::new(&w.env, &w.router).short(&1);
    assert!(w.sell(&[w.sale(2 * USD, USD)], 2 * USD).is_err());
    w.untouched();
    // And if it did hold some, they would not be used either.
    StellarAssetClient::new(&w.env, &w.usdc)
        .mock_all_auths()
        .mint(&w.id, &USD);
    let r = w.sell(&[w.sale(2 * USD, USD)], 2 * USD);
    assert_eq!(r, Err(Some(Error::BalanceChanged)));
    w.untouched();
}

/// Someone else trades between the signature and the payment. The signature still holds, the pool
/// gets what it asks for now, and the payer gets the rest back.
#[test]
fn a_small_price_move_after_signing_does_not_break_the_payment() {
    let w = World::new();
    let sales = vec![&w.env, w.sale(4 * USD, 2 * USD + USD / 10)];
    let owner: Option<BytesN<32>> = None;
    let args = (
        w.from.clone(),
        sales.clone(),
        5 * USD,
        0i128,
        6u32,
        w.b32(7),
        owner.clone(),
    );
    let signed = [
        MockAuthInvoke {
            contract: &w.bond,
            fn_name: "transfer",
            args: (w.from.clone(), w.id.clone(), 2 * USD + USD / 10).into_val(&w.env),
            sub_invokes: &[],
        },
        MockAuthInvoke {
            contract: &w.usdc,
            fn_name: "transfer",
            args: (w.from.clone(), w.id.clone(), USD).into_val(&w.env),
            sub_invokes: &[],
        },
    ];
    for (price, sold) in [(50, 2 * USD), (52, 2 * USD + USD / 100 * 8)] {
        FakeRouterClient::new(&w.env, &w.router).price(&price);
        let before = w.bonds(&w.from);
        let r = w
            .client()
            .mock_auths(&[MockAuth {
                address: &w.from,
                invoke: &MockAuthInvoke {
                    contract: &w.id,
                    fn_name: "sell_and_send",
                    args: args.clone().into_val(&w.env),
                    sub_invokes: &signed,
                },
            }])
            .sell_and_send(&w.from, &sales, &(5 * USD), &0, &6, &w.b32(7), &owner);
        assert_eq!(r, vec![&w.env, sold]);
        assert_eq!(before - w.bonds(&w.from), sold);
        assert_eq!((w.balance(&w.id), w.bonds(&w.id)), (0, 0));
    }
    assert_eq!(w.balance(&w.from), 98 * USD);
}

#[test]
fn selling_needs_the_payers_signature() {
    let w = World::new();
    let sales = vec![&w.env, w.sale(2 * USD, USD)];
    let r = w
        .client()
        .try_sell_and_send(&w.from, &sales, &(2 * USD), &0, &6, &w.b32(7), &None);
    assert!(r.is_err());
    w.untouched();
}
