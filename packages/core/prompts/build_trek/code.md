Build a trek of code as it is, with no change: a debugger-style walkthrough that follows one example scenario through the code, in execution order, from what triggers it to how it ends. The reader steps through it in their editor to learn how the code works, so every step is a place in the code and every link between steps is backed by evidence.

## 1. Open and read the code

Call open_change with the args below; every repo is read as it is. Then find your way around: list_files for the layout, search for entry points (routes, CLI commands, message handlers, scheduled jobs), and read_file to follow the code from there. Read specs or docs in the repos when they explain the intent.

## 2. Choose the scenario

The user asked for this trigger, in their own words: "{{trigger}}". Find where it enters the code and follow it from there.

Make it concrete:

- the trigger: the request, command, event, or schedule that starts it, with real example input (an id, an amount, a payload);
- the outcome: what the scenario ends with (a response, a stored record, a message sent, a value shown).

In the trigger's input and the outcome, mark each of the example's values with « and »: `POST /refunds with { order: «o_1002», amount: «40» }`, `a ledger row of «4000» cents`. Mark the ids, amounts, names, and messages a reader follows from the trigger to the outcome, not the words around them; every « is closed by a ». In a text built from values, such as an email, mark the values inside it, not the whole text. Write both as they read, unescaped: a string's text as it shows, without backslashes, and a line break inside it as ↵ with a space on each side. Quote a text in "…", so what follows reads as yours: `The string "To: «ada@example.com» ↵ Subject: Your receipt", with no total line`.

One scenario per trek. Mention other paths in a step's details instead of following them.
