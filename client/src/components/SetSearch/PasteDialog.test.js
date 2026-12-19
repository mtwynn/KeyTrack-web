import React from "react";
import fs from "fs";
import path from "path";
import { render, screen, fireEvent } from "@testing-library/react";

import PasteDialog from "./PasteDialog";

const RAW = fs.readFileSync(path.join(__dirname, "../../utils/setsearch/__fixtures__/dabin-redrocks-2026.txt"), "utf8");

function open(props = {}) {
  const onImport = jest.fn(() => Promise.resolve());
  const onClose = jest.fn();
  render(<PasteDialog open onClose={onClose} onImport={onImport} scConnected {...props} />);
  return { onImport, onClose };
}
const importButton = () => screen.getByRole("button", { name: "Import" });

describe("PasteDialog", () => {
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
