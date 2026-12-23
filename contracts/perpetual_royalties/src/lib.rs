#![no_std]
//! Regalías de reventa para piezas registradas con aval comunitario.
//!
//! Reglas de seguridad (auditoría técnica, oct 2026):
//! - El registro exige la firma de la artesana Y del sello comunitario (derechos colectivos).
//! - La reventa exige la firma del comprador Y del dueño actual (nadie compra sin que el dueño acepte).
//! - Se rechazan precios cuya regalía se redondearía a 0.
//!
//! Límite: la regalía solo aplica a reventas que pasan por este contrato. Una reventa física
//! fuera de la cadena no se puede obligar desde aquí; para eso se necesita un contrato escrito
//! con el comprador.
use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, symbol_short, token, Address, BytesN, Env,
    String, Vec,
};

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum RoyaltyError {
    AlreadyInitialized = 1,
    ItemAlreadyRegistered = 2,
    ItemNotFound = 3,
    Unauthorized = 4,
    InvalidResalePrice = 5,
    NotInitialized = 6,
    InvalidRecipient = 7,
    ChangeNotReady = 8,
    RecipientChangeNotFound = 9,
    RecipientCannotReceive = 10,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PendingRecipientChange {
    pub recipient: Address,
    pub requested_at: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CulturalHeritageItem {
    pub item_id: BytesN<32>,
    pub original_artisan: Address,
    pub current_owner: Address,
    pub community_seal: Address,
    pub provenance_attestation_uid: BytesN<32>,
    pub title: String,
    pub created_at: u64,
}

#[contracttype]
pub enum DataKey {
    Admin,
    CommunalTequioTreasury,
    Item(BytesN<32>),
    RoyaltyRecipient(Address),
    CommunitySeals(Address),
    PendingRecipientChange(BytesN<32>),
    RegisteredArtisan(Address),
}

/// Porcentajes oficiales del protocolo (ver `src/config/protocolFees.ts`).
pub const ARTISAN_ROYALTY_BPS: i128 = 1_000; // 10.00 % regalía a la artesana original
pub const TEQUIO_COMMUNAL_BPS: i128 = 200; // 2.00 % fondo comunitario (Tequio)
pub const RECIPIENT_CHANGE_WAIT_SECONDS: u64 = 90 * 24 * 60 * 60;
const TOTAL_BPS: i128 = 10_000;
const TTL_THRESHOLD: u32 = 100_000;
const TTL_EXTEND_TO: u32 = 500_000;

fn save_item(env: &Env, key: &DataKey, item: &CulturalHeritageItem) {
    env.storage().persistent().set(key, item);
    env.storage()
        .persistent()
        .extend_ttl(key, TTL_THRESHOLD, TTL_EXTEND_TO);
    env.storage()
        .instance()
        .extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);
}

#[contract]
pub struct PerpetualRoyaltiesContract;

#[contractimpl]
impl PerpetualRoyaltiesContract {
    /// Inicializa el protocolo de regalías.
    pub fn initialize(
        env: Env,
        admin: Address,
        communal_treasury: Address,
    ) -> Result<(), RoyaltyError> {
        if env.storage().instance().has(&DataKey::Admin) {
            return Err(RoyaltyError::AlreadyInitialized);
        }
        admin.require_auth();

        env.storage().instance().set(&DataKey::Admin, &admin);
        env.storage()
            .instance()
            .set(&DataKey::CommunalTequioTreasury, &communal_treasury);
        env.storage()
            .instance()
            .extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);
        Ok(())
    }

    /// Registra una pieza. Firman la artesana y el sello de la comunidad.
    pub fn register_heritage_item(
        env: Env,
        item_id: BytesN<32>,
        artisan: Address,
        community_seal: Address,
        provenance_attestation_uid: BytesN<32>,
        title: String,
    ) -> Result<(), RoyaltyError> {
        artisan.require_auth();
        community_seal.require_auth();

        let item_key = DataKey::Item(item_id.clone());
        if env.storage().persistent().has(&item_key) {
            return Err(RoyaltyError::ItemAlreadyRegistered);
        }

        let item = CulturalHeritageItem {
            item_id: item_id.clone(),
            original_artisan: artisan.clone(),
            current_owner: artisan.clone(),
            community_seal: community_seal.clone(),
            provenance_attestation_uid,
            title,
            created_at: env.ledger().timestamp(),
        };
        save_item(&env, &item_key, &item);

        let mut community_seals: Vec<Address> = env
            .storage()
            .persistent()
            .get(&DataKey::CommunitySeals(artisan.clone()))
            .unwrap_or_else(|| Vec::new(&env));
        if !community_seals.contains(&community_seal) {
            community_seals.push_back(community_seal.clone());
            env.storage().persistent().set(
                &DataKey::CommunitySeals(artisan.clone()),
                &community_seals,
            );
        }

        env.storage().persistent().set(
            &DataKey::RegisteredArtisan(artisan.clone()),
            &true,
        );

        env.events()
            .publish((symbol_short!("artisan"), symbol_short!("reg")), item_id);
        Ok(())
    }

    /// Reventa con 10 % de regalía y 2 % al Tequio. Firman comprador y dueño actual.
    pub fn execute_secondary_sale(
        env: Env,
        item_id: BytesN<32>,
        buyer: Address,
        payment_token: Address,
        sale_price: i128,
    ) -> Result<(), RoyaltyError> {
        buyer.require_auth();

        let item_key = DataKey::Item(item_id.clone());
        let mut item: CulturalHeritageItem = env
            .storage()
            .persistent()
            .get(&item_key)
            .ok_or(RoyaltyError::ItemNotFound)?;

        // El dueño actual debe aceptar la venta y el precio.
        item.current_owner.require_auth();

        if buyer == item.current_owner {
            return Err(RoyaltyError::Unauthorized);
        }

        let artisan_royalty = (sale_price * ARTISAN_ROYALTY_BPS) / TOTAL_BPS;
        let tequio_amount = (sale_price * TEQUIO_COMMUNAL_BPS) / TOTAL_BPS;
        if sale_price <= 0 || artisan_royalty <= 0 || tequio_amount <= 0 {
            return Err(RoyaltyError::InvalidResalePrice);
        }
        let seller_proceeds = sale_price - artisan_royalty - tequio_amount;

        let communal_treasury: Address = env
            .storage()
            .instance()
            .get(&DataKey::CommunalTequioTreasury)
            .ok_or(RoyaltyError::NotInitialized)?;

        let recipient = royalty_recipient(&env, &item.original_artisan);
        validate_recipient(&env, &recipient, Some(&item.community_seal))?;

        let token_client = token::Client::new(&env, &payment_token);
        token_client.transfer(&buyer, &recipient, &artisan_royalty);
        token_client.transfer(&buyer, &communal_treasury, &tequio_amount);
        token_client.transfer(&buyer, &item.current_owner, &seller_proceeds);

        item.current_owner = buyer;
        save_item(&env, &item_key, &item);

        env.events().publish(
            (symbol_short!("resale"), symbol_short!("complete")),
            (item_id, artisan_royalty),
        );
        Ok(())
    }

    /// Consulta los datos de una pieza.
    pub fn get_item(env: Env, item_id: BytesN<32>) -> Result<CulturalHeritageItem, RoyaltyError> {
        env.storage()
            .persistent()
            .get(&DataKey::Item(item_id))
            .ok_or(RoyaltyError::ItemNotFound)
    }

    /// Consulta la cuenta donde recibirán las futuras regalías esta artesana.
    pub fn get_royalty_recipient(
        env: Env,
        artisan: Address,
    ) -> Address {
        royalty_recipient(&env, &artisan)
    }

    /// Cambia de inmediato la cuenta de pago. Solo puede firmar la artesana.
    pub fn set_royalty_recipient(
        env: Env,
        artisan: Address,
        recipient: Address,
    ) -> Result<(), RoyaltyError> {
        artisan.require_auth();
        if !env
            .storage()
            .persistent()
            .has(&DataKey::RegisteredArtisan(artisan.clone()))
        {
            return Err(RoyaltyError::Unauthorized);
        }
        validate_recipient(&env, &recipient, None)?;

        let community_seals: Option<Vec<Address>> = env
            .storage()
            .persistent()
            .get(&DataKey::CommunitySeals(artisan.clone()));
        if let Some(seals) = community_seals {
            for seal in seals.iter() {
                if recipient == seal {
                    return Err(RoyaltyError::InvalidRecipient);
                }
            }
        }

        env.storage().persistent().set(
            &DataKey::RoyaltyRecipient(artisan),
            &recipient,
        );
        env.events().publish(
            (symbol_short!("royalty"), symbol_short!("recipient")),
            recipient,
        );
        Ok(())
    }

    /// Solicita cambiar la cuenta de una pieza. Firmans el sello y la nueva cuenta.
    pub fn request_recipient_change(
        env: Env,
        item_id: BytesN<32>,
        new_recipient: Address,
    ) -> Result<(), RoyaltyError> {
        let item: CulturalHeritageItem = env
            .storage()
            .persistent()
            .get(&DataKey::Item(item_id.clone()))
            .ok_or(RoyaltyError::ItemNotFound)?;

        item.community_seal.require_auth();
        new_recipient.require_auth();
        validate_recipient(&env, &new_recipient, Some(&item.community_seal))?;

        let pending = PendingRecipientChange {
            recipient: new_recipient,
            requested_at: env.ledger().timestamp(),
        };
        env.storage().persistent().set(
            &DataKey::PendingRecipientChange(item_id.clone()),
            &pending,
        );

        env.events().publish(
            (symbol_short!("royalty"), symbol_short!("change_req")),
            (item_id, pending.recipient),
        );
        Ok(())
    }

    /// Cancela un cambio pendiente. Solo puede firmarlo el artesano original.
    pub fn cancel_recipient_change(
        env: Env,
        item_id: BytesN<32>,
    ) -> Result<(), RoyaltyError> {
        let item: CulturalHeritageItem = env
            .storage()
            .persistent()
            .get(&DataKey::Item(item_id.clone()))
            .ok_or(RoyaltyError::ItemNotFound)?;
        item.original_artisan.require_auth();

        let key = DataKey::PendingRecipientChange(item_id.clone());
        if !env.storage().persistent().has(&key) {
            return Err(RoyaltyError::RecipientChangeNotFound);
        }
        env.storage().persistent().remove(&key);

        env.events().publish(
            (symbol_short!("royalty"), symbol_short!("change_cancel")),
            item_id,
        );
        Ok(())
    }

    /// Completa un cambio después de 90 días. Cualquiera puede llamarlo.
    pub fn finalize_recipient_change(
        env: Env,
        item_id: BytesN<32>,
    ) -> Result<(), RoyaltyError> {
        let item: CulturalHeritageItem = env
            .storage()
            .persistent()
            .get(&DataKey::Item(item_id.clone()))
            .ok_or(RoyaltyError::ItemNotFound)?;

        let key = DataKey::PendingRecipientChange(item_id.clone());
        let pending: PendingRecipientChange = env
            .storage()
            .persistent()
            .get(&key)
            .ok_or(RoyaltyError::RecipientChangeNotFound)?;

        let elapsed = env
            .ledger()
            .timestamp()
            .saturating_sub(pending.requested_at);
        if elapsed < RECIPIENT_CHANGE_WAIT_SECONDS {
            return Err(RoyaltyError::ChangeNotReady);
        }

        env.storage().persistent().set(
            &DataKey::RoyaltyRecipient(item.original_artisan),
            &pending.recipient,
        );
        env.storage().persistent().remove(&key);

        env.events().publish(
            (symbol_short!("royalty"), symbol_short!("change_done")),
            (item_id, pending.recipient),
        );
        Ok(())
    }
}

fn get_admin(env: &Env) -> Result<Address, RoyaltyError> {
    env.storage()
        .instance()
        .get(&DataKey::Admin)
        .ok_or(RoyaltyError::NotInitialized)
}

fn validate_recipient(env: &Env, recipient: &Address, community_seal: Option<&Address>) -> Result<(), RoyaltyError> {
    if recipient == &get_admin(env)? {
        return Err(RoyaltyError::InvalidRecipient);
    }
    if let Some(seal) = community_seal {
        if recipient == seal {
            return Err(RoyaltyError::InvalidRecipient);
        }
    }
    Ok(())
}

fn royalty_recipient(env: &Env, artisan: &Address) -> Address {
    env.storage()
        .persistent()
        .get(&DataKey::RoyaltyRecipient(artisan.clone()))
        .unwrap_or_else(|| artisan.clone())
}

#[cfg(test)]
mod test;
