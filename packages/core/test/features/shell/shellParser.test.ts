import { describe, it, expect } from "vitest";
import { ShellParser } from "../../../src/features/shell/shellParser";
import { Command } from "../../../src/features/shell/command";
import { ShellAST } from "../../../src/features";

describe("ShellParser", () => {
	describe("parseScript", () => {
		it("should parse simple commands into an AST", () => {
			const script = "echo hello; ls -la";
			const block = ShellParser.parseScript(script);

			expect(block).toHaveLength(2);
			expect(block[0]).toEqual({ type: ShellAST.NodeType.Command, args: [["echo"], ["hello"]] });
			expect(block[1]).toEqual({ type: ShellAST.NodeType.Command, args: [["ls"], ["-la"]] });
		});

		it("should parse an if-then-else structure", () => {
			const script = `
				if true; then
					echo "yes"
				else
					echo "no"
				fi
			`;
			const nodes = ShellParser.parseScript(script);

			expect(nodes).toHaveLength(1);
			const node = nodes[0];
			if (node.type === ShellAST.NodeType.If) {
				expect(node.ifBranch.condition).toEqual({ type: ShellAST.NodeType.Command, args: [["true"]] });
				expect(node.ifBranch.thenBranch).toHaveLength(1);
				expect(node.ifBranch.thenBranch[0]).toEqual({ type: ShellAST.NodeType.Command, args: [["echo"], ["yes"]] });
				expect(node.elseBranch).toHaveLength(1);
				expect(node.elseBranch[0]).toEqual({ type: ShellAST.NodeType.Command, args: [["echo"], ["no"]] });
			} else {
				throw new Error("Expected IfNode");
			}
		});

		it("should handle elif branches", () => {
			const script = "if a; then b; elif c; then d; fi";
			const nodes = ShellParser.parseScript(script);

			const node = nodes[0];
			if (node.type === ShellAST.NodeType.If) {
				expect(node.elifBranches).toHaveLength(1);
				expect(node.elifBranches[0].condition).toEqual({ type: ShellAST.NodeType.Command, args: [["c"]] });
				expect(node.elifBranches[0].thenBranch[0]).toEqual({ type: ShellAST.NodeType.Command, args: [["d"]] });
			}
		});

		it("should parse a while loop", () => {
			const script = "while condition; do task; done";
			const nodes = ShellParser.parseScript(script);

			const node = nodes[0];
			if (node.type === ShellAST.NodeType.While) {
				expect(node.condition).toEqual({ type: ShellAST.NodeType.Command, args: [["condition"]] });
				expect(node.body).toHaveLength(1);
				expect(node.body[0]).toEqual({ type: ShellAST.NodeType.Command, args: [["task"]] });
			}
		});

		it("should parse a for loop", () => {
			const script = "for i in 1 2 3; do echo $i; done";
			const nodes = ShellParser.parseScript(script);

			const node = nodes[0];
			if (node.type === ShellAST.NodeType.ForIn) {
				expect(node.variableName).toBe("i");
				expect(node.items).toEqual([["1"], ["2"], ["3"]]);
				expect(node.body).toHaveLength(1);
				expect(node.body[0]).toEqual({
					type: ShellAST.NodeType.Command,
					args: [
						["echo"],
						[{ type: ShellAST.NodeType.ParameterExpansion, name: "i" }],
					],
				});
			}
		});

		it("should parse an arithmetic for loop", () => {
			const script = "for ((i=0; i<3; i++)); do echo $i; done";
			const nodes = ShellParser.parseScript(script);

			const node = nodes[0];
			if (node.type === ShellAST.NodeType.ForExpression) {
				expect(node.setup.expression).toBe("i=0");
				expect(node.condition.expression).toBe("i<3");
				expect(node.step.expression).toBe("i++");
				expect(node.body).toHaveLength(1);
			}
		});
	});

	// describe("parseCommand", () => {
	// 	it("should split strings into tokens while respecting quotes", () => {
	// 		const input = "echo \"double quotes\" 'single quotes' no quotes";
	// 		const tokens = ShellParser.parseCommand(input);

	// 		expect(tokens).toEqual(["echo", "\"double quotes\"", "'single quotes'", "no", "quotes"]);
	// 	});
	// });

	describe("expandBraces", () => {
		it("should expand numeric sequences", () => {
			const expanded = ShellParser.expandBraces("file{1..3}.txt");
			expect(expanded).toEqual(["file1.txt", "file2.txt", "file3.txt"]);
		});

		it("should expand comma-separated lists", () => {
			const expanded = ShellParser.expandBraces("img.{jpg,png}");
			expect(expanded).toEqual(["img.jpg", "img.png"]);
		});

		it("should handle nested expansions", () => {
			const expanded = ShellParser.expandBraces("v{1..2}_{a,b}");
			expect(expanded).toEqual(["v1_a", "v1_b", "v2_a", "v2_b"]);
		});
	});

	describe("parseOptions", () => {
		it("should extract long and short flags from arguments", () => {
			const command = new Command()
				.addOption({ short: "a", long: "all" })
				.addOption({ short: "l", long: "list" });
			
			const args = ["-a", "--list", "file.txt"];
			const result = command.parseOptions(args);
			if (result.isError())
				return expect(false);
			const { options, remainingArgs } = result.value;

			expect(options).toContain("a");
			expect(options).toContain("l");
			expect(remainingArgs).toEqual(["file.txt"]);
		});

		it("should handle combined short flags (e.g., -la)", () => {
			const command = new Command()
				.addOption({ short: "l", long: "list" })
				.addOption({ short: "a", long: "all" });

			const args = ["-la"];
			const result = command.parseOptions(args);
			if (result.isError())
				return expect(false);
			const { options } = result.value;

			expect(options).toEqual(["l", "a"]);
		});

		it("should handle options that require input values", () => {
			const command = new Command()
				.addOption({ short: "f", long: "file", input: "path" });

			const args = ["-f", "config.json", "other"];
			const result = command.parseOptions(args);
			if (result.isError())
				return expect(false);
			const { options, inputs, remainingArgs } = result.value;

			expect(options).toContain("f");
			expect(inputs.f).toBe("config.json");
			expect(remainingArgs).toEqual(["other"]);
		});
	});
});