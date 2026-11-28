import { expect } from "vitest";
import { MockVirtualFile, MockVirtualFolder } from "./virtualDrive.utils";
import { test } from "../..";

test("toJSON()", async () => {
	const mockVirtualFolderEmpty = new MockVirtualFolder("foo");
	await mockVirtualFolderEmpty.confirmChanges();
	expect(mockVirtualFolderEmpty.toJSON()).toStrictEqual({
		nam: "foo",
		ico: undefined,
	});

	const mockVirtualFile = new MockVirtualFile("bar");
	const mockVirtualFolderWithFile = new MockVirtualFolder("foo");
	await mockVirtualFolderWithFile.addFile(mockVirtualFile);
	expect(mockVirtualFolderWithFile.toJSON()).toStrictEqual({
		nam: "foo",
		ico: undefined,
		fls: [
			mockVirtualFile.toJSON(),
		],
	});

	const mockVirtualFolder = new MockVirtualFolder("bar");
	const mockVirtualFolderWithSubFolder = new MockVirtualFolder("foo");
	await mockVirtualFolderWithSubFolder.addFolder(mockVirtualFolder);
	expect(mockVirtualFolderWithSubFolder.toJSON()).toStrictEqual({
		nam: "foo",
		ico: undefined,
		fds: [
			mockVirtualFolder.toJSON(),
		],
	});

	const mockVirtualFolderWithFileAndSubFolder = new MockVirtualFolder("foo");
	await mockVirtualFolderWithFileAndSubFolder.addFile(mockVirtualFile);
	await mockVirtualFolderWithFileAndSubFolder.addFolder(mockVirtualFolder);
	expect(mockVirtualFolderWithFileAndSubFolder.toJSON()).toStrictEqual({
		nam: "foo",
		ico: undefined,
		fls: [
			mockVirtualFile.toJSON(),
		],
		fds: [
			mockVirtualFolder.toJSON(),
		],
	});
});

test("isFile()", () => {
	const mockVirtualFolder = new MockVirtualFolder("foo");
	expect(mockVirtualFolder.isFile()).toBe(false);
});

test("isFolder()", () => {
	const mockVirtualFolder = new MockVirtualFolder("foo");
	expect(mockVirtualFolder.isFolder()).toBe(true);
});
