# PortMaster 游戏源（R36S 本地版）

这是 [PortsMaster/PortMaster-New](https://github.com/PortsMaster/PortMaster-New) 上游仓库的本地副本，包含 **1500+ 个 PortMaster port** 的完整源文件（解包状态，一个 port 一个目录）。在其基础上做了两件事：

1. **本地修复**：修正了部分 port 在 Windows 检出后出现的问题（缺 shebang 的启动器、gameinfo/port.json 修订等，详见提交记录）。
2. **配合自研的 [PortMaster-Website](https://github.com/malik1988/PortMaster-Website)**：本仓库的 `ports/` 目录是该网站的**游戏数据源**，网站从这里扫描游戏库、导入到掌机。

## 仓库结构

| 目录 | 内容 | 大小 |
|:---|:---|---:|
| `ports/` | 全部 port（解包，每目录含 `port.json`、`gameinfo.xml`、启动器 `.sh`、游戏数据、封面） | ~46 GB |
| `runtimes/` | 引擎 runtime（Godot frt / .NET / löve / ags 等的 squashfs），供 port 挂载 | ~3.3 GB |
| `tools/` | 上游打包脚本（build_release.py 等） | ~174 KB |
| `releases/` | （空）上游发布产物目录 | — |
| `docs/screenshots/` | 配套网站的使用截图 | — |

## 配套网站使用说明

把本仓库与 [PortMaster-Website](https://github.com/malik1988/PortMaster-Website) 放在同一父目录下：

```
PortMaster/
├── PortMaster-New/        # 本仓库（游戏源）
│   └── ports/             # 网站自动扫描这里
└── PortMaster-Website/    # 网站程序
```

启动网站后即可浏览全部 1536 个 port 并导入到 R36S 掌机：

```bash
cd PortMaster-Website
npm install
node serve.js        # http://localhost:8080
```

### 浏览与勾选

游戏列表按封面卡片展示，点击卡片右上角圆形选择框勾选游戏：

![游戏列表与勾选](docs/screenshots/guide-games.png)

### 导入到掌机

点击「导入游戏到掌机」打开侧边栏，支持离线（SD 卡盘符）与在线（SSH）两种模式：

![导入侧边栏](docs/screenshots/guide-import.png)

导入时会自动完成：按 `port.json` 的 `items` 平铺安装（启动器 `.sh` 到 ports 根目录）、LF 行尾转换、补 shebang、封面复制到 `images/`、更新 `gamelist.xml`。

### 已安装游戏管理

查看掌机 / SD 卡上已安装的 port（封面、介绍、数据目录），一键删除并清理：

![已安装管理](docs/screenshots/guide-manage.png)

完整使用说明见网站仓库的 [guide.html](https://github.com/malik1988/PortMaster-Website/blob/main/website/guide.html)。

## 部署到 NAS

游戏数据约 **88 GB**（含 `.git`），**不适合放在 GitHub 上**（GitHub 建议仓库 <5GB，且拒绝 >100MB 的单文件——本仓库有 18 个这样的文件）。推荐方式：

- **NAS 部署网站**：见网站仓库的 [Docker 部署说明](https://github.com/malik1988/PortMaster-Website/blob/main/DOCKER.md)，通过卷挂载本仓库的 `ports/` 目录即可获得完整游戏库。
- **同步本仓库到 NAS**：直接用文件同步（robocopy / rsync / SMB 共享）复制整个目录，不必走 git。

## 与上游同步

```bash
git fetch upstream
git merge upstream/main   # 或 rebase，冲突通常出在本地修复过的文件
```

## 上游文档

- [CONTRIBUTING.md](CONTRIBUTING.md)：如何新增 / 更新 port
- [SOURCE_SETUP.txt](SOURCE_SETUP.txt)：上游开发环境配置
- 官方站点：[portmaster.games](https://portmaster.games/)
