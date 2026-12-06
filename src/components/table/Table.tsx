"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
	columnFilteringFeature,
	ColumnDef,
	ColumnFiltersState,
	columnSizingFeature,
	columnVisibilityFeature,
	createFilteredRowModel,
	createPaginatedRowModel,
	createSortedRowModel,
	flexRender,
	globalFilteringFeature,
	PaginationState,
	rowPaginationFeature,
	Row,
	RowData,
	rowSortingFeature,
	sortFn_alphanumeric,
	SortingState,
	tableFeatures as createTableFeatures,
	ReactTable,
	useTable,
} from "@tanstack/react-table";
import CancelIcon from "@mui/icons-material/Cancel";
import SearchIcon from "@mui/icons-material/Search";
import Select from "@mui/material/Select";
import MenuItem from "@mui/material/MenuItem";
import IconButton from "@mui/material/IconButton";
import FirstPage from "@mui/icons-material/FirstPage";
import LastPage from "@mui/icons-material/LastPage";
import NavigateNext from "@mui/icons-material/NavigateNext";
import NavigateBefore from "@mui/icons-material/NavigateBefore";
import {
	defaultCustomFilterFn,
	createGlobalFilterFn,
	resolveColumnFilterFn,
} from "@/utils/tableFilters";

const features = createTableFeatures({
	columnFilteringFeature,
	columnSizingFeature,
	columnVisibilityFeature,
	globalFilteringFeature,
	rowSortingFeature,
	rowPaginationFeature,
	filteredRowModel: createFilteredRowModel(),
	sortFns: {
		alphanumeric: sortFn_alphanumeric,
	},
	sortedRowModel: createSortedRowModel(),
	paginatedRowModel: createPaginatedRowModel(),
});

export type WikiTableFeatures = typeof features;
export type WikiTableColumnDef<TData extends RowData> = ColumnDef<
	WikiTableFeatures,
	TData,
	unknown
>;

interface SortIndicatorArrowProps {
	direction: "up" | "down";
	active: boolean;
}

function SortIndicatorArrow({ direction, active }: SortIndicatorArrowProps) {
	const isUp = direction === "up";
	return (
		<svg
			className={`w-3 h-3 ${active ? "text-blue-600" : "text-gray-400"} ${isUp ? "mb-[1px]" : ""}`}
			viewBox="0 0 16 8"
			fill="currentColor"
		>
			<path d={isUp ? "M8 0L16 8H0z" : "M8 8L0 0h16z"} />
		</svg>
	);
}

const PAGE_SIZE_OPTIONS = [500, 200, 100, 50, 20];
const DEFAULT_PAGE_SIZE = 100;
const MIN_PAGE_SIZE = Math.min(...PAGE_SIZE_OPTIONS);

interface PaginationButtonProps {
	label: string;
	onClick: () => void;
	disabled: boolean;
	icon: React.ReactNode;
}

function PaginationButton({ label, onClick, disabled, icon }: PaginationButtonProps) {
	return (
		<IconButton aria-label={label} size="small" onClick={onClick} disabled={disabled}>
			{icon}
		</IconButton>
	);
}

interface SortableTableProps<TData extends RowData> {
	data: TData[];
	columns: WikiTableColumnDef<TData>[];
	tableId: string;
	initialState?: {
		sorting?: SortingState;
		columnFilters?: ColumnFiltersState;
		pagination?: PaginationState;
		globalFilter?: string;
	};
	initialSorting?: SortingState;
	rowComponent?: React.FC<{ row: Row<WikiTableFeatures, TData> }>;
	rowMinHeight?: string;
}

interface PaginationControlsProps<TData extends RowData> {
	table: ReactTable<WikiTableFeatures, TData>;
}

function PaginationControls<TData extends RowData>({ table }: PaginationControlsProps<TData>) {
	if (table.getRowCount() <= MIN_PAGE_SIZE) {
		return null;
	}

	return (
		<div className="overflow-x-auto max-w-full min-w-0">
			<div className="flex items-center px-1 py-1 gap-2 max-w-[1920px]">
				<div className="flex items-center gap-2">
					<span className="text-sm text-gray-700">1ページあたり</span>
					<Select
						value={table.state.pagination.pageSize}
						onChange={(e) => table.setPageSize(Number(e.target.value))}
						size="small"
						className="min-w-[80px]"
					>
						{PAGE_SIZE_OPTIONS.map((pageSize) => (
							<MenuItem key={pageSize} value={pageSize}>
								{pageSize}件
							</MenuItem>
						))}
					</Select>
				</div>

				<div className="flex items-center gap-2">
					<div className="flex items-center gap-0">
						<PaginationButton
							label="最初のページ"
							onClick={() => table.setPageIndex(0)}
							disabled={!table.getCanPreviousPage()}
							icon={<FirstPage />}
						/>
						<PaginationButton
							label="前のページ"
							onClick={() => table.previousPage()}
							disabled={!table.getCanPreviousPage()}
							icon={<NavigateBefore />}
						/>
						<span className="text-sm text-gray-700 mx-2">
							{table.state.pagination.pageIndex + 1} / {table.getPageCount()}
						</span>
						<PaginationButton
							label="次のページ"
							onClick={() => table.nextPage()}
							disabled={!table.getCanNextPage()}
							icon={<NavigateNext />}
						/>
						<PaginationButton
							label="最後のページ"
							onClick={() => table.setPageIndex(table.getPageCount() - 1)}
							disabled={!table.getCanNextPage()}
							icon={<LastPage />}
						/>
					</div>
				</div>
			</div>
		</div>
	);
}

type AlignType = "left" | "center" | "right";

export interface ColumnMeta {
	align: AlignType;
	width?: string;
}

function isAlignType(value: unknown): value is AlignType {
	return value === "left" || value === "center" || value === "right";
}

export function getColumnMeta(meta: unknown): Partial<ColumnMeta> {
	if (typeof meta !== "object" || meta === null) return {};

	const align = "align" in meta && isAlignType(meta.align) ? meta.align : undefined;
	const width = "width" in meta && typeof meta.width === "string" ? meta.width : undefined;
	return { align, width };
}

function getFilterText(value: unknown): string {
	return typeof value === "string" ? value : "";
}

function DefaultRowComponent<TData extends RowData>({
	row,
	minHeight,
}: {
	row: Row<WikiTableFeatures, TData>;
	minHeight?: string;
}) {
	return (
		<tr key={row.id} className="hover:bg-gray-50">
			{row.getVisibleCells().map((cell) => {
				const meta = getColumnMeta(cell.column.columnDef.meta);
				return (
					<td
						key={cell.id}
						className="p-2 border-b text-sm"
						style={{
							textAlign: meta?.align || "left",
							height: minHeight || "auto",
							verticalAlign: "middle",
						}}
					>
						{flexRender(cell.column.columnDef.cell, cell.getContext())}
					</td>
				);
			})}
		</tr>
	);
}

export function Table<TData extends RowData>({
	data,
	columns,
	tableId,
	initialState,
	initialSorting,
	rowComponent,
	rowMinHeight,
}: SortableTableProps<TData>) {
	const RowComponent = rowComponent ?? DefaultRowComponent;

	const storageKeyPrefix = `wiki-nanodesu.Table.${tableId}`;

	const getStoredState = <T,>(key: string, defaultValue: T): T => {
		if (typeof window === "undefined") return defaultValue;

		try {
			const storedValue = localStorage.getItem(`${storageKeyPrefix}.${key}`);
			return storedValue ? JSON.parse(storedValue) : defaultValue;
		} catch (e) {
			console.info(`Error retrieving state for ${key}:`, e);
			return defaultValue;
		}
	};

	const [sorting, setSorting] = useState<SortingState>(
		() => initialSorting ?? initialState?.sorting ?? [],
	);

	const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>(
		() => initialState?.columnFilters || [],
	);

	const [globalFilter, setGlobalFilter] = useState<string>(
		() => initialState?.globalFilter ?? "",
	);

	const [pagination, setPagination] = useState<PaginationState>(
		() =>
			initialState?.pagination ||
			getStoredState("pagination", { pageIndex: 0, pageSize: DEFAULT_PAGE_SIZE }),
	);

	const storeStateCallback = useCallback(
		<T,>(key: string, value: T) => {
			if (typeof window === "undefined") return;

			try {
				localStorage.setItem(`${storageKeyPrefix}.${key}`, JSON.stringify(value));
			} catch (e) {
				console.info(`Error storing state for ${key}:`, e);
			}
		},
		[storageKeyPrefix],
	);

	// ページネーション設定を保存するのです
	useEffect(() => {
		storeStateCallback("pagination", pagination);
	}, [pagination, storeStateCallback]);

	const globalFilterFn = useMemo(
		() => createGlobalFilterFn<TData>((columnId) => resolveColumnFilterFn(columns, columnId)),
		[columns],
	);

	const table = useTable({
		features,
		data,
		columns,
		state: {
			sorting,
			columnFilters,
			globalFilter,
			pagination,
		},
		onSortingChange: setSorting,
		onColumnFiltersChange: setColumnFilters,
		onGlobalFilterChange: setGlobalFilter,
		onPaginationChange: setPagination,
		enableSorting: true,
		enableFilters: true,
		enableColumnFilters: true,
		enableGlobalFilter: true,
		getColumnCanGlobalFilter: () => true,
		globalFilterFn,
		manualSorting: false,
		manualFiltering: false,
		defaultColumn: {
			minSize: 100,
			size: 150,
			maxSize: 400,
			filterFn: defaultCustomFilterFn,
		},
	});

	const globalFilterText = typeof globalFilter === "string" ? globalFilter : "";

	// グローバル検索の入力欄なのです
	// 1行表示では左・縦積みでは下に配置されるのです
	const searchBox = (
		<div className="relative w-full min-w-[240px] flex-1 max-w-md">
			<SearchIcon className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-gray-400" />
			<input
				className="w-full p-1.5 pl-8 text-sm border-[0.175rem] border-gray-200 rounded-lg bg-white focus:outline-hidden focus:ring-2 focus:ring-sky-500"
				type="text"
				aria-label="表全体を検索"
				value={globalFilterText}
				onChange={(e) => {
					table.setGlobalFilter(e.target.value);
				}}
				placeholder="表全体を検索..."
			/>
			{globalFilterText && (
				<button
					onClick={() => {
						table.resetGlobalFilter(true);
					}}
					className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
					aria-label="全体検索をクリア"
				>
					<CancelIcon />
				</button>
			)}
		</div>
	);

	// ページネーションのラッパーなのです
	// 1行表示では右端・縦積みでは左端に配置され、表が画面より広いときは画面右端に追従するのです
	const paginationBox = (
		<div className="min-w-0 max-w-full @min-[976px]:sticky @min-[976px]:right-0">
			<PaginationControls table={table} />
		</div>
	);

	return (
		// 表の内容幅で包み、ヘッダー・下部を表幅に揃えるのです
		// ヘッダー・下部はcontainで親の幅決定に影響させないのです
		<div className="w-max">
			{/* ページ幅が狭いときは縦積み、広いときは表幅に応じてflex-wrapで自動判定するのです */}
			{/* wrap-reverseで折り返し時にページネーションが上・検索が下になるのです */}
			<div className="w-full py-2 flex flex-col-reverse [contain:inline-size] @min-[976px]:flex-row @min-[976px]:flex-wrap-reverse @min-[976px]:items-center justify-between gap-x-4 gap-y-2">
				{searchBox}
				{paginationBox}
			</div>

			<table className="border-collapse min-w-fit max-w-[1920px] [&_th]:border-[1px] [&_th]:border-gray-300 [&_td]:border-[1px] [&_td]:border-gray-300">
				<colgroup>
					{table.getHeaderGroups()[0].headers.map((header) => {
						const meta = getColumnMeta(header.column.columnDef.meta);
						return (
							<col
								key={header.id}
								className="table-column"
								style={{
									width: meta?.width,
								}}
							/>
						);
					})}
				</colgroup>
				<thead>
					{table.getHeaderGroups().map((headerGroup) => (
						<React.Fragment key={headerGroup.id}>
							<tr className="bg-gray-100">
								{headerGroup.headers.map((header) => {
									const meta = getColumnMeta(header.column.columnDef.meta);
									return (
										<th
											key={header.id}
											className="px-2 py-2"
											style={{
												textAlign: meta?.align || "left",
												cursor: header.column.getCanSort()
													? "pointer"
													: "default",
												width: meta?.width,
												minWidth: meta?.width,
											}}
											onClick={
												header.column.getCanSort()
													? (e) => {
															e.preventDefault();
															const currentSortDirection =
																header.column.getIsSorted();
															// 未ソート → 降順 → 昇順 → 未ソートの順番でトグル
															if (currentSortDirection === "asc") {
																setSorting([]);
															} else if (
																currentSortDirection === "desc"
															) {
																setSorting([
																	{ id: header.id, desc: false },
																]);
															} else {
																setSorting([
																	{ id: header.id, desc: true },
																]);
															}
														}
													: undefined
											}
										>
											<div className="flex items-center justify-between gap-0.5">
												<span className="font-semibold">
													{flexRender(
														header.column.columnDef.header,
														header.getContext(),
													)}
												</span>
												{header.column.getCanSort() && (
													<span className="inline-flex flex-col text-gray-700 h-3">
														<SortIndicatorArrow
															direction="up"
															active={
																header.column.getIsSorted() ===
																"asc"
															}
														/>
														<SortIndicatorArrow
															direction="down"
															active={
																header.column.getIsSorted() ===
																"desc"
															}
														/>
													</span>
												)}
											</div>
										</th>
									);
								})}
							</tr>
							<tr>
								{headerGroup.headers.map((header) => (
									<th key={header.id} className="bg-gray-50 p-2 py-2">
										{header.column.getCanFilter() && (
											<div className="relative">
												<input
													className="w-full p-1.5 text-sm border rounded-sm font-normal bg-white focus:outline-hidden focus:ring-2 focus:ring-sky-500"
													type="text"
													aria-label={`${typeof header.column.columnDef.header === "string" ? header.column.columnDef.header : header.column.id}列を検索`}
													value={getFilterText(
														header.column.getFilterValue(),
													)}
													onChange={(e) => {
														const newValue = e.target.value;
														header.column.setFilterValue(newValue);
													}}
													placeholder="検索..."
												/>
												{getFilterText(header.column.getFilterValue()) && (
													<button
														onClick={() => {
															header.column.setFilterValue("");
														}}
														className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
														aria-label="検索をクリア"
													>
														<CancelIcon />
													</button>
												)}
											</div>
										)}
									</th>
								))}
							</tr>
						</React.Fragment>
					))}
				</thead>
				<tbody>
					{table.getRowModel().rows.map((row) => (
						<RowComponent key={row.id} row={row} minHeight={rowMinHeight} />
					))}
				</tbody>
			</table>

			{/* 下部はヘッダーと同じ折り返しになるよう空き要素と組にするのです */}
			<div className="w-full flex flex-col-reverse [contain:inline-size] @min-[976px]:flex-row @min-[976px]:flex-wrap-reverse @min-[976px]:items-center justify-between gap-x-4">
				<div aria-hidden="true" className="flex-1 min-w-[240px] max-w-md" />
				{paginationBox}
			</div>
		</div>
	);
}
