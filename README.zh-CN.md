# Cinderwatch

[English](README.md) | 简体中文

一个可自动游玩的 3D 等距视角塔防游戏，支持打包为单个离线 HTML 文件直接运行。

几座点燃火光的防御塔守卫着废墟要塞的大烽火台，抵御源源不断的怪物大军。战场横跨五片土地：幽暗的山口、雪原、沼泽、熔岩裂谷以及暮色沙漠。页面加载即由 AI 指挥官自动开局，你也可以随时接管指挥权。

**[在浏览器中试玩](https://kevintngo.github.io/cinderwatch/)** · [观看 20 秒实机演示](https://kevintngo.github.io/cinderwatch/media/gameplay-20s.mp4)

![骨巨人在防御塔之间崩解](media/screenshot.jpg)

## 游戏特色

- **四种防御塔，每种三级**：在脚手架中逐块搭建成型，包括箭塔（Archer tower）、炮台（Bombard）、风暴尖塔（Storm spire）与卫兵哨所（Guard post）。
- **二十种怪物**：每种都有独立模型与机制，涵盖骷髅、巨鼠、分裂史莱姆、持盾骷髅骑士、蝙蝠，以及：
  - 受伤越多跑得越快的食尸鬼、凶猛的恐狼、可绕过步兵阻挡的洞穴蜘蛛与圣甲虫
  - 携带火药桶自爆并同时波及敌我的工兵（Sapper）、淡化期间免疫箭矢与刀剑的怨灵（Wraith）
  - 提升周围友军移速的战鼓手（War drummer）、边走边召唤骷髅的死灵法师（Necromancer）
  - 大步跳跃前进的沼泽蟾蜍、倒下后爆出圣甲虫的木乃伊、倒下后爆出蜘蛛的育母（Brood mother）
  - 脱战回血的巨魔（Troll）、高减伤的石魔像（Golem），以及空中的石像鬼与发光幽火（Wisp）
- **每五波一次 Boss 战，每片土地一位 Boss**：骨巨人（Bone Giant）、可冻结周围防御塔的霜巨人（Frost Jotun）、蛛后（Brood Queen）、熔岩巨像（Magma Colossus）与埋葬之王（The Buried King）；再次回到灰烬山口时还会迎战食人魔（Ogre）。不同地貌也会偏重特定怪物，并为其染上契合环境的色调。
- **会重组的战场**：每次击败 Boss 后，当前地块会崩塌解体，下一片拥有全新道路与地形的战场会从黑暗中升起并拼装成型。
- **五种地貌**：灰烬山口（Ashen Pass）、霜降之地（Frostfall，积雪、冰封溪流与飘雪）、泥沼泽（Mirefen，泥潭、垂柳、发光蘑菇与萤火虫）、余烬裂谷（Emberscar，熔岩河、焦树与飘落余烬）和暮色台地（Duskmesa，沙丘、棕榈与绿洲）。未指定种子时将随机选择起始地貌。
- **以光影为核心主角**：摇曳的大烽火台、每座塔上的火盆、火箭、炮口火光、连锁闪电以及动态移动阴影。
- **微缩模型视觉风格**：场景以约半分辨率渲染，并叠加有序抖动（Ordered Dither）、基于深度的移轴景深模糊（Tilt-Shift DOF）、暗角（Vignette）与胶片颗粒。
- **零外部资源文件**：所有三维模型、纹理贴图与音效均由代码实时生成。
- **贴心交互细节**：每种怪物首次出现时会弹出特性提示；防御塔菜单会展示下一级属性预览；波次面板会显示提前召怪可获得的金币奖励；最高波次与静音偏好会自动持久化保存。

![霜降之地、泥沼泽、余烬裂谷与暮色台地](media/biomes.jpg)

![战场崩塌过程](media/crumble.jpg)

## 操作说明

游戏无需操作即可自动进行。只要你发出第一条指令，便会立即接管战场，AI 指挥官会退居幕后，直到你主动交还指挥权。

| 输入 | 效果 |
| --- | --- |
| 悬停空基座或防御塔 | 高亮显示并预览攻击范围 |
| 点击或轻触空基座 | 打开建造菜单 |
| 点击或轻触已有防御塔 | 升级或出售 |
| `1` 到 `4` | 选择对应类型的防御塔 |
| `U` | 升级当前悬停或选中的防御塔 |
| `X` | 出售选中的防御塔（连按两次或点击两次出售确认） |
| `Space` | 提前召唤下一波怪物 |
| `C` 或点击指挥官面板 | 在玩家接管与 AI 托管之间切换 |
| `M` | 静音开关（自动记忆设置） |
| `P` | 暂停（暂停期间仍可自由移动视角与建造） |
| `Tab` | 切换游戏倍速：1x / 2x / 3x |
| 鼠标滚轮或触控板双指缩放 | 以指针位置为中心缩放视角 |
| `+` / `-` 或角落按钮 | 放大与缩小 |
| 拖拽地面、方向键或 `W` `A` `S` `D` | 平移视角 |
| 双击地面 | 放大至该位置，再次双击恢复 |
| `F`、`0` 或 Follow the fight 按钮 | 将视角交还给自动跟随镜头 |
| `Esc` | 关闭当前菜单 |
| 手柄 | 摇杆或十字键选择基座，A 打开与确认，B 关闭，X 升级，Y 提前召怪 |

浏览器默认在用户首次交互前屏蔽音频，因此首次点击、轻触或按键后才会开启声音。

### 手机与平板触控

支持竖屏与横屏自适应，并会随屏幕旋转自动调整布局。

| 触控操作 | 效果 |
| --- | --- |
| 轻触空基座 | 打开建造菜单 |
| 轻触菜单中的塔图标 | 预览介绍与范围，再次轻触确认建造 |
| 轻触已有防御塔 | 升级或出售（出售需二次确认） |
| 轻触波次面板 | 提前召唤下一波 |
| 轻触指挥官面板 | 切换 AI 托管 / 玩家控制 |
| 单指拖拽 | 平移视角 |
| 双指捏合或 `+` / `-` 按钮 | 缩放视角（可缩至全景） |
| 双击地面 | 放大至该区域，再次双击复原 |
| Follow the fight 按钮 | 恢复镜头自动跟随 |
| 底部功能栏 | 暂停、倍速、声音、缩放，以及全屏（若浏览器支持） |

界面已避开刘海屏与底部手势条区域，按钮针对触控尺寸优化，游玩时请求屏幕常亮，切至后台自动暂停音频；添加到主屏幕后可以全屏模式运行。页面同时禁用了浏览器自带的双击放大与捏合缩放，避免画面意外卡在局部缩放状态。

触控交互通过 Chrome 手机模拟环境测试，尚未在真机全面验证；手柄输入尚未在实体手柄硬件上实测。

## 运行与开发

```bash
npm install
npm run dev
```

如需构建可直接通过 `file://` 离线打开的单个 HTML 文件：

```bash
npm run build:singlefile
# 构建产物位于 dist-singlefile/index.html，无需启动服务器或联网即可运行
```

## 构建与检查

```bash
npm run build             # 标准 Vite 生产构建（输出至 dist/，Three.js 独立拆包）
npm run build:singlefile  # 单文件离线 HTML 构建（输出至 dist-singlefile/index.html）
npm run typecheck         # TypeScript 严格类型检查（tsc --noEmit）
npm run lint              # ESLint 9 代码规范检查
npm run test              # Vitest 单元测试
```

## 目录结构

| 路径 | 说明 |
| --- | --- |
| `index.html` | 应用 HTML 入口 |
| `src/core/` | 全局状态、类型定义、相机控制、PRNG/噪声/数学工具 |
| `src/render/` | 程序化纹理、Soup 网格构建器、受光材质、后处理管线、特效与天气系统 |
| `src/shaders/` | 独立 GLSL 顶点/片元着色器及公共片段（通过 `vite-plugin-glsl` 引入） |
| `src/world/` | 五种地貌配置、程序化道路布局、地形分块、道具与植被 |
| `src/entities/` | 实例化骨骼绑定、碎片物理、怪物图鉴模型 |
| `src/gameplay/` | 防御塔、怪物与人群避让模拟、波次调度与 AI 指挥官 |
| `src/ui/` | 像素位图字体、2D HUD 界面、菜单与键鼠/触控/手柄输入 |
| `src/audio/` | 程序化 Web Audio 合成器与空间音效 |
| `src/main.ts` | 主循环、初始化入口与 `window.__cw` 调试接口 |
| `tests/` | Vitest 单元测试 |
| `tools/` | 无头 Chrome CDP 截图与确定性录制脚本 |

## 开发与调试工具

`tools/` 下的两个脚本均通过无头 Chrome 运行，需要 Node 22 或更高版本。如果 Chrome 不在 macOS 默认路径，可通过 `CHROME` 环境变量指定；`ffmpeg` 不在 `PATH` 中时可通过 `FFMPEG` 指定。

```bash
node tools/cdp.js "seed=4&ff=30" wait:2000 shot:battle eval:"__cw.G.lives"
```

`cdp.js` 以实时模式运行游戏，支持 `wait`、`shot`、`eval`、`click`、`move` 和 `key` 步骤，截图保存在 `tools/shots/`。设置 `MOBILE=1`（及 `DPR=3`）可模拟指定分辨率的触控设备，并额外支持 `tap`、`drag`、`pinch`、`rotate` 与 `safe` 步骤：

```bash
MOBILE=1 DPR=3 node tools/cdp.js "seed=4" 390,844 wait:2000 tap:195,500 shot:phone rotate:844,390 shot:phone-wide
```

```bash
node tools/record.js scan 4 200
node tools/record.js capture 4 5130-5490,9870-10230 out.mp4
```

`record.js` 以固定 `1/60` 秒步长推进游戏，因此相同种子每次都会得到完全一致的重放结果：`scan` 用于记录事件时间线，`stills` 导出指定帧截图，`capture` 将指定帧区间与游戏自身音频合成视频。

URL 调试参数示例（`index.html#seed=4&fps=1`）：

| 参数 | 作用 |
| --- | --- |
| `seed=N` | 固定战场与整局随机序列（从灰烬山口开始） |
| `biome=NAME` | 指定起始地貌：`ashen`、`frost`、`fen`、`ember` 或 `dunes` |
| `level=N`, `k=N` | 从指定关卡或波次开始 |
| `ff=S` | 在首帧渲染前快进 S 秒 |
| `fps=1` | 显示帧率、分辨率与 Draw Call 数量 |
| `nodof=1` | 关闭移轴景深模糊 |
| `noscale=1` | 关闭自动分辨率缩放 |
| `noopt=1` | 每帧全量刷新阴影贴图并全像素模糊（用于性能对比） |
| `manual=1` | 不自动启动主循环（供 `record.js` 逐帧驱动） |

## 开源协议

[MIT](LICENSE)。构建产物包含 [three.js](https://threejs.org) r170，同样采用 MIT 协议（[声明文件](vendor/LICENSE-three.txt)）。
