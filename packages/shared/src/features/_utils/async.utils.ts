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
export const forEachAsync = async <T>(array: T[], callback: (item: T, index: number) => Promise<unknown>) => {
	for (const [index, item] of array.entries()) {
		await callback(item, index);
	}
};