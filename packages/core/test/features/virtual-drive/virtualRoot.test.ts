import { assert, expect } from "vitest";
import { VirtualRoot } from "../../../src/features";
import { MockSystemManager } from "../system/system.utils";
import { test } from "../..";

let mockVirtualRoot: VirtualRoot | null = null;

test.beforeEach(async () => {
	const mockSystemManager = new MockSystemManager();
	mockVirtualRoot = new VirtualRoot(mockSystemManager);
	await mockVirtualRoot.init();
});

test("path", () => {
	assert(mockVirtualRoot != null);
	expect(mockVirtualRoot.path).toBe("");
});

test("displayPath", () => {
	assert(mockVirtualRoot != null);
	expect(mockVirtualRoot.displayPath).toBe("/");
});

test("getRoot()", () => {
	assert(mockVirtualRoot != null);
	expect(mockVirtualRoot.getRoot()).toBe(mockVirtualRoot);
});

test("isFile()", () => {
	assert(mockVirtualRoot != null);
	expect(mockVirtualRoot.isFile()).toBe(false);
});

test("isFolder()", () => {
	assert(mockVirtualRoot != null);
	expect(mockVirtualRoot.isFolder()).toBe(true);
});