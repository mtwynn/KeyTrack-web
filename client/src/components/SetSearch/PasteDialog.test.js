import React from "react";
import fs from "fs";
import path from "path";
import { render, screen, fireEvent } from "@testing-library/react";

import PasteDialog from "./PasteDialog";

const RAW = fs.readFileSync(path.join(__dirname, "../../utils/setsearch/__fixtures__/dabin-redrocks-2026.txt"), "utf8");

function open(props = {}) {
  const onImport = jest.fn(() => Promise.resolve());
  const onClose = jest.fn();
  const { unmount } = render(<PasteDialog open onClose={onClose} onImport={onImport} scConnected {...props} />);
  return { onImport, onClose, unmount };
}
const importButton = () => screen.getByRole("button", { name: "Import" });

describe("PasteDialog", () => {
  it("previews a video tracklist, allows switching sources and only saves on confirmation", async () => {
    const link = "https://youtu.be/LjEvYcep_A4";
    const short = "0:00 A - One\n1:00 B - Two\n2:00 C - Three\n3:00 D - Four\n4:00 E - Five";
    const lookup = jest.fn(async () => ({ title: "Dabin", description: short, comments: [{ text: RAW, likes: 1 }] }));
    const { onImport } = open({ initialLink: link, lookup });
    await screen.findByText("76 moments · 128 tracks");
    expect(lookup.mock.calls[0][0]).toBe("LjEvYcep_A4");
    expect(onImport).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Tracklist"), { target: { value: "Corrected draft" } });
    fireEvent.change(screen.getByLabelText("Tracklist source"), { target: { value: "1" } });
    fireEvent.change(screen.getByLabelText("Tracklist source"), { target: { value: "0" } });
    expect(screen.getByLabelText("Tracklist").value).toBe("Corrected draft");
    fireEvent.change(screen.getByLabelText("Tracklist source"), { target: { value: "1" } });
    expect(screen.getByText("5 moments · 5 tracks")).toBeTruthy();
    fireEvent.click(importButton());
    expect(onImport).toHaveBeenCalledWith({ title: "Dabin", link, text: short, kind: "description" });
  });

  it("cancels a pending lookup when closed and offers paste after a failed lookup", async () => {
    const initialLink = "https://youtu.be/LjEvYcep_A4";
    const lookup = jest.fn(() => new Promise(() => {}));
    const pending = open({ initialLink, lookup });
    expect(screen.getByLabelText("Tracklist").disabled).toBe(true);
    await React.act(async () => pending.unmount());
    expect(lookup.mock.calls[0][1].aborted).toBe(true);

    open({ initialLink, lookup: async () => { throw new Error("quota_exceeded"); } });
    await screen.findByText("YouTube quota reached");
    expect(screen.getByLabelText("YouTube link").value).toBe(initialLink);
    expect(screen.getByLabelText("Tracklist").disabled).toBe(false);
  });

  it("keeps the link and title for manual paste when there is no tracklist", async () => {
    const link = "https://youtu.be/LjEvYcep_A4";
    const { onImport } = open({ initialLink: link, lookup: async () => ({ title: "Dabin", description: "", comments: [] }) });
    await screen.findByText("No tracklist found on YouTube");
    expect(importButton().disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Tracklist"), { target: { value: RAW } });
    fireEvent.click(importButton());
    expect(onImport).toHaveBeenCalledWith({ title: "Dabin", link, text: RAW });
  });

  it("shows what it read from the tracklist and imports once it has a title", async () => {
    const { onImport, onClose } = open();
    fireEvent.change(screen.getByLabelText("Tracklist"), { target: { value: RAW } });
    expect(screen.getByText("76 moments · 128 tracks")).toBeTruthy();
    expect(importButton().disabled).toBe(true);

    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Dabin at Red Rocks" } });
    fireEvent.change(screen.getByLabelText("YouTube link"), { target: { value: "https://youtu.be/LjEvYcep_A4" } });
    expect(importButton().disabled).toBe(false);
    fireEvent.click(importButton());
    expect(onImport).toHaveBeenCalledWith({ title: "Dabin at Red Rocks", link: "https://youtu.be/LjEvYcep_A4", text: RAW });
    await screen.findByText("Paste tracklist");
    expect(onClose).toHaveBeenCalled();
  });

  it("won't import with a link that isn't a YouTube video", () => {
    open();
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Dabin at Red Rocks" } });
    fireEvent.change(screen.getByLabelText("Tracklist"), { target: { value: RAW } });
    fireEvent.change(screen.getByLabelText("YouTube link"), { target: { value: "https://example.com/set" } });
    expect(screen.getByText("Not a YouTube video link")).toBeTruthy();
    expect(importButton().disabled).toBe(true);
  });
});
