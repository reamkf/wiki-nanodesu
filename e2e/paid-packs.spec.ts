import { expect, test } from "@playwright/test";

for (const via of ["目次", "URLハッシュ"]) {
	test(`${via}からフォトの販売実績へ移動すると表の表示後も見出しが画面上端にある`, async ({
		page,
	}) => {
		if (via === "目次") {
			await page.goto("./paid-packs");
			await page.getByRole("button", { name: "目次" }).first().click();
			await page.getByRole("dialog").getByText("フォトのパック販売実績").click();
		} else {
			await page.goto("./paid-packs#paid-packs-photos");
		}

		const photos = page.locator("section:has(#heading-paid-packs-photos)");
		await expect(photos.locator("tbody tr").first()).toBeVisible();
		const heading = photos.locator("#heading-paid-packs-photos");
		await expect
			.poll(() => heading.evaluate((el) => Math.abs(el.getBoundingClientRect().top)))
			.toBeLessThan(1);
		await expect(page.locator("section:has(#heading-paid-packs-friends) table")).toHaveCount(0);
	});
}

test("単価ランキングの途中で別のアイテムに切り替えても結果が表示される", async ({ page }) => {
	await page.goto("./paid-packs");
	const ranking = page.locator("section:has(#heading-paid-packs-ranking)");
	await ranking.scrollIntoViewIfNeeded();
	await ranking.getByRole("button", { name: "次のページ" }).first().click();
	await expect(ranking.getByText(/^2 \/ /).first()).toBeVisible();
	const item = ranking.getByRole("combobox", { name: "アイテムを検索・選択" });
	await item.click();
	await expect(page.getByRole("option", { name: /輝きの結晶/ })).toBeVisible();
	await item.fill("るびー");
	await page.getByRole("option", { name: /ルビーチケット/ }).click();
	await expect(ranking.locator("tbody tr").first()).toContainText("ルビーチケット");
});

test("候補がないときもランキングを維持し、再検索してキーボードで選択できる", async ({ page }) => {
	await page.goto("./paid-packs");
	const ranking = page.locator("section:has(#heading-paid-packs-ranking)");
	await ranking.scrollIntoViewIfNeeded();
	const item = ranking.getByRole("combobox", { name: "アイテムを検索・選択" });
	const first = ranking.locator("tbody tr").first();
	const before = await first.innerText();
	await item.focus();
	await expect(page.getByRole("listbox", { name: "アイテムを検索・選択" })).toBeVisible();
	await item.fill("該当なし");
	await expect(page.getByText("該当するアイテムはありません")).toBeVisible();
	expect(await first.innerText()).toBe(before);
	await item.fill("ラムネｓｓｒ");
	await item.press("ArrowDown");
	await item.press("Enter");
	await expect(item).toHaveValue("虹色のアニマルラムネSSR");
	await expect.poll(() => first.innerText()).not.toBe(before);
});

test("開いたまま日本時間の午前0時を過ぎると販売日の相対表示が変わる", async ({ page }) => {
	await page.clock.install({ time: new Date("2026-12-19T23:55:00+09:00") });
	await page.goto("./paid-packs");
	await page.locator("#heading-paid-packs-forecast").scrollIntoViewIfNeeded();
	const latest = page.locator(
		"section:has(#heading-paid-packs-forecast) tbody tr:first-child td:nth-child(3)",
	);
	await expect(latest).toContainText("（");
	const before = await latest.innerText();
	await page.clock.fastForward("05:00");
	await expect(latest).not.toHaveText(before);
});

test("初販売までの空欄は降順でも昇順でも日数の後に並ぶ", async ({ page }) => {
	await page.goto("./paid-packs");
	const photos = page.locator("section:has(#heading-paid-packs-photos)");
	await photos.scrollIntoViewIfNeeded();
	const header = photos.getByRole("columnheader", { name: "初販売まで", exact: true });
	const days = photos.locator("tbody td:nth-child(5)");
	for (const first of [/^[1-9]\d*日$/, /^0日$/]) {
		await header.click();
		await expect(days.first()).toHaveText(first);
		await photos.getByRole("button", { name: "最後のページ" }).first().click();
		await expect(days.last()).toHaveText("");
		await photos.getByRole("button", { name: "最初のページ" }).first().click();
	}
});

test("フォトの初販売までを列と表全体から0日で検索できる", async ({ page }) => {
	await page.goto("./paid-packs");
	const photos = page.locator("section:has(#heading-paid-packs-photos)");
	await photos.scrollIntoViewIfNeeded();
	const days = photos.locator("tbody td:nth-child(5)");
	const column = photos.getByLabel("初販売まで列を検索");
	await column.fill("0日");
	await expect(days.first()).toHaveText("0日");
	expect((await days.allTextContents()).every((text) => text === "0日")).toBe(true);
	const photo = await photos.locator("tbody tr:first-child td:nth-child(2)").innerText();
	await column.clear();
	await photos.getByLabel("表全体を検索").fill("0日");
	await expect(photos.getByRole("cell", { name: photo, exact: true })).toBeVisible();
});

test("見出しと検索欄から販売実績を識別でき、輝石の一覧をキーボードでスクロールできる", async ({
	page,
}) => {
	await page.goto("./paid-packs");
	const history = page.locator("section:has(#heading-paid-packs-photos)");
	await history.scrollIntoViewIfNeeded();
	await expect(history.getByRole("heading", { name: "フォトのパック販売実績" })).toBeVisible();
	await expect(history.getByLabel("初販売まで列を検索")).toBeAttached();
	const packs = page.locator("section:has(#heading-paid-packs)");
	await packs.getByLabel("パック名列を検索").fill("水着対象フレンズ育成パック");
	const targets = packs.getByRole("region", { name: /輝石.*交換券/ }).first();
	await targets.focus();
	await targets.press("End");
	await expect.poll(() => targets.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
});
