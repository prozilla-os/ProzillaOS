import { VirtualFile, VirtualFolder } from "../../virtual-drive";
import { Command } from "../command";
import { Shell } from "../shell";

export const source = new Command()
	.setName(".")
	.setManual({
		purpose: "Read and execute commands from filename in the current shell environment and return the exit status of the last command executed from filename.",
		usage: "source [-p path] filename [arguments]",
	})
	.addAlias("source")
	.addOption({
		short: "p",
		long: "path",
		input: "string",
	})
	.setRequireArgs(true)
	.setStopAtOperand(true)
	.setExecute(async function(this: Command, args, { stdin, stdout, stderr, inputs, shell, parentEnv }) {
		const [filename, ...childArgs] = args;

		// eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
		if (filename === undefined)
			return Shell.writeError(stderr, this.name, "filename argument required");

		let file: VirtualFile | null = null;
		if (filename.includes("/")) {
			file = await parentEnv.workingDirectory.navigateToFile(filename);
		} else {
			const hasPathOption = "p" in inputs;
			const folders = await parentEnv.getPathFolders(hasPathOption ? inputs.p : parentEnv.get("PATH"));

			if (!hasPathOption && !folders.includes(parentEnv.workingDirectory))
				folders.push(parentEnv.workingDirectory);

			file = await findInFolders(folders, filename);
		}

		if (file == null)
			return Shell.writeError(stderr, this.name, `${filename}: ${Shell.INVALID_PATH_ERROR}`);

		const executeChild = () => shell.interpreter.execute(file, {
			stdin,
			stdout,
			stderr,
			env: parentEnv,
		});

		return childArgs.length
			? await parentEnv.withCommandArguments(childArgs, executeChild)
			: await executeChild();
	});


async function findInFolders(folders: VirtualFolder[], filename: string): Promise<VirtualFile | null> {
	for (const folder of folders) {
		const file = await folder.navigateToFile(filename);
		if (file != null)
			return file;
	}
	return null;
}