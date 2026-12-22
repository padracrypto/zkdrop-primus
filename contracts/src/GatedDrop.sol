// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {Attestation, IPrimusVerifier} from "./IPrimusVerifier.sol";

/// @notice ERC-721 drop mintable only with a fresh Primus attestation matching `ruleHash`.
contract GatedDrop is ERC721 {
    uint256 public constant MAX_AGE = 10 minutes;
    uint256 public constant MAX_SKEW = 2 minutes;

    IPrimusVerifier public immutable verifier;
    address public immutable creator;
    uint256 public immutable maxSupply;
    uint256 public immutable mintPrice;
    bytes32 public immutable ruleHash;
    /// @notice true: `data` is part of the rule (e.g. a threshold result must equal "true").
    /// false: `data` identifies the prover's account and can mint only once.
    bool public immutable bindData;

    uint256 public totalSupply;
    mapping(bytes32 => bool) public usedAttestations;
    mapping(bytes32 => bool) public usedIdentities;
    mapping(address => bool) public hasMinted;

    error SoldOut();
    error WrongPrice();
    error AlreadyMinted();
    error NotRecipient();
    error StaleAttestation();
    error RuleMismatch();
    error AttestationUsed();
    error IdentityUsed();
    error NothingToWithdraw();
    error WithdrawFailed();

    constructor(
        string memory name_,
        string memory symbol_,
        address creator_,
        address verifier_,
        uint256 maxSupply_,
        uint256 mintPrice_,
        bytes32 ruleHash_,
        bool bindData_
    ) ERC721(name_, symbol_) {
        creator = creator_;
        verifier = IPrimusVerifier(verifier_);
        maxSupply = maxSupply_;
        mintPrice = mintPrice_;
        ruleHash = ruleHash_;
        bindData = bindData_;
    }

    /// @notice Hash of everything in an attestation that defines *what* was proven.
    function computeRuleHash(Attestation calldata a) public view returns (bytes32) {
        return keccak256(
            abi.encode(
                a.request.url,
                a.request.method,
                a.request.body,
                a.reponseResolve,
                a.attConditions,
                bindData ? keccak256(bytes(a.data)) : bytes32(0)
            )
        );
    }

    function mint(Attestation calldata a) external payable returns (uint256 tokenId) {
        if (totalSupply >= maxSupply) revert SoldOut();
        if (msg.value != mintPrice) revert WrongPrice();
        if (hasMinted[msg.sender]) revert AlreadyMinted();
        if (a.recipient != msg.sender) revert NotRecipient();

        // Primus timestamps are in milliseconds. If that were wrong, this fails closed.
        uint256 issuedAt = a.timestamp / 1000;
        if (issuedAt > block.timestamp + MAX_SKEW || block.timestamp > issuedAt + MAX_AGE) {
            revert StaleAttestation();
        }
        if (computeRuleHash(a) != ruleHash) revert RuleMismatch();

        // Keyed on signed content, not signature bytes, so signature malleability is irrelevant.
        bytes32 id = keccak256(abi.encode(a.recipient, a.data, a.timestamp, a.additionParams));
        if (usedAttestations[id]) revert AttestationUsed();
        usedAttestations[id] = true;

        if (!bindData) {
            bytes32 identity = keccak256(bytes(a.data));
            if (usedIdentities[identity]) revert IdentityUsed();
            usedIdentities[identity] = true;
        }

        hasMinted[msg.sender] = true;
        tokenId = ++totalSupply;

        verifier.verifyAttestation(a); // reverts on a bad signature
        _safeMint(msg.sender, tokenId);
    }

    /// @notice Anyone may trigger; funds only ever go to the creator.
    function withdraw() external {
        uint256 amount = address(this).balance;
        if (amount == 0) revert NothingToWithdraw();
        (bool ok,) = creator.call{value: amount}("");
        if (!ok) revert WithdrawFailed();
    }
}
