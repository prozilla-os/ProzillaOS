import { LazyVirtualFolder, VirtualBase, VirtualFile, VirtualFolder, VirtualRoot } from "@prozilla-os/core";
import { join, resolve } from "node:path";
import { MountedFile } from "./mountedFile";
import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { moveOnDisk } from "./mount.utils";

interface Entry {
	name: string;
	isDirectory: boolean;
}

const collator = new Intl.Collator();

export class MountedFolder extends LazyVirtualFolder {
	public readOnly: boolean = false;
	private currentHostPath: string;
	private entries?: Promise<Entry[]>;

	public constructor(name: string, hostPath: string) {
		super(name);
		this.currentHostPath = resolve(hostPath);
	}

	public get hostPath() {
		return this.currentHostPath;
	}

	public override get canBeEdited() {
		return !this.readOnly && super.canBeEdited;
	}

	public move(hostPath: string) {
		this.currentHostPath = hostPath;

		for (const child of [...this.files, ...this.subFolders]) {
			if (child instanceof MountedFile || child instanceof MountedFolder)
				child.move(join(hostPath, child.id));
		}
	}

	private load() {
		this.entries ??= readdir(this.currentHostPath, { withFileTypes: true })
			.then((dirents) => dirents
				.filter((dirent) => dirent.isDirectory() || dirent.isFile())
				.map((dirent) => ({
					name: dirent.name,
					isDirectory: dirent.isDirectory(),
				}))
				.sort((a, b) => collator.compare(a.name, b.name)))
			.catch((error: unknown): Entry[] => {
				console.error(`Error while reading directory "${this.currentHostPath}"\n`, error);
				return [];
			});

		return this.entries;
	}

	protected override async loadFiles() {
		const files: VirtualFile[] = [];

		for (const entry of await this.load()) {
			if (entry.isDirectory)
				continue;

			const { name, extension } = VirtualFile.splitId(entry.name);
			const file = new MountedFile(name, extension, join(this.currentHostPath, entry.name));

			if (file.id === entry.name) {
				file.parent = this;
				files.push(file);
			}
		}

		return files;
	}

	protected override async loadFolders() {
		const folders: VirtualFolder[] = [];

		for (const entry of await this.load()) {
			if (entry.isDirectory) {
				const folder = new MountedFolder(entry.name, join(this.currentHostPath, entry.name));
				folder.parent = this;
				folders.push(folder);
			}
		}

		return folders;
	}

	public override invalidate() {
		super.invalidate();
		this.entries = undefined;
	}

	public override async createFile(...args: Parameters<VirtualFolder["createFile"]>) {
		const [name, rawExtension, callback] = args;
		if (!this.canBeEdited)
			return this;

		const extension = rawExtension || undefined;
		const id = extension ? `${name}.${extension}` : name;

		const files = await this.getFiles(true);
		let file = files.find((f) => f.name === name && f.extension === extension);

		if (file == null) {
			const hostPath = join(this.currentHostPath, id);
			file = new MountedFile(name, extension, hostPath);
			await writeFile(hostPath, "", { flag: "wx" });
			this.addFile(file, false);
		}

		await callback?.(file);
		await file.commit();
		return this;
	}

	public override async createFolder(...args: Parameters<VirtualFolder["createFolder"]>) {
		const [name, callback] = args;
		if (!this.canBeEdited)
			return this;

		const folders = await this.getFolders(true);
		let folder = folders.find((f) => f.name === name);

		if (folder == null) {
			const hostPath = join(this.currentHostPath, name);
			folder = new MountedFolder(name, hostPath);
			await mkdir(hostPath);
			this.addFolder(folder, false);
		}

		await callback?.(folder);
		await folder.commit();
		return this;
	}

	public override async commit() {
		if (!this.canBeEdited)
			return this;

		if (this.parent instanceof MountedFolder) {
			if (!VirtualRoot.isValidFolderName(this.id))
				throw new Error(`Invalid folder name: "${this.id}"`);

			const target = join(this.parent.hostPath, this.id);

			if (target !== this.currentHostPath) {
				await moveOnDisk(this.currentHostPath, target);
				this.move(target);
			}
		}

		this.emit(VirtualBase.COMMIT_EVENT);
		return this;
	}

	public override async delete() {
		if (!this.canBeEdited)
			return;

		const parent = this.parent;
		if (parent == null)
			return;

		if (parent instanceof MountedFolder)
			await rm(this.currentHostPath, { recursive: true, force: true });

		this.isDeleted = true;

		if (this.alias != null)
			parent.requireRoot().removeShortcut(this.alias);

		await parent.remove(this);
	}
}