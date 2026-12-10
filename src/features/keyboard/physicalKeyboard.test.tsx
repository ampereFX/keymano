import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useEditor } from "@/store/editor";
import { Mod, type KeyboardSnapshot } from "@/lib/types";
import { ipc } from "@/lib/ipc";
import { Keyboard } from "./Keyboard";
import { geometryFor } from "./geometry";
import { macKeyCode, MAC_KEY_CODES } from "./keyCodeMap";
import { usePhysicalKeyboard, modifierMask } from "./usePhysicalKeyboard";

function Harness() {
  usePhysicalKeyboard();
  return <><Keyboard onEditKey={() => {}} /><input aria-label="Test input" /><button>Toolbar</button></>;
}

const current = () => useEditor.getState();
const press = (code: string, extra: KeyboardEventInit = {}) =>
  fireEvent.keyDown(window, { code, ...extra });
const release = (code: string, extra: KeyboardEventInit = {}) =>
  fireEvent.keyUp(window, { code, ...extra });
const output = (code = 0) => current().snapshot?.keys.find((key) => key.code === code)?.output;
const pressed = (code: number) => document.querySelector(`[aria-label^="key ${code}:"][data-physical-pressed=true]`);

describe("physical key codes", () => {
  it("maps every rendered ANSI, ISO and JIS position", () => {
    const mapped = new Set(Object.values(MAC_KEY_CODES));
    for (const type of ["ansi", "iso", "jis"] as const) {
      for (const row of geometryFor(type).rows) {
        for (const key of row.keys) expect(mapped.has(key.code), `${type}: ${key.code}`).toBe(true);
      }
    }
    expect(macKeyCode("KeyA")).toBe(0);
    expect(macKeyCode("KeyY")).toBe(16);
    expect(macKeyCode("KeyZ")).toBe(6);
    expect(macKeyCode("IntlBackslash")).toBe(10);
    expect(macKeyCode("IntlYen")).toBe(93);
    expect(macKeyCode("IntlRo")).toBe(94);
    expect(macKeyCode("Unidentified")).toBeUndefined();
    expect(macKeyCode("toString")).toBeUndefined();
  });

  it("treats Caps Lock as a latched flag, not a held key", () => {
    const held = new Set<string>();
    const on = new KeyboardEvent("keyup", { code: "CapsLock" });
    Object.defineProperty(on, "getModifierState", { value: (key: string) => key === "CapsLock" });
    expect(modifierMask(held, on)).toBe(Mod.Caps);
    expect(modifierMask(held, new KeyboardEvent("keydown", { code: "KeyA" }))).toBe(0);
  });
});

describe("live keyboard integration with real WASM layout", () => {
  beforeEach(async () => {
    useEditor.setState({
      docs: [], activeDocId: null, kbType: "iso", modMask: 0,
      manualModMask: 0, physicalModMask: 0, pressedKeys: [],
      lockedModMask: null, liveKeyboard: true, deadState: "none",
      selectedCode: null, quickEntry: false, interactionMode: "idle",
      snapshot: null, loading: false,
    });
    await current().newDocument("standard", "Live");
    render(<Harness />);
  });

  afterEach(async () => {
    cleanup();
    await waitFor(() => expect(current().loading).toBe(false));
    vi.restoreAllMocks();
  });

  it("locates a physical key regardless of the character and keeps selection on release", () => {
    press("KeyY", { key: "z" });
    expect(current().selectedCode).toBe(16);
    expect(pressed(16)).not.toBeNull();
    expect(pressed(6)).toBeNull();
    release("KeyY", { key: "z" });
    expect(pressed(16)).toBeNull();
    expect(current().selectedCode).toBe(16);
  });

  it("selects keys even after clicking a toolbar button and while an OS dead key composes", () => {
    const button = screen.getByRole("button", { name: "Toolbar" });
    act(() => button.focus());
    fireEvent.keyDown(button, { code: "KeyE", key: "Dead", isComposing: true });
    expect(current().selectedCode).toBe(14);
    expect(pressed(14)).not.toBeNull();
    fireEvent.keyUp(button, { code: "KeyE" });
    fireEvent.keyDown(button, { code: "Space", key: " " });
    expect(current().selectedCode).toBe(14); // do not hijack activation of a button
  });

  it("selects a known external key even if the compact geometry omits it", () => {
    press("Numpad1", { key: "1" });
    expect(current().selectedCode).toBe(83);
  });

  it("lights up simultaneous ordinary keys without changing the layout", async () => {
    const original = await ipc.getXml(current().activeDocId!, current().kbIndex, false);
    press("KeyA", { key: "q" });
    press("KeyB", { key: "b" });
    expect(pressed(0)).not.toBeNull();
    expect(pressed(11)).not.toBeNull();
    release("KeyA");
    expect(pressed(0)).toBeNull();
    expect(pressed(11)).not.toBeNull();
    release("KeyB");
    expect(await ipc.getXml(current().activeDocId!, current().kbIndex, false)).toBe(original);
  });

  it("follows Shift, combined modifiers, and the remaining right-hand modifier", async () => {
    press("ShiftRight", { key: "Shift", shiftKey: true });
    await waitFor(() => expect(output()).toBe("A"));
    expect(current().modMask).toBe(Mod.ShiftR);
    expect(pressed(60)).not.toBeNull();
    press("AltLeft", { altKey: true, shiftKey: true });
    await waitFor(() => expect(current().loading).toBe(false));
    expect(current().modMask).toBe(Mod.ShiftR | Mod.OptionL);
    release("AltLeft", { shiftKey: true });
    await waitFor(() => expect(output()).toBe("A"));
    expect(current().modMask).toBe(Mod.ShiftR);
    release("ShiftRight");
    await waitFor(() => expect(output()).toBe("a"));
  });

  it("preserves both Shift sides until each is released", async () => {
    press("ShiftLeft", { shiftKey: true });
    press("ShiftRight", { shiftKey: true });
    expect(current().modMask).toBe(Mod.ShiftL | Mod.ShiftR);
    release("ShiftLeft", { shiftKey: true });
    expect(current().modMask).toBe(Mod.ShiftR);
    release("ShiftRight");
    await waitFor(() => expect(current().modMask).toBe(0));
  });

  it("preserves sticky modifiers and clears physical state on blur", async () => {
    await act(async () => { await current().toggleMod(Mod.OptionL); });
    press("ShiftLeft", { shiftKey: true });
    expect(current().modMask).toBe(Mod.OptionL | Mod.ShiftL);
    fireEvent.blur(window);
    await waitFor(() => expect(current().loading).toBe(false));
    expect(current().modMask).toBe(Mod.OptionL);
    expect(current().pressedKeys).toEqual([]);
  });

  it("does not capture text input and does not interfere with Quick Entry", async () => {
    const input = screen.getByRole("textbox");
    press("KeyA");
    act(() => input.focus());
    fireEvent.keyDown(input, { code: "KeyB", key: "b" });
    expect(current().selectedCode).toBe(0);
    expect(current().pressedKeys).toEqual([]);
    act(() => current().toggleQuickEntry());
    press("KeyC");
    expect(current().selectedCode).toBe(0);
    expect(current().pressedKeys).toEqual([]);
  });

  it("switches off live mode without clearing manual modifiers", async () => {
    await act(async () => { await current().toggleMod(Mod.ShiftL); });
    press("AltLeft", { altKey: true });
    act(() => current().toggleLiveKeyboard());
    await waitFor(() => expect(current().modMask).toBe(Mod.ShiftL));
    press("KeyB", { key: "b" });
    expect(current().pressedKeys).toEqual([]);
  });

  it("locks the exact visible layer during a mapping edit", async () => {
    press("ShiftLeft", { shiftKey: true });
    await waitFor(() => expect(output()).toBe("A"));
    expect(current().lockPreview()).toBe(true);
    release("ShiftLeft");
    expect(current().modMask).toBe(Mod.ShiftL);
    await act(async () => { await current().setKeyOutput(0, "Æ"); });
    expect(output()).toBe("Æ");
    await act(async () => { await current().unlockPreview(); });
    expect(output()).toBe("a");
    press("ShiftLeft", { shiftKey: true });
    await waitFor(() => expect(output()).toBe("Æ"));
  });

  it("discards out-of-order snapshots after fast modifier changes", async () => {
    const real = ipc.getSnapshot.bind(ipc);
    const pending: (() => void)[] = [];
    vi.spyOn(ipc, "getSnapshot").mockImplementation(async (...args) => {
      const result = await real(...args);
      return new Promise<KeyboardSnapshot>((resolve) => { pending.push(() => resolve(result)); });
    });
    press("ShiftLeft", { shiftKey: true });
    await waitFor(() => expect(pending.length).toBe(1));
    release("ShiftLeft");
    await waitFor(() => expect(pending.length).toBe(2));
    await act(async () => pending[1]());
    expect(output()).toBe("a");
    await act(async () => pending[0]());
    expect(output()).toBe("a");
    expect(current().loading).toBe(false);
  });

  it("clears suppressed ordinary keyup events when Command is released", async () => {
    press("MetaLeft", { metaKey: true });
    press("KeyA", { metaKey: true });
    expect(pressed(0)).not.toBeNull();
    release("MetaLeft");
    expect(pressed(0)).toBeNull();
    expect(current().physicalModMask).toBe(0);
    await waitFor(() => expect(current().loading).toBe(false));
  });
});
