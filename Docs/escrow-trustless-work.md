# Trustless Work escrow

Yucu's real `EscrowPort` implementation is
`src/core/chain/testnet/TrustlessWorkEscrow.ts`. It uses Trustless Work's
multi-release testnet API through the server proxy at
`/api/escrow/trustless-work`; the browser never receives the API key.

## Roles

| Trustless Work role | Yucu value |
| --- | --- |
| `receiver` | The artisan's Stellar address, repeated for every milestone |
| `releaseSigner` | The artisan's address; she releases payment to herself |
| `serviceProvider` | The group or promoter who marks a milestone complete; this role never receives the payment |
| `approver` | The buyer, who approves a completed milestone |
| `platformAddress` | The configured testnet platform fee address |
| `disputeResolver` | A third-party resolver supplied by the order; it is never Yucu |

The app prepares an unsigned XDR, the role's wallet signs it, and the signed
XDR is submitted through the same server proxy. Yucu does not receive private
keys or hold funds.

## Amounts and safeguards

The requested amount is the artisan's net price. The implementation grosses up
each milestone for the Trustless Work fee (`0.3%`) and the configured platform
fee, so fees remain on top of the artisan's price. Before funding, it reads the
escrow with on-chain validation and rejects a changed receiver, role, asset,
milestone count, or milestone amount.

Disputes are accepted only after a milestone has been marked complete and the
15-day application period has elapsed. A zero-percent resolution sends the
milestone amount back to the buyer; the remaining percentage goes to the
artisan.

## Configuration

Set these variables on the server only:

```text
TRUSTLESS_WORK_API_KEY=...
TRUSTLESS_WORK_API_URL=https://dev.api.trustlesswork.com
```

The API key is intentionally blank in `.env.example` and is never included in
client code, tests, or logs. CI tests inject a simulated API transport instead
of calling Trustless Work.
