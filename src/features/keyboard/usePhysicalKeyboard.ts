import { useEffect } from "react";
import { Mod } from "@/lib/types";
import { useEditor } from "@/store/editor";
import { macKeyCode } from "./keyCodeMap";

const GROUPS = [
  ["ShiftLeft", "ShiftRight", Mod.ShiftL, Mod.ShiftR, "shiftKey"],
  ["AltLeft", "AltRight", Mod.OptionL, Mod.OptionR, "altKey"],
  ["ControlLeft", "ControlRight", Mod.ControlL, Mod.ControlR, "ctrlKey"],
  ["MetaLeft", "MetaRight", Mod.Command, Mod.Command, "metaKey"],
] as const;

const isModifier = (code: string) =>
  code === "CapsLock" || GROUPS.some(([left, right]) => code === left || code === right);

/** Recover from missing keyup events using aggregate browser flags, while
 * preserving handedness whenever we have observed the physical key. */
export function modifierMask(held: Set<string>, event: KeyboardEvent): number {
  let mask = event.getModifierState("CapsLock") ? Mod.Caps : 0;
  for (const [left, right, leftBit, rightBit, flag] of GROUPS) {
    if (!event[flag]) {
      held.delete(left);
      held.delete(right);
      continue;
    }
    const l = held.has(left);
    const r = held.has(right);
    if (l || !r) mask |= leftBit; // unknown side after focus gain: left fallback
    if (r) mask |= rightBit;
  }
  return mask;
}

function isTextTarget(target: EventTarget | null): boolean {
  return target instanceof Element &&
    !!target.closest("input, textarea, select, [contenteditable]:not([contenteditable=false]), [role=textbox], [role=dialog], [role=menu]");
}

/** Foreground-only preview. Never writes a document or consumes app shortcuts. */
export function usePhysicalKeyboard() {
  const enabled = useEditor((s) => s.liveKeyboard);
  const quickEntry = useEditor((s) => s.quickEntry);
  useEffect(() => {
    if (!enabled || quickEntry) return;
    const held = new Set<string>();
    const reset = () => {
      held.clear();
      void useEditor.getState().updatePhysicalKeys([], 0);
    };
    const onEvent = (event: KeyboardEvent) => {
      const down = event.type === "keydown";
      const code = macKeyCode(event.code);
      if (isTextTarget(event.target)) {
        if (!down) held.delete(event.code);
        return;
      }
      if (!down) held.delete(event.code);
      else if (code !== undefined) held.add(event.code);
      // WebKit can suppress keyup for ordinary keys while Command is held.
      if (!down && !event.metaKey && (event.code === "MetaLeft" || event.code === "MetaRight")) {
        for (const key of held) if (!isModifier(key)) held.delete(key);
      }
      const mask = modifierMask(held, event);
      const keys = [...held].map(macKeyCode).filter((c): c is number => c !== undefined);
      const state = useEditor.getState();
      if (state.activeDocId == null) { reset(); return; }
      void state.updatePhysicalKeys(keys, mask);
      if (!down || event.repeat || code === undefined || isModifier(event.code) ||
          state.lockedModMask !== null || state.interactionMode !== "idle") return;
      if (event.defaultPrevented) return;
      // The core exposes all keycodes (including external keypad keys), even
      // when the compact on-screen geometry has no matching keycap.
      // Let Space/Enter activate focused controls, and Tab/Escape navigate.
      if (event.code === "Tab" || event.code === "Escape") return;
      if ((event.code === "Space" || event.code === "Enter") &&
          event.target instanceof Element && event.target.closest("button, [role=button]") &&
          !event.target.closest("[data-testid=keyboard-svg]")) return;
      state.selectKey(code);
      // Suppress legacy arrow/Enter/Space editor actions only in live mode.
      if (!event.metaKey && !event.ctrlKey && event.target instanceof Element && event.target.closest("[data-live-keyboard]") &&
          (event.code.startsWith("Arrow") || event.code === "Enter" || event.code === "Space")) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    const visibility = () => { if (document.hidden) reset(); };
    const focus = (event: FocusEvent) => { if (isTextTarget(event.target)) reset(); };
    window.addEventListener("keydown", onEvent, true);
    window.addEventListener("keyup", onEvent, true);
    window.addEventListener("blur", reset);
    document.addEventListener("visibilitychange", visibility);
    document.addEventListener("focusin", focus);
    return () => {
      window.removeEventListener("keydown", onEvent, true);
      window.removeEventListener("keyup", onEvent, true);
      window.removeEventListener("blur", reset);
      document.removeEventListener("visibilitychange", visibility);
      document.removeEventListener("focusin", focus);
      reset();
    };
  }, [enabled, quickEntry]);
}
