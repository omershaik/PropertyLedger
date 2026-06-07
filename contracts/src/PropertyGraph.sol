// SPDX-License-Identifier: BUSL-1.1
pragma solidity 0.8.24;

/// @title PropertyGraph
/// @author PropertyLedger
/// @notice Stores full property records on the permissioned Avalanche subnet.
///         ULPIN-keyed. Validators are PropertyLedger today; partner banks,
///         law firms, and (eventually) state IGRs are added over time.
/// @dev    Read access is permissioned via JWT-gated subnet RPC at the API layer.
///         Write access is restricted to addresses controlled by PropertyLedger
///         workers. ULPIN is normalised to its keccak256 hash on-chain to keep
///         storage compact and identifier-format-agnostic.
///         Implementation deferred — landing alongside the audit pipeline batch.
contract PropertyGraph {
// Implementation deferred. See CLAUDE.md → "Smart Contracts — The Four".
}
