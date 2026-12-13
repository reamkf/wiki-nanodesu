import { expect, test } from "bun:test";
import { reportViolations, validateCsv } from "../../../scripts/csv-validation";

const headers = [
	"フレンズID/フォト名",
	"わざ種別",
	"状態異常",
	"効果種別",
	"威力",
	"対象",
	"条件",
	"効果ターン",
	"発動率",
	"発動回数",
	"備考",
];

test("厳格な規則と警告のみの規則を区別し、空欄を許容する", () => {
	const rows = [headers, ["", "誤り", "", "", "未登録", "", "", "", "", "", ""]];
	const violations = validateCsv("状態異常スキル一覧.csv", rows);
	expect(violations).toEqual([
		{ row: 2, column: "わざ種別", value: "誤り", strict: true },
		{ row: 2, column: "威力", value: "未登録", strict: false },
	]);
	expect(() => reportViolations("test.csv", violations)).toThrow();
});

test("変更対象だけを検証し、参照先CSVのIDを照合する", () => {
	const rows = [headers, ["存在しないID", "けものミラクル", "", "", "", "", "", "", "", "", ""]];
	expect(
		validateCsv("状態異常スキル一覧.csv", rows, new Map([[2, new Set(["わざ種別"])]])),
	).toEqual([]);
	expect(validateCsv("状態異常スキル一覧.csv", rows)[0]).toEqual({
		row: 2,
		column: "フレンズID/フォト名",
		value: "存在しないID",
		strict: true,
	});
});

test("動物フォトは二つ名を含まないフレンズ名で照合する", () => {
	const photo = "アフリカオオコノハズク(フォト)";
	const unknown = "存在しないID(フォト)";
	const variant = `【天才博士が通りますよ】${photo}`;
	const rows = [headers, [photo], [unknown], [variant]];
	expect(validateCsv("状態異常スキル一覧.csv", rows)).toEqual([
		{ row: 3, column: headers[0], value: unknown, strict: true },
		{ row: 4, column: headers[0], value: variant, strict: true },
	]);
	const friendsOnly = ["フレンズID", "わざ種別", ...headers.slice(3)];
	expect(validateCsv("スキル別フレンズ一覧.csv", [friendsOnly, [photo]])).toEqual([
		{ row: 2, column: "フレンズID", value: photo, strict: true },
	]);
});

test("おかわり増加とおかわり最大値増加だけ対象のハイフンを許容する", () => {
	const file = "スキル別フレンズ一覧.csv";
	const rows = [
		["フレンズID", "わざ種別", ...headers.slice(3)],
		["オセロット", "", "おかわり増加", "", "-"],
		["麒麟", "", "おかわり最大値増加", "", "-"],
		["麒麟", "", "与ダメージ増加", "", "-"],
	];
	const errors = [{ row: 4, column: "対象", value: "-", strict: true }];
	expect(validateCsv(file, rows)).toEqual(errors);
	expect(validateCsv(file, rows, new Map([[4, new Set(["効果種別"])]]))).toEqual(errors);
});

test("スキルの条件は区切りごとに検証し、条件なしの記号は単独でのみ許容する", () => {
	const valid = [
		"-",
		"たいりょく40%以下",
		"自身のたいりょく100%",
		"自身のたいりょくが30%以下になったとき",
		"自身のたいりょくが50%以上~~マイペース属性の味方",
		"フレンドリー属性の味方~~自身のたいりょく50%以下",
		"地形が寒冷地~~バトル開始時",
		"地形が寒冷地かみずべ",
	];
	const invalid = [
		"自身のたいりょく101%以下",
		"たいりょく40以下",
		"地形が不明~~バトル開始時",
		"バトル開始時~~未登録",
		"バトル開始時~~",
		"-~~たいりょく50%以上",
	];
	for (const file of ["状態異常スキル一覧.csv", "スキル別フレンズ一覧.csv"]) {
		const columns =
			file === "状態異常スキル一覧.csv"
				? headers
				: ["フレンズID", "わざ種別", ...headers.slice(3)];
		const rows = [...valid, ...invalid].map((value) =>
			columns.map((column) => (column === "条件" ? value : "")),
		);
		expect(validateCsv(file, [columns, ...rows])).toEqual(
			invalid.map((value, i) => ({
				row: valid.length + i + 2,
				column: "条件",
				value,
				strict: false,
			})),
		);
	}
});

test("発動率は効果とたいきの確率をそれぞれ検証する", () => {
	const valid = [
		"確定付与",
		"10%",
		"50%/高確率",
		"中確率(35%)~~たいき発動率87%",
		"(表記なし)超高確率~~たいき発動率100%",
	];
	const invalid = [
		"101%",
		"低確率(120%)~~たいき発動率80%",
		"高確率~~たいき発動率101%",
		"中確率~~たいき発動率70",
		"~~たいき発動率100%",
		"高確率~~たいき発動率50%~~たいき発動率60%",
	];
	for (const file of ["状態異常スキル一覧.csv", "スキル別フレンズ一覧.csv"]) {
		const columns =
			file === "状態異常スキル一覧.csv"
				? headers
				: ["フレンズID", "わざ種別", ...headers.slice(3)];
		const rows = [...valid, ...invalid].map((rate) =>
			columns.map((column) => (column === "発動率" ? rate : "")),
		);
		expect(validateCsv(file, [columns, ...rows]).map((v) => v.value)).toEqual(invalid);
	}
});
