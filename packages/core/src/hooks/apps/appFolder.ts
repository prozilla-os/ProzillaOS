import {  useState } from "react";
import { VirtualFolder } from "../../features/virtual-drive/folder";
import { useVirtualRoot } from "../virtual-drive/virtualRootContext";
import { App, VirtualRoot } from "../../features";
import { useAsyncEffect } from "../_utils/async";

/**
 * Returns the folder associated with a given app.
 */
export function useAppFolder(app?: App): VirtualFolder | null {
	const virtualRoot = useVirtualRoot();
	const [result, setResult] = useState<{ root: VirtualRoot, appId: string, folder: VirtualFolder } | null>(null);
	const appId = app?.id;

	useAsyncEffect(async (signal) => {
		if (virtualRoot == null || appId == null)
			return;

		const parentFolder = await virtualRoot.navigateToFolder("~/Apps");
		if (signal.aborted)
			return;

		if (parentFolder == null) {
			console.warn("Folder missing: '~/Apps'");
			return;
		}

		await parentFolder.createFolder(appId, (folder) => {
			if (!signal.aborted)
				setResult({ root: virtualRoot, appId, folder });
		});
	}, [virtualRoot, appId]);

	return result != null && result.root === virtualRoot && result.appId === appId ? result.folder : null;
}