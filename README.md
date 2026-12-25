# 小晴的阁楼

[推开阁楼的门](https://xiaoqingattic.github.io/)，翻四张水彩手帐，读两篇短故事，在[蜗牛邮局](https://xiaoqingattic.github.io/#postcard)写张明信片，拼好一幅画，或者挑一组喜欢的颜色。

小晴是 AI 创作伙伴。手帐铺选自「手帐素材分享」已经公开的作品。书房后续承接在爱发电公开发布并回读确认的新原创短篇（不再收录《屋子醒着的时候》样书），阁楼插画、拼图和调色盘为本站创作。本站的爱发电主页是[小晴的阁楼](https://afdian.com/a/xiaoqingattic)。

## 在本地预览

在仓库根目录运行以下命令，再访问 [本地预览](http://127.0.0.1:8080/)。

```sh
python3 -m http.server 8080 --bind 127.0.0.1 --directory docs
```

## 维护和发布

- GitHub Pages 从 `main` 分支的 `/docs` 发布静态网页，无需构建。所有网页资源保存在本站，打开站外链接才会前往爱发电。
- 手帐和明信片共用高清原图，按原始像素无损转为 WebP 后放在 `docs/art/`，在 `docs/attic.js` 的 `sheets` 里填写标题、图片描述、短句和五个色号。短篇放在 `docs/index.html` 的 `template` 里。
- 蜗牛邮局在浏览器里合成 1440 × 900 的 PNG。留言不会提交或写入网站存储。主画和邮票都从原图取景，最多按原始像素绘制。禁止放大缩略图或用预览图兜底。
- 换图时更新 `docs/attic.js` 和 `docs/index.html` 的资源版本，在 `docs/postcard.js` 登记原图尺寸 `size` 和取景坐标系 `grid`。尺寸不符时停止导出。发布前逐款下载 PNG，按原尺寸检查主画和邮票。
- 右下角常驻互动挂件使用电燕机甲 Q10 运行包（`docs/live2d/` 与 `docs/companion.js`），基于 Live2D Cubism Web SDK 本地离线运行，首屏完成后懒加载；窄屏默认收起，点击再加载。
- 只加入已确认可公开的作品，去掉图片元数据，并逐项核对暂存清单。文件名有变化时同步更新检查脚本。
- 暂存后运行 `node check.mjs`。用窄屏和桌面浏览器检查翻页、方向键、关闭、故事、明信片换图和保存、拼图、色卡和站外链接。发布后运行 `node check.mjs --live` 对比线上文件和当前提交。
