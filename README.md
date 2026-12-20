# Imageladen

An app store for AppImages: browse a catalog, read the project's GitHub README as the description,
install with one click. Imageladen adds the app to the start menu, keeps it up to date, can switch
back to older versions and cleans up on removal. It also ships a CLI (`laden`) with JSON output for
agents.

Status: in development, see the order of work in the plan.

- Plan: [docs/PLAN.md](docs/PLAN.md)
- Mockup sources: [docs/mockup/](docs/mockup/)

## Language

Imageladen is an international project. Code, comments, documentation, commits, pull requests and
issues are in English. The app's interface is available in English and German.

## Development

Requires [Bun](https://bun.sh) (version in `package.json`).

```bash
bun install
bun run dev        # service on 127.0.0.1:47800 and the Vite dev server
```

Then open <http://localhost:5173/?token=dev>.

---

<div align="center">

<sub>License: <a href="LICENSE">GPL-3.0</a> · © Tristan Teufel and contributors<br>
Changed versions you pass on must offer their source code under the GPL; a commercial license without these obligations is available via <a href="https://teufel-it.de">teufel-it.de</a>.</sub>

</div>
