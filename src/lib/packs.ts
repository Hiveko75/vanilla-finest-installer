// Which Vanilla Finest versions the installer offers: per edition and Minecraft version, the newest
// release. With beta and alpha versions shown, the newest pack version of any kind.
import flexver_compare from './flexver';
import type { Version, VersionFile } from './modrinth';

export type Edition = 'vanilla' | 'creative' | 'essential';
export const EDITIONS: Edition[] = ['vanilla', 'creative', 'essential'];

/** Memory (GB) per edition: the least the game gets, and the most the slider offers. */
export const MEMORY: Record<Edition, { min: number; max: number }> = {
	vanilla: { min: 6, max: 16 },
	creative: { min: 8, max: 16 },
	essential: { min: 6, max: 16 }
};

/** Java arguments after -Xmx (Hiveko's flags). */
export const JAVA_FLAGS = '-XX:+UseZGC -XX:+ZGenerational -XX:+AlwaysPreTouch -XX:+PerfDisableSharedMem';

export interface PackChoice {
	edition: Edition;
	mcVersion: string;
	version: Version;
	file: VersionFile;
}

/**
 * The edition of a pack version. Version numbers look like "26.3.6.1_Vanilla", "26.3-v7-Creative",
 * "26.3-v7.1-Essential", older ones "26.2.5_Survival", "26.2.4C" / "26.2.4S" or just "26.2.3" (the
 * Survival edition, now called Vanilla). Essential is checked first: its versions don't say "creative",
 * so they would otherwise count as Vanilla and could replace the Vanilla edition.
 */
export function editionOf(v: Version): Edition {
	const number = v.version_number.toLowerCase();
	if (number.includes('essential') || /essential/i.test(v.name)) {
		return 'essential';
	}
	if (number.includes('creative') || /\dc$/.test(number) || /creative/i.test(v.name)) {
		return 'creative';
	}
	return 'vanilla';
}

function packFile(v: Version): VersionFile | undefined {
	return (
		v.files.find((f) => f.primary && f.filename.endsWith('.mrpack')) ??
		v.files.find((f) => f.filename.endsWith('.mrpack'))
	);
}

function better(a: PackChoice, b: PackChoice): boolean {
	return a.version.date_published > b.version.date_published;
}

/**
 * Per edition, one choice per Minecraft version, newest Minecraft version first. Only releases, unless
 * `showPreReleases` is on: then beta and alpha versions count too, and the newest version wins.
 */
export function packChoices(versions: Version[], showPreReleases = false): Record<Edition, PackChoice[]> {
	const best: Record<Edition, Map<string, PackChoice>> = {
		vanilla: new Map(),
		creative: new Map(),
		essential: new Map()
	};
	for (const version of versions) {
		if (version.loaders.length > 0 && !version.loaders.includes('fabric')) continue;
		if (!showPreReleases && version.version_type !== 'release') continue;
		const file = packFile(version);
		if (!file || !file.hashes.sha512) continue;
		const edition = editionOf(version);
		for (const mcVersion of version.game_versions) {
			const choice = { edition, mcVersion, version, file };
			const old = best[edition].get(mcVersion);
			if (!old || better(choice, old)) best[edition].set(mcVersion, choice);
		}
	}
	const sorted = (m: Map<string, PackChoice>) =>
		[...m.values()].sort((a, b) => -flexver_compare(a.mcVersion, b.mcVersion));
	return {
		vanilla: sorted(best.vanilla),
		creative: sorted(best.creative),
		essential: sorted(best.essential)
	};
}

/** Name of the launcher installation and of its folder inside .minecraft. */
export function installName(edition: Edition, mcVersion: string): string {
	if (edition === 'creative') return `Vanilla Finest ${mcVersion} Creative`;
	if (edition === 'essential') return `Vanilla Finest ${mcVersion} Essential`;
	return `Vanilla Finest ${mcVersion}`;
}

/** Key of the installation in launcher_profiles.json. */
export function installId(edition: Edition, mcVersion: string): string {
	if (edition === 'creative') return `vanilla-finest-${mcVersion}-creative`;
	if (edition === 'essential') return `vanilla-finest-${mcVersion}-essential`;
	return `vanilla-finest-${mcVersion}`;
}

/** The slider's range on a computer with `totalGb` of memory (2 GB stay free for the system). */
export function memoryRange(edition: Edition, totalGb: number | undefined): { min: number; max: number } {
	const { min, max } = MEMORY[edition];
	if (totalGb === undefined) return { min, max };
	return { min, max: Math.max(min, Math.min(max, Math.floor(totalGb) - 2)) };
}
