// Run: npm test. Reading "You may only cast this card ..." limits from wiki ability text (scripts/build-meta.mjs).
import { test } from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error: a plain .mjs build script, no type declarations
import { fxOf, whenOf } from "../scripts/build-meta.mjs";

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

test("fxOf reads simple effects and skips the rest", () => {
  assert.deepEqual(fxOf(`{{Cast Cost|Pay 1 [[gauge]].}}<br>{{Counter}} Nullify the attack, and put the top card of your deck into your [[gauge]].`, "Spell"),
    [{ on: "cast", nullify: true, gauge: 1 }]);
  assert.deepEqual(fxOf(`{{Counter}} Draw one card, and if you have a [[monster]] with {{AR|Purgatory Knights|S}} in its card name on the field, draw another card.`, "Spell"),
    [{ on: "cast", draw: 1 }]);
  assert.deepEqual(fxOf(`When this card enters the field, search your deck for up to one {{AT|Ninja|S}} size 1 card, put it into your hand, and shuffle your deck.`, "Monster"),
    [{ on: "enter", search: { n: 1, attrs: ["Ninja"], size: 1 } }]);
  // A cost on its own cards drops the whole sentence; an extra it can't do (destroying the opponent's card) is skipped.
  assert.deepEqual(fxOf(`{{Counter}} [[Destroy]] a [[monster]] on your field. If you do, you gain 3 life!!`, "Spell"), []);
  assert.deepEqual(fxOf(`{{Counter}} Nullify the attack, and [[destroy]] a monster that attacked on your opponent's field.`, "Spell"), [{ on: "cast", nullify: true }]);
  assert.deepEqual(fxOf(`During your turn, when you cast a [[spell]], draw a card.`, "Monster"), []);
});
