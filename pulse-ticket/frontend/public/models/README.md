# 高精 `.glb` 模型资产接入指南（零 Blender 工作流）

本目录用于存放 PulseTicket 3D 虚拟景区的高精度 `.glb` 文物/建筑模型。系统内置了 **离线 Draco 解码器（`/draco/gltf/`）** 与 **包围盒自动居中/等比缩放/自动落地**，无需打开 Blender 调整坐标。

---

## 方式一：浏览器内即时预览（最快验证）

1. 打开任意 3D 虚拟景区（如三星堆 `/spots/4/virtual-tour` 或故宫 `/spots/1/virtual-tour`）。
2. 点击右上角 **「模型工坊」** 按钮。
3. 在对应文物/大殿槽位点击 **「导入本地 .glb」**，直接选择你从 Sketchfab 下载或用 AI 生成的 `.glb` 文件。
4. 如需微调朝向或尺寸，直接在面板拖动 **缩放 / 旋转 / 高度** 滑块即可实时看到效果。

---

## 方式二：持久化接入项目（推荐）

### 1. 获取高精 `.glb` 模型
- **AI 图生 3D（最推荐三星堆文物）**：使用网页版 **腾讯混元 3D**、**Tripo AI** 或 **Meshy**，上传文物高清图（或复制「模型工坊」里内置的英文提示词），直接导出 `.glb`。
- **免费真实扫描模型**：在 [Sketchfab](https://sketchfab.com) 勾选 `Downloadable` 并按 `CC0 / CC BY` 筛选下载 `.glb`。

### 2. （可选）一行命令把模型压缩 80%（Draco + WebP）
如果下载的 `.glb` 大于 10 MB，可在 `frontend` 目录下直接用 `gltf-transform` 压缩（无需 Blender）：

```powershell
npx @gltf-transform/cli optimize input.glb public/models/sanxingdui/protruding-mask.glb --compress draco --texture-compress webp --texture-size 1024
```

### 3. 按槽位命名放入目录并自动同步

| 景区目录 | 槽位文件名 | 对应展品 / 建筑 |
| :--- | :--- | :--- |
| `public/models/sanxingdui/` | `sacred-tree.glb` | 一号青铜神树 |
| `public/models/sanxingdui/` | `standing-figure.glb` | 青铜大立人像 |
| `public/models/sanxingdui/` | `protruding-mask.glb` | 青铜纵目面具 |
| `public/models/sanxingdui/` | `gold-mask.glb` | 黄金面具 |
| `public/models/sanxingdui/` | `gold-scepter.glb` | 古蜀金杖 |
| `public/models/sanxingdui/` | `sun-wheel.glb` | 青铜太阳轮 |
| `public/models/palace/` | `taihe-hall.glb` | 太和殿主殿 |
| `public/models/palace/` | `zhonghe-hall.glb` | 中和殿 |
| `public/models/palace/` | `baohe-hall.glb` | 保和殿 |
| `public/models/palace/` | `bronze-lion-west.glb` | 太和门西铜狮 |
| `public/models/palace/` | `bronze-lion-east.glb` | 太和门东铜狮 |

放好后在 `pulse-ticket/frontend` 运行：

```powershell
npm run models:sync
```

脚本会自动检测已存在的 `.glb` 文件并更新 `public/models/manifest.json` 的 `enabled` 状态，刷新页面即可自动加载高精模型；未放置文件的槽位会自动平滑回退为内置精修 PBR 模型。
