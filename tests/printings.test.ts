import { test } from "node:test";
import assert from "node:assert/strict";
import { filesFor, printingsOf, withArt, WIKI_IMAGES } from "../src/lib/printings.ts";

test("printings and their picture names come from the wiki's set fields", () => {
  const w = "|set1 = BT01/0001 (RRR) - BT01/S001 (SP)\n|set2 = X2-BT01A-SP/S002EN (SP)\n|set3 = [[Kidz Deck]] - H-TD01/0013TH (C)\n|flavor = x";
  assert.deepEqual(printingsOf(w), [{ no: "BT01/0001", rarity: "RRR" }, { no: "BT01/S001", rarity: "SP" }, { no: "X2-BT01A-SP/S002EN", rarity: "SP" }, { no: "H-TD01/0013TH", rarity: "C" }]);
  assert.deepEqual(filesFor("BT01/0001").slice(0, 2), ["BT01-0001EN.png", "BT01-0001.png"]);
  assert.deepEqual(filesFor("IS01/0011EN"), ["IS01-0011EN.png", "IS01-0011EN.jpg"]);
});

test("a deck's chosen art is used only when it is a wiki picture", () => {
  const c = { set: "BT01", number: "BT01/0001", name: "A", type: "Monster", world: "", rarity: "RRR", wiki: "", img: "old", spImg: "sp" };
  assert.equal(withArt(c, { "BT01/0001": `${WIKI_IMAGES}a/ab/x.png` }).img, `${WIKI_IMAGES}a/ab/x.png`);
  assert.equal(withArt(c, { "BT01/0001": "https://evil.example/x.png" }).img, "old");
  assert.equal(withArt(c).img, "old");
});
