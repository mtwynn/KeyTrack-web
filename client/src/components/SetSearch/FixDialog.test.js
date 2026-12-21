import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";

import FixDialog from "./FixDialog";

const SP = "4uLU6hMCjMI75M1A2tKUQC";
const current = { id: "sg", uri: "spotify:track:sg", name: "Summer's Gone", artists: [{ name: "Dabin" }], image: null };
const alt = { source: "soundcloud", score: 58, track: { urn: "soundcloud:tracks:77", id: 77, title: "Summer's Gone (VIP)", user: { username: "Dabin" }, artwork_url: null } };
const entryWith = (match) => ({ order: 7, moment: 0, layer: "b", listed: "Summer's Gone", title: "Summer's Gone", artists: ["Dabin", "frosttop", "Tiffany Day"], featured: [], flags: { id: false }, match });
const check = { status: "check", source: "spotify", score: 62, track: current, alts: [alt] };

function open(props = {}) {
  const handlers = { onFix: jest.fn(() => Promise.resolve()), onResolve: jest.fn(() => Promise.resolve(null)), onClose: jest.fn(), ...props };
  render(<FixDialog entry={entryWith(check)} ts="0:00" scConnected {...handlers} {...props} />);
  return handlers;
}
const linkField = () => screen.getByLabelText("Spotify or SoundCloud link");
const settle = () => new Promise((r) => setTimeout(r, 0));

describe("FixDialog", () => {
  it("shows what the DJ played and keeps a Check match", async () => {
    const { onFix, onClose } = open();
    expect(screen.getByText("Dabin, frosttop, Tiffany Day - Summer's Gone")).toBeTruthy();
    fireEvent.click(screen.getByText("Keep"));
    expect(onFix).toHaveBeenCalledWith({ source: "spotify", track: current, score: 62 });
    await settle();
    expect(onClose).toHaveBeenCalled();
  });

  it("takes one of the runner-ups", () => {
    const { onFix } = open();
    fireEvent.click(screen.getByLabelText("Use Summer's Gone (VIP)"));
    expect(onFix).toHaveBeenCalledWith(alt);
  });

  it("finds the track a pasted link points at, and uses it", async () => {
    const found = { source: "spotify", track: { ...current, id: SP, name: "Summer's Gone - Radio Edit" } };
    const { onFix, onResolve } = open({ onResolve: jest.fn(() => Promise.resolve(found)) });
    fireEvent.change(linkField(), { target: { value: `https://open.spotify.com/track/${SP}?si=abc` } });
    fireEvent.click(await screen.findByLabelText("Use Summer's Gone - Radio Edit"));
    expect(onResolve).toHaveBeenCalledWith({ source: "spotify", id: SP });
    expect(onFix).toHaveBeenCalledWith(found);
  });

  it("says what's wrong with a link", async () => {
    const { onResolve } = open({ scConnected: false });
    fireEvent.change(linkField(), { target: { value: "Dabin - Summer's Gone" } });
    expect(screen.getByText("Not a Spotify or SoundCloud track link")).toBeTruthy();
    fireEvent.change(linkField(), { target: { value: "https://soundcloud.com/dabin/summers-gone" } });
    expect(screen.getByText("SoundCloud isn't connected")).toBeTruthy();
    fireEvent.change(linkField(), { target: { value: `https://open.spotify.com/track/${SP}` } });
    await screen.findByText("Couldn't find that track");
    expect(onResolve).toHaveBeenCalledTimes(1);
  });

  it("removes a wrong match, and stays open when it can't save", async () => {
    const { onFix, onClose } = open({ entry: entryWith({ status: "matched", source: "spotify", score: 90, track: current }), onFix: jest.fn(() => Promise.reject(new Error("offline"))) });
    expect(screen.queryByText("Keep")).toBeNull();
    fireEvent.click(screen.getByText("Remove match"));
    expect(onFix).toHaveBeenCalledWith(null);
    await screen.findByText("Couldn't save. Try again.");
    expect(onClose).not.toHaveBeenCalled();
  });
});
