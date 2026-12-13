import { readFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseCsv } from "./csv-rows";
import rules from "./csv-validation-rules.json";

type Rule = {
	strict: boolean;
	values?: string[];
	source?: string;
	format?: "activation-rate" | "skill-condition";
};
export type Violation = { row: number; column: string; value: string; strict: boolean };
const csvDirectory = join(dirname(fileURLToPath(import.meta.url)), "..", "csv");

const percent = String.raw`(?:100|[1-9]?\d)%`;
const probability = String.raw`(?:\(表記なし\))?(?:超高|高|中|低)確率(?:\(${percent}\))?`;
const activationRate = new RegExp(
	`^(?:-|(?:確定付与|${percent}|(?:${percent}/)?${probability})(?:~~たいき発動率${percent})?)$`,
);
const healthCondition = new RegExp(
	`^(?:自身の)?たいりょくが?${percent}(?:以上|以下)?(?:のとき|になったとき)?$`,
);
const terrain = "(?:サバンナ|ジャングル|さばく|みずべ|どうくつ|寒冷地|やま|まち)";
const terrainCondition = new RegExp(`^地形が${terrain}(?:か${terrain})*$`);

export function validateCsv(
	file: string,
	rows: string[][],
	selected?: Map<number, Set<string>>,
): Violation[] {
	const columns = (rules as Record<string, Record<string, Rule>>)[basename(file, ".csv")];
	if (!columns) throw new Error(`入力規則の対象外のCSVです: ${file}`);
	const sources = new Map<string, Set<string>>();
	function source(name: string): Set<string> {
		const cached = sources.get(name);
		if (cached) return cached;
		const values = new Set<string>();
		for (const [filename, header] of name === "friends"
			? [["フレンズデータ", "ID"]]
			: [
					["フレンズデータ", "ID"],
					["フォトデータ", "フォト名"],
				]) {
			const data = parseCsv(readFileSync(join(csvDirectory, `${filename}.csv`), "utf8"));
			function column(label: string) {
				const index = data[0].indexOf(label);
				if (index < 0) throw new Error(`${filename}: ${label}列がありません。`);
				return index;
			}
			const index = column(header);
			const animalPhotos = name === "friends-and-photos" && filename === "フレンズデータ";
			const friend = animalPhotos ? column("フレンズ名") : -1;
			const attribute = animalPhotos ? column("動物フォト属性") : -1;
			for (let i = 1; i < data.length; i++) {
				const row = data[i];
				if (row[index]) values.add(row[index]);
				if (animalPhotos && row[attribute] && row[friend]) {
					values.add(`${row[friend]}(フォト)`);
				}
			}
		}
		sources.set(name, values);
		return values;
	}
	function validator(rule: Rule) {
		if (rule.format === "activation-rate") return (value: string) => activationRate.test(value);
		const allowed = rule.values ? new Set(rule.values) : source(rule.source!);
		if (rule.format === "skill-condition") {
			const acceptsPart = (part: string) =>
				allowed.has(part) || healthCondition.test(part) || terrainCondition.test(part);
			return (value: string) =>
				value === "-" || (value.includes("~~") ? value.split("~~").every(acceptsPart) : acceptsPart(value));
		}
		return (value: string) => allowed.has(value);
	}
	const checks = Object.entries(columns).map(([column, rule]) => {
		const index = rows[0].indexOf(column);
		if (index < 0 || rows[0].lastIndexOf(column) !== index)
			throw new Error(`${file}: ${column}列がないか重複しています。`);
		return {
			column,
			index,
			strict: rule.strict,
			accepts: validator(rule),
		};
	});
	const violations: Violation[] = [];
	const effectIndex =
		basename(file, ".csv") === "スキル別フレンズ一覧" ? rows[0].indexOf("効果種別") : -1;
	for (let i = 1; i < rows.length; i++) {
		const changed = selected?.get(i + 1);
		for (const check of checks) {
			const value = rows[i][check.index];
			const noTarget = effectIndex >= 0 && check.column === "対象" && value === "-";
			if (selected && !changed?.has(check.column) && !(noTarget && changed?.has("効果種別")))
				continue;
			if (noTarget) {
				const effect = rows[i][effectIndex];
				if (effect === "おかわり増加" || effect === "おかわり最大値増加") continue;
			}
			if (value && !check.accepts(value))
				violations.push({ row: i + 1, column: check.column, value, strict: check.strict });
		}
	}
	return violations;
}

export function reportViolations(file: string, violations: Violation[]): void {
	for (const v of violations)
		console.error(
			`${v.strict ? "エラー" : "警告"}: ${file}:${v.row} ${v.column} = ${JSON.stringify(v.value)}`,
		);
	if (violations.some((v) => v.strict)) throw new Error(`${file}: 入力規則に違反しています。`);
}
