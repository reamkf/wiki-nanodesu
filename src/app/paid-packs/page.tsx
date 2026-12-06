import { generateMetadata } from "../metadata";
import { PageTitle } from "@/components/PageTitle";
import { readCsv } from "@/utils/readCsv";
import PaidPacks from "./page.client";

export const metadata = generateMetadata({ title: "課金パック一覧" });

export default async function PaidPacksPage() {
	const packs = await readCsv<Record<string, string>, Record<string, string>>(
		"課金パック.csv",
		{},
		(rows) => rows,
	);

	return (
		<div>
			<PageTitle title="課金パック一覧" />
			<PaidPacks packs={packs} />
		</div>
	);
}
