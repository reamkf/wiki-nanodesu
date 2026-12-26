"use client";

import { SeesaaWikiImage } from "@/components/seesaawiki/SeesaaWikiImage";
import { SeesaaWikiLink } from "@/components/seesaawiki/SeesaaWikiLink";
import { Heading } from "@/components/section/Heading";
import { TableOfContents } from "@/components/section/TableOfContents";
import { Table, WikiTableColumnDef } from "@/components/table/Table";
import { createCustomFilterFn } from "@/utils/tableFilters";
import { normalizeQuery } from "@/utils/queryNormalizer";
import Autocomplete from "@mui/material/Autocomplete";
import TextField from "@mui/material/TextField";
import itemIcons from "./item-icons.json";
import { FirstSaleChart } from "./FirstSaleChart";
import {
	createContext,
	useContext,
	useEffect,
	useMemo,
	useRef,
	useState,
	useSyncExternalStore,
	type ReactNode,
} from "react";
import {
	collectOffers,
	forecastSales,
	itemKey,
	jstMidnight,
	rankOffers,
	saleHistory,
	type Forecast,
	type HistoryRow,
	type Ranking,
	type Subject,
} from "./analysis";

type Portraits = Record<string, Subject>;
const PortraitContext = createContext<Portraits>({});

const icons: Record<string, string> = itemIcons;
export type Exchange = {
	交換券: string;
	交換対象: string;
};

export type PackRow = {
	パック名: string;
	販売期間: string;
	価格: string;
	付属アイテム: string;
	購入可能回数: string | null;
	購入条件候補: string | null;
	お知らせ日: string;
	お知らせURL: string;
};

type Pack = PackRow & { exchanges: Exchange[] };

function showExchangeHeading({ exchanges, 付属アイテム }: Pack) {
	// 交換対象が未収録の券も含めて判定する。
	return (
		exchanges.length > 1 ||
		(exchanges.length === 1 &&
			付属アイテム.split("\n").some((item) => {
				const name = item.split(/[×ｘ]/)[0].trim();
				return name !== exchanges[0].交換券 && /交換券|ショップしょうたい券/.test(name);
			}))
	);
}

function exchangeTargets(pack: Pack) {
	const showHeading = showExchangeHeading(pack);
	return pack.exchanges
		.map(({ 交換券, 交換対象 }) => (showHeading ? `${交換券}\n${交換対象}` : 交換対象))
		.join("\n");
}

const purchaseCondition = (pack: Pack) =>
	[pack.購入可能回数, pack.購入条件候補].filter(Boolean).join("\n");

function textCell<T extends object>(
	format: (row: T) => string,
): Pick<WikiTableColumnDef<T>, "cell" | "filterFn"> {
	return {
		cell: ({ row }) => format(row.original),
		filterFn: createCustomFilterFn<T>(format),
	};
}

function PackItem({ name }: { name: string }) {
	const key = itemKey(name);
	const portrait = useContext(PortraitContext)[key];
	const content = (
		<>
			<SeesaaWikiImage
				src={icons[key] || portrait?.icon || ""}
				alt=""
				width={32}
				height={32}
				className="shrink-0"
			/>
			<span>{name}</span>
		</>
	);
	return portrait ? (
		<SeesaaWikiLink
			href={portrait.page}
			className="flex items-center gap-1 text-green-700 underline"
		>
			{content}
		</SeesaaWikiLink>
	) : (
		<div className="flex items-center gap-1">{content}</div>
	);
}

const priceFormat = new Intl.NumberFormat("ja-JP");
const formatPrice = (price: number) => `¥${priceFormat.format(price)}`;
const packPrice = (pack: Pack) => Number(pack.価格.replace(/[,円]/g, ""));
function priceSearch(price: number) {
	const formatted = priceFormat.format(price);
	return `¥${formatted} ${formatted}円 ${price}円`;
}
const packTextFilter = createCustomFilterFn<Pack>((pack, id) =>
	String(pack[id as keyof PackRow] || "不明"),
);

function NoticeLink({ url, label }: { url: string | null; label: string }) {
	if (!url) return label;
	return (
		<a
			href={url}
			target="_blank"
			rel="noopener noreferrer"
			className="text-green-700 underline"
		>
			{label}
		</a>
	);
}

function focusScrollableTargets(region: HTMLElement | null) {
	if (!region) return;
	const update = () => {
		if (region.scrollHeight > region.clientHeight) region.tabIndex = 0;
		else region.removeAttribute("tabindex");
	};
	const observer = new ResizeObserver(update);
	observer.observe(region);
	update();
	return () => observer.disconnect();
}

const columns: WikiTableColumnDef<Pack>[] = [
	{
		accessorKey: "パック名",
		header: "パック名",
		filterFn: packTextFilter,
		cell: ({ row }) => {
			const pack = row.original;
			return <NoticeLink url={pack.お知らせURL} label={pack.パック名 || "不明"} />;
		},
		meta: { width: "240px" },
	},
	{
		accessorKey: "販売期間",
		header: "販売期間",
		filterFn: packTextFilter,
		sortFn: (a, b, id) =>
			String(a.getValue(id) || "").localeCompare(String(b.getValue(id) || ""), "ja", {
				numeric: true,
			}),
		cell: ({ getValue }) => String(getValue() || "不明"),
		meta: { width: "260px" },
	},
	{
		accessorKey: "価格",
		header: "価格",
		sortFn: (a, b, id) => {
			return (
				Number(String(a.getValue(id) || "").replace(/[^\d]/g, "")) -
				Number(String(b.getValue(id) || "").replace(/[^\d]/g, ""))
			);
		},
		cell: ({ row }) => (row.original.価格 ? formatPrice(packPrice(row.original)) : "不明"),
		filterFn: createCustomFilterFn<Pack>((pack) =>
			pack.価格 ? priceSearch(packPrice(pack)) : "不明",
		),
		meta: { width: "86px" },
	},
	{
		accessorKey: "付属アイテム",
		header: "付属アイテム",
		filterFn: packTextFilter,
		cell: ({ getValue }) => {
			const items = String(getValue() || "");
			return items
				? items.split("\n").map((item, index) => <PackItem key={index} name={item} />)
				: "不明";
		},
		meta: { width: "280px" },
	},
	{
		id: "交換対象",
		header: "交換対象",
		accessorFn: (row) => exchangeTargets(row) || undefined,
		sortUndefined: "last",
		filterFn: createCustomFilterFn<Pack>(exchangeTargets),
		cell: ({ row }) => {
			const { exchanges } = row.original;
			if (!exchanges.length) return null;
			const showHeading = showExchangeHeading(row.original);
			return exchanges.map(({ 交換券, 交換対象 }) => (
				<div key={交換券} className="py-1">
					{showHeading && <h2 className="mb-1 font-semibold">{交換券}</h2>}
					<section
						ref={focusScrollableTargets}
						aria-label={交換券}
						className="max-h-72 overflow-y-auto"
					>
						{交換対象.split("\n").map((name) => (
							<PackItem key={name} name={name} />
						))}
					</section>
				</div>
			));
		},
		meta: { width: "280px" },
	},
	{
		id: "購入条件",
		accessorFn: (row) => purchaseCondition(row) || undefined,
		sortUndefined: "last",
		header: "購入条件",
		filterFn: createCustomFilterFn<Pack>(purchaseCondition),
		cell: ({ getValue }) => (
			<span className="whitespace-pre-line">{String(getValue() ?? "")}</span>
		),
		meta: { width: "160px" },
	},
];

const forecastColumns: WikiTableColumnDef<Forecast>[] = [
	{ accessorKey: "name", header: "パック名", meta: { width: "230px" } },
	{ accessorKey: "frequency", header: "販売頻度", meta: { width: "116px" } },
	{
		accessorKey: "latest",
		header: "直近の販売開始日",
		meta: { width: "184px" },
		cell: ({ row }) => <NoticeLink url={row.original.url} label={row.original.latest} />,
	},
	{ accessorKey: "next", header: "次回販売予想日", meta: { width: "184px" } },
	{
		accessorKey: "count",
		header: "販売回数",
		meta: { width: "100px" },
		...textCell<Forecast>((row) => `${row.count}回`),
	},
];

const todayInJapan = () => jstMidnight(Date.now());

function subscribeToDateChange(notify: () => void) {
	let timer: number;
	function schedule() {
		const now = Date.now();
		timer = window.setTimeout(refresh, jstMidnight(now) + 86_400_000 - now);
	}
	function refresh() {
		window.clearTimeout(timer);
		notify();
		schedule();
	}
	schedule();
	document.addEventListener("visibilitychange", refresh);
	return () => {
		window.clearTimeout(timer);
		document.removeEventListener("visibilitychange", refresh);
	};
}

function Forecasts({ packs }: { packs: Pack[] }) {
	const today = useSyncExternalStore(subscribeToDateChange, todayInJapan, () => null);
	const data = useMemo(() => (today === null ? [] : forecastSales(packs, today)), [packs, today]);
	return (
		<>
			<p className="mb-3 text-sm">
				ゲーム内で4回以上販売されたパックの直近最大6回を集計しています。
			</p>
			<details className="mb-3 text-sm">
				<summary className="cursor-pointer">次回販売日の予想条件</summary>
				<ul className="mt-2 list-disc space-y-1 pl-5">
					<li>
						毎月連続で販売され、各月の販売開始日の差が10日以内なら、開始日の中央値を使います。
					</li>
					<li>
						それ以外は、販売間隔の3分の2以上が中央値の±25%に収まる場合に、直近の販売開始日にその中央値を足して次回を予想します。
					</li>
					<li>直近の販売開始から2周期を超えたパックは除きます。</li>
				</ul>
			</details>
			<Table data={data} columns={forecastColumns} tableId="paid-packs-forecast" />
		</>
	);
}

const unitFormat = new Intl.NumberFormat("ja-JP", {
	minimumFractionDigits: 3,
	maximumFractionDigits: 3,
});

const rankingColumns: WikiTableColumnDef<Ranking>[] = [
	{ accessorKey: "rank", header: "順位", meta: { width: "68px" } },
	{
		accessorKey: "name",
		header: "パック名",
		meta: { width: "210px" },
		cell: ({ row }) => <NoticeLink url={row.original.url} label={row.original.name} />,
	},
	{
		accessorKey: "rate",
		header: "個/円",
		meta: { width: "108px" },
		...textCell<Ranking>((row) => `${unitFormat.format(row.rate)}個/円`),
	},
	{
		id: "pricePerItem",
		header: "円/個",
		meta: { width: "132px" },
		accessorFn: (row) => row.price / row.amount,
		...textCell<Ranking>((row) => `¥${unitFormat.format(row.price / row.amount)}/個`),
	},
	{
		accessorKey: "amount",
		header: "数量",
		meta: { width: "96px" },
		cell: ({ row }) => `${priceFormat.format(row.original.amount)}個`,
		filterFn: createCustomFilterFn<Ranking>(
			({ amount }) => `${priceFormat.format(amount)}個 ${amount}個`,
		),
	},
	{
		accessorKey: "price",
		header: "販売価格",
		meta: { width: "100px" },
		cell: ({ row }) => formatPrice(row.original.price),
		filterFn: createCustomFilterFn<Ranking>((row) => priceSearch(row.price)),
	},
	{ accessorKey: "period", header: "販売期間", meta: { width: "190px" } },
];

function RankingItemIcon({ name }: { name: string }) {
	const portrait = useContext(PortraitContext)[name];
	return (
		<SeesaaWikiImage
			src={icons[name] || portrait?.icon || ""}
			alt=""
			width={28}
			height={28}
			className="shrink-0"
		/>
	);
}

function ItemRankings({ packs }: { packs: Pack[] }) {
	const offers = useMemo(() => collectOffers(packs), [packs]);
	const items = useMemo(() => Array.from(offers.keys()), [offers]);
	const [item, setItem] = useState("キラキラ");
	const data = useMemo(() => rankOffers(offers.get(item) ?? new Map()), [offers, item]);
	return (
		<>
			<p className="mb-3 text-sm">
				ゲーム内で販売された有料パックを、選んだアイテムの数量÷販売価格が大きい順に並べています。
			</p>
			<Autocomplete
				className="mb-3 max-w-md"
				size="small"
				options={items}
				value={item}
				onChange={(_, name) => setItem(name)}
				disableClearable
				openOnFocus
				blurOnSelect="touch"
				openText="アイテム一覧を開く"
				closeText="アイテム一覧を閉じる"
				noOptionsText="該当するアイテムはありません"
				filterOptions={(options, { inputValue }) => {
					const query = normalizeQuery(inputValue);
					return query
						? options.filter((name) => normalizeQuery(name).includes(query))
						: options;
				}}
				renderInput={({ slotProps, ...params }) => (
					<TextField
						{...params}
						label="アイテムを検索・選択"
						slotProps={{
							...slotProps,
							input: {
								...slotProps.input,
								startAdornment: <RankingItemIcon name={item} />,
							},
						}}
					/>
				)}
				renderOption={({ key, ...props }, name) => (
					<li key={key} {...props}>
						<RankingItemIcon name={name} />
						<span className="mx-2 flex-1 text-sm">{name}</span>
						<span className="text-xs tabular-nums text-gray-600">
							{offers.get(name)?.size}件
						</span>
					</li>
				)}
			/>
			<Table
				key={item}
				data={data}
				columns={rankingColumns}
				tableId={`paid-packs-ranking-${item}`}
			/>
		</>
	);
}

const saleDate = (sale: HistoryRow["sales"][number]) =>
	sale.date + (sale.announcement ? "（告知日）" : "");
const firstSale = (row: HistoryRow) =>
	row.sales.length ? saleDate(row.sales[0]) : row.status === "なし" ? "なし" : "不明";
const elapsedDays = (row: HistoryRow) => (row.sales.length ? `${row.sales[0].elapsed}日` : "");
const matchElapsedText = createCustomFilterFn<HistoryRow>(elapsedDays);
const elapsedFilter: typeof matchElapsedText = (row, id, value, meta) => {
	const query = normalizeQuery(value);
	return /^\d+日$/.test(query)
		? elapsedDays(row.original) === query
		: matchElapsedText(row, id, value, meta);
};
const moreSales = (count: number) => `ほか${count - 1}件`;

function saleSearch({ sales }: HistoryRow) {
	if (sales.length < 2) return sales[0]?.name ?? "";
	return sales
		.map((sale, index) =>
			index ? `${saleDate(sale)} ${sale.name}` : `${sale.name}\n${moreSales(sales.length)}`,
		)
		.join("\n");
}

function SaleLinks({ sales }: { sales: HistoryRow["sales"] }) {
	const [open, setOpen] = useState(false);
	if (!sales.length) return null;
	const link = (sale: HistoryRow["sales"][number]) => (
		<NoticeLink url={sale.url} label={sale.name} />
	);
	return (
		<>
			{link(sales[0])}
			{sales.length > 1 && (
				<details onToggle={(event) => setOpen(event.currentTarget.open)}>
					<summary className="cursor-pointer text-sm">{moreSales(sales.length)}</summary>
					<div className="max-h-64 overflow-y-auto text-sm">
						{open &&
							sales.slice(1).map((sale) => (
								<div key={`${sale.url}:${sale.name}`}>
									{saleDate(sale)} {link(sale)}
								</div>
							))}
					</div>
				</details>
			)}
		</>
	);
}

const historyColumns: WikiTableColumnDef<HistoryRow>[] = [
	{
		accessorKey: "rarity",
		header: "☆",
		meta: { width: "64px" },
		...textCell<HistoryRow>((row) => `☆${row.rarity}`),
	},
	{
		accessorKey: "page",
		header: "名前",
		meta: { width: "210px" },
		cell: ({ row }) => <PackItem name={row.original.page} />,
	},
	{
		id: "release",
		header: "実装日",
		meta: { width: "112px" },
		accessorFn: (row) => row.release || undefined,
		sortUndefined: "last",
	},
	{
		id: "first",
		header: "初販売日",
		meta: { width: "116px" },
		accessorFn: (row) => row.sales[0]?.date,
		sortUndefined: "last",
		...textCell<HistoryRow>(firstSale),
	},
	{
		id: "elapsed",
		header: "初販売まで",
		meta: { width: "122px" },
		accessorFn: (row) => row.sales[0]?.elapsed,
		sortUndefined: "last",
		cell: ({ row }) => elapsedDays(row.original),
		filterFn: elapsedFilter,
	},
	{
		id: "sales",
		header: "販売パック",
		meta: { width: "260px" },
		accessorFn: (row) =>
			row.sales.length ? row.sales.map((sale) => sale.name).join("\n") : undefined,
		sortUndefined: "last",
		filterFn: createCustomFilterFn<HistoryRow>(saleSearch),
		cell: ({ row }) => <SaleLinks sales={row.original.sales} />,
	},
];

const contents = [
	{ id: "paid-packs", name: "パック一覧" },
	{ id: "paid-packs-ranking", name: "アイテム単価ランキング" },
	{ id: "paid-packs-forecast", name: "販売頻度・次回予想" },
	{ id: "paid-packs-friends", name: "フレンズのパック販売実績" },
	{ id: "paid-packs-photos", name: "フォトのパック販売実績" },
];

function DeferredTable({ children }: { children: ReactNode }) {
	const ref = useRef<HTMLDivElement>(null);
	const [visible, setVisible] = useState(false);

	useEffect(() => {
		if (visible || !ref.current) return;
		// スクロール中に通過する表を展開すると、移動先の見出しがずれる。
		let timer: number;
		const schedule = () => {
			window.clearTimeout(timer);
			timer = window.setTimeout(() => setVisible(true), 100);
		};
		const cancel = () => {
			window.clearTimeout(timer);
			window.removeEventListener("scroll", schedule);
		};
		const observer = new IntersectionObserver(
			(entries) => {
				if (entries.at(-1)?.isIntersecting) {
					window.addEventListener("scroll", schedule);
					schedule();
				} else {
					cancel();
				}
			},
			{ rootMargin: "0px 0px 400px" },
		);
		observer.observe(ref.current);
		return () => {
			observer.disconnect();
			cancel();
		};
	}, [visible]);

	return visible ? (
		children
	) : (
		<div ref={ref} className="min-h-screen">
			<button type="button" onClick={() => setVisible(true)}>
				表を表示
			</button>
		</div>
	);
}

export default function PaidPacks({ packs, portraits }: { packs: Pack[]; portraits: Portraits }) {
	const history = useMemo(() => saleHistory(packs, portraits), [packs, portraits]);
	return (
		<PortraitContext.Provider value={portraits}>
			<p className="mb-4 text-sm">
				原則として、アプリペイではなくゲーム内で購入した場合の内容を掲載しています。
				お知らせから機械的に収集した情報のため、抜け漏れがある可能性があります。
			</p>
			<TableOfContents contents={contents} />
			<section className="mb-8">
				<Heading level={1} id={contents[0].id} title={contents[0].name} />
				<Table data={packs} columns={columns} tableId="paid-packs" />
			</section>
			<section className="mb-8">
				<Heading level={1} id={contents[1].id} title={contents[1].name} />
				<DeferredTable>
					<ItemRankings packs={packs} />
				</DeferredTable>
			</section>
			<section className="mb-8">
				<Heading level={1} id={contents[2].id} title={contents[2].name} />
				<DeferredTable>
					<Forecasts packs={packs} />
				</DeferredTable>
			</section>
			{(["フレンズ", "フォト"] as const).map((kind, index) => {
				const rows = history.get(kind) ?? [];
				const sold = rows.filter((row) => row.status === "あり").length;
				const { id, name } = contents[index + 3];
				return (
					<section key={id} className="mb-8">
						<Heading level={1} id={id} title={name} />
						<p className="font-semibold">
							販売あり：{sold}　販売なし：{rows.length - sold}　合計：{rows.length}
						</p>
						<DeferredTable>
							{kind === "フレンズ" && <FirstSaleChart rows={rows} />}
							<Table
								data={rows}
								columns={historyColumns}
								tableId={id}
								initialSorting={[{ id: "release", desc: true }]}
							/>
						</DeferredTable>
					</section>
				);
			})}
		</PortraitContext.Provider>
	);
}
