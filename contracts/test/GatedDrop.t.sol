// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {GatedDrop} from "../src/GatedDrop.sol";
import {LaunchpadFactory} from "../src/LaunchpadFactory.sol";
import "../src/IPrimusVerifier.sol";

/// Same digest construction and checks as upstream PrimusZKTLS.verifyAttestation.
contract MockVerifier is IPrimusVerifier {
    address public immutable attestor;

    constructor(address a) {
        attestor = a;
    }

    function digest(Attestation calldata a) public pure returns (bytes32) {
        bytes memory responses;
        for (uint256 i; i < a.reponseResolve.length; i++) {
            responses = abi.encodePacked(
                responses, a.reponseResolve[i].keyName, a.reponseResolve[i].parseType, a.reponseResolve[i].parsePath
            );
        }
        return keccak256(
            abi.encodePacked(
                a.recipient,
                keccak256(abi.encodePacked(a.request.url, a.request.header, a.request.method, a.request.body)),
                keccak256(responses),
                a.data,
                a.attConditions,
                a.timestamp,
                a.additionParams
            )
        );
    }

    function verifyAttestation(Attestation calldata a) external view {
        bytes memory s = a.signatures[0];
        bytes32 r;
        bytes32 ss;
        uint8 v;
        assembly {
            r := mload(add(s, 0x20))
            ss := mload(add(s, 0x40))
            v := byte(0, mload(add(s, 0x60)))
        }
        require(ecrecover(this.digest(a), v, r, ss) == attestor, "Invalid signature");
    }
}

contract GatedDropTest is Test {
    uint256 constant KEY = 0xA11CE;
    MockVerifier verifier;
    LaunchpadFactory factory;
    address alice = makeAddr("alice");
    address bob = makeAddr("bob");
    address creator = makeAddr("creator");

    function setUp() public {
        vm.warp(1_800_000_000);
        verifier = new MockVerifier(vm.addr(KEY));
        factory = new LaunchpadFactory(address(verifier));
        vm.deal(alice, 1 ether);
        vm.deal(bob, 1 ether);
    }

    function _att(address to, string memory data) internal view returns (Attestation memory a) {
        a.recipient = to;
        a.request = AttNetworkRequest("https://example.test/me", "{}", "GET", "");
        a.reponseResolve = new AttNetworkResponseResolve[](1);
        a.reponseResolve[0] = AttNetworkResponseResolve("screen_name", "", "$.screen_name");
        a.data = data;
        a.timestamp = uint64(block.timestamp * 1000);
        a.signatures = new bytes[](1);
    }

    function _sign(Attestation memory a) internal view returns (Attestation memory) {
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(KEY, verifier.digest(a));
        a.signatures[0] = abi.encodePacked(r, s, v);
        return a;
    }

    function _drop(Attestation memory t, uint256 supply, bool bindData) internal returns (GatedDrop) {
        bytes32 rule = keccak256(
            abi.encode(
                t.request.url,
                t.request.method,
                t.request.body,
                t.reponseResolve,
                t.attConditions,
                bindData ? keccak256(bytes(t.data)) : bytes32(0)
            )
        );
        vm.prank(creator);
        (, address drop) = factory.createDrop("D", "D", "T", "", supply, 0.01 ether, rule, bindData);
        return GatedDrop(drop);
    }

    function _mint(GatedDrop d, address who, Attestation memory a) internal {
        vm.prank(who);
        d.mint{value: 0.01 ether}(a);
    }

    function _expectRevert(GatedDrop d, address who, Attestation memory a, bytes4 err) internal {
        vm.expectRevert(err);
        _mint(d, who, a);
    }

    function test_mintAndWithdraw() public {
        Attestation memory a = _sign(_att(alice, "{\"screen_name\":\"a\"}"));
        GatedDrop d = _drop(a, 10, false);
        _mint(d, alice, a);
        assertEq(d.ownerOf(1), alice);
        d.withdraw();
        assertEq(creator.balance, 0.01 ether);
    }

    function test_rejectsBorrowedProof() public {
        Attestation memory a = _sign(_att(alice, "x"));
        GatedDrop d = _drop(a, 10, false);
        _expectRevert(d, bob, a, GatedDrop.NotRecipient.selector);
    }

    function test_rejectsStaleAndFutureProof() public {
        Attestation memory a = _sign(_att(alice, "x"));
        GatedDrop d = _drop(a, 10, false);
        vm.warp(block.timestamp + 11 minutes);
        _expectRevert(d, alice, a, GatedDrop.StaleAttestation.selector);
        vm.warp(block.timestamp - 20 minutes);
        _expectRevert(d, alice, a, GatedDrop.StaleAttestation.selector);
    }

    function test_rejectsOtherUrl() public {
        Attestation memory a = _sign(_att(alice, "x"));
        GatedDrop d = _drop(a, 10, false);
        a.request.url = "https://attacker.test/me";
        _expectRevert(d, alice, _sign(a), GatedDrop.RuleMismatch.selector);
    }

    function test_rejectsFailedThreshold() public {
        Attestation memory a = _att(alice, "{\"v\":\"true\"}");
        a.attConditions = "[cond]";
        GatedDrop d = _drop(a, 10, true);
        a.data = "{\"v\":\"false\"}";
        _expectRevert(d, alice, _sign(a), GatedDrop.RuleMismatch.selector);
    }

    function test_boundDataAllowsDifferentWallets() public {
        Attestation memory a = _sign(_att(alice, "true"));
        GatedDrop d = _drop(a, 10, true);
        _mint(d, alice, a);
        _mint(d, bob, _sign(_att(bob, "true")));
        assertEq(d.totalSupply(), 2);
    }

    function test_rejectsReuseOfIdentityAndWallet() public {
        Attestation memory a = _sign(_att(alice, "same"));
        GatedDrop d = _drop(a, 10, false);
        _mint(d, alice, a);
        _expectRevert(d, alice, a, GatedDrop.AlreadyMinted.selector);
        _expectRevert(d, bob, _sign(_att(bob, "same")), GatedDrop.IdentityUsed.selector);
    }

    function test_rejectsBadSignature() public {
        Attestation memory a = _sign(_att(alice, "x"));
        GatedDrop d = _drop(a, 10, false);
        a.data = "tampered";
        vm.expectRevert("Invalid signature");
        _mint(d, alice, a);
    }

    function test_soldOutAndWrongPrice() public {
        Attestation memory a = _sign(_att(alice, "x"));
        GatedDrop d = _drop(a, 1, false);
        vm.expectRevert(GatedDrop.WrongPrice.selector);
        vm.prank(alice);
        d.mint(a);
        _mint(d, alice, a);
        _expectRevert(d, bob, _sign(_att(bob, "y")), GatedDrop.SoldOut.selector);
    }

    /// Constants were produced by the frontend's ruleHashFor (src/lib/rule.ts) for the same rule.
    function test_ruleHashMatchesFrontend() public {
        Attestation memory a = _att(alice, "true");
        assertEq(_drop(a, 1, false).computeRuleHash(a), 0xe607efcd6d23d3292ac8bd7b0e9d8c02744bcb7efe1d2343c35d3c3aff9d4e29);
        assertEq(_drop(a, 1, true).computeRuleHash(a), 0xd47aed0b211859f4057fa250988f44420e72e96aaf781b824628b4ce2196e1a4);
    }

    function test_factoryRejectsEoaVerifier() public {
        vm.expectRevert(LaunchpadFactory.InvalidVerifier.selector);
        new LaunchpadFactory(alice);
    }
}
