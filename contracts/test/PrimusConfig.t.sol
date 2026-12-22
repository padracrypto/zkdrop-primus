// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {PrimusConfig} from "../script/PrimusConfig.sol";

contract PrimusConfigTest is Test {
    function resolve() external view returns (address) {
        return PrimusConfig.verifier();
    }

    function test_rejectsUnsupportedChain() public {
        vm.expectRevert(abi.encodeWithSelector(PrimusConfig.UnsupportedChain.selector, block.chainid));
        this.resolve();
    }

    /// One test so the process-wide env var is not mutated by tests running in parallel.
    function test_mainnetRequiresAContract() public {
        vm.chainId(56);
        address eoa = makeAddr("eoa");
        vm.setEnv("PRIMUS_VERIFIER_BNB_MAINNET", vm.toString(eoa));
        vm.expectRevert(abi.encodeWithSelector(PrimusConfig.VerifierHasNoCode.selector, eoa));
        this.resolve();

        vm.setEnv("PRIMUS_VERIFIER_BNB_MAINNET", vm.toString(address(this)));
        assertEq(this.resolve(), address(this));
    }
}
