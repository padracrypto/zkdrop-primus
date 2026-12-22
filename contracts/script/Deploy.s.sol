// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {LaunchpadFactory} from "../src/LaunchpadFactory.sol";
import {PrimusConfig} from "./PrimusConfig.sol";

contract Deploy is Script {
    function run() external {
        address verifier = PrimusConfig.verifier();
        vm.startBroadcast();
        LaunchpadFactory factory = new LaunchpadFactory(verifier);
        vm.stopBroadcast();
        console2.log("LaunchpadFactory:", address(factory));
    }
}
