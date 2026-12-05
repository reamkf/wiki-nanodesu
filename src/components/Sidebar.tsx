import { SidebarClient } from "./Sidebar.client";
import { getFriendsData } from "@/data/friendsData";
import { FriendsDataRow } from "@/types/friends";
import { getPhotoData } from "@/data/photoData";
import { getWikiNanodaPageUrl } from "@/utils/wikiNanodaUrl";
import { getCurrentSeasonCount, getDojoSeasonPageNames, getLionDojoSeasonPageNames } from "@/utils/dojoSeason";
import { toHiragana } from "@/utils/kanjiToHiragana";

export interface SidebarLinkItem {
	href: string;
	text: string;
	searchOnly?: boolean;
	/** 検索用：漢字をひらがなに変換した読み仮名（漢字の読みでもヒットするように） */
	textHiragana?: string;
}

export async function Sidebar() {
	const [friendsData, photoData] = await Promise.all([getFriendsData(), getPhotoData()]);

	const friendsPageNameList: string[] = friendsData
		.sort((a, b) => a.name.localeCompare(b.name))
		.map((friend: FriendsDataRow) => friend.id);

	const photoPageNameList: string[] = photoData
		.filter((photo) => !photo.isWildPhoto)
		.map((photo) => photo.name)
		.sort((a, b) => a.localeCompare(b));
	// .concat(
	// 	friendsData
	// 		.filter(friend => !isHc(friend))
	// 		.map((friend) => (friend.secondName ? `【${friend.secondName}】${friend.name}` : friend.name) + '(フォト)')
	// ).sort((a, b) => a.replace(/^【.*】/, '').localeCompare(b.replace(/^【.*】/, '')));

	const sideBarLinksNanodesuBase: { href: string; text: string }[] = [
		{
			href: "/abnormal-status-skills",
			text: "状態異常スキル一覧",
		},
		{
			href: "/friends-skills",
			text: "スキル別フレンズ一覧",
		},
		{
			href: "/friends-status",
			text: "フレンズステータスランキング",
		},
		{
			href: "/friends-kakeai-graph",
			text: "フレンズ掛け合いグラフ",
		},
		{
			href: "/photo-damage-ranking",
			text: "フォト火力ランキング",
		},
		{
			href: "/nanairo-skills",
			text: "なないろとくせい一覧",
		},
		{
			href: "/event-list",
			text: "イベント一覧",
		},
	];

	const dojoSeasonPages = getDojoSeasonPageNames(getCurrentSeasonCount());
	const lionDojoSeasonPages = getLionDojoSeasonPageNames();
	const pastDojoSeasonPageSet = new Set([...dojoSeasonPages.slice(1), ...lionDojoSeasonPages.slice(1)]);
	const sideBarPagesNanoda = [
		"初心者指南",
		"Ｑ＆Ａ",
		"リセマラ情報",
		"課金ガイド",
		"フォト交換券パックおすすめフォト",
		"用語集",
		"称号一覧",
		"シールコレクション",
		"探検隊Lvとスタミナ",
		"わいわいツリーハウス",
		"フレンズおてつだい機能",
		"ピクニック",
		"家具",
		"シーサーバル道場・概要",
		"シーサーバル道場・基本戦術",
		dojoSeasonPages[0],
		"じょーとー獅子道場・概要",
		lionDojoSeasonPages[0],
		...dojoSeasonPages.slice(1),
		...lionDojoSeasonPages.slice(1),
		"ちからくらべ",
		"とくべつくんれん",
		"むちゃ攻略",
		"すぺしゃるクエスト",
		"バトルの基本知識",
		"状態異常",
		"地形",
		"隊長スキル",
		"TIPS",
		"パーティ編成考察",
		"フレンズ一覧",
		"ファニー（赤）属性フレンズ",
		"フレンドリー（緑）属性フレンズ",
		"リラックス（青）属性フレンズ",
		"ラブリー（桃）属性フレンズ",
		"アクティブ（黄緑）属性フレンズ",
		"マイペース（水）属性フレンズ",
		"フレンズオーダー一覧表",
		"フレンズ上方修正一覧",
		"フレンズ掛け合い一覧",
		"フレンズCV一覧",
		"フレンズセリフ集",
		"フレンズ衣装一覧",
		"おしゃれアクセ",
		"けものミラクル一覧表",
		"フォト一覧",
		"動物フォト一覧",
		"効果別フォト早見表",
		"フレンズ成長",
		"フォト強化",
		"成長素材入手先",
		"探検！迷宮ゾーン",
		"なかよしボーナス",
		"体力測定 ホッキョクグマ編",
		"イベント攻略",
		"成長クエスト",
		"フレンズストーリー",
		"ショップ",
		"過去の交換所",
		"期間限定○月しょうたい",
		"おしゃれメダル交換所",
		"リウキウおしゃれメダル交換所",
		"ちゅーばーのあかし交換所",
		"インテリアメダル交換所",
		"キラキラ交換所",
		"スターグラス交換所",
		"なないろのスターグラス交換所",
		"ラッキーメダル交換所",
		"くんれんショップ",
		"期間限定しょうたい",
		"期間限定しょうたい一覧(2021)",
		"期間限定しょうたい一覧(2020)",
		"週末すぺしゃるぴっくあっぷ",
		"すごい!!すぺしゃる10回しょうたい",
		"インテリア便",
		"キラキラ便",
		"しょうたい（ガチャ）",
		"ミッション",
		"期間限定ミッション一覧(2024)",
		"期間限定ミッション一覧(2023)",
		"期間限定ミッション一覧(2021)",
		"期間限定ミッション一覧(2020)",
		"期間限定ミッション一覧(2019)",
		"小ネタ",
		"公式動画",
		"公式お知らせあーかいぶ",
		"不具合情報一覧",
		"Wiki編集連絡用ページ",
		"Wiki編集練習用ページ",
		"仮置き場",
		"レガシー置き場",
		"てんぷら置き場",
		"未記入情報一覧",
		"情報提供場",
	];

	const sideBarLinksNanodaBase: { href: string; text: string }[] = sideBarPagesNanoda.map(
		(page) => ({
			href: getWikiNanodaPageUrl(page),
			text: page,
			searchOnly: pastDojoSeasonPageSet.has(page),
		}),
	);

	const friendsLinksBase: { href: string; text: string }[] = friendsPageNameList.map((page) => ({
		href: getWikiNanodaPageUrl(page),
		text: page,
	}));

	const photoLinksBase: { href: string; text: string }[] = photoPageNameList.map((name) => ({
		href: getWikiNanodaPageUrl(name),
		text: name,
	}));

	const allTextsToConvert = [
		...sideBarLinksNanodesuBase.map((l) => l.text),
		...sideBarLinksNanodaBase.map((l) => l.text),
		...friendsLinksBase.map((l) => l.text),
		...photoLinksBase.map((l) => l.text),
	];
	const hiraganaResults = await Promise.all(allTextsToConvert.map((t) => toHiragana(t)));

	let idx = 0;
	const sideBarLinksNanodesu: SidebarLinkItem[] = sideBarLinksNanodesuBase.map((link) => ({
		...link,
		textHiragana: hiraganaResults[idx++],
	}));
	const sideBarLinksNanoda: SidebarLinkItem[] = sideBarLinksNanodaBase.map((link) => ({
		...link,
		textHiragana: hiraganaResults[idx++],
	}));
	const friendsLinks: SidebarLinkItem[] = friendsLinksBase.map((link) => ({
		...link,
		textHiragana: hiraganaResults[idx++],
	}));
	const photoLinks: SidebarLinkItem[] = photoLinksBase.map((link) => ({
		...link,
		textHiragana: hiraganaResults[idx++],
	}));

	return (
		<SidebarClient
			sideBarLinksNanodesu={sideBarLinksNanodesu}
			sideBarLinksNanoda={sideBarLinksNanoda}
			friendsLinks={friendsLinks}
			photoLinks={photoLinks}
		/>
	);
}
