import { DependencyList, EffectCallback, useEffect } from "react";

export type AsyncEffectCallback = (signal: AbortSignal) => Promise<ReturnType<EffectCallback>>;

/**
 * Uses an asynchronous effect callback.
 * @param effect - The asynchronous effect.
 * @param dependencies - The dependencies of the effect.
 */
export function useAsyncEffect(effect: AsyncEffectCallback, dependencies?: DependencyList) {
	useEffect(() => {
		const controller = new AbortController();
		let cleanup: ReturnType<EffectCallback> | undefined;

		effect(controller.signal).then((result) => {
			if (typeof result !== "function")
				return;

			if (controller.signal.aborted) {
				result();
			} else {
				cleanup = result;
			}
		}).catch((error: unknown) => {
			if (!controller.signal.aborted)
				reportError(error);
		});

		return () => {
			controller.abort();
			cleanup?.();
		};
	}, dependencies);
}