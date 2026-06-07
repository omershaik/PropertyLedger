// SPDX-License-Identifier: BUSL-1.1
pragma solidity 0.8.24;

/// @title ComplianceRegistry
/// @author PropertyLedger
/// @notice KYC + AML + jurisdiction state for any address that may eventually
///         hold a tokenised property fragment. Consulted by every transfer in
///         every wrapper SPV.
/// @dev    Updated by integrated KYC providers (Hyperverge, IDfy, Signzy) via
///         server-side adapters in `packages/chain/`. Status is cached on-chain
///         with a TTL — the off-chain provider remains the source of truth.
///         Deployed to the permissioned Avalanche subnet.
///         Implementation deferred — required only when wrappers activate.
contract ComplianceRegistry {
// Implementation deferred. See CLAUDE.md → "Smart Contracts — The Four".
}
