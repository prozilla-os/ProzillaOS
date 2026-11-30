import { VirtualRoot } from "./root/virtualRoot";
import { VirtualFile, VirtualFileLink } from "./file";
import { VirtualFolder, VirtualFolderLink } from "./folder";
import { EventEmitter, MaybePromise } from "@prozilla-os/shared";

export interface VirtualBaseJson {
	nam: string;
	ico?: string;
}

export interface VirtualBaseEvents {
	commit: [];
}

export class VirtualBase<E extends VirtualBaseEvents = VirtualBaseEvents> extends EventEmitter<E & Record<keyof E, unknown[]>> {
	/** The name of this item. */
	name: string;
	/** The alias of this item. */
	alias?: string;
	/** The folder this item is in. */
	parent?: VirtualFolder;
	/** Whether this item is protected from changes. */
	isProtected?: boolean;
	/** The URL of the icon of this item. */
	iconUrl?: string;
	/** The file this item links to. */
	linkedFile?: VirtualFile;
	/** The folder this item links to. */
	linkedFolder?: VirtualFolder;
	/** Whether this item has been edited by the user. */
	editedByUser?: boolean;
	/** Whether this item is the root folder. */
	isRoot?: boolean;
	/** The root folder. */
	root?: VirtualRoot;
	/** Whether this item has been deleted. */
	isDeleted: boolean;

	static readonly COMMIT_EVENT = "commit";

	constructor(name: string) {
		super();
		this.name = name;
		this.isDeleted = false;
	}

	get id() {
		return this.name;
	}

	setName(name: string, commit: false): this
	setName(name: string, commit?: true): Promise<this>
	setName(name: string, commit = true): MaybePromise<this> {
		if (this.name === name || !this.canBeEdited)
			return commit ? Promise.resolve(this) : this;

		this.name = name;
		this.markAsEdited();

		return commit ? this.commit() : this;
	}

	setAlias(alias: string, commit: false): this
	setAlias(alias: string, commit?: true): Promise<this>
	setAlias(alias: string, commit = true): MaybePromise<this> {
		if (this.alias === alias || !this.canBeEdited)
			return commit ? Promise.resolve(this) : this;

		if (this.isFile() || this.isFolder()) {
			const root = this.requireRoot();

			if (this.alias != null)
				root.removeShortcut(this.alias);

			root.addShortcut(alias, this);
		}

		this.alias = alias;
		this.markAsEdited();

		return commit ? this.commit() : this;
	}

	setParent(parent: VirtualFolder, commit: false): this
	setParent(parent: VirtualFolder, commit?: true): Promise<this>
	setParent(parent: VirtualFolder, commit = true): MaybePromise<this> {
		if (this.parent === parent || !this.canBeEdited)
			return commit ? Promise.resolve(this) : this;

		this.parent = parent;
		this.markAsEdited();

		return commit ? this.commit() : this;
	}

	setProtected(value: boolean): this {
		if (!this.canBeEdited)
			return this;

		this.isProtected = value;
		return this;
	}

	setIconUrl(iconUrl: string | undefined, commit: false): this
	setIconUrl(iconUrl: string | undefined, commit?: true): Promise<this>
	setIconUrl(iconUrl: string | undefined, commit = true): MaybePromise<this> {
		if (this.iconUrl === iconUrl || !this.canBeEdited)
			return commit ? Promise.resolve(this) : this;

		this.iconUrl = iconUrl;
		this.markAsEdited();

		return commit ? this.commit() : this;
	}

	getIconUrl(): string {
		if (this.isDeleted) {
			const systemManager = this.parent?.requireRoot().systemManager;

			if (!systemManager)
				return "";

			return systemManager.skin.fileIcons.generic;
		}

		if (this.iconUrl != null) return this.iconUrl;
		if (this.linkedFile?.iconUrl != null) return this.linkedFile.iconUrl;
		if (this.linkedFolder?.iconUrl != null) return this.linkedFolder.iconUrl;

		const { skin } = this.requireRoot().systemManager;

		return skin.fileIcons.generic;
	}

	getType(): string {
		return "None";
	}

	/**
	 * Tries to delete this item.
	 */
	async delete() {
		if (!this.canBeEdited)
			return;

		const parent = this.parent;

		if (parent == null)
			return;

		if (this.isFolder() || this.isFile())
			await parent.remove(this);
		this.isDeleted = true;
		
		const root = parent.requireRoot();
		if (this.alias)
			root.removeShortcut(this.alias);

		await this.commit(root);
	}

	async commit(root?: VirtualRoot): Promise<this> {
		if (root == null) {
			if (this.isDeleted)
				return this;

			root = this.requireRoot();
		}

		if (root.loadedDefaultData)
			this.editedByUser = true;

		await root.saveData();
		this.emit(VirtualBase.COMMIT_EVENT);
		return this;
	}

	protected markAsEdited(): void {
		if (this.getRoot()?.loadedDefaultData)
			this.editedByUser = true;
	}

	/**
	 * Opens this item in the appropriate application.
	 */
	open(..._args: unknown[]): unknown {
		return null;
	};

	/**
	 * Returns the path of this item.
	 */
	get path(): string {
		return this.alias ?? this.displayPath;
	}

	/**
	 * Returns path without using this item's alias.
	 */
	get displayPath() {
		return this.parent?.path + "/" + this.id;
	}

	/**
	 * Returns path without using any aliases.
	 */
	get absolutePath(): string {
		if (this.parent?.isRoot) {
			return "/" + this.id;
		} else {
			return this.parent?.absolutePath + "/" + this.id;
		}
	}

	/**
	 * Returns whether this can be edited in its current state.
	 */
	get canBeEdited(): boolean {
		if (this.isDeleted)
			return false;

		const isProtected = this.isProtected && this.requireRoot().loadedDefaultData;

		if (!isProtected && this.parent != null) {
			return this.parent.canBeEdited;
		} else {
			return !isProtected;
		}
	}

	/**
	 * Returns the root folder.
	 */
	requireRoot(): VirtualRoot {
		const root = this.getRoot();
		if (root == null)
			throw new Error("Root not found");
		return root;
	}

	/**
	 * Returns the root folder.
	 */
	getRoot(): VirtualRoot | null {
		return this.root ?? this.parent?.getRoot() ?? null;
	}

	isFile(): this is VirtualFile {
		return false;
	}

	isFolder(): this is VirtualFolder {
		return false;
	}

	isLink(): this is VirtualFileLink | VirtualFolderLink {
		return false;
	}

	toJSON(): VirtualBaseJson | null {
		if (this.isDeleted)
			return null;

		const object = {
			nam: this.name,
			ico: this.iconUrl,
		};

		return object;
	}

	toString(): string | null {
		const json = this.toJSON();

		if (json == null)
			return null;

		return JSON.stringify(json);
	}
}