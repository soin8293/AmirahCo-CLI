# AmirahCo CLI screenshot tour

Follow a reading list project from setup through a draft revision. These screenshots show Windows previews r18 through r21. The [published r14 pilot](quick-start-windows.md) uses PowerShell during installation.

[Windows setup](#windows-setup) · [Opening menu](#opening-menu) · [Team size](#team-size) · [Context review](#context-review) · [Recovering a draft](#recovering-a-draft)

## Windows setup

Select **Get started** to choose where to install the CLI and which shortcuts to create. You can connect a provider after installation.

![Windows setup welcome screen with Elric and the Get started button](../assets/github/screenshots/setup-welcome.png)

Keep the wizard open while it verifies the application files. The progress bar shows how far setup has come, and the line beneath it names the current step.

![Windows setup verifying application files at 55 percent](../assets/github/screenshots/setup-progress.png)

[Watch Elric animate during setup (GIF)](../assets/github/screenshots/setup-progress.gif)

## Opening menu

Use **↑** and **↓** to highlight an option and **Enter** to select it. Choose **Add API key** to configure access, **New chat** for a conversation or **New project** to follow the reading-list example below. The provider and model shown here depend on your settings.

![The Lead tab, AmirahCo CLI logo, globe, provider table and startup menu with New project selected](../assets/github/screenshots/cli-menu.png)

Scroll up to see Elric. Press **Ctrl+End** to return to the bottom.

![Elric the snow leopard rendered in emerald characters above the six startup options](../assets/github/screenshots/cli-elric.png)

## Team size

For a local reading list, the CLI recommends one agent. You can accept that recommendation or choose a different total. The lead counts toward the number you select.

![Team size menu with one agent recommended and options for two, three or a custom total](../assets/github/screenshots/cli-agents.png)

## Context review

Check the goal, requirements and success criteria together. In this example, books and their status need to survive closing and reopening the app. If anything is missing, choose **Edit answers or project details**.

![Review screen for a reading list with local storage, finished books and filtering by status](../assets/github/screenshots/cli-context.png)

**Confirm context and draft PRD** saves your answers and starts drafting the product requirements document. You can review it and request changes before approving it. Starting work takes a separate **Build** action.

## Recovering a draft

In this r21 preview, a simulated access error interrupts a revision. On reopening, the CLI shows the last saved draft and two questions. It waits for you to retry, so reopening alone uses no API allowance.

![Saved revision 1 with an expired access message and two questions about the reading list](../assets/github/screenshots/cli-reopened.png)

Once access is restored, choose **Request changes** to review your answers before sending them. Here the list should start empty and sort finished books by title. Revision 2 includes both decisions. You can approve it or ask for another change.

![Revision 2 with both requested changes and Approve this PRD selected](../assets/github/screenshots/cli-recovered.png)

[Try this project](FIRST-PROJECT.md) · [Troubleshoot a saved draft](TROUBLESHOOTING.md#an-unfinished-draft-opens-with-questions) · [Documentation index](README.md)
