import { generateMetadata } from "../metadata";
import React from "react";
import { getFriendsKakeaiData } from "@/data/friendsKakeaiData";
import { kakeaiSimulation } from "@/utils/friends/kakeaiSimulation";
import FriendsKakeaiGraphPage from "@/app/friends-kakeai-graph/page.client";

export const metadata = generateMetadata({
	title: "フレンズ掛け合いグラフ",
});

export default async function Page() {
	const { nodes, links } = await getFriendsKakeaiData();
	// D3はリンクのIDをノード参照に置き換えるため、描画用のデータと分ける。
	const positions = nodes.map((node) => ({ ...node }));
	const simulation = kakeaiSimulation(
		positions,
		links.map((link) => ({ ...link })),
	);
	while (simulation.alpha() > simulation.alphaMin()) simulation.tick();

	const layout = nodes.map((node, i) => ({
		...node,
		x: Math.round(positions[i].x ?? 0),
		y: Math.round(positions[i].y ?? 0),
	}));
	return <FriendsKakeaiGraphPage initialData={{ nodes: layout, links }} />;
}
