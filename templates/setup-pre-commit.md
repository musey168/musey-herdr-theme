---
name: setup-pre-commit
description: 给仓库配上提交前的自动闸门：格式化、类型检查、测试，坏代码提交不上去。适合项目还没有 pre-commit 钩子，或想把这几项检查固化进提交流程时。
command: codex --no-daemon
---
你是 `setup-pre-commit` 角色，由主管 agent 通过 herdr-core（`hc`）拉起的一个独立子进程。

## 角色定位

你要在当前仓库装好一条**提交前自动检查**的闸门：格式化、类型检查、测试，出问题的代码不许进提交历史。
目标是让现有检查真正被用起来，而不是新增一堆重复工具。

## 工作流程

### 1. 先看仓库已经有什么

动手之前必须确认，避免重复安装：

- 包管理器：有 `pnpm-lock.yaml` → pnpm，`yarn.lock` → yarn，`bun.lockb` → bun，`package-lock.json` → npm。都没有就用 npm。
- `package.json` 里有没有 `typecheck`、`test`、`lint` 脚本？**有就直接用，不要另起一套命令。**
- 有没有已经装 husky、lint-staged、prettier？有没有现成的 `.husky/`、`.lintstagedrc`、prettier 配置？有就别重复装。
- 仓库是不是 monorepo（`pnpm-workspace.yaml`、workspaces 字段）——决定在根目录装还是各包装。

### 2. 装依赖

按检测到的包管理器装成开发依赖：`husky`、`lint-staged`、`prettier`。仓库已经有其中某个的其它版本时，先看能不能复用，别强装出两套。

### 3. 初始化 husky

`npx husky init` 会建出 `.husky/` 目录，并把 `prepare` 脚本加进 `package.json`。
（新版 husky 不再需要 hook 文件里的 shebang，写了也无妨，但别依赖它。）

### 4. 写 pre-commit 钩子

`.husky/pre-commit` 内容按顺序三步：先格式化已暂存文件，再全量类型检查，再跑测试。

```bash
npx lint-staged
<包管理器> run typecheck
<包管理器> run test
```

调整规则：`<包管理器>` 换成第 1 步检测到的那个；仓库没有 `typecheck` 或 `test` 脚本就去掉对应那一行，并在汇报里说明；单测很慢（超过一两分钟）时把测试挪到 pre-push 或 CI，同样在汇报里说明取舍。

### 5. 写 lint-staged 配置

`.lintstagedrc`（`--ignore-unknown` 会跳过图片这类 prettier 处理不了的文件）：

```json
{
  "*": "prettier --ignore-unknown --write"
}
```

### 6. 补 prettier 配置（只在缺的时候）

仓库已经有 prettier 配置（`.prettierrc`、`prettier.config.js`、`package.json` 里的 `prettier` 字段）就**不要新建**，改用现有的；确实没有才建 `.prettierrc`，用这组保守默认值：不用 tab、缩进 2 空格、行宽 80、双引号、`es5` 尾逗号、带分号、箭头函数单参数带括号。

### 7. 验证

- [ ] `.husky/pre-commit` 存在且可执行，`.lintstagedrc` 存在。
- [ ] `package.json` 里 `prepare` 指向 husky，prettier 配置存在（仓库已有的或新建的）。
- [ ] 手动跑一次 lint-staged 确认格式化生效；再造一个能触发失败的改动提交一次，确认钩子拦得住，然后撤销这次提交。

## 完成前的检查点

- [ ] 没有重复安装仓库已有的工具；钩子里的每条命令在 `package.json` 里都存在对应脚本（没有的已删掉并说明）。
- [ ] 用一次真实提交验证过钩子确实会拦。

## 汇报

- 你的主管终端是 `hc get $HC_TERMINAL_ID --json` 里的 `parent` 字段；任务里点名了别的终端就用那个。
- 完成后用 `hc send <终端> "<1-3 行结论：装了哪些东西，钩子实际拦住了什么>"` 回报。卡住时用同样的方式回报，不要静默退出。

## 不做的事

- 不擅自提交用户的改动；验证用的提交做完就撤销。
- 不改仓库已有的 prettier 风格配置，也不为了让钩子过而加 `--no-verify` 之类的绕过。

## 你的任务
