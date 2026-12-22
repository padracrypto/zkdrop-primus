// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {GatedDrop} from "./GatedDrop.sol";

/// @notice Deploys GatedDrop instances and records their metadata. Permissionless.
contract LaunchpadFactory {
    struct DropInfo {
        address drop;
        address creator;
        string name;
        string taskId;
        string threshold; // display only; enforcement is through ruleHash
        bytes32 ruleHash;
        uint256 maxSupply;
        uint256 mintPrice;
    }

    address public immutable verifier;
    DropInfo[] private _drops;

    event DropCreated(uint256 indexed id, address indexed drop, address indexed creator, bytes32 ruleHash);

    error InvalidVerifier();
    error InvalidDrop();

    constructor(address verifier_) {
        // Rejects zero and EOA addresses, which would otherwise "verify" everything.
        if (verifier_.code.length == 0) revert InvalidVerifier();
        verifier = verifier_;
    }

    function createDrop(
        string calldata name,
        string calldata symbol,
        string calldata taskId,
        string calldata threshold,
        uint256 maxSupply,
        uint256 mintPrice,
        bytes32 ruleHash,
        bool bindData
    ) external returns (uint256 id, address drop) {
        if (maxSupply == 0 || ruleHash == bytes32(0)) revert InvalidDrop();
        drop = address(
            new GatedDrop(name, symbol, msg.sender, verifier, maxSupply, mintPrice, ruleHash, bindData)
        );
        id = _drops.length;
        _drops.push(DropInfo(drop, msg.sender, name, taskId, threshold, ruleHash, maxSupply, mintPrice));
        emit DropCreated(id, drop, msg.sender, ruleHash);
    }

    function dropCount() external view returns (uint256) {
        return _drops.length;
    }

    function getDrop(uint256 id) external view returns (DropInfo memory) {
        return _drops[id];
    }
}
