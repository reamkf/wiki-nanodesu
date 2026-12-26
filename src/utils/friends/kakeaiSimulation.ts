import {
	forceCenter,
	forceCollide,
	forceLink,
	forceManyBody,
	forceSimulation,
	forceX,
	forceY,
} from "d3-force";
import type { FriendLink, FriendNode } from "@/types/friends-kakeai-graph";

export function kakeaiSimulation(nodes: FriendNode[], links: FriendLink[]) {
	// 所属グループは移動しても変わらないため、引力を適用する組を先に決める。
	const pairs: [FriendNode, FriendNode][] = [];
	for (let i = 0; i < nodes.length; i++) {
		const a = nodes[i];
		for (let j = i + 1; j < nodes.length; j++) {
			const b = nodes[j];
			if ((a.group ?? 0) === (b.group ?? 0) || a.groups.some((id) => b.groups.includes(id))) {
				pairs.push([a, b]);
			}
		}
	}

	function attractGroups() {
		for (const [a, b] of pairs) {
			if (a.x == null || a.y == null || b.x == null || b.y == null) continue;
			const dx = b.x - a.x;
			const dy = b.y - a.y;
			const distance = Math.sqrt(dx * dx + dy * dy);
			if (!distance) continue;
			const scale = 0.05 / distance;
			a.x += dx * scale;
			a.y += dy * scale;
			b.x -= dx * scale;
			b.y -= dy * scale;
		}
	}

	return forceSimulation(nodes)
		.stop()
		.force(
			"link",
			forceLink<FriendNode, FriendLink>(links)
				.id((node) => node.id)
				.distance(100),
		)
		.force("charge", forceManyBody().strength(-1000))
		.force("center", forceCenter())
		.force("collision", forceCollide().radius(25))
		.force("x", forceX().strength(0.1))
		.force("y", forceY().strength(0.1))
		.force("groups", attractGroups);
}
