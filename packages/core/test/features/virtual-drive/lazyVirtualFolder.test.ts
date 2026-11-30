import { expect } from "vitest";
import { MockLazyVirtualFolder, MockVirtualFile, MockVirtualFolder } from "./virtualDrive.utils";
import { test } from "../..";

test("getFiles()", async () => {
	const mockLazyVirtualFolderEmpty = new MockLazyVirtualFolder("foo");
	expect(await mockLazyVirtualFolderEmpty.getFiles()).toHaveLength(0);

	const mockLazyVirtualFolderNonEmpty = new MockLazyVirtualFolder("foo");
	const mockVirtualFile = new MockVirtualFile("bar");
	mockLazyVirtualFolderNonEmpty.loadFiles = () => [mockVirtualFile];
	expect(await mockLazyVirtualFolderNonEmpty.getFiles()).toStrictEqual([mockVirtualFile]);
});

test("getFolders()", async () => {
	const mockLazyVirtualFolderEmpty = new MockLazyVirtualFolder("foo");
	expect(await mockLazyVirtualFolderEmpty.getFolders()).toHaveLength(0);

	const mockLazyVirtualFolderNonEmpty = new MockLazyVirtualFolder("foo");
	const mockVirtualFolder = new MockVirtualFolder("bar");
	mockLazyVirtualFolderNonEmpty.loadFolders = () => [mockVirtualFolder];
	expect(await mockLazyVirtualFolderNonEmpty.getFolders()).toStrictEqual([mockVirtualFolder]);
});

test("navigate()", async () => {
	const mockLazyVirtualFolderA = new MockLazyVirtualFolder("a");
	const mockLazyVirtualFolderB = new MockLazyVirtualFolder("b");
	const mockLazyVirtualFolderC = new MockLazyVirtualFolder("c");

	mockLazyVirtualFolderA.loadFolders = () => [mockLazyVirtualFolderB];
	mockLazyVirtualFolderB.loadFolders = () => [mockLazyVirtualFolderC];

	expect(await mockLazyVirtualFolderA.navigate("./b/c/")).toEqual(mockLazyVirtualFolderC);
});