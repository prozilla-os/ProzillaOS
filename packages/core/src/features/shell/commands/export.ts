import { Command } from "../command";
import { Shell } from "../shell";
import { EXIT_CODE } from "../../../constants";

const NAME_REGEX = /^[A-Za-z_][A-Za-z0-9_]*$/;

export const exportCommand = new Command()
	.setName("export")
	.setManual({
		purpose: "Set the export attribute for shell variables",
		usage: "export [-p] [name[=value]]...",
		description: "Mark each name so that it is passed to child shells, assigning a value first if one is given. With no names, or with -p, print all exported variables in a form that can be re-read by the shell.",
	})
	.addOption({
		short: "p",
		long: "print",
		description: "Display a list of all exported variables",
	})
	.setStopAtOperand(true)
	.setExecute(async function(this: Command, args, { stdout, stderr, parentEnv }) {
		if (!args.length) {
			for (const name of [...parentEnv.exportedNames].sort()) {
				const value = parentEnv.get(name);
				await Shell.printLn(stdout, value === undefined
					? `export ${name}`
					: `export ${name}=${Shell.quote(value)}`);
			}
			return EXIT_CODE.success;
		}

		let exitCode: number = EXIT_CODE.success;

		for (const arg of args) {
			const separator = arg.indexOf("=");
			const name = separator === -1 ? arg : arg.slice(0, separator);

			if (!NAME_REGEX.test(name)) {
				exitCode = await Shell.writeError(stderr, this.name, `${arg}: Not a valid identifier`);
				continue;
			}

			if (separator === -1) {
				parentEnv.export(name);
			} else {
				parentEnv.set(name, arg.slice(separator + 1), true);
			}
		}

		return exitCode;
	});