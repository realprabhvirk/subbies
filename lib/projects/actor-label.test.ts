import { test } from "node:test";
import assert from "node:assert/strict";

import { actorLabel, type ActorDirectoryEntry } from "./actor-label.ts";

const dir = new Map<string, ActorDirectoryEntry>([
  ["owner", { role: "owner" }],
  ["mgr", { role: "manager", email: "mgr@example.test" }],
  ["mem", { role: "member" }],
]);

test("your own events read You", () => {
  assert.equal(actorLabel({ actorUserId: "mem", eventType: "document_approved" }, "mem", dir), "You");
});

test("a teammate is named, not just 'A team member'", () => {
  assert.equal(actorLabel({ actorUserId: "mgr", eventType: "document_approved" }, "mem", dir), "mgr@example.test");
  assert.equal(actorLabel({ actorUserId: "owner", eventType: "project_updated" }, "mem", dir), "The owner");
  assert.equal(actorLabel({ actorUserId: "mem", eventType: "project_updated" }, "owner", dir), "A member");
});

test("someone who left the team", () => {
  assert.equal(actorLabel({ actorUserId: "gone", eventType: "project_updated" }, "owner", dir), "A former team member");
});

test("system and contractor events", () => {
  assert.equal(actorLabel({ actorUserId: null, eventType: "document_uploaded" }, "owner", dir), "Contractor");
  assert.equal(actorLabel({ actorUserId: null, eventType: "document_expired" }, "owner", dir), "Subbies");
});
