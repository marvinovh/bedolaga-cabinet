# Deployment

- Deploy every completed change to the live environment for the affected project as part of the task, unless the user explicitly requests a local-only change.
- For the RichVPN cabinet (`web.richvpn.fun`), use the checkout at `/opt/richvpn-cabinet` and the bot API checkout at `/opt/remnawave-bedolaga-telegram-bot` as applicable.
- Build from the active production baseline and include the requested changes only. Preserve unrelated work and a rollback target. Verify the affected behavior on the live environment before reporting completion.
