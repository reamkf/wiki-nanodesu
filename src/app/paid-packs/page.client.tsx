"use client";

import { SeesaaWikiImage } from "@/components/seesaawiki/SeesaaWikiImage";
import { Table, WikiTableColumnDef } from "@/components/table/Table";
import { createCustomFilterFn } from "@/utils/tableFilters";
import itemIcons from "./item-icons.json";

const icons: Record<string, string> = itemIcons;
type Pack = Record<string, string>;

const purchaseCondition = (pack: Pack) =>
	[pack["購入可能回数"] || "不明", pack["購入条件候補"]].filter(Boolean).join("\n");

const purchaseConditionFilter = createCustomFilterFn<Pack>(purchaseCondition);

const columns: WikiTableColumnDef<Pack>[] = [
	{
		accessorKey: "パック名",
		header: "パック名",
		cell: ({ row }) => {
			const pack = row.original;
			return pack["お知らせURL"] ? (
				<a href={pack["お知らせURL"]} target="_blank" rel="noopener noreferrer" className="text-green-600 underline">
					{pack["パック名"]}
				</a>
			) : pack["パック名"] || "不明";
		},
		meta: { width: "240px" },
	},
	{
		accessorKey: "販売期間",
		header: "販売期間",
		sortFn: (a, b, id) => String(a.getValue(id) || "").localeCompare(String(b.getValue(id) || ""), "ja", { numeric: true }),
		cell: ({ getValue }) => String(getValue() || "不明"),
		meta: { width: "260px" },
	},
	{
		accessorKey: "価格",
		header: "価格",
		sortFn: (a, b, id) => {
			return Number(String(a.getValue(id) || "").replace(/[^\d]/g, "")) - Number(String(b.getValue(id) || "").replace(/[^\d]/g, ""));
		},
		cell: ({ getValue }) => String(getValue() || "不明"),
		meta: { width: "100px" },
	},
	{
		accessorKey: "付属アイテム",
		header: "付属アイテム",
		cell: ({ getValue }) => {
			const items = String(getValue() || "");
			return items ? items.split("\n").map((item, index) => {
				const name = item.split(/[×ｘ]/)[0].trim().normalize("NFKC")
					.replace(/^(キラキラ)(?:\((?:有償|無償)\))?(?:\s+[0-9,]+個?)?$/, "$1");
				const icon = icons[name] || "";
				return (
					<div key={index} className="flex items-center gap-1">
						<SeesaaWikiImage src={icon} alt="" width={32} height={32} className="shrink-0" />
						<span>{item}</span>
					</div>
				);
			}) : "不明";
		},
		meta: { width: "280px" },
	},
	{
		id: "購入条件",
		accessorFn: purchaseCondition,
		header: "購入条件",
		filterFn: purchaseConditionFilter,
		cell: ({ getValue }) => <span className="whitespace-pre-line">{String(getValue())}</span>,
		meta: { width: "260px" },
	},
	{ accessorKey: "要確認", header: "要確認", cell: ({ getValue }) => String(getValue() || "未検証"), meta: { width: "150px" } },
];

export default function PaidPacks({ packs }: { packs: Pack[] }) {
	return (
		<div>
			<p className="mb-4 text-sm">
				お知らせから自動抽出した暫定一覧です。未掲載や誤り、同じ商品の重複があり、空欄は不明を表します。
			</p>
			<div className="max-w-full overflow-x-auto">
				<Table data={packs} columns={columns} tableId="paid-packs" />
			</div>
		</div>
	);
}
