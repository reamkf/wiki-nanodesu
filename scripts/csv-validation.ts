import { readFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseCsv } from "./csv-rows";
import rules from "./csv-validation-rules.json";

type Rule = {
	strict: boolean;
	values?: string[];
	source?: string;
	format?: "activation-rate" | "skill-condition" | "skill-note" | "status-power";
};
export type Violation = { row: number; column: string; value: string; strict: boolean };
const csvDirectory = join(dirname(fileURLToPath(import.meta.url)), "..", "csv");

const amount = String.raw`\d+(?:\.\d+)?`;
const powerNote = new RegExp(String.raw`^([^~]+)~~\(${amount}%?(?:未満|超|以上|以下)?\)$`);
const numericPower = new RegExp(
	String.raw`^(?:\d+回|反射率${amount}%|発生率\+${amount}%(?:~~成功率\+${amount}%)?)$`,
);

const percent = String.raw`(?:100|[1-9]?\d)%`;
const probability = String.raw`(?:\(表記なし\))?(?:超高|高|中|低)確率(?:\(${percent}\))?`;
const activationRate = new RegExp(
	`^(?:-|(?:確定付与|${percent}|(?:${percent}/)?${probability})(?:~~たいき発動率${percent})?)$`,
);
const healthCondition = new RegExp(
	`^(?:自身の)?たいりょくが?${percent}(?:以上(?:または${percent}以下)?|以下)?(?:のとき|になったとき)?$`,
);
const damageThresholdCondition = new RegExp(
	String.raw`^たいりょく(${percent})以下になる、または\1以下でダメージを受けたとき$`,
);
const extraMpCondition = /^1回発動分以上のMPを追加で(?:[1-9]\d*)?消費した場合$/;
const randomEffectCondition = /^(?:[2-9]|[1-9]\d+)効果からランダム$/;
const opponentCountCondition = /^相手が[1-9]\d*体(?:以上|以下)?のとき$/;
const delayedActivation = /^[1-9]\d*ターン後に発動$/;
const activeCountCondition =
	/^ギブアップ(?:していない|(?:中|状態)?では?ない)(?:味方|相手)が[1-9]\d*人(?:以上|以下)?(?:の場合|になったとき)?$/;
const terrain = "(?:サバンナ|ジャングル|さばく|みずべ|どうくつ|寒冷地|やま|まち)";
const terrainCondition = new RegExp(`^地形が${terrain}(?:か${terrain})*$`);

const attributes = new Set([
	"フレンドリー",
	"ファニー",
	"リラックス",
	"アクティブ",
	"ラブリー",
	"マイペース",
]);

const statuses = rules.状態異常スキル一覧.状態異常.values.filter(
	(name) => name !== "全ての状態異常に関連した能力",
);

function isStatusCondition(part: string): boolean {
	const self = /^自身が(.+)状態$/.exec(part);
	if (self) return statuses.includes(self[1]);
	const excluded = /^自身が(.+)状態でない$/.exec(part);
	const target = excluded ?? /^(.+)状態の(?:味方|相手)$/.exec(part);
	if (!target) return false;
	const names = target[1].split(excluded ? "、" : "または");
	return (
		names.length <= statuses.length &&
		names.every((name, i) => statuses.includes(name) && names.indexOf(name) === i)
	);
}

function isAttributeCondition(part: string): boolean {
	const damage = /^(.+)属性(?:に与える|から受ける)ダメージ$/.exec(part);
	if (damage) return attributes.has(damage[1]);
	const match = /^(.+)属性の(?:味方|相手)$/.exec(part);
	if (!match) return false;
	const names = match[1].split("、");
	return (
		names.length <= attributes.size &&
		names.every((name, i) => attributes.has(name) && names.indexOf(name) === i)
	);
}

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
		if (rule.format === "skill-note") return (value: string) => !/[0-9０-９]ターン後/.test(value);
		const allowed = rule.values ? new Set(rule.values) : source(rule.source!);
		if (rule.format === "status-power") {
			return (value: string) => {
				if (allowed.has(value) || numericPower.test(value)) return true;
				const note = powerNote.exec(value);
				return note !== null && allowed.has(note[1]);
			};
		}
		if (rule.format === "skill-condition") {
			const acceptsPart = (part: string, index = 0) =>
				allowed.has(part) ||
				healthCondition.test(part) ||
				damageThresholdCondition.test(part) ||
				extraMpCondition.test(part) ||
				randomEffectCondition.test(part) ||
				activeCountCondition.test(part) ||
				opponentCountCondition.test(part) ||
				(index === 0 && delayedActivation.test(part)) ||
				terrainCondition.test(part) ||
				isAttributeCondition(part) ||
				isStatusCondition(part);
			return (value: string) =>
				value === "-" ||
				(value.includes("~~") ? value.split("~~").every(acceptsPart) : acceptsPart(value));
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
