// Run: npm test. Reading "You may only cast this card ..." limits from wiki ability text (scripts/build-meta.mjs).
import { test } from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error: a plain .mjs build script, no type declarations
import { whenOf } from "../scripts/build-meta.mjs";

test("cast limits are read from the card text", () => {
  assert.deepEqual(whenOf("You may only cast this card during an attack on your opponent's turn, and if you have no [[monster]]s on your center.<br>{{Counter}} Nullify the attack."), ["attacked", "centerEmpty"]);
  assert.deepEqual(whenOf("You may only cast this card if you are being attacked."), ["fighterAttacked"]);
  assert.deepEqual(whenOf("You may only cast this card if you have a {{AT|Drametal|S}} on your field."), ["field:Drametal"]);
  assert.deepEqual(whenOf("You may only cast this card if a card with both {{AT|Dragod|S}} and {{AT|Legend Dragon|S}} is on your field."), ["field:Dragod&Legend Dragon"]);
  assert.deepEqual(whenOf("You may only cast this card when your life is 3 or less."), ["life<=3"]);
  assert.deepEqual(whenOf("You may only cast this card if your life is 3 or less."), ["life<=3"]);
  assert.deepEqual(whenOf("You may only cast this card when your opponent casts a spell."), [], "event wording is left to the players");
  assert.deepEqual(whenOf("{{Counter}} Destroy a monster."), []);
});
