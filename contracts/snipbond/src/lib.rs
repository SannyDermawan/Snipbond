#![no_std]
//! Sends USDC from Stellar to six other networks through Circle CCTP, in one call.
//! `send` starts from USDC. `sell_and_send` starts from tokens: it sells just enough of
//! them on Soroswap first, so the payer signs once for the sale and the transfer.
//!
//! The contract never keeps money. It pulls exactly `amount` from the payer, lets
//! Circle's TokenMessengerMinter burn it, and checks that its own balance did not change.
//! Tokens that are sold pass through within the same call: it takes no more than the payer
//! agreed to, sells what the pool asks, and gives the rest straight back.
//! There is no admin, no upgrade path and no withdraw function.

use soroban_sdk::{
    auth::{ContractContext, InvokerContractAuthEntry, SubContractInvocation},
    contract, contractclient, contracterror, contractevent, contractimpl, contracttype,
    symbol_short, token, vec, Address, Bytes, BytesN, Env, IntoVal, Vec,
};

/// Circle's finality threshold for a standard transfer.
const FINALITY: u32 = 2000;
/// Ledgers the USDC allowance stays valid. It is used up in the same transaction.
const ALLOWANCE_LEDGERS: u32 = 10;
const SOLANA: u32 = 5;
const DAY: u32 = 17_280;

/// "cctp-forward" padded to 24 bytes, then a 4 byte version (0) and a 4 byte length (0).
const FORWARD: [u8; 32] = *b"cctp-forward\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0";
/// Same prefix, with a 33 byte payload: a flag that asks Circle to create the token
/// account, followed by the wallet that owns it.
const FORWARD_SOLANA: [u8; 33] = *b"cctp-forward\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\x21\x01";

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    /// Amount must be above zero and in whole millionths of a dollar.
    BadAmount = 1,
    /// Fee must be zero or more, below the amount, in whole millionths of a dollar.
    BadFee = 2,
    /// The destination network is not supported.
    BadDomain = 3,
    /// Solana needs the wallet that owns the token account. Other networks must not have one.
    BadOwner = 4,
    /// The contract would have kept or lost money.
    BalanceChanged = 5,
    /// The sales are empty, one of them is for nothing, or together they bring in more than is sent.
    BadSales = 6,
    /// The pool asks for more of a token than the payer agreed to.
    PriceMoved = 7,
}

#[contracttype]
enum Key {
    Usdc,
    Messenger,
    Router,
}

/// One token to sell: exactly `usdc` must come out, for at most `max_in` of `token`.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Sale {
    pub token: Address,
    pub usdc: i128,
    pub max_in: i128,
}

/// Emitted for every token sold inside `sell_and_send`.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Sold {
    #[topic]
    pub from: Address,
    #[topic]
    pub token: Address,
    pub amount: i128,
    pub usdc: i128,
}

/// Emitted for every transfer handed to Circle.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Sent {
    #[topic]
    pub from: Address,
    #[topic]
    pub domain: u32,
    pub recipient: BytesN<32>,
    pub amount: i128,
    pub max_fee: i128,
}

/// The one function we use from Circle's TokenMessengerMinter.
#[contractclient(name = "MessengerClient")]
pub trait Messenger {
    #[allow(clippy::too_many_arguments)]
    fn deposit_for_burn_with_hook(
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
    );
}

/// The functions we use from the Soroswap router. The amounts are what goes in and what comes out.
#[contractclient(name = "RouterClient")]
pub trait Router {
    fn router_get_amounts_in(env: Env, amount_out: i128, path: Vec<Address>) -> Vec<i128>;
    fn router_pair_for(env: Env, token_a: Address, token_b: Address) -> Address;
    fn swap_tokens_for_exact_tokens(
        env: Env,
        amount_out: i128,
        amount_in_max: i128,
        path: Vec<Address>,
        to: Address,
        deadline: u64,
    ) -> Vec<i128>;
}

#[contract]
pub struct Snipbond;

#[contractimpl]
impl Snipbond {
    /// Locks the USDC, TokenMessengerMinter and Soroswap router addresses for good.
    pub fn __constructor(env: Env, usdc: Address, messenger: Address, router: Address) {
        env.storage().instance().set(&Key::Usdc, &usdc);
        env.storage().instance().set(&Key::Messenger, &messenger);
        env.storage().instance().set(&Key::Router, &router);
    }

    /// Sends `amount` USDC (7 decimals) from `from` to `recipient` on another network.
    ///
    /// `recipient` is the address as 32 bytes. On Solana it is the USDC token account and
    /// `owner` is the wallet behind it. Everywhere else `owner` is empty.
    pub fn send(
        env: Env,
        from: Address,
        amount: i128,
        max_fee: i128,
        domain: u32,
        recipient: BytesN<32>,
        owner: Option<BytesN<32>>,
    ) -> Result<(), Error> {
        from.require_auth();
        let hook = check(&env, amount, max_fee, domain, &owner)?;
        let usdc: Address = env.storage().instance().get(&Key::Usdc).unwrap();
        let before = token::TokenClient::new(&env, &usdc).balance(&env.current_contract_address());
        hand_to_circle(
            &env, from, amount, amount, before, max_fee, domain, recipient, hook,
        )
    }

    /// Sells tokens for USDC and sends `amount` of it to another network, all or nothing.
    ///
    /// Each sale states the USDC it must bring in and the most it may cost. When the sales
    /// bring in less than `amount`, the rest comes from the USDC `from` already has. The other
    /// arguments are the same as in `send`. Returns how much of each token was sold.
    #[allow(clippy::too_many_arguments)]
    pub fn sell_and_send(
        env: Env,
        from: Address,
        sales: Vec<Sale>,
        amount: i128,
        max_fee: i128,
        domain: u32,
        recipient: BytesN<32>,
        owner: Option<BytesN<32>>,
    ) -> Result<Vec<i128>, Error> {
        from.require_auth();
        let hook = check(&env, amount, max_fee, domain, &owner)?;
        let mut left = amount;
        for sale in sales.iter() {
            if sale.usdc <= 0 || sale.max_in <= 0 || sale.usdc > left {
                return Err(Error::BadSales);
            }
            left -= sale.usdc;
        }
        if sales.is_empty() {
            return Err(Error::BadSales);
        }

        let store = env.storage().instance();
        let usdc: Address = store.get(&Key::Usdc).unwrap();
        let router = RouterClient::new(&env, &store.get(&Key::Router).unwrap());
        let before = token::TokenClient::new(&env, &usdc).balance(&env.current_contract_address());
        let mut sold = Vec::new(&env);
        for sale in sales.iter() {
            let cost = sell(&env, &router, &from, &usdc, &sale)?;
            sold.push_back(cost);
            Sold {
                from: from.clone(),
                token: sale.token,
                amount: cost,
                usdc: sale.usdc,
            }
            .publish(&env);
        }
        // The sales already brought in all but `left`.
        hand_to_circle(
            &env, from, amount, left, before, max_fee, domain, recipient, hook,
        )?;
        Ok(sold)
    }

    /// The USDC, TokenMessengerMinter and Soroswap router addresses this contract is locked to.
    pub fn config(env: Env) -> (Address, Address, Address) {
        let s = env.storage().instance();
        (
            s.get(&Key::Usdc).unwrap(),
            s.get(&Key::Messenger).unwrap(),
            s.get(&Key::Router).unwrap(),
        )
    }
}

/// Checks everything the payer asked for and builds the note that tells Circle to deliver it.
fn check(
    env: &Env,
    amount: i128,
    max_fee: i128,
    domain: u32,
    owner: &Option<BytesN<32>>,
) -> Result<Bytes, Error> {
    // CCTP counts in 6 decimals, so a seventh one could never arrive.
    if amount <= 0 || amount % 10 != 0 {
        return Err(Error::BadAmount);
    }
    if max_fee < 0 || max_fee >= amount || max_fee % 10 != 0 {
        return Err(Error::BadFee);
    }
    // Ethereum 0, Avalanche 1, Arbitrum 3, Solana 5, Base 6, Polygon 7
    if !matches!(domain, 0 | 1 | 3 | 5 | 6 | 7) {
        return Err(Error::BadDomain);
    }
    Ok(match (domain == SOLANA, owner) {
        (true, Some(wallet)) => {
            let mut b = Bytes::from_array(env, &FORWARD_SOLANA);
            b.append(&Bytes::from(wallet.clone()));
            b
        }
        (false, None) => Bytes::from_array(env, &FORWARD),
        _ => return Err(Error::BadOwner),
    })
}

/// Sells one token of the payer for exactly `sale.usdc`, which stays here until Circle takes it.
///
/// The payer signs before anyone knows what the pool will ask, so the amount that leaves the
/// wallet has to be fixed. That is `max_in`, and what the pool does not need goes back at once.
fn sell(
    env: &Env,
    router: &RouterClient,
    from: &Address,
    usdc: &Address,
    sale: &Sale,
) -> Result<i128, Error> {
    let me = env.current_contract_address();
    let path = vec![env, sale.token.clone(), usdc.clone()];
    let cost = router
        .router_get_amounts_in(&sale.usdc, &path)
        .get(0)
        .unwrap();
    if cost <= 0 || cost > sale.max_in {
        return Err(Error::PriceMoved);
    }
    let token = token::TokenClient::new(env, &sale.token);
    let before = token.balance(&me);
    token.transfer(from, &me, &sale.max_in);
    // Lets the router move exactly `cost` of this token to the pool, in the next call only.
    env.authorize_as_current_contract(vec![
        env,
        InvokerContractAuthEntry::Contract(SubContractInvocation {
            context: ContractContext {
                contract: sale.token.clone(),
                fn_name: symbol_short!("transfer"),
                args: (&me, router.router_pair_for(&sale.token, usdc), cost).into_val(env),
            },
            sub_invocations: vec![env],
        }),
    ]);
    // The transaction carries the time limit, so the router gets none of its own.
    router.swap_tokens_for_exact_tokens(&sale.usdc, &cost, &path, &me, &u64::MAX);
    if cost < sale.max_in {
        token.transfer(&me, from, &(sale.max_in - cost));
    }
    if token.balance(&me) != before {
        return Err(Error::BalanceChanged);
    }
    Ok(cost)
}

/// Lets Circle burn `amount` USDC, after taking `pull` of it from the payer. The rest came from
/// sales. `before` is what the contract held at the start, and what it must hold at the end.
#[allow(clippy::too_many_arguments)]
fn hand_to_circle(
    env: &Env,
    from: Address,
    amount: i128,
    pull: i128,
    before: i128,
    max_fee: i128,
    domain: u32,
    recipient: BytesN<32>,
    hook: Bytes,
) -> Result<(), Error> {
    let store = env.storage().instance();
    store.extend_ttl(30 * DAY, 90 * DAY);
    let usdc: Address = store.get(&Key::Usdc).unwrap();
    let messenger: Address = store.get(&Key::Messenger).unwrap();
    let me = env.current_contract_address();
    let token = token::TokenClient::new(env, &usdc);

    if pull > 0 {
        token.transfer(&from, &me, &pull);
    }
    token.approve(
        &me,
        &messenger,
        &amount,
        &(env.ledger().sequence() + ALLOWANCE_LEDGERS),
    );
    MessengerClient::new(env, &messenger).deposit_for_burn_with_hook(
        &me,
        &amount,
        &domain,
        &recipient,
        &usdc,
        &BytesN::from_array(env, &[0; 32]),
        &max_fee,
        &FINALITY,
        &hook,
    );
    if token.balance(&me) != before {
        return Err(Error::BalanceChanged);
    }

    Sent {
        from,
        domain,
        recipient,
        amount,
        max_fee,
    }
    .publish(env);
    Ok(())
}

#[cfg(test)]
mod test;
