import { useEffect, useState } from "react";
import { useVirtualRoot } from "./virtualRootContext";
import { VirtualFile, VirtualFolder } from "../../features";

export function useVirtualPath(path: string, createIfMissing = false) {
	const virtualRoot = useVirtualRoot();
	const [result, setResult] = useState<VirtualFile | VirtualFolder | null>(null);

	useEffect(() => {
		void virtualRoot?.navigate(path, createIfMissing).then((result) => {
			setResult(result);
		});
	}, [path, createIfMissing, virtualRoot]);

	return result;
}

export function useVirtualFile(path: string, createIfMissing = false) {
	const virtualRoot = useVirtualRoot();
	const [file, setFile] = useState<VirtualFile | null>(null);

	useEffect(() => {
		void virtualRoot?.navigateToFile(path, createIfMissing).then((result) => {
			setFile(result);
		});
	}, [path, createIfMissing, virtualRoot]);

	return file;
}

export function useVirtualFolder(path: string, createIfMissing = false) {
	const virtualRoot = useVirtualRoot();
	const [file, setFile] = useState<VirtualFolder | null>(null);

	useEffect(() => {
		void virtualRoot?.navigateToFolder(path, createIfMissing).then((result) => {
			setFile(result);
		});
	}, [path, createIfMissing, virtualRoot]);

	return file;
}