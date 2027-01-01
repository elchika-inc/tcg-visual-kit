/// <reference types="bun" />
import { describe, expect, it } from "bun:test";
import { clamp01, pointerToLight, STATIC_LIGHT, tiltToLight } from "./light";

describe("clamp01", () => {
  it("0〜1 に収める", () => {
    expect(clamp01(-3)).toBe(0);
    expect(clamp01(0.42)).toBe(0.42);
    expect(clamp01(9)).toBe(1);
  });

  it("NaN は 0.5 に落とす", () => {
    expect(clamp01(Number.NaN)).toBe(0.5);
  });
});

describe("STATIC_LIGHT", () => {
  it("中央から弱く当たっている", () => {
    expect(STATIC_LIGHT).toEqual({ x: 0.5, y: 0.5, intensity: 0.25 });
  });
});

describe("pointerToLight", () => {
  it("カード内の相対位置をそのまま使い、強さは 1", () => {
    expect(pointerToLight(0.25, 0.75)).toEqual({ x: 0.25, y: 0.75, intensity: 1 });
  });

  it("範囲外は 0〜1 に収める", () => {
    expect(pointerToLight(-0.5, 1.8)).toEqual({ x: 0, y: 1, intensity: 1 });
  });
});

describe("tiltToLight", () => {
  it("水平（0 度）なら中央", () => {
    const light = tiltToLight(0, 0, 0);
    expect(light.x).toBeCloseTo(0.5, 6);
    expect(light.y).toBeCloseTo(0.5, 6);
  });

  it("gamma が +30 度で右端、-30 度で左端に頭打ちになる", () => {
    expect(tiltToLight(0, 30, 0).x).toBeCloseTo(1, 6);
    expect(tiltToLight(0, 60, 0).x).toBeCloseTo(1, 6);
    expect(tiltToLight(0, -30, 0).x).toBeCloseTo(0, 6);
    expect(tiltToLight(0, -90, 0).x).toBeCloseTo(0, 6);
  });

  it("beta が +30 度で下端に頭打ちになる", () => {
    expect(tiltToLight(30, 0, 0).y).toBeCloseTo(1, 6);
    expect(tiltToLight(80, 0, 0).y).toBeCloseTo(1, 6);
  });

  it("landscape（90 度）では軸が入れ替わる", () => {
    const portrait = tiltToLight(30, 0, 0);
    const landscape = tiltToLight(30, 0, 90);
    expect(portrait.y).toBeCloseTo(1, 6);
    expect(landscape.x).toBeCloseTo(1, 6);
    expect(landscape.y).toBeCloseTo(0.5, 6);
  });

  it("傾きが大きいほど強くなるが 0.8 を超えない", () => {
    expect(tiltToLight(0, 0, 0).intensity).toBeCloseTo(0.25, 6);
    expect(tiltToLight(0, 15, 0).intensity).toBeGreaterThan(0.25);
    expect(tiltToLight(0, 60, 0).intensity).toBeCloseTo(0.8, 6);
  });

  it("null（センサー値なし）なら静止時の光源を返す", () => {
    expect(tiltToLight(null, null, 0)).toEqual(STATIC_LIGHT);
  });
});
