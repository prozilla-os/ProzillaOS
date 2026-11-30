import { VirtualFile } from "../file";
import { VirtualBaseEvents } from "../virtualBase";
import { VirtualFolder } from "./virtualFolder";

export abstract class LazyVirtualFolder<E extends VirtualBaseEvents = VirtualBaseEvents> extends VirtualFolder<E> {
	#loadedFiles = false;
	#loadedFolders = false;

	override async getFiles(showHidden?: boolean): Promise<VirtualFile[]> {
		if (!this.#loadedFiles) {
			this.files = await this.loadFiles();
			this.#loadedFiles = true;
		}

		return await super.getFiles(showHidden);
	}

	override async getFolders(showHidden?: boolean): Promise<VirtualFolder[]> {
		if (!this.#loadedFolders) {
			this.subFolders = await this.loadFolders();
			this.#loadedFolders = true;
		}

		return await super.getFolders(showHidden);
	}

	protected abstract loadFiles(): Promise<VirtualFile[]>;

	protected abstract loadFolders(): Promise<VirtualFolder[]>;

}