import { SeesaaWikiImage } from "@/components/seesaawiki/SeesaaWikiImage";
import { FriendsDataRow } from "@/types/friends";

interface FriendsIconProps {
	friendsData: Pick<FriendsDataRow, "iconUrl" | "name">;
	size: number;
}

export default function FriendsIcon({ friendsData, size }: FriendsIconProps) {
	return (
		<SeesaaWikiImage
			src={friendsData.iconUrl}
			alt={friendsData.name}
			width={size}
			height={size}
			referrerPolicy="no-referrer"
		/>
	);
}
