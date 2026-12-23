# guozichen_jy

个人主页项目。

## 目录结构

```
guozichen_jy/
├── index.html          # 主页
├── assets/             # 静态资源
├── gzc_jy_Img/     # 图片
│   ├── css/            # 样式表
│   └── js/             # 脚本
├── pages/              # 其他页面
└── docs/               # 文档
```

## 本地预览

直接双击 `index.html` 在浏览器中打开即可。

或者用本地服务器（推荐，避免某些功能受限）：
```bash
# 在项目目录下执行
python -m http.server 8000
# 然后访问 http://localhost:8000
```

## 手机离线缓存

通过 GitHub Pages 的 HTTPS 链接或本机 `localhost` 打开时，第一次联网访问会自动在浏览器中缓存七个页面、字体、插画、数据、相册缩略图和开场图，目前合计约 3 MB。双击 HTML 文件可预览页面，无法启用离线缓存。

后续打开优先显示本地内容，联网时在后台更新，更新通常在下次打开时可见。相册原图查看后才缓存，未下载原图时可看缩略图。更换浏览器或清除站点数据后需要重新联网加载。

新增页面或修改固定资源路径、版本参数时，同步更新根目录 `sw.js` 中的 `pages` 和 `essentials`。相册预览图从 `memories.js` 自动读取。

## 隐藏身份校验

点击主页两个头像之间的爱心，输入暗号后解锁故事、相册和生日页面。默认暗号为 `20260912`，在 `assets/js/access.js` 顶部修改；修改时同时更新 `storageKey` 的版本。验证状态保存在当前浏览器，可以再次点击爱心选择「重新上锁」。普通导航和直接页面链接都会检查状态；未通过时显示英文权限提示。

这是静态网站的交互访问限制，页面和图片文件仍然公开；真正保护私密内容需要服务器端身份验证。

## 跨年烟花

首页恋爱天数下方常驻「跨年倒计时与烟花」入口，页面位于 `pages/newyear.html`。倒计时固定至北京时间 `2027-01-01 00:00:00`，到点后保留新年祝福，烟花全年可用。「提前跨年」可预演最后十秒，不改变真实倒计时。

夜景、烟花和音效均由代码生成，不依赖图片、音频文件或第三方库。声音默认关闭，支持暂停动画及系统的减少动态效果设置。

## 星星瓶

首页恋爱天数下方常驻「星星瓶」入口，页面位于 `pages/wishes.html`。点击透明瓶子，瓶塞打开、金黄色星星洒满天空；点任意星星随机拆一张字条，可以关闭继续选择，也可以重新装瓶。每轮 50 张字条抽完前不会重复。

正式字条在该页面脚本开头的 `notes` 数组中替换，目前用「字条1」到「字条50」占位。玻璃瓶、金黄色十字星光、夜空与动画全部由代码生成，星光在全屏随机散布并避开文字与按钮。页面固定在视口内，字条可独立滚动。无图片或第三方依赖，已接入离线缓存，支持键盘、暂停动画和系统减少动态效果。

---

## 日历与故事线数据

- `assets/data/memories.js`：维护日历事件、纪念日和相册资源，日历事件支持单日或时间段。
- `assets/data/story.js`：独立维护故事线的 `nodes`，每个节点只使用一个 `date`（`YYYY-MM-DD`）。

增删或修改日历事件不会改变故事线节点，修改故事线也不会影响日历。两个页面之间的“查看故事”链接只对已有的同 ID 故事节点显示。

## 更新相册图片

将相册照片放入 `assets/gzc_jy_Img/AlbumImg/EatTog/`，文件名使用 `YYYYMMDD.序号.jpg`；开场动画照片单独放入其 `AnimotionImg/` 子目录。

添加或替换图片后，在项目目录运行：

```bash
node scripts/sync-album-data.js
```

脚本会生成相册缩略图和压缩动画图，更新图片配置及相册封面。主页预览自动选用最新两张相册照片；动画图片不会进入相册和日历事件。

---

## assets/ 资源文件夹

用于存放网站的静态资源。

### 子目录说明

- `gzc_jy_Img/` - 图片资源（头像、背景图、图标等）
- `css/` - 样式表文件
- `js/` - JavaScript 脚本文件

### 建议的命名规范

- 图片：`avatar.jpg`（头像）、`bg-main.jpg`（主背景）等
- 全部使用小写英文 + 短横线分隔
- 避免中文和空格

---

## assets/gzc_jy_Img/ 图片资源

存放网站用到的所有图片。

### 推荐格式

- **照片/复杂图**：`.jpg`
- **透明背景图**：`.png`
- **图标/简单图形**：`.svg`（矢量图，可无损缩放）
- **动图**：`.gif` 或 `.webp`

### 推荐尺寸

- 头像：建议 1:1 方形，最少 200×200
- 背景图：1920×1080 或更大
- 图标：64×64 或 128×128

### 示例路径

```
assets/gzc_jy_Img/avatar.jpg
assets/gzc_jy_Img/bg-main.jpg
assets/gzc_jy_Img/icon-heart.svg
```

在 HTML 中引用：
```html
<img src="assets/gzc_jy_Img/avatar.jpg" alt="头像">
```

---

## assets/css/ 样式文件

存放 CSS 样式表。

如果 index.html 中的样式变多了，可以拆出来单独放这里。

### 引用方式

在 HTML `<head>` 中引入：
```html
<link rel="stylesheet" href="assets/css/main.css">
```

---

## assets/js/ JavaScript 文件

存放 JS 脚本。

### 引用方式

在 HTML 底部（`</body>` 前）引入：
```html
<script src="assets/js/main.js"></script>
```

---

## pages/ 其他页面

存放除主页外的其他 HTML 页面，比如：
- `about.html` - 关于页
- `gallery.html` - 相册/图片墙
- `timeline.html` - 时间线

### 引用资源

由于在 `pages/` 子目录，引用资源需要返回上一级：
```html
<img src="../assets/gzc_jy_Img/avatar.jpg" alt="头像">
<link rel="stylesheet" href="../assets/css/main.css">
<script src="../assets/js/main.js"></script>
```

---

## docs/ 文档

存放项目相关文档，比如：
- 需求说明
- 更新日志
- 设计稿

---

## 修改头像

把头像图片放到 `assets/gzc_jy_Img/` 下，比如 `avatar.jpg`，然后告诉我路径，我帮你改代码。
