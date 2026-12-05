#!/usr/bin/env bun

/**
 * Google Sheets APIを使用してスプレッドシートからデータを取得し、CSVファイルとして保存するスクリプト
 *
 * 使用方法:
 * 1. .envファイルにGOOGLE_APPLICATION_CREDENTIALSを設定
 * 2. bun run fetch-csv を実行
 * 3. --commit オプションを指定すると、変更があった場合に自動的にgit add/commitを実行します
 *    例: bun run fetch-csv --commit
 */

import * as fs from "fs";
import * as path from "path";
import * as dotenv from "dotenv";
import { execFileSync } from "node:child_process";
import Papa from "papaparse";
import { csvDiffReport } from "./csv-diff";
import { getSheetsAccessToken } from "./sheets-auth";
import { percentValuesEqual } from "./sheets-sync-plan";

// 環境変数を読み込み
dotenv.config();

const ANSI = {
	reset: "\x1b[0m",
	green: "\x1b[32m",
	red: "\x1b[31m",
	yellow: "\x1b[33m",
	dim: "\x1b[2m",
} as const;

function logWarn(message: string, ...args: unknown[]): void {
	console.warn(`${ANSI.yellow}${message}${ANSI.reset}`, ...args);
}

function logError(message: string, ...args: unknown[]): void {
	console.error(`${ANSI.red}${message}${ANSI.reset}`, ...args);
}

// シート設定（GASのsheetConfigsと同等）
export interface SheetConfig {
	sheetName: string;
	filePath: string;
	range?: {
		startRow?: number;
		endRow?: number;
		startColumn?: number;
		endColumn?: number;
	};
}

// スプレッドシートID（README.mdに記載のURL内のID）
export const SPREADSHEET_ID = "1p-C3wbkYZf_2Uce2J2J6w6T1V6X5eJmk-PtC4I__olk";
// リクエスト制御: クールタイムと再試行設定
const COOLDOWN_MS = Number(process.env.SHEETS_COOLDOWN_MS ?? "1200");
const MAX_RETRIES = Number(process.env.SHEETS_MAX_RETRIES ?? "5");
const INITIAL_BACKOFF_MS = Number(process.env.SHEETS_INITIAL_BACKOFF_MS ?? "1000");
const BACKOFF_MULTIPLIER = Number(process.env.SHEETS_BACKOFF_MULTIPLIER ?? "2");

function sleep(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

let lastRequestAt = 0;
async function waitForCooldown(): Promise<void> {
	const now = Date.now();
	const elapsed = now - lastRequestAt;
	if (elapsed < COOLDOWN_MS) {
		const waitMs = COOLDOWN_MS - elapsed;
		await sleep(waitMs);
	}
}

async function fetchWithRetry(url: string, token: string): Promise<Response> {
	for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
		await waitForCooldown();
		lastRequestAt = Date.now();
		try {
			const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
			if (response.ok) {
				return response;
			}
			const status = response.status;
			if (status === 429 || status >= 500) {
				let delayMs: number | undefined;
				const retryAfter = response.headers.get("retry-after");
				if (retryAfter) {
					const seconds = Number(retryAfter);
					if (!Number.isNaN(seconds)) {
						delayMs = Math.max(COOLDOWN_MS, seconds * 1000);
					}
				}
				if (delayMs === undefined) {
					const base = INITIAL_BACKOFF_MS * Math.pow(BACKOFF_MULTIPLIER, attempt);
					const jitter = Math.floor(Math.random() * 250);
					delayMs = Math.max(COOLDOWN_MS, base + jitter);
				}
				if (attempt < MAX_RETRIES) {
					logWarn(
						`   Google Sheets API 呼び出しに失敗しました(status=${status})。 ${delayMs}ms 後に再試行します。`,
					);
					await sleep(delayMs);
					continue;
				}
				const errorText = await response.text();
				throw new Error(
					`Google Sheets API 呼び出しが再試行上限に達しました: ${status} ${response.statusText}\n詳細: ${errorText}`,
				);
			}
			const errorText = await response.text();
			throw new Error(
				`Google Sheets API エラー: ${status} ${response.statusText}\n詳細: ${errorText}`,
			);
		} catch (err) {
			if (attempt < MAX_RETRIES) {
				const base = INITIAL_BACKOFF_MS * Math.pow(BACKOFF_MULTIPLIER, attempt);
				const jitter = Math.floor(Math.random() * 250);
				const delayMs = Math.max(COOLDOWN_MS, base + jitter);
				logWarn(
					`   Google Sheets API 呼び出しに失敗しました(${err instanceof Error ? err.message : String(err)})。 ${delayMs}ms 後に再試行します。`,
				);
				await sleep(delayMs);
				continue;
			}
			throw err;
		}
	}
	throw new Error("Google Sheets API 呼び出しに失敗しました。");
}

export const sheetConfigs: SheetConfig[] = [
	{
		sheetName: "フレンズデータ",
		filePath: "csv/フレンズデータ.csv",
		range: {
			startColumn: 1,
			endColumn: 108,
		},
	},
	{
		sheetName: "フォトデータ",
		filePath: "csv/フォトデータ.csv",
	},
	{
		sheetName: "状態異常スキル一覧",
		filePath: "csv/状態異常スキル一覧.csv",
		range: {
			startColumn: 1,
			endColumn: 11,
		},
	},
	{
		sheetName: "スキル別フレンズ一覧",
		filePath: "csv/スキル別フレンズ一覧.csv",
	},
	{
		sheetName: "フレンズ掛け合い一覧",
		filePath: "csv/フレンズ掛け合い一覧.csv",
		range: {
			startColumn: 4,
			endColumn: 18,
		},
	},
	{
		sheetName: "イベントデータ",
		filePath: "csv/イベントデータ.csv",
		range: {
			startColumn: 1,
			endColumn: 15,
		},
	},
	{
		sheetName: "フォト火力データCSV用",
		filePath: "csv/フォト火力データ.csv",
		range: {
			startColumn: 1,
			endColumn: 4,
		},
	},
];

/**
 * A1記法でセル範囲を指定する文字列を生成
 */
export function generateA1Notation(sheetName: string, config: SheetConfig): string {
	if (!config.range) {
		return sheetName;
	}

	const { startRow = 1, endRow, startColumn = 1, endColumn } = config.range;

	// 列番号をアルファベットに変換（A=1, B=2, ...）
	const columnToLetter = (col: number): string => {
		let result = "";
		while (col > 0) {
			col--;
			result = String.fromCharCode(65 + (col % 26)) + result;
			col = Math.floor(col / 26);
		}
		return result;
	};

	const startColumnLetter = columnToLetter(startColumn);
	const endColumnLetter = endColumn ? columnToLetter(endColumn) : "";

	if (endRow && endColumn) {
		return `${sheetName}!${startColumnLetter}${startRow}:${endColumnLetter}${endRow}`;
	} else if (endColumn) {
		return `${sheetName}!${startColumnLetter}${startRow}:${endColumnLetter}`;
	} else if (endRow) {
		return `${sheetName}!${startColumnLetter}${startRow}:${startRow}`;
	} else {
		return `${sheetName}!${startColumnLetter}${startRow}:${startColumnLetter}`;
	}
}

/**
 * セルの値をCSV形式に適した文字列に変換
 */
function formatCellForCsv(cell: unknown): string {
	if (cell === null || cell === undefined) {
		return "";
	}

	const value = String(cell);

	// カンマ、ダブルクォート、または改行を含む場合はエスケープ
	if (value.includes(",") || value.includes('"') || value.includes("\n")) {
		return `"${value.replace(/"/g, '""')}"`;
	}

	return value;
}

/**
 * 数値として同じ百分率は、既存CSVの表記（5%と5.0%など）を保持する
 */
export function keepPercentFormatting(previousCsv: string, nextValues: unknown[][]): unknown[][] {
	if (!previousCsv) return nextValues;
	const previous = Papa.parse<string[]>(
		previousCsv.replace(/^\uFEFF/, "").replace(/\r?\n$/, ""),
	).data;
	return nextValues.map((row, rowIndex) =>
		row.map((cell, columnIndex) => {
			const before = previous[rowIndex]?.[columnIndex];
			const after = cell === null || cell === undefined ? "" : String(cell);
			return before && percentValuesEqual(before, after) ? before : cell;
		}),
	);
}

/**
 * 2次元配列をCSV文字列に変換
 * Google Sheets APIは行の末尾の空セルを省略するため、行の長さを統一する
 */
function arrayToCsv(data: unknown[][], expectedColumns?: number): string {
	if (data.length === 0) {
		return "";
	}

	// 最大列数を取得（expectedColumnsが指定されている場合はそれを使用）
	const maxColumns = expectedColumns ?? Math.max(...data.map((row) => row.length));

	return data
		.map((row) => {
			// 行の長さを最大列数に統一（足りない分は空文字で埋める）
			const paddedRow = Array.from({ length: maxColumns }, (_, index) => row[index] ?? "");
			return paddedRow.map(formatCellForCsv).join(",");
		})
		.join("\n");
}

export function fetchedCsv(
	previousCsv: string,
	values: unknown[][],
	expectedColumns?: number,
): string {
	const nextCsv = `${arrayToCsv(keepPercentFormatting(previousCsv, values), expectedColumns)}\n`;
	if (!previousCsv) return nextCsv;
	const parse = (csv: string) =>
		Papa.parse<string[]>(csv.replace(/^\uFEFF/, "").replace(/\r?\n$/, ""));
	const previous = parse(previousCsv);
	const next = parse(nextCsv);
	if (
		previous.errors.length === 0 &&
		next.errors.length === 0 &&
		previous.data.length === next.data.length &&
		previous.data.every(
			(row, i) =>
				row.length === next.data[i].length &&
				row.every((cell, j) => cell === next.data[i][j]),
		)
	) {
		return previousCsv;
	}
	return nextCsv;
}

/**
 * Google Sheets APIからデータを取得
 */
export async function fetchSheetData(token: string, config: SheetConfig): Promise<unknown[][]> {
	const range = generateA1Notation(config.sheetName, config);

	const url = `https://sheets.googleapis.com/v4/spreadsheets/${SPREADSHEET_ID}/values/${encodeURIComponent(range)}`;

	try {
		const response = await fetchWithRetry(url, token);

		if (!response.ok) {
			const errorText = await response.text();
			throw new Error(
				`Google Sheets API エラー: ${response.status} ${response.statusText}\n詳細: ${errorText}`,
			);
		}

		const data = await response.json();

		if (!data.values || data.values.length === 0) {
			logWarn(`   ⚠️  シート「${config.sheetName}」にデータがありません。スキップします。`);
			return [];
		}

		return data.values;
	} catch (error) {
		if (error instanceof Error) {
			throw new Error(
				`シート「${config.sheetName}」のデータ取得に失敗しました: ${error.message}`,
			);
		}
		throw error;
	}
}

export async function fetchCsvFiles(
	root: string,
	configs: SheetConfig[],
	shouldCommit: boolean,
	getToken = getSheetsAccessToken,
	fetchSheet = fetchSheetData,
	beforeCommit?: () => void,
): Promise<void> {
	const git = (...args: string[]) =>
		execFileSync("git", ["--literal-pathspecs", ...args], {
			cwd: root,
			encoding: "utf8",
			maxBuffer: 16 * 1024 * 1024,
		});
	const paths = configs.map((config) => config.filePath);
	function checkTargets() {
		if (
			git(
				"status",
				"--porcelain=v1",
				"-z",
				"--untracked-files=all",
				"--ignored",
				"--",
				...paths,
			)
		)
			throw new Error("取得先CSVにローカルの変更があります。保存せずに中断します。");
		const entries = git("ls-files", "-v", "--stage", "-z", "--", ...paths)
			.split("\0")
			.filter(Boolean);
		if (
			entries.length !== paths.length ||
			entries.some((entry) => !/^H 100(?:644|755) [0-9a-f]+ 0\t/.test(entry))
		)
			throw new Error("取得先CSVのGit状態を確認できません。");
	}
	git("rev-parse", "--verify", "HEAD");
	if (shouldCommit && git("diff", "--cached", "--name-only", "-z"))
		throw new Error("stage済みの変更があるため取得コミットを中断します。");
	checkTargets();
	const previous = paths.map((name) => fs.readFileSync(path.resolve(root, name)));
	const token = await getToken();
	const changes: { index: number; text: string }[] = [];
	for (const [index, config] of configs.entries()) {
		const values = await fetchSheet(token, config);
		if (!values.length) continue;
		const { startColumn, endColumn } = config.range ?? {};
		const before = previous[index].toString("utf8");
		const text = fetchedCsv(
			before,
			values,
			endColumn && startColumn ? endColumn - startColumn + 1 : undefined,
		);
		if (text !== before) changes.push({ index, text });
	}
	checkTargets();
	for (const [index, name] of paths.entries()) {
		if (!fs.readFileSync(path.resolve(root, name)).equals(previous[index]))
			throw new Error(`取得中にCSVが変更されました: ${name}`);
	}
	for (const { index, text } of changes) fs.writeFileSync(path.resolve(root, paths[index]), text);
	beforeCommit?.();
	if (shouldCommit && changes.length)
		git(
			"commit",
			"--only",
			"-m",
			"chore: update csv files",
			"--",
			...changes.map(({ index }) => paths[index]),
		);
}

// スクリプトが直接実行された場合のみmain関数を実行
if (import.meta.main) {
	try {
		await fetchCsvFiles(
			process.cwd(),
			sheetConfigs,
			process.argv.includes("--commit"),
			getSheetsAccessToken,
			fetchSheetData,
			() => console.log(csvDiffReport()),
		);
	} catch (error) {
		logError("CSV取得を中断しました:", error);
		process.exitCode = 1;
	}
}
