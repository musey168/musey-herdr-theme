# vendor

上游 `mattpocock/skills` 插件（`mattpocock-skills` 1.3.2）的技能源码原样拷贝。

来源：`~/.codex/plugins/cache/mattpocock/mattpocock-skills/1.3.2/skills/<分类>/<技能名>/`

用途：让 `tools/sync_templates.py` 生成模板时不再依赖插件缓存目录——插件被关掉、缓存被清掉都不影响模板生成。

目录名用 frontmatter 里的 `name`（原插件按分类分层，这里拍平成 `skills/<name>/`）。

升级上游时：重新拷贝对应技能目录，并检查 `tools/sync_templates.py` 里的 `SKIP` 名单是否还对得上。
