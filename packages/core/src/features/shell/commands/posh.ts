import { Command } from "../command";
import { Shell } from "../shell";

export const posh = new Command()
	.setManual({
		purpose: "ProzillaOS shell",
		usage: "posh [options] [command_string | file]",
		description: "Posh is a bash-like command interpreter that executes commands read from a string or from a file.",
	})
	.addAlias("sh")
	.addAlias("bash")
	.addOption({
		short: "c",
		long: "command",
		description: "Execute the first argument as a command",
	})
	.setRequireArgs(true)
	.setStopAtOperand(true)
	.setExecute(async function(this: Command, args, { stdin, stdout, stderr, workingDirectory, shell, options, parentEnv }) {
		if (options.includes("c")) {
			const [command, name = Shell.NAME, ...childArgs] = args;

			if (!command)
				return Shell.writeError(stderr, this.name, "-c: Option requires an argument");

			return await shell.interpreter.execute(command, {
				stdin,
				stdout,
				stderr,
				env: parentEnv.forkProcess(name, childArgs),
			});
		} else {
			const [path, ...childArgs] = args;
			const file = await workingDirectory.navigateToFile(path);

			if (!file)
				return Shell.writeError(stderr, this.name, `${path}: ${Shell.INVALID_PATH_ERROR}`);

			return await shell.interpreter.execute(file, {
				stdin,
				stdout,
				stderr,
				env: parentEnv.forkProcess(path, childArgs),
			});
		}
	});