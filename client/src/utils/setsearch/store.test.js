import { createSetCrate, saveSetProgress, deleteSetCrate, fitData, clean } from "./store";

// Record what reaches Firestore instead of calling it.
const ops = [];
jest.mock("firebase/firestore", () => {
  const path = (...p) => p.filter((x) => typeof x === "string").join("/");
  return {
    getFirestore: () => ({}),
    collection: (db, ...p) => ({ path: path(...p) }),
    doc: (base, ...p) => (p.length ? { path: path(...p), id: p[p.length - 1] } : { path: `${base.path}/new1`, id: "new1" }),
    getDocs: jest.fn(),
    getDoc: jest.fn(),
    writeBatch: () => ({
      set: (ref, data, opts) => ops.push({ op: "set", path: ref.path, data, merge: !!(opts && opts.merge) }),
      delete: (ref) => ops.push({ op: "delete", path: ref.path }),
      commit: async () => {},
    }),
  };
});

const hasUndefined = (v) => v === undefined || (v && typeof v === "object" && Object.values(v).some(hasUndefined));

const moments = [{ t: 0, ts: "0:00", notes: [] }];
const entries = [
  { order: 1, moment: 0, layer: "a", title: "One", artists: ["A"], flags: { id: false }, match: { status: "matched", source: "spotify", track: { id: "x", uri: undefined } } },
  { order: 2, moment: 0, layer: "b", title: "ID", artists: [], flags: { id: true }, match: { status: "id" } },
];

beforeEach(() => ops.splice(0));

describe("set crate storage", () => {
  it("creates the summary and the entries document under Users/{uid}/setCrates", async () => {
    const { id, summary } = await createSetCrate("u1", { title: "Set", source: { kind: "paste" }, raw: "0:00 A - One", moments, entries });
    expect(id).toBe("new1");
    expect(ops.map((o) => o.path)).toEqual(["Users/u1/setCrates/new1", "Users/u1/setCrates/new1/data/entries"]);
    expect(summary.counts).toEqual({ tracks: 2, matched: 1, check: 0, notFound: 0, ids: 1, pending: 0, moments: 1 });
    ops.forEach((o) => expect(hasUndefined(o.data)).toBe(false));
  });

  it("saves progress as merges, and deletes both documents", async () => {
    await saveSetProgress("u1", "s9", { moments, entries, status: "done" });
    expect(ops.map((o) => [o.path, o.merge])).toEqual([["Users/u1/setCrates/s9", true], ["Users/u1/setCrates/s9/data/entries", true]]);
    expect(ops[0].data).toMatchObject({ status: "done", counts: { tracks: 2, moments: 1 } });
    ops.splice(0);
    await deleteSetCrate("u1", "s9");
    expect(ops).toEqual([{ op: "delete", path: "Users/u1/setCrates/s9/data/entries" }, { op: "delete", path: "Users/u1/setCrates/s9" }]);
  });

  it("saves a hand fix without touching the set's status", async () => {
    await saveSetProgress("u1", "s9", { moments, entries });
    expect(ops[0].data).not.toHaveProperty("status");
    expect(ops[0].data.counts).toMatchObject({ matched: 1, ids: 1 });
    expect(ops[1].data.entries).toHaveLength(2);
  });

  it("trims an oversized entries document to fit Firestore's limit", () => {
    const big = { raw: "x".repeat(950 * 1000), moments, entries: clean(entries) };
    const fitted = fitData(big);
    expect(JSON.stringify(fitted).length).toBeLessThan(900 * 1000);
    expect(fitted.entries).toHaveLength(2);
  });
});
