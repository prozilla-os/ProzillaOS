import { FC, ReactNode } from "react";
import { VirtualRootContext } from "./virtualRootContext";
import { VirtualRoot } from "../../features/virtual-drive/root/virtualRoot";
import { useSystemManager } from "../system/systemManagerContext";
import { useAsyncSingleton } from "../_utils";

export const VirtualRootProvider: FC<{ children: ReactNode }> = ({ children }) =>  {
	const systemManager = useSystemManager();
	const virtualRoot = useAsyncSingleton(async () => await new VirtualRoot(systemManager).init());

	if (!virtualRoot)
		return null;

	return <VirtualRootContext.Provider value={virtualRoot}>
		{children}
	</VirtualRootContext.Provider>;
};