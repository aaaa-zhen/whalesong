# 沙海鲸歌 · 一生

**[开始十二章旅程](https://aaaa-zhen.github.io/whalesong/)**　使用支持 WebGL 2 的浏览器。进度在本机保存，「拾忆」可直接选章。

打开网页就能进入标题画面。开启音乐并进入沙海后，游戏才会在后台下载三条配乐录音。等待期间由浏览器实时演奏，断网也能继续玩。

第一章就能起飞。电脑上按住空格和 W，手机上用右手长按羽翼，左手在屏幕左侧向上滑动。只按羽翼或空格可以原地升空。靠近风塔时按 E 或轻点星芒鸣唱。

| 操作 | 电脑 | 手机 |
| --- | --- | --- |
| 移动、转动视角 | WASD 或方向键，鼠标拖动 | 左侧滑动移动，右侧滑动转向 |
| 跳跃、飞行 | 轻按空格跳跃，长按飞行，松开缓降 | 轻点羽翼跳跃，长按飞行，松开缓降 |
| 鸣唱、朝向目标 | E 鸣唱，R 转向目标 | 轻点星芒鸣唱，轻点罗盘转向目标 |
| 暂停、选章 | Esc 打开暂停菜单 | 轻点右上角的暂停按钮 |

第一至三章和第五章可持续飞行。第四章和第六至八章可以跳跃、滑翔。第九章起以步行为主。

## 本地构建与测试

- 用 Node.js、Deno 2（含 bundle）、curl 和 tar 运行 `npm run build`。初次构建会下载并校验锁定版本的 Three.js。
- `docs/index.html` 是 GitHub Pages 网页版，配乐录音放在 `docs/media/`。`npm start` 提供最近一次构建的网页版，修改源码后需重新构建。
- 根目录的 `index.html` 是带完整配乐的单文件离线版，构建后直接用浏览器打开即可。单独打开 `docs/index.html` 也能玩，音乐由浏览器合成。
- 依次运行 `npm ci`、`npx playwright install webkit chromium` 和 `npm test`。测试用独立页面加速跑通十二章，检查键盘、双指触控、飞越石桥、鲸鱼转向、镜头与读档，再用成品页面验证暂停、继续和选章。
- `npm run test:site` 检查网页体积、弱网下的音乐衔接和横竖屏布局。`npm run test:mobile` 还会用双指触控通过前三章。

下面保留六关原版的历史介绍。原版链接、构建流程和测试命令仅供参考。

---

# 沙海鲸歌 · Whalesong

**[开始游戏](https://aaaa-zhen.github.io/whalesong/)** · **[进入新篇《潮汐彼岸》](https://aaaa-zhen.github.io/whalesong/?voyage=tides)** · [29 秒预告](https://github.com/aaaa-zhen/whalesong/releases/latest/download/whalesong-tides.mp4) · [下载离线版](https://github.com/aaaa-zhen/whalesong/releases/latest/download/whalesong.html)

一款原创的单人 3D 网页冒险。带着长耳小狐穿过沙海，唤醒风塔，再踏上能倒映星空的冰湖。两篇共六关，手机、电脑都能玩。

[![游戏标题画面，点击打开沙海鲸歌](docs/preview.jpg)](https://aaaa-zhen.github.io/whalesong/)

## 新篇《潮汐彼岸》 · IV 至 VI

在标题页选择「新篇 · 潮汐彼岸」，或在沙海篇的结局选择「前往潮汐篇」。每个人都可以直接从第四关开始。第五、六关依次解锁。

| IV　镜潮莲湾 | V　长风群岛 | VI　星鲸之夜 |
| --- | --- | --- |
| ![小狐在水中唤醒潮莲](docs/lotus.jpg) | ![飞越云中群岛](docs/wind.jpg) | ![在极光下寻找星鳐](docs/stars.jpg) |
| 靠近花苞鸣唱。五朵潮莲依次开放，纸灯从湖面升起。 | 向前移动并长按羽翼或空格，穿过八道风环。错过风环时，鸣唱可重新对准它。 | 在冰湖上追逐六只星鳐，靠近时鸣唱可以把它们引过来。最后回到湖心星盘鸣唱。 |

新篇每关有独立存档。完成一关就能带着小鲸在当地自由飞行。暂停后点「选关」可切回沙海或进入已解锁的海域。重玩新篇的任意一关都不会清空其他关卡的进度或收集到的星羽。

## 在手机或电脑上玩

用支持 WebGL 2 的浏览器打开游戏。手机可以直接扫下图的二维码，推荐横屏、戴耳机游玩。

配乐和音效默认开启。如果浏览器限制自动播放，轻点画面或直接点「开始旅程」就会响。网络较慢时，浏览器会先演奏同一首曲子，完整音轨就绪后逐层淡入。游戏会记住你手动选择的静音和音量，点击右上角喇叭或按 M 可以切换静音。

| 游戏首页 | 新篇入口 |
| --- | --- |
| <a href="https://aaaa-zhen.github.io/whalesong/"><img width="164" src="docs/play.png" alt="扫码打开沙海鲸歌"></a> | <a href="https://aaaa-zhen.github.io/whalesong/?voyage=tides"><img width="164" src="docs/tides.png" alt="扫码打开潮汐彼岸"></a> |

如果想离线玩，下载 `whalesong.html` 后用浏览器打开。模型、画面和声音都包含在这一个文件里。

## 沙海篇 · I 至 III

1. 朝远方的金色光环移动。鸣唱会点亮一串路标，迷路时随时可以再唱。
2. 看到唤醒提示时，在光环下鸣唱。风塔会把你托到空中，长按跳跃键继续滑翔。
3. 唤醒三座风塔即可看见结局。沿途的星羽能让你加速，旋转的气流能让你升空。
4. 想继续玩，可以在结局后选择「留在沙海」。鸣唱会指向最近一枚遗漏的星羽。集齐十二枚，长按跳跃键就能和小鲸一起自由飞行，松开缓缓降落。

| 动作 | 电脑 | 触屏 |
| --- | --- | --- |
| 移动 | WASD 或方向键 | 左侧滑动 |
| 转动镜头 | 拖动鼠标，滚轮调远近 | 右侧滑动 |
| 跳跃与滑翔 | 轻按或长按空格 | 轻点或长按羽翼 |
| 鸣唱 | E 或点击画面 | 轻点星芒 |
| 朝向目标 | R | 轻点罗盘 |
| 暂停和设置 | Esc 或 P | 右上角暂停 |
| 静音、全屏 | M、F | 右上角按钮，取决于浏览器支持 |
| 隐藏或显示界面 | H | 保留触控按钮 |

暂停菜单里可分别调整配乐、音效和镜头晃动。进度保存在当前浏览器里，重新打开同一地址即可继续。唤醒第三座风塔后会自动保存，即使在结局中途离开，下次也能继续探索。恢复时小狐会落在沙面。在沙海篇选择「再次启程」或确认「重新开始」只会清除沙海篇的进度。

不同浏览器、本地文件和本机预览地址的存档各自独立。隐私模式、禁止本地存储或移动文件位置可能影响存档恢复。

## 试听和观看

- [《潮汐彼岸》预告](https://github.com/aaaa-zhen/whalesong/releases/latest/download/whalesong-tides.mp4) · 29 秒，1080p、30 帧，含新篇三关的画面和音乐，保留最终结局的惊喜。
- [《鲸归天海》原声](https://github.com/aaaa-zhen/whalesong/releases/latest/download/whalesong-soundtrack.mp3) · 2 分 18 秒，含游戏画面封面。
- [沙海篇实机演示](https://github.com/aaaa-zhen/whalesong/releases/latest/download/whalesong-gameplay.mp4) · 1080p、60 帧，约 1 分 17 秒，含沙海篇结局。两段视频均由脚本控制移动与鸣唱，游戏逐帧渲染，按同一时间轴混合音乐和音效。

## 修改和测试

本节只供开发使用。运行游戏本身无需安装这些工具。

```sh
npm ci
npm start
```

打开 [本机预览](http://127.0.0.1:5173/)。修改源文件后刷新页面。运行 `npm run build` 会同时生成网站入口 `docs/index.html` 和本地离线版 `index.html`。

GitHub Pages 从 `main` 分支的 `/docs` 目录发布。更新游戏时，运行构建并将源文件和更新后的 `docs` 一起提交。若将项目部署到别的地址，请相应修改 `package.json` 的 `homepage`、二维码及本文档中的链接。

| 命令 | 验证内容 |
| --- | --- |
| `npm test` | 键鼠、模拟多点触控、声音、全收集、旧存档兼容、分关进度、乱序收集、结局与重玩，需安装 Chrome 和 Playwright WebKit |
| `npm run test:site` | 使用 Chrome 和 WebKit 检查网页构建结果、慢网下的首响、延迟音轨同步、手机横竖屏和小屏菜单 |
| `npm run test:mobile` | 使用 Chrome 模拟手机摇杆和触屏鸣唱，完整走通三座风塔 |
| `npm run test:play` | Chrome 断网加载打包文件，使用键盘完整通关、自由探索、重开和读档 |
| `npm run test:webkit` | 使用 Playwright WebKit 运行相同的离线测试 |
| `npm run test:tides` | 用 Chrome 模拟触屏，竖屏与横屏交替，完整通关新篇并验证读档、自由飞行和跨篇切换 |
| `npm run test:tides:webkit` | 用 WebKit 和键盘走通新篇，验证相同的进度与结局 |

默认测试使用本机 Google Chrome。运行 WebKit 测试前可用 `npx playwright install webkit` 安装对应浏览器。建议使用 Node.js 22 或更新版本。

- `src/main.js` 负责旅程进度、存档、时间和镜头切换。
- `src/traveler.js`、`src/motion.js` 和 `src/whales.js` 负责小狐、羽翼、飘带、运动和鲸群。
- `src/dunes.js`、`src/sky.js`、`src/light.js`、`src/lens.js` 等负责地貌、天空与光影。
- `src/audio.js` 使用 Web Audio 混合三个同步音乐声部、终章及实时合成音效。音轨加载期间，`src/prelude.js` 用同一节拍演奏弦乐和竖琴。
- `src/tide-map.js` 和 `src/voyage.js` 管理潮汐篇的路线、互动和存档。`src/seas.js` 负责水面与倒影，`src/sea-music.js` 在浏览器中实时演奏三首新曲。
- `tools/build.mjs` 将 Three.js、游戏代码和样式打包到 HTML。网站按需读取 `docs/media` 中的音轨，离线版将音轨内嵌。Three.js 的 MIT 许可证保留在 HTML 文件头。

### 可选的音频与演示导出

原始配乐由 `tools/score.py` 合成。需要 Python 3、NumPy、SciPy、FFmpeg 和本机 Chrome。三条循环音轨及终章已在 `docs/media` 中，正常构建时无需再生成。

```sh
python3 -m venv .venv
.venv/bin/python -m pip install numpy scipy
.venv/bin/python tools/score.py
node tools/cover.mjs
.venv/bin/python tools/mix.py
npm run build
node tools/record.mjs
node tools/record.mjs --tides
```

中间渲染文件输出到 `qa`，独立原声和演示视频输出到 `extras`。
