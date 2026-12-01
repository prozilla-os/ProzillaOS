import { MaybePromise } from "../../types";

/**
 * Executes a function that returns a promise without awaiting it.
 * @param callback - The function to call.
 */
export function callAsync(callback: () => Promise<unknown>, onError: (error: unknown) => void = console.error) {
	void callback().catch(onError);
}

/**
 * Executes a callback for each item in an array sequentially.
 * @param array - The array.
 * @param callback - The function to call.
 */
export async function forEachAsync<T>(array: T[], callback: (item: T, index: number) => Promise<unknown>) {
	for (const [index, item] of array.entries()) {
		await callback(item, index);
	}
};

/**
 * Wrapper for a function that defers its execution and memoizes its result.
 */
export class Thunk<T = void> {
	private currentPromise: Promise<T> | null = null;
	private isActive = false;
	private createPromise: () => MaybePromise<T>;

	constructor(createPromise: () => MaybePromise<T>) {
		this.createPromise = createPromise;
	}

	/**
	 * Checks if this function is currently executing.
	 */
	public get isBusy() {
		return this.isActive;
	}

	/**
	 * Creates a promise that resolves when this function is finished executing.
	 */
	public resolve() {
		if (this.currentPromise !== null)
			return this.currentPromise;

		const promise = Promise.resolve().then(() => this.createPromise());

		this.currentPromise = promise;
		this.isActive = true;

		promise.then(() => {
			if (this.currentPromise === promise)
				this.isActive = false;
		}, () => {
			if (this.currentPromise === promise) {
				this.currentPromise = null;
				this.isActive = false;
			}
		});
		
		return promise;
	}

	/**
	 * Invalidates the current memoized result.
	 */
	public invalidate() {
		this.currentPromise = null;
		this.isActive = false;
	}
}