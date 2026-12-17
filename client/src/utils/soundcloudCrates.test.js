import axios from "axios";
import { buildScFetch } from "./soundcloudCrates";

jest.mock("axios");

it("keeps using a refreshed SoundCloud token instead of refreshing on every call", async () => {
  const sent = [];
  axios.get.mockImplementation(async (url, { headers }) => {
    sent.push(headers.Authorization);
    if (headers.Authorization === "OAuth expired") {
      throw Object.assign(new Error("Unauthorized"), { response: { status: 401 } });
    }
    return { data: url };
  });
  const onRefreshToken = jest.fn(async () => "fresh");
  const scFetch = buildScFetch({ token: "expired", backend: "https://api", onRefreshToken });

  expect(await scFetch("/a")).toBe("https://api/a");
  expect(await scFetch("/b")).toBe("https://api/b");
  expect(onRefreshToken).toHaveBeenCalledTimes(1);
  expect(sent).toEqual(["OAuth expired", "OAuth fresh", "OAuth fresh"]);
});
