import assert from "node:assert/strict";
import test from "node:test";
import { filterMentions, mentionFilters } from "@/components/app/logic/mentionFilters";
import { menuFilterForKey } from "@/components/app/logic/menuFilters";
import type { ComposerSuggestionOption, MentionKind } from "@/components/app/types/composerInput.types";

const option = (kind: MentionKind, name: string): ComposerSuggestionOption => ({ id: name, name, kind, icon: null });
const offered = [option("bot", "Ada"), option("member", "Sam"), option("device", "daryl"), option("model", "Opus 5.6"), option("model", "GPT")];
const press = (key: string, modifiers = {}) => ({ key, shiftKey: false, altKey: false, ctrlKey: false, metaKey: false, ...modifiers });

test("each kind on offer gets a filter counting the matches, and one kind alone gets none", () => {
  assert.deepEqual(mentionFilters(offered, offered).map(({ label, count }) => [label, count]), [["All", 5], ["Bots", 1], ["People", 1], ["Devices", 1], ["Models", 2]]);
  assert.deepEqual(mentionFilters(offered, [offered[2]]).map(({ count }) => count), [1, 0, 0, 1, 0]);
  assert.deepEqual(mentionFilters(offered.slice(3), offered.slice(3)), []);
  assert.deepEqual(filterMentions(offered, "model").map(({ name }) => name), ["Opus 5.6", "GPT"]);
  assert.equal(filterMentions(offered, "all").length, 5);
});

test("left and right move between filters with matches and wrap round", () => {
  const filters = mentionFilters(offered, [offered[0], offered[3]]);
  assert.equal(menuFilterForKey(filters, "all", press("ArrowRight")), "bot");
  assert.equal(menuFilterForKey(filters, "bot", press("ArrowRight")), "model");
  assert.equal(menuFilterForKey(filters, "model", press("ArrowRight")), "all");
  assert.equal(menuFilterForKey(filters, "all", press("ArrowLeft")), "model");
  assert.equal(menuFilterForKey(filters, "device", press("ArrowRight")), "model", "typing emptied the chosen filter");
});

test("arrows stay with the text when modified or when there is nothing to switch to", () => {
  const filters = mentionFilters(offered, offered);
  for (const modifier of ["shiftKey", "altKey", "ctrlKey", "metaKey"]) assert.equal(menuFilterForKey(filters, "all", press("ArrowLeft", { [modifier]: true })), null);
  assert.equal(menuFilterForKey(filters, "all", press("ArrowDown")), null);
  assert.equal(menuFilterForKey(mentionFilters(offered, []), "all", press("ArrowLeft")), null);
  assert.equal(menuFilterForKey([], "all", press("ArrowLeft")), null);
});
