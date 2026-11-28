import { VirtualFile } from ".";
import { VirtualFileJson } from "./virtualFile";

export interface VirtualFileLinkJson extends VirtualFileJson {
	lnk: string;
}

/**
 * A link that points to a virtual file.
 */
export class VirtualFileLink extends VirtualFile {
	linkedPath?: string;
	#isValid = false;

	constructor(name: string, linkedFile?: VirtualFile) {
		super(name);
		this.setLinkedFile(linkedFile ?? null);
	}

	setLinkedFile(file: VirtualFile | null): this {
		this.linkedFile = file;
		this.#isValid = file !== null;

		if (file !== null) {
			this.linkedPath = file.path;
			this.extension = file.extension;
			this.content = file.content;
			this.source = file.source;
		}
		
		return this;
	}

	async setLinkedPath(path: string): Promise<this> {
		if (this.linkedFile && this.linkedFile.path === path)
			return this;

		const target = await this.parent?.navigate(path);

		if (target instanceof VirtualFile) {
			this.setLinkedFile(target);
		} else {
			this.linkedFile = null;
		}

		this.#isValid = !this.linkedPath || this.linkedFile != null;

		return this;
	}

	isValid(): boolean {
		return this.#isValid;
	}

	override toJSON(): VirtualFileLinkJson | null {
		if (this.linkedPath == null)
			return null;

		const object = {
			nam: this.name,
			lnk: this.linkedPath,
		};

		return object;
	}

	override isLink(): this is VirtualFileLink {
		return true;
	}

	// Point certain methods to linked file

	override async setAlias(...args: Parameters<VirtualFile["setAlias"]>) {
		if (this.isValid())
			await this.linkedFile?.setAlias(...args);
		return this;
	}

	override async setSource(...args: Parameters<VirtualFile["setSource"]>) {
		if (this.isValid())
			await this.linkedFile?.setSource(...args);
		return this;
	}

	override async write(...args: Parameters<VirtualFile["write"]>) {
		if (this.isValid())
			await this.linkedFile?.write(...args);
		return this;
	}

	override get id() {
		return this.isValid() ? this.linkedFile?.id ?? "" : "";
	}

	override open(...args: Parameters<VirtualFile["open"]>): ReturnType<VirtualFile["open"]>  {
		if (this.isValid()) return this.linkedFile?.open(...args) as ReturnType<VirtualFile["open"]>;
		return null;
	}

	override async read(...args: Parameters<VirtualFile["read"]>): Promise<string | null | undefined>  {
		if (this.isValid())
			return await this.linkedFile?.read(...args);
	}

	override getIconUrl(...args: Parameters<VirtualFile["getIconUrl"]>): ReturnType<VirtualFile["getIconUrl"]>  {
		const { skin } = this.getRoot().systemManager;
		const defaultIconUrl = skin.fileIcons.generic;

		if (this.isValid()) {
			return this.iconUrl ?? this.linkedFile?.getIconUrl(...args) ?? defaultIconUrl;
		} else {
			return defaultIconUrl;
		}
	}
}