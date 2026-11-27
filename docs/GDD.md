# 烬守（Cinderwatch）游戏设计文档（GDD）

> [!NOTE]
> 本文档基于 [cinderwatch](file:///Volumes/M1/ThreeJSTest/cinderwatch) 现网源码反向整理。所有可调数值常量统一抽离于 [src/data/](file:///Volumes/M1/ThreeJSTest/cinderwatch/src/data/index.ts)，完整定量数值表请配合查阅自动生成的 [GDD_NUMERICS.md](file:///Volumes/M1/ThreeJSTest/cinderwatch/docs/GDD_NUMERICS.md)。

---

## 一、游戏概览与产品定位

- **游戏名称**：烬守 · Cinderwatch
- **核心品类**：3D 等距视角即时战术塔防（Kingdom Rush 式微操塔防 + 程序化微缩沙盘）
- **运行平台**：桌面与移动端现代浏览器（WebGL 2），支持 `vite-plugin-singlefile` 单文件离线运行与 B站 Toy 平台小游戏嵌入。
- **美术与资产管线**：零外部 PNG / GLTF / MP3 资源，全套 **512x512 程序化高清 PBR 贴图（Color / Normal / Roughness / AO）**、程序化骨骼建筑/怪物网格与 Web Audio 实时合成音效于运行时构建。
- **核心体验支柱**：
  1. **防线空间博弈**：36 × 36 立体岛屿地形与蜿蜒道路，11 座高低落差基座配合四塔定位分工。
  2. **四阶专精与伤害克制**：4 种基础塔 3 级后二选一转职为 8 种差异化四阶终极塔，围绕「物理护甲 / 魔法抗性 / 真实伤害 / 破甲 / 定身 / 传染 / 传送」构建配合链。
  3. **英雄与双法术微操**：随时全图调遣圣骑士奥尔德里克拦截关键缺口，配合陨石天降（`Q`）与王国援军（`E`）主动救场，并通过「提前召怪」换取额外金币与等量法术冷却缩减。
  4. **五关战役 + 星辰科技树 + 无尽冲击**：逐步征服 5 个差异化生态群落，积累通关星辰构筑 6 大科技树，通关第 5 关后解锁无尽守卫模式冲击排行榜。

---

## 二、核心玩法循环与状态机架构

### 2.1 全局生命周期状态机

游戏通过 `G.phase` 严格控制岛屿升降、战斗循环、结算与切换过渡（[game.ts](file:///Volumes/M1/ThreeJSTest/cinderwatch/src/gameplay/game.ts#L444-L749)）：

```mermaid
stateDiagram-v2
    [*] --> rise: 启动关卡 / 切换地图
    rise --> play: 棋盘块升起就位 + 点燃中央烽火
    play --> clear: 无尽模式击败第5波Boss且场内清零
    play --> victory: 战役模式击败最终波Boss且场内清零
    play --> defeat: 烽火生命值归零 (G.lives <= 0)
    clear --> crumble: 停顿 2.6s 展示横幅后地形崩落
    victory --> crumble: 玩家点击「下一关 / 重战 / 进入无尽」
    defeat --> crumble: 玩家点击重战 (或 #ai 测试模式 4.4s 后自动重启)
    crumble --> rise: 碎片坠落完毕，准备新生态或重开本关
```

### 2.2 双模式规则对比

| 维度 | 五关战役模式 (`mode = 'campaign'`) | 无尽守卫模式 (`mode = 'endless'`) |
| :--- | :--- | :--- |
| 解锁条件 | 默认开放第 1 关（选关面板可直接挑战已定 5 关） | 通关第 5 关（`stageStars[4] > 0`）后解锁 |
| 关卡配置 | 5 关固定地图种子（101 / 202 / 303 / 404 / 505）与生态 | 连续递增层级（`G.level++`），每 5 波切换岛屿生态 |
| 波次与 Boss | 阶段固定总波数 `6 / 7 / 8 / 9 / 10`，**仅在最后一波出现首领** | 每层固定 5 波循环，每逢第 5 波（总第 5、10、15... 波）出首领 |
| 局内 HUD 波次 | 本地进度 `第 X/N 波` / `Wave X/N` | 累计波次 `第 X 波` / `Wave X` |
| 胜利结算与成长 | 1–3 星评定并保存至本地及云端，解锁星辰科技树加点 | 刷新最高波次纪录（`bestWave`）并同步至守卫榜单 |

---

## 三、地图拓扑与五大生态群落

### 3.1 棋盘拓扑规范（[layout.ts](file:///Volumes/M1/ThreeJSTest/cinderwatch/src/world/layout.ts)）

- **岛屿尺寸**：半宽 `BH = 18`（总尺寸 `36 × 36` 世界单位），划分为 `6 × 6` 个 `6 × 6` 棋盘碎块（`CHUNK = 6`, `NCH = 6`），支持整盘崩落与升起动画。
- **道路与路径采样**：Catmull-Rom 样条平滑生成道路中心线并按 `PATH_STEP = 0.3` 等距重采样，半宽 `ROAD_HALF = 1.25`；起点为怪物洞窟（`B.cave`），终点为王国烽火（`B.beacon`）。
- **建塔基座**：每关动态布局 **11 座石质建塔基座**（优先分布于道路弯折覆盖率最高点及岔流两侧），通过路径覆盖采样 `padCoverage()` 评估辐射效率。

### 3.2 五大生态群落映射（[biome.ts](file:///Volumes/M1/ThreeJSTest/cinderwatch/src/world/biome.ts) & [waves.json](file:///Volumes/M1/ThreeJSTest/cinderwatch/src/data/waves.json)）

| 关卡 | 生态 Key | 中文名称 | 视觉氛围与天气特征 | 核心出怪倾向 | 专属首领 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 第 1 关 | `ashen` | 绿野要塞 | 翠绿草甸、落叶林、清澈溪流瀑布、飘散微尘 | 食尸鬼、怨灵、死灵法师权重提高并提前解锁 | 骨巨人 / 食人魔 |
| 第 2 关 | `frost` | 霜峰隘口 | 积雪岩崖、冰封水面、冷杉林、双层飘雪风雪 | 恐狼、石魔像高频出没（无沼泽蟾蜍） | 霜巨人 (`jotun`) |
| 第 3 关 | `fen` | 幽林泥沼 | 毒绿沼泽、柳树与蛛网、幽绿萤火虫与细雾 | 沼泽蟾蜍、幽火、蜘蛛、育母、史莱姆群 | 蛛后 (`queen`) |
| 第 4 关 | `ember` | 熔岩裂谷 | 黑曜岩壁、熔岩河道与焦灼火山树、上升火星与灰烬 | 爆破工兵、飞行石像鬼、石魔像与幽火 | 熔岩巨像 (`colossus`) |
| 第 5 关 | `dunes` | 金沙台地 | 砂岩台地、棕榈绿洲、风沙粒子与暖金暮光 | 木乃伊、圣甲虫海、恐狼与工兵混合军团 | 埋葬之王 (`king`) |

---

## 四、防御塔与四阶专精系统

全部建造与转职通过地图上的 **3D 环形战术菜单**（Radial Menu）完成（[towers.ts](file:///Volumes/M1/ThreeJSTest/cinderwatch/src/gameplay/towers.ts)、[hud.ts](file:///Volumes/M1/ThreeJSTest/cinderwatch/src/ui/hud.ts)）：

### 4.1 四类基础塔职责与 1–3 阶进化

1. **箭塔（`archer`）**：对地对空高速单体输出；1/2/3 阶分别配置 `1 / 2 / 3` 名射手，随等级增高木石哨楼与旗帜，全阶段附带物理暴击几率。
2. **炮台（`bombard`）**：超远射程重磅抛物线炮击（存在最小盲区 `minRange = 2.3`），仅可打击地面目标，落地产生圆形范围溅射物理伤害与击退效果，适合应对集群虫群与低甲海。
3. **奥术法塔（`spire`）**：发射对地对空多目标链式魔法电弧（跳过最近未受击目标，随等级扩展至 `3 / 4 / 6` 跳），附带稳定减速，可有效克制高物理护甲重甲单位及物理免疫的虚化怨灵。
4. **王国兵营（`guard`）**：于射程内道路设置「集结点」（Rally Point），持续派遣并复活 `2 / 3 / 3` 名重甲持盾步兵在道路上近战拦截敌军，阵亡后自动倒计时补员，脱战自动回血，为法塔与炮台创造输出窗口。

### 4.2 八个四阶专精分支（Lv3 后二选一转职）

```mermaid
flowchart LR
    A["箭塔 Lv3"] --> A1["森林游侠 · Ranger: 真伤毒箭 + 藤蔓定身"]
    A --> A2["火枪手营 · Musketeer: 超远穿甲 + 高暴重击"]
    G["兵营 Lv3"] --> G1["圣殿骑士 · Paladin: 45%护甲重坦 + 高速自疗"]
    G --> G2["狂战大厅 · Barbarian: 高伤双斧 + 每3击旋风斩"]
    S["法塔 Lv3"] --> S1["奥术殿堂 · Arcane: 高爆魔束 + 概率传送退敌"]
    S --> S2["巫师高塔 · Sorcerer: 5目标强减速 + 50%物甲削弱"]
    B["炮台 Lv3"] --> B1["大贝莎炮 · Bertha: 超重溅射 + 3枚二次集束弹"]
    B --> B2["特斯拉塔 · Tesla: 对空对地5目标高压链式电弧"]
```

### 4.3 拆塔与经济策略

- **60% 返还原则**：任意已建造的防御塔均可随时点击二次确认出售，即时返还累计投入金币的 `60%`，便于针对特定生态或末波 Boss 临时调整阵容（如后期将部分兵营替换为输出塔，或将地面炮台转职为可打空的特斯拉塔）。

---

## 五、英雄与主动法术系统

### 5.1 英雄：圣骑士 · 奥尔德里克（[hero.ts](file:///Volumes/M1/ThreeJSTest/cinderwatch/src/gameplay/hero.ts)）

- **全图调遣**：玩家按下 `H` 键或点击底栏英雄头像进入指挥态，点击战场上任意可通行点即可令奥尔德里克即时跑向新集结点并切换防线，无需任何费用。
- **攻防与技能**：具备重型板甲（`38%` 物理减伤）、单体剑击与冷却 `11s` 的范围主动技「日炎顺劈」（造成 `2.15x` 真实暴击伤害并触发金红焰浪）。
- **局内成长与复活**：随普攻、释放顺劈与全图怪物击杀获取经验，单局内最高升至 **Lv.10**（每次升级永久增加最大生命与攻击力，并当场回满生命）。阵亡后于当前集结点原地进入复活倒计时（基础 `16s`，科技最高缩短至 `12s`），无任何经济惩罚。

### 5.2 双主动战术法术（[spells.ts](file:///Volumes/M1/ThreeJSTest/cinderwatch/src/gameplay/spells.ts)）

1. **陨石天降（快捷键 `Q`）**：向目标区域依次砸落 3 颗火陨石（主弹 + 两枚偏移副弹），造成范围魔法爆破、20% 破甲并留下持续 4 秒的灼烧焦土（每 0.4s 对地面敌人造成持续魔法伤害）。伤害与焦土随当前波次逐步强化。
2. **王国援军（快捷键 `E`）**：立即于点击点附近的道路部署 2 名限时 18 秒的民兵拦截敌军，生命与攻击力随波次动态成长，专用于紧急堵漏、拦截绕行蜘蛛或迫使工兵提前就地引爆。
3. **战术联动（早呼波次）**：在波间倒计时点击「提前召怪」旗帜（或按 `Space`），不仅可获得 `剩余秒数 × 3.5` 金币奖励，还会**等量缩减陨石与援军的剩余冷却时间**，鼓励高节奏微操。

---

## 六、敌军图鉴分类与底层寻路规则

共包含 **27 种敌军**（21 种常规与精英怪 + 6 种关卡首领，完整数值详见 [GDD_NUMERICS.md](file:///Volumes/M1/ThreeJSTest/cinderwatch/docs/GDD_NUMERICS.md) 第四章）：

| 战术类别 | 代表单位 | 核心对抗机制 |
| :--- | :--- | :--- |
| 集群快攻 | 巨鼠、圣甲虫、恐狼、食尸鬼 | 低血高移速（食尸鬼受伤越重跑得越快），需炮台范围溅射或兵营拦停 |
| 灵巧潜行 | 洞穴蜘蛛、圣甲虫 (`slip`) | 直接从普通步兵身旁溜过不被阻挡，需靠援军微操拦截、箭塔点杀或游侠藤蔓定身 |
| 重甲铁壁 | 骷髅骑士、石魔像、巨魔 | 高物理护甲（石魔像额外自带 `50%` 减速抗性；巨魔脱战回血），需奥术法塔、巫师高塔破甲、火枪手穿甲或游侠毒真伤 |
| 空中突袭 | 蝙蝠、幽火、石像鬼 (`fly`) | 无视地面道路与近战拦截，仅箭塔、法塔、游侠/火枪手/奥术/巫师/特斯拉可对空命中（石像鬼高物甲，需法塔或特斯拉压制） |
| 召唤与分裂 | 史莱姆、木乃伊、育母、死灵法师 | 死亡后爆出子体（史莱姆->小史莱姆，木乃伊->圣甲虫，育母->蜘蛛），或沿途周期性唤起新单位 |
| 特殊机制 | 工兵、怨灵、战鼓手 | 工兵接触近战单位自爆伤及敌我；怨灵周期性进入虚化免疫全部物理伤害；战鼓手为周围友军提供加速光环 |
| 六大首领 | 骨巨人、食人魔、霜巨人、蛛后、熔岩巨像、埋葬之王 | 被近战拦住时仅降速至 `55%` 不会完全停步；附带 AO 挥棒击退、重踏冻塔（霜巨人）、孵卵召唤（蛛后/埋葬之王）或濒死狂暴（熔岩巨像） |

- **道路拥挤与超车逻辑**（[monsters.ts](file:///Volumes/M1/ThreeJSTest/cinderwatch/src/gameplay/monsters.ts#L990-L1065)）：道路上所有地面单位按纵向里程 `s` 与横向偏移 `lat` 实时计算碰撞与质量推挤（单位质量决定谁被挤开）；前方受阻且未被近战锁定的怪物会自动尝试向左右空闲车道换道超车，避免单行死锁。

---

## 七、局外星辰科技树与平台系统

### 7.1 六大星辰科技（[campaign.ts](file:///Volumes/M1/ThreeJSTest/cinderwatch/src/gameplay/campaign.ts)）

- 涵盖「弓箭营地 / 王国兵营 / 奥术学院 / 重炮工坊 / 陨石与援军 / 英雄试炼」6 条线，每条 3 阶分别消耗 `1 / 2 / 3` 星。
- **策略深度**：全 5 关满分仅产 **15 星**，而点满 6 条线需 **36 星**。玩家必须在「双主塔满阶 + 辅助一阶」之间做构筑权衡，且支持在备战期随时一键 **免费重置返还全部分数**。

### 7.2 操作交互与游戏设置（[settings.ts](file:///Volumes/M1/ThreeJSTest/cinderwatch/src/core/settings.ts)）

- **快捷热键**：`1–4` 预选四类防塔、`Q / E / H` 召唤陨石 / 援军 / 英雄、`Space` 提前召怪、`P` 暂停、`Tab` 切换倍速、`M` 静音、`G / K / L / O` 分别开启「战役选关 / 星辰科技 / 守卫榜单 / 游戏设置」、`+/-` 缩放视角，滚轮与拖拽支持全向自由漫游。
- **游戏设置面板**：支持「画质预设（低 / 中 / 高）」、「移轴景深开关（默认桌面开 / 移动关）」、「实时中英双语切换（`简体中文 / English`）」、「镜头智能权重跟随」、「屏幕震动（标准 / 减弱 / 关闭）」、「音频开关」与「FPS 实时显示」，修改即刻生效并持久化至 `localStorage`。
- **AI 测试工具隔离**：原右上角 AI 指挥官已收归为隐藏测试工具，仅在 URL 携带 `#ai` 参数时显现（`#ai=1`），普通游玩场景由高分矢量齿轮「设置」入口取代。

### 7.3 B站 Toy 平台桥接（[toyBridge.ts](file:///Volumes/M1/ThreeJSTest/cinderwatch/src/platform/toyBridge.ts)）

- 自动探测 `window.toy` 环境，在站外/`file://`/`localhost` 环境优雅降级为本地 Mock 存储，保证所有功能离线可跑；在 B站 Toy 容器中无缝接通用户资料读取、云端战役与科技树存档同步、`bestWave` 排行榜提交及战绩截图分享。

---

## 八、数据驱动调参工作流

本项目已实现**游戏数值数据与业务逻辑彻底分离**：

1. **单一事实源**：所有战斗常量、塔与四阶特性、27 种怪物属性、英雄成长曲线、法术参数、5 关战役配置与波次公式均存放于 `src/data/*.json`（[combat.json](file:///Volumes/M1/ThreeJSTest/cinderwatch/src/data/combat.json)、[towers.json](file:///Volumes/M1/ThreeJSTest/cinderwatch/src/data/towers.json)、[monsters.json](file:///Volumes/M1/ThreeJSTest/cinderwatch/src/data/monsters.json)、[hero.json](file:///Volumes/M1/ThreeJSTest/cinderwatch/src/data/hero.json)、[spells.json](file:///Volumes/M1/ThreeJSTest/cinderwatch/src/data/spells.json)、[campaign.json](file:///Volumes/M1/ThreeJSTest/cinderwatch/src/data/campaign.json)、[waves.json](file:///Volumes/M1/ThreeJSTest/cinderwatch/src/data/waves.json)）。
2. **数据校验与热覆盖**：构建与单元测试时由 [validate.ts](file:///Volumes/M1/ThreeJSTest/cinderwatch/src/data/validate.ts) 自动校验跨表引用与边界范围；浏览器开发时亦可通过 `window.__cw.balance.patchBalance(...)` 实时热改内存数值，再用 `resetBalance()` 恢复。
3. **调参闭环命令**：
   - 修改 `src/data/*.json` 后，运行 `npm run docs:gdd` 自动重生成最新 [GDD_NUMERICS.md](file:///Volumes/M1/ThreeJSTest/cinderwatch/docs/GDD_NUMERICS.md)。
   - 运行 `npm run test && npm run test:e2e` 即刻跑完 31 项纯公式与核心逻辑单测，并在无头 Chrome 中以 `#ai` 自动打通全 5 关战役输出对比表。
