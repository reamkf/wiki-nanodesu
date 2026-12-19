import {
	AbnormalStatusEffect,
	RawAbnormalStatusCSV,
	RAW_ABNORMAL_STATUS_CSV_HEADERS,
	AbnormalStatusWithFriend,
	AbnormalStatusType,
} from "@/types/abnormalStatus";
import { getFriendsDataMap } from "@/data/friendsData";
import { friendSummary } from "./friendSummary";
import { getPhotoDataMap } from "@/data/photoData";
import { readCsv } from "../utils/readCsv";

// キャッシュ用の変数
let abnormalStatusDataCache: AbnormalStatusEffect[] | null = null;
let abnormalStatusWithFriendsCache: AbnormalStatusWithFriend[] | null = null;
let abnormalStatusTypesCache: string[] | null = null;

function formatNoteWithRequiredMp(
	note: string,
	skillType: string,
	abnormalStatus: string,
	requiredMp: number | null,
): string {
	const shouldAddRequiredMp =
		skillType === "けものミラクル" ||
		abnormalStatus === "MP増加" ||
		abnormalStatus === "毎ターンMP増加";
	if (!shouldAddRequiredMp) {
		return note;
	}

	const mpText = requiredMp !== null ? String(requiredMp) : "";
	const header = `必要MP${mpText}`;

	const filteredParts = note
		.split("~~")
		.map((part) => part.trim())
		.filter((part) => part !== "" && !/^必要MP\s*[0-9]+$/.test(part));

	const body = filteredParts.join("~~");
	if (body === "") {
		return `${header}\n`;
	}

	return `${header}\n${body}`;
}

/**
 * 状態異常データのCSVデータを取得する
 */
async function getAbnormalStatusData(): Promise<AbnormalStatusEffect[]> {
	// キャッシュがあればそれを返す
	if (abnormalStatusDataCache) {
		return abnormalStatusDataCache;
	}

	return readCsv<RawAbnormalStatusCSV, AbnormalStatusEffect>(
		"状態異常スキル一覧.csv",
		{
			transformHeader: (header: string, index?: number) => {
				if (RAW_ABNORMAL_STATUS_CSV_HEADERS.some((knownHeader) => knownHeader === header)) {
					return header;
				}
				console.warn(`Unknown header at index ${index}: ${header}`);
				return `__ignored_${index !== undefined ? index : "unknown"}`;
			},
		},
		async (data: RawAbnormalStatusCSV[]) => {
			const validData: AbnormalStatusEffect[] = [];
			for (const row of data) {
				const friendsIdOrPhotoName = String(row["フレンズID/フォト名"] || "");
				const abnormalStatus = String(row["状態異常"] || "");
				const skillType = String(row["わざ種別"] || "");
				if (
					!friendsIdOrPhotoName ||
					friendsIdOrPhotoName.trim() === "" ||
					!abnormalStatus ||
					abnormalStatus.trim() === ""
				)
					continue;

				// SAFETY: CSVの効果種別はAbnormalStatusEffectの定義に従うデータとして扱う。
				validData.push({
					friendsIdOrPhotoName,
					skillType,
					abnormalStatus,
					effectType: String(row["効果種別"] || ""),
					power: String(row["威力"] || ""),
					target: String(row["対象"] || ""),
					condition: String(row["条件"] || ""),
					effectTurn: String(row["効果ターン"] || ""),
					activationRate: String(row["発動率"] || ""),
					activationCount: String(row["発動回数"] || ""),
					note: String(row["備考"] || ""),
				} as AbnormalStatusEffect);
			}

			abnormalStatusDataCache = validData;
			return validData;
		},
	);
}

/**
 * 状態異常の種類のリストを取得する
 */
export async function getAbnormalStatusTypes(): Promise<AbnormalStatusType[]> {
	// キャッシュがあればそれを返す
	if (abnormalStatusTypesCache) {
		return abnormalStatusTypesCache;
	}

	const abnormalStatusData = await getAbnormalStatusData();

	// 状態異常の種類を重複なしで取得
	const typesSet = new Set<string>();
	for (const status of abnormalStatusData) {
		if (status.abnormalStatus && status.abnormalStatus.trim() !== "") {
			typesSet.add(status.abnormalStatus);
		}
	}
	const types = Array.from(typesSet).sort();

	// キャッシュを更新
	abnormalStatusTypesCache = types;

	return types;
}

/**
 * 状態異常データとフレンズ/フォトデータを結合したデータを取得する
 */
export async function getAbnormalStatusWithFriendsAndPhotos(): Promise<AbnormalStatusWithFriend[]> {
	// キャッシュがあればそれを返す
	if (abnormalStatusWithFriendsCache) {
		return abnormalStatusWithFriendsCache;
	}

	try {
		const [abnormalStatusData, friendsDataMap, photoDataMap] = await Promise.all([
			getAbnormalStatusData(),
			getFriendsDataMap(),
			getPhotoDataMap(),
		]);

		// 状態異常データとフレンズ/フォトデータを結合
		const enrichedData = abnormalStatusData.map((status) => {
			const identifier = status.friendsIdOrPhotoName;
			const friendsDataRow = friendsDataMap.get(identifier);
			const photoDataRow = !friendsDataRow ? photoDataMap.get(identifier) : undefined;
			const isPhoto =
				(!friendsDataRow && !!photoDataRow) || identifier.includes("フォト") || false;

			return {
				...status,
				note: formatNoteWithRequiredMp(
					status.note,
					status.skillType,
					status.abnormalStatus,
					friendsDataRow?.miracleRequiredMp || null,
				),
				friendsDataRow: friendsDataRow && friendSummary(friendsDataRow),
				photoDataRow,
				isPhoto: isPhoto,
			};
		});

		// フレンズとフォトでソート
		const sortedData = [...enrichedData].sort((a, b) => {
			// まずフレンズを先にし、フォトを後ろにする
			if (a.isPhoto !== b.isPhoto) {
				return a.isPhoto ? 1 : -1;
			}

			// フレンズ同士の場合はlistIndexの降順でソート
			if (!a.isPhoto && !b.isPhoto) {
				const indexA = a.friendsDataRow?.listIndex ?? 0;
				const indexB = b.friendsDataRow?.listIndex ?? 0;
				return indexB - indexA; // 降順ソート
			}

			// フォト同士の場合は名前順でソート
			return a.friendsIdOrPhotoName.localeCompare(b.friendsIdOrPhotoName);
		});

		// キャッシュを更新
		abnormalStatusWithFriendsCache = sortedData;

		return sortedData;
	} catch (error) {
		console.error("Error in getAbnormalStatusWithFriendsAndPhotos:", error);
		return [];
	}
}
