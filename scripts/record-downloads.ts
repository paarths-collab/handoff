// Record today's release download counts and rewrite the summary page.
//   node scripts/record-downloads.ts <stats-dir>
// Run daily by .github/workflows/downloads.yaml against the download-stats branch.
// It reads GitHub's public counters only: nothing is added to the app or extension.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

type Row = { date: string; release: string; asset: string; downloads: number };
type Release = {
	tag_name: string;
	draft: boolean;
	assets: { name: string; download_count: number }[];
};

const dir = process.argv[2] ?? "stats";
const repo = process.env.GITHUB_REPOSITORY ?? "paarths-collab/handoff";
const token = process.env.GH_TOKEN;
const csvPath = join(dir, "downloads.csv");
const today = new Date().toISOString().slice(0, 10);

// Installers only: the checksum file is fetched alongside a download, not instead of one.
const isInstaller = (asset: string) => /\.(dmg|zip)$/i.test(asset);
const platform = (asset: string) =>
	/macos/i.test(asset) ? "macOS" : /windows/i.test(asset) ? "Windows" : "Other";

async function fetchReleases(): Promise<Release[]> {
	const all: Release[] = [];
	for (let page = 1; ; page++) {
		const res = await fetch(
			`https://api.github.com/repos/${repo}/releases?per_page=100&page=${page}`,
			{
				headers: {
					accept: "application/vnd.github+json",
					...(token ? { authorization: `Bearer ${token}` } : {}),
				},
			},
		);
		if (!res.ok) throw new Error(`GitHub answered ${res.status} for releases`);
		const batch = (await res.json()) as Release[];
		all.push(...batch);
		if (batch.length < 100) return all;
	}
}

function readRows(): Row[] {
	if (!existsSync(csvPath)) return [];
	return readFileSync(csvPath, "utf8")
		.trim()
		.split("\n")
		.slice(1)
		.filter(Boolean)
		.map((line) => {
			const [date, release, asset, downloads] = line.split(",");
			return { date, release, asset, downloads: Number(downloads) };
		});
}

const releases = (await fetchReleases()).filter((r) => !r.draft);
const fresh: Row[] = releases.flatMap((r) =>
	r.assets.map((a) => ({
		date: today,
		release: r.tag_name,
		asset: a.name,
		downloads: a.download_count,
	})),
);
// Running twice in a day replaces that day's snapshot instead of duplicating it.
const rows = [...readRows().filter((r) => r.date !== today), ...fresh].sort(
	(a, b) =>
		a.date.localeCompare(b.date) ||
		a.release.localeCompare(b.release, undefined, { numeric: true }) ||
		a.asset.localeCompare(b.asset),
);

mkdirSync(dir, { recursive: true });
writeFileSync(
	csvPath,
	`date,release,asset,downloads\n${rows
		.map((r) => `${r.date},${r.release},${r.asset},${r.downloads}`)
		.join("\n")}\n`,
);

// Summary page.
const dates = [...new Set(rows.map((r) => r.date))];
const installersOn = (date: string) =>
	rows.filter((r) => r.date === date && isInstaller(r.asset));
const total = (date: string) =>
	installersOn(date).reduce((sum, r) => sum + r.downloads, 0);
const weekAgo = new Date(Date.parse(today) - 7 * 864e5)
	.toISOString()
	.slice(0, 10);
const baseline = dates.filter((d) => d <= weekAgo).at(-1) ?? dates[0];
const baselineCount = (release: string, asset: string) =>
	rows.find(
		(r) => r.date === baseline && r.release === release && r.asset === asset,
	)?.downloads ?? 0;

const byRelease = new Map<
	string,
	{ macOS: number; Windows: number; Other: number; recent: number }
>();
for (const r of installersOn(today)) {
	const entry = byRelease.get(r.release) ?? {
		macOS: 0,
		Windows: 0,
		Other: 0,
		recent: 0,
	};
	entry[platform(r.asset)] += r.downloads;
	entry.recent += r.downloads - baselineCount(r.release, r.asset);
	byRelease.set(r.release, entry);
}
const releaseOrder = [...byRelease.keys()].sort((a, b) =>
	b.localeCompare(a, undefined, { numeric: true }),
);
const firstDay = baseline === today;
const since = firstDay ? "" : `since ${baseline}`;
const daily = dates
	.slice(-30)
	.reverse()
	.map((d) => {
		const previous = dates[dates.indexOf(d) - 1];
		const change = previous ? `+${total(d) - total(previous)}` : "first day";
		return `| ${d} | ${total(d)} | ${change} |`;
	});

writeFileSync(
	join(dir, "README.md"),
	`# Handoff downloads

Updated ${today}. Counts installer downloads (\`.dmg\` and \`.zip\`) from GitHub Releases; the checksum file is left out. A download is not a unique person: your own test installs and repeat downloads are included.

**${total(today)} installer downloads in total**${firstDay ? " (first day recorded)" : `, ${total(today) - total(baseline)} new ${since}`}.

| Release | macOS | Windows | Total | New${firstDay ? "" : ` ${since}`} |
|---|---|---|---|---|
${releaseOrder
	.map((tag) => {
		const e = byRelease.get(tag);
		if (!e) return "";
		return `| ${tag} | ${e.macOS} | ${e.Windows} | ${e.macOS + e.Windows + e.Other} | ${firstDay ? "–" : e.recent} |`;
	})
	.join("\n")}

## Daily totals (last 30 days)

| Date | Total | Change |
|---|---|---|
${daily.join("\n")}

Raw snapshots, one row per asset per day: [downloads.csv](downloads.csv).
`,
);
console.log(
	`Recorded ${fresh.length} assets for ${today}: ${total(today)} installer downloads.`,
);
