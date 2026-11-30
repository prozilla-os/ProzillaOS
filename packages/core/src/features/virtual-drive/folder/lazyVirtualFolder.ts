import { MaybePromise } from "@prozilla-os/shared";
import { VirtualFile } from "../file";
import { VirtualBaseEvents } from "../virtualBase";
import { VirtualFolder, VirtualFolderJson } from "./virtualFolder";


export interface LazyVirtualFolderEvents extends VirtualBaseEvents {
	filesLoad: [VirtualFile[]];
	foldersLoad: [VirtualFolder[]];
}

export abstract class LazyVirtualFolder<E extends LazyVirtualFolderEvents = LazyVirtualFolderEvents> extends VirtualFolder<E> {
	#loadedFiles = false;
	#loadedFolders = false;

	static readonly FILES_LOAD_EVENT = "filesLoad";
	static readonly FOLDERS_LOAD_EVENT = "foldersLoad";

	override async getFiles(showHidden?: boolean): Promise<VirtualFile[]> {
		if (!this.#loadedFiles) {
			this.files = await this.loadFiles();
			this.#loadedFiles = true;
			this.emit(LazyVirtualFolder.FILES_LOAD_EVENT, this.files);
		}

		return await super.getFiles(showHidden);
	}

	override async getFolders(showHidden?: boolean): Promise<VirtualFolder[]> {
		if (!this.#loadedFolders) {
			this.subFolders = await this.loadFolders();
			this.#loadedFolders = true;
			this.emit(LazyVirtualFolder.FOLDERS_LOAD_EVENT, this.subFolders);
		}

		return await super.getFolders(showHidden);
	}

	protected abstract loadFiles(): MaybePromise<VirtualFile[]>;

	protected abstract loadFolders(): MaybePromise<VirtualFolder[]>;

	override toJSON(): VirtualFolderJson | null {
		return null;
	}

}