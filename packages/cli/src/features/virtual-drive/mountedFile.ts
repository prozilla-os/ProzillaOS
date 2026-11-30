import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { MaybePromise } from "@prozilla-os/shared";
import { MEDIA_EXTENSIONS, VirtualBase, VirtualFile, VirtualRoot } from "@prozilla-os/core";
import { MountedFolder } from "./mountedFolder";
import { readFile, rm, writeFile } from "node:fs/promises";
import { moveOnDisk } from "./mount.utils";

export class MountedFile extends VirtualFile {
	private hostPath: string;

	public constructor(name: string, extension: string | undefined, hostPath: string) {
		super(name, extension);
		this.hostPath = hostPath;
		this.updateSource();
	}

	public static isTextExtension(extension?: string) {
		return extension == null || !MEDIA_EXTENSIONS.includes(extension.toLowerCase());
	}

	private updateSource() {
		this.source = MountedFile.isTextExtension(this.extension)
			? undefined
			: pathToFileURL(this.hostPath).href;
	}

	public move(hostPath: string) {
		this.hostPath = hostPath;
		this.updateSource();
	}

	public override async read() {
		if (this.isDeleted)
			return null;
		if (this.content != null)
			return this.content;

		if (!MountedFile.isTextExtension(this.extension))
			return this.source ?? null;

		try {
			return await readFile(this.hostPath, "utf8");
		} catch (error) {
			console.error(`Error while reading mounted file "${this.hostPath}"\n`, error);
			return null;
		}
	}

	public override write(content: string | string[], commit: false): this
	public override write(content: string | string[], commit?: true): Promise<this>
	public override write(content: string | string[], commit = true): MaybePromise<this> {
		if (!this.canBeEdited)
			return commit ? Promise.resolve(this) : this;

		if (!MountedFile.isTextExtension(this.extension))
			throw new Error("Cannot write text to a binary file");

		this.content = typeof content === "string" ? content : content.join("\n");
		this.emit(VirtualFile.CONTENT_CHANGE_EVENT, this);
		return commit ? this.commit() : this;
	}

	public override async commit() {
		if (!this.canBeEdited)
			return this;

		if (this.parent instanceof MountedFolder) {
			if (!VirtualRoot.isValidFileId(this.id))
				throw new Error(`Invalid file name: "${this.id}"`);

			const target = join(this.parent.hostPath, this.id);

			if (target !== this.hostPath) {
				await moveOnDisk(this.hostPath, target);
				this.move(target);
			}
		}

		const content = this.content;
		if (content != null) {
			await writeFile(this.hostPath, content, "utf8");
			if (this.content === content)
				this.content = undefined;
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

		await rm(this.hostPath, { force: true });
		this.isDeleted = true;

		if (this.alias != null)
			parent.requireRoot().removeShortcut(this.alias);

		await parent.remove(this);
	}

	public override toJSON() {
		return null;
	}
}