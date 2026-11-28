import { VirtualBase, VirtualFile, VirtualFolder, VirtualRoot } from "../../../src/features";

export class MockVirtualFile extends VirtualFile {

	constructor(name: string, extension?: string) {
		super(name, extension);
	}

	// eslint-disable-next-line @typescript-eslint/require-await
	override async confirmChanges(_root?: VirtualRoot) {
		this.editedByUser = true;
		this.emit(VirtualBase.UPDATE_EVENT);
	}
}

export class MockVirtualFolder extends VirtualFolder {

	constructor(name: string, type?: number) {
		super(name, type);
	}

	// eslint-disable-next-line @typescript-eslint/require-await
	override async confirmChanges(_root?: VirtualRoot) {
		this.editedByUser = true;
		this.emit(VirtualBase.UPDATE_EVENT);
	}
}