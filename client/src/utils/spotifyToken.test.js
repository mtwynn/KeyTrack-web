import { makeTokenSource } from "./spotifyToken";

const NOW = 1_000_000;
const MIN = 60 * 1000;

// A stored token plus a refresh that issues "t1", "t2"… and can be held open.
function setup(stored) {
  let n = 0;
  let release = null;
  const store = { ...stored };
  const refresh = jest.fn(
    () =>
      new Promise((resolve) => {
        release = () => {
          n += 1;
          Object.assign(store, { access_token: `t${n}`, expires_at: NOW + 60 * MIN });
          resolve();
        };
      })
  );
  const source = makeTokenSource({ read: () => store, refresh, now: () => NOW });
  return { source, refresh, finish: () => release() };
}

describe("makeTokenSource", () => {
  it("hands out the stored token while it has time left", async () => {
    const { source, refresh } = setup({ access_token: "t0", expires_at: NOW + 10 * MIN });
    await expect(source.get()).resolves.toBe("t0");
    expect(refresh).not.toHaveBeenCalled();
  });

  it("refreshes first when the token is expired, about to expire or of unknown age", async () => {
    for (const expires_at of [NOW - MIN, NOW + 30 * 1000, undefined]) {
      const { source, refresh, finish } = setup({ access_token: "t0", expires_at });
      const token = source.get();
      await Promise.resolve();
      finish();
      await expect(token).resolves.toBe("t1");
      expect(refresh).toHaveBeenCalledTimes(1);
    }
  });

  it("shares one refresh between the timer, the player and a forced retry", async () => {
    const { source, refresh, finish } = setup({ access_token: "t0", expires_at: NOW - MIN });
    const all = Promise.all([source.refresh(), source.get(), source.get(true)]);
    await Promise.resolve();
    finish();
    const [, a, b] = await all;
    expect([a, b]).toEqual(["t1", "t1"]);
    expect(refresh).toHaveBeenCalledTimes(1);

    // Once it's done, forcing refreshes again even though t1 has time left.
    const next = source.get(true);
    await Promise.resolve();
    finish();
    await expect(next).resolves.toBe("t2");
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it("tries again after a refresh fails", async () => {
    const refresh = jest.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce();
    const source = makeTokenSource({ read: () => ({ access_token: "t0", expires_at: NOW - MIN }), refresh, now: () => NOW });
    await expect(source.get()).rejects.toThrow("offline");
    await source.get();
    expect(refresh).toHaveBeenCalledTimes(2);
  });
});
