/// <reference types="bun" />
import { describe, expect, it } from "bun:test";
import { midiHz, normalizeRipVelocity, ripParams, stingNotes } from "./synth";

describe("midiHz", () => {
  it("A4 = 440Hz、1 オクターブ上は 2 倍", () => {
    expect(midiHz(69)).toBe(440);
    expect(midiHz(81)).toBeCloseTo(880, 6);
    expect(midiHz(72)).toBeCloseTo(523.2511, 3);
  });
});

describe("normalizeRipVelocity", () => {
  it("0〜1000 px/秒 を 0〜1 に、範囲外と非有限値は clamp / 0", () => {
    expect(normalizeRipVelocity(500)).toBe(0.5);
    expect(normalizeRipVelocity(2000)).toBe(1);
    expect(normalizeRipVelocity(-5)).toBe(0);
    expect(normalizeRipVelocity(Number.NaN)).toBe(0);
    expect(normalizeRipVelocity(Number.POSITIVE_INFINITY)).toBe(0);
  });
});

describe("ripParams", () => {
  it("速度 0 は無音・900Hz、速度 1 は最大 gain・3200Hz", () => {
    expect(ripParams(0)).toEqual({ gain: 0, frequency: 900 });
    expect(ripParams(1)).toEqual({ gain: 0.08, frequency: 3200 });
    expect(ripParams(0.5).frequency).toBe(2050);
  });
});

describe("stingNotes", () => {
  it("r は 2 音同時、sr は 3 音アルペジオ、ur は 4 音 + 持続音", () => {
    expect(stingNotes("sting-r")).toHaveLength(2);
    expect(stingNotes("sting-r").every((n) => n.atMs === 0)).toBe(true);
    const sr = stingNotes("sting-sr");
    expect(sr.map((n) => n.atMs)).toEqual([0, 100, 200]);
    const ur = stingNotes("sting-ur");
    expect(ur).toHaveLength(5);
    expect(ur.map((n) => n.midi)).toEqual([72, 76, 79, 84, 84]);
    expect(ur[4]?.durMs).toBe(900);
  });
  it("全ての音は gain が 0 より大きく 1 以下", () => {
    for (const name of ["sting-r", "sting-sr", "sting-ur"] as const) {
      for (const n of stingNotes(name)) {
        expect(n.gain).toBeGreaterThan(0);
        expect(n.gain).toBeLessThanOrEqual(1);
      }
    }
  });
});
