import { Shell, ShellConfig, ShellState } from "../../features";
import { useVirtualRoot } from "../virtual-drive/virtualRootContext";
import { useSystemManager } from "../system/systemManagerContext";
import { useSettingsManager } from "../settings/settingsManagerContext";
import { useAsyncSingleton } from "../_utils/singleton";
import { proxy, Snapshot, useSnapshot } from "valtio";
import { useCallback } from "react";

// Hooks can not be called conditionally and shell may be null,
// so we need a fallback state to give to the `useSnapshot` hook so it stays happy,
// but it never actually gets used because state only gets returned when shell is not null.
const FALLBACK_STATE = proxy({}) as ShellState;

/**
 * A hook that initializes and manages a Shell instance within a React component.
 * It gathers required system contexts and returns a reactive snapshot of the shell's state.
 * @param config - Configuration subset required to instantiate the shell.
 * @returns A tuple containing the stable {@link Shell} instance and its reactive {@link ShellState} snapshot.
 * @example
 * const sizeRef = useRef(Vector2.ZERO);
 * const [shell, state] = useShell({
 *		app: myApp,
 *		path: "~",
 *		input: "echo \"Hello world!\"",
 *		exit: () => closeWindow(),
 *		sizeRef,
 *	});
 */
export function useShell({
	app,
	path,
	input,
	exit,
	sizeRef,
}: Pick<ShellConfig, "app" | "path" | "input" | "exit" | "sizeRef">): [Shell, Snapshot<ShellState>] | [null, null] {
	const virtualRoot = useVirtualRoot();
	const systemManager = useSystemManager();
	const settingsManager = useSettingsManager();

	const createShell = useCallback(async () => {
		if (!virtualRoot || !settingsManager)
			return null;

		const workingDirectory = await virtualRoot.navigateToFolder(path ?? "~") ?? virtualRoot;
		const homeDirectory = await virtualRoot.navigateToHome();

		return new Shell({
			app,
			path,
			input,
			virtualRoot,
			systemManager,
			settingsManager,
			exit,
			sizeRef,
		}, workingDirectory, homeDirectory);
	}, [virtualRoot, systemManager, settingsManager]);

	const shell = useAsyncSingleton(createShell);
	const state = useSnapshot(shell?.state ?? FALLBACK_STATE);

	return shell ? [shell, state] : [null, null];
}