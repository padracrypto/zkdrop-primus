// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Vm} from "forge-std/Vm.sol";

/// @notice Resolves the Primus verifier from the environment. No address has a default.
library PrimusConfig {
    Vm private constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));

    error UnsupportedChain(uint256 chainId);
    error VerifierHasNoCode(address verifier);

    function verifier() internal view returns (address v) {
        string memory key;
        if (block.chainid == 56) key = "PRIMUS_VERIFIER_BNB_MAINNET";
        else if (block.chainid == 97) key = "PRIMUS_VERIFIER_BNB_TESTNET";
        else revert UnsupportedChain(block.chainid);

        v = vm.envAddress(key); // reverts if unset
        if (v.code.length == 0) revert VerifierHasNoCode(v);
    }
}
