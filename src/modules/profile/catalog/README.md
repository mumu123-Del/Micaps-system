# MICAPS Profile Sources

本目录由 meteo-library 技能初始化。

- `registry.json` — 唯一事实源（台账），所有条目数据只写在这里。
- `index.md` — 由 `render_index.py` 渲染生成的总览索引，勿手改。
- `notes/` — 可选：逐条扩展笔记（<id>.md）。
- `assets/` — 可选：下载的 PDF、数据说明等附件。

常用命令：
    python3 <meteo-library>/scripts/render_index.py registry.json --out index.md
    python3 <meteo-library>/scripts/check_links.py registry.json --timeout 10
