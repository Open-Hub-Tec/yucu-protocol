#![cfg(test)]
extern crate std;
use super::*;
use soroban_sdk::{
    testutils::{Address as _, Events as _, Ledger as _, MockAuth, MockAuthInvoke},
    token::{Client as TokenClient, StellarAssetClient},
    Env, IntoVal,
};

/// Token de prueba que puede negarse a recibir en una cuenta. La red de pruebas de Stellar crea el
/// trustline sola al recibir, así que no se puede fabricar una cuenta que rechace cobros con un
/// token real; este token imita ese caso para probar `RecipientCannotReceive`.
mod token_de_prueba {
    use soroban_sdk::{contract, contractimpl, contracttype, Address, Env};

    #[contracttype]
    pub enum Key {
        Balance(Address),
        Bloqueada(Address),
    }

    #[contract]
    pub struct TokenDePrueba;

    #[contractimpl]
    impl TokenDePrueba {
        pub fn mint(env: Env, to: Address, amount: i128) {
            let key = Key::Balance(to.clone());
            let saldo: i128 = env.storage().persistent().get(&key).unwrap_or(0);
            env.storage().persistent().set(&key, &(saldo + amount));
        }

        /// A partir de aquí, esta cuenta no puede recibir el token.
        pub fn block(env: Env, who: Address) {
            env.storage().persistent().set(&Key::Bloqueada(who), &true);
        }

        pub fn balance(env: Env, who: Address) -> i128 {
            env.storage()
                .persistent()
                .get(&Key::Balance(who))
                .unwrap_or(0)
        }

        pub fn transfer(env: Env, from: Address, to: Address, amount: i128) {
            from.require_auth();
            if env.storage().persistent().has(&Key::Bloqueada(to.clone())) {
                panic!("la cuenta no puede recibir este token");
            }
            let from_key = Key::Balance(from.clone());
            let saldo_from: i128 = env.storage().persistent().get(&from_key).unwrap_or(0);
            if saldo_from < amount {
                panic!("saldo insuficiente");
            }
            env.storage()
                .persistent()
                .set(&from_key, &(saldo_from - amount));
            let to_key = Key::Balance(to.clone());
            let saldo_to: i128 = env.storage().persistent().get(&to_key).unwrap_or(0);
            env.storage()
                .persistent()
                .set(&to_key, &(saldo_to + amount));
        }
    }
}

use token_de_prueba::{TokenDePrueba, TokenDePruebaClient};

struct Setup<'a> {
    env: Env,
    client: PerpetualRoyaltiesContractClient<'a>,
    admin: Address,
    token: Address,
    treasury: Address,
    community: Address,
    artisan: Address,
    item_id: BytesN<32>,
}

fn setup<'a>() -> Setup<'a> {
    let env = Env::default();
    env.mock_all_auths();

    let admin = Address::generate(&env);
    let treasury = Address::generate(&env);
    let id = env.register(
        PerpetualRoyaltiesContract,
        (admin.clone(), treasury.clone()),
    );
    let client = PerpetualRoyaltiesContractClient::new(&env, &id);

    let token_admin = Address::generate(&env);
    let token = env
        .register_stellar_asset_contract_v2(token_admin)
        .address();
    client.set_allowed_token(&admin, &token, &true);

    let artisan = Address::generate(&env);
    let community = Address::generate(&env);
    let item_id = BytesN::from_array(&env, &[5u8; 32]);
    client.register_heritage_item(
        &item_id,
        &artisan,
        &community,
        &BytesN::from_array(&env, &[6u8; 32]),
    );

    Setup {
        env,
        client,
        admin,
        token,
        treasury,
        community,
        artisan,
        item_id,
    }
}

#[test]
fn el_constructor_ata_el_admin() {
    let s = setup();
    let intruso = Address::generate(&s.env);
    let otro_token = Address::generate(&s.env);
    assert_eq!(
        s.client.try_set_allowed_token(&intruso, &otro_token, &true),
        Err(Ok(RoyaltyError::Unauthorized))
    );
    // El admin del constructor sí puede.
    s.client.set_allowed_token(&s.admin, &otro_token, &true);
}

#[test]
fn registro_exige_firma_de_artesana_y_comunidad() {
    let env = Env::default();
    env.mock_all_auths();
    let admin = Address::generate(&env);
    let treasury = Address::generate(&env);
    let id = env.register(PerpetualRoyaltiesContract, (admin, treasury));
    let c = PerpetualRoyaltiesContractClient::new(&env, &id);
    let artisan = Address::generate(&env);
    let community = Address::generate(&env);
    c.register_heritage_item(
        &BytesN::from_array(&env, &[1u8; 32]),
        &artisan,
        &community,
        &BytesN::from_array(&env, &[2u8; 32]),
    );
    let firmantes: std::vec::Vec<Address> = env.auths().iter().map(|(a, _)| a.clone()).collect();
    assert!(firmantes.contains(&artisan));
    assert!(firmantes.contains(&community));
}

#[test]
fn reventa_reparte_regalia_y_tequio() {
    let s = setup();
    let buyer = Address::generate(&s.env);
    StellarAssetClient::new(&s.env, &s.token).mint(&buyer, &10_000);

    // Primera venta: la artesana es la dueña actual, así que recibe regalía + venta.
    s.client
        .execute_secondary_sale(&s.item_id, &buyer, &s.token, &10_000);

    let tk = TokenClient::new(&s.env, &s.token);
    assert_eq!(tk.balance(&s.artisan), 1_000 + 8_800);
    assert_eq!(tk.balance(&s.treasury), 200);
    assert_eq!(s.client.get_item(&s.item_id).current_owner, buyer);
}

#[test]
fn el_evento_de_reventa_lleva_vendedor_comprador_y_regalia() {
    let s = setup();
    let buyer = Address::generate(&s.env);
    StellarAssetClient::new(&s.env, &s.token).mint(&buyer, &10_000);
    s.client
        .execute_secondary_sale(&s.item_id, &buyer, &s.token, &10_000);

    let eventos = s.env.events().all();
    let (_, topics, data) = eventos.last().expect("la reventa publica un evento");
    let esperado: soroban_sdk::Vec<soroban_sdk::Val> =
        (symbol_short!("resale"), symbol_short!("complete")).into_val(&s.env);
    assert_eq!(topics, esperado);
    let datos: (BytesN<32>, Address, Address, i128) = data.into_val(&s.env);
    assert_eq!(datos.0, s.item_id);
    assert_eq!(datos.1, s.artisan);
    assert_eq!(datos.2, buyer);
    assert_eq!(datos.3, 1_000);
}

#[test]
fn la_reventa_exige_la_firma_del_dueno_actual() {
    let s = setup();
    let buyer = Address::generate(&s.env);
    StellarAssetClient::new(&s.env, &s.token).mint(&buyer, &10_000);
    s.client
        .execute_secondary_sale(&s.item_id, &buyer, &s.token, &10_000);

    let firmantes: std::vec::Vec<Address> = s.env.auths().iter().map(|(a, _)| a.clone()).collect();
    assert!(firmantes.contains(&buyer));
    assert!(
        firmantes.contains(&s.artisan),
        "el dueño actual debe firmar la venta"
    );
}

#[test]
fn rechaza_precios_que_borran_la_regalia() {
    let s = setup();
    let buyer = Address::generate(&s.env);
    StellarAssetClient::new(&s.env, &s.token).mint(&buyer, &10_000);
    let res = s
        .client
        .try_execute_secondary_sale(&s.item_id, &buyer, &s.token, &1);
    assert_eq!(res, Err(Ok(RoyaltyError::InvalidResalePrice)));
    let res = s
        .client
        .try_execute_secondary_sale(&s.item_id, &buyer, &s.token, &0);
    assert_eq!(res, Err(Ok(RoyaltyError::InvalidResalePrice)));
}

#[test]
fn el_dueno_no_se_vende_a_si_mismo() {
    let s = setup();
    let res = s
        .client
        .try_execute_secondary_sale(&s.item_id, &s.artisan, &s.token, &10_000);
    assert_eq!(res, Err(Ok(RoyaltyError::Unauthorized)));
}

#[test]
fn no_permite_registrar_la_misma_pieza_dos_veces() {
    let s = setup();
    let otra_artesana = Address::generate(&s.env);
    let otra_comunidad = Address::generate(&s.env);
    let res = s.client.try_register_heritage_item(
        &s.item_id,
        &otra_artesana,
        &otra_comunidad,
        &BytesN::from_array(&s.env, &[9u8; 32]),
    );
    assert_eq!(res, Err(Ok(RoyaltyError::ItemAlreadyRegistered)));
}

#[test]
fn reventa_o_consulta_de_pieza_inexistente_devuelve_error() {
    let s = setup();
    let buyer = Address::generate(&s.env);
    let inexistente = BytesN::from_array(&s.env, &[99u8; 32]);

    let res_get = s.client.try_get_item(&inexistente);
    assert_eq!(res_get, Err(Ok(RoyaltyError::ItemNotFound)));

    let res_sale = s
        .client
        .try_execute_secondary_sale(&inexistente, &buyer, &s.token, &10_000);
    assert_eq!(res_sale, Err(Ok(RoyaltyError::ItemNotFound)));

    let res_traspaso =
        s.client
            .try_transfer_with_artisan_consent(&inexistente, &buyer, &None::<BytesN<32>>);
    assert_eq!(res_traspaso, Err(Ok(RoyaltyError::ItemNotFound)));
}

#[test]
fn reventa_falla_si_el_comprador_no_tiene_saldo() {
    let s = setup();
    let comprador_sin_fondos = Address::generate(&s.env);
    let res =
        s.client
            .try_execute_secondary_sale(&s.item_id, &comprador_sin_fondos, &s.token, &10_000);
    assert_eq!(res, Err(Ok(RoyaltyError::InsufficientFunds)));
    assert_eq!(s.client.get_item(&s.item_id).current_owner, s.artisan);
}

#[test]
fn un_token_fuera_de_la_lista_se_rechaza() {
    let s = setup();
    let buyer = Address::generate(&s.env);
    let token_falso = s
        .env
        .register_stellar_asset_contract_v2(Address::generate(&s.env))
        .address();
    StellarAssetClient::new(&s.env, &token_falso).mint(&buyer, &10_000);

    let res = s
        .client
        .try_execute_secondary_sale(&s.item_id, &buyer, &token_falso, &10_000);
    assert_eq!(res, Err(Ok(RoyaltyError::TokenNotAllowed)));
    assert_eq!(s.client.get_item(&s.item_id).current_owner, s.artisan);

    // El admin lo permite y la misma reventa ya pasa.
    s.client.set_allowed_token(&s.admin, &token_falso, &true);
    s.client
        .execute_secondary_sale(&s.item_id, &buyer, &token_falso, &10_000);
    assert_eq!(s.client.get_item(&s.item_id).current_owner, buyer);
}

#[test]
fn la_reventa_falla_si_la_artesana_no_puede_recibir() {
    let s = setup();
    let token_id = s.env.register(TokenDePrueba, ());
    let token = TokenDePruebaClient::new(&s.env, &token_id);
    s.client.set_allowed_token(&s.admin, &token_id, &true);

    let buyer = Address::generate(&s.env);
    token.mint(&buyer, &10_000);
    token.block(&s.artisan);

    let res = s
        .client
        .try_execute_secondary_sale(&s.item_id, &buyer, &token_id, &10_000);
    assert_eq!(res, Err(Ok(RoyaltyError::RecipientCannotReceive)));

    // No se movió nada y el dueño no cambió.
    assert_eq!(token.balance(&buyer), 10_000);
    assert_eq!(token.balance(&s.artisan), 0);
    assert_eq!(token.balance(&s.treasury), 0);
    assert_eq!(s.client.get_item(&s.item_id).current_owner, s.artisan);
}

#[test]
fn la_reventa_falla_si_la_comunidad_no_puede_recibir() {
    let s = setup();
    let token_id = s.env.register(TokenDePrueba, ());
    let token = TokenDePruebaClient::new(&s.env, &token_id);
    s.client.set_allowed_token(&s.admin, &token_id, &true);

    let buyer = Address::generate(&s.env);
    token.mint(&buyer, &10_000);
    token.block(&s.treasury);

    let res = s
        .client
        .try_execute_secondary_sale(&s.item_id, &buyer, &token_id, &10_000);
    assert_eq!(res, Err(Ok(RoyaltyError::RecipientCannotReceive)));
    assert_eq!(token.balance(&buyer), 10_000);
    assert_eq!(token.balance(&s.artisan), 0);
    assert_eq!(token.balance(&s.treasury), 0);
    assert_eq!(s.client.get_item(&s.item_id).current_owner, s.artisan);
}

#[test]
fn el_traspaso_con_consentimiento_necesita_la_firma_de_la_artesana() {
    let env = Env::default();
    let admin = Address::generate(&env);
    let treasury = Address::generate(&env);
    let id = env.register(PerpetualRoyaltiesContract, (admin, treasury));
    let c = PerpetualRoyaltiesContractClient::new(&env, &id);

    let artisan = Address::generate(&env);
    let community = Address::generate(&env);
    let item_id = BytesN::from_array(&env, &[5u8; 32]);
    env.mock_all_auths();
    c.register_heritage_item(
        &item_id,
        &artisan,
        &community,
        &BytesN::from_array(&env, &[6u8; 32]),
    );

    // La pieza pasa a otra persona: ahora la dueña actual ya no es la artesana original.
    let dueno_actual = Address::generate(&env);
    c.transfer_with_artisan_consent(&item_id, &dueno_actual, &None::<BytesN<32>>);

    // Firman el dueño actual y el nuevo dueño, pero no la artesana original.
    let nuevo_dueno = Address::generate(&env);
    let invocacion_dueno = MockAuthInvoke {
        contract: &id,
        fn_name: "transfer_with_artisan_consent",
        args: (item_id.clone(), nuevo_dueno.clone(), None::<BytesN<32>>).into_val(&env),
        sub_invokes: &[],
    };
    let invocacion_nuevo = MockAuthInvoke {
        contract: &id,
        fn_name: "transfer_with_artisan_consent",
        args: (item_id.clone(), nuevo_dueno.clone(), None::<BytesN<32>>).into_val(&env),
        sub_invokes: &[],
    };
    env.mock_auths(&[
        MockAuth {
            address: &dueno_actual,
            invoke: &invocacion_dueno,
        },
        MockAuth {
            address: &nuevo_dueno,
            invoke: &invocacion_nuevo,
        },
    ]);

    let res = c.try_transfer_with_artisan_consent(&item_id, &nuevo_dueno, &None::<BytesN<32>>);
    assert!(res.is_err(), "sin la firma de la artesana no hay traspaso");
    assert_eq!(c.get_item(&item_id).current_owner, dueno_actual);
}

#[test]
fn el_traspaso_con_consentimiento_cambia_de_dueno_sin_mover_saldos() {
    let s = setup();
    let buyer = Address::generate(&s.env);
    StellarAssetClient::new(&s.env, &s.token).mint(&buyer, &10_000);
    s.client
        .execute_secondary_sale(&s.item_id, &buyer, &s.token, &10_000);

    let tk = TokenClient::new(&s.env, &s.token);
    let antes_artesana = tk.balance(&s.artisan);
    let antes_tesoreria = tk.balance(&s.treasury);
    let antes_comprador = tk.balance(&buyer);

    let tercero = Address::generate(&s.env);
    s.client.transfer_with_artisan_consent(
        &s.item_id,
        &tercero,
        &Some(BytesN::from_array(&s.env, &[7u8; 32])),
    );

    // Las firmas se leen antes de la siguiente llamada: cada invocación reinicia el registro.
    // Firman el dueño actual (el comprador), el nuevo dueño y la artesana original.
    let firmantes: std::vec::Vec<Address> = s.env.auths().iter().map(|(a, _)| a.clone()).collect();
    assert!(firmantes.contains(&buyer));
    assert!(firmantes.contains(&tercero));
    assert!(firmantes.contains(&s.artisan));

    assert_eq!(s.client.get_item(&s.item_id).current_owner, tercero);
    assert_eq!(tk.balance(&s.artisan), antes_artesana);
    assert_eq!(tk.balance(&s.treasury), antes_tesoreria);
    assert_eq!(tk.balance(&buyer), antes_comprador);
}

#[test]
fn el_traspaso_publica_un_evento_distinto_al_de_la_reventa() {
    let s = setup();
    let nuevo_dueno = Address::generate(&s.env);
    s.client.transfer_with_artisan_consent(
        &s.item_id,
        &nuevo_dueno,
        &Some(BytesN::from_array(&s.env, &[7u8; 32])),
    );

    let eventos = s.env.events().all();
    let (_, topics, data) = eventos.last().expect("el traspaso publica un evento");
    let esperado: soroban_sdk::Vec<soroban_sdk::Val> =
        (symbol_short!("consent"), symbol_short!("transfer")).into_val(&s.env);
    assert_eq!(topics, esperado);
    let datos: (BytesN<32>, Address, Address, Option<BytesN<32>>) = data.into_val(&s.env);
    assert_eq!(datos.0, s.item_id);
    assert_eq!(datos.1, s.artisan);
    assert_eq!(datos.2, nuevo_dueno);
    assert_eq!(datos.3, Some(BytesN::from_array(&s.env, &[7u8; 32])));
}

#[test]
fn solo_el_admin_pasa_la_verificacion_de_upgrade() {
    let s = setup();
    let intruso = Address::generate(&s.env);
    let hash = BytesN::from_array(&s.env, &[3u8; 32]);

    assert_eq!(
        s.client.try_upgrade(&intruso, &hash),
        Err(Ok(RoyaltyError::Unauthorized))
    );

    // El admin pasa la verificación y llega a `update_current_contract_wasm`. El entorno de pruebas
    // no tiene un wasm nuevo que subir, así que la llamada falla en la red, no por autorización.
    let res = s.client.try_upgrade(&s.admin, &hash);
    assert!(
        !matches!(res, Err(Ok(RoyaltyError::Unauthorized))),
        "el admin no debe recibir Unauthorized"
    );
    assert!(res.is_err(), "sin wasm subido la red rechaza el cambio");
}

#[test]
fn la_pieza_no_guarda_titulo_ni_texto_libre() {
    let s = setup();
    let item = s.client.get_item(&s.item_id);
    assert_eq!(item.item_id, s.item_id);
    assert_eq!(item.original_artisan, s.artisan);
    assert_eq!(item.current_owner, s.artisan);
    // El struct solo tiene item_id, direcciones, el uid de la atestación y la fecha.
    let _: (BytesN<32>, Address, Address, Address, BytesN<32>, u64) = (
        item.item_id,
        item.original_artisan,
        item.current_owner,
        item.community_seal,
        item.provenance_attestation_uid,
        item.created_at,
    );
}

#[test]
fn el_traspaso_con_consentimiento_funciona_si_la_artesana_es_la_duena_actual() {
    let env = Env::default();
    let admin = Address::generate(&env);
    let treasury = Address::generate(&env);
    let id = env.register(PerpetualRoyaltiesContract, (admin, treasury));
    let c = PerpetualRoyaltiesContractClient::new(&env, &id);

    let artisan = Address::generate(&env);
    let community = Address::generate(&env);
    let item_id = BytesN::from_array(&env, &[5u8; 32]);
    env.mock_all_auths();
    c.register_heritage_item(
        &item_id,
        &artisan,
        &community,
        &BytesN::from_array(&env, &[6u8; 32]),
    );

    // Un token de verdad para comprobar que el traspaso no mueve saldos.
    let token = env
        .register_stellar_asset_contract_v2(Address::generate(&env))
        .address();
    let tk = TokenClient::new(&env, &token);
    StellarAssetClient::new(&env, &token).mint(&artisan, &5_000);

    // Regalo o trueque: la dueña actual ES la artesana original. El contrato le pide una sola firma
    // y esa firma cubre los dos papeles (dueña y artesana).
    let nuevo_dueno = Address::generate(&env);
    let recibo = BytesN::from_array(&env, &[7u8; 32]);
    let invocacion = MockAuthInvoke {
        contract: &id,
        fn_name: "transfer_with_artisan_consent",
        args: (item_id.clone(), nuevo_dueno.clone(), Some(recibo.clone())).into_val(&env),
        sub_invokes: &[],
    };
    // Una sola entrada de la artesana cubre sus dos papeles (dueña y artesana); la otra es del
    // nuevo dueño. No se usa `mock_all_auths`: si faltara alguna firma, el traspaso fallaría.
    env.mock_auths(&[
        MockAuth {
            address: &artisan,
            invoke: &invocacion,
        },
        MockAuth {
            address: &nuevo_dueno,
            invoke: &invocacion,
        },
    ]);

    c.transfer_with_artisan_consent(&item_id, &nuevo_dueno, &Some(recibo.clone()));

    // Las firmas del traspaso son exactamente dos: la artesana (que cubre los dos papeles) y el
    // nuevo dueño. Se leen antes de la siguiente llamada, porque cada invocación reinicia el registro.
    let firmantes: std::vec::Vec<Address> = env.auths().iter().map(|(a, _)| a.clone()).collect();
    assert_eq!(
        firmantes.len(),
        2,
        "una firma de la artesana cubre sus dos papeles"
    );
    assert!(firmantes.contains(&artisan));
    assert!(firmantes.contains(&nuevo_dueno));

    // El evento es el del traspaso con consentimiento y lleva el hash del comprobante.
    let eventos = env.events().all();
    let (_, topics, data) = eventos.last().expect("el traspaso publica un evento");
    let esperado: soroban_sdk::Vec<soroban_sdk::Val> =
        (symbol_short!("consent"), symbol_short!("transfer")).into_val(&env);
    assert_eq!(topics, esperado);
    let datos: (BytesN<32>, Address, Address, Option<BytesN<32>>) = data.into_val(&env);
    assert_eq!(datos.0, item_id);
    assert_eq!(datos.1, artisan);
    assert_eq!(datos.2, nuevo_dueno);
    assert_eq!(datos.3, Some(recibo));

    let item = c.get_item(&item_id);
    assert_eq!(item.current_owner, nuevo_dueno);
    assert_eq!(item.original_artisan, artisan);

    // No se movió dinero: la artesana conserva sus 5 000 y el nuevo dueño no recibe tokens.
    assert_eq!(tk.balance(&artisan), 5_000);
    assert_eq!(tk.balance(&nuevo_dueno), 0);
}

#[test]
fn el_reparto_redondea_hacia_abajo_y_suma_el_precio_completo() {
    let s = setup();
    let buyer = Address::generate(&s.env);
    StellarAssetClient::new(&s.env, &s.token).mint(&buyer, &9_999);

    // 9 999 * 10 % = 999.9 -> 999 (la división trunca); 9 999 * 2 % = 199.98 -> 199;
    // el resto, 8 801, va al vendedor.
    s.client
        .execute_secondary_sale(&s.item_id, &buyer, &s.token, &9_999);

    let tk = TokenClient::new(&s.env, &s.token);
    assert_eq!(tk.balance(&s.artisan), 999 + 8_801);
    assert_eq!(tk.balance(&s.treasury), 199);
    assert_eq!(tk.balance(&buyer), 0);
    // Nada se pierde ni se inventa: las tres partes suman exactamente el precio.
    assert_eq!(999 + 199 + 8_801, 9_999);
}

#[test]
fn un_precio_enorme_devuelve_amount_too_large_y_no_cobra() {
    let s = setup();
    let buyer = Address::generate(&s.env);
    StellarAssetClient::new(&s.env, &s.token).mint(&buyer, &100);

    // `i128::MAX * 1 000` no cabe en `i128`: en vez de un monto equivocado, error.
    let res = s
        .client
        .try_execute_secondary_sale(&s.item_id, &buyer, &s.token, &i128::MAX);
    assert_eq!(res, Err(Ok(RoyaltyError::AmountTooLarge)));
    assert_eq!(s.client.get_item(&s.item_id).current_owner, s.artisan);
    assert_eq!(TokenClient::new(&s.env, &s.token).balance(&buyer), 100);

    // Un precio enorme pero que sí cabe en `i128` no desborda: falla por saldo, no por tamaño.
    let grande = i128::MAX / ARTISAN_ROYALTY_BPS;
    let res = s
        .client
        .try_execute_secondary_sale(&s.item_id, &buyer, &s.token, &grande);
    assert_eq!(res, Err(Ok(RoyaltyError::InsufficientFunds)));
}

#[test]
fn la_autoventa_falla_con_unauthorized_y_no_pide_firmas() {
    let env = Env::default();
    let admin = Address::generate(&env);
    let treasury = Address::generate(&env);
    let id = env.register(PerpetualRoyaltiesContract, (admin.clone(), treasury));
    let c = PerpetualRoyaltiesContractClient::new(&env, &id);

    let artisan = Address::generate(&env);
    let community = Address::generate(&env);
    let item_id = BytesN::from_array(&env, &[5u8; 32]);
    let token = env
        .register_stellar_asset_contract_v2(Address::generate(&env))
        .address();
    env.mock_all_auths();
    c.register_heritage_item(
        &item_id,
        &artisan,
        &community,
        &BytesN::from_array(&env, &[6u8; 32]),
    );
    c.set_allowed_token(&admin, &token, &true);

    // Sin ninguna firma disponible: el contrato rechaza la autoventa antes de pedir autorización.
    // Si pidiera dos veces la firma de la misma cuenta, el host devolvería un error de autorización
    // en lugar de `Unauthorized`.
    env.mock_auths(&[]);
    let res = c.try_execute_secondary_sale(&item_id, &artisan, &token, &10_000);
    assert_eq!(res, Err(Ok(RoyaltyError::Unauthorized)));
}

#[test]
fn el_traspaso_no_olvida_la_firma_de_la_artesana_duena() {
    let env = Env::default();
    let admin = Address::generate(&env);
    let treasury = Address::generate(&env);
    let id = env.register(PerpetualRoyaltiesContract, (admin, treasury));
    let c = PerpetualRoyaltiesContractClient::new(&env, &id);

    let artisan = Address::generate(&env);
    let community = Address::generate(&env);
    let item_id = BytesN::from_array(&env, &[5u8; 32]);
    env.mock_all_auths();
    c.register_heritage_item(
        &item_id,
        &artisan,
        &community,
        &BytesN::from_array(&env, &[6u8; 32]),
    );

    // Mismo caso (la artesana es la dueña), pero solo firma el nuevo dueño: falta la firma de la
    // artesana, así que el traspaso no puede pasar. Comprueba que el contrato no se salta su firma
    // al juntar los dos papeles en una sola dirección.
    let nuevo_dueno = Address::generate(&env);
    let recibo = BytesN::from_array(&env, &[7u8; 32]);
    let invocacion = MockAuthInvoke {
        contract: &id,
        fn_name: "transfer_with_artisan_consent",
        args: (item_id.clone(), nuevo_dueno.clone(), Some(recibo.clone())).into_val(&env),
        sub_invokes: &[],
    };
    env.mock_auths(&[MockAuth {
        address: &nuevo_dueno,
        invoke: &invocacion,
    }]);

    let res = c.try_transfer_with_artisan_consent(&item_id, &nuevo_dueno, &Some(recibo));
    assert!(res.is_err(), "sin la firma de la artesana no hay traspaso");
    assert_eq!(c.get_item(&item_id).current_owner, artisan);
}

// ---------------------------------------------------------------------------------------------
// Cuenta de pago de la regalía (#137)
// ---------------------------------------------------------------------------------------------

#[test]
fn sin_configurar_la_cuenta_de_pago_es_la_artesana() {
    let s = setup();
    assert_eq!(s.client.get_royalty_recipient(&s.artisan), s.artisan);
}

#[test]
fn una_cuenta_que_no_es_artesana_no_puede_poner_cuenta_de_pago() {
    let s = setup();
    let intruso = Address::generate(&s.env);
    let destino = Address::generate(&s.env);
    let res = s.client.try_set_royalty_recipient(&intruso, &destino);
    assert_eq!(res, Err(Ok(RoyaltyError::Unauthorized)));
    assert_eq!(s.client.get_royalty_recipient(&intruso), intruso);
}

#[test]
fn poner_cuenta_de_pago_exige_la_firma_de_la_artesana() {
    let s = setup();
    let destino = Address::generate(&s.env);
    s.client.set_royalty_recipient(&s.artisan, &destino);
    let firmantes: std::vec::Vec<Address> = s.env.auths().iter().map(|(a, _)| a.clone()).collect();
    assert_eq!(firmantes, std::vec![s.artisan.clone()]);
}

#[test]
fn la_regalia_va_a_la_cuenta_de_pago_y_no_a_la_artesana() {
    let s = setup();
    let hija = Address::generate(&s.env);
    s.client.set_royalty_recipient(&s.artisan, &hija);

    // Primera venta (la artesana es la dueña): ella cobra la venta y su hija la regalía.
    let primer_comprador = Address::generate(&s.env);
    StellarAssetClient::new(&s.env, &s.token).mint(&primer_comprador, &10_000);
    s.client
        .execute_secondary_sale(&s.item_id, &primer_comprador, &s.token, &10_000);
    let tk = TokenClient::new(&s.env, &s.token);
    assert_eq!(tk.balance(&hija), 1_000);
    assert_eq!(tk.balance(&s.artisan), 8_800);

    // Reventa: la artesana ya no es dueña y no recibe nada; la regalía sigue yendo a su hija.
    let segundo_comprador = Address::generate(&s.env);
    StellarAssetClient::new(&s.env, &s.token).mint(&segundo_comprador, &20_000);
    s.client
        .execute_secondary_sale(&s.item_id, &segundo_comprador, &s.token, &20_000);
    assert_eq!(tk.balance(&hija), 1_000 + 2_000);
    assert_eq!(tk.balance(&s.artisan), 8_800);
    assert_eq!(tk.balance(&primer_comprador), 17_600);
}

#[test]
fn la_reventa_falla_si_la_cuenta_de_pago_no_puede_recibir() {
    let s = setup();
    let token_id = s.env.register(TokenDePrueba, ());
    let token = TokenDePruebaClient::new(&s.env, &token_id);
    s.client.set_allowed_token(&s.admin, &token_id, &true);
    let hija = Address::generate(&s.env);
    s.client.set_royalty_recipient(&s.artisan, &hija);

    let buyer = Address::generate(&s.env);
    token.mint(&buyer, &10_000);
    token.block(&hija);

    let res = s
        .client
        .try_execute_secondary_sale(&s.item_id, &buyer, &token_id, &10_000);
    assert_eq!(res, Err(Ok(RoyaltyError::RecipientCannotReceive)));
    assert_eq!(token.balance(&buyer), 10_000);
    assert_eq!(token.balance(&s.artisan), 0);
    assert_eq!(s.client.get_item(&s.item_id).current_owner, s.artisan);
}

#[test]
fn la_cuenta_de_pago_no_puede_ser_el_sello_ni_el_admin() {
    let s = setup();
    assert_eq!(
        s.client.try_set_royalty_recipient(&s.artisan, &s.community),
        Err(Ok(RoyaltyError::InvalidRecipient))
    );
    assert_eq!(
        s.client.try_set_royalty_recipient(&s.artisan, &s.admin),
        Err(Ok(RoyaltyError::InvalidRecipient))
    );
    assert_eq!(
        s.client
            .try_request_recipient_change(&s.item_id, &s.community),
        Err(Ok(RoyaltyError::InvalidRecipient))
    );
    assert_eq!(
        s.client.try_request_recipient_change(&s.item_id, &s.admin),
        Err(Ok(RoyaltyError::InvalidRecipient))
    );
    assert_eq!(s.client.get_royalty_recipient(&s.artisan), s.artisan);
}

#[test]
fn pedir_el_cambio_exige_la_firma_del_sello_y_de_la_cuenta_nueva() {
    let s = setup();
    let nueva = Address::generate(&s.env);
    s.client.request_recipient_change(&s.item_id, &nueva);
    let firmantes: std::vec::Vec<Address> = s.env.auths().iter().map(|(a, _)| a.clone()).collect();
    assert!(firmantes.contains(&s.community));
    assert!(firmantes.contains(&nueva));
    assert!(!firmantes.contains(&s.artisan));
}

#[test]
fn pedir_el_cambio_sin_la_firma_de_la_cuenta_nueva_falla() {
    let s = setup();
    let nueva = Address::generate(&s.env);
    // Solo firma el sello comunitario.
    s.env.mock_auths(&[MockAuth {
        address: &s.community,
        invoke: &MockAuthInvoke {
            contract: &s.client.address,
            fn_name: "request_recipient_change",
            args: (s.item_id.clone(), nueva.clone()).into_val(&s.env),
            sub_invokes: &[],
        },
    }]);
    let res = s.client.try_request_recipient_change(&s.item_id, &nueva);
    assert!(res.is_err());
    assert_eq!(s.client.get_pending_recipient_change(&s.artisan), None);
}

#[test]
fn pedir_el_cambio_sin_la_firma_del_sello_falla() {
    let s = setup();
    let nueva = Address::generate(&s.env);
    // Solo firma la cuenta nueva.
    s.env.mock_auths(&[MockAuth {
        address: &nueva,
        invoke: &MockAuthInvoke {
            contract: &s.client.address,
            fn_name: "request_recipient_change",
            args: (s.item_id.clone(), nueva.clone()).into_val(&s.env),
            sub_invokes: &[],
        },
    }]);
    let res = s.client.try_request_recipient_change(&s.item_id, &nueva);
    assert!(res.is_err());
    assert_eq!(s.client.get_pending_recipient_change(&s.artisan), None);
}

#[test]
fn finalizar_antes_de_90_dias_falla_y_despues_se_aplica() {
    let s = setup();
    let nueva = Address::generate(&s.env);
    s.client.request_recipient_change(&s.item_id, &nueva);

    // Un segundo antes de los 90 días todavía no.
    s.env.ledger().with_mut(|l| {
        l.timestamp = l
            .timestamp
            .saturating_add(RECIPIENT_CHANGE_WAIT_SECONDS - 1);
    });
    assert_eq!(
        s.client.try_finalize_recipient_change(&s.item_id),
        Err(Ok(RoyaltyError::ChangeNotReady))
    );
    assert_eq!(s.client.get_royalty_recipient(&s.artisan), s.artisan);

    // A los 90 días cualquiera puede finalizar: no hace falta ninguna firma.
    s.env.ledger().with_mut(|l| {
        l.timestamp = l.timestamp.saturating_add(1);
    });
    s.env.mock_auths(&[]);
    s.client.finalize_recipient_change(&s.item_id);
    assert_eq!(s.client.get_royalty_recipient(&s.artisan), nueva);
    assert_eq!(s.client.get_pending_recipient_change(&s.artisan), None);
}

#[test]
fn la_artesana_cancela_durante_la_espera_y_la_cuenta_no_cambia() {
    let s = setup();
    let nueva = Address::generate(&s.env);
    s.client.request_recipient_change(&s.item_id, &nueva);
    s.client.cancel_recipient_change(&s.item_id);

    s.env.ledger().with_mut(|l| {
        l.timestamp = l.timestamp.saturating_add(RECIPIENT_CHANGE_WAIT_SECONDS);
    });
    assert_eq!(
        s.client.try_finalize_recipient_change(&s.item_id),
        Err(Ok(RoyaltyError::RecipientChangeNotFound))
    );
    assert_eq!(s.client.get_royalty_recipient(&s.artisan), s.artisan);
}

#[test]
fn solo_la_artesana_puede_cancelar() {
    let s = setup();
    let nueva = Address::generate(&s.env);
    s.client.request_recipient_change(&s.item_id, &nueva);
    // Solo firma el sello: no basta para cancelar.
    s.env.mock_auths(&[MockAuth {
        address: &s.community,
        invoke: &MockAuthInvoke {
            contract: &s.client.address,
            fn_name: "cancel_recipient_change",
            args: (s.item_id.clone(),).into_val(&s.env),
            sub_invokes: &[],
        },
    }]);
    assert!(s.client.try_cancel_recipient_change(&s.item_id).is_err());
    assert!(s.client.get_pending_recipient_change(&s.artisan).is_some());
}

#[test]
fn cancelar_sin_cambio_pendiente_devuelve_error() {
    let s = setup();
    assert_eq!(
        s.client.try_cancel_recipient_change(&s.item_id),
        Err(Ok(RoyaltyError::RecipientChangeNotFound))
    );
}

#[test]
fn el_cambio_de_cuenta_no_mueve_saldos() {
    let s = setup();
    let tk = TokenClient::new(&s.env, &s.token);
    StellarAssetClient::new(&s.env, &s.token).mint(&s.artisan, &500);
    let nueva = Address::generate(&s.env);
    s.client.set_royalty_recipient(&s.artisan, &nueva);
    assert_eq!(tk.balance(&s.artisan), 500);
    assert_eq!(tk.balance(&nueva), 0);
}

#[test]
fn los_cambios_de_cuenta_publican_eventos() {
    let s = setup();
    let nueva = Address::generate(&s.env);
    let temas = |accion: soroban_sdk::Symbol| -> soroban_sdk::Vec<soroban_sdk::Val> {
        (symbol_short!("royalty"), accion).into_val(&s.env)
    };
    let ultimo_tema = |s: &Setup| s.env.events().all().last().unwrap().1;

    s.client.request_recipient_change(&s.item_id, &nueva);
    assert_eq!(ultimo_tema(&s), temas(symbol_short!("chg_req")));

    s.client.cancel_recipient_change(&s.item_id);
    assert_eq!(ultimo_tema(&s), temas(symbol_short!("chg_cncl")));

    s.client.request_recipient_change(&s.item_id, &nueva);
    s.env.ledger().with_mut(|l| {
        l.timestamp = l.timestamp.saturating_add(RECIPIENT_CHANGE_WAIT_SECONDS);
    });
    s.client.finalize_recipient_change(&s.item_id);
    assert_eq!(ultimo_tema(&s), temas(symbol_short!("chg_done")));

    s.client.set_royalty_recipient(&s.artisan, &s.artisan);
    assert_eq!(ultimo_tema(&s), temas(symbol_short!("rcpt_set")));
}
