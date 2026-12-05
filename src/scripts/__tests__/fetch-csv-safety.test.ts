import { expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fetchCsvFiles } from "../../../scripts/fetch-csv-from-sheets";

for (const mode of [
	"unstaged",
	"staged",
	"deleted",
	"untracked",
	"ignored",
	"other-staged",
	"race",
	"commit",
	"no-commit",
	"unchanged",
]) {
	test(`CSV取得: ${mode}`, async () => {
		const root = mkdtempSync(join(tmpdir(), "fetch-csv-"));
		const git = (...args: string[]) =>
			execFileSync("git", args, { cwd: root, encoding: "utf8" });
		const save = (name: string, value: string) => writeFileSync(join(root, name), value);
		const contents = (name: string) =>
			existsSync(join(root, name)) ? readFileSync(join(root, name), "utf8") : null;
		try {
			git("init", "-q");
			git("config", "user.name", "Fixture");
			git("config", "user.email", "fixture@example.invalid");
			save("first.csv", "old\n");
			save("other", "old");
			if (mode !== "untracked" && mode !== "ignored") save("second.csv", "old\n");
			if (mode === "ignored") save(".gitignore", "second.csv\n");
			git("add", ".");
			git("commit", "-qm", "baseline");
			const head = git("rev-parse", "HEAD");
			save("other", "separate");
			if (["unstaged", "staged", "untracked", "ignored"].includes(mode))
				save("second.csv", "draft");
			if (mode === "deleted") rmSync(join(root, "second.csv"));
			if (mode === "staged") git("add", "second.csv");
			if (mode === "other-staged") git("add", "other");
			const index = git("ls-files", "--stage");
			const second = contents("second.csv");
			let auth = 0;
			const run = fetchCsvFiles(
				root,
				["first.csv", "second.csv"].map((filePath) => ({ filePath, sheetName: filePath })),
				mode !== "no-commit" && mode !== "staged",
				async () => {
					auth++;
					return "synthetic";
				},
				async (_, config) => {
					if (mode === "race") save("second.csv", "concurrent");
					if (mode === "commit") git("add", "other");
					return [
						[mode === "unchanged" || config.filePath === "second.csv" ? "old" : "new"],
					];
				},
			);
			if (["commit", "no-commit", "unchanged"].includes(mode)) {
				await run;
				expect(contents("first.csv")).toBe(mode === "unchanged" ? "old\n" : "new\n");
				if (mode === "commit") {
					expect(git("diff-tree", "--no-commit-id", "--name-only", "-r", "HEAD")).toBe(
						"first.csv\n",
					);
					expect(git("diff", "--cached", "--name-only")).toBe("other\n");
				} else expect(git("rev-parse", "HEAD")).toBe(head);
			} else {
				await expect(run).rejects.toThrow();
				expect(auth).toBe(mode === "race" ? 1 : 0);
				expect(contents("first.csv")).toBe("old\n");
				expect(contents("second.csv")).toBe(mode === "race" ? "concurrent" : second);
				expect(git("ls-files", "--stage")).toBe(index);
				expect(git("rev-parse", "HEAD")).toBe(head);
			}
			expect(contents("other")).toBe("separate");
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});
}
