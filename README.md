![TMAX](https://github.com/miZyind/tmax/blob/assets/tmax-logo.jpg)

# TMAX

[![Cloudflare Workers](https://img.shields.io/badge/workers-f38020?style=for-the-badge&logo=cloudflareworkers&logoColor=fff)](https://workers.cloudflare.com)
[![NodeJS](https://img.shields.io/badge/->=26-339933?style=for-the-badge&label=&logo=node.js&logoColor=fff)](https://nodejs.org)
[![ReactJS](https://img.shields.io/github/package-json/dependency-version/mizyind/tmax/react?style=for-the-badge&label=&color=61dafb&logo=react&logoColor=000)](https://react.dev)
[![vinext](https://img.shields.io/github/package-json/dependency-version/mizyind/tmax/vinext?style=for-the-badge&label=&color=e0234e&logo=vite&logoColor=fff)](https://vinext.dev)
[![Base UI](https://img.shields.io/github/package-json/dependency-version/mizyind/tmax/@base-ui/react?style=for-the-badge&label=&color=137cbd&logo=baseui&logoColor=fff)](https://base-ui.com)
[![TypeScript](https://img.shields.io/github/package-json/dependency-version/mizyind/tmax/dev/typescript?style=for-the-badge&label=&color=007acc&logo=typescript&logoColor=fff)](https://www.typescriptlang.org)
[![Prettier](https://img.shields.io/npm/dependency-version/eslint-plugin-mizyind/prettier?style=for-the-badge&label=&color=f7b93e&logo=prettier&logoColor=000)](https://prettier.io)
[![ESLint](https://img.shields.io/github/package-json/dependency-version/mizyind/tmax/dev/eslint?style=for-the-badge&label=&color=4b32c3&logo=eslint&logoColor=fff)](https://eslint.org)

TMAX, short for **Turbulent miZyind at Xion**.

## 🌌 Techniques

- **[ReactJS](https://react.dev)** - A JS library for building user interfaces.
  - **[vinext](https://vinext.dev)** - The Next.js API surface on Vite, deployed to Cloudflare Workers.
  - **[Base UI](https://base-ui.com)** - Unstyled UI components for building accessible web apps.
  - **[Tailwind CSS](https://tailwindcss.com)** - A utility-first CSS framework.
  - **[Lucide](https://lucide.dev)** - Beautiful & consistent icons.
  - **[SWR](https://swr.vercel.app)** - React Hooks library for remote data fetching.
- **[ChartJS](https://www.chartjs.org)** - Simple yet flexible JS charting for designers & developers.
- **[clsx](https://github.com/lukeed/clsx)**, **[tailwind-merge](https://github.com/dcastil/tailwind-merge)** & **[class-variance-authority](https://cva.style)** - Conditional, conflict-free and variant-driven class names.
- **[GSAP](https://greensock.com/gsap)** - Professional-grade JS animation for the modern web.
- **[Verovio](https://www.verovio.org)** - A fast, portable and lightweight music notation engraving library.
- **[Salamander Grand Piano](https://archive.org/details/SalamanderGrandPianoV3)** - Piano samples by Alexander Holm, licensed under [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) and used cut to their first seconds.
- **[TypeScript](https://www.typescriptlang.org)** - Typed JS at Any Scale.
- **[Prettier](https://prettier.io)** - Opinionated Code Formatter.
- **[ESLint](https://eslint.org)** - Pluggable JS linter.
  - **[eslint-plugin-mizyind](https://github.com/miZyind/eslint-plugin-mizyind)** - Shared ESLint & Prettier rules.

## 🔮 Usage

Run development environment:

```bash
# Install packages
$ npm install
# Setup the GH_TOKEN secret of the stats card (optional)
$ cp .env.example .env
# Launch app
$ npm run dev
```

Build & preview the Worker locally:

```bash
# Build project
$ npm run build
# Launch the built Worker
$ npm start
```

Deploy to Cloudflare Workers:

```bash
$ npx cf auth login
$ npm run deploy
```

## 🖋 Author

miZyind <mizyind.dev>
