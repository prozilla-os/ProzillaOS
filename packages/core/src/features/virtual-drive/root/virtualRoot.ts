import { VirtualFolderLink, VirtualFolderLinkJson } from "../folder/virtualFolderLink";
import { loadDefaultData } from "./defaultData";
import { VirtualFileJson } from "../file/virtualFile";
import { VirtualFolder } from "../folder";
import { VirtualFileLinkJson } from "../file/virtualFileLink";
import { VirtualFolderJson } from "../folder/virtualFolder";
import { VirtualFile, VirtualFileLink } from "../file";
import { SystemManager } from "../../system/systemManager";
import { VirtualBaseEvents } from "../virtualBase";
import { VirtualDriveStorage } from "../virtualDriveStorage";

export interface VirtualRootJson extends VirtualFolderJson {
	scs: Record<string, string>;
}

export interface VirtualRootEvents extends VirtualBaseEvents {
	error: [{ message: string }];
}

/**
 * A virtual folder that serves as the root folder.
 */
export class VirtualRoot extends VirtualFolder<VirtualRootEvents> {
	/** Aliases for files and folders. */
	shortcuts: Record<string, VirtualFile | VirtualFileLink | VirtualFolder | VirtualFolderLink>;
	initiated: boolean = false;
	loadedDefaultData: boolean = false;
	systemManager: SystemManager;
	storage: VirtualDriveStorage;

	static readonly ERROR_EVENT = "error";

	constructor(systemManager: SystemManager) {
		super("root");
		this.root = this;
		this.systemManager = systemManager;
		this.storage = new VirtualDriveStorage(systemManager.virtualDriveConfig);
		this.isRoot = true;
		this.shortcuts = {};
	}

	async navigateToHome() {
		return await this.navigateToFolder("~") ?? this;
	}

	async loadDefaultData() {
		await loadDefaultData(this.systemManager, this);
	}

	async loadData() {
		if (!this.systemManager.virtualDriveConfig.saveData)
			return;

		const data = this.storage.load(VirtualDriveStorage.KEY);
		if (data == null)
			return;

		let object: VirtualRootJson | null = null;
		try {
			object = JSON.parse(data) as VirtualRootJson;
		} catch (error) {
			console.error(error);
		}
		if (object == null)
			return;

		const shortcuts = { ...object.scs } satisfies Record<string, string>;

		const addFile = async ({
			nam: name,
			ext: extension,
			src: source,
			cnt: content,
			lnk: link,
			ico: iconUrl,
		}: VirtualFileJson & VirtualFileLinkJson, parent: VirtualFolder = this) => {
			if (link) {
				await parent.createFileLink(name, async (fileLink) => {
					if (fileLink.isLink())
						await fileLink.setLinkedPath(link);
					if (iconUrl != null)
						await fileLink.setIconUrl(iconUrl);
				});
				return;
			}
			
			await parent.createFile(name, extension, async (file: VirtualFile) => {
				if (source != null) {
					await file.setSource(source);
				} else if (content != null) {
					await file.write(content);
				}
				if (iconUrl != null) {
					await file.setIconUrl(iconUrl);
				}
			});
		};

		const addFolder = async ({
			nam: name,
			fds: folders,
			fls: files,
			lnk: link,
			ico: iconUrl,
		}: VirtualFolderJson & VirtualFolderLinkJson, parent: VirtualFolder = this) => {
			if (link) {
				await parent.createFolderLink(name, async (folderLink) => {
					if (folderLink.isLink())
						await folderLink.setLinkedPath(link);
					if (iconUrl != null) {
						await folderLink.setIconUrl(iconUrl);
					}
				});
				return;
			}

			await parent.createFolder(name, async (folder: VirtualFolder) => {
				if (Object.values(shortcuts).includes(folder.displayPath)) {
					let alias: string | null = null;
					for (const [key, value] of Object.entries(shortcuts)) {
						if (value === folder.displayPath)
							alias = key;
					}
					if (alias != null)
						await folder.setAlias(alias);
				}
				if (folders != null) {
					await Promise.all(folders.map(async (subFolder) => {
						await addFolder(subFolder as VirtualFolderJson & VirtualFolderLinkJson, folder);						
					}));
				}
				if (files != null) {
					await Promise.all(files.map(async (file) => {
						await addFile(file as VirtualFileJson & VirtualFileLinkJson, folder);
					}));
				}
				if (iconUrl != null) {
					await folder.setIconUrl(iconUrl);
				}
			});
		};

		if (object.fds != null) {
			await Promise.all(object.fds.map(async (subFolder) => {
				await addFolder(subFolder as VirtualFolderJson & VirtualFolderLinkJson);
			}));
		}
		if (object.fls != null) {
			await Promise.all(object.fls.map(async (file) => {
				await addFile(file as VirtualFileJson & VirtualFileLinkJson);
			}));
		}
	}

	/**
	 * Calls the storage manager's store function with this root's data as a string.
	 */
	// eslint-disable-next-line @typescript-eslint/require-await
	async saveData() {
		if (!this.initiated || !this.systemManager.virtualDriveConfig.saveData)
			return;

		const data = this.toString();

		if (data == null)
			return;

		try {
			this.storage.store(VirtualDriveStorage.KEY, data);
		} catch (error) {
			console.error(error);
			this.emit(VirtualRoot.ERROR_EVENT, {
				message: "Failed to save data",
			});
		}
	}

	/**
	 * Initializes this root by loading the default data and then the user's data on top.
	 */
	async init(): Promise<this> {
		this.initiated = false;

		// Load default data
		this.loadedDefaultData = false;
		await this.setAlias("/");
		await this.loadDefaultData();
		this.loadedDefaultData = true;

		// Load user's data
		await this.loadData();
		this.initiated = true;

		return this;
	}

	/**
	 * Adds a shortcut to a file or folder.
	 */
	addShortcut(name: string, destination: VirtualFile | VirtualFileLink | VirtualFolder | VirtualFolderLink) {
		this.shortcuts[name] = destination;
		return this;
	}

	/**
	 * Removes a shortcut to a file or folder.
	 */
	removeShortcut(name: string) {
		delete this.shortcuts[name];
		return this;
	}

	async readSource(source: string) {
		return await fetch(source).then((response) => {
			if (!response.ok) {
				console.error("Error while reading file", response.body);
				return null;
			}

			return response.text();
		}).catch((error) => {
			console.error("Error while reading file", error);
			return null;
		});
	}

	/**
	 * Tells the storage manager to clear all data and reloads the window.
	 */
	reset() {
		if (window.confirm("Are you sure you want to reset all your data?")) {
			this.systemManager.storage.clear();
			window.location.reload();
		}
	}

	static isValidIdentifier(id: string) {
		return /^(?!\.{1,2}$)[^/]+$/.test(id) && new TextEncoder().encode(id).length <= 255;
	}

	static isValidFileId(id: string) {
		return VirtualRoot.isValidIdentifier(id);
	}

	static isValidFolderName(name: string) {
		return VirtualRoot.isValidIdentifier(name);
	}

	override get path() {
		return "";
	}

	override get displayPath() {
		return "/";
	}

	override toJSON(): VirtualRootJson | null {
		const object = super.toJSON() as VirtualRootJson | null;

		if (object == null)
			return null;

		if (Object.entries(this.shortcuts).length > 0) {
			object.scs = {};

			for (const [key, value] of Object.entries(this.shortcuts)) {
				if (!value.root)
					object.scs[key] = value.absolutePath;
			}
		}

		return object;
	}

	override toString(): string | null {
		const json = this.toJSON();

		if (json == null)
			return null;

		return JSON.stringify(json);
	}
}