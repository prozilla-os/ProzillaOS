import { Thunk, MaybePromise } from "@prozilla-os/shared";
import { VirtualFile } from "../file";
import { VirtualBaseEvents } from "../virtualBase";
import { VirtualFolder, VirtualFolderJson } from "./virtualFolder";


export interface LazyVirtualFolderEvents extends VirtualBaseEvents {
	filesLoad: [VirtualFile[]];
	foldersLoad: [VirtualFolder[]];
}

export abstract class LazyVirtualFolder<E extends LazyVirtualFolderEvents = LazyVirtualFolderEvents> extends VirtualFolder<E> {
	private filesThunk = new Thunk(async () => {
		this.files = await this.loadFiles();
		this.emit(LazyVirtualFolder.FILES_LOAD_EVENT, this.files);
	});
	private foldersThunk = new Thunk(async () => {
		this.subFolders = await this.loadFolders();
		this.emit(LazyVirtualFolder.FOLDERS_LOAD_EVENT, this.subFolders);
	});

	static readonly FILES_LOAD_EVENT = "filesLoad";
	static readonly FOLDERS_LOAD_EVENT = "foldersLoad";

	override async getFiles(showHidden?: boolean): Promise<VirtualFile[]> {
		await this.filesThunk.resolve();
		return await super.getFiles(showHidden);
	}

	override async getFolders(showHidden?: boolean): Promise<VirtualFolder[]> {
		await this.foldersThunk.resolve();
		return await super.getFolders(showHidden);
	}

	protected abstract loadFiles(): MaybePromise<VirtualFile[]>;

	protected abstract loadFolders(): MaybePromise<VirtualFolder[]>;

	invalidate() {
		this.filesThunk.invalidate();
		this.foldersThunk.invalidate();
	}

	override toJSON(): VirtualFolderJson | null {
		return null;
	}

}