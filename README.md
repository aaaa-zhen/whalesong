# 沙海鲸歌 · Whalesong

**[点这里开始游戏](https://aaaa-zhen.github.io/whalesong/)** · [下载离线版](https://github.com/aaaa-zhen/whalesong/releases/latest/download/whalesong.html) · [听原声](https://github.com/aaaa-zhen/whalesong/releases/latest/download/whalesong-soundtrack.mp3) · [观看包含结局的实机演示](https://github.com/aaaa-zhen/whalesong/releases/latest/download/whalesong-gameplay.mp4)

一款原创的单人 3D 网页短篇。带着长耳小狐穿过流金沙丘、悬铃故垣和星潮之巅，唤醒风塔，引鲸群回到黎明。

[![游戏标题画面，点击打开沙海鲸歌](docs/preview.jpg)](https://aaaa-zhen.github.io/whalesong/)

## 在手机或电脑上玩

用支持 WebGL 2 的浏览器打开游戏。手机可以直接扫下图的二维码，推荐横屏、戴耳机游玩。

配乐和音效默认开启。如果浏览器限制自动播放，轻点画面或直接点「开始旅程」就会响。网络较慢时，浏览器会先演奏同一首曲子，完整音轨就绪后逐层淡入。游戏会记住你手动选择的静音和音量，点击右上角喇叭或按 M 可以切换静音。

<a href="https://aaaa-zhen.github.io/whalesong/"><img width="164" src="docs/play.png" alt="扫码打开沙海鲸歌"></a>

如果想离线玩，下载 `whalesong.html` 后用浏览器打开。模型、画面和声音都包含在这一个文件里。

## 旅程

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
| 镜头回正 | R | 轻点罗盘 |
| 暂停和设置 | Esc 或 P | 右上角暂停 |
| 静音、全屏 | M、F | 右上角按钮，取决于浏览器支持 |
| 隐藏或显示界面 | H | 保留触控按钮 |

暂停菜单里可分别调整配乐、音效和镜头晃动。进度保存在当前浏览器里，重新打开同一地址即可继续。唤醒第三座风塔后会自动保存，即使在结局中途离开，下次也能继续探索。恢复时小狐会落在沙面。选择「再次启程」或确认「重新开始」会清除当前旅程的进度。

不同浏览器、本地文件和本机预览地址的存档各自独立。隐私模式、禁止本地存储或移动文件位置可能影响存档恢复。

## 试听和观看

- [《鲸归天海》原声](https://github.com/aaaa-zhen/whalesong/releases/latest/download/whalesong-soundtrack.mp3) · 2 分 18 秒，含游戏画面封面
- [实机演示](https://github.com/aaaa-zhen/whalesong/releases/latest/download/whalesong-gameplay.mp4) · 1080p、60 帧，约 1 分 17 秒，含结局。使用脚本控制移动与鸣唱，由游戏逐帧渲染，按同一时间轴混合游戏内的音乐和音效。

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
| `npm test` | 键鼠、模拟多点触控、音频解码、静音、设置、全收集、自由飞行、存档和重开 |
| `npm run test:site` | 使用 Chrome 和 WebKit 检查网页构建结果、慢网下的首响、延迟音轨同步、手机横竖屏和小屏菜单 |
| `npm run test:mobile` | 使用 Chrome 模拟手机摇杆和触屏鸣唱，完整走通三座风塔 |
| `npm run test:play` | Chrome 断网加载打包文件，使用键盘完整通关、自由探索、重开和读档 |
| `npm run test:webkit` | 使用 Playwright WebKit 运行相同的离线测试 |

默认测试使用本机 Google Chrome。运行 WebKit 测试前可用 `npx playwright install webkit` 安装对应浏览器。建议使用 Node.js 22 或更新版本。

- `src/main.js` 负责旅程进度、存档、时间和镜头切换。
- `src/traveler.js`、`src/motion.js` 和 `src/whales.js` 负责小狐、羽翼、飘带、运动和鲸群。
- `src/dunes.js`、`src/sky.js`、`src/light.js`、`src/lens.js` 等负责地貌、天空与光影。
- `src/audio.js` 使用 Web Audio 混合三个同步音乐声部、终章及实时合成音效。音轨加载期间，`src/prelude.js` 用同一节拍演奏弦乐和竖琴。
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
```

中间渲染文件输出到 `qa`，独立原声和演示视频输出到 `extras`。
