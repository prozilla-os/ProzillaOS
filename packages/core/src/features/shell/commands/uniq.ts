import { EXIT_CODE } from "../../../constants";
import { Command } from "../command";
import { Shell } from "../shell";

export const uniq = new Command()
	.setManual({
		purpose: "Report or omit repeated lines",
		usage: "uniq [OPTION]... [INPUT [OUTPUT]]",
		description: "Filter adjacent matching lines from INPUT, writing to OUTPUT.",
	})
	.addOption({
		short: "c",
		long: "count",
		description: "Prefix lines by the number of occurrences",
	})
	.addOption({
		short: "d",
		long: "repeated",
		description: "Only print duplicate lines, one for each group",
	})
	.addOption({
		short: "u",
		long: "unique",
		description: "Only print unique lines",
	})
	.addOption({
		short: "i",
		long: "ignore-case",
		description: "Ignore differences in case when comparing",
	})
	.setExecute(async function(this: Command, args, { stdout, stderr, stdin, workingDirectory, options }) {
		const processUniq = async (text: string) => {
			if (!text.length) return;

			const lines = text.split("\n");
			const ignoreCase = options.includes("i");
			const showCount = options.includes("c");
			const onlyDuplicates = options.includes("d");
			const onlyUnique = options.includes("u");

			let currentLine = lines[0];
			let count = 0;

			const outputLine = async (line: string, lineCount: number) => {
				const isDuplicate = lineCount > 1;
				if (onlyDuplicates && !isDuplicate) return;
				if (onlyUnique && isDuplicate) return;

				const prefix = showCount ? `${lineCount.toString().padStart(7, " ")} ` : "";
				await Shell.printLn(stdout, prefix + line);
			};

			for (const line of lines) {
				const a = ignoreCase ? line.toLowerCase() : line;
				const b = ignoreCase ? currentLine.toLowerCase() : currentLine;

				if (a === b) {
					count++;
				} else {
					await outputLine(currentLine, count);
					currentLine = line;
					count = 1;
				}
			}

			await outputLine(currentLine, count);
		};

		const path = args[0];

		if (path && path !== "-") {
			const target = await workingDirectory.navigate(path);

			if (!target)
				return Shell.writeError(stderr, this.name, `${path}: ${Shell.INVALID_PATH_ERROR}`);
			if (target.isFolder())
				return Shell.writeError(stderr, this.name, `${path}: Is a directory`);

			const content = await target.read();
			if (content != null)
				await processUniq(content);
			return EXIT_CODE.success;
		}

		return await Shell.readInput("", stdin, async (data) => {
			await processUniq(data);
			return EXIT_CODE.success;
		});
	});