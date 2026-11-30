import { WindowsManager } from "../../windows/windowsManager";
import { VirtualFileJson } from "../file/virtualFile";
import { VirtualBase, VirtualBaseEvents, VirtualBaseJson } from "../virtualBase";
import { VirtualFolderLink } from ".";
import { VirtualFile, VirtualFileLink } from "../file";
import { AppsConfig } from "../../system/configs";
import { MaybePromise, removeFromArray } from "@prozilla-os/shared";
import { VirtualRoot } from "../root/virtualRoot";

export interface VirtualFolderJson extends VirtualBaseJson {
	fls?: VirtualFileJson[];
	fds?: VirtualFolderJson[];
}

/**
 * A virtual folder that can contains files and sub-folders.
 */
export class VirtualFolder<E extends VirtualBaseEvents = VirtualBaseEvents> extends VirtualBase<E> {
	/** The folders inside this folder. */
	protected subFolders: (VirtualFolder | VirtualFolderLink)[];
	/** The files inside this folder. */
	protected files: (VirtualFile | VirtualFileLink)[];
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

		if (!VirtualRoot.isValidFolderName(name))
			throw new Error(`Invalid folder name: ${name}`);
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
		return await this.findFolder(name) !== null;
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
	async findFolder(name: string): Promise<VirtualFolder | null> {
		if (this.isDeleted)
			return null;

		let result: VirtualFolder | null = null;

		await this.getFolders(true).then((folders) => {
			for (const folder of folders) {
				if (folder.name === name || folder.alias && folder.alias === name) {
					result = folder;
					break;
				}
			}
		});

		return result;
	}

	addFile(file: VirtualFile, commit: false): this
	addFile(file: VirtualFile, commit?: true): Promise<this>
	addFile(file: VirtualFile, commit = true): MaybePromise<this> {
		this.files.push(file);

		if (commit)
			return file.setParent(this).then(() => this);

		file.parent = this;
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
			this.addFile(newFile, false);
		}
		await callback?.(newFile);

		await newFile.commit();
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

		await newFile.commit();
		return this;
	}

	addFolder(folder: VirtualFolder, commit: false): this
	addFolder(folder: VirtualFolder, commit?: true): Promise<this>
	addFolder(folder: VirtualFolder, commit = true): MaybePromise<this> {
		this.subFolders.push(folder);

		if (commit)
			return folder.setParent(this).then(() => this);

		folder.parent = this;
		return this;
	}

	/**
	 * Creates a folder with a name.
	 */
	async createFolder(name: string, callback?: (newFolder: VirtualFolder) => MaybePromise<void>): Promise<this> {
		if (!this.canBeEdited)
			return this;

		let newFolder = await this.findFolder(name);
		if (newFolder == null) {
			newFolder = new VirtualFolder(name);
			this.addFolder(newFolder, false);
		}
		await callback?.(newFolder);
		
		await newFolder.commit();
		return this;
	}

	/**
	 * Creates a folder link with a name.
	 */
	async createFolderLink(name: string, callback?: (newFolderLink: VirtualFolderLink | VirtualFolder) => MaybePromise<void>): Promise<this> {
		if (!this.canBeEdited)
			return this;

		let newFolder: VirtualFolder | VirtualFolderLink | null = await this.findFolder(name);
		if (newFolder == null) {
			newFolder = new VirtualFolderLink(name);
			this.subFolders.push(newFolder);
			newFolder.parent = this;
		}
		await callback?.(newFolder);
		
		await newFolder.commit();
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

		await child.commit(this.requireRoot());
		this.emit(VirtualBase.COMMIT_EVENT);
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
		const root = this.getRoot();

		const getDirectory = async (name: string, isFirst: boolean, isLast: boolean) => {
			if (isFirst && name === "") {
				return root;
			} else if (isFirst && root && Object.keys(root.shortcuts).includes(name)) {
				return root.shortcuts[name];
			} else if (name === ".") {
				return currentDirectory;
			} else if (name === "..") {
				return currentDirectory?.parent ?? null;
			} else if (currentDirectory?.isFolder()) {
				let subFolder = await currentDirectory.findFolder(name);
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
			const folder = await currentDirectory.findFolder(lastSegment);

			if (folder != null)
				return folder;

			const { name, extension } = VirtualFile.splitId(lastSegment);
			let file = await currentDirectory.findFile(name, extension);
			if (file == null && createIfMissing)
				await currentDirectory.createFile(name, extension, (newFile) => {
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

		const { appsConfig } = this.requireRoot().systemManager;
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
		await Promise.all([
			...this.files,
			...this.subFolders,
		].map((item) => item.delete()));
		await super.delete();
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
	async getFolders(showHidden = false): Promise<VirtualFolder[]> {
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
		const foldersCount = (await this.getFolders(includeHidden)).length;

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
		
		const { skin } = this.requireRoot().systemManager;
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