import { randomFromArray } from "@prozilla-os/shared";
import { MAX_WIDTH } from "../../../constants/shell.const";
import { Command } from "../command";
import { Shell } from "../shell";

const COWS: Record<string, string> = {
	"default": `
        $thoughts   ^__^
         $thoughts  ($eyes)\\_______
            (__)\\       )\\/\\
             $tongue ||----w |
                ||     ||`,
	"tux": `
   $thoughts
    $thoughts
        .--.
       |o_o |
       |:_/ |
      //   \\ \\
     (|     | )
    /'\\_   _/\`\\
    \\___)=(___/`,
	"alpaca": `
          $thoughts   ‘^----^‘
           $thoughts (◕(‘人‘)◕)
              (  8    )        ô
              (    8  )_______( )
              ( 8      8        )
              (_________________)
                ||          ||
               (||         (||`,
	"dragon": `
      $thoughts                    / \\  //\\
       $thoughts    |\\___/|      /   \\//  \\\\
            /0  0  \\__  /    //  | \\ \\    
           /     /  \\/_/    //   |  \\  \\  
           @_^_@'/   \\/_   //    |   \\   \\ 
           //_^_/     \\/_ //     |    \\    \\
        ( //) |        \\///      |     \\     \\
      ( / /) _|_ /   )  //       |      \\     _\\
    ( // /) '/,_ _ _/  ( ; -.    |    _ _\\.-~        .-~~~^-.
  (( / / )) ,-{        _      \`-.|.-~-.           .~         \`.
 (( // / ))  '/\\      /                 ~-. _ .-~      .-~^-.  \\
 (( /// ))      \`.   {            }                   /      \\  \\
  (( / ))     .----~-.\\        \\-'                 .~         \\  \`. \\^-.
             ///.----..>        \\             _ -~             \`.  ^-\`  ^-_
               ///-._ _ _ _ _ _ _}^ - - - - ~                     ~-- ,.-~
                                                                  /.-~`,
	"elephant": `
 $thoughts     /\\  ___  /\\
  $thoughts   // \\/   \\/ \\\\
     ((    O O    ))
      \\\\ /     \\ //
       \\/  | |  \\/ 
        |  | |  |  
        |  | |  |  
        |   o   |  
        | |   | |  
        |m|   |m|  `,
	"kitty": `
     $thoughts
      $thoughts
       ("\`-'  '-/") .___..--' ' "\`-._
         \` *_ *  )    \`-.   (      ) .\`-.__. \`)
         (_Y_.) ' ._   )   \`._\` ;  \`\` -. .-'
      _.. \`--'_..-_/   /--' _ .' ,4
   ( i l ),-''  ( l i),'  ( ( ! .-'    `,
	"koala": `
  $thoughts
   $thoughts
       ___  
     {~._.~}
      ( Y )
     ()~*~()   
     (_)-(_)   `,
	"llama": `
  $thoughts
   $thoughts
       (\\/)
      (_o |
       /  |
       \\  \\______
        \\        )o
         /|----- |
         \\|     /|`,
	"moose": `
  $thoughts
   $thoughts   \\_\\_    _/_/
    $thoughts      \\__/
           ($eyes)\\_______
           (__)\\       )\\/\\
            $tongue ||----w |
               ||     ||`,
	"sheep": `
  $thoughts
   $thoughts
       __     
      U$eyesU\\.'@@@@@@\`.
      \\__/(@@@@@@@@@@)
           (@@@@@@@@)
           \`YY~~~~YY'
            ||    ||`,
};

export const cowsay = new Command()
	.setManual({
		purpose: "Show a cow saying something",
		usage: "cowsay text",
		description: "Show ASCII art of a cow saying something.",
	})
	.addOption({
		short: "f",
		input: "cowfile",
		description: "Select an alternate cow picture",
	})
	.addOption({
		short: "l",
		long: "list",
		description: "List defined cows",
	})
	.addOption({
		short: "e",
		long: "eyes",
		input: "string",
		description: "Define a custom eye appearance. Only the first two characters are used.",
	})
	.addOption({
		short: "T",
		long: "tongue",
		input: "string",
		description: "Define a custom tongue appearance. Only the first two characters are used.",
	})
	.addOption({
		short: "r",
		long: "random",
	})
	.addOption({
		short: "b",
		long: "borg",
	})
	.addOption({
		short: "d",
		long: "dead",
	})
	.addOption({
		short: "g",
		long: "greedy",
	})
	.addOption({
		short: "p",
		long: "paranoid",
	})
	.addOption({
		short: "s",
		long: "stoned",
	})
	.addOption({
		short: "t",
		long: "tired",
	})
	.addOption({
		short: "w",
		long: "wired",
	})
	.addOption({
		short: "y",
		long: "young",
	})
	.setExecute(async function(_args, { rawLine, stdout, stdin, options, inputs }) {
		if (options.includes("l")) {
			return await Shell.printLn(stdout, [
				"Cow files:",
				...Object.keys(COWS),
			].join("\n"));
		}

		return await Shell.readInput(rawLine, stdin, async (text) => {
			await Shell.printLn(stdout, renderCowsay(text, options, inputs));
		});
	});

function renderCowsay(text: string, options: string[], inputs: Record<string, string>): string {
	// Separate input value into lines
	const segments = text.trim().split(/\s/);
	const lines: string[] = [];
	let currentLine = "";
	let maxLineWidth = 0;

	const addLine = (line: string) => {
		line = line.trimEnd();
		lines.push(line);
		if (line.length > maxLineWidth)
			maxLineWidth = line.length;
	};

	const nextLine = (word?: string) => {
		addLine(currentLine);
		currentLine = word ? word + " " : "";
	};

	segments.forEach((segment) => {
		// Add empty spaces preceding lines
		if (segment === "") {
			currentLine += " ";
			return;
		}

		const words = segment.split("\n");
		for (let i = 0; i < words.length; i++) {
			const word = words[i];

			// Handle next lines
			if (i > 0)
				nextLine();

			// Fit word on current line
			if ((currentLine + word).length <= MAX_WIDTH) {
				currentLine += word + " ";
			} else if (word.length > MAX_WIDTH) {
				const remainingSpaces = MAX_WIDTH - currentLine.length;

				if (remainingSpaces >= 2) {
					addLine(currentLine + word.substring(0, remainingSpaces - 1) + "-");
					currentLine = word.substring(remainingSpaces - 1) + " ";
				} else {
					nextLine(word);
				}
			} else {
				nextLine(word);
			}
		}
	});

	if (currentLine.length > 0)
		addLine(currentLine);

	// Turn lines into speech bubble
	const bubble = [` ${"_".repeat(maxLineWidth + 2)} `];
	
	for (let i = 0; i < lines.length; i++) {
		let line = lines[i];
		const missingSpaces = maxLineWidth - line.length;

		if (missingSpaces > 0)
			line += " ".repeat(missingSpaces);

		if (lines.length > 1) {
			if (i === 0) {
				line = `/ ${line} \\`;
			} else if (i === lines.length - 1) {
				line = `\\ ${line} /`;
			} else {
				line = `| ${line} |`;
			}
		} else {
			line = `< ${line} >`;
		}

		bubble.push(line);
	}

	bubble.push(` ${"-".repeat(maxLineWidth + 2)} `);

	const cow = renderCow(options, inputs);
	return bubble.join("\n") + cow + "\n";
}

function renderCow(options: string[], inputs: Record<string, string>) {
	if (options.includes("r")) {
		inputs.f = randomFromArray(Object.keys(COWS));
	}

	// eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
	let cow = COWS[inputs.f ?? "default"];
	const symbols = {
		eyes: "oo",
		tongue: "  ",
		thoughts: "\\",
	};

	if (inputs.e) {
		symbols.eyes = inputs.e.slice(0, 2);
	}

	if (inputs.T) {
		symbols.tongue = inputs.T.slice(0, 2);
	}

	if (options.includes("b")) {
		symbols.eyes = "==";
	} else if (options.includes("d")) {
		symbols.eyes = "xx";
		symbols.tongue = "U ";
	} else if (options.includes("g")) {
		symbols.eyes = "$$";
	} else if (options.includes("p")) {
		symbols.eyes = "..";
	} else if (options.includes("s")) {
		symbols.eyes = "**";
		symbols.tongue = "U ";
	} else if (options.includes("t")) {
		symbols.eyes = "--";
	} else if (options.includes("w")) {
		symbols.eyes = "OO";
	} else if (options.includes("y")) {
		symbols.eyes = "..";
	}

	for (const [key, value] of Object.entries(symbols)) {
		cow = cow.replaceAll(`$${key}`, value);
	}

	return cow.trimEnd();
}