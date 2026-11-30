import { MaybePromise } from "@prozilla-os/shared";
import { VirtualFile } from "../file";
import { VirtualBaseEvents } from "../virtualBase";
import { VirtualFolder, VirtualFolderJson } from "./virtualFolder";


export interface LazyVirtualFolderEvents extends VirtualBaseEvents {
	filesLoad: [VirtualFile[]];
	foldersLoad: [VirtualFolder[]];
}

export abstract class LazyVirtualFolder<E extends LazyVirtualFolderEvents = LazyVirtualFolderEvents> extends VirtualFolder<E> {
	private loadFilesTask?: Promise<void>;
	private loadFoldersTask?: Promise<void>;

	static readonly FILES_LOAD_EVENT = "filesLoad";
	static readonly FOLDERS_LOAD_EVENT = "foldersLoad";

	override async getFiles(showHidden?: boolean): Promise<VirtualFile[]> {
		const load = this.loadFilesTask ??= Promise.resolve()
			.then(() => this.loadFiles())
			.then((files) => {
				this.files = files;
				this.emit(LazyVirtualFolder.FILES_LOAD_EVENT, files);
			});

		try {
			await load;
		} catch (error) {
			this.loadFilesTask = undefined;
			throw error;
		}

		return await super.getFiles(showHidden);
	}

	override async getFolders(showHidden?: boolean): Promise<VirtualFolder[]> {
		const load = this.loadFoldersTask ??= Promise.resolve()
			.then(() => this.loadFolders())
			.then((folders) => {
				this.subFolders = folders;
				this.emit(LazyVirtualFolder.FOLDERS_LOAD_EVENT, folders);
			});

		try {
			await load;
		} catch (error) {
			this.loadFoldersTask = undefined;
			throw error;
		}

		return await super.getFolders(showHidden);
	}

	protected abstract loadFiles(): MaybePromise<VirtualFile[]>;

	protected abstract loadFolders(): MaybePromise<VirtualFolder[]>;

	invalidate() {
		this.loadFilesTask = undefined;
		this.loadFoldersTask = undefined;
	}

	override toJSON(): VirtualFolderJson | null {
		return null;
	}

}