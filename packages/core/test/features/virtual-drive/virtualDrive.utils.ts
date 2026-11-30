import { LazyVirtualFolder, VirtualBase, VirtualFile, VirtualFolder, VirtualRoot } from "../../../src/features";

export class MockVirtualFile extends VirtualFile {

	constructor(name: string, extension?: string) {
		super(name, extension);
	}

	override async commit(_root?: VirtualRoot) {
		this.editedByUser = true;
		this.emit(VirtualBase.COMMIT_EVENT);
		return Promise.resolve(this);
	}
}

export class MockVirtualFolder extends VirtualFolder {

	constructor(name: string, type?: number) {
		super(name, type);
	}

	override async commit(_root?: VirtualRoot) {
		this.editedByUser = true;
		this.emit(VirtualBase.COMMIT_EVENT);
		return Promise.resolve(this);
	}
}

export class MockLazyVirtualFolder extends LazyVirtualFolder {

	constructor(name: string, type?: number) {
		super(name, type);
	}

	override async commit(_root?: VirtualRoot) {
		this.editedByUser = true;
		this.emit(VirtualBase.COMMIT_EVENT);
		return Promise.resolve(this);
	}

	public override loadFiles(): VirtualFile[] {
		return [];
	}

	public override loadFolders(): VirtualFolder[] {
		return [];
	}
}