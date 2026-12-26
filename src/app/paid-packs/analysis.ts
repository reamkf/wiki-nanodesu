import type { Exchange, PackRow } from "./page.client";

export type PackSource = Omit<PackRow, "販売期間" | "価格"> & {
	販売期間: string | null;
	価格: string | null;
	slug: string | null;
	お知らせタイトル: string | null;
};
export type ExchangeSource = Exchange & { slug: string };

export function joinExchanges(rows: PackSource[], exchanges: ExchangeSource[]) {
	const byArticle = Map.groupBy(exchanges, (exchange) => exchange.slug);
	return rows.map(({ slug, お知らせタイトル: _title, ...pack }) => {
		const candidates = slug ? byArticle.get(slug) : undefined;
		const items =
			candidates &&
			pack.付属アイテム.split("\n").map((item) => item.split(/[×ｘ]/)[0].trim());
		return {
			...pack,
			販売期間: pack.販売期間 ?? "",
			価格: pack.価格 ?? "",
			exchanges:
				candidates
					?.filter(({ 交換券 }) => items?.includes(交換券))
					.map(({ 交換券, 交換対象 }) => ({ 交換券, 交換対象 })) ?? [],
		};
	});
}

type Sale = Pick<
	PackRow,
	| "パック名"
	| "販売期間"
	| "購入可能回数"
	| "購入条件候補"
	| "価格"
	| "付属アイテム"
	| "お知らせURL"
>;
export type Forecast = {
	name: string;
	frequency: string;
	latest: string;
	url: string;
	next: string;
	count: number;
};
export type Ranking = {
	rank: number;
	name: string;
	amount: number;
	price: number;
	rate: number;
	period: string;
	url: string;
};

const inGame = (pack: Sale) => pack.購入条件候補 !== "アプリペイ公式ストア限定";
const day = 86_400_000;
function dateLabel(time: number, today: number) {
	const date = new Date(time).toISOString().slice(0, 10).replaceAll("-", "/");
	const days = (time - today) / day;
	const relative = days === 0 ? "今日" : `${Math.abs(days)}日${days < 0 ? "前" : "後"}`;
	return `${date}（${relative}）`;
}

function parseDate(text: string) {
	const match = text.match(/^(\d{4})[年/](\d+)[月/](\d+)/);
	return match ? Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : null;
}

const startDate = (pack: Sale) => parseDate(pack.販売期間);

export type Subject = {
	page: string;
	icon: string;
	kind: "フレンズ" | "フォト";
	rarity: number;
	release: string;
	paidPhoto?: boolean;
};

export function itemKey(name: string) {
	return name
		.normalize("NFKC")
		.replace(/\((?:交換券)?\d+枚\)$/, "")
		.replace(/\s*[×x]\s*[\d,.]+(?:個|枚)?\s*(?:\(.*\))?$/, "")
		.replace(/\(楽曲:.*\)$/, "")
		.replace(/^(キラキラ)(?:\((?:有償|無償)\))?(?:\s+[0-9,]+個?)?$/, "$1");
}

type Appearance = {
	name: string;
	url: string;
	date: string;
	elapsed: number;
	announcement: boolean;
};
export type HistoryRow = Subject & { sales: Appearance[]; status: "あり" | "なし" };

export function saleHistory(
	packs: (Pick<
		PackRow,
		"パック名" | "販売期間" | "お知らせ日" | "お知らせURL" | "付属アイテム"
	> & {
		exchanges: { 交換対象: string }[];
	})[],
	subjects: Record<string, Subject>,
) {
	const histories = new Map<string, Appearance[]>();
	for (const pack of packs) {
		const targets = new Set(pack.付属アイテム.split("\n").map(itemKey));
		for (const exchange of pack.exchanges) {
			for (const name of exchange.交換対象.split("\n")) targets.add(itemKey(name));
		}
		const start = parseDate(pack.販売期間);
		for (const key of targets) {
			const subject = subjects[key];
			if (!subject) continue;
			const release = parseDate(subject.release);
			if (release === null) continue;
			// 復帰後限定などの相対期間や、月初補完が実装より早い場合は告知日を区別して表示する。
			const announcement = start === null || start < release;
			const time = announcement ? parseDate(pack.お知らせ日) : start;
			if (time === null || time < release) continue;
			let sales = histories.get(key);
			if (!sales) {
				sales = [];
				histories.set(key, sales);
			}
			sales.push({
				name: pack.パック名,
				url: pack.お知らせURL,
				date: new Date(time).toISOString().slice(0, 10).replaceAll("-", "/"),
				elapsed: (time - release) / day,
				announcement,
			});
		}
	}
	const rows: HistoryRow[] = [];
	for (const [key, subject] of Object.entries(subjects)) {
		const sales = histories.get(key) ?? [];
		sales.sort((a, b) => a.elapsed - b.elapsed);
		rows.push({
			...subject,
			sales,
			status: sales.length || subject.paidPhoto ? "あり" : "なし",
		});
	}
	return Map.groupBy(rows, (row) => row.kind);
}

function median(sorted: number[]) {
	const mid = Math.floor(sorted.length / 2);
	return Math.round((sorted[mid] + sorted[sorted.length - 1 - mid]) / 2);
}

const jstOffset = 9 * 3_600_000;

export function jstMidnight(now: number) {
	return Math.floor((now + jstOffset) / day) * day - jstOffset;
}

export function forecastSales(packs: Sale[], now: number) {
	const today = jstMidnight(now) + jstOffset;
	const groups = new Map<
		string,
		{ name: string; monthly: boolean; dates: Map<number, string> }
	>();
	for (const pack of packs) {
		if (!inGame(pack)) continue;
		const date = startDate(pack);
		if (date === null) continue;
		const monthly = pack.購入可能回数?.includes("月") ?? false;
		const name = monthly ? pack.パック名.replace(/\d+月/, "○月") : pack.パック名;
		const key = `${monthly}:${name.normalize("NFKC")}`;
		let group = groups.get(key);
		if (!group) {
			group = { name, monthly, dates: new Map() };
			groups.set(key, group);
		}
		group.dates.set(date, pack.お知らせURL);
	}
	const results: Forecast[] = [];
	for (const { name, monthly, dates } of groups.values()) {
		if (dates.size < 4) continue;
		const recent = [...dates.keys()].sort((a, b) => b - a).slice(0, 6);
		const latest = recent[0];
		const calendar = recent.map((time) => new Date(time));
		const last = calendar[0];
		const days = calendar.map((date) => date.getUTCDate()).sort((a, b) => a - b);
		const consecutive = calendar.every(
			(date, i) =>
				(last.getUTCFullYear() - date.getUTCFullYear()) * 12 +
					last.getUTCMonth() -
					date.getUTCMonth() ===
				i,
		);
		let frequency: string;
		let next: number;
		if (monthly || (consecutive && days[days.length - 1] - days[0] <= 10)) {
			const targetDay = monthly ? 1 : median(days);
			const predict = (offset: number) => {
				const month = last.getUTCMonth() + offset;
				const end = new Date(Date.UTC(last.getUTCFullYear(), month + 1, 0)).getUTCDate();
				return Date.UTC(last.getUTCFullYear(), month, Math.min(targetDay, end));
			};
			frequency = monthly ? "毎月1日" : `毎月${targetDay}日頃`;
			next = predict(1);
			if (next < today) next = predict(2);
		} else {
			const gaps = recent
				.slice(1)
				.map((date, i) => (recent[i] - date) / day)
				.sort((a, b) => a - b);
			const interval = median(gaps);
			if (
				gaps.filter((gap) => Math.abs(gap - interval) <= interval / 4).length * 3 <
				gaps.length * 2
			)
				continue;
			frequency = `約${interval}日ごと`;
			next = latest + interval * day;
			if (next < today) next += interval * day;
		}
		if (next < today) continue;
		results.push({
			name,
			frequency,
			latest: dateLabel(latest, today),
			url: dates.get(latest)!,
			next: dateLabel(next, today),
			count: dates.size,
		});
	}
	return results.sort((a, b) => a.next.localeCompare(b.next));
}

const commonItems = new Set([
	"キラキラ",
	"輝きの結晶",
	"輝きの欠片",
	"四神玉",
	"麒麟のめぐみ",
	"なないろのたね",
	"輝きの小瓶",
	"輝きの欠片フォト☆4",
	"輝きの欠片フォト☆3",
	"フォト所持枠+1",
	"ジャパまんフォト☆3",
	"ジャパまんフォト☆2",
	"しょうたい券",
	"☆4フレンズしょうたい券",
	"☆4フレンズしょうたいチケット",
	"フレンズおてつだい券",
	"ジャパまん手作りセット",
	"ジャパまん(オール)大",
	"マジカルキャンディ(オール)大",
	"スタミナ20回復ドリンク",
	"虹色のアニマルラムネSR",
	"虹色のアニマルラムネSSR",
	"おもいでの石SR",
	"おもいでの石SSR",
	"ゴールド",
	"おしゃれメダル",
	"くんれんメダル",
	"インテリアメダル",
	"お手入れキット☆3",
	"ルビーチケット",
	"デキールモッカイR",
	"ジャパリパン",
]);

type Offer = { pack: Sale; amount: number; price: number; rate: number };

export function collectOffers(packs: Sale[]) {
	const offers = new Map<string, Map<string, Offer>>();
	for (const name of commonItems) offers.set(name, new Map());
	for (const pack of packs) {
		if (!inGame(pack)) continue;
		const price = Number(pack.価格.replace(/[,円]/g, ""));
		if (!(price > 0)) continue;
		const totals = new Map<string, number>();
		for (const line of pack.付属アイテム.split("\n")) {
			const match = line
				.normalize("NFKC")
				.trim()
				.match(/^(.+?)(?:×|\s+)\s*([\d,.]+)(?:個|枚)?(?:\s*\(.*\))?$/);
			if (!match) continue;
			const name = match[1].trim().replace(/^キラキラ\((?:有償|無償)\)$/, "キラキラ");
			if (!commonItems.has(name)) continue;
			const amount = Number(match[2].replace(/[,.]/g, ""));
			totals.set(name, (totals.get(name) ?? 0) + amount);
		}
		for (const [name, amount] of totals) {
			const items = offers.get(name)!;
			const key = `${pack.パック名.normalize("NFKC")}:${price}:${amount}`;
			const previous = items.get(key);
			if (!previous || (startDate(pack) ?? 0) > (startDate(previous.pack) ?? 0)) {
				items.set(key, { pack, amount, price, rate: amount / price });
			}
		}
	}
	for (const [name, items] of offers) if (!items.size) offers.delete(name);
	return offers;
}

export function rankOffers(items: Map<string, Offer>): Ranking[] {
	const sorted = [...items.values()].sort((a, b) => b.rate - a.rate);
	let rank = 0;
	return sorted.map(({ pack, amount, price, rate }, index) => {
		if (sorted[index - 1]?.rate !== rate) rank = index + 1;
		return {
			rank,
			amount,
			price,
			rate,
			name: pack.パック名,
			period: pack.販売期間,
			url: pack.お知らせURL,
		};
	});
}
