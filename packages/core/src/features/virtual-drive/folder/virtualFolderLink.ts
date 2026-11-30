import { VirtualFolder } from ".";
import { MaybePromise } from "@prozilla-os/shared";
import { VirtualFolderJson } from "./virtualFolder";

export interface VirtualFolderLinkJson extends VirtualFolderJson {
	lnk: string;
}

/**
 * A link that points to a virtual folder.
 */
export class VirtualFolderLink extends VirtualFolder {
	linkedPath?: string;
	private isValidPath = false;

	constructor(name: string, linkedFolder?: VirtualFolder) {
		super(name);
		this.setLinkedFolder(linkedFolder);
	}

	setLinkedFolder(folder: VirtualFolder | undefined): this {
		this.linkedFolder = folder;
		this.isValidPath = folder !== undefined;

		if (folder !== undefined) {
			this.linkedPath = folder.path;
			this.type = folder.type;
		}

		return this;
	}

	async setLinkedPath(path: string): Promise<this> {
		this.linkedPath = path;
		const target = await this.parent?.navigateToFolder(path);
		return this.setLinkedFolder(target ?? undefined);
	}

	isValid(): boolean {
		return this.isValidPath;
	}

	override getIconUrl(): string {
		if (this.iconUrl != null)
			return this.iconUrl;

		if (this.isValid() && this.linkedFolder?.iconUrl)
			return this.linkedFolder.iconUrl;

		const { skin } = this.requireRoot().systemManager;
		return skin.folderIcons.link ?? skin.folderIcons.generic;
	}

	override toJSON(): VirtualFolderLinkJson | null {
		if (this.linkedPath == null)
			return null;

		const object = {
			nam: this.name,
			lnk: this.linkedPath,
			ico: this.iconUrl,
		};

		return object;
	}

	override isLink(): this is VirtualFolderLink {
		return true;
	}

	// Point certain methods to linked folder

	override setAlias(alias: string, commit: false): this
	override setAlias(alias: string, commit?: true): Promise<this>
	override setAlias(alias: string, commit = true): MaybePromise<this> {
		if (!this.isValid() || this.linkedFolder == null)
			return commit ? Promise.resolve(this) : this;
	
		if (commit)
			return this.linkedFolder.setAlias(alias, true).then(() => this);
	
		this.linkedFolder.setAlias(alias, false);
		return this;
	}

	override async createFile(...args: Parameters<VirtualFolder["createFile"]>) {
		if (this.isValid())
			await this.linkedFolder?.createFile(...args);
		return this;
	}

	override async createFolder(...args: Parameters<VirtualFolder["createFolder"]>) {
		if (this.isValid())
			await this.linkedFolder?.createFolder(...args);
		return this;
	}

	override async hasFile(...args: Parameters<VirtualFolder["hasFile"]>): ReturnType<VirtualFolder["hasFile"]> {
		return this.isValid() ? await this.linkedFolder?.hasFile(...args) ?? false : false;
	}

	override async hasFolder(...args: Parameters<VirtualFolder["hasFolder"]>): ReturnType<VirtualFolder["hasFolder"]> {
		return this.isValid() ? await this.linkedFolder?.hasFolder(...args) ?? false : false;
	}

	override async findFile(...args: Parameters<VirtualFolder["findFile"]>): ReturnType<VirtualFolder["findFile"]> {
		return this.isValid() ? await this.linkedFolder?.findFile(...args) ?? null : null;
	}

	override async findFolder(...args: Parameters<VirtualFolder["findFolder"]>): ReturnType<VirtualFolder["findFolder"]> {
		return this.isValid() ? this.linkedFolder?.findFolder(...args) ?? null : null;
	}

	override async getFiles(...args: Parameters<VirtualFolder["getFiles"]>): ReturnType<VirtualFolder["getFiles"]> {
		return this.isValid() ? await this.linkedFolder?.getFiles(...args) ?? [] : [];
	}

	override async getFolders(...args: Parameters<VirtualFolder["getFolders"]>): ReturnType<VirtualFolder["getFolders"]> {
		return this.isValid() ? await this.linkedFolder?.getFolders(...args) ?? [] : [];
	}

	override open(...args: Parameters<VirtualFolder["open"]>): ReturnType<VirtualFolder["open"]> {
		return this.isValid() ? this.linkedFolder?.open(...args) : null;
	}

	override async getItemCount(...args: Parameters<VirtualFolder["getItemCount"]>): ReturnType<VirtualFolder["getItemCount"]> {
		return this.isValid() ? await this.linkedFolder?.getItemCount(...args) ?? 0 : 0;
	}
}