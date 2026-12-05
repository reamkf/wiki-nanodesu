import { describe, test, expect } from "bun:test";
import {
	calculateSeasonCount,
	getDojoSeasonPageNames,
	getLionDojoSeasonPageNames,
} from "../dojoSeason";

describe("calculateSeasonCount", () => {
	test("2020-08-01のカウントが正しい", () => {
		expect(calculateSeasonCount(new Date("2020-08-01"))).toBe(2);
	});

	test("2020-09-30のカウントが正しい", () => {
		expect(calculateSeasonCount(new Date("2020-09-30"))).toBe(2);
	});

	test("2020-10-01のカウントが正しい", () => {
		expect(calculateSeasonCount(new Date("2020-10-01"))).toBe(3);
	});

	test("2020-11-30のカウントが正しい", () => {
		expect(calculateSeasonCount(new Date("2020-11-30"))).toBe(3);
	});

	test("2020-12-01のカウントが正しい", () => {
		expect(calculateSeasonCount(new Date("2020-12-01"))).toBe(4);
	});

	test("2021-01-31のカウントが正しい", () => {
		expect(calculateSeasonCount(new Date("2021-01-31"))).toBe(4);
	});

	test("2024-06-01のカウントが正しい", () => {
		expect(calculateSeasonCount(new Date("2024-06-01"))).toBe(25);
	});

	test("2024-07-31のカウントが正しい", () => {
		expect(calculateSeasonCount(new Date("2024-07-31"))).toBe(25);
	});

	test("2024-08-01のカウントが正しい", () => {
		expect(calculateSeasonCount(new Date("2024-08-01"))).toBe(26);
	});

	test("2024-09-30のカウントが正しい", () => {
		expect(calculateSeasonCount(new Date("2024-09-30"))).toBe(26);
	});
});

describe("getDojoSeasonPageNames", () => {
	test("全シーズンを降順で返し、β2-1とβ1のページ名を使う", () => {
		expect(getDojoSeasonPageNames(4)).toEqual([
			"シーサーバル道場（β2-4）",
			"シーサーバル道場（β2-3）",
			"シーサーバル道場（β2-2）",
			"シーサーバル道場（β2）",
			"シーサーバル道場",
		]);
	});
});

describe("getLionDojoSeasonPageNames", () => {
	test("日本時間の開始前は空、開始後は2か月ごとに降順で生成する", () => {
		expect(getLionDojoSeasonPageNames(new Date("2026-09-30T14:59:59Z"))).toEqual([]);
		expect(getLionDojoSeasonPageNames(new Date("2026-09-30T15:00:00Z"))).toEqual([
			"じょーとー獅子道場（2026年10月～11月）",
		]);
		expect(getLionDojoSeasonPageNames(new Date("2026-12-31T15:00:00Z"))).toEqual([
			"じょーとー獅子道場（2026年12月～2027年1月）",
			"じょーとー獅子道場（2026年10月～11月）",
		]);
		expect(getLionDojoSeasonPageNames(new Date("2027-01-31T15:00:00Z"))).toEqual([
			"じょーとー獅子道場（2027年2月～3月）",
			"じょーとー獅子道場（2026年12月～2027年1月）",
			"じょーとー獅子道場（2026年10月～11月）",
		]);
	});
});
