import { describe, expect, test } from "bun:test";
import { getPowerPriority } from "../sortPriorities";

describe("getPowerPriority", () => {
	test("人数比例の威力は「ギブアップ中」の中ではなく先頭の数値で並べる", () => {
		const power = getPowerPriority("2%×ギブアップ中ではない味方1人");
		expect(power).toBe(2);
		expect(power).toBeLessThan(getPowerPriority("45%"));
		expect(getPowerPriority("3×ギブアップ~~中の味方1人")).toBe(3);
	});

	test("定性的な威力と数値注記は区別する", () => {
		expect(getPowerPriority("中")).toBe(49);
		expect(getPowerPriority("中~~(50%未満)")).toBe(45);
	});
});
