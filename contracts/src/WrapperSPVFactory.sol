// SPDX-License-Identifier: BUSL-1.1
pragma solidity 0.8.24;

/// @title WrapperSPVFactory
/// @author PropertyLedger
/// @notice Deploys a dormant ERC-3643 (T-REX) wrapper SPV per certified property
///         on the permissioned Avalanche subnet. Factory pattern for gas
///         efficiency; clones use the OpenZeppelin minimal-proxy pattern.
/// @dev    DORMANT BY DEFAULT. No tokens minted, no transfers possible until
///         `WrapperSPV.activateTokenization(...)` is called by an authorised
///         governance address — and that call requires SM-REIT registration
///         proof or IFSCA sandbox approval (CLAUDE.md, Principle).
///         The MVP scaffolds these wrappers but never activates one. Do not
///         add an activation path here without explicit founder + counsel
///         sign-off.
contract WrapperSPVFactory {
// Implementation deferred. See CLAUDE.md → "Smart Contracts — The Four".
}
