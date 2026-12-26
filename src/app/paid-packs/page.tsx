import { generateMetadata } from "../metadata";
import { PageTitle } from "@/components/PageTitle";
import { readCsv } from "@/utils/readCsv";
import { getFriendsData } from "@/data/friendsData";
import { getPhotoData } from "@/data/photoData";
import PaidPacks from "./page.client";
import { joinExchanges, type ExchangeSource, type PackSource, type Subject } from "./analysis";

export const metadata = generateMetadata({ title: "課金パック一覧" });

export default async function PaidPacksPage() {
	const [rows, exchanges, friends, photos] = await Promise.all([
		readCsv<PackSource, PackSource>("課金パック.csv", {}, (data) => data),
		readCsv<ExchangeSource, ExchangeSource>("課金パック交換対象.csv", {}, (data) => data),
		getFriendsData(),
		getPhotoData(),
	]);
	const portraits: Record<string, Subject> = {};
	for (const friend of friends.toSorted((a, b) => a.listIndex - b.listIndex)) {
		if (friend.implementType === "ゲスト専用") continue;
		portraits[friend.id.normalize("NFKC")] = {
			page: friend.id,
			icon: friend.iconUrl,
			release: friend.implementDate,
			kind: "フレンズ",
			rarity: friend.rarity,
		};
	}
	for (const photo of photos) {
		if (photo.isWildPhoto) continue;
		portraits[photo.name.normalize("NFKC")] = {
			page: photo.name,
			icon: photo.iconUrl,
			release: photo.implementDate,
			kind: "フォト",
			rarity: photo.rarity,
			paidPhoto: photo.implementType.includes("課金パック"),
		};
	}
	const packs = joinExchanges(rows, exchanges);

	return (
		<div>
			<PageTitle title="課金パック一覧" />
			<PaidPacks packs={packs} portraits={portraits} />
		</div>
	);
}
