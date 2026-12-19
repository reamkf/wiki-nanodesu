import { FilterFn, Row, RowData } from "@tanstack/react-table";
import { normalizeQuery } from "@/utils/queryNormalizer";
import { QueryParser } from "@/utils/queryParser";

type CustomFilterFnRowType = RowData;

function compileQuery(value: string) {
	const query = normalizeQuery(value);
	try {
		return new QueryParser(query).parse();
	} catch {
		return (text: string) => text.includes(query);
	}
}

export const createCustomFilterFn = <T extends CustomFilterFnRowType>(
	getSearchableText: (row: T, columnId: string) => string,
): FilterFn<any, T> => {
	const cells = new WeakMap<Row<any, T>, Map<string, string>>();
	let lastQuery: string;
	let evaluate: (text: string) => boolean;

	return (row: Row<any, T>, columnId: string, filterValue: string) => {
		if (!filterValue) return true;
		if (filterValue !== lastQuery) {
			evaluate = compileQuery(filterValue);
			lastQuery = filterValue;
		}

		// データ更新で行が置き換わると、その行のキャッシュも不要になる。
		let columns = cells.get(row);
		if (!columns) {
			columns = new Map();
			cells.set(row, columns);
		}
		let text = columns.get(columnId);
		if (text === undefined) {
			text = normalizeQuery(getSearchableText(row.original, columnId));
			columns.set(columnId, text);
		}
		return evaluate(text);
	};
};

export const defaultCustomFilterFn = createCustomFilterFn<any>((row, columnId) => {
	const value = row[columnId];
	return value != null ? String(value) : "";
});

// 列定義からcolumnIdに対応するfilterFnを解決するのです
// id指定の列だけでなくaccessorKeyのみの列にも対応するのです
// TanStackのColumnDefはfilterFnがstringとのユニオン型なのでunknown経由で判定するのです
interface ColumnDefLike {
	id?: unknown;
	accessorKey?: unknown;
	filterFn?: unknown;
}

export const resolveColumnFilterFn = <T extends CustomFilterFnRowType>(
	columns: readonly ColumnDefLike[],
	columnId: string,
): FilterFn<any, T> | undefined => {
	const columnDef = columns.find((col) => col.id === columnId || col.accessorKey === columnId);
	return typeof columnDef?.filterFn === "function"
		? (columnDef.filterFn as FilterFn<any, T>)
		: undefined;
};

// 全体検索は列ごとのfilterFnへ委譲するのです
export const createGlobalFilterFn = <T extends CustomFilterFnRowType>(
	getColumnFilterFn: (columnId: string) => FilterFn<any, T> | undefined,
	fallbackFilterFn?: FilterFn<any, T>,
): FilterFn<any, T> => {
	const fallback = fallbackFilterFn ?? (defaultCustomFilterFn as unknown as FilterFn<any, T>);
	return (row: Row<any, T>, columnId: string, filterValue: string, addMeta) => {
		// 空の値は全行を通すのです
		if (!filterValue || filterValue === "") return true;
		const columnFilterFn = getColumnFilterFn(columnId) ?? fallback;
		return columnFilterFn(row, columnId, filterValue, addMeta);
	};
};
