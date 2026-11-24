import { Command } from "../command";
import { Shell } from "../shell";
import { EXIT_CODE } from "../../../constants";

const ALIAS_NAME_REGEX = /^[A-Za-z0-9_!%,@.-]+$/;

export const alias = new Command()
	.setName("alias")
	.setManual({
		purpose: "Define or display aliases",
		usage: "alias [name[=value]]...",
		description: "Without arguments, `alias` prints the list of aliases in the reusable form `alias NAME=VALUE` on standard output. Otherwise, an alias is defined for each NAME whose VALUE is given.",
	})
	.setStopAtOperand(true)
	.addOption({
		short: "p",
		description: "Print all defined aliases in a reusable format",
	})
	.setExecute(async function(this: Command, args, { stdout, stderr, parentEnv, options }) {
		if (!args.length || options.includes("p")) {
			const entries = [...parentEnv.aliases].sort(([a], [b]) => a.localeCompare(b));
			for (const [name, value] of entries) {
				await Shell.printLn(stdout, `${name}=${Shell.quote(value)}`);
			}
			return EXIT_CODE.success;
		}

		let exitCode: number = EXIT_CODE.success;

		for (const arg of args) {
			const separator = arg.indexOf("=");

			if (separator === -1) {
				const value = parentEnv.getAlias(arg);
				if (value === undefined) {
					exitCode = await Shell.writeError(stderr, this.name, `${arg}: Not found`);
				} else {
					await Shell.printLn(stdout, `${arg}=${Shell.quote(value)}`);
				}
				continue;
			}

			const name = arg.slice(0, separator);
			if (!ALIAS_NAME_REGEX.test(name)) {
				exitCode = await Shell.writeError(stderr, this.name, `${name}: Invalid alias name`);
				continue;
			}

			parentEnv.setAlias(name, arg.slice(separator + 1));
		}

		return exitCode;
	});