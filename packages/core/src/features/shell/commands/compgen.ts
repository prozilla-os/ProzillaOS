import { Command } from "../command";
import { ExecutableResolver } from "../executableResolver";
import { Shell } from "../shell";

export const compgen = new Command()
	.setManual({
		purpose: "Display a list of all commands",
	})
	.setRequireOptions(true)
	.setExecute(async function(_args, { options, stdout }) {
		if (options.includes("c")) {
			const builtins = await ExecutableResolver.getBuiltins();
			await Shell.printLn(stdout, builtins.map((command) => command.name).sort().join("\n"));
		}
	});