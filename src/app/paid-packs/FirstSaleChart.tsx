import { useMemo, useState } from "react";
import type { HistoryRow } from "./analysis";

const baseline = 288;
const unsold = 314;

function chartData(rows: HistoryRow[]) {
	const ordered = rows
		.filter((row) => row.release)
		.sort((a, b) => a.release.localeCompare(b.release));
	const maxDays = ordered.reduce((max, row) => Math.max(max, row.sales[0]?.elapsed ?? 0), 0);
	const step = Math.max(100, Math.ceil(maxDays / 600) * 100);
	const years: { year: string; start: number; count: number }[] = [];
	const points = ordered.map(({ release, page, sales }, index) => {
		const year = release.slice(0, 4);
		const last = years.at(-1);
		if (last?.year === year) last.count++;
		else years.push({ year, start: index, count: 1 });
		const sale = sales[0];
		const x = (index + 0.5) / ordered.length;
		const y = sale ? baseline - (sale.elapsed / step) * 42 : unsold;
		return { page, release, sale, x, y };
	});
	return { points, years, step };
}

export function FirstSaleChart({ rows }: { rows: HistoryRow[] }) {
	const { points, years, step } = useMemo(() => chartData(rows), [rows]);
	const [pinned, setPinned] = useState<number | null>(null);
	const [hovered, setHovered] = useState<number | null>(null);
	const index = hovered ?? pinned;
	function nearestPoint(event: React.MouseEvent<HTMLButtonElement>, radius: number) {
		const { left, top, width } = event.currentTarget.getBoundingClientRect();
		const x = event.clientX - left;
		const y = event.clientY - top;
		const start = Math.max(0, Math.floor(((x - radius) * points.length) / width));
		const end = Math.min(points.length, Math.ceil(((x + radius) * points.length) / width));
		let best = radius ** 2;
		let target: number | null = null;
		for (let i = start; i < end; i++) {
			const distance = (x - points[i].x * width) ** 2 + (y - points[i].y) ** 2;
			if (distance < best) {
				best = distance;
				target = i;
			}
		}
		return target;
	}
	const selected = index === null ? undefined : points[index];
	const first = selected?.sale;
	if (!points.length) return null;
	const group = first
		? points.filter(({ sale }) => sale?.date === first.date && sale.name === first.name)
		: [];
	return (
		<figure className="my-4 max-w-4xl rounded-lg border border-slate-200 p-3 text-sm">
			<figcaption className="font-semibold">実装から初販売までの日数</figcaption>
			<div className="relative overflow-x-auto">
				<button
					type="button"
					className="relative ml-12 block w-[820px] cursor-crosshair whitespace-nowrap focus-visible:-outline-offset-2"
					aria-label="実装順と初販売までの日数の散布図。左右キーでフレンズを選択、Escで選択解除"
					onKeyDown={(event) => {
						if (event.key === "Escape") {
							setHovered(null);
							setPinned(null);
						}
						if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
						event.preventDefault();
						const next =
							event.key === "ArrowRight"
								? Math.min((index ?? -1) + 1, points.length - 1)
								: Math.max((index ?? points.length) - 1, 0);
						setHovered(null);
						setPinned(next);
						const plot = event.currentTarget;
						const panel = plot.parentElement;
						if (!panel) return;
						const x = plot.offsetLeft + points[next].x * plot.clientWidth;
						if (
							x < panel.scrollLeft + 8 ||
							x > panel.scrollLeft + panel.clientWidth - 8
						)
							panel.scrollLeft = x - panel.clientWidth / 2;
					}}
					onPointerMove={(event) => {
						if (event.pointerType === "mouse") setHovered(nearestPoint(event, 9));
					}}
					onPointerLeave={() => setHovered(null)}
					onClick={(event) => {
						setHovered(null);
						setPinned(
							event.detail === 0
								? pinned === null
									? 0
									: null
								: nearestPoint(event, 24),
						);
					}}
				>
					{Array.from({ length: 7 }, (_, i) => (
						<span
							key={i}
							className="absolute right-full mr-2 -translate-y-1/2 text-xs text-slate-600"
							style={{ top: baseline - i * 42 }}
						>
							{i * step}日
						</span>
					))}
					<span
						className="absolute right-full mr-2 -translate-y-1/2 text-xs whitespace-nowrap text-orange-800"
						style={{ top: unsold }}
					>
						未販売
					</span>
					<svg aria-hidden="true" className="block h-[330px] w-full">
						{years.map(({ year, start, count }, i) => (
							<g key={year}>
								<rect
									x={`${(100 * start) / points.length}%`}
									width={`${(100 * count) / points.length}%`}
									height="296"
									fill={i % 2 ? "#edf3f8" : "#f8fafc"}
								/>
								<text
									x={`${(100 * (start + count / 2)) / points.length}%`}
									y="18"
									textAnchor="middle"
									className="fill-slate-600 text-xs"
								>
									{year}
								</text>
							</g>
						))}
						{Array.from({ length: 7 }, (_, i) => (
							<line
								key={i}
								x2="100%"
								y1={baseline - i * 42}
								y2={baseline - i * 42}
								className="stroke-slate-300"
							/>
						))}
						<rect y={unsold - 11} width="100%" height="22" className="fill-orange-50" />
						<g opacity={first ? 0.3 : 1}>
							{points.map(({ page, x, y, sale }) =>
								sale ? (
									<circle
										key={page}
										cx={`${100 * x}%`}
										cy={y}
										r="3"
										className="fill-sky-700/80"
									/>
								) : (
									<line
										key={page}
										x1={`${100 * x}%`}
										x2={`${100 * x}%`}
										y1={y - 6}
										y2={y + 6}
										className="stroke-orange-700"
									/>
								),
							)}
						</g>
						{group.map(({ page, x, y }) => (
							<circle
								key={page}
								cx={`${100 * x}%`}
								cy={y}
								r="4"
								className="fill-sky-800"
							/>
						))}
						{selected && (
							<circle
								cx={`${100 * selected.x}%`}
								cy={selected.y}
								r="6"
								className="fill-white stroke-rose-700 stroke-2"
							/>
						)}
					</svg>
				</button>
			</div>
			<p aria-live="polite" className="min-h-16 text-slate-700 sm:min-h-10">
				{selected && (
					<>
						<strong>{selected.page}</strong>（{selected.release}実装）{" "}
						{first
							? `${first.elapsed}日後・${first.date}${first.announcement ? "（告知日）" : ""}　${first.name}（初販売${group.length}人）`
							: "未販売"}
					</>
				)}
			</p>
		</figure>
	);
}
