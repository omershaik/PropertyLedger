// SPDX-License-Identifier: BUSL-1.1
pragma solidity 0.8.24;

/// @title CertificateRegistry
/// @author PropertyLedger
/// @notice Public anchor of every Trust Score certificate PropertyLedger issues.
///         Deployed to Polygon PoS mainnet. Anyone can read; only the authorised
///         issuer (multisig-controlled) can write. Holds hashes — never raw data.
/// @dev    Architectural rules (CLAUDE.md, Principle 4):
///           - Each certificate is identified by the SHA-256 hash of its canonical
///             JSON. The hash is the on-chain primary key.
///           - Certificates are NEVER modified. Corrections are issued as a new
///             certificate that supersedes the prior one. The old hash stays here
///             forever.
///           - Admin functions sit behind a multisig. Pausable for emergency stops.
///         Implementation lands in a follow-up batch with full Foundry tests
///         (line coverage ≥ 90%, fuzz tests on every public function).
contract CertificateRegistry {
// Implementation deferred. See CLAUDE.md → "Smart Contracts — The Four".
}
