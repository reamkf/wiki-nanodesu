import { expect, test } from "bun:test";
import { collectOffers, forecastSales, joinExchanges, rankOffers, saleHistory } from "../analysis";

const pack = {
	パック名: "育成パック",
	価格: "1,000円",
	販売期間: "2026年12月1日",
	購入条件候補: "",
	購入可能回数: "おひとり様1個まで",
	お知らせURL: "",
	付属アイテム: "キラキラ（有償）×66個\nキラキラ(無償)×34\n四神玉×３",
};

test("同じ告知でも該当する交換券を含むパックにだけ交換対象を付ける", () => {
	const row = { ...pack, slug: "a", お知らせタイトル: "販売", お知らせ日: "2026年12月1日" };
	const ticket = { slug: "a", 交換券: "フォト交換券", 交換対象: "雨" };
	const result = joinExchanges(
		[row, { ...row, 付属アイテム: "フォト交換券×1" }],
		[ticket, { ...ticket, slug: "b", 交換対象: "雪" }],
	);
	expect(result.map((p) => p.exchanges.map((e) => e.交換対象))).toEqual([[], ["雨"]]);
});

test("販売期間が空欄のパックは告知日で販売履歴に載せる", () => {
	const rows = joinExchanges(
		[
			{
				...pack,
				slug: "a",
				販売期間: null,
				お知らせタイトル: "販売",
				お知らせ日: "2025年3月6日",
				付属アイテム: "しょうたい券×1",
			},
		],
		[{ slug: "a", 交換券: "しょうたい券", 交換対象: "カバ" }],
	);
	const history = saleHistory(rows, {
		カバ: { page: "カバ", icon: "", kind: "フレンズ", rarity: 4, release: "2019/09/24" },
	});
	expect(history.get("フレンズ")?.[0].sales[0]).toMatchObject({
		date: "2025/03/06",
		announcement: true,
	});
});

test("販売開始日が実装より早いときは実装日以降の告知だけを直接付属フォトの履歴に含める", () => {
	const sale = {
		...pack,
		販売期間: "2024年3月1日",
		付属アイテム: "晴れ×1",
		exchanges: [],
		お知らせ日: "2024年3月6日",
		お知らせURL: "https://example.com/photo",
	};
	const history = saleHistory([sale, { ...sale, お知らせ日: "2024年3月4日" }], {
		晴れ: { page: "晴れ", icon: "", kind: "フォト", rarity: 4, release: "2024/03/05" },
	});
	expect(history.get("フォト")?.[0].sales).toEqual([
		{
			name: sale.パック名,
			date: "2024/03/06",
			elapsed: 1,
			announcement: true,
			url: sale.お知らせURL,
		},
	]);
});

test("直接入手と交換対象を販売日順に集計し、同じパック内の重複とぬいぐるみを除く", () => {
	const sale = {
		...pack,
		お知らせ日: "2024年03月01日",
		販売期間: "2024年3月1日",
		お知らせURL: "https://example.com/first",
		付属アイテム: "雨×1\nトラのぬいぐるみ×1",
		exchanges: [{ 交換対象: "ネコ（2枚）\n雨" }],
	};
	const common = { icon: "", rarity: 4, release: "2024/02/28", kind: "フレンズ" as const };
	const result = saleHistory(
		[{ ...sale, 販売期間: "2024年4月1日", お知らせURL: "https://example.com/second" }, sale],
		{
			ネコ: { ...common, page: "ネコ" },
			トラ: { ...common, page: "トラ" },
			雨: { ...common, kind: "フォト", page: "雨", release: "2024/03/01" },
			雪: { ...common, kind: "フォト", page: "雪", paidPhoto: true },
		},
	);
	expect(result.get("フレンズ")?.[0].sales[0]).toMatchObject({
		elapsed: 2,
		url: sale.お知らせURL,
	});
	expect(result.get("フレンズ")?.[1].status).toBe("なし");
	expect(result.get("フォト")?.[0].sales.map((s) => s.elapsed)).toEqual([0, 31]);
	expect(result.get("フォト")?.[1]).toMatchObject({ status: "あり", sales: [] });
});

test("価格不明の販売はランキングに含めない", () => {
	const rows = joinExchanges(
		[null, "490円"].map((価格, index) => ({
			...pack,
			パック名: `パック${index}`,
			価格,
			slug: null,
			お知らせタイトル: null,
			お知らせ日: "",
		})),
		[],
	);
	const ranking = rankOffers(collectOffers(rows).get("キラキラ")!);
	expect(ranking.map((row) => row.price)).toEqual([490]);
});

test("有償・無償を合算し、無料とストア限定を除いて数量÷価格の降順に同率順位を付ける", () => {
	const offers = collectOffers([
		{ ...pack, 販売期間: "2025年1月1日" },
		pack,
		{ ...pack, 価格: "0円" },
		{ ...pack, 価格: "10円", 購入条件候補: "アプリペイ公式ストア限定" },
		{ ...pack, 価格: "500円", 付属アイテム: "キラキラ(有償) 50個" },
		{ ...pack, 価格: "2,000円" },
	]);
	const ranking = rankOffers(offers.get("キラキラ")!);
	expect(ranking.map((r) => [r.rank, r.amount, r.rate])).toEqual([
		[1, 100, 0.1],
		[1, 50, 0.1],
		[3, 100, 0.05],
	]);
	expect(ranking[0].period).toBe(pack.販売期間);
	expect(rankOffers(offers.get("四神玉")!)[0].amount).toBe(3);
});

test("全角と半角の数字が混在しても同じ販売内容は最新の1件だけ残す", () => {
	const sale = {
		...pack,
		パック名: "すぺしゃる！輝きの欠片フォト☆4パック",
		価格: "1,500円",
		付属アイテム: "輝きの欠片フォト☆４×4",
	};
	const offers = collectOffers([
		sale,
		{
			...sale,
			パック名: "すぺしゃる！輝きの欠片フォト☆４パック",
			価格: "1500円",
			販売期間: "2025年1月14日",
		},
	]);
	expect(rankOffers(offers.get("輝きの欠片フォト☆4")!).map((r) => r.period)).toEqual([
		sale.販売期間,
	]);
});

test("月ごとの日数や曜日で間隔がずれても毎月の販売日を予想する", () => {
	const sales = [2, 8, 3, 9, 5, 3].map((d, i) => ({
		...pack,
		パック名: "フレンズおめかしパック",
		販売期間: `2026年${7 + i}月${d}日`,
	}));
	expect(forecastSales(sales, Date.UTC(2026, 11, 19))[0]).toMatchObject({
		frequency: "毎月4日頃",
		next: "2027/01/04（16日後）",
	});
});

test("月替わりの商品名をまとめ、年をまたいで翌月初を予想する", () => {
	const monthly = [12, 10, 11, 9].map((month) => ({
		...pack,
		パック名: `${month}月フォト交換券パック`,
		お知らせURL: `https://example.com/${month}`,
		販売期間: `2026年${month}月1日`,
		購入可能回数: "月1個まで",
	}));
	expect(forecastSales(monthly, Date.UTC(2026, 11, 20))[0]).toMatchObject({
		latest: "2026/12/01（19日前）",
		url: "https://example.com/12",
		next: "2027/01/01（12日後）",
	});
});

test("販売間隔の3分の2が中央値の±25%に収まらない商品は予想しない", () => {
	const sales = [1, 2, 9, 25].map((d) => ({ ...pack, 販売期間: `2026年12月${d}日` }));
	expect(forecastSales(sales, Date.UTC(2026, 11, 26))).toEqual([]);
});

test("同日の重複を除き、販売間隔の中央値で予想し、長期休止した商品は除外する", () => {
	const sales = [1, 8, 15, 15, 25].map((d) => ({ ...pack, 販売期間: `2026年12月${d}日` }));
	expect(forecastSales(sales, Date.UTC(2026, 11, 26))[0]).toMatchObject({
		count: 4,
		next: "2027/01/01（6日後）",
	});
	expect(forecastSales(sales, Date.UTC(2026, 11, 31, 15))[0].next).toBe("2027/01/01（今日）");
	expect(forecastSales(sales, Date.UTC(2027, 0, 10))).toEqual([]);
});
