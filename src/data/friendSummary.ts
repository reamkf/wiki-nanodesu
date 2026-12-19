import type { FriendSummary, FriendsDataRow } from "@/types/friends";

// 同じフレンズを参照する複数の行で、RSCに渡すオブジェクトを共有する。
const summaries = new WeakMap<FriendsDataRow, FriendSummary>();

export function friendSummary(friend: FriendsDataRow): FriendSummary {
	const cached = summaries.get(friend);
	if (cached) return cached;
	const { id, name, secondName, iconUrl, attribute, listIndex, miracleRequiredMp } = friend;
	const summary = { id, name, secondName, iconUrl, attribute, listIndex, miracleRequiredMp };
	summaries.set(friend, summary);
	return summary;
}
