// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

// !! CONFIRM BEFORE MAINNET DEPLOY !!
// Structs and signature copied from primus-labs/zktls-contracts `src/IPrimusZKTLS.sol`.
// Diff this file against that source, and confirm the BNB Chain verifier address in
// Primus's docs, before deploying. The `reponseResolve` misspelling is upstream's.
//
// What the upstream verifier checks: one attestor signature over the attestation fields.
// What it does NOT check: recipient, timestamp/expiry, URL, response paths, conditions.
// The consuming contract must enforce all of those (see GatedDrop).

struct AttNetworkRequest {
    string url;
    string header;
    string method;
    string body;
}

struct AttNetworkResponseResolve {
    string keyName;
    string parseType;
    string parsePath;
}

struct Attestor {
    address attestorAddr;
    string url;
}

struct Attestation {
    address recipient;
    AttNetworkRequest request;
    AttNetworkResponseResolve[] reponseResolve;
    string data;
    string attConditions;
    uint64 timestamp;
    string additionParams;
    Attestor[] attestors;
    bytes[] signatures;
}

interface IPrimusVerifier {
    /// @notice Reverts if the attestation is not signed by a registered Primus attestor.
    function verifyAttestation(Attestation calldata attestation) external view;
}
