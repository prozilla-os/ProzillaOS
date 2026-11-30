import { expect } from "vitest";
import { MockVirtualFile } from "./virtualDrive.utils";
import { test } from "../..";
import { VirtualFile } from "../../../src/features";

test("toJSON()", async () => {
	const mockVirtualFileWithContent = new MockVirtualFile("foo", "bar");
	await mockVirtualFileWithContent.write("Hello world!");
	expect(mockVirtualFileWithContent.toJSON()).toStrictEqual({
		nam: "foo",
		ico: undefined,
		ext: "bar",
		cnt: "Hello world!",
	});

	const mockVirtualFileWithSource = new MockVirtualFile("foo", "bar");
	await mockVirtualFileWithSource.setSource("https://example.com/");
	expect(mockVirtualFileWithSource.toJSON()).toStrictEqual({
		nam: "foo",
		ico: undefined,
		ext: "bar",
		src: "https://example.com/",
	});
});

test("isFile()", () => {
	const mockVirtualFile = new MockVirtualFile("foo", "bar");
	expect(mockVirtualFile.isFile()).toBe(true);
});

test("isFolder()", () => {
	const mockVirtualFile = new MockVirtualFile("foo", "bar");
	expect(mockVirtualFile.isFolder()).toBe(false);
});

test.simpleCases(VirtualFile.splitId, [
	["foo", { name: "foo", extension: undefined }],
	["foo.bar", { name: "foo", extension: "bar" }],
	["foo.", { name: "foo.", extension: undefined }],
	[".foo", { name: ".foo", extension: undefined }],
	[".foo.bar", { name: ".foo", extension: "bar"  }],
	[".foo.", { name: ".foo.", extension: undefined }],
]);