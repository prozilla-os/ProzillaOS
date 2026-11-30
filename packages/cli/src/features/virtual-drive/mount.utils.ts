import { access, constants, realpath, rename } from "node:fs/promises";
import { parse, resolve, sep } from "node:path";

export async function moveOnDisk(from: string, to: string): Promise<void> {
	if (await access(to).then(() => true, () => false))
		throw new Error(`Cannot move "${from}" to "${to}": target already exists`);

	await rename(from, to);
}

export async function getHostDrives(): Promise<{ name: string, path: string }[]> {
	if (process.platform !== "win32")
		return [{ name: "host", path: "/" }];

	const letters = Array.from({ length: 26 }, (_item, i) => String.fromCharCode(97 + i));

	const results = await Promise.all(letters.map(async (letter) => {
		const path = `${letter.toUpperCase()}:\\`;

		try {
			await access(path, constants.F_OK);
			return { name: letter, path };
		} catch {
			return null;
		}
	}));

	return results.filter((mountPoint) => mountPoint != null);
}

export async function toMountedPath(path: string): Promise<string> {
	const absolute = await realpath(resolve(path));

	if (process.platform !== "win32")
		return `/mnt/host${absolute}`;

	const { root } = parse(absolute);
	const letter = root[0].toLowerCase();
	return `/mnt/${letter}/${absolute.slice(root.length).split(sep).join("/")}`;
}