#![no_std]
//! Sends USDC from Stellar to six other networks through Circle CCTP, in one call.
//!
//! The contract never keeps money. It pulls exactly `amount` from the payer, lets
//! Circle's TokenMessengerMinter burn it, and checks that its own balance did not change.
//! There is no admin, no upgrade path and no withdraw function.

use soroban_sdk::{
    contract, contractclient, contracterror, contractevent, contractimpl, contracttype, token,
    Address, Bytes, BytesN, Env,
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
}

#[contracttype]
enum Key {
    Usdc,
    Messenger,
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

#[contract]
pub struct Snipbond;

#[contractimpl]
impl Snipbond {
    /// Locks the USDC and TokenMessengerMinter addresses for good.
    pub fn __constructor(env: Env, usdc: Address, messenger: Address) {
        env.storage().instance().set(&Key::Usdc, &usdc);
        env.storage().instance().set(&Key::Messenger, &messenger);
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
        let hook = match (domain == SOLANA, &owner) {
            (true, Some(wallet)) => {
                let mut b = Bytes::from_array(&env, &FORWARD_SOLANA);
                b.append(&Bytes::from(wallet.clone()));
                b
            }
            (false, None) => Bytes::from_array(&env, &FORWARD),
            _ => return Err(Error::BadOwner),
        };

        let store = env.storage().instance();
        store.extend_ttl(30 * DAY, 90 * DAY);
        let usdc: Address = store.get(&Key::Usdc).unwrap();
        let messenger: Address = store.get(&Key::Messenger).unwrap();
        let me = env.current_contract_address();
        let token = token::TokenClient::new(&env, &usdc);

        let before = token.balance(&me);
        token.transfer(&from, &me, &amount);
        token.approve(
            &me,
            &messenger,
            &amount,
            &(env.ledger().sequence() + ALLOWANCE_LEDGERS),
        );
        MessengerClient::new(&env, &messenger).deposit_for_burn_with_hook(
            &me,
            &amount,
            &domain,
            &recipient,
            &usdc,
            &BytesN::from_array(&env, &[0; 32]),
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
        .publish(&env);
        Ok(())
    }

    /// The USDC and TokenMessengerMinter addresses this contract is locked to.
    pub fn config(env: Env) -> (Address, Address) {
        let s = env.storage().instance();
        (s.get(&Key::Usdc).unwrap(), s.get(&Key::Messenger).unwrap())
    }
}

#[cfg(test)]
mod test;
