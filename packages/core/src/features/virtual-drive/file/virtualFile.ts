import { MaybePromise } from "@prozilla-os/shared";
import { AUDIO_EXTENSIONS, FILE_SCHEMES, IMAGE_EXTENSIONS, VIDEO_EXTENSIONS } from "../../../constants/virtualDrive.const";
import { downloadUrl } from "../../_utils";
import { WindowsManager } from "../../windows/windowsManager";
import { VirtualBase, VirtualBaseEvents, VirtualBaseJson } from "../virtualBase";
import { VirtualRoot } from "../root/virtualRoot";

export interface VirtualFileJson extends VirtualBaseJson {	
	ext?: string;
	cnt?: string;
	src?: string;
}

export interface VirtualFileEvents extends VirtualBaseEvents {
	contentChange: [VirtualFile];
}

/**
 * A virtual file that can be stored inside a folder.
 */
export class VirtualFile extends VirtualBase<VirtualFileEvents> {
	/** The extension of this file. */
	extension?: string;
	/** The URL of the source of this file. */
	source?: string;
	/** The content of this file. */
	content?: string;

	static NON_TEXT_EXTENSIONS = [
		"png",
	];

	static readonly CONTENT_CHANGE_EVENT = "contentChange";

	constructor(name: string, extension?: string) {
		super(name);
		this.extension = extension;

		const id = VirtualFile.joinId(name, extension);
		if (!VirtualRoot.isValidFileId(id))
			throw new Error(`Invalid file name: ${id}`);
	}

	setSource(source: string, commit: false): this
	setSource(source: string, commit?: true): Promise<this>
	/**
	 * Sets the source of this file and removes the content.
	 */
	setSource(source: string, commit = true): MaybePromise<this> {
		if (this.source === source || !this.canBeEdited)
			return commit ? Promise.resolve(this) : this;

		this.source = source;
		this.content = undefined;
		this.markAsEdited();

		this.emit(VirtualFile.CONTENT_CHANGE_EVENT, this);
		return commit ? this.commit() : this;
	}
	
	async append(content: string | string[], commit = true): Promise<this> {
		if (typeof content !== "string")
			content = content.join("\n");

		const currentContent = await this.read() ?? "";
		const newContent = currentContent + content;

		return commit ? this.write(newContent) : this.write(newContent, false);
	}

	write(content: string | string[], commit: false): this
	write(content: string | string[], commit?: true): Promise<this>
	/**
	 * Sets the content of this file and removes the source.
	 */
	write(content: string | string[], commit = true): MaybePromise<this> {
		if (typeof content !== "string")
			content = content.join("\n");

		if (this.content === content || !this.canBeEdited)
			return commit ? Promise.resolve(this) : this;

		this.content = content;
		this.source = undefined;
		this.markAsEdited();

		this.emit(VirtualFile.CONTENT_CHANGE_EVENT, this);
		return commit ? this.commit() : this;
	}

	override get id() {
		return VirtualFile.joinId(this.name, this.extension);
	}

	/**
	 * Splits a file identifier into a name and extension.
	 * @param id - The file identifier.
	 * @returns The name and extension of the file.
	 */
	static splitId(id: string): {
		name: string;
		extension?: string;
	} {
		const lastDotIndex = id.lastIndexOf(".");

		if (lastDotIndex <= 0 || lastDotIndex == id.length - 1)
			return { name: id, extension: undefined };


		const name = id.substring(0, lastDotIndex);
		const extension = id.substring(lastDotIndex + 1);
		return { name, extension: extension !== "" ? extension : undefined };
	}

	/**
	 * Combines a file name and extension into a file identifier.
	 * @param name - The name of the file.
	 * @param extension - The extension of the file.
	 * @returns The file identifier.
	 */
	static joinId(name: string, extension?: string) {
		return extension === undefined || extension.trim() === "" ? name : `${name}.${extension}`;
	}

	/**
	 * Opens this file in an app associated with its extension.
	 */
	open(windowsManager: WindowsManager): object | null {
		return windowsManager.openFile(this);
	}

	/**
	 * Reads the contents of this file.
	 */
	async read(): Promise<string | null> {
		if (this.isDeleted)
			return null;
		if (this.content != null)
			return this.content;
		if (this.source == null)
			return null;

		const isText = this.extension == null || !VirtualFile.NON_TEXT_EXTENSIONS.includes(this.extension);

		if (!isText)
			return this.source;

		return await this.requireRoot().readSource(this.source);
	}

	override isFile(): this is VirtualFile {
		return true;
	}

	override getIconUrl() {
		if (this.isDeleted)
			return super.getIconUrl();

		if (this.iconUrl != null)
			return this.iconUrl;

		const { skin, appsConfig } = this.requireRoot().systemManager;

		if (this.source != null) {
			if (this.extension != null) {
				if (IMAGE_EXTENSIONS.includes(this.extension)) {
					return this.source;
				} else if (VIDEO_EXTENSIONS.includes(this.extension)) {
					return skin.fileIcons.video ?? skin.fileIcons.generic;
				} else if (AUDIO_EXTENSIONS.includes(this.extension)) {
					return skin.fileIcons.audio ?? skin.fileIcons.generic;
				}
			} else if (this.source.startsWith(FILE_SCHEMES.app)) {
				const app = appsConfig.getAppById(VirtualFile.removeFileScheme(this.source));

				if (app?.iconUrl != null)
					return app.iconUrl;
			} else if (this.source.startsWith(FILE_SCHEMES.external) && skin.fileIcons.external != null) {
				return skin.fileIcons.external;
			}
		}

		let iconUrl = null;

		switch (this.extension) {
			case "txt":
			case "md":
				iconUrl = skin.fileIcons.text ?? skin.fileIcons.generic;
				break;
			case "xml":
			case "js":
			case "json":
			case "jsx":
			case "ts":
			case "tsx":
			case "css":
			case "html":
			case "yml":
				iconUrl = skin.fileIcons.code ?? skin.fileIcons.generic;
				break;
			default:
				iconUrl = skin.fileIcons.generic;
				break;
		}

		return iconUrl;
	}

	getType(): string {
		let type = "";

		if (this.extension == null) return "Unknown file";

		switch (this.extension) {
			case "png":
				type = "PNG Image";
				break;
			case "txt":
				type = "Text";
				break;
			case "md":
				type = "Markdown source";
				break;
			case "xml":
				type = "XML source";
				break;
		}

		return `${type} file (.${this.extension.toLowerCase()})`.trim();
	}

	download() {
		if (!this.isDownloadable()) {
			return;
		}

		try {
			if (this.source != null) {
				downloadUrl(this.source, this.id);
			} else if (this.content != null) {
				const blob = new Blob([this.content], { type: "text/plain" });
				const url = window.URL.createObjectURL(blob);
				downloadUrl(url, this.id);
				window.URL.revokeObjectURL(url);
			}
		} catch (error) {
			console.error("Error while downloading file:", error);
		}
	}

	isDownloadable(): boolean {
		if (this.content != null) {
			return true;
		} else if (this.source != null) {
			return !this.source.startsWith(FILE_SCHEMES.external) && !this.source.startsWith(FILE_SCHEMES.app);
		}
		return false;
	}

	toJSON(): VirtualFileJson | null {
		// Don't return file if it can't or hasn't been edited
		if (!this.canBeEdited || (this.editedByUser == null || !this.editedByUser))
			return null;

		const object: VirtualFileJson | null = super.toJSON();

		if (object == null)
			return null;
		
		if (this.extension != null) {
			object.ext = this.extension;
		}

		if (this.content != null) {
			object.cnt = this.content;
		} else if (this.source != null) {
			object.src = this.source;
		}

		return object;
	}

	static removeFileScheme(source: string) {
		const scheme = Object.values(FILE_SCHEMES).find((scheme) => source.startsWith(scheme));
		return scheme ? source.slice(scheme.length) : source;
	}
}