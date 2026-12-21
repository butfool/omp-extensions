# AGENTS.md

本仓库是 butfool 的 omp 插件集合，同时作为一个 omp marketplace 发布（`name: butfool-omp-extensions`）。

## 目录约定

- 每个插件一个根目录：`omp-ipc-consent/`、`omp-mermaid-image/`，各自是独立包，带 `package.json`（`omp.extensions` 声明入口）、`README.md`、`CHANGELOG.md`、`LICENSE`、`tsconfig.json`。
- 插件目录内的规则以该目录自己的 `AGENTS.md` 为准（如 `omp-ipc-consent/AGENTS.md`）。
- marketplace 目录是 `.omp-plugin/marketplace.json`，插件条目的 `source` 指向根目录下的插件目录（`./<插件名>`）。

## 本地开发与发布

- 本地开发用 `omp plugin link <插件目录>`：在 `~/.omp/plugins/node_modules/` 建软链直接指向工作区，改代码后 `/reload` 或重启 omp 即生效。
- `omp plugin install <插件名>@butfool-omp-extensions` 安装的是从 GitHub 仓库拉取的版本快照（缓存在 `~/.omp/plugins/` 下），不会跟随本地工作区改动；它用于发布和其他机器安装。
- 同一个插件不要同时 link 和 marketplace install，包名冲突会被拒绝；切换前先卸载现有安装。
- 推送后其他机器执行：
  ```bash
  omp plugin marketplace add butfool/omp-extensions
  omp plugin install <插件名>@butfool-omp-extensions
  ```

## 改动插件时

- 行为变更同步更新该插件的 `README.md`，并在 `CHANGELOG.md` 顶部加版本条目，同时提升 `package.json` 的 `version`。
- 新增插件：在根目录新建插件目录并配好 `package.json` 的 `omp.extensions`，在 `.omp-plugin/marketplace.json` 的 `plugins` 中加入 `"source": "./<目录>"`，在根 `README.md` 的插件表中登记，并加 `CHANGELOG.md`、`LICENSE`、`README.md`。
- 类型检查：各插件目录执行 `npm run typecheck`。
