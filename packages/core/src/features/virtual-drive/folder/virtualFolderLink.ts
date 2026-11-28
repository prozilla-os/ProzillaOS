import { VirtualFolder } from ".";
import { VirtualFolderJson } from "./virtualFolder";

export interface VirtualFolderLinkJson extends VirtualFolderJson {
	lnk: string;
}

/**
 * A link that points to a virtual folder.
 */
export class VirtualFolderLink extends VirtualFolder {
	linkedPath?: string;
	#isValid = false;

	constructor(name: string, linkedFolder?: VirtualFolder) {
		super(name);
		this.setLinkedFolder(linkedFolder ?? null);
	}

	setLinkedFolder(folder: VirtualFolder | null): this {
		this.linkedFolder = folder;
		this.#isValid = folder !== null;

		if (folder !== null) {
			this.linkedPath = folder.path;
			this.type = folder.type;
		}

		return this;
	}

	async setLinkedPath(path: string): Promise<this> {
		if (this.linkedFolder && this.linkedFolder.path === path)
			return this;

		const target = await this.navigate(path);

		if (target instanceof VirtualFolder) {
			this.setLinkedFolder(target);
		} else {
			this.linkedFolder = null;
		}

		this.#isValid = !this.linkedPath || this.linkedFolder != null;

		return this;
	}

	isValid(): boolean {
		return this.#isValid;
	}

	override getIconUrl(): string {
		if (this.iconUrl != null)
			return this.iconUrl;

		if (this.isValid() && this.linkedFolder?.iconUrl)
			return this.linkedFolder.iconUrl;

		const { skin } = this.getRoot().systemManager;
		return skin.folderIcons.link ?? skin.folderIcons.generic;
	}

	override toJSON(): VirtualFolderLinkJson | null {
		if (this.linkedPath == null)
			return null;

		const object = {
			nam: this.name,
			lnk: this.linkedPath,
		};

		return object;
	}

	override isLink(): this is VirtualFolderLink {
		return true;
	}

	// Point certain methods to linked folder

	override async setAlias(...args: Parameters<VirtualFolder["setAlias"]>) {
		if (this.isValid())
			await this.linkedFolder?.setAlias(...args);
		return this;
	}

	override async createFile(...args: Parameters<VirtualFolder["createFile"]>) {
		if (this.isValid())
			await this.linkedFolder?.createFile(...args);
		return this;
	}

	override async createFiles(...args: Parameters<VirtualFolder["createFiles"]>) {
		if (this.isValid())
			await this.linkedFolder?.createFiles(...args);
		return this;
	}

	override async createFolder(...args: Parameters<VirtualFolder["createFolder"]>) {
		if (this.isValid())
			await this.linkedFolder?.createFolder(...args);
		return this;
	}

	override async createFolders(...args: Parameters<VirtualFolder["createFolders"]>) {
		if (this.isValid())
			await this.linkedFolder?.createFolders(...args);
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

	override async findSubFolder(...args: Parameters<VirtualFolder["findSubFolder"]>): ReturnType<VirtualFolder["findSubFolder"]> {
		return this.isValid() ? this.linkedFolder?.findSubFolder(...args) ?? null : null;
	}

	override async getFiles(...args: Parameters<VirtualFolder["getFiles"]>): ReturnType<VirtualFolder["getFiles"]> {
		return this.isValid() ? await this.linkedFolder?.getFiles(...args) ?? [] : [];
	}

	override async getSubFolders(...args: Parameters<VirtualFolder["getSubFolders"]>): ReturnType<VirtualFolder["getSubFolders"]> {
		return this.isValid() ? await this.linkedFolder?.getSubFolders(...args) ?? [] : [];
	}

	override open(...args: Parameters<VirtualFolder["open"]>): ReturnType<VirtualFolder["open"]> {
		return this.isValid() ? this.linkedFolder?.open(...args) : null;
	}

	override async getItemCount(...args: Parameters<VirtualFolder["getItemCount"]>): ReturnType<VirtualFolder["getItemCount"]> {
		return this.isValid() ? await this.linkedFolder?.getItemCount(...args) ?? 0 : 0;
	}
}