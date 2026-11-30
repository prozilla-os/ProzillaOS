import { VirtualFile } from ".";
import { MaybePromise } from "@prozilla-os/shared";
import { VirtualFileJson } from "./virtualFile";

export interface VirtualFileLinkJson extends VirtualFileJson {
	lnk: string;
}

/**
 * A link that points to a virtual file.
 */
export class VirtualFileLink extends VirtualFile {
	linkedPath?: string;
	private isValidPath = false;

	constructor(name: string, linkedFile?: VirtualFile) {
		super(name);
		this.setLinkedFile(linkedFile);
	}

	setLinkedFile(file: VirtualFile | undefined): this {
		this.linkedFile = file;
		this.isValidPath = file != undefined;

		if (file !== undefined) {
			this.linkedPath = file.path;
			this.extension = file.extension;
			this.content = file.content;
			this.source = file.source;
		}
		
		return this;
	}

	async setLinkedPath(path: string): Promise<this> {
		this.linkedPath = path;
		const target = await this.parent?.navigateToFile(path);
		return this.setLinkedFile(target ?? undefined);
	}

	isValid(): boolean {
		return this.isValidPath;
	}

	override toJSON(): VirtualFileLinkJson | null {
		if (this.linkedPath == null)
			return null;

		const object = {
			nam: this.name,
			lnk: this.linkedPath,
			ico: this.iconUrl,
		};

		return object;
	}

	override isLink(): this is VirtualFileLink {
		return true;
	}

	// Point certain methods to linked file

	override setAlias(alias: string, commit: false): this
	override setAlias(alias: string, commit?: true): Promise<this>
	override setAlias(alias: string, commit = true): MaybePromise<this> {
		if (!this.isValid() || this.linkedFile == null)
			return commit ? Promise.resolve(this) : this;

		if (commit)
			return this.linkedFile.setAlias(alias, true).then(() => this);

		this.linkedFile.setAlias(alias, false);
		return this;
	}

	override setSource(source: string, commit: false): this
	override setSource(source: string, commit?: true): Promise<this>
	override setSource(source: string, commit = true): MaybePromise<this> {
		if (!this.isValid() || this.linkedFile == null)
			return commit ? Promise.resolve(this) : this;

		if (commit)
			return this.linkedFile.setSource(source, true).then(() => this);

		this.linkedFile.setSource(source, false);
		return this;
	}

	override write(content: string | string[], commit: false): this
	override write(content: string | string[], commit?: true): Promise<this>
	override write(content: string | string[], commit = true): MaybePromise<this> {
		if (!this.isValid() || this.linkedFile == null)
			return commit ? Promise.resolve(this) : this;

		if (commit)
			return this.linkedFile.write(content, true).then(() => this);

		this.linkedFile.write(content, false);
		return this;
	}

	override get id() {
		return this.isValid() ? this.linkedFile?.id ?? "" : "";
	}

	override open(...args: Parameters<VirtualFile["open"]>): ReturnType<VirtualFile["open"]>  {
		if (this.isValid()) return this.linkedFile?.open(...args) as ReturnType<VirtualFile["open"]>;
		return null;
	}

	override async read(...args: Parameters<VirtualFile["read"]>): Promise<string | null>  {
		return this.isValid() ? await this.linkedFile?.read(...args) ?? null : null;
	}

	override getIconUrl(...args: Parameters<VirtualFile["getIconUrl"]>): ReturnType<VirtualFile["getIconUrl"]>  {
		const { skin } = this.requireRoot().systemManager;
		const defaultIconUrl = skin.fileIcons.generic;

		if (this.isValid()) {
			return this.iconUrl ?? this.linkedFile?.getIconUrl(...args) ?? defaultIconUrl;
		} else {
			return defaultIconUrl;
		}
	}
}