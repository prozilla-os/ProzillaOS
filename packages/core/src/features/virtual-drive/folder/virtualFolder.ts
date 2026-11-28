import { WindowsManager } from "../../windows/windowsManager";
import { VirtualFileJson } from "../file/virtualFile";
import { VirtualBase, VirtualBaseEvents, VirtualBaseJson } from "../virtualBase";
import { VirtualFolderLink } from ".";
import { VirtualFile, VirtualFileLink } from "../file";
import { AppsConfig } from "../../system/configs";
import { MaybePromise, removeFromArray } from "@prozilla-os/shared";

export interface VirtualFolderJson extends VirtualBaseJson {
	fls?: VirtualFileJson[];
	fds?: VirtualFolderJson[];
}

/**
 * A virtual folder that can contains files and sub-folders.
 */
export class VirtualFolder<E extends VirtualBaseEvents = VirtualBaseEvents> extends VirtualBase<E> {
	/** The folders inside this folder. */
	subFolders: (VirtualFolder | VirtualFolderLink)[];
	/** The files inside this folder. */
	files: (VirtualFile | VirtualFileLink)[];
	/**
	 * The type of this folder.
	 * @default VirtualFolder.TYPE.general
	 */
	type: number | undefined;

	static TYPE = {
		general: 0,
		media: 1,
	};
	
	constructor(name: string, type?: number) {
		super(name);
		this.subFolders = [];
		this.files = [];
		this.type = type ?? VirtualFolder.TYPE.general;
	}

	override async setAlias(alias: string): Promise<this> {
		return await super.setAlias(alias);
	}

	/**
	 * Returns true if this folder contains a file matching a name and extension.
	 */
	async hasFile(name: string, extension?: string) {
		return await this.findFile(name, extension) !== null;
	}

	/**
	 * Returns true if this folder contains a folder matching a name.
	 */
	async hasFolder(name: string) {
		return await this.findSubFolder(name) !== null;
	}

	/**
	 * Finds and returns a file inside this folder matching a name and extension.
	 */
	async findFile(name: string, extension?: string | null): Promise<VirtualFile | null> {
		if (this.isDeleted)
			return null;

		let result: VirtualFile | null = null;

		await this.getFiles(true).then((files) => {
			for (const file of files) {
				const matchingName = file.name === name || file.alias && file.alias === name;
				const matchingExtension = extension == null || file.extension === extension;
				if (matchingName && matchingExtension) {
					result = file;
					break;
				}
			}
		});

		return result;
	}

	/**
	 * Finds and returns a folder inside this folder matching a name.
	 */
	async findSubFolder(name: string): Promise<VirtualFolder | null> {
		if (this.isDeleted)
			return null;

		let result: VirtualFolder | null = null;

		await this.getSubFolders(true).then((folders) => {
			for (const folder of folders) {
				if (folder.name === name || folder.alias && folder.alias === name) {
					result = folder;
					break;
				}
			}
		});

		return result;
	}

	async addFile(file: VirtualFile, confirmChanges = true): Promise<this> {
		this.files.push(file);
		if (confirmChanges) {
			await file.setParent(this);
		} else {
			file.parent = this;
		}
		return this;
	}

	/**
	 * Creates a file with a name and extension.
	 */
	async createFile(name: string, extension?: string, callback?: (newFile: VirtualFile | VirtualFileLink) => MaybePromise<void>): Promise<this> {
		if (!this.canBeEdited)
			return this;

		let newFile = await this.findFile(name, extension);
		if (newFile == null) {
			newFile = new VirtualFile(name, extension);
			await this.addFile(newFile, false);
		}
		await callback?.(newFile);

		await newFile.confirmChanges();
		return this;
	}

	/**
	 * Creates files based on an array of objects with file names and extensions.
	 */
	async createFiles(files: { name: string; extension: string; }[]): Promise<this> {
		if (!this.canBeEdited)
			return this;

		await Promise.all(files.map(async ({ name, extension }) => {
			await this.createFile(name, extension);
		}));

		await this.confirmChanges();
		return this;
	}

	/**
	 * Creates a file link with a name.
	 */
	async createFileLink(name: string, callback?: (newFileLink: VirtualFileLink | VirtualFile) => MaybePromise<void>): Promise<this> {
		if (!this.canBeEdited)
			return this;

		let newFile = await this.findFile(name);
		if (newFile == null) {
			newFile = new VirtualFileLink(name);
			this.files.push(newFile);
			newFile.parent = this;
		}
		await callback?.(newFile);

		await newFile.confirmChanges();
		return this;
	}

	/**
	 * Creates file links based on an array of objects with file names and extensions.
	 */
	async createFileLinks(fileLinks: { name: string; }[]): Promise<this> {
		if (!this.canBeEdited)
			return this;

		await Promise.all(fileLinks.map(async ({ name }) => {
			await this.createFileLink(name);
		}));

		await this.confirmChanges();
		return this;
	}

	async addFolder(folder: VirtualFolder, confirmChanges = true): Promise<this> {
		this.subFolders.push(folder);
		if (confirmChanges) {
			await folder.setParent(this);
		} else {
			folder.parent = this;
		}
		return this;
	}

	/**
	 * Creates a folder with a name.
	 */
	async createFolder(name: string, callback?: (newFolder: VirtualFolder) => MaybePromise<void>): Promise<this> {
		if (!this.canBeEdited)
			return this;

		let newFolder = await this.findSubFolder(name);
		if (newFolder == null) {
			newFolder = new VirtualFolder(name);
			await this.addFolder(newFolder, false);
		}
		await callback?.(newFolder);
		
		await newFolder.confirmChanges();
		return this;
	}

	/**
	 * Creates folders based on an array of folder names.
	 */
	async createFolders(names: string[]): Promise<this> {
		if (!this.canBeEdited)
			return this;

		await Promise.all(names.map(async (name) => {
			await this.createFolder(name);
		}));

		await this.confirmChanges();
		return this;
	}

	/**
	 * Creates a folder link with a name.
	 */
	async createFolderLink(name: string, callback?: (newFolderLink: VirtualFolderLink | VirtualFolder) => MaybePromise<void>): Promise<this> {
		if (!this.canBeEdited)
			return this;

		let newFolder: VirtualFolder | VirtualFolderLink | null = await this.findSubFolder(name);
		if (newFolder == null) {
			newFolder = new VirtualFolderLink(name);
			this.subFolders.push(newFolder);
			newFolder.parent = this;
		}
		await callback?.(newFolder);
		
		await newFolder.confirmChanges();
		return this;
	}

	/**
	 * Creates folder links based on an array of folder names.
	 */
	async createFolderLinks(names: string[]): Promise<this> {
		if (!this.canBeEdited)
			return this;

		await Promise.all(names.map(async (name) => {
			await this.createFolder(name);
		}));

		await this.confirmChanges();
		return this;
	}

	/**
	 * Removes a file or folder from this folder.
	 */
	async remove(child: VirtualFile | VirtualFileLink | VirtualFolder | VirtualFolderLink): Promise<this> {
		if (!this.canBeEdited)
			return this;

		child.parent = undefined;

		if (child.isFile()) {
			removeFromArray(child, this.files);
		} else if (child.isFolder()) {
			removeFromArray(child, this.subFolders);
		}

		await child.confirmChanges(this.getRoot());
		this.emit(VirtualBase.UPDATE_EVENT);
		return this;
	}

	create(relativePath: string) {
		return this.navigate(relativePath, true);
	}

	/**
	 * Returns the file or folder at a relative path or null if it doesn't exist.
	 */
	async navigate(relativePath: string, createIfMissing = false): Promise<VirtualFile | VirtualFolder | null> {
		const segments = relativePath.split("/");
		let currentDirectory: VirtualFile | VirtualFolder | null = this satisfies VirtualFolder;

		const getDirectory = async (name: string, isFirst: boolean, isLast: boolean) => {
			if (isFirst && name === "") {
				return this.getRoot();
			} else if (isFirst && Object.keys(this.getRoot().shortcuts).includes(name)) {
				return this.getRoot().shortcuts[name];
			} else if (name === ".") {
				return this;
			} else if (name === "..") {
				return currentDirectory?.parent ?? null;
			} else if (currentDirectory?.isFolder()) {
				let subFolder = await currentDirectory.findSubFolder(name);
				if (subFolder == null && createIfMissing && !isLast)
					await currentDirectory.createFolder(name, (newFolder) => {
						subFolder = newFolder;
					});
				return subFolder;
			} else {
				return null;
			}
		};

		if (segments.length === 1) {
			const directory = await getDirectory(segments[0], true, true);
			if (directory != null)
				return directory;
		}

		for (let i = 0; i < segments.length - 1; i++) {
			const segment = segments[i];
			currentDirectory = await getDirectory(segment, i === 0, false);
		}

		const lastSegment = segments.at(-1);
		if (!lastSegment) {
			return currentDirectory;
		} else if (currentDirectory != null && currentDirectory.isFolder()) {
			const folder = await currentDirectory.findSubFolder(lastSegment);

			if (folder != null)
				return folder;

			const { name, extension } = VirtualFile.splitId(lastSegment);
			let file = await currentDirectory.findFile(name, extension);
			if (file == null && createIfMissing)
				await currentDirectory.createFile(name, extension!, (newFile) => {
					file = newFile;
				});
			return file;
		} else {
			return null;
		}
	}

	async navigateToFolder(relativePath: string, createIfMissing = false): Promise<VirtualFolder | null> {
		const target = await this.navigate(relativePath, createIfMissing);
		return target !== null && target.isFolder() ? target : null;
	}

	async navigateToFile(relativePath: string, createIfMissing = false): Promise<VirtualFile | null> {
		const target = await this.navigate(relativePath, createIfMissing);
		return target !== null && target.isFile() ? target : null;
	}

	/**
	 * Opens this folder in file explorer.
	 */
	override open(windowsManager: WindowsManager) {
		if (this.isDeleted)
			return;

		const { appsConfig } = this.getRoot().systemManager;
		const fileExplorer = appsConfig.getAppByRole(AppsConfig.APP_ROLES.fileExplorer);
		if (fileExplorer != null)
			return windowsManager.open(fileExplorer.id, { path: this.path });
	}

	/**
	 * Deletes this folder and all its files and sub-folders recursively.
	 */
	override async delete() {
		if (!this.canBeEdited)
			return;

		await super.delete();

		const items = [
			...this.files,
			...this.subFolders,
		];
		
		await Promise.all(items.map(async (item) => {
			await item.delete();
		}));

		await this.confirmChanges();
	}

	/**
	 * Returns all files inside this folder.
	 * @param showHidden - Whether to include hidden files.
	 */
	// eslint-disable-next-line @typescript-eslint/require-await
	async getFiles(showHidden = false): Promise<VirtualFile[]> {
		if (this.isDeleted)
			return [];
		if (showHidden)
			return this.files;

		return this.files.filter(({ name }) => 
			!name.startsWith(".")
		);
	}

	/**
	 * Returns all sub-folders inside this folder.
	 * @param showHidden - Whether to include hidden folders.
	 */
	// eslint-disable-next-line @typescript-eslint/require-await
	async getSubFolders(showHidden = false): Promise<VirtualFolder[]> {
		if (this.isDeleted)
			return [];
		if (showHidden)
			return this.subFolders;

		return this.subFolders.filter(({ name }) => 
			!name.startsWith(".")
		);
	}

	/**
	 * Returns the amount of files and sub-folders inside this folder.
	 * @param includeHidden - Whether to include hidden files and folders in the count.
	 */
	async getItemCount(includeHidden = false): Promise<number> {
		const filesCount = (await this.getFiles(includeHidden)).length;
		const foldersCount = (await this.getSubFolders(includeHidden)).length;

		return filesCount + foldersCount;
	}

	override isFolder(): this is VirtualFolder {
		return true;
	}

	override getIconUrl(): string {
		if (this.isDeleted)
			return super.getIconUrl();

		if (this.iconUrl != null)
			return this.iconUrl;
		
		const { skin } = this.getRoot().systemManager;
		return skin.folderIcons.generic;
	}

	override toJSON(): VirtualFolderJson | null {
		const object: VirtualFolderJson | null = super.toJSON();

		if (object == null)
			return null;

		if (this.files.length > 0) {
			const files = this.files
				.map((file) => file.toJSON())
				.filter((file) => file != null);

			if (files.length > 0)
				object.fls = files;
		}
		if (this.subFolders.length > 0) {
			const folders = this.subFolders
				.map((folder) => folder.toJSON())
				.filter((folder) => folder != null);

			if (folders.length > 0)
				object.fds = folders;
		}

		// Don't store folder if it's empty and untouched
		if (!this.editedByUser && (!object.fls || object.fls.length === 0) && (!object.fds || object.fds.length === 0))
			return null;

		return object;
	}
}