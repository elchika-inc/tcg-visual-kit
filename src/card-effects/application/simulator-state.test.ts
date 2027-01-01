import { expect, test } from "bun:test";
import { changeSetting, initialState } from "./simulator-state";

test("初期化とリセット → すべての項目が最初の値になる", () => {
  const defaults = {
    cased: false,
    floaters: "なし",
    frame: "なし",
    frameShape: "素材に合わせる",
    stone: "ルビー",
    cut: "ラウンド",
    filter: "なし",
    hue: 0,
    art: "sr",
    shine: "帯",
    apply: "overlay",
    tint: "虹",
    sparkle: false,
    rings: false,
    strength: 0.8,
    bend: true,
    backdrop: "dark",
  } as const;
  const first = initialState();
  expect(first).toEqual(defaults);
  first.tint = "金";
  expect(initialState()).toEqual(defaults);
});
test("石とカットを替える → 対象だけが変わり、未知の値は初期値に戻る", () => {
  const state = changeSetting(initialState(), "frame", "金");
  const blue = changeSetting(state, "stone", "サファイア");
  expect(blue).toEqual({ ...state, stone: "サファイア" });
  const step = changeSetting(blue, "cut", "ステップ");
  expect(step).toEqual({ ...blue, cut: "ステップ" });
  expect(changeSetting(step, "cut", "未知" as never)).toEqual(blue);
  expect(changeSetting(blue, "stone", "未知" as never)).toEqual(state);
});
test("飛ぶ物を選ぶ → 他の設定を保ち、知らない型はなしに戻る", () => {
  const state = Object.freeze(changeSetting(initialState(), "frame", "金"));
  for (const kind of ["紙片", "輪", "星"] as const) {
    const selected = changeSetting(state, "floaters", kind);
    expect(selected).toEqual({ ...state, floaters: kind });
    expect(changeSetting(selected, "floaters", "未知" as never)).toEqual(state);
  }
});
test("1項目の変更 → 他の項目と元の状態を保つ", () => {
  const state = Object.freeze(initialState());
  expect(changeSetting(state, "shine", "夜")).toEqual({ ...state, shine: "夜" });
  expect(state).toEqual(initialState());
});
test("絵なし → 全面だけ選べ、絵ありに戻しても全面を保つ", () => {
  const state = changeSetting(initialState(), "art", "none");
  expect(state.apply).toBe("full");
  expect(changeSetting(state, "apply", "overlay")).toEqual(state);
  const back = changeSetting(state, "art", "ur");
  expect(back.apply).toBe("full");
  expect(changeSetting(back, "apply", "overlay").apply).toBe("overlay");
});
test("強さの端点、範囲内外 → 0〜1に丸める", () => {
  for (const value of [-1, 0, 0.5, 1, 2])
    expect(changeSetting(initialState(), "strength", value).strength).toBe(
      value < 0 ? 0 : value > 1 ? 1 : value,
    );
});

test("範囲外や有限でない色相 → 角度を巻き戻し、360度は保つ", () => {
  for (const [value, expected] of [
    [-10, 350],
    [370, 10],
    [360, 360],
    [NaN, 0],
    [Infinity, 0],
    [-Infinity, 0],
  ] as const) {
    expect(changeSetting(initialState(), "hue", value).hue).toBe(expected);
  }
});
test("段と色相を変えて絵なしにする → 他の設定と元の状態を保ち、初期化で戻る", () => {
  const state = Object.freeze(initialState());
  const selected = Object.freeze(changeSetting(state, "filter", "2 色刷り"));
  expect(selected).toEqual({ ...state, filter: "2 色刷り" });
  const colored = Object.freeze(changeSetting(selected, "hue", 350));
  expect(colored).toEqual({ ...selected, hue: 350 });
  expect(changeSetting(colored, "art", "none")).toEqual({ ...colored, art: "none", apply: "full" });
  expect(initialState()).toEqual(state);
});

test("枠を選んで絵なしにする → 元の状態を変えず枠とフィルターを保ち、初期化で戻る", () => {
  const state = Object.freeze(changeSetting(initialState(), "filter", "白黒"));
  const framed = Object.freeze(changeSetting(state, "frame", "金"));
  expect(framed).toEqual({ ...state, frame: "金" });
  expect(changeSetting(framed, "art", "none")).toEqual({ ...framed, art: "none", apply: "full" });
  expect(initialState().frame).toBe("なし");
});

test("ケースを選んで別の設定を変える → ケースとたわみの設定を保つ", () => {
  const initial = initialState();
  expect(initial.cased).toBe(false);
  const next = changeSetting(initial, "cased", true);
  expect(next).toEqual({ ...initial, cased: true });
  expect(changeSetting(next, "art", "ur")).toEqual({ ...next, art: "ur" });
});

test("形の初期値と未知の値 → 素材に合わせる", () => {
  expect(initialState().frameShape).toBe("素材に合わせる");
  const state = changeSetting(initialState(), "frameShape", "石座");
  expect(changeSetting(state, "frame", "木").frameShape).toBe("石座");
  expect(changeSetting(state, "frameShape", "未知" as never)).toEqual(initialState());
});

test("初期化 → 輪の光は切で、独立した縁の設定はない", () => {
  const state = initialState();
  expect(state.rings).toBe(false);
  expect(state).not.toHaveProperty("rim");
});
