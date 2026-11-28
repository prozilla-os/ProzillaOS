import { describe, it, expect, beforeEach, vi } from "vitest";
import { Shell, VirtualRoot } from "../../../src/features";
import { MockSystemManager } from "../system/system.utils";
import { MockSettingsManager } from "../settings/settings.utils";
import { Vector2 } from "@prozilla-os/shared";
import { EXIT_CODE } from "../../../src/constants";
import { test } from "../..";
import { Ansi } from "@prozilla-os/shared/logging";

describe("Shell", () => {
	let shell: Shell;

	beforeEach(async () => {
		const mockSystemManager = new MockSystemManager();
		const mockVirtualRoot = new VirtualRoot(mockSystemManager);
		await mockVirtualRoot.init();
		const mockSettingsManager = new MockSettingsManager(mockVirtualRoot);

		const mockConfig = {
			systemManager: mockSystemManager,
			virtualRoot: mockVirtualRoot,
			settingsManager: mockSettingsManager,
			exit: vi.fn(),
			sizeRef: { current: new Vector2(80, 24) },
		};
		shell = new Shell(mockConfig, await mockVirtualRoot.navigateToHome());
	});

	async function generate(input: string) {
		const { output } = await shell.generate(input);
		return Ansi.strip(output);
	}

	test.simpleCases(generate, [
		["echo Hello World", "Hello World\n"],
		["echo -n No Newline", "No Newline"],
		["echo abc | rev | rev | rev", "cba\n"],
		["FOO=1; echo $(FOO=2; echo $FOO); echo $FOO", "2\n1\n"],
		["echo $(cd /; pwd); pwd", "/\n/home/prozilla-os\n"],
		["posh", "posh: Incorrect usage: posh requires at least 1 argument\n"],
		["posh -c \"echo Hello World\"", "Hello World\n"],
	]);

	it("pipes output from echo to rev", async () => {
		const { output } = await shell.generate("echo hello | rev");

		if (shell.state.ttyBuffer === "olleh") {
			expect(shell.state.ttyBuffer).toBe("olleh");
		} else {
			expect(output).toBe("olleh\n");
		}
	});

	it("properly reports command not found in a pipeline and stops", async () => {
		const { output, exitCode } = await shell.generate("fakecommand | rev");

		expect(exitCode).toBe(EXIT_CODE.success);
		expect(Ansi.strip(output)).toBe("fakecommand: Command not found\n");
	});
});